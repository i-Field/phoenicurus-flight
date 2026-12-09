# Полёт Горихвостки — 3D симулятор полёта + тапалка в небе

Трёхмерный симулятор полёта горихвостки (и ещё 14 птиц) над европейским кварталом на **Three.js WebGPU** и **cannon-es**, объединённый с тапалкой в небе, личным кабинетом, облачным рейтингом на **Cloudflare D1** и интеграцией с **Telegram Mini App**.

## Игровые возможности

- **Горихвостка-лысушка со всеми чертами вида**: ярко-рыжий огненный хвост, быстрый трепет хвоста на жёрдочке и на земле, белая «лысинка» на лбу, чёрная маска и сизая спинка.
- **Тапалка в полёте**: каждый взмах (`Space`), клавиша `T` или экранная кнопка **`ТАП В ПОЛЁТЕ`** приносит звёзды `★` и качает **Силу лидера** (комбо до `×2.5`, 7 рангов).
- **15 видов птиц и ателье окраса**: от бесплатной Горихвостки до Городского голубя (`+32 ★` за тап), 8 тем оперения, перламутр, покраска 9 зон, шлейфы крыльев и Корона Квартала.
- **Единый сервер на Cloudflare Worker**:
  - `worker.ts` + `wrangler.toml` в корне: сам раздаёт собранную игру (`dist/` через `ASSETS`) и API `/api/*`.
  - **D1 (`DB`)**: таблицы создаются автоматически при первом запросе (`ensureD1Schema`).
  - **KV (`CACHE`)**: кэш статуса Telegram webhook на 24 часа.
  - **Защита Telegram**: проверка `X-Telegram-Init-Data` (HMAC-SHA256) на сервере, защита от подмены `tg_*`, `Cache-Control: no-store` для `/` и `index.html` на iPhone, нативная кнопка `BackButton` в личном кабинете.

---

## Деплой через GitHub → Cloudflare Workers (удобно с iPhone)

1. В **Cloudflare Dashboard** → **Storage & Databases**:
   - **D1 SQL Database → Create**: имя `phoenicurus-flight-db` (скопируйте `Database ID`).
   - **Workers KV → Create**: имя `phoenicurus-flight-cache` (скопируйте `ID`).
2. В файле `wrangler.toml` (прямо в веб-редакторе GitHub) раскомментируйте блоки `[[d1_databases]]` и `[[kv_namespaces]]` и вставьте ваши ID.
3. В **Cloudflare Dashboard → Compute (Workers) → Workers & Pages → Create → Workers → Import a repository**:
   - Выберите репозиторий `i-Field/phoenicurus-flight`.
   - **Build command:** `npm run build`
   - **Deploy command:** `npx wrangler deploy`
4. В настройках созданного Worker откройте **Settings → Variables and Secrets** и добавьте **Secrets**:
   - `BOT_TOKEN` — токен вашего Telegram-бота из `@BotFather`.
   - `TELEGRAM_WEBHOOK_SECRET` — любая случайная длинная строка для защиты `/telegram-webhook`.
5. После деплоя откройте в Safari:
   - `https://<ваш-worker>.workers.dev/setup` — зарегистрирует webhook Telegram и инициализирует таблицы D1.
   - `https://<ваш-worker>.workers.dev/api/health?checkTelegram=1` — проверит, что игра, D1, KV и бот работают корректно.
6. В `@BotFather` выполните `/setmenubutton`, выберите вашего бота и укажите ссылку `https://<ваш-worker>.workers.dev`.
