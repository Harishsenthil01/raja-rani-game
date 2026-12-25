import { language } from '../platform/language';
import Fit from './Fit';
import Text from './Text';

/** One line on a button or a label. Where a word is too long for it (often in Tamil and Hindi, or on a very small phone) it gets smaller instead of being cut off. */
export default function Line({ min = 0.6, style, ...rest }) {
  return <Fit min={min} style={[style, { flexShrink: 1 }]} {...rest} />;
}

/** A title with room below it: in English it gets smaller when it is long, Tamil and Hindi take a second line, so they stay readable. */
export function Lines({ min, lines = 2, style, ...rest }) {
  return language() === 'en' ? <Fit min={min} style={style} {...rest} /> : <Text numberOfLines={lines} style={style} {...rest} />;
}
