# Folder structure and code rules

These conventions apply to the bundled Vite/Hono starter. For the shared review standard see [Writing and code quality](writing-and-code.md).

## The tree

```
<project>/
  package.json  bun.lock  bunfig.toml  tsconfig.base.json
  Dockerfile  compose.yaml  .dockerignore  .gitignore  .env.example
  docker/db-init.sh
  scripts/check-code.ts
  docs/
    README.md          how to run it, ports, commands
    architecture.md    request flow, folders, how to add a feature
    checklist.md       open decisions, safe defaults taken, questions for the client
    plan.html          the one-page plan (printed to plan.pdf)
  apps/
    api/
      drizzle.config.ts  drizzle/
      src/ index.ts app.ts rpc.ts env.ts
           db/{client.ts,migrate.ts,schema/,seed/}
           middleware/ routes/ services/ lib/ contract/
    web/
      index.html vite.config.ts public/
      src/ main.tsx routeTree.gen.ts routes/ features/<area>/ components/ lib/ styles/
  packages/
    ui/src/ theme.css index.ts <component>.tsx
```

Where things go:

| Thing | Place |
| --- | --- |
| A table | `apps/api/src/db/schema/<area>.ts` |
| Seed rows | `apps/api/src/db/seed/<area>.ts`, big lists in `seed/data/<area>.ts` |
| A business rule | `apps/api/src/services/<area>.ts` |
| An endpoint | `apps/api/src/routes/<area>.ts` (folder when it grows) |
| Constants and pure logic both sides use | `apps/api/src/contract/` |
| A page | `apps/web/src/routes/…` |
| Queries and parts of one area | `apps/web/src/features/<area>/` |
| App-wide layout pieces | `apps/web/src/components/` |
| A component two areas share | `packages/ui/src/` |
| Tokens | `packages/ui/src/theme.css` |
| Anything that explains | `docs/` |

Use kebab-case for files and folders (`plan-store.ts`, `demo-bar.tsx`) and PascalCase for components.
Use plural snake_case for SQL tables (`quiz_questions`) and camelCase for TypeScript keys.

## Rule 1: no file over 400 lines

When a file approaches 300 lines, split it by an existing responsibility:

- a router → `routes/<area>/index.ts` chaining one file per sub-area;
- a service → one file per rule group (`services/student-journey/tasks.ts`, `…/plan.ts`);
- a page → the route file plus components in `features/<area>/`;
- seed data → `seed/data/<area>.ts`, one file per list;
- a stylesheet → tokens in `theme.css`, the rest in Tailwind classes.

Generated files (`routeTree.gen.ts`, `drizzle/`) are exempt.

## Rule 2: comments that explain a useful constraint

Write authored comments and docstrings in English, even for an Arabic interface. Add a comment when it explains behavior, a side effect, or a constraint that the code does not
make clear. A file summary is useful only when it adds information. Keep ordinary comments short;
give an API contract or invariant enough space to be understood. Preserve license notices,
copyright attribution, tool directives, and useful JSDoc.

Put change history in Git and open work in the project's task list. Avoid meeting notes and agent
self-talk in source. A source link or requirement reference may stay when it helps maintain a
non-obvious contract. The checker flags possible style problems for review; a phrase match or
line count cannot decide whether a comment is necessary.

Bad → good:

| Bad | Good |
| --- | --- |
| `// Temporary landing that proves the RPC round trip; replaced by the designed landing page.` | `// Landing page: lists the catalogue size over RPC.` |
| `// TODO phase 2: real SMS` | (nothing in code; a line in `docs/checklist.md`) |
| `// Fixed bug where reset didn't refresh` | `// resetQueries refetches mounted queries; clear() would leave them stale.` |
| a 12-line block explaining the sandbox design | one line here, the explanation in `docs/architecture.md` |

## Rule 3: documentation lives in docs/

Put long explanations in the project documentation. `docs/README.md` explains setup,
`docs/architecture.md` explains how the parts work together, and `docs/checklist.md` tracks open
decisions. Update them as the code changes. Write developer documentation in English. Localize
end-user instructions only when the requested deliverable calls for it.

For large projects, follow [Requirements and project work](large-projects.md). Keep the
requirements and implementation task list alongside these documents, and link to them from
the README. Keep one record of each task so its status stays clear.

## The checker

`scripts/check-code.ts` checks source size, rejects Arabic script in authored JavaScript and
TypeScript comments (including JSX/TSX), and reports comment style suggestions. It uses the
installed `typescript` parser from the project or the checker's own dependency tree. Install the
project's dependencies before running it; the checker does not download packages.

```sh
bun scripts/check-code.ts                 # default: apps packages
bun scripts/check-code.ts apps/api/src    # any dirs or files
```

It fails when an explicitly requested path is missing or unreadable, when no eligible source
files were checked, when the parser needed for JS/TS is unavailable, when an authored JS/TS
comment contains Arabic, or when an authored source file exceeds 400 lines. It skips generated files
and build output. Standalone license-notice lines are exempt from that limit. A valid path does
not hide another requested path that failed.

Long comments and possible process or history wording produce advisory messages. Review them
in context. Required license notice blocks are preserved verbatim. Keep tool directive syntax,
but write its explanatory text in English. Do not change visible JSX text or localized test data
to satisfy a comment rule.

The language check distinguishes parsed comments from literals; it does not prove that all text
is English. Review notice exemptions and unsupported formats manually. CSS receives style checks
only; HTML, SQL, shell, and configuration comments are outside this scanner. The English comment
rule still applies to them.

`bun run check` runs the checker and typechecks. Run the regression tests and production build
as well; a style check does not verify behavior. See the starter README for the commands and
the test prerequisites.

## Language

- UI text: Arabic first, RTL.
- Code, identifiers, comments, commit messages, docs: English.
- Replies to the user: Arabic.
- Error messages shown to people: Arabic, written once on the server (`messageAr`).
