// Plays: reporters' phones send their plays here, and admins see them on the Plays page.
// Phones keep working without data: plays are saved on the phone first and sent when
// there's a connection. The newest change to a play wins (updated_at, in ms).
import { json, readJson, fail, str } from "./util.js";
import { isAdmin } from "./auth.js";
import { changedSince, ensureCards } from "./cards.js";

// Prize ladder, same as the phone (public/index.html): 1st answer right banks ₦1,000; walk away
// with it, or play on and get 1 of the next 2 right for ₦3,000 (miss both: nothing).
// marks: "2" first = these rules, then y/n/c per question asked, "w" if they walked away.
// Older plays (no "2"): Paríẹ̀ 1 proverb for ₦1,000, Kájúẹ̀ 2 of 3 for ₦3,000.
// "c" (we'll check) counts as cAs: "y" = what they win if the producer says yes, "n" = if no.
// Fakọyọ: one question, right wins ₦2,000 (marks "2" then one y/n/c).
const BANK = 1000, TOP = 3000, FAK = 2000;
export function prize(game, marks, cAs) {
  const m = marks.map((x) => (x === "c" ? cAs : x));
  if (game === "f") return m.filter((x) => x !== "2")[0] === "y" ? FAK : 0;
  if (m[0] !== "2") return game === "p" ? (m[0] === "y" ? BANK : 0) : m.filter((x) => x === "y").length >= 2 ? TOP : 0;
  const q = m.slice(1).filter((x) => x !== "w");
  if (q[0] !== "y") return 0;
  if (m.includes("w")) return BANK;
  return q[1] === "y" || q[2] === "y" ? TOP : 0;
}
const MAX_BATCH = 200;
const LAGOS = 3600 * 1000; // Nigeria is UTC+1 all year

// Start and end (ms) of a month in Nigerian time. ym = "2026-12".
function monthRange(ym) {
  const [y, m] = ym.split("-").map(Number);
  return [Date.UTC(y, m - 1, 1) - LAGOS, Date.UTC(y, m, 1) - LAGOS];
}
const thisMonth = () => new Date(Date.now() + LAGOS).toISOString().slice(0, 7);

function cleanPlay(p) {
  const id = String(p.id || "");
  const t = Number(p.t), u = Number(p.u);
  if (!/^[\w-]{6,64}$/.test(id) || !Number.isFinite(t) || !Number.isFinite(u)) return null;
  if (!["p", "k", "f"].includes(p.game) || !["win", "lose", "check"].includes(p.out)) return null;
  const marks = (Array.isArray(p.marks) ? p.marks : []).filter((m) => ["2", "y", "n", "c", "w"].includes(m)).slice(0, 5).join(",");
  const paid = Math.max(0, Math.min(TOP, Math.round(Number(p.paid) || 0)));
  return {
    id, t: Math.round(t), u: Math.round(u), game: p.game, out: p.out, marks, paid,
    city: str(p.city, 80), loc: str(p.loc, 120), card: str(p.card, 200), lab: str(p.lab, 400),
    note: str(p.note, 500), rep: str(p.rep, 100),
  };
}

const toPhone = (r) => ({
  id: r.id, t: r.t, u: r.updated_at, city: r.city, loc: r.loc, game: r.game, card: r.card, lab: r.card_label,
  marks: r.marks ? r.marks.split(",") : [], out: r.outcome, paid: r.paid, note: r.note, deleted: !!r.deleted,
});

// POST /api/plays/sync  { plays:[...], deleted:[{id,u}], since, float }
// Saves the phone's changes, then sends back this reporter's plays changed since `since`
// (e.g. an admin answered a "We'll check"), and which cards have been used in each city
// this month by any reporter.
// Makes sure the tables accept every game (see cards.js); a failure here mustn't stop plays syncing.
async function ready(env) { try { await ensureCards(env); } catch (e) { console.log("tables", String(e)); } }

