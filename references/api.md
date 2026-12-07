# API: Hono on Bun

This recipe describes the bundled Vite/Hono demo. Use [Architecture](architecture.md) to decide
whether the project needs this backend. Keep a suitable existing application's API and toolchain.

## Routes and request order

Keep each Hono router in a chained expression and mount it with `.route()` so the exported
`AppType` retains its RPC types. The browser imports only the type entry in `rpc.ts`.
The working examples are [app.ts](../assets/starter/apps/api/src/app.ts),
[tasks.ts](../assets/starter/apps/api/src/routes/tasks.ts), and
[demo.ts](../assets/starter/apps/api/src/routes/demo.ts).

A write request passes through admission limits, bounded JSON reading, schema validation,
the sandbox transaction, and the service, in that order. Attach sandbox middleware to a matched
route; a global sandbox middleware would create rows for unknown paths and hold a connection
while an unfinished request body arrives. GET routes that read visitor data use the sandbox
transaction directly. The share-link route needs no database transaction.

Keep these boundaries when adding a route:

- Reject excessive bodies, slow uploads, unsupported content types, and invalid data before
  acquiring a database connection. Reuse the bounded body reader; a timeout that leaves the
  stream reading in the background does not release its resources.
- Validate parameters and the full input schema before running the service. Use Arabic field
  messages. The `validate()` wrapper throws `AppError` to keep error bodies out of RPC success types.
- Pass `c.var.db` into every sandboxed service. Keep authorization, database writes, and the
  relevant quota checks inside the same transaction. Preserve rollback for thrown errors and
  error responses.
- Keep unknown API paths in a JSON 404 handler, ahead of the frontend fallback. They must not
  create a cookie, seed data, or acquire a transaction.

Read [Demo isolation](demo-mode.md) before extending its storage or concurrency rules.

## Errors and browser behavior

Application errors use `{ error: { code, messageAr, fields? } }`. Keep the server's user-facing
message beside the rule. The client also needs a local message for transport failures, invalid
responses, and failures that occur before an application error can be returned.

The starter distinguishes:

| Status | Meaning |
| --- | --- |
| 400 | Invalid JSON, unreadable body, or field validation |
| 408 | Body reception exceeded its deadline or was interrupted |
| 413 | Request body exceeds the configured byte limit |
| 415 | Unsupported media type or content encoding |
| 429 | Request, write, reset, or creation rate exceeded; include `Retry-After` |
| 409 | The visitor's demo data quota is full |
| 503 | Capacity exhausted, service busy, or readiness failed |

Do not treat a missing response as proof that a write failed. The UI must distinguish a confirmed
save from a failed refresh. The demo does not automatically replay POST or reset requests with
an uncertain result; it offers a read-only refresh and lets the user review the state before
submitting again. See [Web](web.md) for errors, loading, focus, and form behavior.

## Services and context

Business rules live in `services/<area>.ts`. Functions take the transaction first, return plain
rows, and throw `AppError` for expected failures. Select public columns explicitly so internal
ones such as `sandbox_id` do not enter browser responses. Shared pure contracts belong in
`src/contract/` and need an explicit package export; never import database or mail code into web bundles.

`AppEnv` declares `db: Tx` and `box: Box` in its context variables. Use `new Hono<AppEnv>()` for
sandboxed routers. The [task service](../assets/starter/apps/api/src/services/tasks.ts) shows list,
create, and absolute-state update behavior with row-level security.

## Configuration and startup

Use the root `.env` and [env.ts](../assets/starter/apps/api/src/env.ts). API development commands
load that file through [the project launcher](../assets/starter/scripts/run-with-env.ts), including
when the command changes into `apps/api`. Follow the [shared literal configuration format](docker.md)
so Bun and Compose receive the same values; exported shell settings retain precedence. Compose passes
the same credentials with its internal database host and port. Explicit `DATABASE_URL` and
`MIGRATE_URL` remain supported; otherwise the server constructs encoded URLs from the shared
database settings. Never print connection URLs or passwords in chat or logs.

The direct Bun server binds to `HOST=127.0.0.1`. Compose sets `HOST=0.0.0.0` inside its container
and publishes the app port on loopback only. HTTPS sharing requires `COOKIE_SECURE=true`.
The app does not infer trusted client addresses or cookie security from forwarded headers.

Startup applies pending migrations with the owner role, closes that connection, purges idle demo
data, and starts the server and readiness monitor. The normal request pool uses the restricted
application role. Background maintenance must not overlap itself.

- `/api/health` reports whether the process can answer HTTP.
- `/api/ready` reports a recent, bounded database probe and available transaction capacity.
  Compose and deployment verification use this endpoint. Probes run one at a time; timeout and
  shutdown release their connection instead of accumulating queued queries.
- The server serves fingerprinted frontend assets with long caching, the app HTML without
  caching, and `index.html` for frontend deep links. API 404s must retain their JSON status.

Use the concrete [startup implementation](../assets/starter/apps/api/src/index.ts) when adapting
the starter, and run the production build's actual HTTP routes after a serving change.

## Share links and outside channels

`publicLink()` returns the configured `PUBLIC_URL`, or the quick tunnel's HTTPS address from
its metrics endpoint. Its fetch has a deadline and runs outside a database transaction. Enable
sharing only within the user's authorized scope; [Docker](docker.md) and [VPS deployment](deploy-vps.md)
describe the two hosting paths.

For an external service, use a configuration mode such as `off | simulated | live`. Demos use
illustrative data and simulated channels. A simulated notification can be a sandboxed outbox row
displayed in the interface. Live sending needs the authorized destination, credentials, and
provider requirements for the actual channel.

When a notification must survive retries, write its outbox row in the same transaction as the
business change. Bound attempts, back off, and reconcile unknown delivery outcomes before
resending. Use provider idempotency where supported. Do not hold a visitor transaction open
while making an external request.

## When real users arrive

Demo cookies identify illustrative visitor data; they are not production accounts. Select the
production authentication flow from the product requirements. Add server-side sessions,
authorization for each role and action, protected cookies, account recovery, and rate limits
appropriate to sign-in and paid calls. Keep verification codes short-lived, stored as hashes,
and limited in attempts. Use `input-otp` for the React entry field, not as an authentication service.

Only consume a forwarded client-IP header when the deployment has a documented trusted-proxy
boundary that strips client-supplied copies and prevents direct access around it. The starter's
demo limits deliberately do not depend on those headers. Multi-process deployments need shared
rate and concurrency coordination; in-memory counters protect only one server process.

Keep production data on its own database and follow the account-isolation transition in
[Demo isolation](demo-mode.md). Verify access boundaries against a real PostgreSQL instance.
