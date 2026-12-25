/**
 * The games in the Retro Game app. To add one: build its screens in a folder of their own, give it a
 * poster and add an entry here. The dashboard, the profile and pop-up messages all read this list,
 * so no existing game has to change. Its first page is platform/GameHome.js, like that of every other game.
 *
 * id       the server's id for the game
 * name     its English name. What players read comes from the dictionary: common.game.<id> and, for the
 *          line on the dashboard, account.line.<id>
 * players  how few and how many can play
 * home     its first screen;  room(code) its room screen
 * paths    where its screens live
 * theme    colours for shared pieces such as pop-up messages (null: Raja Rani's own style)
 * curtain  colour of the screen while it opens
 * offline  where the game is played on one phone, without internet, if it can be
 * computer where it is played against the computer
 * edges    true if its background runs under the notch and it keeps its own screens clear of it
 */
import AcePoster from './ace/Poster';
import { CLUB } from './ace/theme';
import BingoPoster from './bingo/Poster';
import { PAPER } from './bingo/theme';
import CricketPoster from './cricket/Poster';
import { GROUND } from './cricket/theme';
import './cricket/figures'; // how its figures are called and written, for the profile
import RajaRaniPoster from './raja-rani/Poster';
import WwePoster from './wwe/Poster';
import { ARENA } from './wwe/theme';
import { tr } from '../platform/language';

export const GAMES = [
  {
    id: 'raja-rani',
    name: 'Raja Rani',
    players: [3, 10],
    Poster: RajaRaniPoster,
    home: '/home',
    room: (code) => `/room/${code}`,
    offline: '/offline',
    computer: '/computer',
    paths: ['/home', '/friends', '/create', '/room-settings', '/scores', '/room', '/offline', '/computer'],
    theme: null,
    curtain: '#2a0f58',
    accent: '#f6d488',
  },
  {
    id: 'wwe',
    name: 'WWE Cards',
    players: [2, 8],
    Poster: WwePoster,
    home: '/wwe',
    room: (code) => `/wwe/room/${code}`,
    offline: '/wwe/pass',
    computer: '/wwe/computer',
    paths: ['/wwe'],
    edges: true,
    theme: ARENA,
    curtain: '#14090c',
    accent: '#ff4d58',
  },
  {
    id: 'bingo',
    name: 'Paper Bingo',
    players: [2, 8],
    Poster: BingoPoster,
    home: '/bingo',
    room: (code) => `/bingo/room/${code}`,
    offline: '/bingo/pass',
    computer: '/bingo/computer',
    paths: ['/bingo'],
    edges: true,
    theme: PAPER,
    curtain: '#fbf6e6',
    accent: '#2f6fde',
  },
  {
    id: 'ace',
    name: 'Ace in Cards',
    players: [2, 8],
    Poster: AcePoster,
    home: '/ace',
    room: (code) => `/ace/room/${code}`,
    offline: '/ace/pass',
    computer: '/ace/computer',
    paths: ['/ace'],
    edges: true,
    theme: CLUB,
    curtain: '#06281c',
    accent: '#f3d692',
  },
  {
    id: 'cricket',
    name: 'Cricket Cards',
    players: [2, 8],
    Poster: CricketPoster,
    home: '/cricket',
    room: (code) => `/cricket/room/${code}`,
    offline: '/cricket/pass',
    computer: '/cricket/computer',
    paths: ['/cricket'],
    edges: true,
    theme: GROUND,
    curtain: '#101038',
    accent: '#4fbcff',
  },
];

/** What players read about a game, in the language of the app. */
export const nameOf = (game) => tr(`common.game.${game.id}`, undefined, game.name);
export const lineOf = (game) => tr(`account.line.${game.id}`, undefined, '');
export const playersOf = ({ players: [min, max] }) => tr('account.players', { min, max });

export const gameById = (id) => GAMES.find((g) => g.id === id) ?? null;
export const gameAt = (path) => GAMES.find((g) => g.paths.some((p) => path === p || path.startsWith(`${p}/`))) ?? null;
/** Whether a screen belongs to a game's Pass & Play, or to a match against the computer. Nobody is on the voice line there. */
export const onOnePhone = (path) => GAMES.some((g) => [g.offline, g.computer].some((at) => at && (path === at || path.startsWith(`${at}/`))));
/** Raja Rani is always there; other games need a server that knows them. */
export const isOn = (game, meta) => game.id === 'raja-rani' || !!meta?.games?.[game.id];
