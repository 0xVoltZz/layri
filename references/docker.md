# Docker recipe for the bundled starter

The source of truth is [compose.yaml](../assets/starter/compose.yaml), the
[Dockerfile](../assets/starter/Dockerfile), and [.env.example](../assets/starter/.env.example).
Use [Architecture and delivery](architecture.md) for other builds or a Bun-only deployment.

## Configure one project

Copy `.env.example` to `.env` before the first run. The agent chooses a unique, stable
`COMPOSE_PROJECT_NAME`, such as `acme-demo-a1b2`, and records it in that file. Keep it unchanged
for subsequent builds and deploys. Use a different name for a separate project or throwaway test.
An empty name fails before Compose creates resources; changing host ports alone does not isolate stacks.

For an existing installation whose project was `app`, set `COMPOSE_PROJECT_NAME=app`. This keeps
its `app_db` volume. Inspect that project's container labels and mounts before changing anything.
Do not rename its project or volume as part of this update, and never recreate a database to fix
configuration. If multiple old apps already shared a volume, establish data ownership before any split.

The root `.env` supplies both Compose and the documented Bun development scripts:

- `DB_HOST`, `DB_PORT`, `DB_PASSWORD`, and `APP_DB_PASSWORD` configure host-side database access.
  Compose publishes PostgreSQL on `127.0.0.1:${DB_PORT}` and supplies `db:5432` inside the app container.
- The API constructs encoded PostgreSQL URLs, so special characters in passwords remain valid.
  Explicit `DATABASE_URL` and `MIGRATE_URL` take precedence. For an external database, supply both
  connection roles and verify the addresses from the actual runtime. A host-only `localhost` URL
  does not reach that host from the container.
- `APP_PORT` is the published app port. `HOST=127.0.0.1` and `PORT=8801` are for direct Bun development;
  Compose supplies `HOST=0.0.0.0`, `PORT=3000` within the container.
- Local HTTP uses `COOKIE_SECURE=false`. Any HTTPS `PUBLIC_URL` or configured `TUNNEL_METRICS`
  requires `COOKIE_SECURE=true`; startup rejects an inconsistent setting. Use the HTTPS URL for
  the session while sharing, because secure cookies do not travel over ordinary HTTP.
- The request, timeout, concurrency, and demo-storage bounds are documented in `.env.example`.
  Transactions are limited to 8, leaving pool capacity for administration. The task cap includes seeds
  and must be at least 3. Set non-default production passwords in the server's private `.env`.

The shared file uses literal `NAME=value` assignments. Single-quote passwords containing `$`, `#`,
spaces or double quotes; inside single quotes, `\'` represents an apostrophe and other backslashes
stay literal. For example, `APP_DB_PASSWORD='example$part#%"\'tail'` is a synthetic syntax example,
not a password to reuse. Unquoted values support a whitespace-prefixed `#` comment; double quotes
support `\n`, `\r`, `\t`, `\\` and `\"`. The Bun launcher rejects interpolation such as `$NAME`
or `${NAME}` outside single quotes instead of silently changing it. Export computed values from
the shell, or write their intended literal values after reviewing the existing configuration.
Do not rewrite or rotate existing database credentials to resolve a parsing error.

