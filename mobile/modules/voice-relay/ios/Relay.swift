import Foundation

/**
 Voices for players whose phones can't reach each other directly. The same as Relay.kt on Android.

 WebRTC only knows how to send packets to an address. So for every such player there is a port on this phone, which
 WebRTC is told about as one more way to reach them. Whatever it sends there goes to the game server over a
 WebSocket, from there to the other phone, and comes out of a port like this one next to that phone's WebRTC.
 The packets are encrypted from phone to phone; nothing on the way can listen.

 Everything happens on one queue of its own, so a voice is never held up by what the game is drawing.
 */
final class Relay: NSObject, URLSessionWebSocketDelegate {
  static let shared = Relay()

  /// In front of every packet on the way over the server: the other player (4 bytes) and the game's line (1).
  private static let head = 5
  private static let packet = 1500
  /// So many bytes waiting to go out mean the internet is too slow. Old sound is worth less than new, so it is left out.
  private static let full = 24_000
  /// WebRTC tries from every network of the phone. One is answered; another takes over when that has been silent this long.
  private static let silent: TimeInterval = 2

  struct Problem: LocalizedError {
    let errorDescription: String?
  }

  private struct Key: Hashable {
    let peer: UInt32
    let line: UInt8
  }

  /// One end of a port: a socket for one kind of addresses, and the system's wake-up when something arrives.
  private final class Port {
    let file: Int32
    var source: DispatchSourceRead?

    init(_ file: Int32) {
      self.file = file
    }

    func close() {
      // The socket is closed once the system has let go of it.
      if let source { source.cancel() } else { Darwin.close(file) }
      source = nil
    }
  }

  private final class Link {
    let key: Key
    let port: UInt16
    let ports: [Port]
    var from: Data?
    weak var via: Port?
    var heard: TimeInterval = 0

    init(key: Key, port: UInt16, ports: [Port]) {
      self.key = key
      self.port = port
      self.ports = ports
    }

    func accept(_ address: Data, on port: Port) -> Bool {
      let now = ProcessInfo.processInfo.systemUptime
      if address != from || port !== via {
        if from != nil, now - heard < Relay.silent { return false }
        from = address
        via = port
      }
      heard = now
      return true
    }
  }

  private let queue = DispatchQueue(label: "voice-relay", qos: .userInteractive)
  private var links: [Key: Link] = [:]
  private var url = ""
  private var token = ""
  private var task: URLSessionWebSocketTask?
  private var ready = false
  private var waiting = 0
  private var tries = 0
  private var pings: DispatchSourceTimer?
  private lazy var session: URLSession = {
    let background = OperationQueue()
    background.underlyingQueue = queue
    background.maxConcurrentOperationCount = 1
    let configuration = URLSessionConfiguration.ephemeral
    configuration.timeoutIntervalForRequest = 12
    return URLSession(configuration: configuration, delegate: self, delegateQueue: background)
  }()

  /// Opens the way to one player and returns the port on this phone that leads to them.
  func open(url: String, token: String, peer: Int, line: Int) throws -> Int {
    try queue.sync {
      let key = Key(peer: UInt32(truncatingIfNeeded: peer), line: UInt8(truncatingIfNeeded: line))
      let link = try links[key] ?? listen(key)
      links[key] = link
      if task == nil || url != self.url || token != self.token {
        self.url = url
        self.token = token
        tries = 0
        connect()
      }
      return Int(link.port)
    }
  }

  func close(peer: Int, line: Int) {
    queue.sync {
      links.removeValue(forKey: Key(peer: UInt32(truncatingIfNeeded: peer), line: UInt8(truncatingIfNeeded: line)))?.ports.forEach { $0.close() }
      if links.isEmpty { hangUp() }
    }
  }

  func closeAll() {
    queue.sync {
      links.values.forEach { $0.ports.forEach { $0.close() } }
      links.removeAll()
      hangUp()
    }
  }

  // MARK: - from WebRTC on this phone to the server

  /// One port, for both kinds of addresses: a phone on mobile data may have only one of them. Nothing outside this phone can reach it.
  private func listen(_ key: Key) throws -> Link {
    var four = sockaddr_in()
    four.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
    four.sin_family = sa_family_t(AF_INET)
    four.sin_addr.s_addr = inet_addr("127.0.0.1")
    guard let first = Relay.bind(AF_INET, &four) else { throw Problem(errorDescription: "No port for voices") }
    var length = socklen_t(MemoryLayout<sockaddr_in>.size)
    let named = withUnsafeMutablePointer(to: &four) { pointer in
      pointer.withMemoryRebound(to: sockaddr.self, capacity: 1) { getsockname(first, $0, &length) }
    }
    guard named == 0 else {
      Darwin.close(first)
      throw Problem(errorDescription: "No port for voices")
    }
    let port = UInt16(bigEndian: four.sin_port)
    var six = sockaddr_in6()
    six.sin6_len = UInt8(MemoryLayout<sockaddr_in6>.size)
    six.sin6_family = sa_family_t(AF_INET6)
    six.sin6_port = port.bigEndian
    six.sin6_addr = in6addr_loopback
    let second = Relay.bind(AF_INET6, &six)
    let link = Link(key: key, port: port, ports: [first, second].compactMap { $0 }.map(Port.init))
    link.ports.forEach { read($0, for: link) }
    return link
  }

