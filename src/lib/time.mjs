// Время хранится в минутах Unix. Всё расписание — по Москве (UTC+3).
export const minute = () => Math.floor(Date.now() / 60000);
export const midnight = (t) => t - ((t + 180) % 1440);
export const date = (t) =>
  new Date((t + 180) * 60000)
    .toISOString()
    .slice(0, 10)
    .split("-")
    .reverse()
    .join(".");
export const stamp = (t) =>
  new Date((t + 180) * 60000).toISOString().slice(0, 16).replace("T", " ") +
  " МСК";
export const course = (a, b) =>
  a == null && b == null
    ? "Без ограничения"
    : (a == null ? "" : "с " + date(a)) + (b == null ? "" : " по " + date(b));
export function parseDate(s) {
  const m = /^(\d\d)\.(\d\d)\.(\d{4})$/.exec(s);
  if (!m) return null;
  const t = Date.UTC(+m[3], +m[2] - 1, +m[1]) / 60000 - 180;
  return date(t) === s ? t : null;
}
