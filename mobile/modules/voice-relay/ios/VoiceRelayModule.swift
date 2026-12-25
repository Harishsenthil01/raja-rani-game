import ExpoModulesCore

/// See Relay.
public class VoiceRelayModule: Module {
  public func definition() -> ModuleDefinition {
    Name("VoiceRelay")

    /// Opens the way to one player and returns the port on this phone that leads to them.
    AsyncFunction("open") { (url: String, token: String, peer: Int, line: Int) -> Int in
      try Relay.shared.open(url: url, token: token, peer: peer, line: line)
    }

    Function("close") { (peer: Int, line: Int) in
      Relay.shared.close(peer: peer, line: line)
    }

    OnDestroy {
      Relay.shared.closeAll()
    }
  }
}
