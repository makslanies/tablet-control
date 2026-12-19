// Сборка HTML-строк. Все значения экранируются через esc().
export const $ = (id) => document.getElementById(id);
export const esc = (x) =>
  String(x ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export const pill = (text, color = "") =>
  '<span class="tag ' + color + '">' + esc(text) + "</span>";
export const btn = (text, data, cls = "") =>
  '<button type="button" class="' +
  cls +
  '"' +
  Object.entries(data)
    .map(([k, v]) => " data-" + k + '="' + esc(v) + '"')
    .join("") +
  ">" +
  esc(text) +
  "</button>";
export const row = (time, title, sub, status, actions = "") =>
  '<div class="row">' +
  (time ? '<span class="time">' + esc(time) + "</span>" : "") +
  '<div class="info"><strong>' +
  esc(title) +
  '</strong><div class="sub">' +
  esc(sub) +
  "</div></div>" +
  status +
  (actions ? '<div class="actions">' + actions + "</div>" : "") +
  "</div>";
export const card = (title, rows, empty) =>
  '<section class="card"><h2>' +
  esc(title) +
  "</h2>" +
  (rows.join("") || '<p class="empty">' + esc(empty) + "</p>") +
  "</section>";
export const field = (label, input) =>
  "<label>" + esc(label) + "</label>" + input;
export const input = (name, value = "", extra = "") =>
  '<input name="' + name + '" value="' + esc(value) + '" ' + extra + " />";
export const options = (items, selected) =>
  items
    .map(
      ([v, t]) =>
        '<option value="' +
        esc(v) +
        '"' +
        (String(v) === String(selected) ? " selected" : "") +
        ">" +
        esc(t) +
        "</option>",
    )
    .join("");
