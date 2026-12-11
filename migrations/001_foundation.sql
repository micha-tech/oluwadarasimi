CREATE TABLE users (
  id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE COLLATE NOCASE, name TEXT NOT NULL,
  password TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'user' CHECK(role IN
    ('user','super','admin','editor','membership','events','moderator')),
  verified_at TEXT, suspended INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE sessions (
  token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires TEXT NOT NULL
);
CREATE TABLE account_tokens (
  token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK(purpose IN ('verify','reset')), expires TEXT NOT NULL
);
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE page_sections (
  key TEXT PRIMARY KEY, title TEXT NOT NULL, body TEXT NOT NULL DEFAULT '', image TEXT NOT NULL DEFAULT ''
);
CREATE TABLE applications (
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL UNIQUE REFERENCES users(id),
  statement TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE memberships (
  user_id INTEGER PRIMARY KEY REFERENCES users(id), status TEXT NOT NULL CHECK(status IN ('active','expired','suspended')),
  expires TEXT, payment_status TEXT NOT NULL DEFAULT 'not_required' CHECK(payment_status IN ('not_required','pending','paid')),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE invitations (
  token TEXT PRIMARY KEY, email TEXT NOT NULL, expires TEXT NOT NULL, used_at TEXT
);
CREATE TABLE assets (
  id TEXT PRIMARY KEY, original_name TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL,
  owner_id INTEGER NOT NULL REFERENCES users(id), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE entries (
  id INTEGER PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('journal','resources','media','teachings','sessions','announcements')),
  slug TEXT NOT NULL, title TEXT NOT NULL, excerpt TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT '', author TEXT NOT NULL DEFAULT '', image TEXT NOT NULL DEFAULT '',
  link TEXT NOT NULL DEFAULT '', asset_id TEXT REFERENCES assets(id),
  status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published')),
  access TEXT NOT NULL DEFAULT 'public' CHECK(access IN ('public','registered','member','admin')),
  featured INTEGER NOT NULL DEFAULT 0, published_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  seo_title TEXT NOT NULL DEFAULT '', seo_description TEXT NOT NULL DEFAULT '',
  UNIQUE(kind, slug)
);
CREATE TABLE tags (name TEXT PRIMARY KEY COLLATE NOCASE);
CREATE TABLE entry_tags (
  entry_id INTEGER NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
  tag TEXT NOT NULL REFERENCES tags(name), PRIMARY KEY(entry_id, tag)
);
CREATE INDEX entries_browse ON entries(kind,status,access,published_at);
CREATE TABLE events (
  id INTEGER PRIMARY KEY, slug TEXT NOT NULL UNIQUE, title TEXT NOT NULL, excerpt TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '', category TEXT NOT NULL DEFAULT '', image TEXT NOT NULL DEFAULT '',
  starts TEXT NOT NULL, ends TEXT, deadline TEXT, venue TEXT NOT NULL DEFAULT '', online_url TEXT NOT NULL DEFAULT '',
  capacity INTEGER CHECK(capacity > 0), approval INTEGER NOT NULL DEFAULT 0,
  waitlist INTEGER NOT NULL DEFAULT 1, question TEXT NOT NULL DEFAULT '',
  access TEXT NOT NULL DEFAULT 'public' CHECK(access IN ('public','registered','member')),
  status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published'))
);
CREATE INDEX events_start ON events(status,starts);
CREATE TABLE registrations (
  id INTEGER PRIMARY KEY, event_id INTEGER NOT NULL REFERENCES events(id), user_id INTEGER REFERENCES users(id),
  name TEXT NOT NULL, email TEXT NOT NULL COLLATE NOCASE, answer TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK(status IN ('confirmed','pending','waitlisted','cancelled','rejected','attended')),
  cancel_token TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(event_id,email)
);
CREATE INDEX registrations_capacity ON registrations(event_id,status,id);
CREATE TABLE subscribers (
  id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE COLLATE NOCASE, active INTEGER NOT NULL DEFAULT 1,
  consent_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, unsubscribed_at TEXT, token TEXT NOT NULL UNIQUE,
  segment TEXT NOT NULL DEFAULT 'general'
);
CREATE TABLE campaigns (
  id INTEGER PRIMARY KEY, title TEXT NOT NULL, body TEXT NOT NULL, segment TEXT NOT NULL DEFAULT '',
  sent_at TEXT
);
CREATE TABLE enquiries (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL, subject TEXT NOT NULL, message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE topics (
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), title TEXT NOT NULL,
  body TEXT NOT NULL, space TEXT NOT NULL DEFAULT 'General', locked INTEGER NOT NULL DEFAULT 0,
  hidden INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE replies (
  id INTEGER PRIMARY KEY, topic_id INTEGER NOT NULL REFERENCES topics(id), user_id INTEGER NOT NULL REFERENCES users(id),
  body TEXT NOT NULL, hidden INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE profiles (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, bio TEXT NOT NULL DEFAULT '',
  participation INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE outbox (
  id INTEGER PRIMARY KEY, recipient TEXT NOT NULL, subject TEXT NOT NULL, body TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('transactional','marketing')), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  sent_at TEXT, last_error TEXT
);
CREATE TABLE audit (
  id INTEGER PRIMARY KEY, actor_id INTEGER REFERENCES users(id), action TEXT NOT NULL,
  target TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE metrics (
  day TEXT NOT NULL, name TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 1, PRIMARY KEY(day,name)
);
CREATE TABLE event_reminders (
  registration_id INTEGER PRIMARY KEY REFERENCES registrations(id), queued_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
