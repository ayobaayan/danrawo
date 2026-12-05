-- Dánrawò database (Cloudflare D1 / SQLite). Same sign-in tables as Kíláàsì LMS.
-- Run once: Cloudflare dashboard → Storage & Databases → D1 → danrawo → Console → paste this file → Execute.
-- Safe to run again: every statement uses IF NOT EXISTS.

-- Everyone who can sign in. Reporters and admins are added from the Admin page
-- (people in the ADMIN_EMAILS setting get a row the first time they sign in).
CREATE TABLE IF NOT EXISTS users (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  email       TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL DEFAULT '',
  role        TEXT NOT NULL DEFAULT 'reporter' CHECK (role IN ('reporter','admin')),
  active      INTEGER NOT NULL DEFAULT 1,  -- 0 = deactivated: can't sign in
  google_sub  TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  last_login  TEXT
);

-- Sign-in: one-time email links and browser sessions. Only SHA-256 hashes are stored.
CREATE TABLE IF NOT EXISTS login_tokens (
  token_hash  TEXT PRIMARY KEY,
  email       TEXT NOT NULL,
  expires_at  INTEGER NOT NULL,   -- unix seconds
  used        INTEGER NOT NULL DEFAULT 0,
  created_at  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS login_tokens_email ON login_tokens(email, created_at);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash  TEXT PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id),
  expires_at  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
