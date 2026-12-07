# Database: Postgres, Drizzle, roles, row-level security

## Client

```ts
export const sql = postgres(env.DATABASE_URL, {
  max: 10,
  connect_timeout: 2,
  connection: { statement_timeout: 2000, lock_timeout: 1000, idle_in_transaction_session_timeout: 5000 },
  onnotice: () => {},
});
export const db = drizzle(sql, { schema, casing: 'snake_case' });

export type Db = typeof db;
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
```

Set `casing: 'snake_case'` in both `drizzle()` and `drizzle.config.ts`. Schema keys then use
camelCase in TypeScript and snake_case in SQL without repeating column names by hand:

```ts
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema/index.ts',
  out: './drizzle',
  casing: 'snake_case',
});
```

These timeouts suit the small bundled demo. Review them against the workload before adapting
the backend for production. Read and validate request bodies before opening transactions. The
request gate allows at most eight active transactions; the pool retains capacity for maintenance.
Readiness probes use a separately bounded connection and do not join the request queue.

## Schema conventions

- One file per area in `src/db/schema/` (`catalog.ts`, `people.ts`, `journey.ts`), all re-exported
  from `schema/index.ts`; `base.ts` holds shared columns, the role and the sandbox table.
- IDs are `text` with a short prefix (`t3f9a0c1b2d`), made by `newId('t')`. Seed rows use readable
  ids (`t1`, `c-nursing`) so tests and screens can point at them.
- Timestamps: `timestamp({ withTimezone: true })`; dates with no time (`date()`) as `YYYY-MM-DD` strings.
- Lists and small objects: `jsonb().$type<string[]>()`. Anything you filter or join on gets a column.
- Status fields: `text()` checked by a zod enum shared from `src/contract/`, so adding a status is
  not a migration.
- Every demo table spreads `...boxed()` and passes `boxedExtras('<table>')`:

```ts
export const tasks = pgTable(
  'tasks',
  {
    ...boxed(),
    title: text().notNull(),
    done: boolean().notNull().default(false),
    createdAt: createdAt(),
  },
  boxedExtras('tasks'),
);
```

`boxed()` and `boxedExtras()` are in `base.ts` (shown in `demo-mode.md`): `sandbox_id` with its
default and foreign key, the composite primary key, and the policy.

## Migrations

```sh
bun run db:generate --name add-task-notes   # writes apps/api/drizzle/0001_add-task-notes.sql
```

- drizzle-kit compares the schema with `drizzle/meta/` and writes SQL. Commit all of `drizzle/`,
  including `meta/`.
- The API applies pending migrations at boot as the owner role:

```ts
export async function runMigrations() {
  const owner = postgres(env.MIGRATE_URL, { max: 1, onnotice: () => {} });
  const folder = fileURLToPath(new URL('../../drizzle', import.meta.url));
  try {
    await migrate(drizzle(owner), { migrationsFolder: folder });
  } finally {
    await owner.end();
  }
}
```

- Never edit a migration that has run anywhere; add the next one.
- Only one agent runs `drizzle-kit generate`. Two agents generating in parallel produce two
  `0001_*` files with conflicting snapshots. When several agents work at once, they edit the schema
  files; one agent, or you after they finish, then generates once.
- Read the generated SQL before committing: check the policies, defaults and foreign keys.
- Keep the migration history of any shared or deployed database. Regenerating an initial schema
  is limited to an explicitly disposable, unshipped test database. Confirm its identity and the
  existing authorization to discard it before removing its volume; routine updates use migrations.

## Roles

The first initialization of the database volume creates two roles:

| Role | Used by | Can |
| --- | --- | --- |
| `app` (owner, `POSTGRES_USER`) | migrations (`MIGRATE_URL`) | everything; owns the tables, so RLS does not apply to it |
| `app_user` | the running app (`DATABASE_URL`) | select, insert, update, delete; RLS applies |

`docker/db-init.sh`:

