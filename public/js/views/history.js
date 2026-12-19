import { app } from "../store.js";
import { pill, row, card } from "../ui/html.js";
import { clock, date } from "../ui/format.js";

// «История»: статистика по препаратам и журнал.
export function historyView(c) {
  const { today, doses, status, detail, marks } = c;
  let html = "";
  const records = doses.filter((d) => d.due >= today - (app.period - 1) * 1440);
  html =
    '<div class="days">' +
    [1, 7, 30]
      .map(
        (n) =>
          '<button class="' +
          (n === app.period ? "active" : "") +
          '" data-period="' +
          n +
          '">' +
          (n === 1 ? "Сегодня" : n + " дней") +
          "</button>",
      )
      .join("") +
    "</div>";
  const groups = new Map();
  for (const d of records)
    if (!d.closed) {
      const key = d.drug || d.label;
      const v = groups.get(key) || [0, 0];
      v[0] += Number(d.taken != null);
      v[1]++;
      groups.set(key, v);
    }
  if (groups.size)
    html += card(
      "По препаратам",
      [...groups].map(([name, [a, b]]) =>
        row(
          "",
          name,
          "Подтверждено " + a + " из " + b,
          pill(Math.round((100 * a) / b) + "%"),
        ),
      ),
    );
  html += card(
    "Журнал · МСК",
    records.map((d) =>
      row(
        date(d.due) + " · " + clock(d.due),
        d.label,
        detail(d),
        status(d),
        marks(d),
      ),
    ),
    "За этот период записей нет.",
  );
  return html;
}