export async function sync(request, env, user) {
  if (!user) fail(401, "signed_out", "Please sign in.");
  await ready(env);
  const b = await readJson(request);
  const now = Date.now();
  const plays = (Array.isArray(b.plays) ? b.plays : []).slice(0, MAX_BATCH).map(cleanPlay).filter(Boolean);
  const dels = (Array.isArray(b.deleted) ? b.deleted : []).slice(0, MAX_BATCH)
    .filter((d) => d && /^[\w-]{6,64}$/.test(String(d.id)) && Number.isFinite(Number(d.u)));

  const stmts = plays.map((p) =>
    env.DB.prepare(
      `INSERT INTO plays (id, user_id, reporter, t, city, loc, game, card, card_label, marks, outcome, paid, note, updated_at, srv_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET reporter = excluded.reporter, city = excluded.city, loc = excluded.loc,
         card_label = CASE WHEN excluded.card_label = '' THEN plays.card_label ELSE excluded.card_label END,
         marks = excluded.marks, outcome = excluded.outcome, paid = excluded.paid, note = excluded.note,
         deleted = 0, updated_at = excluded.updated_at, srv_at = excluded.srv_at
       WHERE plays.user_id = excluded.user_id AND excluded.updated_at > plays.updated_at`
    ).bind(p.id, user.id, p.rep, p.t, p.city, p.loc, p.game, p.card, p.lab, p.marks, p.out, p.paid, p.note, p.u, now)
  );
  for (const d of dels) {
    stmts.push(
      env.DB.prepare("UPDATE plays SET deleted = 1, updated_at = ?, srv_at = ? WHERE id = ? AND user_id = ? AND updated_at < ?")
        .bind(Math.round(Number(d.u)), now, String(d.id), user.id, Math.round(Number(d.u)))
    );
  }
  const float = Number(b.float);
  if (Number.isFinite(float) && float >= 0) {
    stmts.push(
      env.DB.prepare(
        "INSERT INTO reporter_floats (user_id, amount, updated_at) VALUES (?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET amount = excluded.amount, updated_at = excluded.updated_at"
      ).bind(user.id, Math.min(10_000_000, Math.round(float)), now)
    );
  }
  if (stmts.length) await env.DB.batch(stmts);

  const since = Math.max(0, Number(b.since) || 0);
  const { results: mine } = await env.DB.prepare("SELECT * FROM plays WHERE user_id = ? AND srv_at > ? ORDER BY srv_at LIMIT 1000")
    .bind(user.id, since)
    .all();
  const [from, to] = monthRange(thisMonth());
  const { results: used } = await env.DB.prepare(
    "SELECT DISTINCT city, game, card, card_label AS lab FROM plays WHERE deleted = 0 AND t >= ? AND t < ?"
  )
    .bind(from, to)
    .all();
  // Producer's cards changed since this phone last looked. A missing cards table (not yet
  // set up) mustn't stop plays syncing.
  let cards = null, cardsAll = false;
  try { ({ cards, all: cardsAll } = await changedSince(env, Math.max(0, Number(b.cardsSince) || 0))); } catch (e) { console.log("cards", String(e)); }
  return json({ ok: true, now, plays: mine.map(toPhone), used, cards, cardsAll });
}

function requireAdmin(user) {
  if (!user) fail(401, "signed_out", "Please sign in.");
  if (!isAdmin(user)) fail(403, "forbidden", "Admins only.");
}

// GET /api/admin/plays?month=2026-12
export async function list(request, env, user) {
  requireAdmin(user);
  await ready(env);
  const q = new URL(request.url).searchParams.get("month");
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(q || "") ? q : thisMonth();
  const [from, to] = monthRange(month);
  const [plays, months, floats] = await env.DB.batch([
    env.DB.prepare(
      `SELECT p.id, p.t, p.city, p.loc, p.game, p.card_label AS lab, p.marks, p.outcome AS out, p.paid, p.note, p.decided_by,
              p.user_id, COALESCE(NULLIF(u.name, ''), NULLIF(p.reporter, ''), u.email) AS reporter, u.email
       FROM plays p JOIN users u ON u.id = p.user_id
       WHERE p.deleted = 0 AND p.t >= ? AND p.t < ? ORDER BY p.t DESC`
    ).bind(from, to),
    env.DB.prepare(
      "SELECT DISTINCT strftime('%Y-%m', (t + ?) / 1000, 'unixepoch') AS m FROM plays WHERE deleted = 0 ORDER BY m DESC LIMIT 36"
    ).bind(LAGOS),
    env.DB.prepare(
      "SELECT f.user_id, f.amount, COALESCE(NULLIF(u.name, ''), u.email) AS reporter FROM reporter_floats f JOIN users u ON u.id = f.user_id"
    ),
  ]);
  const ms = months.results.map((r) => r.m);
  if (!ms.includes(thisMonth())) ms.unshift(thisMonth());
  if (!ms.includes(month)) ms.push(month);
  ms.sort().reverse();
  // What each "We'll check" play pays if the producer says yes.
  for (const p of plays.results) p.if_yes = prize(p.game, p.marks ? p.marks.split(",") : [], "y");
  return json({ ok: true, month, months: ms, plays: plays.results, floats: floats.results });
}

// POST /api/admin/plays/decide  { id, out: "win" | "lose" }  — answer a "We'll check" play.
// The reporter's phone picks the decision up the next time it syncs.
export async function decide(request, env, user) {
  requireAdmin(user);
  await ready(env);
  const b = await readJson(request);
  const id = String(b.id || "");
  if (!["win", "lose"].includes(b.out)) fail(400, "bad_outcome");
  const row = await env.DB.prepare("SELECT game, outcome, note, marks FROM plays WHERE id = ? AND deleted = 0").bind(id).first();
  if (!row) fail(404, "not_found", "That play isn't there any more. Reload the page.");
  if (row.outcome !== "check") fail(409, "already_decided", "That play has already been decided. Reload the page.");
  // "Yes" counts the answers to check as right, "No" as wrong; the ladder decides the amount.
  const amount = prize(row.game, row.marks ? row.marks.split(",") : [], b.out === "win" ? "y" : "n");
  const note = amount ? (row.note ? row.note + " · " : "") + "paid by transfer" : row.note;
  const now = Date.now();
  await env.DB.prepare("UPDATE plays SET outcome = ?, paid = ?, note = ?, decided_by = ?, updated_at = ?, srv_at = ? WHERE id = ?")
    .bind(amount ? "win" : "lose", amount, note, user.email, now, now, id)
    .run();
  return json({ ok: true, paid: amount });
}
