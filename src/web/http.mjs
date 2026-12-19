export const seconds = () => Math.floor(Date.now() / 1000);

// JSON-ответ кабинета; cookie задаёт или (пустой строкой) сбрасывает сессию.
export const json = (data, status = 200, cookie) =>
  Response.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      ...(cookie
        ? {
            "Set-Cookie":
              "__Host-tablet=" +
              cookie +
              "; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=" +
              (cookie ? 604800 : 0),
          }
        : {}),
    },
  });
export const fail = (error, status = 400) => json({ error }, status);
