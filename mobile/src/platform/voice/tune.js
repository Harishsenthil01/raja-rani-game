/**
 * How voices are sent, written into the description of a connection (SDP) before the other phone gets it. The
 * phone that receives a description sends the way it asks for.
 *
 *   fec   every packet carries a rough copy of the one before, so a lost one is hardly heard
 *   red   every packet carries a full copy of the one before: for few listeners, as it doubles the data
 */
export function tune(sdp, { listeners = 1 } = {}) {
  const opus = sdp.match(/a=rtpmap:(\d+) opus\/48000\/2/i)?.[1];
  if (!opus) return sdp;
  const wish = { minptime: 10, useinbandfec: 1, usedtx: 0, stereo: 0, maxaveragebitrate: listeners > 4 ? 24000 : 32000 };
  const line = new RegExp(`a=fmtp:${opus} ([^\\r\\n]*)`);
  const now = Object.fromEntries((sdp.match(line)?.[1] ?? '').split(';').map((x) => x.trim().split('=')).filter(([k, v]) => k && v !== undefined));
  const fmtp = `a=fmtp:${opus} ${Object.entries({ ...now, ...wish }).map(([k, v]) => `${k}=${v}`).join(';')}`;
  let out = line.test(sdp) ? sdp.replace(line, fmtp) : sdp.replace(new RegExp(`(a=rtpmap:${opus} [^\\r\\n]*\\r?\\n)`), `$1${fmtp}\r\n`);
  const red = out.match(/a=rtpmap:(\d+) red\/48000\/2/i)?.[1];
  if (red) {
    // The first one in the list is used.
    const first = listeners > 4 ? opus : red;
    out = out.replace(/(m=audio \d+ \S+)((?: \d+)+)/, (_, head, list) => `${head} ${[first, ...list.trim().split(' ').filter((x) => x !== first)].join(' ')}`);
  }
  return out;
}
