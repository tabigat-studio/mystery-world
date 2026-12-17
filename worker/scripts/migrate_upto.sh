#!/usr/bin/env bash
# Применяет миграции ТОЛЬКО до указанного номера включительно (выбранный префикс 0005, 0006, 0007 ...).
# Работает штатным `wrangler d1 migrations apply`: файлы выше порога в команду не попадают (временный каталог).
# Использование:  CONFIG=wrangler.toml bash scripts/migrate_upto.sh 0005 mystery-world-db --local --persist-to .wrangler-test
#                 (для --remote CONFIG должен содержать настоящий database_id; этим скриптом remote в Stage 1.3.1 НЕ запускался)
set -eu
UPTO="${1:?укажите номер миграции, например 0005}"; DB="${2:?имя базы}"; shift 2
[[ "$UPTO" =~ ^[0-9]{4}$ ]] || { echo "UPTO должен быть 4 цифры"; exit 2; }
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd); cd "$HERE"
SRC=$(grep -E '^migrations_dir' "${CONFIG:-wrangler.toml}" | head -1 | sed -E 's/.*"(.*)".*/\1/'); SRC=${SRC:-migrations}
TMP=$(mktemp -d "$HERE/.mig-upto.XXXXXX"); trap 'rm -rf "$TMP" "$HERE/.mig-upto-cfg.toml"' EXIT
n=0; for f in "$SRC"/[0-9][0-9][0-9][0-9]_*.sql; do b=$(basename "$f"); if [ $((10#${b:0:4})) -le $((10#$UPTO)) ]; then cp "$f" "$TMP/"; n=$((n+1)); fi; done
echo "К применению допустимы $n файл(ов) до $UPTO включительно: $(ls "$TMP" | tr '\n' ' ')"
sed -E "s#^migrations_dir = .*#migrations_dir = \"${TMP#$HERE/}\"#" "${CONFIG:-wrangler.toml}" > "$HERE/.mig-upto-cfg.toml"
npx wrangler d1 migrations apply "$DB" "$@" -c "$HERE/.mig-upto-cfg.toml"
