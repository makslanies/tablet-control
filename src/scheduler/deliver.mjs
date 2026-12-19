import { sql } from "../lib/db.mjs";
import { stamp } from "../lib/time.mjs";
import { send } from "../telegram/api.mjs";
import { notify } from "./notify.mjs";

// Отправляет участникам напоминания и повторы, админу — накопленные уведомления.
export async function deliver(e, now) {
  const { results } = await sql(
    e,
    "SELECT id,notice FROM doses WHERE (taken IS NULL AND retry<=?) OR notice<=? ORDER BY coalesce(notice,retry),id LIMIT 8",
    now,
    now,
  ).all();
  for (const row of results) {
    try {
      if (row.notice != null) {
        await notify(e, row.id, now);
        continue;
      }
      const d = await sql(
        e,
        "UPDATE doses SET retry=? WHERE id=? AND taken IS NULL AND retry<=? RETURNING *",
        now + 60,
        row.id,
        now,
      ).first();
      if (!d) continue;
      try {
        await send(
          e,
          d.uid,
          (now === d.due ? "⏰ Пора принять" : "🔔 Нет отметки за приём") +
            " · " +
            stamp(d.due) +
            "\n" +
            d.label +
            "\nЕсли уже приняли, отметьте этот приём. Не принимайте повторно из-за напоминания.",
          {
            inline_keyboard: [
              [{ text: "✅ Выпил", callback_data: "take:" + d.id }],
              [15, 30, 60].map((n) => ({
                text: "⏰ " + n + " мин",
                callback_data: "later:" + d.id + ":" + n,
              })),
              [{ text: "⏭ Пропустить", callback_data: "skip:" + d.id }],
            ],
          },
        );
      } catch (err) {
        await sql(
          e,
          "UPDATE doses SET retry=? WHERE id=? AND closed IS NULL AND reason IS NULL AND taken IS NULL AND retry=?",
          now + 2,
          d.id,
          now + 60,
        ).run();
        throw err;
      }
    } catch {
      console.error("Delivery failed", row.id);
    }
  }
}
