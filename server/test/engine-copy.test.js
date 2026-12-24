// Pass & Play runs a copy of each game's rules on the phone. This fails if a copy and the server's
// own file ever drift apart. To bring them back together: npm run copy-rules
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { COPIES, copyOf, target } from '../scripts/copy-rules.js';

const app = existsSync(target('app'));
for (const [from, to] of Object.entries(COPIES)) {
  test(`the phone's copy of ${from} matches the server`, { skip: !app && 'mobile app not present' }, () => {
    assert.equal(readFileSync(target(to), 'utf8'), copyOf(from));
  });
}
