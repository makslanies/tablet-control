import { pill, btn, row, card } from "../ui/html.js";
import { date, names } from "../ui/format.js";

// «Назначения»: расписание с кнопками изменения.
export function plansView(c) {
  const { today, users, plans, person, active } = c;
  let html = "";
  html =
    '<div class="toolbar">' +
    (users.length
      ? btn("＋ Назначить", { act: "plan-new" }, "primary")
      : btn("＋ Сначала добавьте участника", { act: "user-new" }, "primary")) +
    "</div>";
  html += card(
    "Расписание · МСК",
    [...plans]
      .sort(
        (a, b) =>
          person(a).localeCompare(person(b), "ru") ||
          a.slot.localeCompare(b.slot),
      )
      .map((p) =>
        row(
          p.slot,
          p.label,
          person(p) +
            " · " +
            (p.days === 127
              ? "Каждый день"
              : names.filter((_, i) => p.days & (1 << i)).join(", ")) +
            (p.starts != null ? " · с " + date(p.starts) : "") +
            (p.ends != null ? " по " + date(p.ends) : ""),
          active(p, today)
            ? pill("Активно", "green")
            : pill(
                p.paused
                  ? "Пауза"
                  : p.ends != null && p.ends < today
                    ? "Завершено"
                    : "Ожидается",
              ),
          btn("Изменить", { act: "plan-edit", id: p.id }),
        ),
      ),
    "Назначений нет.",
  );
  return html;
}
