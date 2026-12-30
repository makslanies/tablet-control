import { json, fail } from "../http.mjs";
import { text, id, amount } from "../validate.mjs";

// Учёт остатка препарата у участника. threshold — за сколько дней до конца
// запаса предупредить; проверку делает cron (scheduler/reminders.mjs).
export default {
  async "/api/stock"(b, { db }) {
    const uid = id(b.uid),
      drug = text(b.drug, 100),
      balance = amount(b.balance),
      threshold = amount(b.threshold);
    if (!uid || !drug || balance == null || threshold == null)
      return fail("Укажите препарат, остаток и порог числами");
    if (!(await db("SELECT 1 FROM users WHERE uid=?", uid).first()))
      return fail("Участник не найден", 404);
    await db(
      "INSERT OR REPLACE INTO inventory(uid,drug,balance,threshold,warn) VALUES(?,?,?,?,NULL)",
      uid,
      drug,
      balance,
      threshold,
    ).run();
    return json({ ok: true });
  },
  // Пополнение: прибавляет купленное к текущему остатку.
  async "/api/stock/add"(b, { db }) {
    const uid = id(b.uid),
      drug = text(b.drug, 100),
      add = amount(b.amount);
    if (!uid || !drug || !add)
      return fail("Укажите, сколько таблеток добавить");
    const row = await db(
      "UPDATE inventory SET balance=round(balance+?,4) WHERE uid=? AND drug=? RETURNING balance",
      add,
      uid,
      drug,
    ).first();
    if (!row) return fail("Запас не найден", 404);
    return json({ ok: true, balance: row.balance });
  },
  async "/api/stock/delete"(b, { db }) {
    const uid = id(b.uid),
      drug = text(b.drug, 100);
    if (!uid || !drug) return fail("Запас не найден", 404);
    await db("DELETE FROM inventory WHERE uid=? AND drug=?", uid, drug).run();
    return json({ ok: true });
  },
};
