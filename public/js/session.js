import { app } from "./store.js";
import { $ } from "./ui/html.js";
import { clock } from "./ui/format.js";
import { render } from "./views/index.js";

export function lock() {
  app.state = null;
  $("panel").hidden = $("logout").hidden = true;
  $("login").hidden = false;
  $("view").replaceChildren();
  $("person").replaceChildren();
}
export function error(msg) {
  $("error").textContent = msg;
  $("error").hidden = !msg;
}
export async function request(path, data) {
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
export async function load() {
  const seq = ++app.version;
  try {
    const r = await request("overview");
    if (seq !== app.version) return;
    if (r.status === 401) {
      lock();
      return;
    }
    if (!r.ok) throw Error();
    const result = await r.json();
    if (seq !== app.version) return;
    app.state = result;
    error("");
    $("login").hidden = true;
    $("logout").hidden = $("panel").hidden = false;
    const select = $("person"),
      old = select.value;
    select.replaceChildren(
      new Option("Все участники", ""),
      ...app.state.users.map((u) => new Option(u.name + " · " + u.uid, u.uid)),
    );
    select.value = app.state.users.some((u) => String(u.uid) === old)
      ? old
      : "";
    $("sync").textContent = "Обновлено в " + clock(app.state.minute) + " МСК";
    render();
  } catch {
    if (seq === app.version) {
      lock();
      error("Нет связи с сервером. Проверьте подключение и обновите страницу.");
    }
  }
}

export function initSession() {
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
    app.version++;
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
}
