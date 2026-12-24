#!/usr/bin/env bash
# Restore verification for a SpendDesk PostgreSQL custom-format backup.
#
# This script is intentionally destructive only to a separately provisioned,
# empty verification database. It refuses to run until the operator supplies
# explicit target-identifying safety controls.

set -Eeuo pipefail
umask 077

usage() {
  cat <<'EOF'
Usage:
  SPENDDESK_BACKUP_FILE='/secure/path/spenddesk-postgres-....dump' \
  SPENDDESK_RESTORE_DATABASE_URL='postgresql://...' \
  SPENDDESK_RESTORE_EXPECTED_DATABASE='spenddesk_restore_verify' \
  SPENDDESK_RESTORE_ALLOWED_HOST='localhost' \
  SPENDDESK_RESTORE_CONFIRM='RESTORE_TO_ISOLATED_DATABASE' \
  ./scripts/verify-supabase-backup-restore.sh

The target must be a dedicated, empty, isolated verification database. This
script checks it has no user tables before restoring. It never uses --clean,
never drops a database, and never prints either connection string.
EOF
}

fail() {
  printf 'RESTORE VERIFICATION FAILED: %s\n' "$1" >&2
  exit 1
}

if [[ "${1:-}" == "--help" || "${1:-}" == "-h" ]]; then
  usage
  exit 0
fi

for required in SPENDDESK_BACKUP_FILE SPENDDESK_RESTORE_DATABASE_URL SPENDDESK_RESTORE_EXPECTED_DATABASE SPENDDESK_RESTORE_ALLOWED_HOST SPENDDESK_RESTORE_CONFIRM; do
  [[ -n "${!required:-}" ]] || fail "$required is required."
done
[[ "$SPENDDESK_RESTORE_CONFIRM" == 'RESTORE_TO_ISOLATED_DATABASE' ]] || fail 'Set SPENDDESK_RESTORE_CONFIRM exactly to RESTORE_TO_ISOLATED_DATABASE.'
[[ -f "$SPENDDESK_BACKUP_FILE" ]] || fail 'SPENDDESK_BACKUP_FILE does not exist.'
[[ -s "$SPENDDESK_BACKUP_FILE" ]] || fail 'SPENDDESK_BACKUP_FILE is empty.'

command -v pg_restore >/dev/null 2>&1 || fail 'pg_restore is required. Install PostgreSQL client tools first.'
command -v psql >/dev/null 2>&1 || fail 'psql is required. Install PostgreSQL client tools first.'

if ! pg_restore --list "$SPENDDESK_BACKUP_FILE" >/dev/null; then
  fail 'The backup archive is not readable by pg_restore.'
fi

# Read target identity without echoing its URL. This is a read-only preflight.
target_identity="$(psql "$SPENDDESK_RESTORE_DATABASE_URL" -X -v ON_ERROR_STOP=1 -Atqc "select current_database() || '|' || coalesce(inet_server_addr()::text, '')")" \
  || fail 'Unable to query the restore target.'
target_database="${target_identity%%|*}"
target_host="${target_identity#*|}"

[[ "$target_database" == "$SPENDDESK_RESTORE_EXPECTED_DATABASE" ]] || fail 'Restore target database does not match SPENDDESK_RESTORE_EXPECTED_DATABASE.'
[[ "$target_host" == "$SPENDDESK_RESTORE_ALLOWED_HOST" ]] || fail 'Restore target host does not match SPENDDESK_RESTORE_ALLOWED_HOST.'

# A restore verification must never overwrite an existing application database.
user_table_count="$(psql "$SPENDDESK_RESTORE_DATABASE_URL" -X -v ON_ERROR_STOP=1 -Atqc "select count(*) from pg_catalog.pg_tables where schemaname not in ('pg_catalog', 'information_schema')")" \
  || fail 'Unable to inspect the restore target.'
[[ "$user_table_count" == '0' ]] || fail 'Restore target contains user tables; refuse to overwrite it.'

if ! pg_restore \
  --exit-on-error \
  --single-transaction \
  --no-owner \
  --no-privileges \
  --dbname="$SPENDDESK_RESTORE_DATABASE_URL" \
  "$SPENDDESK_BACKUP_FILE"; then
  fail 'pg_restore returned a non-zero status. The single transaction was rolled back where supported.'
fi

restored_public_tables="$(psql "$SPENDDESK_RESTORE_DATABASE_URL" -X -v ON_ERROR_STOP=1 -Atqc "select count(*) from pg_catalog.pg_tables where schemaname = 'public'")" \
  || fail 'Restore completed but public-table verification failed.'
[[ "$restored_public_tables" -gt 0 ]] || fail 'Restore completed but no public tables were found.'

printf 'RESTORE VERIFICATION SUCCEEDED\n'
printf 'Verified isolated database: %s\n' "$target_database"
printf 'Verified host: %s\n' "$target_host"
printf 'Restored public tables: %s\n' "$restored_public_tables"
printf 'Record post-restore schema, RLS policy, function, trigger and row-count checks in the operations evidence log.\n'
