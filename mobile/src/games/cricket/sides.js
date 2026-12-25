/**
 * The colours of the sides. IPL cards are in the colours of the team, ODI cards in those of the country. The badges are
 * plain letters on our own shape: the teams' logos belong to them.
 *   main, deep  the card from top to bottom;  trim  its thin lines and the badge;  ink  letters on `main`
 */
import { TEAMS } from './local/formats';

const side = (main, deep, trim, ink = '#ffffff') => ({ main, deep, trim, ink });
const IPL = {
  CSK: side('#e3ab00', '#173a78', '#ffe45c', '#16305f'), MI: side('#0a62ba', '#05285a', '#e9c76c'), RCB: side('#c8141e', '#2b0a0f', '#eac35c'),
  KKR: side('#5b2e91', '#24103f', '#e9c34f'), SRH: side('#ee621c', '#5c1705', '#ffd25e'), DC: side('#1f5ac4', '#0a2156', '#ff6a5d'),
  PBKS: side('#d71f2b', '#570a10', '#e6eaf0'), RR: side('#e62b86', '#5b0f52', '#ffd166'), GT: side('#28507e', '#0d1b33', '#dcbb69'),
  LSG: side('#b9222f', '#15265a', '#86d5f7'), DEC: side('#3f6aa0', '#15283e', '#d9e1eb'), GL: side('#e5661f', '#5c2308', '#94c7ff'),
  KTK: side('#7a3c98', '#2d123b', '#ffa04a'), PWI: side('#2a9ab5', '#0e3b47', '#eef3f6'), RPS: side('#6b3fa0', '#2a1444', '#ff85b7'),
};
const COUNTRY = {
  India: side('#1c78dc', '#0b3f83', '#ff9a3c'), Australia: side('#f0b90b', '#0b5a35', '#0b5a35', '#0b3f26'), Pakistan: side('#0c7a3e', '#054423', '#bff0d0'), 'Sri Lanka': side('#1f45b5', '#10246a', '#ffc93c'),
  'West Indies': side('#7f1734', '#470a1b', '#ffcf5a'), 'South Africa': side('#0b7f4f', '#054a2d', '#ffc93c'), England: side('#c41a33', '#12275c', '#dfe8f7'), 'New Zealand': side('#23292f', '#0b0e11', '#cfd8e0'),
  Bangladesh: side('#0a7a52', '#04472f', '#ff6b61'), Zimbabwe: side('#cf2230', '#5e0c13', '#ffd23f'), Afghanistan: side('#1763c0', '#0a336a', '#ff6257'), Ireland: side('#1a9a50', '#0a5229', '#ffb347'),
};
const PLAIN = side('#2f6fae', '#123458', '#ffce47');

/** The letters and the white strips of all cards. A test checks that they can be read on the colours of every side: server/test/cricket-phone.test.js. */
export const CARD = { paper: '#fbfcfe', ink: '#0d2137', dark: '#1a1206', figure: '#ffe27a' };

export const teamSide = (team) => IPL[team] ?? PLAIN;
export const countrySide = (country) => COUNTRY[country] ?? PLAIN;
export const teamName = (team) => TEAMS[team] ?? team ?? '';

/** Flags from flag-icons (MIT License). The West Indies are many countries that play as one side, so they have letters instead. */
export const FLAGS = {
  Afghanistan: require('../../../assets/flags/af.png'), Australia: require('../../../assets/flags/au.png'), Bangladesh: require('../../../assets/flags/bd.png'),
  England: require('../../../assets/flags/gb-eng.png'), India: require('../../../assets/flags/in.png'), Ireland: require('../../../assets/flags/ie.png'),
  Namibia: require('../../../assets/flags/na.png'), Nepal: require('../../../assets/flags/np.png'), Netherlands: require('../../../assets/flags/nl.png'),
  'New Zealand': require('../../../assets/flags/nz.png'), Pakistan: require('../../../assets/flags/pk.png'), Scotland: require('../../../assets/flags/gb-sct.png'),
  'South Africa': require('../../../assets/flags/za.png'), 'Sri Lanka': require('../../../assets/flags/lk.png'), 'United Arab Emirates': require('../../../assets/flags/ae.png'),
  'United States': require('../../../assets/flags/us.png'), Zimbabwe: require('../../../assets/flags/zw.png'),
};
