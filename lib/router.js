// Maps /api/... URLs to handlers. Same shape as Kíláàsì LMS's router.
import { json, HttpError } from "./util.js";
import { currentUser, requestLink, verifyLink, verifyCode, googleStart, googleCallback, logout, me } from "./auth.js";
import * as admin from "./admin.js";
import * as plays from "./plays.js";
import * as cards from "./cards.js";

// [method, path, handler, needsUser]
const ROUTES = [
  ["POST", "/api/auth/email", requestLink, false],
  ["POST", "/api/auth/verify", verifyLink, false],
  ["POST", "/api/auth/code", verifyCode, false],
  ["GET", "/api/auth/google", googleStart, false],
  ["GET", "/api/auth/google/callback", googleCallback, false],
  ["POST", "/api/auth/logout", logout, false],

  ["GET", "/api/me", me],
  ["GET", "/api/admin/staff", admin.listStaff],
  ["POST", "/api/admin/staff", admin.saveStaff],
  ["POST", "/api/admin/access", admin.setAccess],
  ["POST", "/api/plays/sync", plays.sync],
  ["GET", "/api/admin/plays", plays.list],
  ["POST", "/api/admin/plays/decide", plays.decide],
  ["GET", "/api/admin/cards", cards.list],
  ["POST", "/api/admin/cards/import", cards.importCards],
  ["POST", "/api/admin/cards/add", cards.addCard],
  ["POST", "/api/admin/cards/edit", cards.editCard],
  ["POST", "/api/admin/cards/active", cards.setActive],
  ["POST", "/api/admin/cards/retire", cards.retire],
].map(([method, path, handler, needsUser = true]) => ({ method, path, handler, needsUser }));

export async function route(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "");
  try {
    if (!env.DB) return json({ ok: false, error: "db_not_configured", message: "The D1 database isn't connected yet (binding DB)." }, 503);

    // Basic CSRF guard: changes must come from our own pages.
    if (request.method !== "GET" && request.method !== "HEAD") {
      const origin = request.headers.get("Origin");
      if (origin && origin !== url.origin) return json({ ok: false, error: "bad_origin" }, 403);
    }

    const matches = ROUTES.filter((r) => r.path === path);
    if (!matches.length) return json({ ok: false, error: "not_found" }, 404);
    const r = matches.find((x) => x.method === request.method);
    if (!r) return json({ ok: false, error: "method_not_allowed" }, 405);
    if (!r.needsUser) return await r.handler(request, env);
    const user = await currentUser(request, env);
    return await r.handler(request, env, user);
  } catch (err) {
    if (err instanceof HttpError) return json({ ok: false, error: err.code, message: err.message }, err.status);
    if (/no such table: (plays|reporter_floats|cards)/.test(String(err && err.message)))
      return json({ ok: false, error: "table_missing", message: "A new table isn't in the database yet. Run the new part of schema.sql in the D1 Console." }, 503);
    console.log("api error", path, err && err.stack ? err.stack : String(err));
    return json({ ok: false, error: "server_error", message: "Something went wrong. Please try again." }, 500);
  }
}
