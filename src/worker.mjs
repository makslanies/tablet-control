import { dashboard, host, issueCode } from "./dashboard.mjs";
import { helpButton, instructions } from "./help.mjs";
import { units, course, reminders, midnight } from "./care.mjs";
import { menu, keyboard, dayLabel } from "./menu.mjs";
const minute = () => Math.floor(Date.now() / 60000);
const stamp = (t) =>
  new Date((t + 180) * 60000).toISOString().slice(0, 16).replace("T", " ") +
  " МСК";
const sql = (e, q, ...args) => e.DB.prepare(q).bind(...args);
async function api(e, method, data) {
  const r = await fetch(
    "https://api.telegram.org/bot" + e.BOT_TOKEN + "/" + method,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
      signal: AbortSignal.timeout(8000),
    },
  );
  if (!r.ok) throw Error(method + " " + r.status);
}
const send = (e, chat_id, text, reply_markup) =>
  api(e, "sendMessage", { chat_id, text, reply_markup });
const help =
  "/users — участники\n/list — расписание\n/add ID 09:00,21:00 Название | 1 таблетка\n/del номер — отменить время и его напоминания\nЕжедневно по Москве.";

async function update(e, u) {
  const cb = u.callback_query,
    m = cb?.message ?? u.message;
  if (m?.chat?.type !== "private") return;
  const id = m.chat.id,
    admin = String(id) === e.ADMIN_ID;
  const reply = (text, markup = keyboard(admin)) => send(e, id, text, markup);
  if (cb && cb.from.id !== id) return;
  const db = (q, ...args) => sql(e, q, ...args);
  const event = cb?.data || "";
  const snooze = /^later:(\d+):(15|30|60)$/.exec(event);
  const skip = /^(skip|omit|cancelSkip):(\d+)$/.exec(event);
  const raw = cb ? "" : m.text?.trim() || "";
  if (admin && ["/start dashboard", "📊 Дашборд", "/dashboard"].includes(raw)) {
    const code = await issueCode(e);
    return api(e, "sendMessage", {
      chat_id: id,
      text:
        "Код для входа на https://" +
        host +
        "\n\n<code>" +
        code +
        "</code>\n\nДействует 5 минут и только один раз. Не передавайте код другим людям.",
      parse_mode: "HTML",
      reply_markup: {
        inline_keyboard: [
          [{ text: "Скопировать код", copy_text: { text: code } }],
        ],
      },
    });
  }
  if (raw === helpButton || raw === "/help") {
    if (!admin) {
      const canceled = await db(
        "DELETE FROM skip_input WHERE uid=? AND expires>=? RETURNING dose",
        id,
        minute(),
      ).first();
      if (canceled)
        return reply(
          "Ввод причины отменён. Пропуск не отмечен.\n\n" + instructions(false),
        );
    }
    return reply(instructions(admin));
  }
  const answer = (text) =>
    api(e, "answerCallbackQuery", { callback_query_id: cb.id, text });
  if (snooze) {
    const next = minute() + Number(snooze[2]);
    const d = await db(
      "UPDATE doses SET retry=? WHERE id=? AND uid=? AND taken IS NULL AND reason IS NULL AND closed IS NULL RETURNING id",
      next,
      snooze[1],
      id,
    ).first();
    if (d)
      await db("DELETE FROM skip_input WHERE uid=? AND dose=?", id, d.id).run();
    return answer(d ? "Напомним в " + stamp(next) : "Приём уже закрыт");
  }
  if (skip || (!admin && raw)) {
    const t = minute();
    if (skip) await answer();
    if (skip?.[1] === "cancelSkip") {
      await db(
        "DELETE FROM skip_input WHERE uid=? AND dose=?",
        id,
        skip[2],
      ).run();
      return reply("Ввод причины отменён. Напоминания продолжаются.");
    }
    if (skip?.[1] === "skip") {
      const d = await db(
        "SELECT * FROM doses WHERE id=? AND uid=? AND taken IS NULL AND reason IS NULL AND closed IS NULL",
        skip[2],
        id,
      ).first();
      if (!d) return reply("Этот приём уже закрыт.");
      await db(
        "INSERT OR REPLACE INTO skip_input VALUES(?,?,?)",
        id,
        d.id,
        t + 10,
      ).run();
      return reply(
        "Пропуск · " +
          d.label +
          " · " +
          stamp(d.due) +
          "\nОтправьте причину до 160 символов в течение 10 минут. Главный аккаунт увидит её. После подтверждения напоминания об этом приёме прекратятся.",
        {
          inline_keyboard: [
            [
              {
                text: "Пропустить без комментария",
                callback_data: "omit:" + d.id,
              },
            ],
            [{ text: "Отмена", callback_data: "cancelSkip:" + d.id }],
          ],
        },
      );
    }
    if (!skip && /^(\/|📅|📖|🏠)/u.test(raw)) {
      await db("DELETE FROM skip_input WHERE uid=?", id).run();
    } else {
      const input = await db(
        "SELECT dose FROM skip_input WHERE uid=? AND expires>=?",
        id,
        t,
      ).first();
      if (skip && String(input?.dose) !== skip[2])
        return reply("Кнопка устарела.");
      if (input) {
        if (raw.length > 160)
          return reply("Сократите комментарий до 160 символов.");
        const d = await db(
          "UPDATE doses SET reason=?,retry=NULL,notice=? WHERE id=? AND uid=? AND taken IS NULL AND reason IS NULL AND closed IS NULL RETURNING *",
          raw || "Без комментария",
          t,
          input.dose,
          id,
        ).first();
        await db(
          "DELETE FROM skip_input WHERE uid=? AND dose=?",
          id,
          input.dose,
        ).run();
        if (!d) return reply("Приём уже закрыт.");
        await reply("⏭ Отмечен пропуск · " + d.label + " · " + stamp(d.due));
        return notify(e, d.id, t);
      }
    }
  }
  if (cb?.data?.startsWith("take:")) {
    if (cb.from.id !== id || !/^take:\d+$/.test(cb.data)) return;
    const now = minute();
    const d = await sql(
      e,
      "UPDATE doses SET taken=?,notice=? WHERE id=? AND uid=? AND taken IS NULL AND reason IS NULL AND closed IS NULL RETURNING *",
      now,
      now,
      cb.data.slice(5),
      id,
    ).first();
    await api(e, "answerCallbackQuery", {
      callback_query_id: cb.id,
      text: d ? "Приём отмечен" : "Уже отмечено или отменено",
    });
    if (d) {
      await db("DELETE FROM skip_input WHERE uid=? AND dose=?", id, d.id).run();
      await notify(e, d.id, now);
      await api(e, "editMessageText", {
        chat_id: id,
        message_id: m.message_id,
        text:
          "✅ " +
          d.label +
          " · по плану " +
          stamp(d.due) +
          "\nОтмечено " +
          stamp(now),
      });
    }
    return;
  }
  if (cb) await api(e, "answerCallbackQuery", { callback_query_id: cb.id });
  const input = cb ? "" : m.text?.trim() || "";
  if (!admin && !cb && ["/start", "/menu", "🏠 Меню"].includes(input))
    await sql(
      e,
      "INSERT OR REPLACE INTO users VALUES(?,?)",
      id,
      m.from.first_name,
    ).run();
  const action = await menu({
    db: (q, ...args) => sql(e, q, ...args),
    reply: (msg, markup) =>
      cb &&
      m.message_id &&
      markup?.inline_keyboard &&
      /^(?:[a-f0-9]{12}|hist):/.test(cb.data)
        ? api(e, "editMessageText", {
            chat_id: id,
            message_id: m.message_id,
            text: msg,
            reply_markup: markup,
          }).catch(() => reply(msg, markup))
        : reply(msg, markup),
    id,
    admin,
    text: input,
    data: cb?.data || "",
    now: minute(),
  });
  if (!admin || !action) return;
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
        "INSERT OR REPLACE INTO inventory(uid,drug,balance,threshold,warn) VALUES(?,?,?,?,?)",
        uid,
        drug,
        balance,
        threshold,
        balance <= threshold ? 0 : null,
      ),
    ]);
    return reply(
      "💊 " + drug + " · остаток " + balance + " табл. · порог " + threshold,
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
      course(starts, ends),
  );
}

