import { host } from "../config.mjs";
import { issueCode } from "../web/auth.mjs";
import { api } from "../telegram/api.mjs";

// Одноразовый код для входа в веб-кабинет.
export async function sendLoginCode(e, id) {
  const code = await issueCode(e);
  return api(e, "sendMessage", {
    chat_id: id,
    text:
      "Код для входа на https://" +
      host +
      "\n\n<code>" +
      code +
      "</code>\n\nДействует 5 минут и только один раз. Не передавайте код другим людям.",
    parse_mode: "HTML",
    reply_markup: {
      inline_keyboard: [
        [{ text: "Скопировать код", copy_text: { text: code } }],
      ],
    },
  });
}
