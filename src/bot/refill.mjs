import { send } from "../telegram/api.mjs";

export const stockButton = "💊 Запас";
const amounts = [10, 14, 20, 28, 30, 50, 60, 100];
const days = (s) =>
  s.days_left != null ? " · хватит примерно на " + s.days_left + " дн." : "";
const button = (text, callback_data) => ({ text, callback_data });

// «💊 Запас» у участника: остатки и пополнение без участия главного аккаунта.
// Кнопка суммы несёт прежний остаток, поэтому повторное нажатие не прибавит дважды.
// Возвращает true, если сообщение обработано.
export async function refill({ e, db, id, admin, raw, cb, reply }) {
  const data = cb?.data || "";
  const pick = /^refill:(\d+)$/.exec(data);
  const confirm = /^refill:(\d+):(\d+):(\d+(?:\.\d+)?)$/.exec(data);
  const typed = cb
    ? null
    : /^(.{1,100}?)\s*\+\s*(\d{1,5}(?:[.,]\d{1,2})?)$/.exec(raw);
  if (raw !== stockButton && !pick && !confirm && !typed) return false;
  const { results } = await db(
    "SELECT s.*,d.id AS drug_id FROM stock s JOIN drugs d ON d.name=s.drug WHERE s.uid=? ORDER BY s.drug",
    id,
  ).all();
  if (raw === stockButton) {
    if (!results.length) {
      await reply("Учёт запаса пока не ведётся. Его включает главный аккаунт.");
      return true;
    }
    await reply(
      "💊 Ваш запас\n\n" +
        results
          .map((s) => s.drug + " · " + s.balance + " табл." + days(s))
          .join("\n") +
        "\n\nКупили ещё? Выберите препарат или напишите, например: " +
        results[0].drug +
        " +30",
      {
        inline_keyboard: results.map((s) => [
          button("＋ Пополнить " + s.drug, "refill:" + s.drug_id),
        ]),
      },
    );
    return true;
  }
  if (pick) {
    const s = results.find((x) => String(x.drug_id) === pick[1]);
    if (!s) {
      await reply("Учёт этого препарата уже отключён.");
      return true;
    }
    const rows = [];
    for (let i = 0; i < amounts.length; i += 4)
      rows.push(
        amounts
          .slice(i, i + 4)
          .map((n) =>
            button("＋" + n, "refill:" + s.drug_id + ":" + n + ":" + s.balance),
          ),
      );
    await reply(
      "Сколько таблеток добавить к «" +
        s.drug +
        "»? Сейчас " +
        s.balance +
        " табл.\nДругое количество напишите сообщением: " +
        s.drug +
        " +45",
      { inline_keyboard: rows },
    );
    return true;
  }
  const s = confirm
    ? results.find((x) => String(x.drug_id) === confirm[1])
    : results.find(
        (x) => x.drug.toLowerCase() === typed[1].trim().toLowerCase(),
      );
  if (!s) {
    // Текст с «+» без подходящего препарата — не наш случай, пусть обработает меню.
    if (typed) return false;
    await reply("Учёт этого препарата уже отключён.");
    return true;
  }
  const amount = Number((confirm ? confirm[2] : typed[2]).replace(",", "."));
  if (!(amount > 0)) {
    await reply("Укажите количество больше нуля.");
    return true;
  }
  const row = await db(
    "UPDATE inventory SET balance=round(balance+?,4) WHERE uid=? AND drug=?" +
      (confirm ? " AND balance=?" : "") +
      " RETURNING balance",
    amount,
    id,
    s.drug,
    ...(confirm ? [Number(confirm[3])] : []),
  ).first();
  if (!row) {
    await reply(
      "Это пополнение уже учтено. Чтобы добавить ещё, откройте «" +
        stockButton +
        "».",
    );
    return true;
  }
  const after = await db(
    "SELECT * FROM stock WHERE uid=? AND drug=?",
    id,
    s.drug,
  ).first();
  const line =
    s.drug + " +" + amount + " → " + row.balance + " табл." + days(after);
  await reply("✅ Запас пополнен\n" + line);
  if (!admin) {
    const user = await db("SELECT name FROM users WHERE uid=?", id).first();
    await send(
      e,
      e.ADMIN_ID,
      "📦 " + (user?.name || id) + " (" + id + ") пополнил(а) запас\n" + line,
    ).catch(() => console.error("Refill notice failed"));
  }
  return true;
}
