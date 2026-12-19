const $ = (id) => document.getElementById(id);
const esc = (x) =>
  String(x ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
const dt = (m) => new Date((m + 180) * 60000);
const clock = (m) => dt(m).toISOString().slice(11, 16);
const date = (m, options = { day: "numeric", month: "short" }) =>
  dt(m).toLocaleDateString("ru-RU", { ...options, timeZone: "UTC" });
const names = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
const week = (m) => (dt(m).getUTCDay() + 6) % 7;
const pill = (text, color = "") =>
  '<span class="tag ' + color + '">' + esc(text) + "</span>";
const row = (time, title, sub, status) =>
  '<div class="row">' +
  (time ? '<span class="time">' + esc(time) + "</span>" : "") +
  '<div class="info"><strong>' +
  esc(title) +
  '</strong><div class="sub">' +
  esc(sub) +
  "</div></div>" +
  status +
  "</div>";
const card = (title, rows, empty) =>
  '<section class="card"><h2>' +
  esc(title) +
  "</h2>" +
  (rows.join("") || '<p class="empty">' + esc(empty) + "</p>") +
  "</section>";
let state,
  tab = 0,
  offset = 0,
  period = 7,
  install,
  version = 0;
function render() {
  if (!state) return;
  const { today, minute, users } = state,
    day = today + offset * 1440;
  const filter = (r) => !$("person").value || r.uid === $("person").value;
  const plans = state.plans.filter(filter),
    doses = state.doses.filter(filter);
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
  const tabs = ["Обзор", "Назначения", "История", "Запасы"];
  $("heading").textContent = tabs[tab];
  document
    .querySelectorAll("nav button")
    .forEach((el, i) => el.classList.toggle("active", i === tab));
  let html = "";
  if (tab === 0) {
    const items = doses.filter(
      (d) => d.due >= day && d.due < day + 1440 && !d.closed,
    );
    if (day >= today)
      for (const p of plans) {
        if (
          !active(p, day) ||
          !(p.days & (1 << week(day))) ||
          p.due >= day + 1440
        )
          continue;
        const due =
          day + Number(p.slot.slice(0, 2)) * 60 + Number(p.slot.slice(3));
        if (
          due >= p.due &&
          !items.some((d) => d.plan === p.id && d.due === due)
        )
          items.push({ ...p, due });
      }
    items.sort((a, b) => a.due - b.due);
    const n = items.length,
      ok = items.filter((d) => d.taken != null).length,
      pct = n ? Math.round((ok * 100) / n) : 0;
    const next = items.find((d) => d.due > minute);
    const waiting = items.filter(
      (d) => d.due <= minute && d.taken == null && d.reason == null,
    ).length;
    html =
      '<section class="hero"><div><small>' +
      (offset === 0 ? "СЕГОДНЯ · " : "") +
      date(day, { day: "numeric", month: "long" }).toUpperCase() +
      "</small><h2>" +
      (n ? "Подтверждено " + ok + " из " + n : "Нет приёмов") +
      "</h2>Без отметки: " +
      waiting +
      (next ? " · Далее в " + clock(next.due) : "") +
      '</div><div class="meter" style="--progress:' +
      pct +
      '%"><b>' +
      (n ? pct + "%" : "—") +
      "</b></div></section>";
    html +=
      '<div class="days">' +
      Array.from({ length: 7 }, (_, i) => {
        const t = today + (i - 3) * 1440;
        return (
          '<button data-day="' +
          (i - 3) +
          '" class="' +
          (offset === i - 3 ? "active" : "") +
          '">' +
          names[week(t)] +
          "<b>" +
          dt(t).getUTCDate() +
          "</b></button>"
        );
      }).join("") +
      "</div>";
    html += card(
      "Приёмы · МСК",
      items.map((d) => row(clock(d.due), d.label, detail(d), status(d))),
      "На эту дату приёмов нет.",
    );
  } else if (tab === 1) {
    html = card(
      "Расписание · МСК",
      plans.map((p) =>
        row(
          p.slot,
          p.label,
          person(p) +
            " · " +
            (p.days === 127
              ? "Каждый день"
              : names.filter((_, i) => p.days & (1 << i)).join(", ")) +
            (p.starts != null ? " · с " + date(p.starts) : "") +
            (p.ends != null ? " по " + date(p.ends) : ""),
          active(p, today)
            ? pill("Активно", "green")
            : pill(
                p.paused
                  ? "Пауза"
                  : p.ends != null && p.ends < today
                    ? "Завершено"
                    : "Ожидается",
              ),
        ),
      ),
      "Назначений нет.",
    );
    html +=
      '<a class="primary" href="https://t.me/tabletcontrol_me_bot" target="_blank" rel="noopener">Управлять в Telegram ↗</a>';
  } else if (tab === 2) {
    const records = doses.filter((d) => d.due >= today - (period - 1) * 1440);
    html =
      '<div class="days">' +
      [1, 7, 30]
        .map(
          (n) =>
            '<button class="' +
            (n === period ? "active" : "") +
            '" data-period="' +
            n +
            '">' +
            (n === 1 ? "Сегодня" : n + " дней") +
            "</button>",
        )
        .join("") +
      "</div>";
    const groups = new Map();
    for (const d of records)
      if (!d.closed) {
        const key = d.drug || d.label;
        const v = groups.get(key) || [0, 0];
        v[0] += Number(d.taken != null);
        v[1]++;
        groups.set(key, v);
      }
    if (groups.size)
      html += card(
        "По препаратам",
        [...groups].map(([name, [a, b]]) =>
          row(
            "",
            name,
            "Подтверждено " + a + " из " + b,
            pill(Math.round((100 * a) / b) + "%"),
          ),
        ),
      );
    html += card(
      "Журнал · МСК",
      records.map((d) =>
        row(date(d.due) + " · " + clock(d.due), d.label, detail(d), status(d)),
      ),
      "За этот период записей нет.",
    );
  } else {
    const stocks = [
      ...new Map(
        plans.map((p) => [JSON.stringify([p.uid, p.drug]), p]),
      ).values(),
    ].sort(
      (a, b) =>
        Number(b.balance !== null && b.balance <= b.threshold) -
        Number(a.balance !== null && a.balance <= a.threshold),
    );
    html = card(
      "Остатки у участников",
      stocks.map((p) =>
        row(
          "",
          p.drug || p.label,
          person(p) +
            (p.balance != null ? " · порог " + p.threshold + " табл." : ""),
          p.balance == null
            ? pill("Нет учёта")
            : pill(
                p.balance +
                  " табл." +
                  (p.balance <= p.threshold ? " · Пополнить" : ""),
                p.balance <= p.threshold ? "red" : "green",
              ),
        ),
      ),
      "Нет препаратов для учёта.",
    );
    html +=
      "<p>Чтобы указать остаток, откройте «Расписание» → «Запас» в боте.</p>";
  }
  $("view").innerHTML = html;
}
function lock() {
  state = null;
  $("panel").hidden = $("logout").hidden = true;
  $("login").hidden = false;
  $("view").replaceChildren();
  $("person").replaceChildren();
}
function error(msg) {
  $("error").textContent = msg;
  $("error").hidden = !msg;
}
async function request(path, data) {
  return fetch(
    "/api/" + path,
    data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : { cache: "no-store" },
  );
}
async function load() {
  const seq = ++version;
  try {
    const r = await request("overview");
    if (seq !== version) return;
    if (r.status === 401) {
      lock();
      return;
    }
    if (!r.ok) throw Error();
    const result = await r.json();
    if (seq !== version) return;
    state = result;
    error("");
    $("login").hidden = true;
    $("logout").hidden = $("panel").hidden = false;
    const select = $("person"),
      old = select.value;
    select.replaceChildren(
      new Option("Все участники", ""),
      ...state.users.map((u) => new Option(u.name + " · " + u.uid, u.uid)),
    );
    select.value = state.users.some((u) => String(u.uid) === old) ? old : "";
    $("sync").textContent = "Обновлено в " + clock(state.minute) + " МСК";
    render();
  } catch {
    if (seq === version) {
      lock();
      error("Нет связи с сервером. Проверьте подключение и обновите страницу.");
    }
  }
}
$("auth").onsubmit = async (e) => {
  e.preventDefault();
  try {
    const r = await request("login", {
      code: $("code").value.trim().toLowerCase(),
    });
    if (!r.ok)
      return error("Код не подошёл или истёк. Получите новый код в боте.");
    $("code").value = "";
    error("");
    await load();
  } catch {
    error("Сервер недоступен. Повторите вход позже.");
  }
};
$("logout").onclick = async () => {
  version++;
  try {
    const r = await request("logout", {});
    if (!r.ok && r.status !== 401) throw Error();
    lock();
    error("");
  } catch {
    error(
      "Не удалось завершить сеанс. Повторите выход при подключении к сети.",
    );
  }
};
$("person").onchange = render;
$("panel").onclick = (e) => {
  const b = e.target.closest("button")?.dataset;
  if (!b) return;
  if (b.tab != null) tab = +b.tab;
  if (b.day != null) offset = +b.day;
  if (b.period != null) period = +b.period;
  render();
};
$("refresh").onclick = load;
window.onbeforeinstallprompt = (e) => {
  e.preventDefault();
  install = e;
};
$("install").onclick = async () => {
  if (!install) return $("tips").showModal();
  await install.prompt();
  install = null;
};
window.ononline = load;
document.onvisibilitychange = () => {
  if (!document.hidden) load();
};
setInterval(() => {
  if (state && !document.hidden) load();
}, 60000);
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js");
load();
