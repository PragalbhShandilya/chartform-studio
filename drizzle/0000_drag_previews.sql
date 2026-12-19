-- One replaceable geometry snapshot per connected editor. This table is
-- independent of saved slides, which stay in object storage.
CREATE TABLE drag_previews (
  room TEXT NOT NULL,
  editor TEXT NOT NULL,
  member TEXT NOT NULL,
  expires INTEGER NOT NULL,
  slide TEXT,
  revision INTEGER,
  seq INTEGER DEFAULT 0 NOT NULL,
  changed INTEGER DEFAULT 0 NOT NULL,
  geometry TEXT,
  PRIMARY KEY (room, editor)
);
--> statement-breakpoint
CREATE INDEX drag_expiry ON drag_previews(expires);
