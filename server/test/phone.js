// Lets the tests run the app's own (non-screen) code in Node: imports without a file ending, and the
// phone's SQLite, which Node has built in as node:sqlite.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as module from 'node:module';

const src = new URL('../../mobile/src/', import.meta.url);
export const app = (path) => new URL(path, src).href;
/** Why these tests can't run here, or false if they can. */
export const missing = !existsSync(fileURLToPath(src)) ? 'mobile app not present' : !module.registerHooks ? 'needs Node 22.15 or newer' : false;

/** `files`: other endings to try first, e.g. ['.web.js'] to load the browser's version of a file. */
export async function phoneCode({ sqlite, files = [] } = {}) {
  if (sqlite) globalThis.phoneSqlite = sqlite;
  module.registerHooks({
    resolve(name, context, next) {
      if (name === 'expo-sqlite') return { url: 'phone:sqlite', shortCircuit: true };
      const from = context.parentURL ?? '';
      if (name.startsWith(src.href)) return { url: name, format: 'module', shortCircuit: true };
      if (name.startsWith('.') && from.startsWith(src.href)) {
        for (const end of [...files, '', '.native.js', '.js', '/index.native.js', '/index.js']) {
          const url = new URL(name + end, from);
          if (/\.js$/.test(url.pathname) && existsSync(fileURLToPath(url))) return { url: url.href, format: 'module', shortCircuit: true };
        }
      }
      return next(name, context);
    },
    load(url, context, next) {
      if (url === 'phone:sqlite') return { format: 'module', shortCircuit: true, source: 'export const openDatabaseAsync = (name) => globalThis.phoneSqlite(name);' };
      return next(url, context);
    },
  });
}

/** node:sqlite with the calls of expo-sqlite that the app uses. `file` is shared by every connection. */
export async function openSqlite(file) {
  const { DatabaseSync } = await import('node:sqlite');
  const connect = () => {
    const db = new DatabaseSync(file, { enableForeignKeyConstraints: true });
    const value = (v) => (v === undefined ? null : v);
    return {
      databasePath: file,
      execAsync: async (sql) => db.exec(sql),
      runAsync: async (sql, ...args) => { const r = db.prepare(sql).run(...args.map(value)); return { lastInsertRowId: Number(r.lastInsertRowid), changes: Number(r.changes) }; },
      getFirstAsync: async (sql, ...args) => { const row = db.prepare(sql).get(...args.map(value)); return row ? { ...row } : null; },
      getAllAsync: async (sql, ...args) => db.prepare(sql).all(...args.map(value)).map((row) => ({ ...row })),
      close: () => db.close(),
    };
  };
  const main = connect();
  main.withExclusiveTransactionAsync = async (task) => {
    const txn = connect();
    try {
      await txn.execAsync('BEGIN');
      await task(txn);
      await txn.execAsync('COMMIT');
    } catch (e) {
      try { await txn.execAsync('ROLLBACK'); } catch { /* already rolled back */ }
      throw e;
    } finally {
      txn.close();
    }
  };
  return main;
}