```sh
#!/bin/sh
set -e
psql -v ON_ERROR_STOP=1 -v app_password="$APP_DB_PASSWORD" -v owner="$POSTGRES_USER" --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
SELECT format('CREATE ROLE app_user LOGIN PASSWORD %L', :'app_password') \gexec
GRANT USAGE ON SCHEMA public TO app_user;
SELECT format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_user', :'owner') \gexec
SELECT format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO app_user', :'owner') \gexec
SQL
```

- Default privileges cover every table the owner creates later, so migrations need no grants.
- The role name must match in four places: `db-init.sh`, `DATABASE_URL`, `pgRole('app_user').existing()`
  in `base.ts`, and the `TO "app_user"` in the generated policies. Renaming it means regenerating
  the migration.
- Init scripts run only on an empty volume. For an existing database, apply a reviewed role or
  grant change with its administrative connection. Do not recreate its volume to rerun initialization.
- Several products in one Postgres (What-else: `platform` and `parent`): create one database each
  in `db-init.sh` and loop the grants over them; each API gets its own `DATABASE_URL`.

## Row-level security

Drizzle writes the policy and enables RLS from `pgPolicy` (generated SQL):

```sql
ALTER TABLE "tasks" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tasks_sandbox" ON "tasks" AS PERMISSIVE FOR ALL TO "app_user"
  USING (sandbox_id = nullif(current_setting('app.sandbox', true), '')::uuid)
  WITH CHECK (sandbox_id = nullif(current_setting('app.sandbox', true), '')::uuid);
```

Check these conditions when verifying RLS:

- The owner bypasses RLS unless the table has `FORCE ROW LEVEL SECURITY`. That is why the app must
  connect as `app_user`. If a query sees other sandboxes' rows, check the connection role first.
- `set_config('app.sandbox', id, true)` is local to the transaction. Every query must run inside
  the middleware's transaction (`c.var.db`), never on the global `db`, or it sees nothing.
- Once a pooled connection has had the setting set locally,
  `current_setting('app.sandbox', true)` returns `''` (not NULL) after that transaction ends.
  `''::uuid` throws, so a query on a sandboxed table outside the middleware, such as a boot task or
  script, fails with `invalid input syntax for type uuid`. Use `nullif(…, '')::uuid` to return
  NULL: the query then sees no rows, and an insert fails on NOT NULL. This was verified in the
  starter's Docker test; What-else uses the bare cast.
- Foreign-key cascades bypass RLS, so deleting a `sandboxes` row removes all its data in every table.
- `WITH CHECK` stops a request from writing a row into another sandbox even if it passes an explicit
  `sandbox_id`.

## Seeding

Seeds run inside the sandbox transaction and never set `sandbox_id`; the column default fills it:

```ts
export async function seedTasks(tx: Tx, preset: Preset) {
  const done = preset === 'ready' ? new Set(['t1', 't2']) : new Set<string>();
  await tx.insert(tasks).values(SAMPLE.map((t) => ({ ...t, done: done.has(t.id) })));
}
```

Seed data lives in `db/seed/data/*.ts` once it grows (What-else: careers, majors, universities),
split so no file passes 400 lines. Seeds are illustrative: no real names, national IDs, mobiles or
e-mails.

## Inspecting the data

```sh
docker compose exec db psql -U app -d app -c 'select id, preset, seen_at from sandboxes order by seen_at desc limit 5'
```

As the owner you see every sandbox; that is expected.

## Backups on the server

Back up the database the running application actually uses. Before scheduling or taking a
pre-deployment backup, resolve its effective `DATABASE_URL` and the intended `MIGRATE_URL` privately,
including explicit URL overrides. Confirm they refer to the same intended data set even if a
provider uses separate pooled and administrative endpoints. Record only a non-secret source
identity: project/provider instance, database name, endpoint/port, PostgreSQL major version, backup
time and source revision. Never print credentials, complete connection URLs, query parameters or
the full rendered environment. An unused local `db` service is not a backup source for an app using
an external database.

Choose the matching branch:

