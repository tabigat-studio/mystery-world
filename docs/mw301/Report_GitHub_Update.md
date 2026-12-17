# Report_GitHub_Update — Mystery World 3.0.1 (безопасное обновление GitHub)

Работа только локально: не было commit/push/deploy, Production Cloudflare, Remote D1, секретов и реальных аккаунтов не касался.

## 1. GitHub Actions

### Старый `deploy-worker.yml` (из 3.0)
- Запуск: `workflow_dispatch` **и `push`** при изменениях `worker/**` или самого файла.
- Шаги: `npm install` → `wrangler d1 create mystery-world-db || true` → подстановка uuid в `wrangler.toml` через `sed` → **`wrangler d1 migrations apply mystery-world-db --remote`** → `wrangler deploy`.
- Вывод: **любой push в `worker/**` автоматически применял бы миграции к Production**. После загрузки 0005–0008 это означало бы автоматическое применение 0006 (назначение владельца) и 0008 без подтверждения. Секреты: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` (их не менять).
- Копия в корне репозитория (`deploy-worker.yml`) вне `.github/workflows/` — не запускается; рекомендуется удалить.

### Новые файлы
| | старый | новый `deploy-worker.yml` | новый `migrate-d1.yml` |
|---|---|---|---|
| Триггер | push + ручной | **только ручной** | **только ручной** |
| Миграции | автоматически `--remote` | **нет** (только SELECT списка применённых) | по этапам до порога 0005/0006/0007/0008 |
| `d1 create` | да | **нет** (база ищется по имени, нет — ошибка) | нет |
| Production | всегда | фраза `DEPLOY PRODUCTION` + environment `production` (reviewer) | фраза `APPLY N`, для 0006 ещё `PROMOTE MW-202588`, environment `production-db` (reviewer) |
| Бэкап | нет | — | `d1 export` + SHA-256 до одобрения |
| Проверки | нет | миграция 0008 применена (fail-closed); в бандле нет тестовых маршрутов | один OWNER, FK, таблица `progress_sync` |
| permissions | не заданы | `contents: read` | `contents: read` |
| staging | нет | `--env staging`, отдельная база | — |
Секреты не печатаются. Существующие настройки (имена секретов, имя worker `mystery-world-api`, cron, DO) сохранены; удалено только автоматическое поведение — причины выше.

## 2. Миграция 0006 и владелец
Ожидается: username `daniel` (без учёта регистра), PID `MW-202588`, обязательный один такой аккаунт.
Условия смены роли (UPDATE… WHERE pid='MW-202588' AND lower(username)='daniel' AND role='USER'): аккаунт существует, `role='USER'`, `status='active'`, нет другого OWNER, e-mail `malyuskinyt@gmail.com` никем не занят. Одновременно ставятся display `Daniel`, `twofa_required=1`, `email_verified=0`; запись в аудит делает триггер.

| Ситуация | Результат |
|---|---|
| Daniel есть, PID и username совпадают | становится OWNER |
| Daniel нет | миграция **прерывается**, изменений нет, новый аккаунт **не создаётся** |
| PID есть, username другой / username есть, PID другой / два разных аккаунта | прерывается (`grant_account_missing`/`grant_pid_username_mismatch`) |
| уже есть OWNER | прерывается (`grant_owner_exists`) |
| e-mail занят другим | прерывается (`grant_email_taken`) |
| Daniel заблокирован / не USER | прерывается (`grant_account_not_plain_user`) |
| Daniel уже OWNER | повторный запуск — без изменений |
Новый аккаунт с PID MW-202588 после 0005 создать нельзя (триггер). Автоназначения владельца нет. Файлы 0005 (`dc1f012e…`) и 0006 (`2b864f82…`) в комплекте байт-в-байт прежние.

### SELECT для безопасной проверки (только чтение, в D1 Console)
До 0005 (в реальной базе по сообщению есть только 0001–0004):
```sql
SELECT name FROM d1_migrations ORDER BY id;
SELECT id,pid,username,display,created FROM users WHERE pid='MW-202588' OR lower(username)='daniel';
SELECT (SELECT count(*) FROM users WHERE pid='MW-202588') AS by_pid,
       (SELECT count(*) FROM users WHERE lower(username)='daniel') AS by_name,
       (SELECT count(*) FROM users WHERE pid='MW-202588' AND lower(username)='daniel') AS both_match,
       (SELECT count(*) FROM users) AS all_users;
