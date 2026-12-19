import { history, historyButton } from "../history.mjs";
import { add, home, list, users } from "./keyboard.mjs";
import { createContext } from "./context.mjs";
import { showSchedule } from "./schedule.mjs";
import { choosePerson, startDraft } from "./people.mjs";
import { planAction } from "./plan-actions.mjs";
import { dialog } from "./dialog.mjs";

// Меню бота. Возвращает команду или черновик назначения, которые
// применяет bot/assign.mjs, либо ничего, если ответ уже отправлен.
export async function menu(args) {
  const ctx = await createContext(args);
  const {
    db,
    id,
    admin,
    text,
    data,
    now,
    main,
    inline,
    button,
    pending,
    offer,
  } = ctx;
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
  if (showList) return showSchedule(ctx);
  if (data === "home") return main("Главное меню");
  if ([users, add, "/users", "/add"].includes(text)) return choosePerson(ctx);
  if (text.startsWith("/")) return text;
  if (/^user:\d+$/.test(data)) return startDraft(ctx);
  if (/^(edit|remove|pause|resume|stock):\d+$/.test(data))
    return planAction(ctx);
  return dialog(ctx);
}
