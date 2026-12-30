import { units } from "../../lib/units.mjs";
import { json, fail } from "../http.mjs";
import { text, id, amount, day, nextDue } from "../validate.mjs";

// Создание, изменение и удаление назначений (одна строка plans на время приёма).
export default {
  async "/api/plans"(b, { db, e, minute }) {
    const uid = id(b.uid),
      drug = text(b.drug, 100),
      qty = text(b.qty, 60),
      days = Number(b.days),
      starts = day(b.starts),
      ends = day(b.ends),
      paused = b.paused ? 1 : 0,
      slots = Array.isArray(b.slots) ? [...new Set(b.slots)] : [];
    if (!uid || !drug || !qty)
      return fail("Укажите участника, препарат и количество");
    if (
      !slots.length ||
      slots.length > 24 ||
      slots.some((s) => !/^([01]\d|2[0-3]):[0-5]\d$/.test(s))
    )
      return fail("Укажите от 1 до 24 времён в формате ЧЧ:ММ");
    if (!Number.isInteger(days) || days < 1 || days > 127)
      return fail("Выберите хотя бы один день недели");
    if (starts === undefined || ends === undefined)
      return fail("Некорректная дата");
    if (starts != null && ends != null && ends < starts)
      return fail("Дата окончания раньше даты начала");
    if (!(await db("SELECT 1 FROM users WHERE uid=?", uid).first()))
      return fail("Участник не найден", 404);
    const label = drug + " — " + qty,
      units_ = units(qty);
    // Необязательный остаток при создании назначения: сразу включает учёт запаса.
    const withStock = b.id == null && b.balance != null && b.balance !== "",
      balance = amount(b.balance),
      threshold = amount(b.threshold ?? 7);
    if (withStock && (balance == null || threshold == null))
      return fail("Остаток и порог укажите числами");
    if (withStock && !units_)
      return fail(
        "Не удалось понять количество таблеток на приём (например, «2 таблетки»). Исправьте количество или оставьте остаток пустым.",
      );
    if (b.id != null) {
      const plan = id(b.id);
      if (!plan || slots.length !== 1)
        return fail("Для изменения укажите одно время");
      const current = await db("SELECT * FROM plans WHERE id=?", plan).first();
      if (!current || current.uid !== uid)
        return fail("Назначение не найдено", 404);
      const [slot] = slots;
      // Замена препарата: неподтверждённые приёмы прежнего препарата закрываем.
      if (current.drug !== drug)
        await db(
          "UPDATE doses SET closed=1,retry=NULL WHERE plan=? AND taken IS NULL AND reason IS NULL",
          plan,
        ).run();
      const row = await db(
        "UPDATE OR IGNORE plans SET label=?,due=?,slot=?,days=?,starts=?,ends=?,drug=?,units=?,paused=? WHERE id=? RETURNING id",
        label,
        slot === current.slot ? current.due : nextDue(minute, slot),
        slot,
        days,
        starts,
        ends,
        drug,
        label === current.label ? (current.units ?? units_) : units_,
        paused,
        plan,
      ).first();
      if (!row)
        return fail(
          "У участника уже есть такой препарат с тем же количеством на это время",
          409,
        );
      return json({ ok: true });
    }
    const results = await e.DB.batch([
      ...slots.map((slot) =>
        db(
          "INSERT OR IGNORE INTO plans(uid,label,slot,due,days,starts,ends,drug,units,paused) VALUES(?,?,?,?,?,?,?,?,?,?) RETURNING id",
          uid,
          label,
          slot,
          nextDue(minute, slot),
          days,
          starts,
          ends,
          drug,
          units_,
          paused,
        ),
      ),
      ...(withStock
        ? [
            db(
              "INSERT OR REPLACE INTO inventory(uid,drug,balance,threshold,warn) VALUES(?,?,?,?,NULL)",
              uid,
              drug,
              balance,
              threshold,
            ),
          ]
        : []),
    ]);
    const skipped = slots.filter((_, i) => !results[i].results.length);
    return json({ ok: true, skipped });
  },
  async "/api/plans/delete"(b, { db, e }) {
    const plan = id(b.id);
    if (!plan) return fail("Назначение не найдено", 404);
    await e.DB.batch([
      db(
        "UPDATE doses SET closed=1,retry=NULL WHERE plan=? AND taken IS NULL AND reason IS NULL",
        plan,
      ),
      db("DELETE FROM plans WHERE id=?", plan),
    ]);
    return json({ ok: true });
  },
};
