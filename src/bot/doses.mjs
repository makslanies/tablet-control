import { minute, stamp } from "../lib/time.mjs";
import { api } from "../telegram/api.mjs";
import { notify } from "../scheduler/notify.mjs";

// Кнопки «⏰ 15/30/60 мин» под напоминанием.
export async function snoozeDose({ db, id, answer }, [, dose, delay]) {
  const next = minute() + Number(delay);
  const d = await db(
    "UPDATE doses SET retry=? WHERE id=? AND uid=? AND taken IS NULL AND reason IS NULL AND closed IS NULL RETURNING id",
    next,
    dose,
    id,
  ).first();
  if (d)
    await db("DELETE FROM skip_input WHERE uid=? AND dose=?", id, d.id).run();
  return answer(d ? "Напомним в " + stamp(next) : "Приём уже закрыт");
}

// Пропуск с причиной: кнопка «⏭ Пропустить», затем текст причины.
// Возвращает true, если сообщение обработано; иначе обработка продолжается.
export async function skipDose({ e, db, id, raw, reply, answer }, skip) {
  const t = minute();
  if (skip) await answer();
  if (skip?.[1] === "cancelSkip") {
    await db(
      "DELETE FROM skip_input WHERE uid=? AND dose=?",
      id,
      skip[2],
    ).run();
    await reply("Ввод причины отменён. Напоминания продолжаются.");
    return true;
  }
  if (skip?.[1] === "skip") {
    const d = await db(
      "SELECT * FROM doses WHERE id=? AND uid=? AND taken IS NULL AND reason IS NULL AND closed IS NULL",
      skip[2],
      id,
    ).first();
    if (!d) {
      await reply("Этот приём уже закрыт.");
      return true;
    }
    await db(
      "INSERT OR REPLACE INTO skip_input VALUES(?,?,?)",
      id,
      d.id,
      t + 10,
    ).run();
    await reply(
      "Пропуск · " +
        d.label +
        " · " +
        stamp(d.due) +
        "\nОтправьте причину до 160 символов в течение 10 минут. Главный аккаунт увидит её. После подтверждения напоминания об этом приёме прекратятся.",
      {
        inline_keyboard: [
          [
            {
              text: "Пропустить без комментария",
              callback_data: "omit:" + d.id,
            },
          ],
          [{ text: "Отмена", callback_data: "cancelSkip:" + d.id }],
        ],
      },
    );
    return true;
  }
  if (!skip && /^(\/|📅|📖|🏠)/u.test(raw)) {
    await db("DELETE FROM skip_input WHERE uid=?", id).run();
    return false;
  }
  const input = await db(
    "SELECT dose FROM skip_input WHERE uid=? AND expires>=?",
    id,
    t,
  ).first();
  if (skip && String(input?.dose) !== skip[2]) {
    await reply("Кнопка устарела.");
    return true;
  }
  if (!input) return false;
  if (raw.length > 160) {
    await reply("Сократите комментарий до 160 символов.");
    return true;
  }
  const d = await db(
    "UPDATE doses SET reason=?,retry=NULL,notice=? WHERE id=? AND uid=? AND taken IS NULL AND reason IS NULL AND closed IS NULL RETURNING *",
    raw || "Без комментария",
    t,
    input.dose,
    id,
  ).first();
  await db(
    "DELETE FROM skip_input WHERE uid=? AND dose=?",
    id,
    input.dose,
  ).run();
  if (!d) {
    await reply("Приём уже закрыт.");
    return true;
  }
  await reply("⏭ Отмечен пропуск · " + d.label + " · " + stamp(d.due));
  await notify(e, d.id, t);
  return true;
}

// Кнопка «✅ Выпил».
export async function takeDose({ e, db, id, cb, m }) {
  if (cb.from.id !== id || !/^take:\d+$/.test(cb.data)) return;
  const now = minute();
  const d = await db(
    "UPDATE doses SET taken=?,notice=? WHERE id=? AND uid=? AND taken IS NULL AND reason IS NULL AND closed IS NULL RETURNING *",
    now,
    now,
    cb.data.slice(5),
    id,
  ).first();
  await api(e, "answerCallbackQuery", {
    callback_query_id: cb.id,
    text: d ? "Приём отмечен" : "Уже отмечено или отменено",
  });
  if (!d) return;
  await db("DELETE FROM skip_input WHERE uid=? AND dose=?", id, d.id).run();
  await notify(e, d.id, now);
  await api(e, "editMessageText", {
    chat_id: id,
    message_id: m.message_id,
    text:
      "✅ " +
      d.label +
      " · по плану " +
      stamp(d.due) +
      "\nОтмечено " +
      stamp(now),
  });
}
