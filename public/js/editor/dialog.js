import { app } from "../store.js";
import { $, esc, btn, options } from "../ui/html.js";
import { input } from "../ui/html.js";
import { lock, request } from "../session.js";

export const people = (uid, disabled) =>
  '<select name="uid"' +
  (disabled ? " disabled" : "") +
  ">" +
  options(
    app.state.users.map((u) => [u.uid, u.name + " · " + u.uid]),
    uid ?? ($("person").value || app.state.users[0]?.uid),
  ) +
  "</select>";
export const timeRow = (v = "") =>
  "<div>" +
  input("slot", v, 'type="time" required') +
  btn("✕", { act: "time-del" }, "small") +
  "</div>";
export function open(kind, title, body, extra = {}) {
  app.editor = { kind, ...extra };
  $("form").innerHTML =
    "<h2>" +
    esc(title) +
    "</h2>" +
    body +
    '<p class="form-error" hidden></p><div class="buttons">' +
    '<button class="primary">Сохранить</button>' +
    btn("Отмена", { act: "close" }) +
    (extra.remove ? btn("Удалить", { act: "remove" }, "danger") : "") +
    "</div>";
  $("editor").showModal();
  $("form")
    .querySelector("input:not(:disabled),select:not(:disabled)")
    ?.focus();
}
export async function send(path, data) {
  const r = await request(path, data);
  if (r.status === 401) {
    $("editor").close();
    lock();
    throw Error("Сессия истекла. Войдите снова.");
  }
  const body = await r.json().catch(() => ({}));
  if (!r.ok)
    throw Error(body.error || "Не удалось сохранить. Повторите попытку.");
  return body;
}
export function formError(msg) {
  const el = $("form").querySelector(".form-error");
  el.textContent = msg;
  el.hidden = !msg;
}
