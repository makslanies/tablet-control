export const historyButton = "📖 История";
const pageSize = 7;
function stamp(t) {
  const iso = new Date((t + 180) * 60000).toISOString();
  return (
    iso.slice(8, 10) +
    "." +
    iso.slice(5, 7) +
    "." +
    iso.slice(0, 4) +
    " " +
    iso.slice(11, 16)
  );
}
export async function history({
  db,
  admin,
  id,
  data,
  now,
  inline,
  button,
  main,
}) {
  const match = /^hist:(\d{1,16}):(7|30|0):(\d{1,8})(:stats)?$/.exec(data);
  if (admin && !match) {
    const { results } = await db(
      "SELECT uid,name FROM users ORDER BY name,uid",
    ).all();
    if (!results.length) return main("Участников пока нет.");
    for (let i = 0; i < results.length; i += 20) {
      await inline(
        "📖 Чью историю показать?",
        results
          .slice(i, i + 20)
          .map((u) => [
            button(u.name + " · " + u.uid, "hist:" + u.uid + ":7:0"),
          ]),
      );
    }
    return;
  }
  const uid = match ? Number(match[1]) : id;
  if (!Number.isSafeInteger(uid) || (!admin && uid !== id))
    return main("Доступна только ваша история.");
  const user = await db("SELECT name FROM users WHERE uid=?", uid).first();
  if (!user) return main("Участник не найден.");
  const days = match ? Number(match[2]) : 7,
    page = match ? Number(match[3]) : 0;
  const start = days ? now - ((now + 180) % 1440) - (days - 1) * 1440 : 0;
  const where = " FROM doses WHERE uid=? AND due BETWEEN ? AND ?";
  const totals = await db(
    "SELECT count(*) n,count(taken) confirmed,count(reason) skipped,count(closed) closed" +
      where,
    uid,
    start,
    now,
  ).first();
  if (match?.[4]) {
    const { results } = await db(
      "SELECT coalesce(drug,label) AS item,count(*) n,count(taken) ok" +
        where +
        " AND closed IS NULL GROUP BY item ORDER BY item LIMIT 11 OFFSET ?",
      uid,
      start,
      now,
      page * 10,
    ).all();
    const link = (p) => "hist:" + uid + ":" + days + ":" + p + ":stats";
    const lines = [
      "📊 " + user.name + " · " + (days ? days + " дн." : "всё время"),
      "Подтверждения среди запланированных приёмов к текущему времени. Закрытые напоминания исключены.",
    ];
    for (const r of results.slice(0, 10))
      lines.push(
        r.item +
          " · " +
          r.ok +
          " из " +
          r.n +
          " (" +
          Math.round((100 * r.ok) / r.n) +
          "%)",
      );
    if (!results.length) lines.push("Нет данных.");
    const rows = [];
    if (page) rows.push([button("← Назад", link(page - 1))]);
    if (results.length > 10) rows.push([button("Далее →", link(page + 1))]);
    rows.push([button("📖 История", "hist:" + uid + ":" + days + ":0")]);
    return inline(lines.join("\n\n"), rows);
  }
  const last = Math.max(0, Math.ceil(totals.n / pageSize) - 1);
  const current = Math.min(last, page);
  const { results } = await db(
    "SELECT label,due,taken,reason,closed" +
      where +
      " ORDER BY due DESC,id DESC LIMIT ? OFFSET ?",
    uid,
    start,
    now,
    pageSize,
    current * pageSize,
  ).all();
  const lines = [
    "📖 " + (admin ? user.name + " (" + uid + ")" : "Моя история"),
    (days ? "Последние " + days + " дн., включая сегодня" : "За всё время") +
      " · МСК",
    "✅ Подтверждено " +
      totals.confirmed +
      " из " +
      (totals.n - totals.closed) +
      " · Пропущено " +
      totals.skipped +
      " · Без отметки " +
      (totals.n - totals.confirmed - totals.skipped - totals.closed),
  ];
  if (!results.length) lines.push("\nЗа этот период записей нет.");
  for (const d of results)
    lines.push(
      "\n" + stamp(d.due) + " · " + d.label,
      d.closed
        ? "▫️ Напоминания прекращены"
        : d.reason != null
          ? "⏭ Пропуск · " + d.reason
          : d.taken == null
            ? "⏳ Нет отметки"
            : "✅ Отмечено " + stamp(d.taken),
    );
  const link = (period, p) => "hist:" + uid + ":" + period + ":" + p;
  const rows = [
    [
      [7, "7 дней"],
      [30, "30 дней"],
      [0, "Всё время"],
    ].map(([n, title]) => button((days === n ? "✓ " : "") + title, link(n, 0))),
  ];
  rows.push([button("📊 По препаратам", link(days, 0) + ":stats")]);
  if (last) {
    lines.push("\nСтраница " + (current + 1) + " из " + (last + 1));
    const nav = [];
    if (current > 0) nav.push(button("← Новее", link(days, current - 1)));
    if (current < last) nav.push(button("Старее →", link(days, current + 1)));
    rows.push(nav);
  }
  if (admin) rows.push([button("👥 Другой участник", "hist:users")]);
  return inline(lines.join("\n"), rows);
}
