# Demo mode: a private sandbox per visitor

Use this recipe for a shared interactive demo that needs persistent data kept separate for each
visitor. Each visitor receives a private seeded sandbox in a dedicated demo database. The API
handles edits and reset with the application's existing logic, illustrative data and sandbox integrations.
The bundled starter implements this approach. See [Architecture and delivery](architecture.md) for
other preview options.

## How it fits together

```text
matched route -> request admission
                   write -> bounded JSON read -> parameter and body validation
                   acquire transaction slot
                   BEGIN as app_user -> set_config('app.sandbox', uuid, true)
                   find or create sandbox within the creation rate and storage cap
                   write -> lock sandbox row -> apply write/reset limits
                   service -> RLS filters every sandboxed query
                   error -> rollback; otherwise commit and set cookie
```

## 1. Schema base (`db/schema/base.ts`)

```ts
export const appRole = pgRole('app_user').existing();

export const sandboxes = pgTable('sandboxes', {
  id: uuid().primaryKey(),
  preset: text().notNull().default('fresh'),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  seenAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

const current = sql`nullif(current_setting('app.sandbox', true), '')::uuid`;

export const boxed = () => ({
  sandboxId: uuid().notNull().default(current).references(() => sandboxes.id, { onDelete: 'cascade' }),
  id: text().notNull(),
});

export const boxedExtras =
  (name: string) =>
  (t: { sandboxId: ExtraConfigColumn; id: ExtraConfigColumn }) => [
    primaryKey({ columns: [t.sandboxId, t.id] }),
    pgPolicy(`${name}_sandbox`, { for: 'all', to: appRole, using: sql`sandbox_id = ${current}`, withCheck: sql`sandbox_id = ${current}` }),
  ];
```

- The composite key `(sandbox_id, id)` lets every sandbox reuse the same seed ids (`t1`, `t2`).
- Store per-visitor facts on the sandbox row (What-else keeps `studentId`, the account the visitor
  created), not in the browser.
- `sandboxes` itself has no policy; only the API touches it.

## 2. Middleware and cookies

The [sandbox middleware](../assets/starter/apps/api/src/middleware/sandbox.ts) takes options for
read, write, and reset routes. It uses a bounded transaction gate, enters the visitor's RLS scope,
and passes the transaction and sandbox row through the Hono context. It rolls back when Hono
sets `c.error` or a handler returns an error response, then releases its slot in `finally`.
Set the cookie only after a successful commit.

