import { midnight } from "../lib/time.mjs";
import { json } from "./http.mjs";

// Все данные кабинета: участники, назначения с запасами и приёмы за 30 дней.
export async function overview({ e, db, now }) {
  const minute = Math.floor(now / 60),
    today = midnight(minute);
  const [users, plans, doses, drugs] = await e.DB.batch([
    e.DB.prepare("SELECT uid,name FROM users ORDER BY name"),
    e.DB.prepare(
      "SELECT p.*,i.balance,i.threshold,i.days_left FROM plans p LEFT JOIN stock i ON i.uid=p.uid AND i.drug=p.drug ORDER BY slot",
    ),
    db(
      "SELECT id,plan,uid,label,drug,due,taken,reason,closed FROM doses WHERE due>=? ORDER BY due DESC",
      today - 29 * 1440,
    ),
    e.DB.prepare(
      "SELECT d.id,d.name,(SELECT count(*) FROM plans p WHERE p.drug=d.name) AS plans,(SELECT count(*) FROM inventory i WHERE i.drug=d.name) AS stocks FROM drugs d ORDER BY d.name",
    ),
  ]);
  return json({
    today,
    minute,
    users: users.results,
    plans: plans.results,
    doses: doses.results,
    drugs: drugs.results,
  });
}
