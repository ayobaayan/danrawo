// Sign-in: email links + "Continue with Google", and browser sessions.
// Mirrors Kíláàsì LMS (lib/auth.js), with two differences:
//  - Only people an admin has added (reporters, admins) or ADMIN_EMAILS can sign in.
//    There is no family/parent equivalent, so unknown emails never get an account.
//  - Reporters stay signed in: sessions last a year and are renewed as they use the app.
import { json, redirect, readJson, randomToken, sha256, getCookie, cookie, nowSec, cleanEmail, fail, baseUrl } from "./util.js";
import { sendEmail, signInEmail } from "./email.js";

const SESSION_COOKIE = "dw_session";
const SESSION_DAYS = 365;
const RENEW_AFTER_DAYS = 7; // push the expiry forward at most once a week
const LINK_MINUTES = 30;
const LINKS_PER_HOUR = 5;
const CODE_TRIES = 5; // wrong codes allowed per email per 30 minutes
// login_tokens rows: plain hash = email link; "c:" + hash = 6-digit code (sent in the
// same email, for the iPhone home-screen app, which can't receive links); "f:" = a wrong code.
const LINK_ROW = "token_hash NOT LIKE 'c:%' AND token_hash NOT LIKE 'f:%'";

const NOT_ON_LIST_MSG = "This email isn't on the Dánrawò reporters list. Ask the producer to add you.";
const DEACTIVATED_MSG = "This account has been switched off. If you think that's a mistake, please contact the producer.";

// ---------- who is signed in ----------

// Returns the signed-in user, or null. user.renewCookie is set when the
// session was extended, so the caller can send the browser a fresh cookie.
export async function currentUser(request, env) {
  const token = getCookie(request, SESSION_COOKIE);
  if (!token) return null;
  const hash = await sha256(token);
  const row = await env.DB.prepare(
    "SELECT u.*, s.expires_at AS session_expires FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?"
  )
    .bind(hash, nowSec())
    .first();
  if (!row) return null;
  // ADMIN_EMAILS (comma-separated) are always admins, so the first admin can get in.
  if (adminEmails(env).includes(row.email)) row.role = "admin";
  else if (row.active === 0 || !["reporter", "admin"].includes(row.role)) return null;

  if (row.session_expires - nowSec() < (SESSION_DAYS - RENEW_AFTER_DAYS) * 86400) {
    await env.DB.batch([
      env.DB.prepare("UPDATE sessions SET expires_at = ? WHERE token_hash = ?").bind(nowSec() + SESSION_DAYS * 86400, hash),
      env.DB.prepare("UPDATE users SET last_login = datetime('now') WHERE id = ?").bind(row.id),
    ]);
    row.renewCookie = cookie(SESSION_COOKIE, token, { maxAge: SESSION_DAYS * 86400, secure: isHttps(request) });
  }
  return row;
}

