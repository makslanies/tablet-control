import { course } from "../../lib/time.mjs";
import { keyboard, dayLabel } from "./keyboard.mjs";

// Общий контекст диалога: ответы, черновик назначения и экраны с кнопками.
export async function createContext({ db, reply, id, admin, text, data, now }) {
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
  return {
    db,
    reply,
    id,
    admin,
    text,
    data,
    now,
    main,
    reset,
    button,
    inline,
    draft,
    saved,
    pending,
    offer,
    prompt,
    review,
  };
}
