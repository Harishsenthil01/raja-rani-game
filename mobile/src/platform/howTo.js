/** The steps of "How to play": every game has its own in the dictionary, and the last one is about where it is played. */
import { tr } from './language';

/** `mode`: 'online', 'local' (one phone passed around) or 'solo' (against the computer). Returns [[title, text], …]. `say`: how the game looks up its words. */
export function howSteps(game, count, mode, say = tr) {
  const last = mode === 'solo' ? [tr('computer.how'), tr('computer.how.text')]
    : mode === 'local' ? [tr('common.how.local'), say(`${game}.how.local.text`)]
      : [tr('common.how.online'), tr('common.how.online.text')];
  return [...Array.from({ length: count }, (_, i) => [say(`${game}.how.${i + 1}`), say(`${game}.how.${i + 1}.text`)]), last];
}
