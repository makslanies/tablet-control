import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import worker, { tick } from "../src/worker.mjs";
function fixture(t) {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("../db/schema.sql", import.meta.url), "utf8"));
  const e = {
    ADMIN_ID: "1",
    WEBHOOK_SECRET: "secret",
    DB: {
      prepare(q) {
        const stmt = db.prepare(q);
        return {
          bind: (...args) => ({
            run: () => ({ meta: stmt.run(...args) }),
            first: () => stmt.get(...args),
            all: () => ({ results: stmt.all(...args) }),
          }),
        };
      },
      batch: (items) => items.map((x) => x.run()),
    },
  };
  const sent = [];
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    if (
      url.endsWith("sendMessage") ||
      (url.endsWith("editMessageText") && JSON.parse(opts.body).reply_markup)
    )
      sent.push(JSON.parse(opts.body));
    return { ok: true };
  });
  const chat = (id) => ({ id, type: "private" });
  const post = (data) =>
    worker.fetch(
      new Request("https://example.org", {
        method: "POST",
        headers: { "X-Telegram-Bot-Api-Secret-Token": "secret" },
        body: JSON.stringify(data),
      }),
      e,
    );
  const msg = (id, text) =>
    post({ message: { chat: chat(id), from: { first_name: "Аня" }, text } });
  return { msg, post, chat, db, sent, e };
}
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
test("история по участникам, периоды, страницы и запрет чужого доступа", async (t) => {
  const { msg, post, chat, db, sent } = fixture(t);
  const press = (id, data) =>
    post({
      callback_query: {
        data,
        from: { id },
        message: { chat: chat(id), message_id: 7 },
      },
    });
  const last = () => sent.at(-1);
  const tap = (title) =>
    press(
      1,
      last()
        .reply_markup.inline_keyboard.flat()
        .find((b) => b.text.includes(title)).callback_data,
    );
  await msg(2, "/start");
  await msg(3, "/start");
  const now = Math.floor(Date.now() / 60000);
  const insert = db.prepare(
    "INSERT INTO doses(uid,label,due,taken) VALUES(?,?,?,?)",
  );
  for (let i = 1; i <= 9; i++)
    insert.run(2, "Запись " + i, now - i, i === 1 ? now : null);
  insert.run(2, "Архив", now - 10 * 1440, now - 10 * 1440 + 1);
  insert.run(3, "Чужая", now - 1, null);
  await msg(1, "📖 История");
  await tap("· 2");
  assert.match(last().text, /Подтверждено 1 из 9/);
  assert.match(last().text, /✅ Отмечено/);
  assert.doesNotMatch(last().text, /Чужая|Архив|Запись 9/);
  await tap("Старее");
  assert.match(last().text, /Запись 9/);
  await tap("30 дней");
  assert.match(last().text, /2 из 10/);
  await tap("Другой участник");
  await tap("· 3");
  assert.match(last().text, /Чужая/);
  await msg(2, "📖 История");
  assert.match(last().text, /Моя история/);
  await press(2, "hist:3:0:0");
  assert.match(last().text, /только ваша/);
});
function controls(t) {
  const f = fixture(t);
  const press = (id, data) =>
    f.post({
      callback_query: {
        data,
        from: { id },
        message: { chat: f.chat(id), message_id: 7 },
      },
    });
  const tap = (title, id = 1) =>
    press(
      id,
      f.sent
        .at(-1)
        .reply_markup.inline_keyboard.flat()
        .find((b) => b.text.includes(title)).callback_data,
    );
  return { ...f, press, tap };
}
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
test("кнопка инструкции и /help показывают руководство по роли", async (t) => {
  const { msg, sent } = fixture(t);
  for (const id of [1, 2]) {
    await msg(id, "/start");
    const button = sent
      .at(-1)
      .reply_markup.keyboard.flat()
      .find((b) => b.text.includes("Инструкция"));
    await msg(id, button.text);
    const guide = sent.at(-1).text;
    assert.match(guide, id === 1 ? /для главного аккаунта/ : /для участника/);
    if (id === 2) assert.doesNotMatch(guide, /Первое назначение/);
    await msg(id, "/help");
    assert.equal(sent.at(-1).text, guide);
  }
});
test("инструкция не отмечает пропуск и не меняет черновик назначения", async (t) => {
  const { msg, db, press, tap, sent } = controls(t);
  await msg(2, "/start");
  db.exec("INSERT INTO doses(uid,label,due) VALUES(2,'Тест',100)");
  await press(2, "skip:1");
  await msg(2, "📘 Инструкция");
  assert.match(sent.at(-1).text, /Пропуск не отмечен/);
  assert.equal(db.prepare("SELECT reason FROM doses").get().reason, null);
  await msg(1, "➕ Назначить");
  await tap("Аня");
  await msg(1, "📘 Инструкция");
  await msg(1, "Тест");
  assert.match(sent.at(-1).text, /Количество на один приём/);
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
for (const [fraction, amount, input] of [
  ["¼", 0.25, "1/4"],
  ["¾", 0.75, "0,75"],
]) {
  test(fraction + " таблетки: кнопка, ручной ввод и списание", async (t) => {
    const { db, msg, tap, press, e } = controls(t);
    await msg(2, "/start");
    await msg(1, "/add 2 09:00 Тест | 1 таблетка");
    for (const useButton of [true, false]) {
      await msg(1, "📅 Расписание");
      await tap("Изменить #1");
      await tap("Количество");
      if (useButton) await tap(fraction + " таблетки");
      else await msg(1, input);
      await tap("Сохранить");
      const plan = db.prepare("SELECT * FROM plans").get();
      assert.equal(plan.units, amount);
      assert.equal(plan.label, "Тест — " + fraction + " таблетки");
    }
    await msg(1, "📅 Расписание");
    await tap("Запас #1");
    await tap("10 табл.");
    await tap("Записать");
    await tick(e, db.prepare("SELECT due FROM plans").get().due);
    await press(2, "take:1");
    assert.equal(
      db.prepare("SELECT balance FROM inventory").get().balance,
      10 - amount,
    );
  });
}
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
