import { helpButton } from "../help.mjs";
import { historyButton } from "../history.mjs";
import { stockButton } from "../refill.mjs";

// Кнопки, подписи и справочники меню бота.
export const weekdays = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
export const dayLabel = (days) =>
  days === 127
    ? "Ежедневно"
    : weekdays.filter((_, i) => days & (1 << i)).join(", ");
export const add = "➕ Назначить",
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
      : [[list, historyButton], [stockButton, home], [helpButton]]
    ).map((row) => row.map((text) => ({ text }))),
    resize_keyboard: true,
    is_persistent: true,
  };
}
export const quantities = [
  "½ таблетки",
  "1 таблетка",
  "2 таблетки",
  "3 таблетки",
  "1½ таблетки",
  "¼ таблетки",
  "¾ таблетки",
];
export function normalizeQuantity(text) {
  if (/^(?:¼|1\/4|0[.,]25)(?:\s*таблетки)?$/i.test(text)) return "¼ таблетки";
  if (/^(?:¾|3\/4|0[.,]75)(?:\s*таблетки)?$/i.test(text)) return "¾ таблетки";
  if (/^1(?:[.,]5|\s*½|\s+1\/2)(?:\s*таблетки)?$/i.test(text))
    return "1½ таблетки";
  return text;
}
export const hours = Array.from(
  { length: 24 },
  (_, i) => String((i + 6) % 24).padStart(2, "0") + ":00",
);
export function grid(items, width) {
  const rows = [];
  for (let i = 0; i < items.length; i += width)
    rows.push(items.slice(i, i + width));
  return rows;
}

// Кнопки препаратов из справочника для шага «название» (до 24 штук).
export async function drugRows(db) {
  const { results } = await db(
    "SELECT id,name FROM drugs ORDER BY name LIMIT 24",
  ).all();
  return grid(
    results.map((d) => [d.name, "n" + d.id]),
    2,
  );
}
