import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import worker from "../src/worker.mjs";
import { host } from "../src/dashboard.mjs";
test("dashboard: admin-only, expiring single-use code, origin, private response and logout", async (t) => {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("../db/schema.sql", import.meta.url), "utf8"));
  const env = {
    ADMIN_ID: "1",
    WEBHOOK_SECRET: "secret",
    DB: {
      prepare(q) {
        const stmt = db.prepare(q);
        function bind(...args) {
          return {
            bind,
            run: () => stmt.run(...args),
            first: () => stmt.get(...args),
            all: () => ({ results: stmt.all(...args) }),
          };
        }
        return bind();
      },
      batch: (xs) => xs.map((x) => x.all()),
    },
  };
  let code;
  t.mock.method(globalThis, "fetch", async (_, opts) => {
    code = JSON.parse(opts.body).reply_markup?.inline_keyboard?.[0][0].copy_text
      ?.text;
    return { ok: true };
  });
  const start = (id) =>
    worker.fetch(
      new Request("https://bot/", {
        method: "POST",
        headers: { "X-Telegram-Bot-Api-Secret-Token": "secret" },
        body: JSON.stringify({
          message: { chat: { id, type: "private" }, text: "/start dashboard" },
        }),
      }),
      env,
    );
  const base = "https://" + host;
  const api = (path, body, cookie = "", origin = base) =>
    worker.fetch(
      new Request(base + "/api/" + path, {
        method: body ? "POST" : "GET",
        headers: { origin, cookie, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
      env,
    );
  assert.equal((await api("overview")).status, 401);
  await start(2);
  assert.equal(code, undefined);
  await start(1);
  assert.equal(code.length, 12);
  db.exec("UPDATE web_access SET expires=0");
  assert.equal((await api("login", { code })).status, 401);
  await start(1);
  assert.equal(
    (await api("login", { code }, "", "https://other.invalid")).status,
    403,
  );
  const r = await api("login", { code });
  const cookie = r.headers.get("set-cookie").split(";")[0];
  assert.equal((await api("login", { code })).status, 401);
  const view = await api("overview", undefined, cookie);
  assert.equal(view.status, 200);
  assert.match(view.headers.get("cache-control"), /no-store/);
  await api("logout", {}, cookie);
  assert.equal((await api("overview", undefined, cookie)).status, 401);
});

test("dashboard: accepts fixed dev login code only in dev mode", async () => {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("../db/schema.sql", import.meta.url), "utf8"));
  const env = {
    ADMIN_ID: "1",
    DEV: "1",
    WEBHOOK_SECRET: "secret",
    DB: {
      prepare(q) {
        const stmt = db.prepare(q);
        function bind(...args) {
          return {
            bind,
            run: () => stmt.run(...args),
            first: () => stmt.get(...args),
            all: () => ({ results: stmt.all(...args) }),
          };
        }
        return bind();
      },
      batch: (xs) => xs.map((x) => x.all()),
    },
  };
  const base = "https://" + host;
  const api = (path, body, cookie = "", origin = base) =>
    worker.fetch(
      new Request(base + "/api/" + path, {
        method: body ? "POST" : "GET",
        headers: { origin, cookie, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
      env,
    );
  const prod = await worker.fetch(
    new Request(base + "/api/login", {
      method: "POST",
      headers: { origin: base, "Content-Type": "application/json" },
      body: JSON.stringify({ code: "123456789012" }),
    }),
    { ...env, DEV: undefined },
  );
  assert.equal(prod.status, 401);
  const r = await api("login", { code: "123456789012" });
  assert.equal(r.status, 200);
  const cookie = r.headers.get("set-cookie").split(";")[0];
  const view = await api("overview", undefined, cookie);
  assert.equal(view.status, 200);
  assert.deepEqual((await view.json()).users, []);

  const local = await worker.fetch(
    new Request("http://localhost:8787/api/login", {
      method: "POST",
      headers: {
        origin: "http://localhost:8787",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ code: "123456789012" }),
    }),
    { ...env, DEV: undefined, ADMIN_ID: undefined },
  );
  assert.equal(local.status, 200);
  const localCookie = local.headers.get("set-cookie").split(";")[0];
  const localView = await worker.fetch(
    new Request("http://localhost:8787/api/overview", {
      headers: { cookie: localCookie },
    }),
    { ...env, DEV: undefined, ADMIN_ID: undefined },
  );
  assert.equal(localView.status, 200);
});