Unknown paths, rejected bodies, and validation failures never reach this middleware. The
health, readiness, and share-link routes create no sandbox. See [API request order](api.md#routes-and-request-order).

The cookie is host-only, `HttpOnly`, `SameSite=Lax`, and valid for 30 days. HTTPS sharing requires
`COOKIE_SECURE=true`. Give each project a cookie name of `<short>_box` so separate local demos
do not reuse a cookie. This cookie is a bearer identifier for illustrative data, not an account
session; production needs its own authentication and authorization.

## 3. Storage and admission limits

The [sandbox service](../assets/starter/apps/api/src/services/sandbox.ts) serializes new-space
capacity checks with a PostgreSQL advisory transaction lock. Write transactions lock the existing
sandbox row before checking task capacity or resetting it. These checks and the write commit
or roll back together, so concurrent requests cannot exceed a storage cap.

The bundled single-process demo starts with these configurable limits:

| Setting | Default |
| --- | ---: |
| JSON body bytes / total reception time | 16,384 bytes / 5 seconds |
| Concurrent body readers / database transactions | 32 / 8 |
| Global requests per minute | 600, with an initial burst of 40 |
| New sandboxes per minute | 20 |
| Writes per sandbox per minute | 30, with an initial burst of 10 |
| Resets per sandbox per minute | 2 |
| Stored sandboxes / tasks per sandbox | 500 / 200, including seeds |
| Idle sandbox retention | 7 days |

See `.env.example` for configuration names. Counters are bounded in memory and do not trust
forwarded IP headers. Rate counters restart with the process; the database-backed storage caps
still apply. The global budget is shared, so these limits do not promise per-person fairness.
Several server processes need a shared limiter before the demo is scaled out.

Lowering a storage cap does not delete existing data. It rejects new records until capacity is
available. Invalid requests do not seed rows. Reset deletes the sandbox's illustrative records
and seeds its selected preset inside a transaction. A lost reset response is uncertain; the web
refreshes the current state rather than automatically sending reset again.

`seenAt` is updated at most every 10 minutes. Idle spaces are purged at boot and every 6 hours,
without overlapping maintenance runs; foreign-key cascades remove their child rows. A visitor
whose space expired receives fresh illustrative data on the next valid request.

## 4. Presets

A preset is a point in the journey a visitor can start from:

```ts
export const PRESETS = ['fresh', 'ready'] as const;
```

- `fresh`: step 1 of the journey; what a new user sees.
- `ready` (or a name per step): the journey already under way, so a decision maker can jump to the
  interesting part (What-else: a student with a plan, applications and a session booked).

`seedSandbox(tx, preset)` seeds shared reference data first, then the preset's own rows. Keep seeds
illustrative and clearly fake.

## 5. Demo routes

The [demo router](../assets/starter/apps/api/src/routes/demo.ts) exposes:

- `GET /api/demo/me`: the preset for the current sandbox.
- `POST /api/demo/reset`: a validated preset, bounded body, and write transaction.
- `GET /api/demo/links`: the public link, without a sandbox transaction.

Extend `/me` with the illustrative identity and role screens the demo needs. Keep live staff
routes separate from the demo's role-switching controls.

## 6. Web side

- Root `beforeLoad` awaits `/api/demo/me` (`web.md`) because a first visit that fires three queries
  in parallel without a cookie would create three sandboxes.
- A demo bar on every screen shows «نسخة تجريبية · بيانات توضيحية», the share link from
  `/api/demo/links`, and «ابدأ من جديد». A confirmed reset updates the preset and refreshes the task
  query. Show pending and error states; an uncertain response offers read-only reconciliation instead
  of automatically repeating the reset.
- Role switching in a multi-party demo (student, school, host, admin) is a menu, not a login: every
  role reads the same sandbox, so an action in one role shows up in the other at once.
- Simulated channels (WhatsApp, SMS, e-mail) are rows in a sandboxed `messages` or `notifications`
  table, shown in an in-app panel that looks like the real channel (`rtl-and-design.md`).

## 7. Prove the isolation and limits

Run the following from the starter root with Bun dependencies installed and the selected local
Docker engine available:

```sh
bun run test:security
bun run test:integration:local
```

The first command runs bounded-reader and limiter unit tests. The second uses
`scripts/test-integration.ts` to create a unique disposable PostgreSQL container, initialize the
roles, choose a free loopback port, run the HTTP/database regressions, and clean up only its own
container and volume. Confirm the Docker context is the authorized local test daemon first.

The advanced `bun run test:integration` command accepts an already-provisioned disposable database.
Set `SECURITY_TEST_DATABASE_URL` for `app_user` and `SECURITY_TEST_MIGRATE_URL` for owner `app` to the
same database named `layri_security_<unique-suffix>`, with both roles initialized. It applies migrations
and truncates test tables; missing settings, mismatched databases or other names are rejected.
Never supply an existing application database. Prefer the local launcher for repeatable setup/cleanup.

The suite checks separate visitors, cross-visitor reads and updates, rollback, unknown routes,
slow uploads, request-body limits, concurrent capacity checks, Secure cookies, and readiness.
Run it after changes to routing, middleware, validation, schema, policies, or storage limits.
Also run the built interface in a browser. Follow the starter README's
[isolated Compose setup](../assets/starter/docs/README.md#throwaway-compose-tests) and
[verification sequence](../assets/starter/docs/README.md#verification): use a unique project, unused
ports, synthetic credentials and the environment-clearing wrapper. Set `API_RATE_PER_MINUTE`,
`DEMO_CREATE_PER_MINUTE`, `DEMO_WRITE_PER_MINUTE` and `DEMO_RESET_PER_MINUTE` to `60000` only in
`.env.test-local` for deterministic repeated browser actions; retain ordinary demo/production limits.

Install managed Chromium with `bunx --bun playwright install chromium`, or set `LAYRI_CHROME_PATH`
to an existing compatible browser's absolute executable path. After the isolated built app is ready,
run `LAYRI_TEST_URL=http://127.0.0.1:8893 bun run test:browser` for the README's example port, or
substitute the port selected in the isolated test file. The target must be that
owned disposable local app. Keep its containers running until the browser command finishes, then
perform the README's candidate cleanup, including after an assertion failure. Reset, refresh and
direct navigation must preserve isolation and show failures honestly. Report which checks ran.

## 8. Leaving demo mode

When real users arrive, the same pattern becomes per-account security:

- Keep the demo deployment as it is, on its own host with its own database.
- For production, replace the sandbox middleware with a session middleware that opens the same kind
  of transaction and sets `app.account` (and `app.party` when several kinds of user share tables).
- Replace `sandbox_id` with `owner_account_id` in `boxed()`, and the policy with
  `owner_account_id = nullif(current_setting('app.account', true), '')::uuid`. Cross-account access
  goes only through explicit grant rows.
- Add the isolation test with two accounts per kind of user, and run it against a real Postgres.
- Never seed demo data into production.

`~/Documents/IQ E/new-version` (`apps/api/src/isolation/`, `db/`) is a finished example of
per-account RLS with several parties; read it for patterns only.
