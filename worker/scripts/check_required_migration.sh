#!/usr/bin/env bash
# Fail-closed: refuse Worker deployment unless the declared D1 migration exists and is already applied.
set -euo pipefail
F="${REQUIRED_FILE:-REQUIRED_MIGRATION.txt}"
A="${APPLIED_JSON:-applied.json}"
MD="${MIGRATIONS_DIR:-migrations}"
[ -f "$F" ] || { echo "::error::Missing $F"; exit 1; }
REQ=$(tr -d '\r' < "$F" | grep -v '^[[:space:]]*#' | grep -v '^[[:space:]]*$' | head -1 | tr -d '[:space:]')
[ -n "$REQ" ] || { echo "::error::$F is empty"; exit 1; }
[[ "$REQ" =~ ^[0-9]{4}_[A-Za-z0-9_]+\.sql$ ]] || { echo "::error::Invalid migration name"; exit 1; }
[ -f "$MD/$REQ" ] || { echo "::error::Migration $REQ not present under $MD"; exit 1; }
[ -s "$A" ] || { echo "::error::Missing applied migrations result $A"; exit 1; }
node -e '
const fs=require("fs");
let j;
try { j=JSON.parse(fs.readFileSync(process.argv[1],"utf8")); } catch { console.error("::error::Invalid applied.json"); process.exit(1); }
const rows=j && j[0] && j[0].results;
if (!Array.isArray(rows)) { console.error("::error::Unexpected D1 query format"); process.exit(1); }
if (!rows.some(x=>x.name===process.argv[2])) { console.error("::error::Required migration not applied: "+process.argv[2]); process.exit(1); }
console.log("Schema verified:",process.argv[2]);
' "$A" "$REQ"
