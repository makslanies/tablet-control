import { sql } from "../lib/db.mjs";
import { minute } from "../lib/time.mjs";
import { api, send } from "../telegram/api.mjs";
import { helpButton, instructions } from "./help.mjs";
import { menu } from "./menu/index.mjs";
import { keyboard } from "./menu/keyboard.mjs";
import { sendLoginCode } from "./login.mjs";
import { snoozeDose, skipDose, takeDose } from "./doses.mjs";
import { applyAction } from "./assign.mjs";
import { refill } from "./refill.mjs";

// Обработка одного обновления Telegram (личные сообщения и нажатия кнопок).
export async function update(e, u) {
  const cb = u.callback_query,
    m = cb?.message ?? u.message;
  if (m?.chat?.type !== "private") return;
  const id = m.chat.id,
    admin = String(id) === e.ADMIN_ID;
  const reply = (text, markup = keyboard(admin)) => send(e, id, text, markup);
  if (cb && cb.from.id !== id) return;
  const db = (q, ...args) => sql(e, q, ...args);
  const event = cb?.data || "";
  const snooze = /^later:(\d+):(15|30|60)$/.exec(event);
  const skip = /^(skip|omit|cancelSkip):(\d+)$/.exec(event);
  const raw = cb ? "" : m.text?.trim() || "";
  const answer = (text) =>
    api(e, "answerCallbackQuery", { callback_query_id: cb.id, text });
  const ctx = { e, cb, m, id, admin, db, reply, answer, raw };

  if (admin && ["/start dashboard", "📊 Дашборд", "/dashboard"].includes(raw))
    return sendLoginCode(e, id);
  if (raw === helpButton || raw === "/help") {
    if (!admin) {
      const canceled = await db(
        "DELETE FROM skip_input WHERE uid=? AND expires>=? RETURNING dose",
        id,
        minute(),
      ).first();
      if (canceled)
        return reply(
          "Ввод причины отменён. Пропуск не отмечен.\n\n" + instructions(false),
        );
    }
    return reply(instructions(admin));
  }
  if (snooze) return snoozeDose(ctx, snooze);
  if ((skip || (!admin && raw)) && (await skipDose(ctx, skip))) return;
  if (cb?.data?.startsWith("take:")) return takeDose(ctx);
  if (cb?.data?.startsWith("refill:"))
    await api(e, "answerCallbackQuery", { callback_query_id: cb.id });
  if (await refill(ctx)) return;

  if (cb) await api(e, "answerCallbackQuery", { callback_query_id: cb.id });
  if (!admin && !cb && ["/start", "/menu", "🏠 Меню"].includes(raw))
    await db(
      "INSERT INTO users VALUES(?,?) ON CONFLICT(uid) DO NOTHING",
      id,
      m.from.first_name,
    ).run();
  const action = await menu({
    db,
    // Кнопки диалога редактируют своё сообщение вместо отправки нового.
    reply: (msg, markup) =>
      cb &&
      m.message_id &&
      markup?.inline_keyboard &&
      /^(?:[a-f0-9]{12}|hist):/.test(cb.data)
        ? api(e, "editMessageText", {
            chat_id: id,
            message_id: m.message_id,
            text: msg,
            reply_markup: markup,
          }).catch(() => reply(msg, markup))
        : reply(msg, markup),
    id,
    admin,
    text: raw,
    data: event,
    now: minute(),
  });
  if (!admin || !action) return;
  return applyAction(ctx, action);
}
