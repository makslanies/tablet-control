import test from "node:test";
import assert from "node:assert/strict";
import { tick } from "../../src/worker.mjs";
import { controls } from "../helpers/bot.mjs";

test("курс, общий остаток, защита от двойного списания, пауза и возобновление", async (t) => {
  const { db, msg, tap, press, e, sent } = controls(t);
  await msg(2, "/start");
  await msg(1, "/add 2 09:00,21:00 Пример | 1 таблетка");
  await msg(1, "📅 Расписание");
  await tap("Изменить #1");
  await tap("Срок курса");
  await tap("7 дней");
  await tap("Сохранить");
  const p = db.prepare("SELECT * FROM plans WHERE id=1").get();
  assert.equal(p.ends - p.starts, 6 * 1440);
  await msg(1, "📅 Расписание");
  await tap("Запас #1");
  await msg(1, "6 5 1");
  await tap("Записать");
  await tick(e, p.due);
  const d = db.prepare("SELECT id FROM doses WHERE plan=1").get();
  await press(2, "take:" + d.id);
  await press(2, "take:" + d.id);
  assert.equal(db.prepare("SELECT balance FROM inventory").get().balance, 5);
  await tick(e, p.due + 1);
  await tick(e, p.due + 2);
  assert.equal(sent.filter((m) => m.text.startsWith("🛒")).length, 1);
  await msg(1, "📅 Расписание");
  await tap("Пауза #1");
  await tap("Приостановить");
  await tick(e, p.due + 1440);
  assert.equal(
    db.prepare("SELECT count(*) n FROM doses WHERE plan=1").get().n,
    1,
  );
  await msg(1, "📅 Расписание");
  await tap("Возобновить #1");
  await tap("Возобновить");
  await tick(e, p.due + 2880);
  assert.equal(
    db.prepare("SELECT count(*) n FROM doses WHERE plan=1").get().n,
    2,
  );
});
