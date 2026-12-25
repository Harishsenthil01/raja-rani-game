/** Cards for artwork outside a match: the dashboard, the first screen and "How to play". They are the game's own. */
import { FORMATS } from './local/formats';
import { ORIGINALS, cardOf } from './local/players';

const card = (name, format) => cardOf(ORIGINALS.find((p) => p.name === name), format);
const FANS = {
  ipl: ['Rashid Khan', 'Jasprit Bumrah', 'Virat Kohli', 'Rohit Sharma', 'MS Dhoni'],
  odi: ['Shane Warne', 'Kapil Dev', 'Sachin Tendulkar', 'Wasim Akram', 'Ricky Ponting'],
};
/** Five cards of a format, the most famous in the middle. */
export const fanOf = (format) => FANS[format].map((name) => card(name, format));

/** The round to try out. Small cards, so with six figures: three that the highest wins, one that the lowest wins. */
const SHOWN = ['runs', 'strike', 'hundreds', 'wickets', 'economy', 'catches'];
export const SAMPLE = {
  attributes: FORMATS[0].attributes.filter((a) => SHOWN.includes(a.key)),
  cards: ['Rashid Khan', 'Virat Kohli', 'MS Dhoni'].map((name) => { const x = card(name, 'ipl'); return { ...x, art: { ...x.art, brief: true } }; }),
  show: ['runs', 'economy', 'catches'], // what it plays by itself until you tap
};
