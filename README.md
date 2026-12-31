# Таблетничеца

Telegram-бот на Cloudflare Workers с базой D1. Главный аккаунт управляет курсами и запасами, участники получают напоминания и отмечают приёмы. Время московское.

## Скриншоты

Мобильный интерфейс с вымышленными данными:

<img src="docs/screenshots/overview.png" alt="Обзор приёмов" width="250"> <img src="docs/screenshots/appointments.png" alt="Расписание назначений" width="250"> <img src="docs/screenshots/stock.png" alt="Учёт запасов" width="250">

## Структура

```
src/
  worker.mjs            точка входа: веб-кабинет, вебхук Telegram, cron
  config.mjs            название, домен кабинета, имя бота
  lib/                  время по Москве, разбор количества, доступ к D1
  telegram/api.mjs      вызовы Telegram Bot API
  bot/                  обработка сообщений бота
    update.mjs          маршрутизация входящих обновлений
    doses.mjs           «Выпил», «Отложить», «Пропустить»
    assign.mjs          сохранение назначений, удаление, запас
    login.mjs           код входа в кабинет
    help.mjs, history.mjs
    menu/               меню и пошаговый мастер назначения
  scheduler/            ежеминутный tick, напоминания, уведомления админу
  web/                  API кабинета: авторизация, обзор, actions/*
public/
  index.html, sw.js, manifest.webmanifest
  js/                   ES-модули: store, session, ui/, views/, editor/
  css/                  base → controls → panel → responsive → editor
  icons/, img/
db/
  schema.sql            полная схема для новой базы
  migrations/           обновления старых баз (уже учтены в схеме)
  seed.dev.sql          тестовый участник для локальной разработки
dev/wrangler.toml       локальный режим: DEV=1, вход по коду 123456789012
scripts/telegram.mjs    проверка подключения и настройка Telegram
tests/                  bot/, web/, helpers/ — SQLite в памяти и имитация Telegram
```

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

## Дашборд

[Таблетничеца](https://tabletcontrol.2x2.ceo) показывает главному аккаунту приёмы, назначения, историю за 30 дней и запасы. В кабинете можно добавлять участников, создавать и менять назначения, вести учёт запасов и отмечать приёмы. Для входа запросите код кнопкой «📊 Дашборд» в боте. Код действует пять минут, сеанс — семь дней.

В `public/` находятся интерфейс, манифест и service worker. API обслуживает `src/web/`. Для базы с уже применёнными миграциями 001 и 002 добавьте 003_dashboard.sql. На VOLY она уже применена. При смене домена обновите `host` в `src/config.mjs` и маршрут в wrangler.toml.

## Локальная разработка

`npm run dev` применяет схему и `db/seed.dev.sql` к локальной базе и запускает кабинет на http://127.0.0.1:8787. Код входа — `123456789012`. В базе есть «Тестовый участник» (ID 100000001): бот не может ему писать, но в кабинете с ним можно работать.
