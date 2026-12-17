# Mystery World 3.0.1 — список файлов комплекта (пути от корня репозитория)

## ЗАМЕНИТЬ (файл уже есть в репозитории)
| Файл | Что изменилось |
|---|---|
| `.github/workflows/deploy-worker.yml` | Старый: запуск по push + `d1 create` + `migrations apply --remote` + deploy. Новый: только ручной запуск, без миграций, production только с подтверждением |
| `index.html` | клиент 3.0.1 |
| `sw.js` | Service Worker 3.0.1 (кэш `mw-core-3.0.1-…`, автообновление с 3.0) |
| `manifest.webmanifest` | манифест 3.0.1 |
| `worker/src/index.js` | маршруты аккаунтов/синхронизации, CORS с PUT |
| `worker/src/push.js` | правки push |
| `worker/src/room.js` | правки комнат |
| `worker/wrangler.toml` | без реального id базы (`REPLACE_WITH_DATABASE_ID`), блок `[env.staging]` |

## ДОБАВИТЬ (новых файлов в репозитории нет)
- `.github/workflows/migrate-d1.yml`
- `worker/src/accounts.js`, `admin.js`, `mail.js`, `progress.js`, `sec.js`, `devhooks.js` (devhooks.js нужен: его импортируют mail.js и push.js; сам по себе ничего не включает)
- `worker/migrations/0005_accounts.sql`, `0006_promote_owner.sql`, `0007_senior_moderator.sql`, `0008_progress_sync.sql`
- `worker/rollback/0007_rollback.sql`, `0008_rollback.sql`
- `worker/scripts/check_required_migration.sh`, `migrate_upto.sh`
- `worker/REQUIRED_MIGRATION.txt` (содержит `0008_progress_sync.sql`)
- `worker/.dev.vars.example` (только тестовые значения, без секретов)
- `docs/mw301/*.md` (документация, в отдельной папке — существующие README не затрагиваются)

## ОСТАВИТЬ БЕЗ ИЗМЕНЕНИЙ (не загружать, не удалять)
- `icon-180.png`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `.nojekyll`
- `music/` (ваши MP3; в комплекте их нет)
- `worker/package.json`, `worker/src/ai.js`, `geo.js`, `questions.js`
- `worker/migrations/0001…0004` (не трогать никогда)
- `worker/gen-vapid.mjs`, старые тесты `worker/test*.mjs`
- `README.md`, `README.ru.md`, `CHANGELOG.md`, `DEPLOY_3.0.md`, `SETUP_SERVER.md`, `TECH_REPORT*.md`
- Секреты Cloudflare и GitHub

## НЕ ВХОДИТ В КОМПЛЕКТ (намеренно)
`worker/src/dev_entry.js` (только для локальных тестов), `.dev.vars`, `.wrangler*`, `node_modules`, SQLite, логи, тесты, `proposals/`, `orig/`.

## Файл в корне `deploy-worker.yml` (старая копия)
Лежит вне `.github/workflows/`, GitHub его НЕ запускает. Если он есть в репозитории — удалите (кнопка корзины в веб-интерфейсе), чтобы не путать; удаление безопасно.

## Дополнение 17.12
- `worker/wrangler.toml`: в `VAPID_PUBLIC` вписан реальный открытый ключ из Cloudflare (иначе деплой затёр бы его пустым значением).
- Миграции 0005–0008 УЖЕ применены к реальной D1 (владелец одобрил); кнопку «Migrate D1» не нажимать. Файлы миграций в репозиторий всё равно нужны (проверка перед деплоем ищет `0008_progress_sync.sql`).
- В репозитории уже стоит защищённый `deploy-worker.yml` (ручной, с фразой DEPLOY PRODUCTION) — подходит; `migrate-d1.yml` по желанию.
