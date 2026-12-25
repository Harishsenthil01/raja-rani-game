// Check voice chat without a microphone. Run this in the page of both players before they enter the
// room (references/checks.md, "Voice"). It puts a steady tone in place of the mic and remembers the
// links between the phones. Then turn a mic on in one page and run `await HEAR()` in the other.
navigator.mediaDevices.getUserMedia = async () => {
  const audio = new AudioContext();
  const tone = audio.createOscillator();
  const volume = audio.createGain();
  const out = audio.createMediaStreamDestination();
  tone.frequency.value = 440;
  volume.gain.value = 0.4;
  tone.connect(volume).connect(out);
  tone.start();
  await audio.resume();
  return out.stream;
};

if (!window.__links) {
  window.__links = new Set();
  const original = RTCPeerConnection.prototype.setLocalDescription;
  RTCPeerConnection.prototype.setLocalDescription = function remember(...args) {
    window.__links.add(this);
    return original.apply(this, args);
  };
}

/** What arrived in two seconds on every link: sound to everyone is about 100 packets with energy above 0. */
window.HEAR = async () => {
  const read = async () => {
    const links = [];
    for (const link of window.__links) {
      let energy = 0;
      let packets = 0;
      (await link.getStats()).forEach((s) => {
        if (s.type !== 'inbound-rtp' || s.kind !== 'audio') return;
        energy += s.totalAudioEnergy ?? 0;
        packets += s.packetsReceived ?? 0;
      });
      links.push({ state: link.connectionState, energy, packets });
    }
    return links;
  };
  const before = await read();
  await new Promise((r) => { setTimeout(r, 2000); });
  const after = await read();
  return after.map((x, i) => `${x.state}: ${x.packets - (before[i]?.packets ?? 0)} packets, energy ${(x.energy - (before[i]?.energy ?? 0)).toFixed(3)}`);
};

/** The state of every link so far, the newest last. After somebody joins, the last one must be "connected". */
window.LINKS = () => [...window.__links].map((link) => link.connectionState);
