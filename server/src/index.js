import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT) || 4000;
const dataDir = process.env.DATA_DIR || path.resolve(here, '../data/pgdata');

const { server, store, restored } = await createApp({ dataDir });

server.listen(port, '0.0.0.0', () => {
  console.log(`Retro Game server on http://localhost:${port}  (db: ${store.kind}, restored rooms: ${restored})`);
  if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
    console.warn('JWT_SECRET is not set; using a secret stored in the database.');
  }
});

for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => process.exit(0));
