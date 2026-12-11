ALTER TABLE assets ADD COLUMN backend TEXT NOT NULL DEFAULT 'disk' CHECK(backend IN ('disk','s3'));

CREATE TABLE membership_history (
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), status TEXT NOT NULL,
  expires TEXT, payment_status TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX membership_history_by_user ON membership_history(user_id,id);
INSERT INTO membership_history(user_id,status,expires,payment_status)
  SELECT user_id,status,expires,payment_status FROM memberships;
CREATE TRIGGER membership_history_insert AFTER INSERT ON memberships
BEGIN
  INSERT INTO membership_history(user_id,status,expires,payment_status) VALUES (NEW.user_id,NEW.status,NEW.expires,NEW.payment_status);
END;
CREATE TRIGGER membership_history_update AFTER UPDATE ON memberships
WHEN NEW.status IS NOT OLD.status OR NEW.expires IS NOT OLD.expires OR NEW.payment_status IS NOT OLD.payment_status
BEGIN
  INSERT INTO membership_history(user_id,status,expires,payment_status) VALUES (NEW.user_id,NEW.status,NEW.expires,NEW.payment_status);
END;

CREATE TABLE newsletter_consent_history (
  id INTEGER PRIMARY KEY, subscriber_id INTEGER NOT NULL REFERENCES subscribers(id),
  active INTEGER NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO newsletter_consent_history(subscriber_id,active) SELECT id,active FROM subscribers;
CREATE TRIGGER subscriber_consent_insert AFTER INSERT ON subscribers
BEGIN
  INSERT INTO newsletter_consent_history(subscriber_id,active) VALUES (NEW.id,NEW.active);
END;
CREATE TRIGGER subscriber_consent_update AFTER UPDATE ON subscribers WHEN NEW.active != OLD.active
BEGIN
  INSERT INTO newsletter_consent_history(subscriber_id,active) VALUES (NEW.id,NEW.active);
END;
