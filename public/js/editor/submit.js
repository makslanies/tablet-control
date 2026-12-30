import { app } from "../store.js";
import { $ } from "../ui/html.js";
import { error, load } from "../session.js";
import { send, formError } from "./dialog.js";

// Сохранение открытой формы (участник, назначение или запас).
export function initSubmit() {
  $("form").onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target),
      k = app.editor.kind;
    try {
      let data, path;
      if (k === "plan") {
        path = "plans";
        data = {
          id: app.editor.id,
          uid: Number(app.editor.uid ?? f.get("uid")),
          drug: f.get("drug"),
          qty: f.get("qty"),
          slots: f.getAll("slot").filter(Boolean),
          days: f.getAll("day").reduce((a, i) => a | (1 << i), 0),
          starts: f.get("starts"),
          ends: f.get("ends"),
          paused: f.get("paused") === "on",
        };
        if (!app.editor.id && f.get("balance") !== "") {
          if (f.get("threshold") === "")
            throw Error("Укажите, за сколько дней предупредить");
          data.balance = Number(f.get("balance"));
          data.threshold = Number(f.get("threshold"));
        }
      } else if (k === "stock") {
        const [uid, ...rest] = (
          app.editor.drug
            ? app.editor.uid + "|" + app.editor.drug
            : f.get("pick") || ""
        ).split("|");
        path = "stock";
        data = {
          uid: Number(uid),
          drug: rest.join("|"),
          balance: Number(f.get("balance")),
          threshold: Number(f.get("threshold")),
        };
        if (f.get("balance") === "" || f.get("threshold") === "")
          throw Error("Укажите остаток и порог");
      } else if (k === "drug") {
        path = "drugs";
        data = { id: app.editor.id, name: f.get("name") };
      } else {
        path = "users";
        data = {
          uid: String(app.editor.uid ?? f.get("uid")).trim(),
          name: f.get("name"),
        };
      }
      const r = await send(path, data);
      $("editor").close();
      await load();
      if (r.skipped?.length)
        error(
          "Уже было назначено на " +
            r.skipped.join(", ") +
            " — эти времена пропущены.",
        );
    } catch (err) {
      formError(err.message);
    }
  };
}
