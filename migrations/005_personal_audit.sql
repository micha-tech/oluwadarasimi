CREATE TABLE audit_interests (
  id INTEGER PRIMARY KEY,
  cohort TEXT NOT NULL,
  first_name TEXT NOT NULL,
  email TEXT NOT NULL COLLATE NOCASE,
  source TEXT NOT NULL,
  notice_version TEXT NOT NULL,
  mentorship_opt_in INTEGER NOT NULL CHECK(mentorship_opt_in IN (0,1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  withdrawn_at TEXT,
  UNIQUE(cohort,email)
);

CREATE TABLE audit_receipts (
  token_hash TEXT PRIMARY KEY,
  interest_id INTEGER NOT NULL REFERENCES audit_interests(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);
CREATE INDEX audit_receipts_expiration ON audit_receipts(expires_at);
ALTER TABLE outbox ADD COLUMN reply_to TEXT;
