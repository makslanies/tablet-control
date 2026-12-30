import { pill, btn, row, card } from "../ui/html.js";

// Запаса хватит не дольше порога (в днях) — пора пополнить.
const low = (p) =>
  p.balance != null && p.days_left != null && p.days_left <= p.threshold;

// «Запасы»: остатки препаратов у участников и на сколько дней их хватит.
export function stockView(c) {
  const { plans, person } = c;
  const stocks = [
    ...new Map(plans.map((p) => [JSON.stringify([p.uid, p.drug]), p])).values(),
  ].sort((a, b) => Number(low(b)) - Number(low(a)));
  let html =
    '<div class="toolbar">' +
    (plans.length
      ? btn("＋ Учёт запаса", { act: "stock-new" }, "primary")
      : "") +
    "</div>";
  html += card(
    "Остатки у участников",
    stocks.map((p) =>
      row(
        "",
        p.drug || p.label,
        person(p) +
          (p.balance != null
            ? " · предупредить за " + p.threshold + " дн."
            : ""),
        p.balance == null
          ? pill("Нет учёта")
          : pill(
              p.balance +
                " табл." +
                (p.days_left != null ? " · ~" + p.days_left + " дн." : "") +
                (low(p) ? " · Пополнить" : ""),
              low(p) ? "red" : "green",
            ),
        (p.balance != null
          ? btn("＋ Пополнить", {
              act: "stock-add",
              uid: p.uid,
              drug: p.drug || p.label,
            })
          : "") +
          btn(p.balance == null ? "Включить" : "Изменить", {
            act: "stock-edit",
            uid: p.uid,
            drug: p.drug || p.label,
          }),
      ),
    ),
    "Нет препаратов для учёта. Сначала создайте назначение.",
  );
  return html;
}
