# Полёт Горихвостки — 3D симулятор полёта + тапалка в небе

Трёхмерный симулятор полёта горихвостки (и ещё 14 птиц) над европейским кварталом на **Three.js WebGPU** и **cannon-es**, соединённый с прогрессивной тапалкой: во время полёта каждый взмах/тап приносит звёзды `★` и усиливает ранг лидера, а чем дороже выбранная птица, тем дороже каждый ваш тап.

## Игровые возможности

- **Горихвостка-лысушка со всеми чертами вида**:
  - Ярко-рыжий огненный хвост и надхвостье, фирменное быстрое **дрожание (трепет) хвоста** на жёрдочке и на земле, белая «лысинка» на лбу, угольно-чёрная маска и сизая спинка.
- **Тапалка в полёте**:
  - Нажимайте `Space`, клавишу `T`, левую кнопку мыши (в режиме обзора) или кнопку **`ТАП В ПОЛЁТЕ`** на экране / экране телефона.
  - В небе начисляется **комбо полёта** (до `×2.5` к звёздам и бонус за высоту/скорость), растёт **Сила лидера** (7 рангов: от *Птенца двора* до *Императора стаи*) и обновляется таблица лидеров.
  - **Чем дороже птица — тем дороже тапы**: от `+1 ★` у Горихвостки (`0 ★`) до `+32 ★` за каждый тап у Городского голубя (`160 ★`), плюс прокачка «Сила крыльев» до 10-го уровня.
- **Личный кабинет (`P` или кнопка со звёздами `★`)**:
  - **15 видов птиц с названиями под каждой птицей** и уникальной геометрией (хохолок Свиристеля, клюв Зимородка, раздвоенный хвост Ласточки).
  - **Раскраска оперения**: 8 готовых тем, перламутр и покраска 9 отдельных зон птицы.
  - **Шлейфы крыльев и Корона Квартала**, **Тапы и лидеры**, **Профиль** с ежедневным бонусом `+20 ★`.

---

## 1. Как перенести проект в GitHub

1. Создайте пустой репозиторий на [github.com](https://github.com/new) (например `sparrow-flight-sim`), без `README` и `.gitignore`.
2. Выгрузите код проекта (через кнопку экспорта/скачивания архива или через терминал в папке проекта):
   ```bash
   git init
   git add .
   git commit -m "Initial sparrow flight simulator + tapper"
   git branch -M main
   git remote add origin https://github.com/ВАШ_ЛОГИН/sparrow-flight-sim.git
   git push -u origin main
   ```
3. Если хотите хостить прямо на **GitHub Pages**: откройте в репозитории **Settings → Pages → Source → GitHub Actions** — файл `.github/workflows/deploy.yml` автоматически соберёт и опубликует игру.

---

## 2. Как развернуть на Cloudflare (Pages + Worker + база D1 + переменные)

### А. Фронтенд (Cloudflare Pages)
1. Зайдите в **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**.
2. Выберите ваш репозиторий GitHub.
3. Укажите настройки сборки:
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
4. В разделе **Environment variables** добавьте переменную `VITE_API_BASE_URL` = URL вашего Worker (из шага Б ниже), например `https://sparrow-flight-api.ВАШ-НИК.workers.dev`.

### Б. База данных D1 и бэкенд (Cloudflare Worker)
Готовые файлы уже лежат в папке `cloudflare/` (`schema.sql`, `worker.ts`, `wrangler.toml`):
```bash
cd cloudflare
npm i -g wrangler
wrangler login

# 1. Создайте базу D1 и скопируйте её database_id в cloudflare/wrangler.toml
npx wrangler d1 create sparrow-flight-db

# 2. Примените SQL-схему таблицы игроков
npx wrangler d1 execute sparrow-flight-db --remote --file=./schema.sql

# 3. Укажите URL вашей игры в cloudflare/wrangler.toml -> WEBAPP_URL
# 4. Добавьте секретный токен Telegram-бота (из @BotFather):
npx wrangler secret put BOT_TOKEN

# 5. Задеплойте Worker (API + Webhook для бота):
npx wrangler deploy
```

---

## 3. Подключение Telegram-бота (Telegram Mini App)

1. Откройте в Telegram бота `@BotFather`, выполните `/newbot` и получите **BOT_TOKEN** (его нужно добавить через `wrangler secret put BOT_TOKEN`, как показано выше).
2. В `@BotFather` выполните `/setmenubutton` → выберите вашего бота → укажите HTTPS-ссылку на игру (ваш адрес Cloudflare Pages `https://...pages.dev` или GitHub Pages) и название кнопки (например `Играть`).
3. Привяжите webhook вашего Worker к Telegram-боту (откройте один раз в браузере или через `curl`):
   ```
   https://api.telegram.org/bot<ВАШ_BOT_TOKEN>/setWebhook?url=https://<ВАШ_WORKER>.workers.dev/telegram-webhook
   ```
Теперь при команде `/start` бот отправит кнопку запуска игры прямо внутри Telegram, подхватит имя игрока, будет давать лёгкую вибрацию при тапах и сохранять очки лидера в вашу базу Cloudflare D1.
