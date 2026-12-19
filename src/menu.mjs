import { helpButton } from "./help.mjs";
import { course, parseDate, midnight, date, units } from "./care.mjs";
import { history, historyButton } from "./history.mjs";
const weekdays = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
export const dayLabel = (days) =>
  days === 127
    ? "Ежедневно"
    : weekdays.filter((_, i) => days & (1 << i)).join(", ");
const add = "➕ Назначить",
  list = "📅 Расписание",
  users = "👥 Участники",
  home = "🏠 Меню";
export function keyboard(admin) {
  return {
    keyboard: (admin
      ? [
          [add, list],
          [users, historyButton],
          ["📊 Дашборд"],
          [home, helpButton],
        ]
      : [
          [list, historyButton],
          [home, helpButton],
        ]
    ).map((row) => row.map((text) => ({ text }))),
    resize_keyboard: true,
    is_persistent: true,
  };
}
const quantities = [
  "½ таблетки",
  "1 таблетка",
  "2 таблетки",
  "3 таблетки",
  "1½ таблетки",
  "¼ таблетки",
  "¾ таблетки",
];
function normalizeQuantity(text) {
  if (/^(?:¼|1\/4|0[.,]25)(?:\s*таблетки)?$/i.test(text)) return "¼ таблетки";
  if (/^(?:¾|3\/4|0[.,]75)(?:\s*таблетки)?$/i.test(text)) return "¾ таблетки";
  if (/^1(?:[.,]5|\s*½|\s+1\/2)(?:\s*таблетки)?$/i.test(text))
    return "1½ таблетки";
  return text;
}
const hours = Array.from(
  { length: 24 },
  (_, i) => String((i + 6) % 24).padStart(2, "0") + ":00",
);
function grid(items, width) {
  const rows = [];
  for (let i = 0; i < items.length; i += width)
    rows.push(items.slice(i, i + width));
  return rows;
}
export async function menu({ db, reply, id, admin, text, data, now }) {
  const main = (msg) => reply(msg, keyboard(admin));
  const reset = () => db("DELETE FROM dialogs WHERE uid=?", id).run();
  const button = (text, callback_data) => ({ text, callback_data });
  const inline = (msg, rows) => reply(msg, { inline_keyboard: rows });
  const draft = admin
    ? await db(
        "SELECT * FROM dialogs WHERE uid=? AND expires>?",
        id,
        now,
      ).first()
    : null;
  const saved = draft ? JSON.parse(draft.state) : null;
  const pending = saved?.who && saved?.screen;
  const offer = () =>
    inline(
      "📝 Есть несохранённое назначение для " +
        saved.who +
        ". Нажмите «Продолжить». Кнопка «✅ Сохранить» появится после выбора времени и дней недели.",
      [
        [button("Продолжить", draft.token + ":resume")],
        [button("Удалить черновик", draft.token + ":cancel")],
      ],
    );
  if (
    pending &&
    (data === "home" ||
      text === home ||
      ["/start", "/menu", users, add, "/users", "/add"].includes(text) ||
      /^(edit|remove|pause|resume|stock|user):/.test(data))
  )
    return offer();
  if (text === home || text === "/start" || text === "/menu") {
    return main(
      admin
        ? "Выберите действие. Время московское."
        : "Ваш ID — " +
            id +
            "\nГлавный аккаунт видит ваше имя и отметки о приёме. Здесь можно посмотреть расписание и историю.",
    );
  }
  const showList = text === list || text === "/list";
  if (text === historyButton || data.startsWith("hist:")) {
    await history({ db, admin, id, data, now, inline, button, main });
    if (pending && !data) return offer();
    return;
  }
  if (!admin && !showList)
    return main("Выберите «📅 Расписание», чтобы увидеть свои назначения.");
  if (showList) {
    const { results } = await db(
      "SELECT p.*,u.name,i.balance,i.threshold FROM plans p LEFT JOIN users u ON u.uid=p.uid LEFT JOIN inventory i ON i.uid=p.uid AND i.drug=p.drug WHERE p.uid=? OR ? ORDER BY p.uid,p.slot",
      id,
      +admin,
    ).all();
    if (!results.length && !pending) return main("Пока нет назначений.");
    for (const page of grid(results, 5)) {
      const lines = page.map(
        (p) =>
          (admin ? "#" + p.id + " · " + p.name + " (" + p.uid + ")\n" : "") +
          dayLabel(p.days) +
          " · " +
          p.slot +
          " · " +
          p.label +
          "\n" +
          (p.paused ? "⏸ Пауза · " : "") +
          (p.ends != null && p.ends < midnight(now) ? "Курс завершён · " : "") +
          course(p.starts, p.ends) +
          (admin && p.balance != null
            ? " · Остаток " +
              p.balance +
              " табл. · " +
              (p.units ? "расход " + p.units : "⚠️ задайте расход")
            : ""),
      );
      const msg = "📅 Расписание · МСК\n\n" + lines.join("\n\n");
      if (admin)
        await inline(msg, [
          ...page.flatMap((p) => [
            [
              button("✏️ Изменить #" + p.id, "edit:" + p.id),
              button("Отменить #" + p.id, "remove:" + p.id),
            ],
            [
              button(
                (p.paused ? "▶ Возобновить #" : "⏸ Пауза #") + p.id,
                (p.paused ? "resume:" : "pause:") + p.id,
              ),
              button("💊 Запас #" + p.id, "stock:" + p.id),
            ],
          ]),
          [button(home, "home")],
        ]);
      else await main(msg);
    }
    if (pending) return offer();
    return;
  }
  if (data === "home") {
    return main("Главное меню");
  }
  if ([users, add, "/users", "/add"].includes(text)) {
    const { results } = await db(
      "SELECT * FROM users WHERE uid<>? ORDER BY name",
      id,
    ).all();
    if (!results.length)
      return main(
        "Пока нет участников. Попросите получателя открыть @tabletcontrol_me_bot и нажать «Старт».",
      );
    for (const page of grid(results, 20))
      await inline("Кому назначить препарат?", [
        ...page.map((u) => [button(u.name + " · " + u.uid, "user:" + u.uid)]),
        [button(home, "home")],
      ]);
    return;
  }
  if (text.startsWith("/")) {
    return text;
  }
  async function prompt(state, msg, rows = []) {
    const token = crypto.randomUUID().slice(0, 12);
    await db(
      "INSERT OR REPLACE INTO dialogs VALUES(?,?,?,?)",
      id,
      token,
      JSON.stringify(state.who ? { ...state, screen: { msg, rows } } : state),
      now + (state.who ? 1440 : 30),
    ).run();
    return inline(msg, [
      ...rows.map((row) =>
        row.map(([title, value]) => button(title, token + ":" + value)),
      ),
      [button("✖ Отмена", token + ":cancel")],
    ]);
  }
  if (/^user:\d+$/.test(data)) {
    const u = await db(
      "SELECT * FROM users WHERE uid=? AND uid<>?",
      data.split(":")[1],
      id,
    ).first();
    if (!u) return main("Участник не найден.");
    return prompt(
      { step: "name", uid: u.uid, who: u.name + " (" + u.uid + ")" },
      u.name + " · Введите название препарата.",
    );
  }
  function review(s) {
    s.step = "confirm";
    const rows = s.plan
      ? [
          [
            ["Название", "name"],
            ["Количество", "qty"],
          ],
          [
            ["Время", "time"],
            ["Дни недели", "days"],
          ],
        ]
      : [];
    return prompt(
      s,
      (s.plan
        ? "Изменение #" + s.plan
        : "📝 Последний шаг · Проверьте назначение") +
        "\n" +
        s.who +
        "\n" +
        s.name +
        " — " +
        s.qty +
        "\n" +
        dayLabel(s.days) +
        " · " +
        s.slots.join(", ") +
        " МСК · " +
        course(s.starts, s.ends) +
        (s.plan
          ? "\nПосле изменения прежние неподтверждённые напоминания этого назначения прекратятся."
          : "") +
        "\n\nЧтобы применить изменения, нажмите «✅ Сохранить назначение» под этим сообщением.",
      [
        ...rows,
        [["📆 Срок курса", "course"]],
        [["✅ Сохранить назначение", "save"]],
      ],
    );
  }
  if (/^(edit|remove|pause|resume|stock):\d+$/.test(data)) {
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
        "SELECT * FROM inventory WHERE uid=? AND drug=?",
        p.uid,
        p.drug,
      ).first();
      const amount =
        p.units ?? units(p.label.slice(p.label.lastIndexOf(" — ") + 3));
      return prompt(
        {
          step: "stock",
          plan: p.id,
          drug: p.drug,
          uid: p.uid,
          amount,
          threshold: stock?.threshold ?? 5,
        },
        p.name +
          " · " +
          p.drug +
          " · " +
          p.slot +
          "\nЗапас общий для всех времён этого препарата. Сейчас " +
          (stock
            ? stock.balance + " табл., порог " + stock.threshold
            : "учёт выключен") +
          "." +
          (amount
            ? "\nВыберите остаток кнопкой. Порог " +
              (stock?.threshold ?? 5) +
              ", расход " +
              amount +
              " табл."
            : "") +
          "\nДля ручной настройки введите три числа через пробел — текущий остаток, порог предупреждения и расход за этот приём. Пример: 30 5 " +
          (amount || 1) +
          ". Для нестандартных доз задайте расход каждого времени отдельно.",
        [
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
        "Укажите остаток, порог и расход больше нуля. Например, 30 5 1.",
      );
    return prompt(
      { ...s, step: "inventory", balance, threshold, amount },
      s.drug +
        " · общий остаток " +
        balance +
        " · порог " +
        threshold +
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

  if (
    s.step === "confirm" &&
    s.plan &&
    ["name", "qty", "time", "days"].includes(value)
  ) {
    s.step = value;
    if (value === "name")
      return prompt(s, "Введите новое название вместо «" + s.name + "».");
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
