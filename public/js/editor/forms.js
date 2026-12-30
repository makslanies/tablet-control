import { app } from "../store.js";
import { btn, field, input, options } from "../ui/html.js";
import { iso, names } from "../ui/format.js";
import { open, people, timeRow } from "./dialog.js";
import { pickerHtml } from "./picker.js";

export function planForm(p) {
  const days = p?.days ?? 127;
  open(
    "plan",
    p ? "Изменить назначение" : "Новое назначение",
    field("Участник", people(p?.uid, !!p)) +
      field(
        "Препарат",
        input(
          "drug",
          p?.drug ?? p?.label.split(" — ")[0] ?? "",
          'type="search" autocomplete="off" placeholder="Начните вводить название" maxlength="100" required',
        ) +
          '<div class="picker">' +
          pickerHtml(p?.drug ?? p?.label.split(" — ")[0] ?? "") +
          "</div>",
      ) +
      field(
        "Количество",
        input(
          "qty",
          p ? p.label.split(" — ").slice(1).join(" — ") : "1 таблетка",
          'list="qty" maxlength="60" required',
        ) +
          '<datalist id="qty">' +
          options(
            [
              "¼ таблетки",
              "½ таблетки",
              "¾ таблетки",
              "1 таблетка",
              "1½ таблетки",
              "2 таблетки",
              "3 таблетки",
            ].map((q) => [q, q]),
          ) +
          "</datalist>",
      ) +
      field(
        p ? "Время · МСК" : "Время приёма · МСК",
        '<div class="times">' +
          timeRow(p?.slot ?? "09:00") +
          "</div>" +
          (p ? "" : btn("＋ Ещё время", { act: "time-add" }, "small")),
      ) +
      field(
        "Дни недели",
        '<div class="chips">' +
          names
            .map(
              (n, i) =>
                '<label class="chip"><input type="checkbox" name="day" value="' +
                i +
                '"' +
                (days & (1 << i) ? " checked" : "") +
                " />" +
                n +
                "</label>",
            )
            .join("") +
          btn("Каждый день", { act: "all-days" }, "small") +
          "</div>",
      ) +
      '<div class="pair">' +
      "<div>" +
      field("Начало курса", input("starts", iso(p?.starts), 'type="date"')) +
      "</div>" +
      "<div>" +
      field("Окончание", input("ends", iso(p?.ends), 'type="date"')) +
      "</div>" +
      "</div>" +
      (p
        ? ""
        : '<div class="pair"><div>' +
          field(
            "Остаток сейчас, табл.",
            input(
              "balance",
              "",
              'type="number" min="0" step="0.25" placeholder="Не учитывать"',
            ),
          ) +
          "</div><div>" +
          field(
            "Предупредить за, дней",
            input("threshold", 7, 'type="number" min="0" step="1"'),
          ) +
          "</div></div>" +
          "<p>Если указать остаток, каждая отметка «Выпил» будет его уменьшать, а бот предупредит, когда таблеток останется на указанное число дней.</p>") +
      '<div class="chips" style="margin-top:18px"><label class="chip"><input type="checkbox" name="paused"' +
      (p?.paused ? " checked" : "") +
      " />Пауза — не напоминать</label></div>",
    { id: p?.id, uid: p?.uid, remove: !!p },
  );
}
export function stockForm(uid, drug) {
  const items = [
    ...new Map(
      app.state.plans.map((p) => [p.uid + "|" + (p.drug || p.label), p]),
    ).values(),
  ];
  const p = items.find((x) => x.uid === uid && (x.drug || x.label) === drug);
  open(
    "stock",
    p ? "Запас · " + drug : "Учёт запаса",
    (p
      ? field("Участник", people(uid, true))
      : field(
          "Препарат участника",
          '<select name="pick">' +
            options(
              items.map((x) => [
                x.uid + "|" + (x.drug || x.label),
                (x.drug || x.label) +
                  " · " +
                  (app.state.users.find((u) => u.uid === x.uid)?.name || x.uid),
              ]),
            ) +
            "</select>",
        )) +
      '<div class="pair"><div>' +
      field(
        "Остаток, табл.",
        input(
          "balance",
          p?.balance ?? "",
          'type="number" min="0" step="0.25" required',
        ),
      ) +
      "</div><div>" +
      field(
        "Предупредить за, дней",
        input(
          "threshold",
          p?.threshold ?? 7,
          'type="number" min="0" step="1" required',
        ),
      ) +
      "</div></div>" +
      "<p>Остаток уменьшается при каждой отметке «Выпил». Когда таблеток останется на указанное число дней (по текущему расписанию), бот напомнит пополнить запас." +
      (p?.days_left != null
        ? " Сейчас хватит примерно на " + p.days_left + " дн."
        : "") +
      "</p>",
    { uid, drug, remove: p?.balance != null },
  );
}
export function userForm(u) {
  open(
    "user",
    u ? "Участник" : "Новый участник",
    field(
      "Telegram ID",
      input(
        "uid",
        u?.uid ?? "",
        'inputmode="numeric" pattern="\\d+" required' + (u ? " disabled" : ""),
      ),
    ) +
      field("Имя", input("name", u?.name ?? "", 'maxlength="64" required')) +
      (u
        ? ""
        : "<p>Участник должен сам открыть бота и нажать «Старт», иначе Telegram не даст боту написать ему.</p>"),
    { uid: u?.uid, remove: !!u },
  );
}
export function drugForm(d) {
  open(
    "drug",
    d ? "Препарат" : "Новый препарат",
    field(
      "Название",
      input("name", d?.name ?? "", 'maxlength="100" required'),
    ) +
      (d?.plans || d?.stocks
        ? "<p>Новое название появится во всех назначениях, запасах и истории.</p>"
        : ""),
    { id: d?.id, remove: !!d && !d.plans && !d.stocks },
  );
}
