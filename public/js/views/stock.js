import { pill, btn, row, card } from "../ui/html.js";

// «Запасы»: остатки препаратов у участников.
export function stockView(c) {
  const { plans, person } = c;
  let html = "";
  const stocks = [
    ...new Map(plans.map((p) => [JSON.stringify([p.uid, p.drug]), p])).values(),
  ].sort(
    (a, b) =>
      Number(b.balance !== null && b.balance <= b.threshold) -
      Number(a.balance !== null && a.balance <= a.threshold),
  );
  html =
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
          (p.balance != null ? " · порог " + p.threshold + " табл." : ""),
        p.balance == null
          ? pill("Нет учёта")
          : pill(
              p.balance +
                " табл." +
                (p.balance <= p.threshold ? " · Пополнить" : ""),
              p.balance <= p.threshold ? "red" : "green",
            ),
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
