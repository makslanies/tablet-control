import { host } from "./config.mjs";
import { dashboard } from "./web/index.mjs";
import { update } from "./bot/update.mjs";
import { tick } from "./scheduler/tick.mjs";

export { tick };

// Точка входа Worker: веб-кабинет, вебхук Telegram и ежеминутный cron.
export default {
  scheduled(_, e) {
    return tick(e);
  },
  async fetch(req, e) {
    const url = new URL(req.url);
    const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
    const isDashboardHost = url.hostname === host || local || e.DEV === "1";
    const isWebhook =
      req.method === "POST" &&
      !!e.WEBHOOK_SECRET &&
      req.headers.get("X-Telegram-Bot-Api-Secret-Token") === e.WEBHOOK_SECRET;
    if (isDashboardHost && !isWebhook) return dashboard(req, e);
    if (!isWebhook) return new Response(null, { status: 403 });
    await update(e, await req.json());
    return new Response("ok");
  },
};
