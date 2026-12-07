# VPS deployment for the bundled starter

Use this recipe only for the authorized host and app. Confirm the existing project name, directory,
volume mounts, ports, DNS and ingress before preparing the release. Keep unrelated sites and
Compose projects outside the change. These instructions deploy code; they do not authorize a
public tunnel, account changes, or a database migration outside the agreed deployment.

## Stable data, fresh code

Use this layout for subsequent releases:

```text
/opt/<app>/
  shared/
    .env                    private configuration, mode 600
    compose.local.yaml      server-specific overrides; absolute runtime bind paths
    uploads/                when the app needs uploads
    backups/                if this is the approved backup destination
  releases/<git-commit>/     only this commit's code plus links to shared configuration
  current -> releases/<git-commit>
```

The Compose project name in `shared/.env` is stable across all releases. `current` records the
verified release for administration; changing that link alone does not switch a running container.
The `docker compose up` step replaces the app and can briefly interrupt a single-instance deployment.
Use the deployment's existing rolling or blue/green mechanism when uninterrupted traffic is required.

For an existing flat `/opt/<app>` installation, leave it and its runtime files intact. Create the
new subdirectories alongside it. Copy its `.env` into `shared/.env` once without overwriting an
existing shared configuration, then review the new variable names. If its project was `app`, set
`COMPOSE_PROJECT_NAME=app`, preserving `app_db`. Inspect container labels and the mounted volume
name; do not infer ownership from a similarly named directory. Never rename or recreate that volume
as part of moving code into releases.

Keep existing live upload paths where they are. Set absolute bind sources in the shared override,
for example `/opt/<app>/uploads:/app/uploads`; a new app may use `/opt/<app>/shared/uploads`.
Do not move live files automatically. Relative runtime bind paths would resolve inside each new
release and silently change storage. Copy any existing ingress override into shared configuration,
review its absolute paths and keep the original available. A new app without overrides can use
`services: {}` in `shared/compose.local.yaml`.

Set real role passwords for a new server installation. For an existing database, retain its current
credentials until a separate coordinated password rotation. Changing `.env` does not change
PostgreSQL role passwords. Never print secret values in chat or `docker compose config` output.
Set its permissions explicitly: `chmod 600 /opt/<app>/shared/.env`.

Keep the database initializer's bind source stable too. The development default
`./docker/db-init.sh` resolves inside the release directory, so its absolute path changes on every
release and changes the database service's configuration hash. For an existing database, inspect
the current container's mount at `/docker-entrypoint-initdb.d/init.sh` and record that exact absolute
source as `DB_INIT_PATH` in shared configuration. Retain the file and its parent release if applicable;
do not move it or restart the database merely to adopt a shared path. For a new production install,
copy the reviewed initializer once to `shared/db-init.sh` without overwriting an existing file, then
set `DB_INIT_PATH=/opt/<app>/shared/db-init.sh` before the first database start. Local development
still uses the bundled relative path when this setting is empty.

If a user-owned override already defines this mount, preserve that override and its actual source;
do not replace it with a generic file. Check the merged configuration. An initializer change does
not apply grants or rotate passwords in an existing database; those require a separate reviewed
administrative change. App-only releases below target only `app` and do not reconcile `db` at all.

## Prepare and verify the release

Run the repository's checks, tests and production build locally, then complete its main browser
journey. Only committed code is shipped. Use trusted, explicitly selected host and path values:

```sh
release_rev=$(git rev-parse HEAD)
stage_dir=$(mktemp -d)
git archive "$release_rev" | tar -x -C "$stage_dir"
ssh <host> "mkdir -p /opt/<app>/releases && mkdir /opt/<app>/releases/$release_rev"
rsync -az "$stage_dir/" "<host>:/opt/<app>/releases/$release_rev/"
```

Run with `set -euo pipefail` enabled in the local shell. Plain `mkdir` creates the commit directory
atomically and rejects an existing directory, file or symlink. Stop if extraction, the new-directory
check or transfer fails. Do not reuse a partial release directory. In particular, do not merge new
code into the live directory or delete destination files recursively. A removed route from an older
commit is absent from the fresh release, while uploads and local configuration remain outside it.
Preserve an unsuccessful directory for inspection or remove only that confirmed incomplete code
directory before retrying; do not delete shared files or the current release.

On the server, from the newly transferred release:

```sh
ln -s ../../shared/.env .env
ln -s ../../shared/compose.local.yaml compose.local.yaml
docker compose -f compose.yaml -f compose.local.yaml config --quiet
docker compose -f compose.yaml -f compose.local.yaml build app
```

