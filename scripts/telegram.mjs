async function call(method, body = {}) {
  const r = await fetch(
    "https://api.telegram.org/bot" + process.env.BOT_TOKEN + "/" + method,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  ).catch(() => null);
  if (!r?.ok) throw Error(method + " failed " + r?.status);
  return (await r.json()).result;
}
console.log((await call("getMe")).username);
const url = process.argv[2];
const current = await call("getWebhookInfo");
console.log("Webhook configured", !!current.url);
if (url && url !== "--menu-only") {
  if (current.url && current.url !== url) throw Error("Existing webhook");
  await call("setWebhook", {
    url,
    secret_token: process.env.WEBHOOK_SECRET,
    allowed_updates: ["message", "callback_query"],
  });
  console.log("Verified", (await call("getWebhookInfo")).url === url);
}
if (process.argv.includes("--menu-only")) {
  const commands = [
    { command: "start", description: "🏠 Открыть главное меню" },
    { command: "list", description: "📅 Расписание" },
    { command: "help", description: "📘 Инструкция" },
  ];
  await call("setMyCommands", { commands });
  console.log((await call("getMyCommands")).map((c) => c.command));
}
