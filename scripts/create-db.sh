#!/usr/bin/env bash
# Creates the three database logins and the database. Run once, as a PostgreSQL superuser.
# Usage: OWNER_PW=… APP_PW=… AUTH_PW=… DB=kolshi scripts/create-db.sh
set -euo pipefail
: "${OWNER_PW:?}" "${APP_PW:?}" "${AUTH_PW:?}"; DB="${DB:-kolshi}"
psql -v ON_ERROR_STOP=1 -v o="$OWNER_PW" -v a="$APP_PW" -v u="$AUTH_PW" -v db="$DB" postgres <<'SQL'
select format('create role %I login nosuperuser nobypassrls nocreatedb nocreaterole', r)
  from unnest(array['kolshi_owner','kolshi_app','kolshi_auth']) r
 where not exists (select 1 from pg_roles where rolname = r) \gexec
alter role kolshi_owner password :'o';
alter role kolshi_app password :'a';
alter role kolshi_auth password :'u';
create database :"db" owner kolshi_owner;
\c :"db"
alter schema public owner to kolshi_owner;
revoke all on database :"db" from public;
grant connect on database :"db" to kolshi_app, kolshi_auth;
create extension if not exists citext;
SQL
