import test from "node:test";
import assert from "node:assert/strict";
import worker, { tick } from "../../src/worker.mjs";
import { host } from "../../src/config.mjs";
import { memoryDb, d1 } from "../helpers/web.mjs";

test("dashboard: manage users, plans, stock and doses from the web", async (t) => {
  const db = memoryDb();
  const env = {
    ADMIN_ID: "1",
    DEV: "1",
    DB: d1(db),
  };
  t.mock.method(globalThis, "fetch", async () => ({ ok: true }));
  const base = "https://" + host;
  let cookie = "";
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
  assert.equal((await api("users", { uid: 7, name: "Мама" })).status, 401);
  const login = await worker.fetch(
    new Request(base + "/api/login", {
      method: "POST",
      headers: { origin: base, "Content-Type": "application/json" },
      body: JSON.stringify({ code: "123456789012" }),
    }),
    env,
  );
  cookie = login.headers.get("set-cookie").split(";")[0];

  assert.equal((await api("users", { uid: "abc", name: "X" })).status, 400);
  assert.equal((await api("users", { uid: 7, name: "Мама" })).status, 200);
  assert.equal((await api("users", { uid: 7, name: "Мама Оля" })).status, 200);
  const plan = {
    uid: 7,
    drug: "Аспирин",
    qty: "1 таблетка",
    slots: ["09:00", "21:00"],
    days: 127,
    starts: "",
    ends: "",
  };
  assert.equal((await api("plans", { ...plan, uid: 99 })).status, 404);
  assert.equal((await api("plans", { ...plan, slots: ["25:00"] })).status, 400);
  assert.equal((await api("plans", { ...plan, days: 0 })).status, 400);
  assert.equal(
    (await api("plans", { ...plan, starts: "2026-12-20", ends: "2026-12-01" }))
      .status,
    400,
  );
  assert.deepEqual((await api("plans", plan)).body, { ok: true, skipped: [] });
  assert.deepEqual((await api("plans", { ...plan, slots: ["09:00"] })).body, {
    ok: true,
    skipped: ["09:00"],
  });
  let view = (await api("overview")).body;
  assert.equal(view.users[0].name, "Мама Оля");
  assert.equal(view.plans.length, 2);
  const [morning, evening] = view.plans;
  assert.equal(morning.label, "Аспирин — 1 таблетка");
  assert.equal(morning.units, 1);

  // Editing into a duplicate of another plan is rejected.
  assert.equal(
    (await api("plans", { ...plan, id: evening.id, slots: ["09:00"] })).status,
    409,
  );
  assert.equal(
    (
      await api("plans", {
        ...plan,
        id: evening.id,
        qty: "2 таблетки",
        slots: ["22:30"],
        days: 0b0011111,
        ends: "2027-01-31",
        paused: true,
      })
    ).status,
    200,
  );
  view = (await api("overview")).body;
  const edited = view.plans.find((p) => p.id === evening.id);
  assert.equal(edited.slot, "22:30");
  assert.equal(edited.units, 2);
  assert.equal(edited.paused, 1);
  assert.equal(edited.days, 31);
  assert.equal(edited.ends, Date.UTC(2027, 0, 31) / 60000 - 180);

  assert.equal(
    (await api("stock", { uid: 7, drug: "Аспирин", balance: 10, threshold: 3 }))
      .status,
    200,
  );
  await tick(env, morning.due);
  view = (await api("overview")).body;
  const dose = view.doses.find((d) => d.plan === morning.id);
  assert.ok(dose.id);
  assert.equal(
    (await api("doses", { id: dose.id, status: "taken" })).status,
    200,
  );
  assert.equal(
    (await api("doses", { id: dose.id, status: "taken" })).status,
    409,
  );
  view = (await api("overview")).body;
  assert.equal(view.plans.find((p) => p.id === morning.id).balance, 9);

  assert.equal(
    (await api("stock/delete", { uid: 7, drug: "Аспирин" })).status,
    200,
  );
  assert.equal((await api("plans/delete", { id: morning.id })).status, 200);
  assert.equal((await api("users/delete", { uid: 7 })).status, 200);
  view = (await api("overview")).body;
  assert.deepEqual([view.users, view.plans], [[], []]);
  assert.equal(view.doses.length, 1);
});
