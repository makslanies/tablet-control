import { json, fail } from "../http.mjs";
import { text, id, amount } from "../validate.mjs";

// Учёт остатка препарата у участника.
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
      "INSERT OR REPLACE INTO inventory(uid,drug,balance,threshold,warn) VALUES(?,?,?,?,?)",
      uid,
      drug,
      balance,
      threshold,
      balance <= threshold ? 0 : null,
    ).run();
    return json({ ok: true });
  },
  async "/api/stock/delete"(b, { db }) {
    const uid = id(b.uid),
      drug = text(b.drug, 100);
    if (!uid || !drug) return fail("Запас не найден", 404);
    await db("DELETE FROM inventory WHERE uid=? AND drug=?", uid, drug).run();
    return json({ ok: true });
  },
};
