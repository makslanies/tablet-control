import test from "node:test";
import assert from "node:assert/strict";
import { controls } from "../helpers/bot.mjs";

test("участник сам пополняет запас, главный аккаунт получает уведомление", async (t) => {
  const { db, msg, press, tap, sent } = controls(t);
  await msg(2, "/start");
  assert.ok(
    sent
      .at(-1)
      .reply_markup.keyboard.flat()
      .some((b) => b.text === "💊 Запас"),
  );
  await msg(2, "💊 Запас");
  assert.match(sent.at(-1).text, /Учёт запаса пока не ведётся/);

  await msg(1, "/add 2 09:00,21:00 Золофт | 1 таблетка");
  await tap("Указать остаток");
  await tap("20 табл.");
  await tap("Записать");

  await msg(2, "💊 Запас");
  assert.match(
    sent.at(-1).text,
    /Золофт · 20 табл\. · хватит примерно на 10 дн\./,
  );
  await tap("Пополнить Золофт", 2);
  const plus = sent
    .at(-1)
    .reply_markup.inline_keyboard.flat()
    .find((b) => b.text === "＋30").callback_data;
  await press(2, plus);
  assert.match(sent.at(-2).text, /Золофт \+30 → 50 табл\./);
  assert.match(sent.at(-1).text, /^📦 Аня \(2\) пополнил\(а\) запас/);
  assert.equal(sent.at(-1).chat_id, "1");
  // Повторное нажатие той же кнопки не прибавляет второй раз.
  await press(2, plus);
  assert.match(sent.at(-1).text, /уже учтено/);
  assert.equal(db.prepare("SELECT balance FROM inventory").get().balance, 50);

  await msg(2, "золофт +14,5");
  assert.equal(db.prepare("SELECT balance FROM inventory").get().balance, 64.5);
  // Чужой препарат текстом не пополняется.
  await msg(2, "Аспирин +5");
  assert.equal(db.prepare("SELECT balance FROM inventory").get().balance, 64.5);
});

test("бот: выбор препарата из справочника кнопкой", async (t) => {
  const { db, msg, tap, sent } = controls(t);
  await msg(2, "/start");
  db.exec("INSERT INTO drugs(name) VALUES('Ламотриджин')");
  await msg(1, "➕ Назначить");
  await tap("Аня");
  await tap("Ламотриджин");
  assert.match(sent.at(-1).text, /Количество на один приём для «Ламотриджин»/);
});
