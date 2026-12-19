import { json, fail } from "../http.mjs";
import { text, id } from "../validate.mjs";

// Отметка приёма главным аккаунтом: принят или пропущен.
export default {
  async "/api/doses"(b, { db, minute }) {
    const dose = id(b.id);
    const open =
      "WHERE id=? AND taken IS NULL AND reason IS NULL AND closed IS NULL RETURNING id";
    let row;
    if (dose && b.status === "taken")
      row = await db(
        "UPDATE doses SET taken=?,retry=NULL " + open,
        minute,
        dose,
      ).first();
    else if (dose && b.status === "skipped") {
      const reason =
        b.reason == null || b.reason === ""
          ? "Отмечено в кабинете"
          : text(b.reason, 160);
      if (!reason) return fail("Причина до 160 символов");
      row = await db(
        "UPDATE doses SET reason=?,retry=NULL " + open,
        reason,
        dose,
      ).first();
    } else return fail("Некорректное действие");
    if (!row) return fail("Приём уже закрыт", 409);
    return json({ ok: true });
  },
};