Root and API `bunfig.toml` disable Bun's automatic dotenv loading. The packaged API and Drizzle
scripts use `scripts/run-with-env.ts` to load only the root `.env`; `.env.local`, mode files and API
workspace dotenv files are not merged. This prevents a parent `bun run` from expanding a secret
before the launcher sees it. Explicit shell environment values, including empty values, override
the file. Keep `.env` out of Git and images. Do not print rendered Compose configuration containing
secrets; validate it with `docker compose config --quiet`. See [Bun dotenv controls](https://bun.com/docs/runtime/environment-variables#disabling-automatic-env-loading).

## Build and run

```sh
bun install --frozen-lockfile
bun run check
bun run build
docker compose config --quiet
docker compose up -d --build
docker compose ps
docker compose logs --tail 100 app
```

The image installs the recorded lockfile with `bunfig.toml`, checks the source and types, and builds
the web frontend. The non-root Bun process serves the API and that bundle. Add each new workspace's
`package.json` to the Dockerfile before the install step, then refresh and commit the lockfile.
Keep the pinned runtime and dependency versions until an upgrade has its own compatibility checks.

Database health gates startup. `/api/health` is process liveness; `/api/ready` is database readiness
and drives the app healthcheck and tunnel dependency. Check both plus a real application request.
A successful web build or liveness response alone does not prove the database works.

`docker/db-init.sh` initializes roles only for an empty volume. Changing passwords in `.env` does
not rotate passwords in an existing database; coordinate a role-password update instead of deleting
the volume. Migrations use the owner role; requests use the restricted role.

## Share an authorized demo

```sh
COOKIE_SECURE=true TUNNEL_METRICS=http://tunnel:2000 docker compose --profile share up -d --build
```

Persist these settings in `.env` while sharing so subsequent Compose runs keep them. The quick
Cloudflare tunnel is optional and disabled by default. Its address changes when its container
restarts and appears in the demo bar after startup. A fixed address uses the named-tunnel or nginx
recipe in [VPS deployment](deploy-vps.md).

To stop sharing, remove only this project's tunnel and recreate its app with the local settings:

```sh
docker compose --profile share rm -sf tunnel
COOKIE_SECURE=false TUNNEL_METRICS= PUBLIC_URL= docker compose up -d app
```

Update `.env` to match. Do not turn off secure cookies for an HTTPS route that remains in use.

## Keep other stacks intact

Before assigning ports, inspect active listeners and Docker containers. Operate from this project
folder with its `.env`, or specify the intended Compose file and environment file explicitly.
Never prune Docker resources or stop another project's containers. `docker compose down -v` deletes
this project's data and requires authorization unless the entire project is an owned throwaway test.
Do not suggest restarting Docker Desktop as a generic repair; it affects unrelated local services.

## Throwaway checks

Use a separate environment file with a new project name, unused ports and synthetic credentials.
Do not copy production URLs, secrets, ingress overrides or runtime-volume mounts into the test file.
For example, `.env.test-local` must contain a unique `COMPOSE_PROJECT_NAME`, `DB_PORT`, `APP_PORT`,
`DB_PASSWORD`, `APP_DB_PASSWORD`, empty `DB_INIT_PATH`, `DATABASE_URL`, `MIGRATE_URL`, `PUBLIC_URL`,
and `TUNNEL_METRICS`, and `COOKIE_SECURE=false`. An empty initializer path uses the test copy's own
bundled initializer. Keep the environment file outside Git.

Use only the base file, with no share profile or server overrides. Run the
following from the intended test source directory. The wrapper clears inherited settings, pins
every Compose path and selects the intended Docker context explicitly. `default` normally means
the local daemon; verify that context first, or set `candidate_context` to the authorized test context.
The environment file must be a separate file containing only the synthetic settings listed above.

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
# Check readiness and the main path at the candidate's loopback port.
candidate_compose down -v --rmi local
```

Before startup and cleanup, inspect the resolved project, volume names and mounts with a JSON
filter that omits environment values. The full rendered configuration contains passwords. Confirm
that no production volume or runtime directory appears. Exported `COMPOSE_*`, database URLs, ports,
credentials and ingress values do not pass through this wrapper; keep using it for the entire test.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Missing project name | Set `COMPOSE_PROJECT_NAME` in the root `.env`; preserve the old name for existing data. |
| API connects to the wrong port in Bun | Use the packaged scripts and their root `.env` launcher; inspect names and ports without printing credentials. |
| Literal settings fail to parse | Read the named line locally. Single-quote literal dollars or export computed settings; do not print or rotate the existing secret. |
| App restarts | Inspect this app's logs for migration, credential, configuration, or startup errors. |
| App is alive but not ready | Inspect database availability and the readiness error; do not treat `/api/health` as a data check. |
| Authentication fails after changing `.env` | An existing volume retains its role passwords; perform a deliberate password rotation. |
| Frozen lockfile install fails | Check manifest/lockfile consistency; refresh locally, review and commit the result. |
| Share link is absent | Confirm the share profile, secure cookies, metrics address and tunnel startup. |
