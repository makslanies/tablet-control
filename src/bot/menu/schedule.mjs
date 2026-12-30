import { course, midnight } from "../../lib/time.mjs";
import { dayLabel, grid, home } from "./keyboard.mjs";

// «📅 Расписание»: список назначений, у админа — с кнопками управления.
export async function showSchedule(ctx) {
  const { db, id, admin, now, main, button, inline, pending, offer } = ctx;
  const { results } = await db(
    "SELECT p.*,u.name,i.balance,i.threshold,i.days_left FROM plans p LEFT JOIN users u ON u.uid=p.uid LEFT JOIN stock i ON i.uid=p.uid AND i.drug=p.drug WHERE p.uid=? OR ? ORDER BY p.uid,p.slot",
    id,
    +admin,
  ).all();
  if (!results.length && !pending) return main("Пока нет назначений.");
  for (const page of grid(results, 5)) {
    const lines = page.map(
      (p) =>
        (admin ? "#" + p.id + " · " + p.name + " (" + p.uid + ")\n" : "") +
        dayLabel(p.days) +
        " · " +
        p.slot +
        " · " +
        p.label +
        "\n" +
        (p.paused ? "⏸ Пауза · " : "") +
        (p.ends != null && p.ends < midnight(now) ? "Курс завершён · " : "") +
        course(p.starts, p.ends) +
        (admin && p.balance != null
          ? " · Остаток " +
            p.balance +
            " табл." +
            (p.days_left != null ? " (~" + p.days_left + " дн.)" : "") +
            " · " +
            (p.units ? "расход " + p.units : "⚠️ задайте расход")
          : ""),
    );
    const msg = "📅 Расписание · МСК\n\n" + lines.join("\n\n");
    if (admin)
      await inline(msg, [
        ...page.flatMap((p) => [
          [
            button("✏️ Изменить #" + p.id, "edit:" + p.id),
            button("Отменить #" + p.id, "remove:" + p.id),
          ],
          [
            button(
              (p.paused ? "▶ Возобновить #" : "⏸ Пауза #") + p.id,
              (p.paused ? "resume:" : "pause:") + p.id,
            ),
            button("💊 Запас #" + p.id, "stock:" + p.id),
          ],
        ]),
        [button(home, "home")],
      ]);
    else await main(msg);
  }
  if (pending) return offer();
  return;
}
