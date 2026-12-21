import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../src/app.js';
import { defaultConfig } from '../src/game/config.js';

delete process.env.DATABASE_URL;

test('live rooms survive a server restart', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rr-'));
  const dataDir = path.join(dir, 'pg');
  let app = await createApp({ dataDir, clientDir: '/nonexistent' });
  const user = await app.store.createUser('host_x', 'x');
  const code = await app.rooms.createRoom({ id: user.id, username: 'host_x' }, defaultConfig());
  await new Promise((r) => setTimeout(r, 400)); // let the debounced snapshot land
  await app.close();

  app = await createApp({ dataDir, clientDir: '/nonexistent' });
  assert.equal(app.restored, 1);
  assert.equal(app.rooms.roomOf(user.id)?.code, code);
  await app.close();
  fs.rmSync(dir, { recursive: true, force: true });
});
