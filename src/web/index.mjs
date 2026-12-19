import { json, fail, seconds } from "./http.mjs";
import { login, session } from "./auth.mjs";
import { overview } from "./overview.mjs";
import { actions } from "./actions/index.mjs";

const csp =
  "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'; style-src 'self' 'unsafe-inline'";

// Веб-кабинет главного аккаунта: статика и /api/*.
export async function dashboard(req, e) {
  const url = new URL(req.url),
    path = url.pathname;
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  const admin = e.ADMIN_ID || (local ? "local" : "");
  if (!path.startsWith("/api/")) {
    const r = await e.ASSETS.fetch(req);
    const out = new Response(r.body, r);
    out.headers.set("Content-Security-Policy", csp);
    out.headers.set("Referrer-Policy", "no-referrer");
    return out;
  }
  const db = (q, ...args) => e.DB.prepare(q).bind(...args);
  const post = req.method === "POST";
  // Защита от CSRF: только JSON с того же origin.
  if (
    post &&
    (req.headers.get("origin") !== url.origin ||
      req.headers.get("content-type") !== "application/json")
  )
    return json({}, 403);
  const now = seconds();
  const ctx = { e, db, admin, now, dev: e.DEV === "1" || local };
  if (path === "/api/login" && post) return login(req, ctx);
  const hash = await session(req, ctx);
  if (!hash) return json({}, 401);
  if (path === "/api/logout" && post) {
    await db("DELETE FROM web_access WHERE digest=?", hash).run();
    return json({ ok: true }, 200, "");
  }
  if (path === "/api/overview" && req.method === "GET") return overview(ctx);
  if (post) {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") return fail("Некорректный запрос");
    const handler = actions[path];
    if (handler) return handler(body, { db, e, minute: Math.floor(now / 60) });
  }
  return json({}, 404);
}
