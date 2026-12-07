#!/bin/sh
# Creates the restricted role the app connects as, so row-level security applies to it.
set -e
psql -v ON_ERROR_STOP=1 -v app_password="$APP_DB_PASSWORD" -v owner="$POSTGRES_USER" --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
SELECT format('CREATE ROLE app_user LOGIN PASSWORD %L', :'app_password') \gexec
GRANT USAGE ON SCHEMA public TO app_user;
SELECT format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_user', :'owner') \gexec
SELECT format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO app_user', :'owner') \gexec
SQL
