/* Browsers have WebRTC built in; remote audio needs an <audio> element to play. */
export const RTCPeerConnection = globalThis.RTCPeerConnection;
export const RTCIceCandidate = globalThis.RTCIceCandidate;
export const RTCSessionDescription = globalThis.RTCSessionDescription;
export const mediaDevices = globalThis.navigator?.mediaDevices;

const players = new Map();
export const audioOut = {
  start() {},
  stop(again) {
    if (again) return; // a browser gives the sound back by itself
    for (const a of players.values()) a.srcObject = null;
    players.clear();
  },
  attach(id, track) {
    let a = players.get(id);
    if (!a) {
      a = new Audio();
      a.autoplay = true;
      players.set(id, a);
    }
    a.srcObject = new MediaStream([track]);
    a.play().catch(() => {});
  },
  detach(id) {
    const a = players.get(id);
    if (a) a.srcObject = null;
    players.delete(id);
  },
};

export async function askMic() {
  return !!mediaDevices?.getUserMedia;
}

/** A browser can't open ports, so voices only have the direct ways here. The tests bring their own (scripts/many-phones.mjs). */
export const voiceRelay = globalThis.retroVoiceRelay ?? null;
