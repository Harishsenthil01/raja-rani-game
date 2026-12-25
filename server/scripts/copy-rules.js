// Pass & Play runs the games' rules on the phone. This copies them from the server into the app,
// so there is one place to change them: npm run copy-rules
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

/** server/src/… → mobile/src/… */
export const COPIES = {
  'game/engine.js': 'game/engine.js',
  'game/config.js': 'game/config.js',
  'games/ace/engine.js': 'games/ace/local/engine.js',
  'games/ace/deck.js': 'games/ace/local/deck.js',
  'games/ace/penalty.js': 'games/ace/local/penalty.js',
  'games/ace/winner.js': 'games/ace/local/winner.js',
  'games/ace/config.js': 'games/ace/local/config.js',
  'games/bingo/engine.js': 'games/bingo/local/engine.js',
  'games/bingo/grid.js': 'games/bingo/local/grid.js',
  'games/bingo/config.js': 'games/bingo/local/config.js',
  'games/wwe/engine.js': 'games/wwe/local/engine.js',
  'games/wwe/config.js': 'games/wwe/local/config.js',
  'games/wwe/superstars.js': 'games/wwe/local/superstars.js',
  'games/cricket/formats.js': 'games/cricket/local/formats.js',
  'games/cricket/players.js': 'games/cricket/local/players.js',
  'platform/privacy.js': 'platform/language/dictionary/privacy.js',
};
const path = (p) => fileURLToPath(new URL(p, import.meta.url));
export const source = (from) => path(`../src/${from}`);
export const target = (to) => path(`../../mobile/src/${to}`);
export const copyOf = (from) => `// COPY of server/src/${from}, for Pass & Play on the phone. Change it there, then run: npm run copy-rules
// Kept in sync by server/test/engine-copy.test.js, which fails if the two ever differ.

${readFileSync(source(from), 'utf8')}`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [from, to] of Object.entries(COPIES)) {
    mkdirSync(dirname(target(to)), { recursive: true });
    writeFileSync(target(to), copyOf(from));
    console.log(`mobile/src/${to}`);
  }
}
