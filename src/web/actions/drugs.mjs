import { json, fail } from "../http.mjs";
import { text, id } from "../validate.mjs";

// Справочник препаратов: добавление, переименование и удаление.
export default {
  async "/api/drugs"(b, { db, e }) {
    const name = text(b.name, 100);
    if (!name) return fail("Укажите название до 100 символов без |");
    const taken = await db("SELECT id FROM drugs WHERE name=?", name).first();
    if (b.id == null) {
      if (taken) return fail("Такой препарат уже есть в списке", 409);
      const row = await db(
        "INSERT INTO drugs(name) VALUES(?) RETURNING id",
        name,
      ).first();
      return json({ ok: true, id: row.id });
    }
    const drug = id(b.id);
    const current =
      drug && (await db("SELECT * FROM drugs WHERE id=?", drug).first());
    if (!current) return fail("Препарат не найден", 404);
    if (current.name === name) return json({ ok: true, id: drug });
    if (taken) return fail("Препарат с таким названием уже есть", 409);
    const old = current.name;
    // Название в label идёт первым: «Препарат — количество».
    await e.DB.batch([
      db("UPDATE drugs SET name=? WHERE id=?", name, drug),
      db(
        "UPDATE plans SET drug=?,label=?||substr(label,length(?)+1) WHERE drug=?",
        name,
        name,
        old,
        old,
      ),
      db("UPDATE inventory SET drug=? WHERE drug=?", name, old),
      db(
        "UPDATE doses SET drug=?,label=?||substr(label,length(?)+1) WHERE drug=?",
        name,
        name,
        old,
        old,
      ),
    ]);
    return json({ ok: true, id: drug });
  },
  async "/api/drugs/delete"(b, { db }) {
    const drug = id(b.id);
    const current =
      drug && (await db("SELECT * FROM drugs WHERE id=?", drug).first());
    if (!current) return fail("Препарат не найден", 404);
    const used = await db(
      "SELECT (SELECT count(*) FROM plans WHERE drug=?1)+(SELECT count(*) FROM inventory WHERE drug=?1) AS n",
      current.name,
    ).first();
    if (used.n)
      return fail(
        "Препарат используется в назначениях или запасах. Сначала удалите их.",
        409,
      );
    await db("DELETE FROM drugs WHERE id=?", drug).run();
    return json({ ok: true });
  },
};
