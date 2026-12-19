import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import worker from "../../src/worker.mjs";

// Бот с базой SQLite в памяти и имитацией Telegram API (отправленное — в sent).
export function fixture(t) {
  const db = new DatabaseSync(":memory:");
  db.exec(
    readFileSync(new URL("../../db/schema.sql", import.meta.url), "utf8"),
  );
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

// То же плюс нажатия кнопок: press(id, data) и tap(подпись) по последнему сообщению.
export function controls(t) {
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
