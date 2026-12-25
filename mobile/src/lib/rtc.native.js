import { PermissionsAndroid, Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { tr } from '../platform/language';

// Voice needs native code. In Expo Go (no native WebRTC) these stay empty and the mic button hides.
let W = {};
let InCallManager = null;
try {
  W = require('react-native-webrtc');
  InCallManager = require('react-native-incall-manager').default;
} catch {
  W = {};
}

export const { RTCIceCandidate, RTCPeerConnection, RTCSessionDescription, mediaDevices } = W;

/**
 * Voices come out of the loudspeaker (it's a table game), not the earpiece. As soon as there is a headset, by cable or
 * Bluetooth, they move there by themselves: that is what 'video' stands for here. The loudspeaker is not forced,
 * because then a headset would be left out and everybody's voice would come back through the microphone.
 */
export const audioOut = {
  start() {
    try { InCallManager?.start({ media: 'video', auto: false }); } catch {}
  },
  stop() {
    try { InCallManager?.stop(); } catch {}
  },
  attach() {}, // remote audio plays by itself on iOS and Android
  detach() {},
};

/** The way over the game server for voices that can't go directly (modules/voice-relay), on Android and iPhone. */
const Relay = requireOptionalNativeModule('VoiceRelay');
export const voiceRelay = Relay && {
  open: ({ server, token, peer, line }) => Relay.open(`${server.replace(/^http/, 'ws')}/voice`, token, peer, line),
  close: ({ peer, line }) => Relay.close(peer, line),
};

/** Ask for the microphone. iOS asks on first use by itself. */
export async function askMic() {
  if (Platform.OS !== 'android') return true;
  const res = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO, {
    title: tr('common.voice.ask'),
    message: tr('common.voice.ask.text'),
    buttonPositive: tr('common.voice.ask.yes'),
    buttonNegative: tr('common.voice.ask.no'),
  });
  return res === PermissionsAndroid.RESULTS.GRANTED;
}
