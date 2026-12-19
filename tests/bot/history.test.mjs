import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "../helpers/bot.mjs";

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
