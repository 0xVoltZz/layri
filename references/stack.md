# Bundled starter stack

This is the Vite/Hono/PostgreSQL demo starter. See [Architecture and delivery](architecture.md) to choose a project structure.

## Stack

| Layer | Choice |
| --- | --- |
| Language | TypeScript everywhere, `strict` |
| Runtime and package manager | Bun (workspaces, `bun.lock`) |
| Web | React 19 + Vite + Tailwind CSS v4 + TanStack Router (file routes) + TanStack Query |
| API client | Hono RPC, `hc<AppType>` |
| API | Hono, routers chained with `.route()`, `@hono/zod-validator` behind a `validate()` wrapper, zod 4 |
| Database | PostgreSQL 17 via Drizzle ORM (postgres-js driver), drizzle-kit migrations |
| Runtime in Docker | `oven/bun` image; Compose runs db and app. A profile enables the optional Cloudflare tunnel. |

## Pinned versions

Pin exact versions (no `^`) and choose versions at least 14 days old. The delay gives maintainers
time to report release problems; still check security fixes and compatibility. The original application
and runtime baseline was recorded as checked on 2026-11-13, including installation, typechecking,
a build and a Docker run. Playwright 1.62.1 was added on 2026-11-26 for browser regressions; it was
not part of that earlier baseline. The table below lists the current pins. Record later verification
against the actual revision and environment instead of attributing new dependencies to the old run.

| Package | Version | Published |
| --- | --- | --- |
| bun (image `oven/bun:1.4.2`, `-slim` for runtime) | 1.4.2 | 2026-09-05 |
| @types/bun | 1.4.2 | 2026-09-08 |
| typescript | 5.9.3 | 2025-09-30 (7.x is a new major; stay on 5.9 until tested) |
| hono | 4.13.14 | 2026-10-25 |
| @hono/zod-validator | 0.9.1 | 2026-08-31 |
| zod | 4.6.7 | 2026-10-12 |
| drizzle-orm | 0.45.4 | 2026-10-08 |
| drizzle-kit | 0.31.11 | 2026-09-21 |
| postgres (postgres-js) | 3.4.9 | 2026-04-05 (4.x is a new major) |
| react, react-dom | 19.3.1 | 2026-10-14 |
| @types/react, @types/react-dom | 19.3.0 | 2026-09-09 |
| @tanstack/react-router | 1.170.46 | 2026-10-22 |
| @tanstack/router-plugin | 1.168.48 | 2026-10-22 (peer: react-router ^1.170.46) |
| @tanstack/react-query | 5.105.0 | 2026-10-26 |
| vite | 8.3.5 | 2026-10-21 |
| @vitejs/plugin-react | 6.1.2 | 2026-10-05 (peer: vite ^8) |
| tailwindcss, @tailwindcss/vite | 4.3.3 | 2026-07-16 |
| clsx | 2.1.1 | 2024-04-23 |
| playwright (browser regression runner) | 1.62.1 | 2026-07-30 |
| image `postgres` | `17.10-alpine` | |
| image `cloudflare/cloudflared` | `2026.10.6` | 2026-10-29 |

What-else pins some newer versions (hono 4.13.18, vite 8.3.8, tailwind 4.3.5, react-query
5.107.1, router-plugin 1.169.0, plugin-react 6.3.0, cloudflared 2026.11.0) that were under two
weeks old on 2026-11-13. That comparison describes the original baseline, not a fresh compatibility
assessment of every current pin. Recheck the relevant suites whenever the dependency set changes.

When refreshing the starter lockfile, check release dates, security fixes, compatibility, and peer ranges:

```sh
curl -fsS https://registry.npmjs.org/hono | bun -e "const { time: t }=JSON.parse(await Bun.stdin.text()); const cut=Date.now()-14*864e5; console.log(Object.entries(t).filter(([v,d])=>!/-|created|modified/.test(v)&&Date.parse(d)<cut).slice(-3))"
curl -fsS https://registry.npmjs.org/@tanstack%2Frouter-plugin/1.168.48 | bun -e "console.log(JSON.parse(await Bun.stdin.text()).peerDependencies)"
curl -s "https://hub.docker.com/v2/repositories/cloudflare/cloudflared/tags?page_size=20&ordering=last_updated"
```

`bunfig.toml` also applies the waiting period to dependencies resolved from version ranges,
including transitive packages:

```toml
env = false

[install]
minimumReleaseAge = 1209600
```

