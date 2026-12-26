#!/usr/bin/env bash
# One encrypted backup file: the whole database and all pictures. Keep copies on another machine.
# BACKUP_KEY=… DATABASE_ADMIN_URL=postgres://postgres:…@host/kolshi DATA_DIR=./data scripts/backup.sh /path/backups
# The database address must be the superuser's: the app's own logins cannot see across businesses, on purpose.
set -euo pipefail; : "${BACKUP_KEY:?}" "${DATABASE_ADMIN_URL:?}"; export BACKUP_KEY
out="${1:?where to save}/kolshi-$(date -u +%Y%m%d-%H%M%S).tar.enc"; tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT; umask 077
pg_dump --format=custom --file="$tmp/db.dump" "$DATABASE_ADMIN_URL"
mkdir -p "$tmp/media"; [ -d "${DATA_DIR:-./data}/media" ] && cp -r "${DATA_DIR:-./data}/media/." "$tmp/media/"
tar -C "$tmp" -c db.dump media | openssl enc -aes-256-cbc -pbkdf2 -iter 300000 -salt -pass env:BACKUP_KEY -out "$out"
echo "$out"