export function adminEmails(env) {
  return String(env.ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export const isAdmin = (u) => !!u && u.role === "admin";
const isHttps = (request) => new URL(request.url).protocol === "https:";

// Who may sign in: ADMIN_EMAILS, or an active reporter/admin an admin has added.
async function signInCheck(env, email) {
  if (adminEmails(env).includes(email)) return null;
  const u = await env.DB.prepare("SELECT role, active FROM users WHERE email = ?").bind(email).first();
  if (!u || !["reporter", "admin"].includes(u.role)) return "not_on_list";
  if (u.active === 0) return "deactivated";
  return null;
}
function refuse(code) {
  if (code === "deactivated") fail(403, "deactivated", DEACTIVATED_MSG);
  fail(403, "not_on_list", NOT_ON_LIST_MSG);
}

async function startSession(request, env, email, extra = {}) {
  const problem = await signInCheck(env, email);
  if (problem) refuse(problem);
  let user = await env.DB.prepare("SELECT * FROM users WHERE email = ?").bind(email).first();
  if (!user) {
    // Only reachable for ADMIN_EMAILS signing in for the first time.
    user = await env.DB.prepare("INSERT INTO users (email, name, role) VALUES (?, ?, 'admin') RETURNING *").bind(email, extra.name || "").first();
  }
  await env.DB.prepare(
    "UPDATE users SET last_login = datetime('now'), google_sub = COALESCE(?, google_sub), name = CASE WHEN name = '' THEN ? ELSE name END WHERE id = ?"
  )
    .bind(extra.googleSub || null, extra.name || "", user.id)
    .run();

  const token = randomToken();
  await env.DB.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)")
    .bind(await sha256(token), user.id, nowSec() + SESSION_DAYS * 86400)
    .run();
  // Tidy up old rows now and then.
  await env.DB.batch([
    env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(nowSec()),
    env.DB.prepare("DELETE FROM login_tokens WHERE expires_at < ?").bind(nowSec() - 86400),
  ]);
  return cookie(SESSION_COOKIE, token, { maxAge: SESSION_DAYS * 86400, secure: isHttps(request) });
}

// ---------- email link ----------

// POST /api/auth/email  { email }
export async function requestLink(request, env) {
  const body = await readJson(request);
  const email = cleanEmail(body.email);
  if (!email) fail(400, "bad_email", "Please check the email address.");
  const problem = await signInCheck(env, email);
  if (problem) refuse(problem);

  const recent = await env.DB.prepare(`SELECT COUNT(*) AS n FROM login_tokens WHERE email = ? AND created_at > ? AND ${LINK_ROW}`)
    .bind(email, nowSec() - 3600)
    .first();
  if (recent && recent.n >= LINKS_PER_HOUR) fail(429, "too_many", "Too many sign-in emails. Please wait an hour and try again.");

  const token = randomToken();
  const code = sixDigits();
  const ins = "INSERT INTO login_tokens (token_hash, email, expires_at, created_at) VALUES (?, ?, ?, ?)";
  await env.DB.batch([
    env.DB.prepare(ins).bind(await sha256(token), email, nowSec() + LINK_MINUTES * 60, nowSec()),
    env.DB.prepare(ins).bind("c:" + (await codeHash(email, code)), email, nowSec() + LINK_MINUTES * 60, nowSec()),
  ]);

  // The link opens the sign-in page, which then POSTs the token. (Email scanners that
  // "click" links with a GET request therefore can't use up the token.)
  const link = `${baseUrl(request, env)}/signin?token=${encodeURIComponent(token)}`;

  if (env.DEV_SHOW_LINK === "1") return json({ ok: true, devLink: link, devCode: code });
  if (!env.RESEND_API_KEY) fail(503, "email_not_configured", "Email sign-in isn't set up yet. Please use Google.");

  const sent = await sendEmail(env, { to: email, ...signInEmail(link, code, LINK_MINUTES) });
  if (!sent) fail(502, "email_failed", "We couldn't send the email. Please try again in a minute.");
  return json({ ok: true });
}

// POST /api/auth/verify  { token }
export async function verifyLink(request, env) {
  const body = await readJson(request);
  const token = String(body.token || "");
  if (!token) fail(400, "bad_token");
  const hash = await sha256(token);
  // Mark used in the same statement that checks it, so a link only works once.
  const row = await env.DB.prepare(
    "UPDATE login_tokens SET used = 1 WHERE token_hash = ? AND used = 0 AND expires_at > ? RETURNING email"
  )
    .bind(hash, nowSec())
    .first();
  if (!row) fail(400, "link_expired", "That sign-in link has expired or was already used. Please ask for a new one.");
  const setCookie = await startSession(request, env, row.email);
  return json({ ok: true }, 200, { "Set-Cookie": setCookie });
}

// POST /api/auth/code  { email, code }  — the 6-digit code from the sign-in email.
// Used in the iPhone home-screen app, whose sign-in is separate from Safari's.
export async function verifyCode(request, env) {
  const body = await readJson(request);
  const email = cleanEmail(body.email);
  const code = String(body.code || "").replace(/\D/g, "");
  if (!email || code.length !== 6) fail(400, "bad_code", "Please enter the 6-digit code from the email.");
  const tries = await env.DB.prepare("SELECT COUNT(*) AS n FROM login_tokens WHERE email = ? AND token_hash LIKE 'f:%' AND created_at > ?")
    .bind(email, nowSec() - 1800)
    .first();
  if (tries && tries.n >= CODE_TRIES) fail(429, "too_many_tries", "Too many wrong codes. Please wait 30 minutes, or use the link in the email.");
  const row = await env.DB.prepare(
    "UPDATE login_tokens SET used = 1 WHERE token_hash = ? AND used = 0 AND expires_at > ? RETURNING email"
  )
    .bind("c:" + (await codeHash(email, code)), nowSec())
    .first();
  if (!row) {
    await env.DB.prepare("INSERT INTO login_tokens (token_hash, email, expires_at, used, created_at) VALUES (?, ?, ?, 1, ?)")
      .bind("f:" + randomToken(12), email, nowSec() + 1800, nowSec())
      .run();
    fail(400, "bad_code", "That code isn't right, or it has expired. Check the latest email and try again.");
  }
  const setCookie = await startSession(request, env, row.email);
  return json({ ok: true }, 200, { "Set-Cookie": setCookie });
}

function sixDigits() {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 1000000;
  return String(n).padStart(6, "0");
}
const codeHash = (email, code) => sha256(`${email}:${code}`);

// ---------- Google ----------

// GET /api/auth/google
export async function googleStart(request, env) {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return redirect("/signin?error=google_not_configured");
  const state = randomToken(16);
  const params = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: `${baseUrl(request, env)}/api/auth/google/callback`,
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
  });
  return redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`, {
    "Set-Cookie": cookie("dw_oauth_state", state, { maxAge: 600, path: "/api/auth/google", secure: isHttps(request) }),
  });
}

// GET /api/auth/google/callback
export async function googleCallback(request, env) {
  const url = new URL(request.url);
  const state = url.searchParams.get("state");
  const code = url.searchParams.get("code");
  const clearState = cookie("dw_oauth_state", "", { maxAge: 0, path: "/api/auth/google", secure: isHttps(request) });
  if (!code || !state || state !== getCookie(request, "dw_oauth_state")) {
    return redirect("/signin?error=google_failed", { "Set-Cookie": clearState });
  }

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: `${baseUrl(request, env)}/api/auth/google/callback`,
      grant_type: "authorization_code",
    }),
  });
  const data = await res.json().catch(() => ({}));
  // The ID token comes straight from Google over HTTPS, so its signature doesn't need re-checking
  // (Google's guidance for the server-side flow). We still check who it was issued to.
  const claims = decodeJwt(data.id_token);
  if (!res.ok || !claims || claims.aud !== env.GOOGLE_CLIENT_ID || !claims.email || claims.email_verified !== true) {
    console.log("google sign-in failed", res.status, JSON.stringify(data).slice(0, 300));
    return redirect("/signin?error=google_failed", { "Set-Cookie": clearState });
  }
  const email = cleanEmail(claims.email);
  const problem = await signInCheck(env, email);
  if (problem) return redirect(`/signin?error=${problem}`, { "Set-Cookie": clearState });
  const setCookie = await startSession(request, env, email, { googleSub: claims.sub, name: claims.name || "" });
  const headers = new Headers({ Location: "/", "Cache-Control": "no-store" });
  headers.append("Set-Cookie", setCookie);
  headers.append("Set-Cookie", clearState);
  return new Response(null, { status: 302, headers });
}

function decodeJwt(jwt) {
  try {
    const part = String(jwt).split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(part + "===".slice((part.length + 3) % 4));
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
  } catch {
    return null;
  }
}

// ---------- me / sign out ----------

// GET /api/me
export async function me(request, env, user) {
  if (!user) return json({ ok: true, user: null });
  const out = json({ ok: true, user: { email: user.email, name: user.name, role: user.role, admin: isAdmin(user) } });
  if (user.renewCookie) out.headers.append("Set-Cookie", user.renewCookie);
  return out;
}

// POST /api/auth/logout
export async function logout(request, env) {
  const token = getCookie(request, SESSION_COOKIE);
  if (token) await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256(token)).run();
  return json({ ok: true }, 200, { "Set-Cookie": cookie(SESSION_COOKIE, "", { maxAge: 0, secure: isHttps(request) }) });
}
