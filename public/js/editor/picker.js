import { app } from "../store.js";
import { esc, btn } from "../ui/html.js";

// Поиск и выбор препарата из справочника в форме назначения.
export function pickerHtml(query = "") {
  const q = query.trim().toLowerCase();
  const names = app.state.drugs
    .map((d) => d.name)
    .sort((a, b) => a.localeCompare(b, "ru"));
  const found = names.filter((n) => n.toLowerCase().includes(q)).slice(0, 8);
  const exact = names.some((n) => n.toLowerCase() === q);
  return (
    found
      .map((n) =>
        btn(
          n,
          { act: "drug-pick", name: n },
          n.toLowerCase() === q ? "chosen" : "",
        ),
      )
      .join("") +
    (q && !exact
      ? '<p class="hint">Новый препарат «' +
        esc(query.trim()) +
        "» будет добавлен в список при сохранении.</p>"
      : !names.length
        ? '<p class="hint">Список препаратов пуст — введите название.</p>'
        : "")
  );
}
export function updatePicker(form) {
  const el = form.querySelector(".picker");
  if (el) el.innerHTML = pickerHtml(form.drug.value);
}