This builds without replacing live containers. Confirm the release contains the expected commit's
source and lockfile. Keep the pinned Bun and PostgreSQL versions for a code-only update. A runtime
or database-major upgrade needs its own compatibility and migration procedure.

Before switching, smoke-test this image using only `compose.yaml` and a separate private candidate
environment file. Set a unique candidate `COMPOSE_PROJECT_NAME`, unused host ports and synthetic
passwords. Explicitly clear `DATABASE_URL`, `MIGRATE_URL`, `PUBLIC_URL`, `TUNNEL_METRICS` and
`DB_INIT_PATH`, and set `COOKIE_SECURE=false`. An empty `DB_INIT_PATH` uses the candidate's own bundled
initializer; never copy the production initializer path into the candidate file. Do not use the
shared server override, named tunnel, production URLs, or
production runtime mounts. Exported shell values otherwise take precedence over the candidate file.
Use this wrapper for inspection, startup and cleanup: it clears the inherited environment and pins
all Compose paths and the Docker context. Verify that `default` is the intended local test daemon,
or explicitly select the authorized test context. Do not inherit a production `DOCKER_CONTEXT` or
`DOCKER_HOST`. Run this from the new release directory (the inspection needs Python 3):

```sh
set -eu
candidate_dir=$(pwd -P)
candidate_env=/absolute/path/to/candidate.env
candidate_context=default
candidate_compose() {
  env -i PATH="$PATH" HOME="$HOME" docker --context "$candidate_context" compose \
    --project-directory "$candidate_dir" --env-file "$candidate_env" \
    -f "$candidate_dir/compose.yaml" "$@"
}
candidate_compose config --format json | python3 -c 'import json,sys; c=json.load(sys.stdin); print(json.dumps({"project":c["name"],"volumes":{k:v.get("name") for k,v in c.get("volumes",{}).items()},"mounts":{k:v.get("volumes",[]) for k,v in c["services"].items()}},indent=2))'
# Confirm this is the candidate identity and only its private volume/code mounts before continuing.
candidate_failed() {
  candidate_compose ps || true
  candidate_compose logs --no-color --tail 100 app db || true
  candidate_compose down -v --rmi local || printf '%s\n' 'Candidate cleanup failed; inspect only this verified test project.' >&2
}
if ! candidate_compose up --build --wait --wait-timeout 120; then
  candidate_failed
  exit 1
fi
# Health now passed; also verify the published loopback route with a bounded request.
if ! curl --fail --connect-timeout 2 --max-time 5 'http://127.0.0.1:<candidate-app-port>/api/ready'; then
  candidate_failed
  exit 1
fi
# Complete the main read/write path and the required browser checks.
# If those checks fail, call candidate_failed and stop; do not switch production.
candidate_compose down -v --rmi local
```

The candidate uses its own database volume. Confirm its resolved identity before startup and before
cleanup. Do not treat a fresh-database smoke test as proof of migration compatibility: additionally
test pending migrations against a disposable restoration of representative existing data, with
external integrations disabled and no production access. Verify a current backup and its restore
procedure before applying production migrations. Use a Compose version supporting `--wait` and
`--wait-timeout`; check its local help before starting. A readiness timeout is a failed check, not
a reason to remove the wait. The diagnostics and cleanup above apply only to the verified candidate
identity. Keep its environment file unchanged during the run and redact logs before sharing them.

## Switch the app

After the pre-switch checks pass, use the selected ingress and shared configuration from the new
release. Ensure the stable project name, actual database target and existing volume remain selected.
An app-only update must not run a blanket `up`: selecting `app` with `--no-deps` keeps the running
database and its bind mounts untouched. Confirm `--wait` and `--wait-timeout` are supported first.

For an existing bundled database, obtain its container ID without changing it:

```sh
db_before=$(docker compose -f compose.yaml -f compose.local.yaml ps -q db)
test -n "$db_before"
test "$(docker inspect --format '{{.State.Health.Status}}' "$db_before")" = healthy
docker inspect --format '{{range .Mounts}}{{.Type}} {{.Name}} {{.Source}} -> {{.Destination}}{{println}}{{end}}' "$db_before"
```

Require its status to be `healthy`, and compare its data-volume identity and initializer source
with the approved inventory. If it is absent, stopped, unhealthy or points at a different volume,
stop this app-only update and diagnose it; do not create or recreate a database automatically.
Keep the existing credentials. Confirm the app's effective connection reaches this database.