async function notify(e, id, now) {
  const d = await sql(
    e,
    "UPDATE doses SET notice=? WHERE id=? AND notice<=? RETURNING *",
    now + 2,
    id,
    now,
  ).first();
  if (!d) return;
  const user = await sql(
    e,
    "SELECT name FROM users WHERE uid=?",
    d.uid,
  ).first();
  await send(
    e,
    e.ADMIN_ID,
    d.reason != null
      ? "⏭ " +
          user.name +
          " (" +
          d.uid +
          ") отметил пропуск\n" +
          d.label +
          " · " +
          stamp(d.due) +
          "\nПричина: " +
          d.reason
      : "✅ " +
          user.name +
          " (" +
          d.uid +
          ") подтвердил приём\n" +
          d.label +
          "\nПо плану " +
          stamp(d.due) +
          "\nОтметка " +
          stamp(d.taken),
  );
  await sql(e, "UPDATE doses SET notice=NULL WHERE id=?", id).run();
}

export async function tick(e, now = minute()) {
  if (!e.ADMIN_ID) return;
  const day = midnight(now);
  // Unix epoch was Thursday (Monday index 3). Shift minutes to Moscow before dividing.
  await e.DB.batch([
    sql(
      e,
      "UPDATE doses SET closed=1,retry=NULL WHERE taken IS NULL AND reason IS NULL AND closed IS NULL AND plan IN (SELECT id FROM plans WHERE ends<?)",
      day,
    ),
    sql(
      e,
      "INSERT OR IGNORE INTO doses(plan,uid,label,due,retry,drug) SELECT id,uid,label,due,?,drug FROM plans WHERE paused=0 AND (starts IS NULL OR due>=starts) AND (ends IS NULL OR (due<ends+1440 AND ends>=?)) AND due<=? AND (days & (1 << (((due+180)/1440+3)%7)))<>0",
      now,
      day,
      now,
    ),
    sql(e, "UPDATE plans SET due=due+1440 WHERE due<=?", now),
  ]);
  await reminders({
    db: (q, ...args) => sql(e, q, ...args),
    send: (id, text) => send(e, id, text),
    admin: e.ADMIN_ID,
    now,
    stamp,
  }).catch(() => console.error("Report delivery failed"));
  const { results } = await sql(
    e,
    "SELECT id,notice FROM doses WHERE (taken IS NULL AND retry<=?) OR notice<=? ORDER BY coalesce(notice,retry),id LIMIT 8",
    now,
    now,
  ).all();
  for (const row of results) {
    try {
      if (row.notice != null) {
        await notify(e, row.id, now);
        continue;
      }
      const d = await sql(
        e,
        "UPDATE doses SET retry=? WHERE id=? AND taken IS NULL AND retry<=? RETURNING *",
        now + 60,
        row.id,
        now,
      ).first();
      if (!d) continue;
      try {
        await send(
          e,
          d.uid,
          (now === d.due ? "⏰ Пора принять" : "🔔 Нет отметки за приём") +
            " · " +
            stamp(d.due) +
            "\n" +
            d.label +
            "\nЕсли уже приняли, отметьте этот приём. Не принимайте повторно из-за напоминания.",
          {
            inline_keyboard: [
              [{ text: "✅ Выпил", callback_data: "take:" + d.id }],
              [15, 30, 60].map((n) => ({
                text: "⏰ " + n + " мин",
                callback_data: "later:" + d.id + ":" + n,
              })),
              [{ text: "⏭ Пропустить", callback_data: "skip:" + d.id }],
            ],
          },
        );
      } catch (err) {
        await sql(
          e,
          "UPDATE doses SET retry=? WHERE id=? AND closed IS NULL AND reason IS NULL AND taken IS NULL AND retry=?",
          now + 2,
          d.id,
          now + 60,
        ).run();
        throw err;
      }
    } catch {
      console.error("Delivery failed", row.id);
    }
  }
}
export default {
  scheduled(_, e) {
    return tick(e);
  },
  async fetch(req, e) {
    const url = new URL(req.url);
    const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
    const isDashboardHost = url.hostname === host || local || e.DEV === "1";
    const isWebhook =
      req.method === "POST" &&
      !!e.WEBHOOK_SECRET &&
      req.headers.get("X-Telegram-Bot-Api-Secret-Token") === e.WEBHOOK_SECRET;
    if (isDashboardHost && !isWebhook) return dashboard(req, e);
    if (!isWebhook) return new Response(null, { status: 403 });
    await update(e, await req.json());
    return new Response("ok");
  },
};
