#!/usr/bin/env bash
# Restores a backup into an EMPTY database made with scripts/create-db.sh. It never overwrites pictures or tables that exist.
# BACKUP_KEY=… DATABASE_ADMIN_URL=postgres://postgres:…@host/kolshi_new DATA_DIR=./data-new scripts/restore.sh file.tar.enc
set -euo pipefail; : "${BACKUP_KEY:?}" "${DATABASE_ADMIN_URL:?}" "${DATA_DIR:?}"; export BACKUP_KEY
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT; umask 077
openssl enc -d -aes-256-cbc -pbkdf2 -iter 300000 -pass env:BACKUP_KEY -in "${1:?backup file}" | tar -C "$tmp" -x
pg_restore --exit-on-error --single-transaction --dbname="$DATABASE_ADMIN_URL" "$tmp/db.dump"
mkdir -p "$DATA_DIR/media"; cp -rn "$tmp/media/." "$DATA_DIR/media/"
echo "Restored."
