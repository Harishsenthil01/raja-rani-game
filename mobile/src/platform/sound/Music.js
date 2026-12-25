import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { usePathname } from 'expo-router';
import { createAudioPlayer } from 'expo-audio';
import { gameAt } from '../../games/registry';
import { usePrefs } from '../settings/preferences';
import { onTalking } from '../voice/loudspeaker';
import { audioReady, letGo } from './Sounds';

/** Every game has a tune of its own; the dashboard and a game without one play Retro Game's. */
const TUNES = {
  retro: require('../../../assets/sound/tune-retro.m4a'),
  'raja-rani': require('../../../assets/sound/tune-raja-rani.m4a'),
  wwe: require('../../../assets/sound/tune-wwe.m4a'),
  bingo: require('../../../assets/sound/tune-bingo.m4a'),
  ace: require('../../../assets/sound/tune-ace.m4a'),
};
const VOLUME = 0.3;
const STEP = 0.02;

/** From one volume to another in small steps, so a tune never starts or stops with a jolt. */
function fade(player, to, then) {
  const timer = setInterval(() => {
    try {
      const left = to - player.volume;
      player.volume = Math.abs(left) <= STEP ? to : player.volume + Math.sign(left) * STEP;
      if (Math.abs(left) > STEP) return;
    } catch { /* the player is gone */ }
    clearInterval(timer);
    then?.();
  }, 40);
  return () => clearInterval(timer);
}

/**
 * The music of the game you are in, softly and round and round, if it is switched on in the settings. While the app is in
 * the background, expo-audio pauses it and carries on by itself.
 */
export default function Music() {
  const { music } = usePrefs();
  const tune = TUNES[gameAt(usePathname())?.id] ?? TUNES.retro;
  const [talking, setTalking] = useState(false);
  useEffect(() => {
    let timer = null;
    const off = onTalking((on) => {
      clearTimeout(timer);
      if (on) setTalking(true);
      else timer = setTimeout(() => setTalking(false), 3000); // not in every little break of a conversation
    });
    return () => { clearTimeout(timer); off(); };
  }, []);

  const on = music && !talking;
  useEffect(() => {
    if (!on) return undefined;
    let player = null;
    let stopFade = null;
    let over = false;
    const start = () => {
      if (over || player?.playing) return;
      if (player) letGo(player);
      player = createAudioPlayer(tune);
      player.loop = true;
      player.volume = 0;
      player.play();
      stopFade?.();
      stopFade = fade(player, VOLUME);
    };
    audioReady.then(start);
    if (Platform.OS === 'web') globalThis.document?.addEventListener('pointerdown', start, { once: true }); // browsers wait for a first tap
    return () => {
      over = true;
      stopFade?.();
      if (Platform.OS === 'web') globalThis.document?.removeEventListener('pointerdown', start);
      const last = player;
      if (last) fade(last, 0, () => letGo(last));
    };
  }, [on, tune]);
  return null;
}
