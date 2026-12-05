// Runs before every request. The quiz page holds the answers, so nothing but the
// sign-in page is served until someone signs in (Kíláàsì doesn't need this: its
// pages hold no secrets and all data comes through /api).
import { currentUser, isAdmin } from "../lib/auth.js";

// Served to everyone: the sign-in page, and the app-install files (manifest, icons,
// background script, offline page). None of them hold quiz content.
const OPEN = new Set([
  "/signin", "/signin.html", "/robots.txt", "/favicon.ico", "/favicon.svg",
  "/manifest.webmanifest", "/sw.js", "/offline", "/offline.html",
]);
const isOpen = (path) => OPEN.has(path) || /^\/icons\/[\w.-]+\.png$/.test(path);

export async function onRequest({ request, env, next }) {
  const url = new URL(request.url);
  const path = url.pathname;
  if (path.startsWith("/api/")) return next(); // the API checks access itself

  if (!env.DB) return new Response("Dánrawò isn't connected to its database yet (D1 binding DB).", { status: 503 });
  const user = await currentUser(request, env);

  if (isOpen(path)) {
    // Already signed in and not following an email link: go straight to the quiz.
    if (user && path.startsWith("/signin") && !url.searchParams.has("token")) return go("/", user);
    return next();
  }
  if (!user) return go("/signin");
  if ((path === "/admin" || path.startsWith("/admin.") || path.startsWith("/admin/")) && !isAdmin(user)) return go("/", user);

  const res = await next();
  const out = new Response(res.body, res);
  out.headers.set("Cache-Control", "private, no-store");
  if (user.renewCookie) out.headers.append("Set-Cookie", user.renewCookie);
  return out;
}

function go(to, user) {
  const headers = new Headers({ Location: to, "Cache-Control": "no-store" });
  if (user && user.renewCookie) headers.append("Set-Cookie", user.renewCookie);
  return new Response(null, { status: 302, headers });
}
