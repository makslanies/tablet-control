import test from "node:test";
import assert from "node:assert/strict";
import { tick } from "../../src/worker.mjs";
import { fixture, controls } from "../helpers/bot.mjs";

test("назначение, повторы и однократное подтверждение владельцем", async (t) => {
  const { msg, post, chat, db, sent, e } = fixture(t);
  await msg(2, "/start");
  const add = "/add 2 09:00,21:00 Тест | 1 шт.";
  await msg(2, add);
  assert.equal(db.prepare("select count(*) n from plans").get().n, 0);
  await msg(1, add);
  await msg(1, add);
  assert.equal(db.prepare("select count(*) n from plans").get().n, 2);
  const now = db.prepare("select min(due) n from plans").get().n;
  db.prepare("INSERT INTO reports(day,retry) VALUES(?,NULL)").run(
    now - ((now + 180) % 1440),
  );
  sent.length = 0;
  for (const n of [0, 0, 59, 60]) await tick(e, now + n);
  assert.equal(sent.length, 2);
  const take = (id) =>
    post({
      callback_query: {
        from: { id },
        message: { chat: chat(id) },
        data: sent[0].reply_markup.inline_keyboard[0][0].callback_data,
      },
    });
  await take(3);
  assert.equal(sent.length, 2);
  await take(2);
  await take(2);
  await tick(e, now + 120);
  assert.equal(sent.length, 3);
  assert.equal(sent[2].chat_id, "1");
});

test("кнопки, выбор нескольких времён, защита от дублей и отмена", async (t) => {
  const { msg, post, chat, db, sent } = fixture(t);
  const key = (title) =>
    sent
      .at(-1)
      .reply_markup.inline_keyboard.flat()
      .find((b) => b.text.startsWith(title)).callback_data;
  const press = (data, id = 1) =>
    post({
      callback_query: {
        data,
        from: { id },
        message: { chat: chat(id), message_id: 7 },
      },
    });
  const tap = (title) => press(key(title));
  await msg(2, "/start");
  await msg(1, "/start");
  await msg(1, sent.at(-1).reply_markup.keyboard[0][0].text);
  await tap("Аня");
  await msg(1, "Тест");
  await tap("1 таблетка");
  await tap("09:00");
  await msg(1, "21:30");
  await tap("Выбрать дни недели");
  await tap("Будни");
  await tap("Проверить перед сохранением");
  const save = key("✅");
  const count = () => db.prepare("SELECT count(*) n FROM plans").get().n;
  assert.equal(count(), 0);
  await press(save, 2);
  assert.equal(count(), 0);
  await press(save);
  assert.equal(count(), 2);
  await msg(1, "📅 Расписание");
  await tap("✏️ Изменить #2");
  await tap("Название");
  await msg(1, "Новый");
  await tap("Количество");
  await tap("2 таблетки");
  await tap("Время");
  await msg(1, "22:30");
  await tap("Дни недели");
  await tap("Очистить");
  await tap("Пн");
  await tap("Ср");
  await tap("Проверить перед сохранением");
  await tap("✅");
  const plan = db.prepare("SELECT * FROM plans WHERE id=2").get();
  assert.equal(plan.days, 5);
  assert.equal(plan.label, "Новый — 2 таблетки");
  await msg(1, "📅 Расписание");
  await tap("Отменить #1");
  const remove = key("Да,");
  await press(remove, 2);
  assert.equal(count(), 2);
  await press(remove);
  await press(save);
  assert.equal(count(), 1);
  await msg(2, "📅 Расписание");
  assert.match(sent.at(-1).text, /22:30/);
});

test("черновик переживает навигацию и отказ записи в D1", async (t) => {
  const { db, msg, tap, press, e, sent } = controls(t);
  await msg(2, "/start");
  await msg(1, "➕ Назначить");
  await tap("Аня");
  await msg(1, "Тест");
  await tap("¼ таблетки");
  await tap("09:00");
  await msg(1, "📅 Расписание");
  await tap("Продолжить");
  await tap("Выбрать дни недели");
  await tap("Будни");
  await tap("Проверить перед сохранением");
  await msg(1, "📖 История");
  await msg(1, "🏠 Меню");
  await tap("Продолжить");
  const batch = e.DB.batch;
  e.DB.batch = () => {
    throw Error("D1 offline");
  };
  await tap("Сохранить");
  assert.match(sent.at(-1).text, /Не удалось подтвердить запись/);
  e.DB.batch = batch;
  await msg(1, "/start");
  await tap("Продолжить");
  await tap("Сохранить");
  assert.match(sent.at(-1).text, /✅ Сохранено/);
  assert.equal(
    db.prepare("SELECT label FROM plans").get().label,
    "Тест — ¼ таблетки",
  );
  assert.equal(db.prepare("SELECT count(*) n FROM dialogs").get().n, 0);
});

test("Каждый день сразу после выбора нескольких времён", async (t) => {
  const { db, msg, tap } = controls(t);
  await msg(2, "/start");
  await msg(1, "➕ Назначить");
  await tap("Аня");
  await msg(1, "Тест");
  await tap("1 таблетка");
  await tap("09:00");
  await msg(1, "21:30");
  await tap("Каждый день");
  assert.equal(db.prepare("SELECT count(*) n FROM plans").get().n, 0);
  await tap("Сохранить назначение");
  assert.deepEqual(
    db
      .prepare("SELECT slot,days FROM plans ORDER BY slot")
      .all()
      .map((r) => [r.slot, r.days]),
    [
      ["09:00", 127],
      ["21:30", 127],
    ],
  );
});
