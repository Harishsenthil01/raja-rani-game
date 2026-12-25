import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useAuth } from './auth';
import { useRoom } from './room';
import { useToast } from './toast';
import { api, getServer, getToken } from '../lib/api';
import { RTCIceCandidate, RTCPeerConnection, RTCSessionDescription, askMic, audioOut, mediaDevices, voiceRelay } from '../lib/rtc';
import { said, tr } from '../platform/language';
import { setTalking, speaker } from '../platform/voice/loudspeaker';
import { VoiceLine } from '../platform/voice/VoiceLine';

const VoiceCtx = createContext(null);
export const useVoice = () => useContext(VoiceCtx);
/** For screens that are played around one phone: no mic, and nothing about voice is shown. */
export const NoVoice = ({ children }) => <VoiceCtx.Provider value={null}>{children}</VoiceCtx.Provider>;

const DEFAULT_ICE = [{ urls: ['stun:stun.l.google.com:19302'] }];
const MIC = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
const RTC = { RTCPeerConnection, RTCIceCandidate, RTCSessionDescription };
/** A number for each game's line, the same on every phone, so that voices on the way over the server aren't mixed up. */
const lineNumber = (channel) => [...channel].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) % 251, 0);

/**
 * Table voice chat. Every player in the room has an encrypted connection to every other player; platform/voice/VoiceLine.js
 * keeps them alive. The mic is on a connection only while the mic button is on: on all of them ("everyone"), or on
 * just one for a private talk, so no one else's phone receives it. The server passes the set-up messages on and
 * tells everyone who is talking.
 *
 * Every game has a line of its own, so being in two rooms never mixes them up:
 * room     the room to talk in: { code, me, players: [{ userId, online, left? }] }, or null
 * channel  put in front of the event names ('' for Raja Rani, 'wwe:' for WWE Cards)
 * paused   true while the player is in another game: this line hangs up until they are back
 */
