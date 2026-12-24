#!/bin/bash
# Corre las pruebas SQL contra un Postgres local (nunca contra Supabase).
#
#   bash supabase/tests/run.sh
#
# Crea una base nueva, aplica _stub.sql y todas las migraciones en orden,
# vuelve a aplicar la más nueva (debe ser idempotente) y corre cada
# supabase/tests/*_test.sql. Imprime la línea "…: OK" de cada prueba o el error.
# Conexión: PGHOST (default /tmp/pg), PGPORT (54329), PGUSER (postgres).
set -u

cd "$(dirname "$0")/../.." || exit 1

export PGHOST="${PGHOST:-/tmp/pg}"
export PGPORT="${PGPORT:-54329}"
export PGUSER="${PGUSER:-postgres}"
export PGOPTIONS="${PGOPTIONS:--c client_min_messages=warning}"
DB="${TEST_DB:-aibgt_sql_test}"
PSQL=(psql -X -q -v ON_ERROR_STOP=1)
ERR="$(mktemp)"
trap 'rm -f "$ERR"' EXIT

fail=0

if ! "${PSQL[@]}" -d postgres -c "drop database if exists $DB" -c "create database $DB" >/dev/null 2>"$ERR"; then
  echo "FAILED creating database $DB"
  cat "$ERR"
  exit 1
fi

apply() {
  if ! "${PSQL[@]}" -d "$DB" -f "$1" >/dev/null 2>"$ERR"; then
    echo "FAILED $1"
    grep -E "ERROR|DETAIL|CONTEXT" "$ERR"
    exit 1
  fi
}

apply supabase/tests/_stub.sql
for f in supabase/migrations/*.sql; do
  apply "$f"
done

newest="$(ls supabase/migrations/*.sql | sort | tail -n 1)"
apply "$newest"
echo "re-apply ok: $(basename "$newest")"

for t in supabase/tests/*_test.sql; do
  out="$("${PSQL[@]}" -At -d "$DB" -f "$t" 2>"$ERR")"
  status=$?
  ok="$(printf '%s\n' "$out" | grep -E ': OK$')"
  if [ $status -eq 0 ] && [ -n "$ok" ]; then
    echo "$ok"
  else
    echo "FAILED $(basename "$t" .sql)"
    grep -E "ERROR|DETAIL|CONTEXT" "$ERR" || cat "$ERR"
    fail=1
  fi
done

exit $fail
