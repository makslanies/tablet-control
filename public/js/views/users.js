import { app } from "../store.js";
import { $, btn, row, card } from "../ui/html.js";

// «Участники»: список и добавление.
export function usersView(c) {
  const { users } = c;
  let html = "";
  const list = $("person").value
    ? users.filter((u) => String(u.uid) === $("person").value)
    : users;
  html =
    '<div class="toolbar">' +
    btn("＋ Участник", { act: "user-new" }, "primary") +
    "</div>";
  html += card(
    "Участники",
    list.map((u) => {
      const own = app.state.plans.filter((p) => p.uid === u.uid);
      return row(
        "",
        u.name,
        "Telegram ID " +
          u.uid +
          " · назначений: " +
          own.length +
          (own.some((p) => !p.paused)
            ? ""
            : own.length
              ? " · все на паузе"
              : ""),
        "",
        btn("Изменить", { act: "user-edit", uid: u.uid }),
      );
    }),
    "Участников нет.",
  );
  html +=
    "<p>Бот может писать участнику только после того, как тот откроет @tabletcontrol_me_bot и нажмёт «Старт». После этого участник появится здесь сам. Telegram ID показывается участнику в ответ на /start.</p>";
  return html;
}
