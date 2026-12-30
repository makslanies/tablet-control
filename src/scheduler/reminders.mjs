import { midnight } from "../lib/time.mjs";

// Админу: просроченные приёмы, низкий запас и вечерняя сводка.
export async function reminders({ db, send, admin, now, stamp }) {
  const day = midnight(now);
  // Claims expire on failed deliveries. Only one invocation sends each alert.
  const late = await db(
    `UPDATE doses SET alerted=? WHERE id IN (SELECT id FROM doses WHERE due<=? AND taken IS NULL AND reason IS NULL AND closed IS NULL AND (alerted IS NULL OR alerted<=?) ORDER BY due LIMIT 4) RETURNING *, (SELECT name FROM users WHERE uid=doses.uid) AS person`,
    now + 3,
    now - 120,
    now,
  ).all();
  for (const d of late.results) {
    try {
      await send(
        admin,
        "⚠️ Два часа или больше без отметки\n" +
          (d.person || d.uid) +
          " (" +
          d.uid +
          ") · " +
          d.label +
          "\nПо плану " +
          stamp(d.due),
      );
      await db("UPDATE doses SET alerted=9999999999 WHERE id=?", d.id).run();
    } catch {
      console.error("Late alert failed", d.id);
    }
  }
  // Порог в днях: warn=0 — нужно предупредить, 9999999999 — уже предупредили.
  // Когда запаса снова хватает дольше порога, состояние сбрасывается.
  await db(
    "UPDATE inventory SET warn=NULL WHERE warn IS NOT NULL AND NOT EXISTS (SELECT 1 FROM stock s WHERE s.uid=inventory.uid AND s.drug=inventory.drug AND s.days_left<=s.threshold)",
  ).run();
  await db(
    "UPDATE inventory SET warn=0 WHERE warn IS NULL AND EXISTS (SELECT 1 FROM stock s WHERE s.uid=inventory.uid AND s.drug=inventory.drug AND s.days_left<=s.threshold)",
  ).run();
  const low = await db(
    "UPDATE inventory SET warn=? WHERE rowid IN (SELECT rowid FROM inventory WHERE warn<=? LIMIT 3) RETURNING *, (SELECT name FROM users WHERE uid=inventory.uid) AS person, (SELECT days_left FROM stock s WHERE s.uid=inventory.uid AND s.drug=inventory.drug) AS days_left",
    now + 3,
    now,
  ).all();
  for (const item of low.results) {
    try {
      await send(
        admin,
        "🛒 Пора пополнить запас\n" +
          item.person +
          " (" +
          item.uid +
          ") · " +
          item.drug +
          "\nОсталось " +
          item.balance +
          " табл. — примерно на " +
          item.days_left +
          " дн.",
      );
      await db(
        "UPDATE inventory SET warn=9999999999 WHERE uid=? AND drug=? AND warn=?",
        item.uid,
        item.drug,
        now + 3,
      ).run();
    } catch {
      console.error("Stock alert failed");
    }
  }
  if (now - day < 1260) return;
  const claim = await db(
    "INSERT INTO reports(day,retry) VALUES(?,?) ON CONFLICT(day) DO UPDATE SET retry=excluded.retry WHERE reports.retry<=? RETURNING day",
    day,
    now + 5,
    now,
  ).first();
  if (!claim) return;
  const { results } = await db(
    `SELECT u.name,u.uid,count(d.id) n,count(d.taken) ok,count(d.reason) skipped FROM users u LEFT JOIN doses d ON u.uid=d.uid AND d.due BETWEEN ? AND ? AND d.closed IS NULL GROUP BY u.uid ORDER BY u.name`,
    day,
    now,
  ).all();
  const title =
    "🌙 Сводка на " +
    stamp(now) +
    "\n✅ Подтверждено · ⏭ Пропущено · ⏳ Нет отметки";
  let body = title;
  for (const u of results) {
    if (body.length > 3500) {
      await send(admin, body);
      body = title;
    }
    body +=
      "\n\n" +
      u.name +
      " (" +
      u.uid +
      ")\n" +
      (u.n
        ? "✅ " +
          u.ok +
          " · ⏭ " +
          u.skipped +
          " · ⏳ " +
          (u.n - u.ok - u.skipped)
        : "Нет приёмов к этому времени");
  }
  if (results.length) await send(admin, body);
  await db("UPDATE reports SET retry=NULL WHERE day=?", day).run();
}
