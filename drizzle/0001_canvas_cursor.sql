-- Keep pointer state independent of the last AI or drag frame on this lease.
-- One replaceable record per editor. There is no pointer history.
ALTER TABLE drag_previews ADD COLUMN pointer TEXT;