| Effective database | Backup procedure |
| --- | --- |
| The verified bundled PostgreSQL service | Use its stable Compose project and current container/volume. Run the owner-role dump below. |
| An external PostgreSQL endpoint with logical-backup access | Use a version-compatible PostgreSQL client and a private connection service/password file for that exact endpoint. Run the external dump below. |
| A managed service using provider snapshots or point-in-time recovery | Follow that instance's documented backup/PITR workflow. Verify instance/database coverage, successful backup status, retention and a restoration to a separate instance. Record the provider backup/recovery-point identifier; do not substitute a dump of the local Compose service. |

The backup role must read every application table, including rows hidden from `app_user` by RLS.
Provision any required role/grant changes through a separately reviewed administrative step. Do not
grant new production privileges from the backup job itself. A logical database dump does not preserve
cluster roles or unrelated uploaded files; keep the required role definitions, private configuration
and runtime-file backups through their corresponding protected procedures.
[PostgreSQL pg_dump](https://www.postgresql.org/docs/17/app-pgdump.html)

For either logical-dump branch, have the backup script create a private, uniquely named `.partial`
file inside the approved backup directory (`umask 077`). Select exactly one source branch, fail on
any command error, and only rename the artifact to its final `.dump` name after successful validation.
Never mark a zero-length, partial or failed dump as a completed backup.

**Bundled database:** first compare the actual database name, container ID and mounted data volume
with the source inventory. Use the recorded project explicitly and the deployment's shared settings;
do not run `up` or recreate the database while backing it up. The command below assumes the verified
bundled database/owner are both still named `app`; adapt them to the actual inventory if changed.
Here `backup_tmp` is the private partial-file path created by the backup script:

```sh
docker compose --project-name '<recorded-project>' \
  --project-directory '/opt/<app>/current' --env-file '/opt/<app>/shared/.env' \
  -f '/opt/<app>/current/compose.yaml' -f '/opt/<app>/shared/compose.local.yaml' \
  exec -T db pg_dump --no-password -U app -d app --format=custom > "$backup_tmp"
```

This command is only for the bundled source branch. A successful archive alone does not establish
that the selected source contains the application's retained records.

**External logical backup:** configure a private `pg_service.conf` entry named `app_backup` with the
approved provider endpoint, database, backup role and required TLS settings, and a separate password
file. Restrict both files to the backup operator (`chmod 600`) and follow the provider's direct-connection
requirements for `pg_dump`. Do not put passwords or a credential-bearing URI in command arguments.
Use a client compatible with the server version; the bundled PostgreSQL 17 tools are not a universal
choice for an external server. With those files provisioned, the logical-backup command is:

```sh
PGSERVICEFILE='/opt/<app>/shared/pg_service.conf' \
PGPASSFILE='/opt/<app>/shared/pgpass' PGSERVICE=app_backup \
  pg_dump --no-password --format=custom --file="$backup_tmp"
```

See the PostgreSQL documentation for [connection services](https://www.postgresql.org/docs/17/libpq-pgservice.html)
and [password-file permissions and escaping](https://www.postgresql.org/docs/17/libpq-pgpass.html).

Using that same connection service, a read-only identity check such as
`SELECT current_database(), current_user, inet_server_addr(), inet_server_port();` confirms the actual
connection without exposing its credentials. Compare it to the recorded source and the app's effective
target; a hostname alone may be a proxy or alias. Keep the service/password files out of source archives,
images and chat. For provider-native backups, use the provider's instance identity and verification
instead of these logical-dump commands.

For completed logical dumps, validate the archive with a compatible `pg_restore --list`, then restore
it into a separate empty database with the required roles. Verify representative records, migration
history, ownership, grants and access boundaries against the expected source. Record the restore
result; listing an archive is not a restore test. Provider snapshots/PITR likewise need a separate
restored instance and application/data checks before being treated as a proven recovery path.

Schedule the approved source-specific script nightly and retain 14 days of completed backups unless
the project requires another policy. Monitor failures; do not expire the last usable copy because a
new run failed. Use an off-server or provider-managed copy with appropriate access controls. Replacing
live data requires an explicit recovery decision and a backup of its current state; no deployment
failure triggers an automatic database restore. Demo sandbox data does not require production retention.
