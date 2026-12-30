import { app } from "../store.js";
import { $ } from "../ui/html.js";
import { error, load } from "../session.js";
import { send, formError, timeRow } from "./dialog.js";
import { drugForm, planForm, stockForm, userForm } from "./forms.js";
import { updatePicker } from "./picker.js";

// Кнопки с data-act: открыть форму, отметить приём, удалить запись.
export async function act(b, el) {
  const form = $("form");
  if (b.act === "close") return $("editor").close();
  if (b.act === "time-add") {
    form.querySelector(".times").insertAdjacentHTML("beforeend", timeRow());
    return;
  }
  if (b.act === "time-del") {
    const rows = form.querySelectorAll(".times > div");
    if (rows.length > 1) el.closest("div").remove();
    return;
  }
  if (b.act === "all-days") {
    form.querySelectorAll('[name="day"]').forEach((x) => (x.checked = true));
    return;
  }
  if (b.act === "drug-pick") {
    form.drug.value = b.name;
    return updatePicker(form);
  }
  if (b.act === "drug-new") return drugForm();
  if (b.act === "drug-edit")
    return drugForm(app.state.drugs.find((d) => String(d.id) === b.id));
  if (b.act === "plan-new") return planForm();
  if (b.act === "plan-edit")
    return planForm(app.state.plans.find((p) => String(p.id) === b.id));
  if (b.act === "stock-new") return stockForm();
  if (b.act === "stock-edit") return stockForm(Number(b.uid), b.drug);
  if (b.act === "user-new") return userForm();
  if (b.act === "user-edit")
    return userForm(app.state.users.find((u) => String(u.uid) === b.uid));
  try {
    if (b.act === "take" || b.act === "skip") {
      let reason;
      if (b.act === "skip") {
        reason = prompt("Причина пропуска (необязательно)", "");
        if (reason == null) return;
      }
      await send("doses", {
        id: Number(b.id),
        status: b.act === "take" ? "taken" : "skipped",
        reason,
      });
      return load();
    }
    if (b.act === "stock-add") {
      const n = prompt(
        "Сколько таблеток добавить к остатку «" + b.drug + "»?",
        "30",
      );
      if (n == null) return;
      const amount = Number(n.replace(",", "."));
      if (!(amount > 0)) return error("Введите число больше нуля");
      await send("stock/add", { uid: Number(b.uid), drug: b.drug, amount });
      return load();
    }
    if (b.act === "remove") {
      const what = {
        plan: "Удалить назначение? Напоминания по нему прекратятся, история сохранится.",
        stock: "Отключить учёт запаса?",
        drug: "Удалить препарат из списка?",
        user: "Удалить участника? Все его назначения и учёт запасов будут удалены, история сохранится.",
      }[app.editor.kind];
      if (!confirm(what)) return;
      await send(
        {
          plan: "plans/delete",
          stock: "stock/delete",
          user: "users/delete",
          drug: "drugs/delete",
        }[app.editor.kind],
        ["plan", "drug"].includes(app.editor.kind)
          ? { id: app.editor.id }
          : app.editor,
      );
      $("editor").close();
      return load();
    }
  } catch (err) {
    if ($("editor").open) formError(err.message);
    else error(err.message);
  }
}
