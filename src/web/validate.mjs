import { midnight } from "../lib/time.mjs";

// Непустая строка до max символов без | и переводов строки (их использует бот).
export const text = (v, max) =>
  typeof v === "string" &&
  v.trim() &&
  v.trim().length <= max &&
  !/[|\n\r]/.test(v)
    ? v.trim()
    : null;
export const id = (v) =>
  /^\d{1,15}$/.test(String(v ?? "")) ? Number(v) : null;
export const amount = (v) =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 100000
    ? Math.round(v * 10000) / 10000
    : null;
// "YYYY-MM-DD" → минута московской полуночи; "" или null → без ограничения.
export function day(v) {
  if (v == null || v === "") return null;
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(v);
  if (!m) return undefined;
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  return new Date(t).toISOString().slice(0, 10) === v
    ? t / 60000 - 180
    : undefined;
}
// Ближайший будущий приём в слот "ЧЧ:ММ" по Москве.
export const nextDue = (minute, slot) => {
  const due =
    midnight(minute) + Number(slot.slice(0, 2)) * 60 + Number(slot.slice(3));
  return due < minute ? due + 1440 : due;
};
