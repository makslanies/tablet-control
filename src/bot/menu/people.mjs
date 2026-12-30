import { drugRows, grid, home } from "./keyboard.mjs";

// «👥 Участники» / «➕ Назначить»: выбор получателя.
export async function choosePerson(ctx) {
  const { db, id, main, inline, button } = ctx;
  const { results } = await db(
    "SELECT * FROM users WHERE uid<>? ORDER BY name",
    id,
  ).all();
  if (!results.length)
    return main(
      "Пока нет участников. Попросите получателя открыть @tabletcontrol_me_bot и нажать «Старт».",
    );
  for (const page of grid(results, 20))
    await inline("Кому назначить препарат?", [
      ...page.map((u) => [button(u.name + " · " + u.uid, "user:" + u.uid)]),
      [button(home, "home")],
    ]);
  return;
}

// Получатель выбран — начинаем мастер назначения.
export async function startDraft(ctx) {
  const { db, data, id, main, prompt } = ctx;
  const u = await db(
    "SELECT * FROM users WHERE uid=? AND uid<>?",
    data.split(":")[1],
    id,
  ).first();
  if (!u) return main("Участник не найден.");
  return prompt(
    { step: "name", uid: u.uid, who: u.name + " (" + u.uid + ")" },
    u.name + " · Выберите препарат из списка или напишите новое название.",
    await drugRows(db),
  );
}
