// Question cards from the producer. Admins upload checked cards from the review
// spreadsheet on the Cards page; every reporter's phone picks them up when it syncs.
import { json, readJson, fail, str } from "./util.js";
import { isAdmin } from "./auth.js";
import SEED, { SWAPS, DROPPED } from "./seed-cards.js";

const MAX_BATCH = 200;

// Makes the cards table if it isn't there yet, and loads the built-in approved questions for
// any game that has no cards at all yet (so a fresh database, or a new game such as Fakọyọ,
// needs no SQL and no upload). Runs once per server instance; never touches a game that
// already has cards, even ones taken out of use.
// Also upgrades tables made before Fakọyọ, whose game column only allowed 'p' and 'k'.
let ready = null;
export function ensureCards(env) {
  return (ready ||= (async () => {
    await env.DB.batch([
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS cards (
        id TEXT PRIMARY KEY, game TEXT NOT NULL,
        q1 TEXT NOT NULL, a1 TEXT NOT NULL,
        q2 TEXT NOT NULL DEFAULT '', a2 TEXT NOT NULL DEFAULT '',
        q3 TEXT NOT NULL DEFAULT '', a3 TEXT NOT NULL DEFAULT '',
        active INTEGER NOT NULL DEFAULT 1, updated_at INTEGER NOT NULL)`),
      env.DB.prepare("CREATE INDEX IF NOT EXISTS cards_updated ON cards(updated_at)"),
    ]);
    await allowAllGames(env);
    const { results } = await env.DB.prepare("SELECT DISTINCT game FROM cards").all();
    const have = new Set(results.map((r) => r.game));
    const load = SEED.filter(([, game]) => !have.has(game));
    const now = Date.now();
    for (let i = 0; i < load.length; i += 100)
      await env.DB.batch(load.slice(i, i + 100).map(([id, game, q, a]) =>
        env.DB.prepare("INSERT OR IGNORE INTO cards (id, game, q1, a1, active, updated_at) VALUES (?, ?, ?, ?, 1, ?)").bind(id, game, q, a, now)));
    await applyOnce(env);
    await deleteOutOfUse(env);
  })().catch((e) => { ready = null; throw e; }));
}

// A one-time update to a database that already has cards, run once per database (recorded in
// the done_once table). December 2026: the approved lists are applied as an upload would be:
// - each English question now written in Yoruba is swapped for its Yoruba version (the old
//   one is taken out of use; the new one is in use if the old one was);
// - every other question on the lists is added if missing, and gets the list's answer;
// - Fakọyọ drafts that were not approved are taken out of use.
// Questions not on the lists (typed in on the Cards page) are left alone.
const ONCE = "approved-lists-2026-12";
async function applyOnce(env) {
  const DB = env.DB;
  await DB.prepare("CREATE TABLE IF NOT EXISTS done_once (name TEXT PRIMARY KEY, at INTEGER NOT NULL)").run();
  if (await DB.prepare("SELECT 1 AS x FROM done_once WHERE name = ?").bind(ONCE).first()) return;
  const { results } = await DB.prepare("SELECT id, active, a1 FROM cards").all();
  const have = new Map(results.map((r) => [r.id, r]));
  const now = Date.now();
  const target = new Map(SWAPS.map(([old, nu]) => [nu, have.get(old)]));
  const ops = [];
  for (const [id, game, q, a] of SEED) {
    const cur = have.get(id);
    if (cur) {
      if (cur.a1 !== a) ops.push(DB.prepare("UPDATE cards SET a1 = ?, updated_at = ? WHERE id = ?").bind(a, now, id));
      continue;
    }
    const old = target.get(id);
    const active = old ? (old.active ? 1 : 0) : 1;
    ops.push(DB.prepare("INSERT OR IGNORE INTO cards (id, game, q1, a1, active, updated_at) VALUES (?, ?, ?, ?, ?, ?)").bind(id, game, q, a, active, now));
  }
  for (const [old, nu] of SWAPS) {
    if (old === nu || !have.get(old)?.active) continue;
    ops.push(DB.prepare("UPDATE cards SET active = 0, updated_at = ? WHERE id = ?").bind(now, old));
  }
  for (const id of DROPPED)
    if (have.get(id)?.active) ops.push(DB.prepare("UPDATE cards SET active = 0, updated_at = ? WHERE id = ?").bind(now, id));
  for (let i = 0; i < ops.length; i += 100) await DB.batch(ops.slice(i, i + 100));
  await DB.prepare("INSERT OR IGNORE INTO done_once (name, at) VALUES (?, ?)").bind(ONCE, now).run();
  console.log("applied once:", ONCE, ops.length, "changes");
}

// December 2026, once per database, after applyOnce: the producer asked for every question
// that is out of use to be deleted for good. The time is kept in card_meta so a phone that
// last synced before it gets the whole list again (it would never hear of a deleted card).
const DELETE_ONCE = "delete-out-of-use-2026-12";
async function deleteOutOfUse(env) {
  const DB = env.DB;
  await DB.prepare("CREATE TABLE IF NOT EXISTS card_meta (name TEXT PRIMARY KEY, at INTEGER NOT NULL)").run();
  if (await DB.prepare("SELECT 1 AS x FROM done_once WHERE name = ?").bind(DELETE_ONCE).first()) return;
  const now = Date.now();
  const { n } = await DB.prepare("SELECT COUNT(*) AS n FROM cards WHERE active = 0").first();
  const done = DB.prepare("INSERT OR IGNORE INTO done_once (name, at) VALUES (?, ?)").bind(DELETE_ONCE, now);
  if (!n) return done.run(); // nothing to delete: phones need no fresh list
  await DB.batch([
    DB.prepare("DELETE FROM cards WHERE active = 0"),
    DB.prepare("INSERT OR REPLACE INTO card_meta (name, at) VALUES ('deleted_at', ?)").bind(now),
    done,
  ]);
  console.log("deleted out-of-use questions:", n);
}

function requireAdmin(user) {
  if (!user) fail(401, "signed_out", "Please sign in.");
  if (!isAdmin(user)) fail(403, "forbidden", "Admins only.");
}

// Tables made before Fakọyọ had CHECK (game IN ('p','k')). SQLite can't change a CHECK, so
// such a table is copied into a new one without it, in one transaction (all or nothing).
const GAMES = ["p", "k", "f"];
const PREFIX = { p: "P-", k: "K-", f: "F-" };
const PLAYS_COLS = "id, user_id, reporter, t, city, loc, game, card, card_label, marks, outcome, paid, note, deleted, decided_by, updated_at, srv_at";
async function allowAllGames(env) {
  const { results } = await env.DB.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name IN ('plays', 'cards')").all();
  for (const t of results) {
    if (!/IN\s*\(\s*'p'\s*,\s*'k'\s*\)/.test(t.sql)) continue;
    const ddl = t.name === "plays"
      ? `CREATE TABLE plays_new (
          id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), reporter TEXT NOT NULL DEFAULT '',
          t INTEGER NOT NULL, city TEXT NOT NULL DEFAULT '', loc TEXT NOT NULL DEFAULT '', game TEXT NOT NULL,
          card TEXT NOT NULL DEFAULT '', card_label TEXT NOT NULL DEFAULT '', marks TEXT NOT NULL DEFAULT '',
          outcome TEXT NOT NULL CHECK (outcome IN ('win','lose','check')), paid INTEGER NOT NULL DEFAULT 0,
          note TEXT NOT NULL DEFAULT '', deleted INTEGER NOT NULL DEFAULT 0, decided_by TEXT,
          updated_at INTEGER NOT NULL, srv_at INTEGER NOT NULL)`
      : `CREATE TABLE cards_new (
          id TEXT PRIMARY KEY, game TEXT NOT NULL, q1 TEXT NOT NULL, a1 TEXT NOT NULL,
          q2 TEXT NOT NULL DEFAULT '', a2 TEXT NOT NULL DEFAULT '', q3 TEXT NOT NULL DEFAULT '', a3 TEXT NOT NULL DEFAULT '',
          active INTEGER NOT NULL DEFAULT 1, updated_at INTEGER NOT NULL)`;
    const cols = t.name === "plays" ? PLAYS_COLS : "id, game, q1, a1, q2, a2, q3, a3, active, updated_at";
    const idx = t.name === "plays"
      ? ["CREATE INDEX IF NOT EXISTS plays_t ON plays(t)", "CREATE INDEX IF NOT EXISTS plays_user_srv ON plays(user_id, srv_at)"]
      : ["CREATE INDEX IF NOT EXISTS cards_updated ON cards(updated_at)"];
    await env.DB.batch([
      env.DB.prepare("PRAGMA defer_foreign_keys = on"),
      env.DB.prepare(`DROP TABLE IF EXISTS ${t.name}_new`),
      env.DB.prepare(ddl),
      env.DB.prepare(`INSERT INTO ${t.name}_new (${cols}) SELECT ${cols} FROM ${t.name}`),
      env.DB.prepare(`DROP TABLE ${t.name}`),
      env.DB.prepare(`ALTER TABLE ${t.name}_new RENAME TO ${t.name}`),
      ...idx.map((x) => env.DB.prepare(x)),
    ]);
    console.log("upgraded table for Fakọyọ:", t.name);
  }
}

// For phones: cards changed since `since` (ms). On a first fetch only live cards are sent.
// Returns { cards, all }. all = true means "this is the whole list: drop any producer's
// card not in it" (for a phone that last synced before questions were deleted).
export async function changedSince(env, since) {
  await ensureCards(env);
  const meta = await env.DB.prepare("SELECT at FROM card_meta WHERE name = 'deleted_at'").first().catch(() => null);
  const all = since > 0 && meta && since <= meta.at;
  if (all) since = 0;
  const sql = since > 0
    ? "SELECT * FROM cards WHERE updated_at > ? ORDER BY updated_at LIMIT 3000"
    : "SELECT * FROM cards WHERE active = 1 AND updated_at > ? ORDER BY updated_at LIMIT 3000";
  const { results } = await env.DB.prepare(sql).bind(since).all();
  return { cards: results.map(toPhone), all: !!all };
}
function toPhone(c) {
  const base = { id: "b-" + c.id, active: !!c.active };
  // Paríẹ̀ cards, and Kájúẹ̀ single questions (the phone deals three per play)
  // Paríẹ̀ and Fakọyọ cards, and Kájúẹ̀ single questions (the phone deals three per play)
  return c.game !== "k" || !c.q2
    ? { ...base, game: c.game, q: c.q1, a: c.a1 }
    : { ...base, game: "k", qs: [{ q: c.q1, a: c.a1 }, { q: c.q2, a: c.a2 }, { q: c.q3, a: c.a3 }] };
}

// GET /api/admin/cards
export async function list(request, env, user) {
  requireAdmin(user);
  await ensureCards(env);
  const { results } = await env.DB.prepare("SELECT id, game, q1, a1, q2, a2, q3, a3, active, updated_at FROM cards ORDER BY id").all();
  return json({ ok: true, cards: results });
}

// POST /api/admin/cards/import  { cards: [{ id, game, q1, a1, q2, a2, q3, a3 }] }
// Adds new cards and updates existing ones (matched by Card ID). Uploading a card again
// switches it back on.
export async function importCards(request, env, user) {
  requireAdmin(user);
  const b = await readJson(request);
  const rows = Array.isArray(b.cards) ? b.cards : [];
  if (!rows.length) fail(400, "no_cards", "There were no cards to load.");
  await ensureCards(env);
  if (rows.length > MAX_BATCH) fail(400, "too_many", `Send at most ${MAX_BATCH} cards at a time.`);
  const now = Date.now();
  const bad = [];
  const stmts = [];
  rows.forEach((r, i) => {
    const id = str(r.id, 40);
    const game = GAMES.includes(r.game) ? r.game : "";
    const f = ["q1", "a1", "q2", "a2", "q3", "a3"].map((k) => str(r[k], 300));
    // Kájúẹ̀: either one question (dealt three at a time) or a full set of three
    const need = game !== "k" || !(f[2] || f[3] || f[4] || f[5]) ? 2 : 6;
    if (!/^[\w-]{1,40}$/.test(id) || !game || f.slice(0, need).some((x) => !x)) { bad.push(id || `#${i + 1}`); return; }
    if (need === 2) f.fill("", 2);
    stmts.push(
      env.DB.prepare(
        `INSERT INTO cards (id, game, q1, a1, q2, a2, q3, a3, active, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
         ON CONFLICT (id) DO UPDATE SET game = excluded.game, q1 = excluded.q1, a1 = excluded.a1, q2 = excluded.q2, a2 = excluded.a2,
           q3 = excluded.q3, a3 = excluded.a3, active = 1, updated_at = excluded.updated_at
         WHERE cards.game != excluded.game OR cards.q1 != excluded.q1 OR cards.a1 != excluded.a1 OR cards.q2 != excluded.q2
           OR cards.a2 != excluded.a2 OR cards.q3 != excluded.q3 OR cards.a3 != excluded.a3 OR cards.active = 0`
      ).bind(id, game, ...f, now)
    );
  });
  let changed = 0;
  if (stmts.length) {
    const res = await env.DB.batch(stmts);
    changed = res.reduce((n, r) => n + (r.meta && r.meta.changes ? r.meta.changes : 0), 0);
  }
  return json({ ok: true, loaded: stmts.length, changed, bad });
}

// POST /api/admin/cards/add  { game: "p"|"k"|"f", q, a }  — one question typed in by an admin.
// Its Card ID comes from the wording, the same way a spreadsheet upload makes it, so the
// same question uploaded later updates this card instead of adding a copy.
export async function addCard(request, env, user) {
  requireAdmin(user);
  const b = await readJson(request);
  const game = GAMES.includes(b.game) ? b.game : "";
  const q = str(b.q, 300).normalize("NFC"), a = str(b.a, 300).normalize("NFC");
  if (!game || !q || !a) fail(400, "missing", "Fill in the question and the answer.");
  await ensureCards(env);
  const id = await hashId(PREFIX[game], q);
  const old = await env.DB.prepare("SELECT a1, active FROM cards WHERE id = ?").bind(id).first();
  if (old && old.active && old.a1 === a) return json({ ok: true, id, status: "same" });
  await env.DB.prepare(
    `INSERT INTO cards (id, game, q1, a1, active, updated_at) VALUES (?, ?, ?, ?, 1, ?)
     ON CONFLICT (id) DO UPDATE SET q1 = excluded.q1, a1 = excluded.a1, q2 = '', a2 = '', q3 = '', a3 = '', active = 1, updated_at = excluded.updated_at`
  ).bind(id, game, q, a, Date.now()).run();
  return json({ ok: true, id, status: !old ? "added" : !old.active ? "back" : old.a1 !== a ? "updated" : "same" });
}
// POST /api/admin/cards/edit  { id, q, a }  — an admin corrects a question or its answer.
// A change of tone marks, capitals or spacing, or of the answer only, keeps the Card ID.
// A reworded question gets the ID its new wording would get from an upload (so a later
// upload of the sheet updates it rather than adding a copy), and the old ID is taken out.
export async function editCard(request, env, user) {
  requireAdmin(user);
  const b = await readJson(request);
  const id = str(b.id, 40);
  const q = str(b.q, 300).normalize("NFC"), a = str(b.a, 300).normalize("NFC");
  if (!q || !a) fail(400, "missing", "Fill in the question and the answer.");
  await ensureCards(env);
  const old = await env.DB.prepare("SELECT * FROM cards WHERE id = ?").bind(id).first();
  if (!old) fail(404, "not_found", "That card isn't there any more. Reload the page.");
  if (old.q2) fail(400, "set", "This is an old three-question set. Take it out of use and add its questions one by one instead.");
  if (old.q1 === q && old.a1 === a) return json({ ok: true, id, status: "same" });
  const now = Date.now();
  const newId = /^[PKF]-[0-9a-f]{10}$/.test(id) ? await hashId(PREFIX[old.game], q) : id;
  if (newId === id) {
    await env.DB.prepare("UPDATE cards SET q1 = ?, a1 = ?, active = 1, updated_at = ? WHERE id = ?").bind(q, a, now, id).run();
    return json({ ok: true, id, status: "updated" });
  }
  const clash = await env.DB.prepare("SELECT active FROM cards WHERE id = ?").bind(newId).first();
  if (clash && clash.active) fail(409, "exists", "Another card already has that question. Search for it, or change this one differently.");
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO cards (id, game, q1, a1, active, updated_at) VALUES (?, ?, ?, ?, 1, ?)
       ON CONFLICT (id) DO UPDATE SET q1 = excluded.q1, a1 = excluded.a1, q2 = '', a2 = '', q3 = '', a3 = '', active = 1, updated_at = excluded.updated_at`
    ).bind(newId, old.game, q, a, now),
    env.DB.prepare("UPDATE cards SET active = 0, updated_at = ? WHERE id = ?").bind(now, id),
  ]);
  return json({ ok: true, id: newId, status: "reworded" });
}

// Same as the Cards page's hashId: SHA-1 of the question without tone marks, first 5 bytes.
async function hashId(prefix, text) {
  const t = String(text || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase().replace(/\s+/g, " ");
  const buf = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(t));
  return prefix + [...new Uint8Array(buf)].slice(0, 5).map((x) => x.toString(16).padStart(2, "0")).join("");
}

// POST /api/admin/cards/retire  { ids: [...] }  — take many cards out of use at once
// (used when a full card list is uploaded: cards not in it stop being used).
export async function retire(request, env, user) {
  requireAdmin(user);
  const b = await readJson(request);
  const ids = (Array.isArray(b.ids) ? b.ids : []).map((x) => str(x, 40)).filter(Boolean).slice(0, 500);
  if (!ids.length) return json({ ok: true, retired: 0 });
  const now = Date.now();
  const res = await env.DB.batch(ids.map((id) => env.DB.prepare("UPDATE cards SET active = 0, updated_at = ? WHERE id = ? AND active = 1").bind(now, id)));
  return json({ ok: true, retired: res.reduce((n, r) => n + (r.meta && r.meta.changes ? r.meta.changes : 0), 0) });
}

// POST /api/admin/cards/active  { id, active }  — take a card out of use, or put it back.
export async function setActive(request, env, user) {
  requireAdmin(user);
  const b = await readJson(request);
  const row = await env.DB.prepare("UPDATE cards SET active = ?, updated_at = ? WHERE id = ? RETURNING id")
    .bind(b.active === false ? 0 : 1, Date.now(), str(b.id, 40))
    .first();
  if (!row) fail(404, "not_found", "That card isn't there any more. Reload the page.");
  return json({ ok: true });
}
