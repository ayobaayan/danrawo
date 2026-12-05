// Admin: reporters and admins. Mirrors Kíláàsì LMS's "Teachers & admins"
// (listStaff / saveStaff / setAccess), with reporters in the place of teachers.
import { json, readJson, fail, cleanEmail, str } from "./util.js";
import { adminEmails, isAdmin } from "./auth.js";

function requireAdmin(user) {
  if (!user) fail(401, "signed_out", "Please sign in.");
  if (!isAdmin(user)) fail(403, "forbidden", "Admins only.");
  return user;
}

// GET /api/admin/staff
export async function listStaff(request, env, user) {
  requireAdmin(user);
  const { results } = await env.DB.prepare(
    "SELECT id, email, name, role, active, created_at, last_login FROM users WHERE role IN ('reporter','admin') ORDER BY active DESC, role, name, email"
  ).all();
  return json({ ok: true, staff: results, bootstrap_admins: adminEmails(env), email_on: !!env.RESEND_API_KEY, google_on: !!env.GOOGLE_CLIENT_ID });
}

// POST /api/admin/staff  { email, name, role }  — adds a reporter/admin, or changes their name or role
export async function saveStaff(request, env, user) {
  requireAdmin(user);
  const b = await readJson(request);
  const email = cleanEmail(b.email);
  if (!email) fail(400, "bad_email", "Please enter their email (the one they'll sign in with).");
  const role = b.role === "admin" ? "admin" : "reporter";
  if (email === user.email && role !== "admin") fail(400, "self", "You can't remove your own admin access.");
  await env.DB.prepare(
    "INSERT INTO users (email, name, role) VALUES (?, ?, ?) ON CONFLICT (email) DO UPDATE SET role = excluded.role, name = CASE WHEN excluded.name = '' THEN users.name ELSE excluded.name END"
  )
    .bind(email, str(b.name, 100), role)
    .run();
  return json({ ok: true });
}

// POST /api/admin/access  { email, active }  — switch someone's sign-in off or back on.
// Nothing is deleted; they're signed out of every phone at once.
export async function setAccess(request, env, user) {
  requireAdmin(user);
  const b = await readJson(request);
  const email = cleanEmail(b.email);
  if (!email) fail(400, "bad_email");
  const active = b.active === false ? 0 : 1;
  if (!active && email === user.email) fail(400, "self", "You can't deactivate yourself.");
  if (!active && adminEmails(env).includes(email))
    fail(400, "always_admin", "This person is in the ADMIN_EMAILS setting, so they can't be deactivated here. Remove them from that setting in Cloudflare first.");
  const row = await env.DB.prepare("UPDATE users SET active = ? WHERE email = ? RETURNING id").bind(active, email).first();
  if (!row) fail(404, "not_found", "That person isn't on the list.");
  if (!active) await env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(row.id).run();
  return json({ ok: true, active: !!active });
}
