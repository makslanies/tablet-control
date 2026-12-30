import {
  dayLabel,
  drugRows,
  grid,
  hours,
  normalizeQuantity,
  quantities,
  weekdays,
} from "./keyboard.mjs";

// Пошаговый мастер назначения: название → количество → время → дни.
export async function wizard(ctx, s, token, value) {
  const { db, id, data, main, prompt, review } = ctx;
  let { text } = ctx;

  if (
    s.step === "confirm" &&
    s.plan &&
    ["name", "qty", "time", "days"].includes(value)
  ) {
    s.step = value;
    if (value === "name")
      return prompt(
        s,
        "Выберите препарат или введите новое название вместо «" + s.name + "».",
        await drugRows(db),
      );
    if (value === "qty")
      return prompt(
        s,
        "Выберите количество или напишите свой вариант.",
        grid(
          quantities.map((q, i) => [q, i]),
          2,
        ),
      );
    if (value === "time")
      return prompt(
        s,
        "Выберите новое время (МСК) или напишите его, например 08:30.",
        grid(
          hours.map((h) => [h, h.slice(0, 2)]),
          4,
        ),
      );
  }
  if (s.step === "name") {
    const picked = /^n\d+$/.test(value || "")
      ? (await db("SELECT name FROM drugs WHERE id=?", value.slice(1)).first())
          ?.name
      : null;
    if (picked) text = picked;
    if (!text || text.length > 120 || /[|\n]/.test(text))
      return main("Введите название одной строкой до 120 символов без |.");
    if (s.plan) return review({ ...s, name: text });
    return prompt(
      { ...s, step: "qty", name: text },
      "Количество на один приём для «" +
        text +
        "»? Выберите или напишите свой вариант.",
      grid(
        quantities.map((q, i) => [q, i]),
        2,
      ),
    );
  }
  if (s.step === "qty") {
    const qty = data ? quantities[value] : normalizeQuantity(text);
    if (!qty || qty.length > 60 || /[|\n]/.test(qty))
      return main("Укажите количество одной строкой до 60 символов без |.");
    if (s.plan) return review({ ...s, qty });
    Object.assign(s, { step: "time", qty, slots: [] });
  } else if (s.step === "time") {
    if (s.plan) {
      const slot = data ? value + ":00" : text;
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(slot))
        return main("Введите время в формате 08:30.");
      return review({ ...s, slots: [slot] });
    }
    if (value === "daily" && s.slots.length) return review({ ...s, days: 127 });
    if (value === "done" && s.slots.length) {
      s.step = "days";
      s.days = 0;
    } else if (data && hours.includes(value + ":00")) {
      const slot = value + ":00";
      if (s.slots.length >= 24 && !s.slots.includes(slot))
        return main("Максимум 24 времени.");
      s.slots = s.slots.includes(slot)
        ? s.slots.filter((t) => t !== slot)
        : [...s.slots, slot];
    } else if (
      !data &&
      /^([01]\d|2[0-3]):[0-5]\d$/.test(text) &&
      new Set([...s.slots, text]).size <= 24
    ) {
      s.slots = [...new Set([...s.slots, text])];
    } else if (value === "clear") s.slots = [];
    else
      return main(
        "Выберите время или напишите его в формате 08:30. До 24 времён.",
      );
  } else if (s.step === "days") {
    if (value === "next" && s.days) return review(s);
    if (/^d[0-6]$/.test(value)) s.days ^= 1 << Number(value[1]);
    if (["127", "31", "96", "0"].includes(value)) s.days = Number(value);
  } else {
    const command =
      s.step === "remove" && value === "delete"
        ? "/del " + s.plan
        : s.step === "confirm" && value === "save"
          ? s
          : null;
    if (!command)
      return main("Подтвердите действие кнопкой или вернитесь в меню.");
    if (typeof command === "object") return { ...command, saveToken: token };
    const result = await db(
      "DELETE FROM dialogs WHERE uid=? AND token=?",
      id,
      token,
    ).run();
    if (result.meta.changes) return command;
    return main("Действие уже обработано.");
  }
  s.slots.sort();
  if (s.step === "days") {
    const rows = [
      [
        ["Каждый день", "127"],
        ["Будни", "31"],
        ["Выходные", "96"],
      ],
      ...grid(
        weekdays.map((d, i) => [(s.days & (1 << i) ? "✓ " : "") + d, "d" + i]),
        4,
      ),
    ];
    if (s.days) {
      rows.unshift([["Проверить перед сохранением →", "next"]]);
      rows.push([["Очистить дни", "0"]]);
    }
    return prompt(
      s,
      "Выберите дни приёма · МСК\n" +
        (dayLabel(s.days) || "Дни пока не выбраны") +
        (s.days
          ? "\nНажмите «Проверить перед сохранением →». На следующем экране появится кнопка «✅ Сохранить назначение»."
          : ""),
      rows,
    );
  }
  const summary =
    s.who + "\n" + s.name + " — " + s.qty + "\nМСК · " + s.slots.join(", ");
  const rows = grid(
    hours.map((h) => [(s.slots.includes(h) ? "✓ " : "") + h, h.slice(0, 2)]),
    4,
  );
  if (s.slots.length) {
    rows.unshift(
      [["Каждый день", "daily"]],
      [["Выбрать дни недели →", "done"]],
    );
    rows.push([["Очистить время", "clear"]]);
  }
  return prompt(
    s,
    summary +
      (s.slots.length
        ? "\nМожно добавить ещё время. Затем нажмите «Каждый день» или выберите отдельные дни недели."
        : "\nВыберите время кнопкой или отправьте его сообщением, например 08:30."),
    rows,
  );
}
