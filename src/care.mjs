export const midnight = (t) => t - ((t + 180) % 1440);
export const date = (t) =>
  new Date((t + 180) * 60000)
    .toISOString()
    .slice(0, 10)
    .split("-")
    .reverse()
    .join(".");
export const course = (a, b) =>
  a == null && b == null
    ? "Без ограничения"
    : (a == null ? "" : "с " + date(a)) + (b == null ? "" : " по " + date(b));
export function parseDate(s) {
  const m = /^(\d\d)\.(\d\d)\.(\d{4})$/.exec(s);
  if (!m) return null;
  const t = Date.UTC(+m[3], +m[2] - 1, +m[1]) / 60000 - 180;
  return date(t) === s ? t : null;
}
export function units(q) {
  if (q === "¼ таблетки") return 0.25;
  if (q === "¾ таблетки") return 0.75;
  if (q === "½ таблетки") return 0.5;
  if (q === "1½ таблетки") return 1.5;
  const m =
    /^(\d+(?:[.,]\d{1,4})?)\s*(?:таблет(?:ка|ок|ки)|таб\.?|шт\.?)$/i.exec(q);
  return m ? Number(m[1].replace(",", ".")) || null : null;
}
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
  const low = await db(
    "UPDATE inventory SET warn=? WHERE rowid IN (SELECT rowid FROM inventory WHERE warn<=? LIMIT 3) RETURNING *, (SELECT name FROM users WHERE uid=inventory.uid) AS person",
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
          " табл.",
      );
      await db(
        "UPDATE inventory SET warn=NULL WHERE uid=? AND drug=? AND warn=?",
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
