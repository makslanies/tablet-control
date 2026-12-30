import { date, midnight, parseDate } from "../../lib/time.mjs";
import { wizard } from "./wizard.mjs";

// Ответ на кнопку или текст внутри сохранённого диалога.
export async function dialog(ctx) {
  const {
    db,
    id,
    text,
    data,
    now,
    main,
    reset,
    draft,
    saved,
    pending,
    offer,
    prompt,
    review,
  } = ctx;
  const [token, value] = data.split(":");
  if (pending && data && token !== draft.token) return offer();
  if (!draft || (data && token !== draft.token))
    return main("Выберите действие в меню или используйте последние кнопки.");
  const { screen, ...s } = saved;
  if (value === "cancel") {
    await db("DELETE FROM dialogs WHERE uid=? AND token=?", id, token).run();
    return main("Действие отменено.");
  }
  if (value === "resume" && screen) return prompt(s, screen.msg, screen.rows);

  if (s.step === "pause" && value === "apply") {
    await reset();
    await db("UPDATE plans SET paused=? WHERE id=?", s.paused, s.plan).run();
    return main(
      s.paused ? "⏸ Напоминания приостановлены." : "▶ Расписание возобновлено.",
    );
  }
  if (s.step === "stock") {
    if (value === "off") {
      await db(
        "DELETE FROM inventory WHERE uid=? AND drug=?",
        s.uid,
        s.drug,
      ).run();
      await reset();
      return main("Учёт отключён.");
    }
    const plus =
      /^add(\d+)$/.exec(value || "")?.[1] ??
      /^\+\s*(\d{1,5}(?:[.,]\d{1,4})?)$/.exec(text)?.[1];
    if (s.stocked && plus) {
      const row = await db(
        "UPDATE inventory SET balance=round(balance+?,4) WHERE uid=? AND drug=? RETURNING balance",
        Number(plus.replace(",", ".")),
        s.uid,
        s.drug,
      ).first();
      await reset();
      if (!row) return main("Учёт запаса уже отключён.");
      const left = await db(
        "SELECT days_left FROM stock WHERE uid=? AND drug=?",
        s.uid,
        s.drug,
      ).first();
      return main(
        "💊 " +
          s.drug +
          " · пополнено на " +
          plus.replace(",", ".") +
          " · остаток " +
          row.balance +
          " табл." +
          (left?.days_left != null
            ? " Хватит примерно на " + left.days_left + " дн."
            : ""),
      );
    }
    const parts = (
      s.amount && ["10", "20", "30", "60"].includes(value)
        ? [value, s.threshold, s.amount].join(" ")
        : text
    )
      .replaceAll(",", ".")
      .split(/\s+/);
    const [balance, threshold, amount] = parts.map(Number);
    if (
      parts.length !== 3 ||
      !parts.every((x) => /^\d{1,7}(?:\.\d{1,4})?$/.test(x)) ||
      !amount
    )
      return main(
        "Укажите остаток, порог в днях и расход больше нуля. Например, 30 7 1. Чтобы пополнить, введите +30.",
      );
    return prompt(
      { ...s, step: "inventory", balance, threshold, amount },
      s.drug +
        " · общий остаток " +
        balance +
        " · предупредить за " +
        threshold +
        " дн." +
        " · расход для #" +
        s.plan +
        " — " +
        amount +
        " табл.",
      [[["✅ Записать остаток", "apply"]]],
    );
  }
  if (s.step === "inventory" && value === "apply") {
    const claimed = await db(
      "DELETE FROM dialogs WHERE uid=? AND token=?",
      id,
      token,
    ).run();
    if (!claimed.meta.changes) return main("Уже обработано.");
    return { inventory: s };
  }
  if (s.step === "confirm" && value === "course") {
    return prompt(
      { ...s, step: "course" },
      "Введите даты начала и окончания через пробел в формате ДД.ММ.ГГГГ ДД.ММ.ГГГГ. Обе даты включены. Быстрые варианты считаются с сегодняшнего дня (" +
        date(now) +
        ").",
      [
        [
          ["7 дней", "7"],
          ["14 дней", "14"],
          ["30 дней", "30"],
        ],
        [["Без ограничения", "unlimited"]],
      ],
    );
  }
  if (s.step === "course") {
    if (value === "unlimited")
      return review({ ...s, starts: null, ends: null });
    const dates = text.split(/\s+/);
    const quick = ["7", "14", "30"].includes(value);
    const starts = quick ? midnight(now) : parseDate(dates[0]);
    const ends = quick ? starts + (+value - 1) * 1440 : parseDate(dates[1]);
    if (
      (!quick && dates.length !== 2) ||
      starts == null ||
      ends == null ||
      ends < starts ||
      ends < midnight(now)
    )
      return main(
        "Проверьте даты. Окончание не раньше начала и сегодняшнего дня. Формат ДД.ММ.ГГГГ ДД.ММ.ГГГГ.",
      );
    return review({ ...s, starts, ends });
  }
  return wizard(ctx, s, token, value);
}
