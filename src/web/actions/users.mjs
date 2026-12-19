import { json, fail } from "../http.mjs";
import { text, id } from "../validate.mjs";

// Добавление, переименование и удаление участников.
export default {
  async "/api/users"(b, { db }) {
    const uid = id(b.uid),
      name = text(b.name, 64);
    if (!uid || !name)
      return fail("Укажите числовой Telegram ID и имя до 64 символов");
    await db(
      "INSERT INTO users(uid,name) VALUES(?,?) ON CONFLICT(uid) DO UPDATE SET name=excluded.name",
      uid,
      name,
    ).run();
    return json({ ok: true });
  },
  async "/api/users/delete"(b, { db, e }) {
    const uid = id(b.uid);
    if (!uid) return fail("Участник не найден", 404);
    await e.DB.batch([
      db(
        "UPDATE doses SET closed=1,retry=NULL WHERE uid=? AND taken IS NULL AND reason IS NULL",
        uid,
      ),
      db("DELETE FROM plans WHERE uid=?", uid),
      db("DELETE FROM inventory WHERE uid=?", uid),
      db("DELETE FROM dialogs WHERE uid=?", uid),
      db("DELETE FROM skip_input WHERE uid=?", uid),
      db("DELETE FROM users WHERE uid=?", uid),
    ]);
    return json({ ok: true });
  },
};
