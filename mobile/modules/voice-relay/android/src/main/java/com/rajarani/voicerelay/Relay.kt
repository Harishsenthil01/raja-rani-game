package com.rajarani.voicerelay

import java.net.InetSocketAddress
import java.net.SocketAddress
import java.nio.ByteBuffer
import java.nio.channels.DatagramChannel
import java.nio.channels.SelectionKey
import java.nio.channels.Selector
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.ConcurrentLinkedQueue
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import okio.ByteString
import okio.ByteString.Companion.toByteString

/**
 * Voices for players whose phones can't reach each other directly.
 *
 * WebRTC only knows how to send packets to an address. So for every such player there is a port on this phone, which
 * WebRTC is told about as one more way to reach them. Whatever it sends there goes to the game server over a
 * WebSocket, from there to the other phone, and comes out of a port like this one next to that phone's WebRTC.
 * The packets are encrypted from phone to phone; nothing on the way can listen.
 *
 * It all happens on two threads of its own, so a voice is never held up by what the game is drawing.
 */
internal object Relay {
  /** In front of every packet on the way over the server: the other player (4 bytes) and the game's line (1). */
  private const val HEAD = 5
  private const val PACKET = 1500
  /** So many bytes waiting to go out mean the internet is too slow. Old sound is worth less than new, so it is left out. */
  private const val FULL = 24_000L
  /** WebRTC tries from every network of the phone. One is answered; another takes over when that has been silent this long. */
  private const val SILENT = 2_000L

  private class Link(val peer: Int, val line: Int, val channels: List<DatagramChannel>, val port: Int) {
    @Volatile var from: SocketAddress? = null
    @Volatile var via: DatagramChannel? = null
    @Volatile var heard = 0L

    fun accept(address: SocketAddress, channel: DatagramChannel): Boolean {
      val now = System.currentTimeMillis()
      if (address != from || channel !== via) {
        if (from != null && now - heard < SILENT) return false
        from = address
        via = channel
      }
      heard = now
      return true
    }
  }

  private val links = ConcurrentHashMap<Long, Link>()
  private val selector: Selector by lazy { Selector.open() }
  private val waiting = ConcurrentLinkedQueue<Link>()
  private val clock = Executors.newSingleThreadScheduledExecutor { Thread(it, "voice-relay-clock").apply { isDaemon = true } }
  private val client by lazy { OkHttpClient.Builder().pingInterval(15, TimeUnit.SECONDS).connectTimeout(12, TimeUnit.SECONDS).build() }

  private var reader: Thread? = null
  private var url = ""
  private var token = ""
  @Volatile private var socket: WebSocket? = null
  @Volatile private var ready = false
  private var tries = 0

  private fun key(peer: Int, line: Int) = peer.toLong() shl 8 or (line and 0xff).toLong()

  @Synchronized
  fun open(url: String, token: String, peer: Int, line: Int): Int {
    val link = links[key(peer, line)] ?: listen(peer, line).also {
      links[key(peer, line)] = it
      waiting.add(it)
      read()
      selector.wakeup()
    }
    if (socket == null || url != this.url || token != this.token) {
      this.url = url
      this.token = token
      tries = 0
      connect()
    }
    return link.port
  }

  @Synchronized
  fun close(peer: Int, line: Int) {
    links.remove(key(peer, line))?.channels?.forEach { runCatching { it.close() } }
    if (links.isEmpty()) hangUp()
  }

  @Synchronized
  fun closeAll() {
    links.values.forEach { link -> link.channels.forEach { runCatching { it.close() } } }
    links.clear()
    hangUp()
  }

  /** One port, for both kinds of addresses: a phone on mobile data may have only one of them. Nothing outside this phone can reach it. */
  private fun listen(peer: Int, line: Int): Link {
    val four = DatagramChannel.open().apply {
      configureBlocking(false)
      socket().bind(InetSocketAddress("127.0.0.1", 0))
    }
    val port = four.socket().localPort
    val six = runCatching {
      DatagramChannel.open().apply {
        configureBlocking(false)
        socket().bind(InetSocketAddress("::1", port))
      }
    }.getOrNull()
    return Link(peer, line, listOfNotNull(four, six), port)
  }

  /* ---------- from WebRTC on this phone to the server */

  private fun read() {
    if (reader != null) return
    reader = Thread({
      val buffer = ByteBuffer.allocateDirect(PACKET + HEAD)
      while (true) {
        runCatching {
          selector.select()
          while (true) {
            val link = waiting.poll() ?: break
            link.channels.forEach { if (it.isOpen) it.register(selector, SelectionKey.OP_READ, link) }
          }
          val keys = selector.selectedKeys().iterator()
          while (keys.hasNext()) {
            val key = keys.next()
            keys.remove()
            if (key.isValid) runCatching { forward(key.channel() as DatagramChannel, key.attachment() as Link, buffer) }
          }
        }
      }
    }, "voice-relay").apply {
      isDaemon = true
      priority = Thread.MAX_PRIORITY
      start()
    }
  }

  private fun forward(channel: DatagramChannel, link: Link, buffer: ByteBuffer) {
    while (true) {
      buffer.clear()
      buffer.putInt(link.peer).put(link.line.toByte())
      val from = channel.receive(buffer) ?: return
      if (!link.accept(from, channel)) continue
      val to = socket ?: continue
      if (!ready || to.queueSize() > FULL) continue
      buffer.flip()
      to.send(buffer.toByteString())
    }
  }

  /* ---------- from the server to WebRTC on this phone */

  private val listener = object : WebSocketListener() {
    override fun onOpen(webSocket: WebSocket, response: Response) {
      if (webSocket !== socket) return
      ready = true
      tries = 0
    }

    override fun onMessage(webSocket: WebSocket, bytes: ByteString) {
      if (bytes.size <= HEAD) return
      val packet = bytes.asByteBuffer()
      val link = links[key(packet.int, packet.get().toInt())] ?: return
      val to = link.from ?: return
      runCatching { link.via?.send(packet, to) }
    }

    override fun onClosing(webSocket: WebSocket, code: Int, reason: String) {
      webSocket.close(1000, null)
    }

    override fun onClosed(webSocket: WebSocket, code: Int, reason: String) = again(webSocket)

    override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) = again(webSocket)
  }

  private fun connect() {
    socket?.cancel()
    ready = false
    socket = runCatching { client.newWebSocket(Request.Builder().url(url).header("Authorization", "Bearer $token").build(), listener) }.getOrNull()
  }

  /** The connection broke: try again soon, then less often, for as long as somebody needs it. */
  @Synchronized
  private fun again(old: WebSocket) {
    if (old !== socket) return
    ready = false
    if (links.isEmpty()) {
      socket = null
      return
    }
    tries += 1
    clock.schedule({ synchronized(this) { if (old === socket && links.isNotEmpty()) connect() } }, minOf(8_000L, 500L shl minOf(tries, 4)), TimeUnit.MILLISECONDS)
  }

  private fun hangUp() {
    socket?.close(1000, null)
    socket = null
    ready = false
  }
}
