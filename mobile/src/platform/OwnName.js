import { T } from '../kit';
import { language, tr } from './language';

/** Under a game's drawn title, which stays as it is: its name in Tamil or Hindi. */
export default function OwnName({ id, style }) {
  return language() === 'en' ? null : <T v="bold" style={[{ textAlign: 'center', fontSize: 17, lineHeight: 25 }, style]}>{tr(`common.game.${id}`)}</T>;
}
