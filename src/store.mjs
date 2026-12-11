import { chmodSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { root } from './config.mjs';
import { passwordHash } from './security.mjs';
import { createStore, loadMigrations } from './database.mjs';

export function openStore(config) {
  mkdirSync(join(config.dataDir, 'files'), { recursive: true, mode: 0o700 });
  const databasePath = join(config.dataDir,'builder.sqlite');
  const database = new DatabaseSync(databasePath);
  chmodSync(databasePath,0o600);
  const store = createStore(database, loadMigrations(join(root, 'migrations')));
  const { get, run } = store;
  if (config.adminEmail && config.adminPassword && !get("SELECT 1 FROM users WHERE role='super'")) {
    if (config.adminPassword.length < 12) throw new Error('ADMIN_PASSWORD requires at least 12 characters');
    const email = config.adminEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Invalid ADMIN_EMAIL');
    run("INSERT OR IGNORE INTO users(email,name,password,role,verified_at) VALUES (?,?,?,'super',CURRENT_TIMESTAMP)",
      email, 'Platform administrator', passwordHash(config.adminPassword));
  }
  return store;
}
