# App

## Run the app

After the initial setup, open Docker Desktop and wait until it is ready, then visit http://localhost:8800.
You can enable launch at login in Docker Desktop settings. If demo sharing is enabled, use the HTTPS
link in the demo bar. If the app fails, inspect its status and logs. Avoid restarting Docker itself,
as that could interrupt other projects.

## First setup

From the repository root, copy `.env.example` to `.env`. Set a unique, stable
`COMPOSE_PROJECT_NAME`, for example `acme-demo-a1b2`. Use different names and host ports for separate
projects. Keep this name unchanged on updates. For an existing installation using `app_db`, set
`COMPOSE_PROJECT_NAME=app` to preserve its database; do not delete or rename the volume.

```sh
bun install --frozen-lockfile
bun run check
bun run build
docker compose config --quiet
docker compose up -d --build
```

Compose runs PostgreSQL and the Hono app serving the React build. The public tunnel is disabled
by default. Ports bind to host loopback only. `.env` is private; do not commit or print its secrets.

| What | Default |
| --- | --- |
| App | http://localhost:8800 (`APP_PORT`) |
| PostgreSQL from the host | `127.0.0.1:5450` (`DB_HOST`, `DB_PORT`) |
| API during Bun development | http://127.0.0.1:8801 (`HOST`, `PORT`) |
| Web during development | http://localhost:5301, proxying `/api` to port 8801 |
| Logs | `docker compose logs --tail 100 app` |
| Liveness / database readiness | `/api/health` / `/api/ready` |

The root `.env` is the shared configuration. The API constructs encoded connection URLs from
`DB_HOST`, `DB_PORT`, `DB_PASSWORD` and `APP_DB_PASSWORD`. Compose supplies its internal database
address `db:5432`. Explicit `DATABASE_URL` and `MIGRATE_URL` take precedence; configure both for an
external database and verify reachability from the runtime. A `localhost` URL for host development
will not reach the host from a container. Existing database passwords are not changed by editing
`.env`; rotate those roles deliberately without deleting their data.

The app connects as `app_user`; migrations use the owner `app`. Keep those roles distinct.
The example configuration also records body, timeout, rate, concurrency and demo-storage limits.
`COOKIE_SECURE` accepts only `true` or `false`. HTTPS sharing requires `true`.

## Developing with Bun

The API and Drizzle scripts use `scripts/run-with-env.ts` to load the root `.env`, including when
launched with `--cwd apps/api`. Root and API `bunfig.toml` disable Bun's automatic dotenv loading;
`.env.local`, mode-specific files and API workspace dotenv files are not merged. Exported shell
settings, including empty values, take precedence. Docker supplies the container's environment directly.

Use literal `NAME=value` assignments in the shared file. Single-quote passwords containing `$`, `#`,
spaces or double quotes. Inside single quotes, `\'` represents an apostrophe; other backslashes stay
literal. For example, `APP_DB_PASSWORD='example$part#%"\'tail'` demonstrates the syntax using a fake
password. Unquoted values support comments after whitespace and `#`; double quotes support `\n`,
`\r`, `\t`, `\\` and `\"`. Interpolation (`$NAME` or `${NAME}` outside single quotes) and unsupported
escapes stop the launcher with a line-numbered error that omits the value. Export computed settings
from the shell, or record their reviewed literal values. Do not silently rewrite or rotate existing
credentials. This literal format keeps ordinary password characters consistent with Compose.

```sh
bun run dev:db
bun run dev:api
bun run dev:web
```

Run the API and web in separate terminals. If the API's `PORT` changes, update the Vite proxy to
match it. With Docker unavailable, use an existing local or managed PostgreSQL instance with the
required roles and supply its connection settings; these commands do not provision that external database.

## Sharing an authorized demo

```sh
COOKIE_SECURE=true TUNNEL_METRICS=http://tunnel:2000 docker compose --profile share up -d --build
```

Keep these settings in `.env` while sharing. Use the HTTPS share URL for the session. The quick
tunnel address changes when its container restarts. To stop sharing, remove only this project's
tunnel with `docker compose --profile share rm -sf tunnel`, clear `TUNNEL_METRICS` and an unused
`PUBLIC_URL`, set `COOKIE_SECURE=false` only if returning to local HTTP, then recreate the app.

## Throwaway Compose tests

Create a separate `.env.test-local`. Choose a unique project name, verify the example ports are
unused, and replace the name placeholder below. Use synthetic credentials and only the base Compose
file, with no production runtime mounts or overrides:

```dotenv
COMPOSE_PROJECT_NAME=<unique-test-name>
DB_PORT=55493
APP_PORT=8893
DB_PASSWORD=disposable-owner-fixture
APP_DB_PASSWORD=disposable-app-fixture
DB_INIT_PATH=
DATABASE_URL=
MIGRATE_URL=
PUBLIC_URL=
TUNNEL_METRICS=
COOKIE_SECURE=false
API_RATE_PER_MINUTE=60000
DEMO_CREATE_PER_MINUTE=60000
DEMO_WRITE_PER_MINUTE=60000
DEMO_RESET_PER_MINUTE=60000
```

The higher rates belong only in `.env.test-local`; they let the browser regression suite repeat
actions without exhausting the public demo's ordinary burst limits. Do not change the application
defaults or a production environment for these tests. Keep this file outside Git.

