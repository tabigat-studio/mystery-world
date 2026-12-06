# Mystery World 2.6 — запуск сервера (один раз)

Ничего устанавливать на компьютер не нужно. Всё делается в браузере.

## 1. Ключи Cloudflare
1. cloudflare.com → войдите в аккаунт.
2. Слева **Workers & Pages** — справа на странице найдите **Account ID**, скопируйте.
3. Правый верхний угол → **My Profile → API Tokens → Create Token → Create Custom Token**.
   Права (Permissions):
   - Account · **Workers Scripts** · Edit
   - Account · **D1** · Edit
   Account Resources: ваш аккаунт. Нажмите Create Token и скопируйте токен (покажут один раз).

## 2. Секреты в GitHub
Репозиторий `mystery-world` → **Settings → Secrets and variables → Actions → New repository secret**. Создайте два:
- `CLOUDFLARE_API_TOKEN` — токен из шага 1
- `CLOUDFLARE_ACCOUNT_ID` — Account ID

## 3. Загрузка файлов сервера
В репозитории **Add file → Upload files**, перетащите в окно ВСЁ содержимое распакованного zip (папку `worker` и файлы игры).
Затем файл workflow: **Add file → Create new file**, имя: `.github/workflows/deploy-worker.yml`, вставьте текст из файла `deploy-worker.yml` → Commit.

## 4. Запуск
Вкладка **Actions** → «Deploy Mystery World API» → **Run workflow**. Через 1–2 минуты галочка зелёная — сервер работает.
Проверка: откройте https://mystery-world-api.mrmalyuskinyt.workers.dev — должно быть `{"name":"mystery-world-api","version":"2.6","ok":true}`.

## 5. Игра
Файлы игры (`index.html`, `sw.js` и др.) уже лежат в том же zip и загружаются вместе с шагом 3.

Если Actions покажет красный крестик — откройте запуск и пришлите мне текст ошибки.
