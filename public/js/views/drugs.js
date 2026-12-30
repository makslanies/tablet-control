import { app } from "../store.js";
import { btn, row, card } from "../ui/html.js";

// «Препараты»: справочник названий для назначений и запасов.
export function drugsView() {
  const { drugs } = app.state;
  return (
    '<div class="toolbar">' +
    btn("＋ Препарат", { act: "drug-new" }, "primary") +
    "</div>" +
    card(
      "Список препаратов",
      [...drugs]
        .sort((a, b) => a.name.localeCompare(b.name, "ru"))
        .map((d) =>
          row(
            "",
            d.name,
            (d.plans ? "назначений: " + d.plans : "не назначен") +
              (d.stocks ? " · запасов: " + d.stocks : ""),
            "",
            btn("Изменить", { act: "drug-edit", id: d.id }),
          ),
        ),
      "Список пуст. Добавьте препарат или создайте назначение — название попадёт сюда само.",
    ) +
    "<p>Переименование меняет название во всех назначениях, запасах и истории. Удалить можно только препарат, который нигде не используется.</p>"
  );
}
