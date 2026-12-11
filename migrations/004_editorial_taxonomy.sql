CREATE TABLE content_categories (
  id INTEGER PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL COLLATE NOCASE,
  UNIQUE(kind,name)
);
INSERT OR IGNORE INTO content_categories(kind,name)
  SELECT kind,trim(category) FROM entries WHERE trim(category)!='';
ALTER TABLE entries ADD COLUMN category_id INTEGER REFERENCES content_categories(id);
UPDATE entries SET category_id=(SELECT id FROM content_categories WHERE kind=entries.kind AND name=trim(entries.category))
  WHERE trim(category)!='';
ALTER TABLE entries DROP COLUMN category;
ALTER TABLE entries ADD COLUMN image_alt TEXT NOT NULL DEFAULT '';
ALTER TABLE events ADD COLUMN image_alt TEXT NOT NULL DEFAULT '';
CREATE INDEX entries_category ON entries(category_id,kind);
