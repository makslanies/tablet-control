# Tablet Control

Telegram-бот на Cloudflare Workers с базой D1. Главный аккаунт управляет курсами и запасами, участники получают напоминания и отмечают приёмы. Время московское.

## Структура

- `src/worker.mjs` — вебхук Telegram и ежеминутная проверка расписания.
- `src/menu.mjs` — меню, назначения и управление запасами.
- `src/care.mjs` — даты курсов, уведомления и вечерняя сводка.
- `src/history.mjs` — история и статистика.
- `db/schema.sql` — полная схема для новой базы.
- `db/migrations/` — исторические обновления старых баз. В полной схеме они уже учтены.
- `scripts/telegram.mjs` — проверка подключения и настройка Telegram.
- `tests/` — тесты с SQLite в памяти и имитацией Telegram API.

## Проверка

Используйте Node.js 24 и npm.

```sh
npm ci
npm test
npx wrangler deploy --dry-run
```

## Настройка

В `wrangler.toml` указаны рабочие ресурсы VOLY. Для отдельного окружения замените идентификаторы аккаунта и базы D1. Для новой локальной базы выполните `npx wrangler d1 execute tablet-control --local --file db/schema.sql`.

Worker использует секреты `BOT_TOKEN`, `WEBHOOK_SECRET` и `ADMIN_ID`. Локально храните их в `.dev.vars`, в Cloudflare задавайте через `npx wrangler secret put ИМЯ`. Не добавляйте секреты в Git.

Для проверки подключения выполните `node --env-file=.dev.vars scripts/telegram.mjs`. Аргумент `--menu-only` обновляет меню Telegram, а URL опубликованного Worker в качестве аргумента устанавливает вебхук.
