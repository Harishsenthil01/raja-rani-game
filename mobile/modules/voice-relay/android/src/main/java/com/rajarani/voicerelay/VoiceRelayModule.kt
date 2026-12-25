package com.rajarani.voicerelay

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** See Relay. */
class VoiceRelayModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("VoiceRelay")

    /** Opens the way to one player and returns the port on this phone that leads to them. */
    AsyncFunction("open") { url: String, token: String, peer: Int, line: Int -> Relay.open(url, token, peer, line) }

    Function("close") { peer: Int, line: Int -> Relay.close(peer, line) }

    OnDestroy { Relay.closeAll() }
  }
}