  private static func bind<Address>(_ family: Int32, _ address: inout Address) -> Int32? {
    let file = socket(family, SOCK_DGRAM, 0)
    guard file >= 0 else { return nil }
    let size = socklen_t(MemoryLayout<Address>.size)
    let bound = withUnsafePointer(to: &address) { pointer in
      pointer.withMemoryRebound(to: sockaddr.self, capacity: 1) { Darwin.bind(file, $0, size) }
    }
    guard bound == 0, fcntl(file, F_SETFL, O_NONBLOCK) == 0 else {
      Darwin.close(file)
      return nil
    }
    return file
  }

  private func read(_ port: Port, for link: Link) {
    let file = port.file
    let source = DispatchSource.makeReadSource(fileDescriptor: file, queue: queue)
    source.setEventHandler { [weak self, weak port, weak link] in
      guard let self, let port, let link else { return }
      self.forward(port, link)
    }
    source.setCancelHandler { Darwin.close(file) }
    port.source = source
    source.resume()
  }

  private func forward(_ port: Port, _ link: Link) {
    var buffer = [UInt8](repeating: 0, count: Relay.head + Relay.packet)
    while true {
      var address = sockaddr_storage()
      var length = socklen_t(MemoryLayout<sockaddr_storage>.size)
      let count = buffer.withUnsafeMutableBytes { bytes in
        withUnsafeMutablePointer(to: &address) { pointer in
          pointer.withMemoryRebound(to: sockaddr.self, capacity: 1) {
            recvfrom(port.file, bytes.baseAddress! + Relay.head, Relay.packet, 0, $0, &length)
          }
        }
      }
      guard count > 0 else { return }
      let from = withUnsafeBytes(of: &address) { Data($0.prefix(Int(length))) }
      guard link.accept(from, on: port), ready, let task, waiting < Relay.full else { continue }
      withUnsafeBytes(of: link.key.peer.bigEndian) { peer in
        for index in 0..<4 { buffer[index] = peer[index] }
      }
      buffer[4] = link.key.line
      let size = Relay.head + count
      waiting += size
      task.send(.data(Data(buffer[0..<size]))) { [weak self] _ in
        guard let self else { return }
        self.queue.async { if self.task === task { self.waiting = max(0, self.waiting - size) } }
      }
    }
  }

  // MARK: - from the server to WebRTC on this phone

  private func arrived(_ data: Data) {
    guard data.count > Relay.head else { return }
    let bytes = [UInt8](data)
    let peer = bytes[0..<4].reduce(UInt32(0)) { $0 << 8 | UInt32($1) }
    guard let link = links[Key(peer: peer, line: bytes[4])], let to = link.from, let via = link.via else { return }
    _ = bytes.withUnsafeBytes { packet in
      to.withUnsafeBytes { address in
        sendto(via.file, packet.baseAddress! + Relay.head, packet.count - Relay.head, 0, address.bindMemory(to: sockaddr.self).baseAddress!, socklen_t(address.count))
      }
    }
  }

  private func listen(to task: URLSessionWebSocketTask) {
    task.receive { [weak self] result in
      guard let self else { return }
      self.queue.async {
        guard self.task === task else { return }
        switch result {
        case .success(.data(let data)):
          self.arrived(data)
          self.listen(to: task)
        case .success:
          self.listen(to: task)
        case .failure:
          self.again(task)
        }
      }
    }
  }

  private func connect() {
    task?.cancel()
    task = nil
    ready = false
    waiting = 0
    guard let address = URL(string: url) else { return }
    var request = URLRequest(url: address)
    request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
    let next = session.webSocketTask(with: request)
    task = next
    next.resume()
    listen(to: next)
    ping()
  }

  func urlSession(_ session: URLSession, webSocketTask: URLSessionWebSocketTask, didOpenWithProtocol protocol: String?) {
    guard webSocketTask === task else { return }
    ready = true
    tries = 0
  }

  func urlSession(_ session: URLSession, task old: URLSessionTask, didCompleteWithError error: Error?) {
    if let old = old as? URLSessionWebSocketTask { again(old) }
  }

  /// Hosts and mobile networks drop connections that are quiet for long, and a dead one is noticed this way.
  private func ping() {
    pings?.cancel()
    let timer = DispatchSource.makeTimerSource(queue: queue)
    timer.schedule(deadline: .now() + 15, repeating: 15)
    timer.setEventHandler { [weak self] in
      guard let self, let task = self.task, self.ready else { return }
      task.sendPing { [weak self] error in
        guard let self, error != nil else { return }
        self.queue.async { self.again(task) }
      }
    }
    pings = timer
    timer.resume()
  }

  /// The connection broke: try again soon, then less often, for as long as somebody needs it.
  private func again(_ old: URLSessionWebSocketTask) {
    guard old === task, ready || !retrying else { return }
    ready = false
    if links.isEmpty {
      hangUp()
      return
    }
    tries += 1
    retrying = true
    let wait = min(8, 0.5 * pow(2, Double(min(tries, 4))))
    queue.asyncAfter(deadline: .now() + wait) { [weak self] in
      guard let self else { return }
      self.retrying = false
      if old === self.task, !self.links.isEmpty { self.connect() }
    }
  }
  private var retrying = false

  private func hangUp() {
    pings?.cancel()
    pings = nil
    task?.cancel(with: .normalClosure, reason: nil)
    task = nil
    ready = false
    waiting = 0
  }
}
