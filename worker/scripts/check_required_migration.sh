#!/usr/bin/env bash
# Fail-closed проверка перед деплоем Worker: нужная миграция из REQUIRED_MIGRATION.txt применена в базе.
# Запуск из каталога worker/ (working-directory workflow). Читает applied.json (результат `wrangler d1 execute ... "SELECT name FROM d1_migrations"`).
# Любая неясность (нет файла, пусто, имени нет в migrations/, нет applied.json, миграция не применена) -> код 1.
set -u
F="${REQUIRED_FILE:-REQUIRED_MIGRATION.txt}"; A="${APPLIED_JSON:-applied.json}"; MD="${MIGRATIONS_DIR:-migrations}"
[ -f "$F" ] || { echo "::error::нет файла $F (в архиве он лежит как proposals/REQUIRED_MIGRATION.txt; установите его как worker/REQUIRED_MIGRATION.txt, см. proposals/INSTALL_MAP.md)"; exit 1; }
REQ=$(tr -d '\r' < "$F" | grep -v '^[[:space:]]*#' | grep -v '^[[:space:]]*$' | head -1 | tr -d '[:space:]')
[ -n "$REQ" ] || { echo "::error::$F пуст"; exit 1; }
[[ "$REQ" =~ ^[0-9]{4}_[A-Za-z0-9_]+\.sql$ ]] || { echo "::error::недопустимое имя миграции в $F"; exit 1; }
[ -f "$MD/$REQ" ] || { echo "::error::миграции $REQ нет в $MD/ — файл REQUIRED_MIGRATION.txt не соответствует репозиторию"; exit 1; }
[ -s "$A" ] || { echo "::error::нет результата запроса списка применённых миграций ($A)"; exit 1; }
node -e "
const fs=require('fs');let j;try{j=JSON.parse(fs.readFileSync(process.argv[1],'utf8'))}catch(e){console.error('::error::applied.json не разобран');process.exit(1)}
const r=j&&j[0]&&j[0].results;if(!Array.isArray(r)){console.error('::error::неожиданный формат applied.json');process.exit(1)}
if(!r.map(x=>x.name).includes(process.argv[2])){console.error('::error::в Production D1 не применена '+process.argv[2]+'. Сначала migrate-d1.yml');process.exit(1)}
console.log('схема ок:',process.argv[2],'применена')" "$A" "$REQ"