For a first installation using the bundled database, confirm there is no prior project/volume to
adopt, configure the stable initializer and approved credentials, then start only that new database:

```sh
docker compose -f compose.yaml -f compose.local.yaml up --wait --wait-timeout 120 db
```

Inspect its health and volume before starting the app. If this fails, retain its data and diagnose
the failure; production volumes are never cleaned up automatically. For a managed/external database,
skip bundled database startup entirely. Verify both effective connection roles identify the intended
external data set, its provider readiness and the applicable backup/restore procedure. The app's
readiness check below then verifies its actual external connection.

For either database branch, update or start only the app:

```sh
if ! docker compose -f compose.yaml -f compose.local.yaml up --no-deps --no-build --wait --wait-timeout 120 app; then
  docker compose -f compose.yaml -f compose.local.yaml ps app || true
  docker compose -f compose.yaml -f compose.local.yaml logs --no-color --tail 100 app || true
  exit 1
fi
curl --fail --connect-timeout 2 --max-time 5 'http://127.0.0.1:<APP_PORT>/api/ready'
```

For an existing bundled database, check its identity again:

```sh
test "$(docker compose -f compose.yaml -f compose.local.yaml ps -q db)" = "$db_before"
```

Confirm the same data mount remains. If an ingress service needs its own authorized
update, perform that separately after app readiness; do not include the database as a dependency.
On a production readiness or route failure, stop before updating `current`, retain resources and
inspect this app's status/logs. Never call the candidate cleanup function against production.

The app applies its pending migrations at boot. Check app logs and a real application request, then
verify the public route and main browser path. Only after those checks pass, record this release on
the Linux VPS (the temporary link must not already exist):

```sh
set -eu
cd /opt/<app>
ln -sT "releases/<git-commit>" current.next
mv -Tf current.next current
```

Retain the previous release and the original flat deployment during the transition. If deployment
or verification fails, report which phase failed and inspect it. Do not automatically roll back the
database. Reverting to an older app image is safe only after checking compatibility with the schema
that now exists; rebuilding its old source may be necessary if its image was replaced. Restore data
only through the documented, explicitly authorized recovery procedure. Preserve shared data and
backups regardless of the code decision.

## Choose the front door

For host nginx, keep the share profile off. Proxy to the loopback-published app port and preserve
Host and protocol headers. Use only this app's server block and validate `nginx -t` before reloading;
back up an existing file before editing and restore it if validation fails.

```nginx
location / {
    proxy_pass http://127.0.0.1:<APP_PORT>;
    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

Request or renew TLS only for the authorized host using the server's certificate workflow after
DNS resolves to this server. Set `PUBLIC_URL=https://<host>` and `COOKIE_SECURE=true` in shared
configuration. Do not change unrelated certificates or nginx sites.

For an authorized named Cloudflare tunnel, put this override in shared configuration:

```yaml
services:
  tunnel:
    command: tunnel --no-autoupdate --metrics 0.0.0.0:2000 run
    environment:
      TUNNEL_TOKEN: ${TUNNEL_TOKEN:?Set the named tunnel token privately}
```

The authorized Cloudflare hostname targets `http://app:3000`. Keep `PUBLIC_URL=https://<host>` and
`COOKIE_SECURE=true`; the fixed public URL does not need quick-tunnel discovery. After the app is
ready, start or update only the authorized tunnel with
`docker compose -f compose.yaml -f compose.local.yaml --profile share up --no-deps --wait --wait-timeout 60 tunnel`.
Verify the public route separately; a running tunnel alone does not prove public readiness.
The candidate test must still omit this override/profile. Switching to nginx
requires confirming the new route before removing only the old tunnel container.

## Operations and handoff

Use `docker compose` from `current` with the same explicit override files for logs and subsequent
operations. Configure Docker to start at boot if authorized; the services use `restart: unless-stopped`.
Keep demo hosts visibly marked, non-indexable, isolated and connected only to simulated outside channels.

Back up retained production data using the [database backup and restore procedure](database.md#backups-on-the-server).
Use an executable backup script with an explicit project directory/environment and a scheduler entry
that invokes it; avoid putting unescaped date-format percent signs directly in cron. Check failures,
restore a sample, apply retention only to completed backups, and arrange an off-server copy. Demo
sandbox data does not require retention as production records.

Verify `/api/health`, `/api/ready`, the public headers and a real read/write journey. Give the user the
working URL, tested behavior, preserved data identity, and any outstanding DNS, certificate, backup,
or recovery limitation. Do not claim a successful deployment from a build or a liveness response alone.
