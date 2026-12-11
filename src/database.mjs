import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export function loadMigrations(directory) {
  return readdirSync(/* turbopackIgnore: true */ directory)
    .filter(name => name.endsWith('.sql')).sort()
    .map(name => [name, readFileSync(/* turbopackIgnore: true */ join(directory, name), 'utf8')]);
}

export function createStore(database, migrations, { analytics = true } = {}) {
  database.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL');
  database.exec('CREATE TABLE IF NOT EXISTS migrations (name TEXT PRIMARY KEY)');
  const get = (sql, ...args) => database.prepare(sql).get(...args);
  const all = (sql, ...args) => database.prepare(sql).all(...args);
  const run = (sql, ...args) => database.prepare(sql).run(...args);
  function transaction(work) {
    database.exec('BEGIN IMMEDIATE');
    try {
      const value = work();
      database.exec('COMMIT');
      return value;
    } catch (error) {
      database.exec('ROLLBACK');
      throw error;
    }
  }
  for (const [name,sql] of migrations) {
    transaction(() => {
      if (get('SELECT 1 FROM migrations WHERE name=?', name)) return;
      database.exec(sql);
      run('INSERT INTO migrations VALUES (?)', name);
    });
  }
  const settings = (key, fallback = '') => get('SELECT value FROM settings WHERE key=?', key)?.value || fallback;
  const setting = (key, value) => run('INSERT INTO settings VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', key, value);
  function metric(name) {
    if (analytics) run("INSERT INTO metrics(day,name) VALUES(date('now'),?) ON CONFLICT DO UPDATE SET count=count+1", name);
  }
  const audit = (actor, action, target) => run('INSERT INTO audit(actor_id,action,target) VALUES (?,?,?)', actor, action, String(target));
  const mail = (recipient, subject, body, kind = 'transactional') =>
    run('INSERT INTO outbox(recipient,subject,body,kind) VALUES (?,?,?,?)', recipient, subject, body, kind);
  return { database, get, all, run, transaction, settings, setting, metric, audit, mail };
}
