import { app } from "./store.js";
import { $ } from "./ui/html.js";
import { render } from "./views/index.js";
import { load, initSession } from "./session.js";
import { act } from "./editor/actions.js";
import { initSubmit } from "./editor/submit.js";
import { updatePicker } from "./editor/picker.js";

initSession();
initSubmit();
$("person").onchange = render;
$("panel").onclick = (e) => {
  const b = e.target.closest("button")?.dataset;
  if (!b) return;
  if (b.act) return act(b);
  if (b.tab != null) app.tab = +b.tab;
  if (b.day != null) app.offset = +b.day;
  if (b.period != null) app.period = +b.period;
  render();
};
$("refresh").onclick = load;
$("form").oninput = (e) => {
  if (e.target.name === "drug") updatePicker(e.currentTarget);
};
$("editor").onclick = (e) => {
  const el = e.target.closest("button[data-act]");
  if (el) act(el.dataset, el);
};
window.onbeforeinstallprompt = (e) => {
  e.preventDefault();
  app.install = e;
};
$("install").onclick = async () => {
  if (!app.install) return $("tips").showModal();
  await app.install.prompt();
  app.install = null;
};
window.ononline = load;
document.onvisibilitychange = () => {
  if (!document.hidden) load();
};
setInterval(() => {
  if (app.state && !document.hidden) load();
}, 60000);
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js");
load();
