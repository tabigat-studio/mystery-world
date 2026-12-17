# Обновление GitHub до Mystery World 3.0.1 — только через сайт GitHub

Команды не нужны. Ничего не запускать в Cloudflare. Ничего не нажимать в Actions → «Run workflow».
Распакуйте `mw301-github-update.zip` на компьютере. Все пути ниже — от корня репозитория `tabigat-studio/mystery-world`.
Каждый этап — **отдельный коммит** (кнопка «Commit changes» после каждой загрузки), в ветку `main`.

## Этап 0. Защита до любых изменений (2 минуты)
1. Репозиторий → **Actions** → слева выберите **Deploy …** (старый `deploy-worker`) → меню «⋯» справа вверху → **Disable workflow**.
   Это временная страховка: старый файл запускал `migrations apply --remote` в Production при каждом изменении в `worker/**`.
2. **Settings → Secrets and variables → Actions**: убедитесь, что секреты `CLOUDFLARE_API_TOKEN` и `CLOUDFLARE_ACCOUNT_ID` существуют. Значения не меняйте и никому не показывайте.
3. **Settings → Actions → General**: «Workflow permissions» = *Read repository contents*; «Allow all actions» можно оставить.

## Этап 1. Сначала заменить workflow (ЭТО ПЕРВЫМ, до папки worker/)
1. Откройте `.github/workflows/deploy-worker.yml` → ✏️ → удалите всё → вставьте содержимое `.github/workflows/deploy-worker.yml` из комплекта → **Commit changes**.
   (Или: Add file → Upload files, перетащить файл с тем же путём — он заменит старый.)
2. **Add file → Create new file** → имя `.github/workflows/migrate-d1.yml` → вставить содержимое из комплекта → Commit.
3. Если в корне репозитория есть файл `deploy-worker.yml` (старая копия, не в `.github`) — откройте его → корзина → Commit. Он не запускался, это только уборка.
4. Проверка: Actions → в списке должны быть «Deploy Mystery World API (manual)» и «Migrate D1 (manual)». Новых запусков (жёлтый/зелёный кружок) после коммита быть не должно. Если появился запуск — откройте и нажмите Cancel, потом напишите мне.
5. Оставьте оба workflow в состоянии по умолчанию (включённые — они запускаются только вручную). Старый отключённый — теперь это уже новый файл; включите его: Actions → Deploy → **Enable workflow** (безопасно, он без автозапуска).

## Этап 2. Environments (защита подтверждением)
**Settings → Environments → New environment**:
- `production` → Required reviewers → добавьте себя → Save.
- `production-db` → Required reviewers → добавьте себя → Save.
Без этого опасные шаги не должны запускаться; не пропускайте.

## Этап 3. Клиент 3.0.1 (сайт GitHub Pages)
Add file → Upload files → перетащите из комплекта в корень: `index.html`, `sw.js`, `manifest.webmanifest` (заменят старые). Иконки, `.nojekyll`, папку `music/` не трогайте. Commit.
Дождитесь Actions → «pages build and deployment» → зелёная галочка (1–3 мин).

## Этап 4. Файлы Worker (только файлы, без запуска)
Загрузите папки из комплекта с теми же путями (Upload files принимает папки): `worker/src/*`, `worker/migrations/0005…0008`, `worker/rollback/*`, `worker/scripts/*`, `worker/wrangler.toml`, `worker/REQUIRED_MIGRATION.txt`, `worker/.dev.vars.example`. Не загружайте и не удаляйте `worker/package.json`, `worker/migrations/0001…0004`. Commit.
После коммита в Actions **не должно появиться запуска Deploy** (в новом workflow нет автозапуска). Если появился — Cancel.
Далее по желанию: `docs/mw301/` (документация).

## Как проверить, что сайт показывает 3.0.1
1. Откройте `https://tabigat-studio.github.io/mystery-world/sw.js` — первая строка должна начинаться с `const CORE='mw-core-3.0.1-`. Если там `3.0` — Pages ещё не обновился или загружен не тот файл.
2. Откройте сайт → на главной в шапке «**Версия 3.0.1**» (плитку «Юбилей 3.0» это не меняет — так и задумано).
3. Для проверки без кэша: откройте в приватном окне.

## Как убедиться, что старый Service Worker не возвращает 3.0
- Новый SW сам обновляет вкладки со старой версией: после открытия сайта подождите 5–10 секунд — страница перезагрузится один раз и покажет 3.0.1. Если вместо этого сверху появился баннер обновления — нажмите на него.
- Компьютер: F12 → Application → Service Workers → «Unregister», затем Storage → «Clear site data», обновить.
- Телефон/PWA: настройки браузера → данные сайта `tabigat-studio.github.io` → очистить; если приложение установлено на экран — удалить и установить заново.
- Если после этого всё ещё 3.0 — вернитесь к проверке `sw.js` выше: значит, на Pages лежит старый файл.

## Какие настройки Actions проверить
Settings → Actions → General: права токена = только чтение; Settings → Environments: есть `production` и `production-db` с вами как reviewer; Actions: в обоих workflow нет триггера `push` (запуск только «Run workflow»); секреты не менялись.

## ЗАПРЕЩЕНО пока (не делать)
- Нажимать **Run workflow** в «Migrate D1» (применит 0005–0008 к Production, включая назначение владельца 0006).
- Запускать «Deploy» с target = production.
- Создавать D1 (`d1 create`), менять секреты Cloudflare, менять `database_id` в `wrangler.toml` на неподтверждённое значение.
- Удалять пользователей/прогресс, трогать миграции 0001–0004.
- Править `0005…0008` вручную (их хэши проверяются).

## Когда будете готовы к Cloudflare (позже, отдельным шагом)
1. В Cloudflare D1 выполнить `SELECT`-проверку Daniel (см. Report_GitHub_Update.md, раздел 2).
2. Подставить настоящий `database_id` в `worker/wrangler.toml` (Edit на GitHub).
3. Migrate D1: up_to=0005 → проверка → 0006 (вводится `PROMOTE MW-202588`) → 0007 → 0008, каждый раз с подтверждением.
4. Deploy: сначала staging, затем production с фразой `DEPLOY PRODUCTION`.
Эти шаги не нужны для обновления сайта и не входят в текущий этап.
