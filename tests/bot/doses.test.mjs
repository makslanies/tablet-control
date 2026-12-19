import test from "node:test";
import assert from "node:assert/strict";
import { tick } from "../../src/worker.mjs";
import { controls } from "../helpers/bot.mjs";

test("отложить, уведомить через два часа один раз, пропустить с причиной и показать статистику", async (t) => {
  const { db, msg, press, tap, e, sent } = controls(t);
  const now = Math.floor(Date.now() / 60000);
  await msg(2, "/start");
  db.prepare(
    "INSERT INTO doses(uid,label,due,retry) VALUES(2,'Пример',?,?)",
  ).run(now - 120, now);
  await press(3, "later:1:15");
  assert.equal(db.prepare("SELECT retry FROM doses").get().retry, now);
  await press(2, "later:1:30");
  assert.ok(db.prepare("SELECT retry FROM doses").get().retry >= now + 30);
  await tick(e, now - 1);
  assert.equal(sent.filter((m) => m.text.startsWith("⚠️")).length, 0);
  await tick(e, now);
  await tick(e, now + 4);
  assert.equal(sent.filter((m) => m.text.startsWith("⚠️")).length, 1);
  await press(2, "skip:1");
  await msg(2, "Забыл дома");
  assert.match(sent.at(-1).text, /Забыл дома/);
  await press(2, "take:1");
  assert.equal(db.prepare("SELECT taken FROM doses").get().taken, null);
  await msg(2, "📖 История");
  assert.match(sent.at(-1).text, /Пропуск · Забыл дома/);
  await tap("По препаратам", 2);
  assert.match(sent.at(-1).text, /Пример · 0 из 1 \(0%\)/);
});

test("произвольные даты, половина таблетки, общий запас и пропуск без комментария", async (t) => {
  const { db, msg, tap, press, e, sent } = controls(t);
  await msg(2, "/start");
  await msg(1, "/add 2 08:00,20:00 Пример | ½ таблетки");
  await msg(1, "📅 Расписание");
  await tap("Запас #1");
  await tap("10 табл.");
  await tap("Записать");
  const now = Math.floor(Date.now() / 60000);
  db.prepare("UPDATE plans SET due=?").run(now);
  await tick(e, now);
  await press(2, "take:2");
  await press(2, "skip:1");
  await tap("без комментария", 2);
  assert.equal(db.prepare("SELECT balance FROM inventory").get().balance, 9.5);
  assert.equal(
    db.prepare("SELECT reason FROM doses WHERE id=1").get().reason,
    "Без комментария",
  );
  await msg(1, "📅 Расписание");
  await tap("Изменить #1");
  await tap("Срок курса");
  await msg(1, "31.02.2098 01.03.2098");
  assert.match(sent.at(-1).text, /Проверьте даты/);
  await msg(1, "01.02.2098 01.03.2098");
  await tap("Сохранить");
  assert.equal(
    db.prepare("SELECT ends-starts AS duration FROM plans WHERE id=1").get()
      .duration,
    28 * 1440,
  );
});

test("полторы таблетки кнопкой и текстом, списание 1,5", async (t) => {
  const { db, msg, tap, press, e } = controls(t);
  await msg(2, "/start");
  await msg(1, "➕ Назначить");
  await tap("Аня");
  await msg(1, "Тест");
  await tap("1½ таблетки");
  await tap("09:00");
  await tap("Выбрать дни недели");
  await tap("Каждый день");
  await tap("Проверить перед сохранением");
  await tap("Сохранить");
  assert.equal(db.prepare("SELECT units FROM plans").get().units, 1.5);
  await msg(1, "📅 Расписание");
  await tap("Изменить #1");
  await tap("Количество");
  await msg(1, "1,5");
  await tap("Сохранить");
  assert.equal(
    db.prepare("SELECT label FROM plans").get().label,
    "Тест — 1½ таблетки",
  );
  await msg(1, "📅 Расписание");
  await tap("Запас #1");
  await tap("10 табл.");
  await tap("Записать");
  await tick(e, db.prepare("SELECT due FROM plans").get().due);
  await press(2, "take:1");
  assert.equal(db.prepare("SELECT balance FROM inventory").get().balance, 8.5);
});
