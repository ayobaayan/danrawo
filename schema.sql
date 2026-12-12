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

-- Plays, sent from reporters' phones so admins can see them on the Plays page.
-- (Added after launch: if the database already exists, run just the lines from here down.)
CREATE TABLE IF NOT EXISTS plays (
  id          TEXT PRIMARY KEY,          -- made on the phone
  user_id     INTEGER NOT NULL REFERENCES users(id),
  reporter    TEXT NOT NULL DEFAULT '',  -- the name typed on the phone
  t           INTEGER NOT NULL,          -- when it was played (ms since 1970)
  city        TEXT NOT NULL DEFAULT '',
  loc         TEXT NOT NULL DEFAULT '',
  game        TEXT NOT NULL,                 -- 'p' Paríẹ̀, 'k' Kájúẹ̀, 'f' Fakọyọ
  card        TEXT NOT NULL DEFAULT '',
  card_label  TEXT NOT NULL DEFAULT '',
  marks       TEXT NOT NULL DEFAULT '',
  outcome     TEXT NOT NULL CHECK (outcome IN ('win','lose','check')),
  paid        INTEGER NOT NULL DEFAULT 0,
  note        TEXT NOT NULL DEFAULT '',
  deleted     INTEGER NOT NULL DEFAULT 0,
  decided_by  TEXT,                      -- admin who answered a "We'll check"
  updated_at  INTEGER NOT NULL,          -- last change, ms (newest change wins)
  srv_at      INTEGER NOT NULL           -- when the server last saved it, ms
);
CREATE INDEX IF NOT EXISTS plays_t ON plays(t);
CREATE INDEX IF NOT EXISTS plays_user_srv ON plays(user_id, srv_at);

-- Each reporter's prize float, as set on their phone.
CREATE TABLE IF NOT EXISTS reporter_floats (
  user_id     INTEGER PRIMARY KEY REFERENCES users(id),
  amount      INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);

-- Question cards from the producer, sent to every reporter's phone.
-- (Added after the plays tables: if the database already exists, run just this part.)
CREATE TABLE IF NOT EXISTS cards (
  id          TEXT PRIMARY KEY,          -- e.g. P001, K001 (from the spreadsheet)
  game        TEXT NOT NULL,                 -- 'p' Paríẹ̀, 'k' Kájúẹ̀, 'f' Fakọyọ
  q1 TEXT NOT NULL, a1 TEXT NOT NULL,    -- Paríẹ̀ uses only q1/a1
  q2 TEXT NOT NULL DEFAULT '', a2 TEXT NOT NULL DEFAULT '',
  q3 TEXT NOT NULL DEFAULT '', a3 TEXT NOT NULL DEFAULT '',
  active      INTEGER NOT NULL DEFAULT 1,
  updated_at  INTEGER NOT NULL           -- ms; phones fetch what changed since their last look
);
CREATE INDEX IF NOT EXISTS cards_updated ON cards(updated_at);
