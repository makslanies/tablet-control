import { app } from "../store.js";
import { $, pill, btn } from "../ui/html.js";
import { clock, date } from "../ui/format.js";

// Данные и форматтеры, общие для всех вкладок (с учётом фильтра участника).
export function context() {
  if (!app.state) return;
  const { today, minute, users } = app.state,
    day = today + app.offset * 1440;
  const filter = (r) =>
    !$("person").value || String(r.uid) === $("person").value;
  const plans = app.state.plans.filter(filter),
    doses = app.state.doses.filter(filter);
  const person = (r) =>
    users.find((u) => u.uid === r.uid)?.name || String(r.uid);
  const active = (p, t) =>
    !p.paused &&
    (p.starts == null || p.starts <= t) &&
    (p.ends == null || p.ends >= t);
  const status = (d) =>
    d.closed
      ? pill("Закрыто")
      : d.taken != null
        ? pill("✓ " + clock(d.taken), "green")
        : d.reason != null
          ? pill("Пропуск", "red")
          : d.due > minute
            ? pill("По плану")
            : pill("Без отметки", "orange");
  const detail = (d) =>
    person(d) +
    (d.reason ? " · " + d.reason : "") +
    (d.taken != null && date(d.taken) !== date(d.due)
      ? " · отметка " + date(d.taken)
      : "");
  const marks = (d) =>
    d.id != null && d.taken == null && d.reason == null && !d.closed
      ? btn("✓ Принял", { act: "take", id: d.id }) +
        btn("Пропуск", { act: "skip", id: d.id })
      : "";
  return {
    today,
    minute,
    users,
    day,
    plans,
    doses,
    person,
    active,
    status,
    detail,
    marks,
  };
}
