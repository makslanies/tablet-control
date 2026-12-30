import test from "node:test";
import assert from "node:assert/strict";
import worker, { tick } from "../../src/worker.mjs";
import { host } from "../../src/config.mjs";
import { memoryDb, d1 } from "../helpers/web.mjs";

test("dashboard: справочник препаратов — добавление, переименование, удаление", async (t) => {
  const db = memoryDb();
  const env = { ADMIN_ID: "1", DEV: "1", DB: d1(db) };
  t.mock.method(globalThis, "fetch", async () => ({ ok: true }));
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
  const extra = await api("drugs", { name: "Аспирин" });
  assert.equal(extra.status, 200);
  assert.equal((await api("drugs", { name: "Аспирин" })).status, 409);
  await api("users", { uid: 7, name: "Мама" });
  // Назначение само добавляет новое название в справочник.
  await api("plans", {
    uid: 7,
    drug: "Залофт",
    qty: "2 таблетки",
    slots: ["09:00"],
    days: 127,
    starts: "",
    ends: "",
    balance: 20,
    threshold: 7,
  });
  let view = (await api("overview")).body;
  const typo = view.drugs.find((d) => d.name === "Залофт");
  assert.deepEqual([typo.plans, typo.stocks], [1, 1]);

  const now = Math.floor(Date.now() / 60000);
  db.prepare("UPDATE plans SET due=?").run(now);
  await tick(env, now);
  assert.equal(
    (await api("drugs", { id: typo.id, name: "Аспирин" })).status,
    409,
  );
  assert.equal(
    (await api("drugs", { id: typo.id, name: "Золофт" })).status,
    200,
  );
  view = (await api("overview")).body;
  assert.equal(view.plans[0].label, "Золофт — 2 таблетки");
  assert.equal(view.plans[0].balance, 20);
  assert.equal(view.doses[0].label, "Золофт — 2 таблетки");
  // Переименование не закрывает текущий приём, списание идёт с нового названия.
  assert.equal(view.doses[0].closed, null);
  await api("doses", { id: view.doses[0].id, status: "taken" });
  view = (await api("overview")).body;
  assert.equal(view.plans[0].balance, 18);
  assert.deepEqual(
    view.drugs.map((d) => d.name),
    ["Аспирин", "Золофт"],
  );

  assert.equal((await api("drugs/delete", { id: typo.id })).status, 409);
  assert.equal((await api("drugs/delete", { id: extra.body.id })).status, 200);
  view = (await api("overview")).body;
  assert.deepEqual(
    view.drugs.map((d) => d.name),
    ["Золофт"],
  );
});
