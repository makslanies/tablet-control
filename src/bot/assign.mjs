import { sql } from "../lib/db.mjs";
import { minute, course } from "../lib/time.mjs";
import { units } from "../lib/units.mjs";
import { dayLabel } from "./menu/keyboard.mjs";

export const help =
  "/users — участники\n/list — расписание\n/add ID 09:00,21:00 Название | 1 таблетка\n/del номер — отменить время и его напоминания\nЕжедневно по Москве.";

// Применяет результат диалога админа: запас, удаление или сохранение назначения.
export async function applyAction({ e, db, id, reply }, action) {
  if (action.inventory) {
    const { uid, drug, plan, amount, balance, threshold } = action.inventory;
    await e.DB.batch([
      db(
        "UPDATE plans SET units=? WHERE id=? AND uid=? AND drug=?",
        amount,
        plan,
        uid,
        drug,
      ),
      db(
        "INSERT OR REPLACE INTO inventory(uid,drug,balance,threshold,warn) VALUES(?,?,?,?,NULL)",
        uid,
        drug,
        balance,
        threshold,
      ),
    ]);
    return reply(
      "💊 " +
        drug +
        " · остаток " +
        balance +
        " табл. · предупредить за " +
        threshold +
        " дн. до конца",
    );
  }
  const draft = typeof action === "object" ? action : null;
  const days = draft?.days ?? 127;
  const text = draft ? "" : action;
  const del = text.match(/^\/del (\d+)$/);
  if (del) {
    const [, r] = await e.DB.batch([
      sql(
        e,
        "UPDATE doses SET closed=1,retry=NULL WHERE plan=? AND taken IS NULL AND reason IS NULL",
        del[1],
      ),
      sql(e, "DELETE FROM plans WHERE id=?", del[1]),
    ]);
    return reply(r.meta.changes ? "Отменено" : "Номер не найден");
  }
  const add = draft
    ? [null, draft.uid, draft.slots.join(","), draft.name, draft.qty]
    : text.match(/^\/add\s+(\d+)\s+(\S+)\s+([^|\n]{1,120})\|([^|\n]{1,60})$/);
  if (!add) return reply(help);
  const [, uid, times, name, qty] = add,
    slots = [...new Set(times.split(","))];
  if (
    !name.trim() ||
    !qty.trim() ||
    slots.length > 24 ||
    slots.some((s) => !/^([01]\d|2[0-3]):[0-5]\d$/.test(s))
  )
    return reply(help);
  const user = await sql(e, "SELECT * FROM users WHERE uid=?", uid).first();
  if (!user) return reply("Проверьте ID. Получатель должен отправить /start.");
  const now = minute(),
    label = name.trim() + " — " + qty.trim();
  const starts = draft?.starts ?? null,
    ends = draft?.ends ?? null,
    drug = name.trim(),
    amount = units(qty.trim());
  let changes;
  try {
    // Замена препарата: неподтверждённые приёмы прежнего препарата закрываем.
    if (draft?.plan)
      await sql(
        e,
        "UPDATE doses SET closed=1,retry=NULL WHERE plan=? AND taken IS NULL AND reason IS NULL AND drug IS NOT ?",
        draft.plan,
        drug,
      ).run();
    changes = await e.DB.batch(
      slots.map((slot) => {
        const [h, m] = slot.split(":").map(Number);
        let due = now - ((now + 180) % 1440) + h * 60 + m;
        if (due < now) due += 1440;
        if (draft?.plan)
          return sql(
            e,
            "UPDATE OR IGNORE plans SET label=?,due=CASE WHEN slot=? THEN due ELSE ? END,slot=?,days=?,starts=?,ends=?,drug=?,units=CASE WHEN label=? THEN coalesce(units,?) ELSE ? END WHERE id=? AND uid=?",
            label,
            slot,
            due,
            slot,
            days,
            starts,
            ends,
            drug,
            label,
            amount,
            amount,
            draft.plan,
            user.uid,
          );
        return sql(
          e,
          "INSERT OR IGNORE INTO plans(uid,label,slot,due,days,starts,ends,drug,units) VALUES(?,?,?,?,?,?,?,?,?)",
          user.uid,
          label,
          slot,
          due,
          days,
          starts,
          ends,
          drug,
          amount,
        );
      }),
    );
  } catch (error) {
    if (!draft?.saveToken) throw error;
    console.error("Plan batch failed");
    return reply(
      "Не удалось подтвердить запись. Откройте «Расписание», проверьте список и нажмите «Продолжить», чтобы вернуться к черновику.",
    );
  }
  if (draft?.saveToken)
    await db(
      "DELETE FROM dialogs WHERE uid=? AND token=?",
      id,
      draft.saveToken,
    ).run();
  if (!changes.every((r) => r.meta.changes))
    return reply(
      "Часть записей не изменилась. Проверьте расписание. Для одного препарата и количества на одно время выберите все нужные дни в одной записи.",
    );
  // Новое назначение без учёта запаса: предложить сразу указать остаток.
  const first =
    !draft?.plan && amount
      ? await sql(
          e,
          "SELECT p.id FROM plans p WHERE p.uid=? AND p.label=? AND p.slot=? AND NOT EXISTS (SELECT 1 FROM inventory i WHERE i.uid=p.uid AND i.drug=p.drug)",
          user.uid,
          label,
          slots[0],
        ).first()
      : null;
  return reply(
    "✅ Сохранено · " +
      user.name +
      " (" +
      uid +
      ") · " +
      label +
      " · " +
      dayLabel(days) +
      " · " +
      slots.join(", ") +
      " МСК · " +
      course(starts, ends) +
      (first
        ? "\n\n💊 Сколько таблеток сейчас на руках? Укажите остаток — бот будет списывать дозы и предупредит, когда запас подойдёт к концу."
        : ""),
    ...(first
      ? [
          {
            inline_keyboard: [
              [
                {
                  text: "💊 Указать остаток",
                  callback_data: "stock:" + first.id,
                },
              ],
            ],
          },
        ]
      : []),
  );
}
