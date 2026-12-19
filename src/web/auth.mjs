import { json, seconds } from "./http.mjs";

export const devCode = "123456789012";
const random = () => crypto.randomUUID().replaceAll("-", "");
const digest = async (s) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)),
    ),
    (n) => n.toString(16).padStart(2, "0"),
  ).join("");

// Одноразовый код (5 минут), который бот выдаёт главному аккаунту.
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

// Обмен кода на сессию на 7 дней. В dev-режиме и на localhost принимается devCode.
export async function login(req, { db, admin, dev, now }) {
  const code = (await req.json().catch(() => null))?.code;
  if (
    !(dev && code === devCode) &&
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

// Хеш токена активной сессии из cookie или null.
export async function session(req, { db, admin, now }) {
  const token = req.headers
    .get("cookie")
    ?.match(/(?:^|; )__Host-tablet=([a-f0-9]{32})(?:;|$)/)?.[1];
  if (!token) return null;
  const hash = await digest(token);
  const ok = await db(
    "SELECT 1 FROM web_access WHERE digest=? AND admin=? AND kind='session' AND expires>?",
    hash,
    admin,
    now,
  ).first();
  return ok ? hash : null;
}
