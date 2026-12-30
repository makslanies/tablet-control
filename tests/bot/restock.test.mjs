import test from "node:test";
import assert from "node:assert/strict";
import { tick } from "../../src/worker.mjs";
import { controls } from "../helpers/bot.mjs";

test("бот: остаток после назначения, порог в днях и пополнение", async (t) => {
  const { db, msg, tap, e, sent } = controls(t);
  await msg(2, "/start");
  await msg(1, "/add 2 09:00,21:00 Пример | 1 таблетка");
  assert.match(sent.at(-1).text, /Сколько таблеток сейчас на руках/);
  await tap("Указать остаток");
  await tap("20 табл.");
  await tap("Записать");
  assert.deepEqual(
    { ...db.prepare("SELECT balance,threshold FROM inventory").get() },
    { balance: 20, threshold: 7 },
  );
  const now = Math.floor(Date.now() / 60000);
  await tick(e, now);
  assert.equal(sent.filter((m) => m.text.startsWith("🛒")).length, 0);
  await msg(1, "📅 Расписание");
  assert.match(sent.at(-1).text, /Остаток 20 табл\. \(~10 дн\.\)/);

  await tap("Запас #1");
  await tap("＋30");
  assert.match(
    sent.at(-1).text,
    /пополнено на 30 · остаток 50 табл\. Хватит примерно на 25 дн\./,
  );
  await msg(1, "📅 Расписание");
  await tap("Запас #1");
  await msg(1, "+2,5");
  assert.equal(db.prepare("SELECT balance FROM inventory").get().balance, 52.5);

  // Второе назначение того же препарата не предлагает учёт ещё раз.
  await msg(1, "/add 2 13:00 Пример | 1 таблетка");
  assert.doesNotMatch(sent.at(-1).text, /Сколько таблеток/);
  db.prepare("UPDATE inventory SET balance=9").run();
  await tick(e, now + 1);
  assert.equal(sent.filter((m) => m.text.startsWith("🛒")).length, 1);
});