export function VoiceProvider({ children, room: given, channel = '', paused = false }) {
  const { meta } = useAuth();
  const { socket, emit } = useRoom();
  const room = paused ? null : given ?? null;
  const toast = useToast();
  const [live, setLive] = useState(false);
  const [target, setTargetState] = useState(null); // null = everyone, else a userId
  const [speakers, setSpeakers] = useState([]);
  const [muted, setMuted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reach, setReach] = useState({}); // userId → 'open' | 'connecting' | 'again' | 'failed' | 'away' (see VoiceLine)
  const [loud, setLoud] = useState(''); // the ids of whoever is speaking right now, my own too

  const line = useRef(null);
  const voices = useRef(new Map()); // userId → the track that is playing
  const mic = useRef(null);
  const stream = useRef(null);
  const targetRef = useRef(null);
  const mutedRef = useRef(false);
  const toldAt = useRef(0); // when the server last heard from my mic button

  const available = !!RTCPeerConnection && !!mediaDevices;
  const code = room?.code ?? null;
  const me = room?.me ?? null;
  const people = useMemo(() => (room ? room.players.filter((p) => !p.left && p.userId !== room.me).map((p) => ({ id: p.userId, online: p.online !== false })) : []), [room]);
  const peopleKey = JSON.stringify(people);

  // Always use the latest, even from callbacks made on an earlier render.
  const latest = useRef({});
  const ways = useRef(null); // the servers for this player, asked for when a room is entered
  latest.current = { emit, ice: ways.current ?? (meta?.iceServers?.length ? meta.iceServers : DEFAULT_ICE) };

  const announce = (isLive, to) => {
    toldAt.current = Date.now();
    return latest.current.emit(`${channel}voice:status`, { live: isLive, to });
  };

  function stopLocal() {
    const s = stream.current;
    mic.current = null;
    stream.current = null;
    line.current?.speak(null);
    s?.getTracks().forEach((t) => t.stop());
    setLive(false);
  }

  // ---- one line for as long as you are in the room
  useEffect(() => {
    if (!available || !code || !socket) return undefined;
    const number = lineNumber(channel);
    const relay = voiceRelay && {
      open: (id) => voiceRelay.open({ server: getServer(), token: getToken(), peer: id, line: number }),
      close: (id) => voiceRelay.close({ peer: id, line: number }),
    };
    const l = new VoiceLine({
      rtc: RTC,
      relay,
      send: (to, data) => latest.current.emit(`${channel}voice:signal`, { to, data }),
      servers: () => latest.current.ice,
      onTrack: (id, track) => {
        track.enabled = !mutedRef.current;
        voices.current.set(id, track);
        audioOut.attach(`${channel}${id}`, track);
      },
      onGone: (id) => {
        voices.current.delete(id);
        audioOut.detach(`${channel}${id}`);
      },
      onChange: () => {
        setReach((was) => {
          const now = Object.fromEntries([...l.links.keys()].map((id) => [id, l.state(id)]));
          return JSON.stringify(now) === JSON.stringify(was) ? was : now;
        });
        setLoud([me, ...l.links.keys()].filter((id) => l.speaks(id)).join());
      },
    });
    line.current = l;
    speaker.on();
    // Until the answer is here, and with an older server, the ways everybody knows will do.
    api('/voice/ways').then(({ iceServers }) => {
      if (!iceServers?.length || line.current !== l) return;
      ways.current = iceServers;
      latest.current.ice = iceServers;
      if (iceServers.length > 1) l.wake(); // whoever isn't connected yet has one more way now
    }).catch(() => {});

    const onSignal = ({ from, data }) => l.signal(from, data);
    const onState = (st) => {
      if (st.code !== code) return;
      setSpeakers(st.speakers);
      l.expect(st.speakers.filter((s) => s.userId !== me && (!s.private || s.toMe)).map((s) => s.userId));
      // The server turned my mic off (my listener left, or I was away for long): follow it.
      if (!st.speakers.some((s) => s.userId === me) && mic.current && Date.now() - toldAt.current > 2500) stopLocal();
    };
    // Back after a break: connect whatever is missing, and carry on talking.
    const onConnect = () => {
      l.wake();
      if (mic.current) announce(true, targetRef.current).catch(() => stopLocal());
    };
    socket.on(`${channel}voice:signal`, onSignal);
    socket.on(`${channel}voice:state`, onState);
    socket.on('connect', onConnect);
    return () => {
      socket.off(`${channel}voice:signal`, onSignal);
      socket.off(`${channel}voice:state`, onState);
      socket.off('connect', onConnect);
      const talking = !!mic.current;
      stopLocal();
      line.current = null;
      l.end();
      if (talking) announce(false, null).catch(() => {}); // still in the room, but no longer here
      setSpeakers([]);
      setReach({});
      setLoud('');
      setTargetState(null);
      targetRef.current = null;
      speaker.off();
    };
  }, [code, me, available, socket]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { line.current?.meet(me, JSON.parse(peopleKey)); }, [peopleKey, code, me, available, socket]);

  // ---- while somebody talks to me, or my mic is on, the app's own sounds and music are quiet
  const talk = live || speakers.some((sp) => sp.userId !== me && (!sp.private || sp.toMe));
  useEffect(() => {
    setTalking(channel, talk);
    return () => setTalking(channel, false);
  }, [channel, talk]);

  // ---- in the background nobody is overheard: the microphone pauses, and goes on when the game is back in front.
  // A phone call or another app may have taken it away meanwhile, so after a longer break it is opened afresh.
  useEffect(() => {
    let left = 0;
    const sub = AppState.addEventListener('change', (now) => {
      if (now !== 'active') {
        left ||= Date.now();
        if (now === 'background' && mic.current) line.current?.speak(null, targetRef.current);
        return;
      }
      const long = left && Date.now() - left > 1500;
      left = 0;
      if (!line.current) return;
      if (long) speaker.again(); // a call has put the sound back to the earpiece, or taken it away altogether
      line.current.wake();
      if (!mic.current) return;
      if (long) open().then((track) => { if (track) line.current?.speak(track, targetRef.current); }).catch(() => stopLocal());
      else line.current.speak(mic.current, targetRef.current);
    });
    return () => sub.remove();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /** Opens the microphone, in place of an earlier one. */
  async function open() {
    const s = await mediaDevices.getUserMedia({ audio: MIC, video: false });
    const old = stream.current;
    stream.current = s;
    [mic.current] = s.getAudioTracks();
    old?.getTracks().forEach((t) => t.stop());
    return mic.current;
  }

  const start = useCallback(async (to = targetRef.current) => {
    if (!available || !code || busy) return;
    setBusy(true);
    try {
      if (!(await askMic())) {
        toast(tr('common.voice.allow'), 'error');
        return;
      }
      await open();
      targetRef.current = to;
      setTargetState(to);
      line.current?.speak(mic.current, to);
      setLive(true);
    } catch {
      toast(tr('common.voice.noMic'), 'error');
      stopLocal();
      return;
    } finally {
      setBusy(false);
    }
    announce(true, to).catch((e) => {
      // Without connection the voice still goes from phone to phone, and the server hears of it later.
      if (socket?.connected) {
        toast(said(e.message), 'error');
        stopLocal();
      }
    });
  }, [available, code, busy, socket]); // eslint-disable-line react-hooks/exhaustive-deps

  const stop = useCallback(() => {
    stopLocal();
    announce(false, null).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = useCallback(() => (mic.current ? stop() : start()), [start, stop]);

  /** Choose who hears you: null = everyone, or one player's id. Applies at once if the mic is on. */
  const setTarget = useCallback((to) => {
    targetRef.current = to;
    setTargetState(to);
    if (mic.current) {
      line.current?.speak(mic.current, to);
      announce(true, to).catch((e) => toast(said(e.message), 'error'));
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleMuted = useCallback(() => {
    const m = !mutedRef.current;
    mutedRef.current = m;
    setMuted(m);
    for (const track of voices.current.values()) track.enabled = !m;
  }, []);

  const talking = useCallback((userId) => {
    const s = speakers.find((x) => x.userId === userId);
    if (!s) return null;
    // `heard`: it reaches this phone, or for my own voice, somebody else's.
    const forMe = !s.private || s.toMe;
    return { ...s, trying: userId !== me && forMe && reach[userId] !== 'open', speaking: loud.split(',').includes(String(userId)) };
  }, [speakers, reach, me, loud]);

  /**
   * One player's voice, in a word: 'speaking', 'on' (mic on, nothing said just now), 'muted' (mic off), or what is
   * wrong with the connection: 'connecting', 'again', 'failed', 'away'. My own is only about my microphone.
   */
  const statusOf = useCallback((userId) => {
    if (userId !== me && reach[userId] !== 'open') return reach[userId] ?? 'away';
    const s = speakers.find((x) => x.userId === userId);
    if (!s) return 'muted';
    if (s.private && !s.toMe && userId !== me) return 'on'; // they are talking to somebody else: that's all this phone knows
    return loud.split(',').includes(String(userId)) ? 'speaking' : 'on';
  }, [speakers, reach, me, loud]);

  /** Who can't hear me yet although I am talking to them. */
  const missing = useMemo(() => (live ? people.filter((p) => p.online && (target === null || target === p.id) && reach[p.id] !== 'open').map((p) => p.id) : []), [live, target, reach, peopleKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const value = { available, live, busy, target, setTarget, start, stop, toggle, muted, toggleMuted, speakers, talking, statusOf, reach, missing };
  return <VoiceCtx.Provider value={value}>{children}</VoiceCtx.Provider>;
}
