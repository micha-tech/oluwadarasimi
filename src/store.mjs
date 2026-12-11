import { chmodSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { root } from './config.mjs';
import { passwordHash } from './security.mjs';

export function openStore(config) {
  mkdirSync(join(config.dataDir, 'files'), { recursive: true, mode: 0o700 });
  const databasePath = join(config.dataDir,'builder.sqlite');
  const database = new DatabaseSync(databasePath);
  chmodSync(databasePath,0o600);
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
  for (const name of readdirSync(join(root, 'migrations')).filter(name => name.endsWith('.sql')).sort()) {
    transaction(() => {
      if (get('SELECT 1 FROM migrations WHERE name=?', name)) return;
      database.exec(readFileSync(join(root, 'migrations', name), 'utf8'));
      run('INSERT INTO migrations VALUES (?)', name);
    });
  }
  if (config.adminEmail && config.adminPassword && !get("SELECT 1 FROM users WHERE role='super'")) {
    if (config.adminPassword.length < 12) throw new Error('ADMIN_PASSWORD requires at least 12 characters');
    const email = config.adminEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Invalid ADMIN_EMAIL');
    run("INSERT OR IGNORE INTO users(email,name,password,role,verified_at) VALUES (?,?,?,'super',CURRENT_TIMESTAMP)",
      email, 'Platform administrator', passwordHash(config.adminPassword));
  }
  const settings = (key, fallback = '') => get('SELECT value FROM settings WHERE key=?', key)?.value || fallback;
  const setting = (key, value) => run('INSERT INTO settings VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', key, value);
  const metric = (name) => run("INSERT INTO metrics(day,name) VALUES(date('now'),?) ON CONFLICT DO UPDATE SET count=count+1", name);
  const audit = (actor, action, target) => run('INSERT INTO audit(actor_id,action,target) VALUES (?,?,?)', actor, action, String(target));
  const mail = (recipient, subject, body, kind = 'transactional') =>
    run('INSERT INTO outbox(recipient,subject,body,kind) VALUES (?,?,?,?)', recipient, subject, body, kind);
  return { database, get, all, run, transaction, settings, setting, metric, audit, mail };
}