```
Ожидание: ровно 1 строка (pid MW-202588, username daniel); `by_pid=1, by_name=1, both_match=1`. Любое другое число — 0006 не применять, сначала разобраться.
После 0005, до 0006:
```sql
SELECT pid,username,role,status,email FROM users WHERE pid='MW-202588';   -- USER, active, email NULL
SELECT count(*) FROM users WHERE lower(email)='malyuskinyt@gmail.com';    -- 0
SELECT count(*) FROM users WHERE role='OWNER';                            -- 0
```

## 3. Состав комплекта `mw301-github-update.zip`
Клиент 3.0.1 (`index.html`, `sw.js`, `manifest.webmanifest`, идентичны `dist/`), 2 workflow, worker: 3 изменённых + 6 новых src-файлов, `wrangler.toml`, миграции 0005–0008, rollback 0007/0008, 2 скрипта, `REQUIRED_MIGRATION.txt`, `.dev.vars.example`, документация в `docs/mw301/`. Полный список «заменить / добавить / оставить» — `docs/mw301/FILE_LIST.md`. Нет: SQLite, `.wrangler*`, `.dev.vars`, node_modules, логов, тестов, `dev_entry.js`, секретов (проверено поиском по шаблонам токенов/ключей).

Важно: `worker/wrangler.toml` содержит заглушку `REPLACE_WITH_DATABASE_ID` — реальный id неизвестен, я его не придумывал. Пока он не подставлен, deploy production сам остановится. Для обновления сайта (Pages) это не нужно.
Сверх «замороженного» 3.0.1 в сервере есть: миграция 0008 + `progress.js` (синхронизация прогресса) и разрешение `PUT` в CORS — требуют вашего решения перед Production.

## 4. Что проверено реально, что только проанализировано
**Реально (локально, Chromium, свежая БД на каждый набор):**
- клиентские наборы e2e (auth, sync, modes, responsive, mp, version, upgrade 3.0→3.0.1, subpath `/mystery-world/`, поля прогресса) и `verify_build`, `verify_github_zip` — без FAIL; серверный `run_all.sh` (миграции 0001–0008, workflow-проверки 57, push, mail, права доступа) — RC=0 (последний полный прогон);
- для этого комплекта: файлы клиента идентичны `dist/`; оба YAML разбираются, триггер у обоих только `workflow_dispatch`; тело `migrate-d1.yml` совпадает с проверенным (отличается только первая строка-комментарий); `wrangler deploy --dry-run` из файлов комплекта собирается, тестовых маршрутов/флагов (`__sql`, `dev_entry`, `mailCapture=true` и др.) в бандле нет; хэши 0005/0006 прежние; секретов в комплекте не найдено.
**Только анализ (не выполнялось):** реальное содержимое вашего репозитория (считал, что оно равно 3.0-сборке); реальная схема и данные Production D1 (проверял на копии 0001–0004); запуск workflow в настоящем GitHub Actions; реальный Cloudflare, Remote D1, почта, push; Safari/iOS/Firefox/Edge/Android; реальный сайт Pages (из песочницы недоступен); «Disable/Enable workflow» и Environments в интерфейсе GitHub описаны по документации, не нажимались.

## 5. Критерий
Владелец может обновить GitHub Pages по инструкции (этапы 0–3), не затрагивая Production Cloudflare: новый workflow не запускается сам, а миграции и deploy требуют ручного запуска и подтверждения. Это не доказательство полной безопасности системы.
