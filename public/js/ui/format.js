// Время приходит в минутах Unix, показываем по Москве.
export const dt = (m) => new Date((m + 180) * 60000);
export const clock = (m) => dt(m).toISOString().slice(11, 16);
export const date = (m, options = { day: "numeric", month: "short" }) =>
  dt(m).toLocaleDateString("ru-RU", { ...options, timeZone: "UTC" });
export const names = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
export const week = (m) => (dt(m).getUTCDay() + 6) % 7;
export const iso = (m) => (m == null ? "" : dt(m).toISOString().slice(0, 10));
