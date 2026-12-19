import { sql } from "../lib/db.mjs";
import { stamp } from "../lib/time.mjs";
import { send } from "../telegram/api.mjs";

// Сообщает главному аккаунту об отметке приёма или пропуске.
export async function notify(e, id, now) {
  const d = await sql(
    e,
    "UPDATE doses SET notice=? WHERE id=? AND notice<=? RETURNING *",
    now + 2,
    id,
    now,
  ).first();
  if (!d) return;
  const user = await sql(
    e,
    "SELECT name FROM users WHERE uid=?",
    d.uid,
  ).first();
  await send(
    e,
    e.ADMIN_ID,
    d.reason != null
      ? "⏭ " +
          user.name +
          " (" +
          d.uid +
          ") отметил пропуск\n" +
          d.label +
          " · " +
          stamp(d.due) +
          "\nПричина: " +
          d.reason
      : "✅ " +
          user.name +
          " (" +
          d.uid +
          ") подтвердил приём\n" +
          d.label +
          "\nПо плану " +
          stamp(d.due) +
          "\nОтметка " +
          stamp(d.taken),
  );
  await sql(e, "UPDATE doses SET notice=NULL WHERE id=?", id).run();
}
