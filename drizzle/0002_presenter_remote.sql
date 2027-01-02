-- One replaceable, expiring presenter-control session per signed-in Site identity.
-- Secrets are stored only as SHA-256 hashes; no presentation or audio data.
CREATE TABLE presenter_remotes (
 id TEXT PRIMARY KEY,
 owner TEXT NOT NULL UNIQUE,
 host_hash TEXT NOT NULL,
 invite_hash TEXT,
 invite_expires INTEGER NOT NULL,
 phone_hash TEXT,
 expires INTEGER NOT NULL,
 lease INTEGER NOT NULL,
 slide_index INTEGER NOT NULL,
 slide_count INTEGER NOT NULL,
 pointer INTEGER NOT NULL DEFAULT 0,
 ai INTEGER NOT NULL DEFAULT 0,
 seq INTEGER NOT NULL DEFAULT 0,
 pending TEXT,
 pending_at INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE INDEX presenter_remote_expiry ON presenter_remotes(expires,lease);