`env = false` keeps Bun from expanding dotenv values before the API launcher reads the root file.
The API workspace repeats that setting for commands started with `--cwd`. Follow the shared literal
configuration format and launcher described in [Docker and local setup](docker.md).

Exact pins can still select a fresh version, so check their release dates yourself. The Dockerfile
copies `bunfig.toml` before `bun install` so the image uses these settings.

## Workspaces

```json
{
  "name": "app",
  "private": true,
  "type": "module",
  "packageManager": "bun@1.4.2",
  "workspaces": ["apps/*", "packages/*"],
  "scripts": {
    "up": "docker compose up -d --build",
    "dev:db": "docker compose up -d db",
    "dev:api": "bun run --cwd apps/api dev",
    "dev:web": "bun run --cwd apps/web dev",
    "db:generate": "bun run --cwd apps/api db:generate",
    "build": "bun run --cwd apps/web build",
    "typecheck": "bun run --filter '*' typecheck",
    "check": "bun scripts/check-code.ts && bun run typecheck",
    "test": "bun test tests/checker.test.ts tests/config.test.ts tests/config-release.test.ts tests/security.unit.test.ts",
    "test:security": "bun test tests/security.unit.test.ts",
    "test:integration": "bun test tests/security.integration.test.ts",
    "test:integration:local": "bun scripts/test-integration.ts",
    "test:browser": "bunx --bun playwright test -c tests/browser/playwright.config.ts"
  },
  "devDependencies": { "@types/bun": "1.4.2", "playwright": "1.62.1", "typescript": "5.9.3" }
}
```

- Packages are `@<short>/api`, `@<short>/web`, `@<short>/ui` (the starter uses `@app/*`; rename to
  the project's short name, e.g. `@mb/*`, then run `bun install` so `bun.lock` follows).
- Internal dependencies use `"workspace:*"`.
- The API exposes only its type entry: `"exports": { "./rpc": "./src/rpc.ts" }`. Add more entries
  for shared pure modules (constants, zod schemas) the web may import, e.g. `"./contract"`.
- The web lists `@app/api` under devDependencies because it imports the API types without its server code.
- `packages/ui` exports `"."` (components) and `"./theme.css"`.

Two apps in one repo (e.g. a platform and a separate parent site) are two `apps/<name>-api` +
`apps/<name>-web` pairs, each with its own database, built from the same Dockerfile with build
args (What-else does this with `ARG API` and `ARG WEB`).

## TypeScript

`tsconfig.base.json` at the root:

```json
{
  "compilerOptions": {
    "target": "ES2023", "module": "ESNext", "moduleResolution": "bundler", "lib": ["ES2023"],
    "strict": true, "skipLibCheck": true, "esModuleInterop": true, "resolveJsonModule": true,
    "isolatedModules": true, "verbatimModuleSyntax": true,
    "noUnusedLocals": true, "noUnusedParameters": true, "noFallthroughCasesInSwitch": true,
    "noEmit": true
  }
}
```

- API: `"types": ["bun"]`, include `src` and `drizzle.config.ts`.
- Web: `"lib": ["ES2023", "DOM", "DOM.Iterable"]`, `"jsx": "react-jsx"`,
  `"types": ["vite/client", "bun"]`, `"paths": { "@/*": ["*"] }` with `"baseUrl": "./src"`.
  `bun` is there because `tsc` follows the RPC type import into the API's source.
- UI: DOM libs, `react-jsx`, `"types": []`.
- `verbatimModuleSyntax` means type-only imports must say `import type`.
- Bun runs the TypeScript directly; nothing is compiled for the API, and there is no `dist/` for it.

## The lockfile

Commit `bun.lock`. The Dockerfile runs `bun install --frozen-lockfile`, so the first
`docker compose up --build` uses the recorded dependency versions. The agent handles this setup
for the user. After changing a `package.json`, including a dependency or workspace name, run
`bun install` and commit the updated lockfile. Otherwise the image fails at the install step.

## Gotchas met

- List `tanstackRouter()` before `react()` in `vite.config.ts`.
- `routeTree.gen.ts` is generated by the router plugin on `vite dev` or `vite build`. Commit it, or
  `tsc` fails on a fresh clone before the first build.
- `bun run --filter '*' typecheck` runs each workspace's own `typecheck` script; a package without
  one is skipped silently, so give every package one.
- `bun run db:generate --name <name>` passes `--name` through to drizzle-kit (no `--` needed).
