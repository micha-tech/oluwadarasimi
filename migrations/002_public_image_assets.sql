ALTER TABLE assets ADD COLUMN public_image INTEGER NOT NULL DEFAULT 0 CHECK(public_image IN (0,1));
