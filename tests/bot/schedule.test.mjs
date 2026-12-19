import test from "node:test";
import assert from "node:assert/strict";
import { tick } from "../../src/worker.mjs";
import { fixture, controls } from "../helpers/bot.mjs";

test("понедельник в 00:00 МСК, история при редактировании", async (t) => {
  const { db, e } = fixture(t);
  const mon = Date.parse("2026-12-20T21:00:00Z") / 60000;
  db.prepare(
    "INSERT INTO plans(uid,label,slot,due,days) VALUES(2,'A','00:00',?,1)",
  ).run(mon - 1440);
  for (let i = -1; i <= 7; i++) await tick(e, mon + i * 1440);
  assert.deepEqual(
    db
      .prepare("SELECT due FROM doses ORDER BY due")
      .all()
      .map((r) => r.due),
    [mon, mon + 7 * 1440],
  );
  db.exec("UPDATE doses SET taken=due WHERE id=1;UPDATE plans SET days=31");
  assert.equal(
    db.prepare("SELECT count(*) n FROM doses WHERE closed IS NULL").get().n,
    1,
  );
  assert.equal(db.prepare("SELECT taken FROM doses").get().taken, mon);
});

test("старт и окончание курса включительно, одна вечерняя сводка", async (t) => {
  const { db, e, sent, msg } = controls(t);
  const day = Date.parse("2026-12-20T21:00:00Z") / 60000;
  await msg(2, "/start");
  db.prepare(
    "INSERT INTO plans(uid,label,slot,due,starts,ends) VALUES(2,'A','00:00',?,?,?)",
  ).run(day - 1440, day, day);
  await tick(e, day - 1440);
  await tick(e, day);
  await tick(e, day + 1260);
  await tick(e, day + 1261);
  await tick(e, day + 1440);
  assert.equal(sent.filter((m) => m.text.startsWith("🌙")).length, 1);
  assert.deepEqual(
    db
      .prepare("SELECT due,closed FROM doses")
      .all()
      .map((r) => [r.due, r.closed]),
    [[day, 1]],
  );
});
