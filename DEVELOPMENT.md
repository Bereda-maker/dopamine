# Development

Node 20+. `npm install` once at the repo root.

| Command | What it does |
|---|---|
| `npm run dev:server` | API and sockets with reload on :8787 (embedded Postgres, in memory) |
| `npm run dev:web` | Vite dev server on :5173, proxies `/api`, `/ws`, `/og` to :8787 |
| `npm run check` | typecheck + all tests + production build (what CI runs) |
| `npm test -w @dopamine/server` | one package's tests |
| `python3 scripts/gen-docs.py` | refresh endpoint and table lists in API.md and DATABASE.md |

Persist the dev database with `PGLITE_DIR=./data/pglite`. Use a real server with `DATABASE_URL`.

## Adding a feature
1. Write the rule as a pure function in `core` or `game-runtime` first, with tests.
2. Add the migration (`packages/server/migrations/00N_*.sql`, never edit an applied one), then the route with zod validation and authorization.
3. Add an integration test in `packages/server/test`.
4. Build the screen with loading, empty and error states (`Async`, `EmptyState`, `ErrorState`), keyboard support and visible focus.
5. Update docs. Do not add a control that has no working behaviour.

## Conventions
- Money is integer cents. Times are UTC.
- Anything a client may not see goes through a `viewFor`-style projection on the server.
- Prize or payout code must never be added without legal sign-off and a reviewed migration.
