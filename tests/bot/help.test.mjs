import test from "node:test";
import assert from "node:assert/strict";
import { fixture, controls } from "../helpers/bot.mjs";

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
