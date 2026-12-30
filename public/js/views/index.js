import { app } from "../store.js";
import { $ } from "../ui/html.js";
import { context } from "./common.js";
import { overviewView } from "./overview.js";
import { plansView } from "./plans.js";
import { historyView } from "./history.js";
import { stockView } from "./stock.js";
import { usersView } from "./users.js";
import { drugsView } from "./drugs.js";

const views = [
  overviewView,
  plansView,
  historyView,
  stockView,
  usersView,
  drugsView,
];

export function render() {
  if (!app.state) return;
  const tabs = [
    "Обзор",
    "Назначения",
    "История",
    "Запасы",
    "Участники",
    "Препараты",
  ];
  $("heading").textContent = tabs[app.tab];
  document
    .querySelectorAll("nav button")
    .forEach((el, i) => el.classList.toggle("active", i === app.tab));
  $("view").innerHTML = views[app.tab](context());
}