This wrapper ignores inherited production settings and pins all paths. Verify the `default` Docker
context is the intended test daemon; explicitly select a different authorized context if needed.

```sh
candidate_dir=$(pwd -P)
candidate_env="$candidate_dir/.env.test-local"
candidate_context=default
candidate_compose() {
  env -i PATH="$PATH" HOME="$HOME" docker --context "$candidate_context" compose \
    --project-directory "$candidate_dir" --env-file "$candidate_env" \
    -f "$candidate_dir/compose.yaml" "$@"
}
candidate_compose config --quiet
candidate_compose up -d --build
# Leave this isolated app running until the browser tests below have finished.
```

Before startup or cleanup, confirm the resolved project, private volume and mount paths using a
JSON filter that omits environment values; never print the full secret-bearing configuration.
Keep using the wrapper in the same shell throughout the test, including cleanup.

## Verification

```sh
bun run check
bun run test
bun run build
```

`check` enforces readable source targets, source length, English comment policy for Arabic text
in parsed JS/TS comments, and TypeScript checks. The comment scan uses the project's installed
TypeScript parser and leaves localized strings and test data intact. Required license notices
remain verbatim; directive explanations must be English. Other comment style suggestions are
advisory. Review comment language in CSS, HTML, SQL, shell, and configuration files manually.
`test` runs the
local regression suite; Compose configuration checks report a skip if its CLI is unavailable and
never start services.

For isolated HTTP/database regressions, keep the local Docker engine running and confirm its selected
context is an authorized local daemon. The launcher creates a uniquely named disposable PostgreSQL
container/database, initializes both roles, selects a free loopback port, runs the tests, and removes
only its own container and volume on completion or a handled interruption:

```sh
bun run test:security
bun run test:integration:local
```

`test:security` runs the reader/limiter unit tests; `test:integration:local` handles database setup and
cleanup through `scripts/test-integration.ts`. It requires Docker and access to the pinned PostgreSQL
image. It does not use the application's existing database.
The launcher pins the configured Docker context and rejects remote endpoints. To select another
local context explicitly, set `LAYRI_TEST_DOCKER_CONTEXT`, for example `desktop-linux` on Docker Desktop.

For an already-provisioned disposable database, the advanced command is `bun run test:integration`.
Set `SECURITY_TEST_DATABASE_URL` for `app_user` and `SECURITY_TEST_MIGRATE_URL` for owner `app`; both
must identify the same owned test database named `layri_security_<unique-suffix>`. Initialize the
roles with the bundled database-init procedure first. This suite applies migrations and truncates
its test tables. Missing URLs or a different database-name prefix fail immediately. Prefer the local
launcher unless managing that separate test database is intentional.

For browser regressions, first start the built isolated app with the **Throwaway Compose tests**
wrapper above. The suite writes and resets illustrative records. Point it only at that disposable
loopback app, never an existing local application, public demo or production URL. Keep the app running
through this sequence; the example URL matches `APP_PORT=8893` above:

```sh
# One-time setup for Playwright's managed Chromium.
bunx --bun playwright install chromium
browser_status=0
if curl --fail --connect-timeout 2 --max-time 5 --retry 30 --retry-delay 1 --retry-all-errors --retry-max-time 120 http://127.0.0.1:8893/api/ready; then
  LAYRI_TEST_URL=http://127.0.0.1:8893 bun run test:browser || browser_status=$?
else
  browser_status=1
fi
# Cleanup happens after the browser run, including when an assertion fails.
candidate_compose down -v --rmi local
test "$browser_status" -eq 0
```

Alternatively, use an already-installed compatible Chromium/Chrome by setting `LAYRI_CHROME_PATH`
to its absolute executable path before the browser command; the managed-browser install is then
unnecessary. For example, `export LAYRI_CHROME_PATH='/absolute/path/to/chrome'`. The suite requires
`LAYRI_TEST_URL`, rejects non-loopback hostnames, and uses the browser configuration in
`tests/browser/playwright.config.ts`. Confirm the selected loopback port belongs to the isolated app;
the hostname check cannot distinguish two local applications. If setup or readiness fails, inspect
that candidate's logs and clean up only its project; do not proceed against another server.

Check readiness and complete the main task at desktop and phone widths, including invalid input,
errors, refresh, keyboard access and reset. A build or liveness response alone does not verify storage.
See [architecture](architecture.md) and [open decisions](checklist.md) before extending the app.

## Changing the database

1. Add or edit a schema file in `apps/api/src/db/schema/` and export it from `schema/index.ts`.
2. Run `bun run db:generate --name <what-changed>` and review the generated SQL and metadata.
3. Test against fresh and representative existing data before rebuilding the deployed app.

The API applies migrations at boot. Never edit an already-applied migration or run generators in
parallel. Preserve the recorded history. Before a production migration, verify backup and restore
procedures; rolling back application code does not roll back database changes.

## Dependencies and delivery

Use the committed `bun.lock` with `bun install --frozen-lockfile`. After changing a package manifest,
run `bun install`, review and commit the lockfile. The configured release-age policy applies during
resolution; exact pins still need a security and compatibility review when upgraded.

Deploy committed code into a new release directory, with a stable Compose project name and shared
configuration/runtime data outside release directories. Preserve the existing database volume.
Validate the release in isolation before replacing the live app. Do not synchronize source with a
recursive deletion flag, and do not automatically reverse database migrations after a failed release.
