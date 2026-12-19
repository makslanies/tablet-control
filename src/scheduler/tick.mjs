import { sql } from "../lib/db.mjs";
import { minute, midnight, stamp } from "../lib/time.mjs";
import { send } from "../telegram/api.mjs";
import { reminders } from "./reminders.mjs";
import { deliver } from "./deliver.mjs";

// Ежеминутный cron: создаёт приёмы по расписанию и рассылает уведомления.
export async function tick(e, now = minute()) {
  if (!e.ADMIN_ID) return;
  const day = midnight(now);
  // Unix epoch was Thursday (Monday index 3). Shift minutes to Moscow before dividing.
  await e.DB.batch([
    sql(
      e,
      "UPDATE doses SET closed=1,retry=NULL WHERE taken IS NULL AND reason IS NULL AND closed IS NULL AND plan IN (SELECT id FROM plans WHERE ends<?)",
      day,
    ),
    sql(
      e,
      "INSERT OR IGNORE INTO doses(plan,uid,label,due,retry,drug) SELECT id,uid,label,due,?,drug FROM plans WHERE paused=0 AND (starts IS NULL OR due>=starts) AND (ends IS NULL OR (due<ends+1440 AND ends>=?)) AND due<=? AND (days & (1 << (((due+180)/1440+3)%7)))<>0",
      now,
      day,
      now,
    ),
    sql(e, "UPDATE plans SET due=due+1440 WHERE due<=?", now),
  ]);
  await reminders({
    db: (q, ...args) => sql(e, q, ...args),
    send: (id, text) => send(e, id, text),
    admin: e.ADMIN_ID,
    now,
    stamp,
  }).catch(() => console.error("Report delivery failed"));
  await deliver(e, now);
}
