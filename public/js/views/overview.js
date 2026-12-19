import { app } from "../store.js";
import { row, card } from "../ui/html.js";
import { clock, date, dt, names, week } from "../ui/format.js";

// «Обзор»: прогресс дня и приёмы на выбранную дату.
export function overviewView(c) {
  const { today, minute, day, plans, doses, active, status, detail, marks } = c;
  let html = "";
  const items = doses.filter(
    (d) => d.due >= day && d.due < day + 1440 && !d.closed,
  );
  if (day >= today)
    for (const p of plans) {
      if (
        !active(p, day) ||
        !(p.days & (1 << week(day))) ||
        p.due >= day + 1440
      )
        continue;
      const due =
        day + Number(p.slot.slice(0, 2)) * 60 + Number(p.slot.slice(3));
      if (due >= p.due && !items.some((d) => d.plan === p.id && d.due === due))
        items.push({ ...p, due });
    }
  items.sort((a, b) => a.due - b.due);
  const n = items.length,
    ok = items.filter((d) => d.taken != null).length,
    pct = n ? Math.round((ok * 100) / n) : 0;
  const next = items.find((d) => d.due > minute);
  const waiting = items.filter(
    (d) => d.due <= minute && d.taken == null && d.reason == null,
  ).length;
  html =
    '<section class="hero"><div><small>' +
    (app.offset === 0 ? "СЕГОДНЯ · " : "") +
    date(day, { day: "numeric", month: "long" }).toUpperCase() +
    "</small><h2>" +
    (n ? "Подтверждено " + ok + " из " + n : "Нет приёмов") +
    "</h2>Без отметки: " +
    waiting +
    (next ? " · Далее в " + clock(next.due) : "") +
    '</div><div class="meter" style="--progress:' +
    pct +
    '%"><b>' +
    (n ? pct + "%" : "—") +
    "</b></div></section>";
  html +=
    '<div class="days">' +
    Array.from({ length: 7 }, (_, i) => {
      const t = today + (i - 3) * 1440;
      return (
        '<button data-day="' +
        (i - 3) +
        '" class="' +
        (app.offset === i - 3 ? "active" : "") +
        '">' +
        names[week(t)] +
        "<b>" +
        dt(t).getUTCDate() +
        "</b></button>"
      );
    }).join("") +
    "</div>";
  html += card(
    "Приёмы · МСК",
    items.map((d) =>
      row(clock(d.due), d.label, detail(d), status(d), marks(d)),
    ),
    "На эту дату приёмов нет.",
  );
  return html;
}
