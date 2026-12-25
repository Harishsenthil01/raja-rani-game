/**
 * The short sounds of the app, the same few in every game. They come with the vibrations (lib/haptics.js), can be
 * switched off in the settings, and keep quiet while somebody talks. art/sound/make.mjs makes the files.
 */
import { Platform } from 'react-native';
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { prefs } from '../settings/preferences';
import { onTalking } from '../voice/loudspeaker';

/** `copies`: how many can overlap. */
const SOUNDS = {
  tap: { file: require('../../../assets/sound/tap.wav'), volume: 0.3, copies: 2 },
  card: { file: require('../../../assets/sound/card.wav'), volume: 0.5, copies: 3 },
  mark: { file: require('../../../assets/sound/mark.wav'), volume: 0.5, copies: 2 },
  turn: { file: require('../../../assets/sound/turn.wav'), volume: 0.6 },
  good: { file: require('../../../assets/sound/good.wav'), volume: 0.6 },
  bad: { file: require('../../../assets/sound/bad.wav'), volume: 0.5 },
  win: { file: require('../../../assets/sound/win.wav'), volume: 0.8 },
};

let talking = false;
onTalking((on) => { talking = on; });

/**
 * Once, as soon as the app starts: mix with what the phone plays already. An iPhone on silent stays silent; on Android
 * the volume of games and music counts, as in other games. This has to come before any voice chat: on Android it
 * also sets the loudspeaker, which belongs to voice chat later.
 */
export const audioReady = setAudioModeAsync({ playsInSilentMode: Platform.OS === 'android', interruptionMode: 'mixWithOthers', shouldPlayInBackground: false, allowsRecording: false }).catch(() => {});

/** Stops a player for good. remove() alone is not enough: on Android the player then plays on, unheard, for as long as the app is open. */
export function letGo(player) {
  try {
    player.pause();
    player.remove();
    player.release?.();
  } catch { /* gone already */ }
}

const kept = {};
export async function play(name) {
  if (!prefs().sound || talking) return;
  try {
    await audioReady;
    const { file, volume, copies = 1 } = SOUNDS[name];
    const mine = (kept[name] ??= { next: 0, players: [] });
    const at = mine.next++ % copies;
    let player = mine.players[at];
    if (!player) {
      player = createAudioPlayer(file);
      player.volume = volume;
      mine.players[at] = player;
    } else player.seekTo(0).catch(() => {});
    player.play();
  } catch { /* a phone that can't play it stays silent */ }
}
