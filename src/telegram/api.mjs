export async function api(e, method, data) {
  const r = await fetch(
    "https://api.telegram.org/bot" + e.BOT_TOKEN + "/" + method,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
      signal: AbortSignal.timeout(8000),
    },
  );
  if (!r.ok) throw Error(method + " " + r.status);
}
export const send = (e, chat_id, text, reply_markup) =>
  api(e, "sendMessage", { chat_id, text, reply_markup });
