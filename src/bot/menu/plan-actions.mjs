import { units } from "../../lib/units.mjs";

// Кнопки под назначением: изменить, отменить, пауза/возобновить, запас.
export async function planAction(ctx) {
  const { db, data, main, prompt, review } = ctx;
  const p = await db(
    "SELECT p.*,u.name FROM plans p JOIN users u ON p.uid=u.uid WHERE p.id=?",
    data.split(":")[1],
  ).first();
  if (!p) return main("Назначение уже отменено.");
  if (data.startsWith("pause:") || data.startsWith("resume:")) {
    const paused = +data.startsWith("pause:");
    return prompt(
      { step: "pause", plan: p.id, paused },
      p.name +
        " · " +
        p.label +
        " · " +
        p.slot +
        " МСК\n" +
        (paused
          ? "Остановить напоминания, включая текущие?"
          : "Продолжить со следующего приёма по расписанию?"),
      [[[paused ? "⏸ Приостановить" : "▶ Возобновить", "apply"]]],
    );
  }
  if (data.startsWith("stock:")) {
    const stock = await db(
      "SELECT * FROM stock WHERE uid=? AND drug=?",
      p.uid,
      p.drug,
    ).first();
    const amount =
      p.units ?? units(p.label.slice(p.label.lastIndexOf(" — ") + 3));
    const threshold = stock?.threshold ?? 7;
    return prompt(
      {
        step: "stock",
        plan: p.id,
        drug: p.drug,
        uid: p.uid,
        amount,
        threshold,
        stocked: !!stock,
      },
      p.name +
        " · " +
        p.drug +
        " · " +
        p.slot +
        "\nЗапас общий для всех времён этого препарата. Сейчас " +
        (stock
          ? stock.balance +
            " табл." +
            (stock.days_left != null
              ? ", хватит примерно на " + stock.days_left + " дн."
              : "") +
            " Предупреждение за " +
            stock.threshold +
            " дн. до конца"
          : "учёт выключен") +
        "." +
        (stock
          ? "\nКупили ещё? Нажмите «＋» или введите, например, +30 — это прибавится к остатку."
          : "") +
        (amount
          ? "\nЧтобы задать остаток заново, выберите его кнопкой. Предупреждение за " +
            threshold +
            " дн., расход " +
            amount +
            " табл."
          : "") +
        "\nДля ручной настройки введите три числа через пробел — текущий остаток, за сколько дней до конца предупредить и расход за этот приём. Пример: 30 7 " +
        (amount || 1) +
        ". Для нестандартных доз задайте расход каждого времени отдельно.",
      [
        ...(stock
          ? [[10, 30, 60].map((n) => ["＋" + n + " табл.", "add" + n])]
          : []),
        ...(amount
          ? [[10, 20, 30, 60].map((n) => [n + " табл.", String(n)])]
          : []),
        ...(stock ? [[["Отключить общий учёт", "off"]]] : []),
      ],
    );
  }
  if (data.startsWith("edit:")) {
    const i = p.label.lastIndexOf(" — ");
    return review({
      plan: p.id,
      starts: p.starts,
      ends: p.ends,
      uid: p.uid,
      who: p.name + " (" + p.uid + ")",
      name: p.label.slice(0, i),
      qty: p.label.slice(i + 3),
      slots: [p.slot],
      days: p.days,
    });
  }
  return prompt(
    { step: "remove", plan: p.id },
    "Отменить этот приём и все его напоминания?\n" +
      p.name +
      " (" +
      p.uid +
      ") · " +
      p.slot +
      " МСК\n" +
      p.label,
    [[["Да, отменить приём", "delete"]]],
  );
}
