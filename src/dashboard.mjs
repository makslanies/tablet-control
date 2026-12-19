import { midnight } from "./care.mjs";
export const host = "tabletcontrol.2x2.ceo";
const random = () => crypto.randomUUID().replaceAll("-", "");
const digest = async (s) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)),
    ),
    (n) => n.toString(16).padStart(2, "0"),
  ).join("");
const seconds = () => Math.floor(Date.now() / 1000);
export async function issueCode(e) {
  const code = random().slice(0, 12);
  await e.DB.batch([
    e.DB.prepare("DELETE FROM web_access WHERE kind='code' OR expires<=?").bind(
      seconds(),
    ),
    e.DB.prepare("INSERT INTO web_access VALUES(?,?,'code',?)").bind(
      await digest(code),
      e.ADMIN_ID,
      seconds() + 300,
    ),
  ]);
  return code;
}
const json = (data, status = 200, cookie) =>
  Response.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      ...(cookie
        ? {
            "Set-Cookie":
              "__Host-tablet=" +
              cookie +
              "; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=" +
              (cookie ? 604800 : 0),
          }
        : {}),
    },
  });
export async function dashboard(req, e) {
  const url = new URL(req.url),
    path = url.pathname;
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  const admin = e.ADMIN_ID || (local ? "local" : "");
  if (!path.startsWith("/api/")) {
    const r = await e.ASSETS.fetch(req);
    const out = new Response(r.body, r);
    out.headers.set(
      "Content-Security-Policy",
      "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'; style-src 'self' 'unsafe-inline'",
    );
    out.headers.set("Referrer-Policy", "no-referrer");
    return out;
  }
  const db = (q, ...args) => e.DB.prepare(q).bind(...args);
  const post = req.method === "POST";
  if (
    post &&
    (req.headers.get("origin") !== url.origin ||
      req.headers.get("content-type") !== "application/json")
  )
    return json({}, 403);
  const now = seconds();
  if (path === "/api/login" && post) {
    const code = (await req.json().catch(() => null))?.code;
    const dev = (e.DEV === "1" || local) && code === "123456789012";
    if (
      !dev &&
      (typeof code !== "string" ||
        !/^\w{12}$/.test(code) ||
        !(await db(
          "DELETE FROM web_access WHERE digest=? AND admin=? AND kind='code' AND expires>? RETURNING admin",
          await digest(code),
          admin,
          now,
        ).first()))
    )
      return json({}, 401);
    const secret = random();
    await db(
      "INSERT INTO web_access VALUES(?,?,'session',?)",
      await digest(secret),
      admin,
      now + 604800,
    ).run();
    return json({ ok: true }, 200, secret);
  }
  const token = req.headers
    .get("cookie")
    ?.match(/(?:^|; )__Host-tablet=([a-f0-9]{32})(?:;|$)/)?.[1];
  if (!token) return json({}, 401);
  const hash = await digest(token);
  if (
    !(await db(
      "SELECT 1 FROM web_access WHERE digest=? AND admin=? AND kind='session' AND expires>?",
      hash,
      admin,
      now,
    ).first())
  )
    return json({}, 401);
  if (path === "/api/logout" && post) {
    await db("DELETE FROM web_access WHERE digest=?", hash).run();
    return json({ ok: true }, 200, "");
  }
  if (path === "/api/overview" && req.method === "GET") {
    const minute = Math.floor(now / 60),
      today = midnight(minute);
    const [users, plans, doses] = await e.DB.batch([
      e.DB.prepare("SELECT uid,name FROM users ORDER BY name"),
      e.DB.prepare(
        "SELECT p.*,i.balance,i.threshold FROM plans p LEFT JOIN inventory i ON i.uid=p.uid AND i.drug=p.drug ORDER BY slot",
      ),
      db(
        "SELECT plan,uid,label,drug,due,taken,reason,closed FROM doses WHERE due>=? ORDER BY due DESC",
        today - 29 * 1440,
      ),
    ]);
    return json({
      today,
      minute,
      users: users.results,
      plans: plans.results,
      doses: doses.results,
    });
  }
  return json({}, 404);
}
