#!/usr/bin/env bash
# Veritabanı testleri: geçici bir yerel Postgres kümesinde migration'ları ve supabase/tests/*.test.sql dosyalarını çalıştırır.
# Gerekli: PostgreSQL ikilileri (initdb, pg_ctl, psql). PATH'te değilse PG_BIN ile verin:
#   PG_BIN="/c/Program Files/PostgreSQL/18/bin" bash scripts/test-db.sh
# supabase/tests/before_<migration>.sql varsa o migration'dan hemen önce çalışır.
set -euo pipefail
cd "$(dirname "$0")/.."

bin() { if [ -n "${PG_BIN:-}" ]; then echo "$PG_BIN/$1"; else command -v "$1"; fi; }
INITDB=$(bin initdb); PG_CTL=$(bin pg_ctl); PSQL=$(bin psql)
PORT=${PG_TEST_PORT:-55432}
DATA=$(mktemp -d)/data
export PGCLIENTENCODING=UTF8

"$INITDB" -D "$DATA" -U postgres -A trust -E UTF8 --locale=C >/dev/null
"$PG_CTL" -D "$DATA" -o "-p $PORT" -l "$DATA.log" -w start >/dev/null
trap '"$PG_CTL" -D "$DATA" -w stop >/dev/null; rm -rf "$(dirname "$DATA")"' EXIT

run() { "$PSQL" -X -q -v ON_ERROR_STOP=1 -h localhost -p "$PORT" -U postgres -d postgres -f "$1" >/dev/null; }

for test in supabase/tests/*.test.sql; do
  "$PSQL" -X -q -h localhost -p "$PORT" -U postgres -d postgres -c "drop owned by anon, authenticated, service_role cascade" >/dev/null 2>&1 || true
  PGOPTIONS="-c client_min_messages=warning" "$PSQL" -X -q -h localhost -p "$PORT" -U postgres -d postgres -c "drop schema if exists public, auth, extensions, cron cascade; drop role if exists anon, authenticated, service_role; create schema public;" >/dev/null
  run supabase/tests/supabase_stub.sql
  for migration in supabase/migrations/*.sql; do
    name=$(basename "$migration" .sql)
    [ -f "supabase/tests/before_$name.sql" ] && run "supabase/tests/before_$name.sql"
    run "$migration"
  done
  "$PSQL" -X -q -v ON_ERROR_STOP=1 -h localhost -p "$PORT" -U postgres -d postgres -f "$test" | grep -v '^$' || { echo "BAŞARISIZ: $test"; exit 1; }
done
