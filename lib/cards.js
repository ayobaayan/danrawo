// Question cards from the producer. Admins upload checked cards from the review
// spreadsheet on the Cards page; every reporter's phone picks them up when it syncs.
import { json, readJson, fail, str } from "./util.js";
import { isAdmin } from "./auth.js";
import SEED from "./seed-cards.js";

const MAX_BATCH = 200;

// Makes the cards table if it isn't there yet, and fills an empty one with the built-in
// reviewed question list, so a fresh database needs no SQL and no upload. Runs once per
// server instance; never touches a table that already has cards.
let ready = null;
export function ensureCards(env) {
  return (ready ||= (async () => {
    await env.DB.batch([
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS cards (
        id TEXT PRIMARY KEY, game TEXT NOT NULL CHECK (game IN ('p','k')),
        q1 TEXT NOT NULL, a1 TEXT NOT NULL,
        q2 TEXT NOT NULL DEFAULT '', a2 TEXT NOT NULL DEFAULT '',
        q3 TEXT NOT NULL DEFAULT '', a3 TEXT NOT NULL DEFAULT '',
        active INTEGER NOT NULL DEFAULT 1, updated_at INTEGER NOT NULL)`),
      env.DB.prepare("CREATE INDEX IF NOT EXISTS cards_updated ON cards(updated_at)"),
    ]);
    const has = await env.DB.prepare("SELECT 1 AS x FROM cards LIMIT 1").first();
    if (has) return;
    const now = Date.now();
    for (let i = 0; i < SEED.length; i += 100)
      await env.DB.batch(SEED.slice(i, i + 100).map(([id, game, q, a]) =>
        env.DB.prepare("INSERT OR IGNORE INTO cards (id, game, q1, a1, active, updated_at) VALUES (?, ?, ?, ?, 1, ?)").bind(id, game, q, a, now)));
  })().catch((e) => { ready = null; throw e; }));
}

function requireAdmin(user) {
  if (!user) fail(401, "signed_out", "Please sign in.");
  if (!isAdmin(user)) fail(403, "forbidden", "Admins only.");
}

// For phones: cards changed since `since` (ms). On a first fetch only live cards are sent.
export async function changedSince(env, since) {
  await ensureCards(env);
  const sql = since > 0
    ? "SELECT * FROM cards WHERE updated_at > ? ORDER BY updated_at LIMIT 3000"
    : "SELECT * FROM cards WHERE active = 1 AND updated_at > ? ORDER BY updated_at LIMIT 3000";
  const { results } = await env.DB.prepare(sql).bind(since).all();
  return results.map(toPhone);
}
function toPhone(c) {
  const base = { id: "b-" + c.id, active: !!c.active };
  // Paríẹ̀ cards, and Kájúẹ̀ single questions (the phone deals three per play)
  return c.game === "p" || !c.q2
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
    const game = r.game === "k" ? "k" : r.game === "p" ? "p" : "";
    const f = ["q1", "a1", "q2", "a2", "q3", "a3"].map((k) => str(r[k], 300));
    // Kájúẹ̀: either one question (dealt three at a time) or a full set of three
    const need = game === "p" || !(f[2] || f[3] || f[4] || f[5]) ? 2 : 6;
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
