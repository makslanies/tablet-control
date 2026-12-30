import test from "node:test";
import assert from "node:assert/strict";
import worker, { tick } from "../../src/worker.mjs";
import { host } from "../../src/config.mjs";
import { memoryDb, d1 } from "../helpers/web.mjs";

test("dashboard: остаток при назначении, порог в днях и пополнение", async (t) => {
  const db = memoryDb();
  const env = { ADMIN_ID: "1", DEV: "1", DB: d1(db) };
  const sent = [];
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    if (String(url).endsWith("sendMessage")) sent.push(JSON.parse(opts.body));
    return { ok: true };
  });
  const base = "https://" + host;
  const login = await worker.fetch(
    new Request(base + "/api/login", {
      method: "POST",
      headers: { origin: base, "Content-Type": "application/json" },
      body: JSON.stringify({ code: "123456789012" }),
    }),
    env,
  );
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const api = async (path, body) => {
    const r = await worker.fetch(
      new Request(base + "/api/" + path, {
        method: body ? "POST" : "GET",
        headers: { origin: base, cookie, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
      env,
    );
    return { status: r.status, body: await r.json() };
  };
  await api("users", { uid: 7, name: "Мама" });
  const plan = {
    uid: 7,
    drug: "Золофт",
    slots: ["09:00", "21:00"],
    days: 127,
    starts: "",
    ends: "",
    paused: false,
  };
  // Количество не распознано — остаток не принимаем, назначение не создаём.
  assert.equal(
    (await api("plans", { ...plan, qty: "по схеме", balance: 20 })).status,
    400,
  );
  assert.equal(
    (
      await api("plans", {
        ...plan,
        qty: "1 таблетка",
        balance: 20,
        threshold: 7,
      })
    ).status,
    200,
  );
  let view = (await api("overview")).body;
  assert.equal(view.plans.length, 2);
  assert.equal(view.plans[0].balance, 20);
  assert.equal(view.plans[0].threshold, 7);
  assert.equal(view.plans[0].days_left, 10);

  const now = Math.floor(Date.now() / 60000);
  await tick(env, now);
  assert.equal(sent.filter((m) => m.text.startsWith("🛒")).length, 0);

  db.prepare("UPDATE inventory SET balance=14").run();
  await tick(env, now + 1);
  await tick(env, now + 2);
  const alerts = sent.filter((m) => m.text.startsWith("🛒"));
  assert.equal(alerts.length, 1);
  assert.match(alerts[0].text, /Осталось 14 табл\. — примерно на 7 дн\./);

  const add = await api("stock/add", { uid: 7, drug: "Золофт", amount: 30 });
  assert.deepEqual([add.status, add.body.balance], [200, 44]);
  assert.equal(
    (await api("stock/add", { uid: 7, drug: "Нет такого", amount: 1 })).status,
    404,
  );
  assert.equal(
    (await api("stock/add", { uid: 7, drug: "Золофт", amount: 0 })).status,
    400,
  );
  await tick(env, now + 3);
  assert.equal(db.prepare("SELECT warn FROM inventory").get().warn, null);

  // После пополнения предупреждение снова сработает, когда запас подойдёт к концу.
  db.prepare("UPDATE inventory SET balance=4").run();
  await tick(env, now + 4);
  assert.equal(sent.filter((m) => m.text.startsWith("🛒")).length, 2);
});
