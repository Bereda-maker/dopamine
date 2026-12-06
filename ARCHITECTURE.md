# Architecture

```
packages/
  game-runtime/  pure TypeScript game engine (no I/O). Getaway Plan rules, maps, per-player views
  core/          shared rules: review lifecycle, creator fund, ranking, chat screening, game spec validation
  server/        Hono API + WebSocket hub + Postgres (PGlite in dev, pg in prod)
  web/           React single-page app (Vite), served by the server in production
```

## Principles
1. **The server is the only authority.** Clients send intentions (`MOVE north`). The server validates identity, role, phase and timing, then decides the result.
2. **Game logic is pure.** `(state, input, now) -> new state + events`. Time and seed are injected, so rounds are deterministic and replayable. Presentation lives in the web app only.
3. **Hidden information is enforced by projection.** `viewFor(state, player)` is the only thing sent to a client. The driver never receives the map, barriers or car position during play. The map is revealed to both players after the round.
4. **Creator games are data, not code.** A game is a validated JSON spec (`core/spec.ts`): unknown keys, scripts, HTML and prize fields are rejected. The runtime interprets it. Today the one template is Getaway Plan, and creators control its text, roles, timing and map.
5. **Prize logic is outside creator control and switched off.** Outcomes carry `simulated: true` and `prize: null` in the type system, and the prize tables are locked by database constraints.

## Request flow for a round
1. `POST /api/rooms` creates a room (code, invite link). A friend opens `/join/CODE`, signs in if needed and joins.
2. Both connect to `/ws?code=CODE`. The hub tracks presence and broadcasts room snapshots.
3. The host starts the round. The hub creates a session from the published version's spec, saves it, and sends each player their own view.
4. Actions arrive over the socket, are serialised per room, validated by the runtime, persisted (state plus events) and broadcast as per-player views.
5. A 500 ms tick settles timeouts and abandons rounds after a 45 s disconnect grace period. Disconnecting freezes the clock.
6. When the round ends the room moves to FINISHED. Players see the result and can replay, which returns the room to the lobby.

## Prompt Studio and plans
`POST /api/creator/ai/generate` runs these steps in order: validate the prompt (`core/promptCheck.ts`, same code as the browser) → check plan (difficulty, template tier) → check the monthly quota under a per-creator lock → ask the model for the *story only* (title, tagline, roles, text) → **platform builds rules from the difficulty preset and the map with `core/mapgen.ts`** → validate the whole spec → record the generation. Only successful generations use quota. The model's reply is treated as untrusted data: it cannot set turns, timing, map size or anything about prizes.

`core/mapgen.ts` places intersections on shared rows and columns, picks a start and a dock exactly `turns` moves apart (so no winning plan can waste a move), then adds barriers only on roads off the intended route until exactly one winning route remains, verified with the same solver the server uses.

Plans (`core/plans.ts`) limit creator tools only: generations, active games, difficulty, turns and map size, Premium templates. The same checks run on create, save and submit, so hand-built games cannot dodge them. Ranking, review order and the creator fund have no plan input.

## Game lifecycle
Each **version** moves through DRAFT, TESTING, SUBMITTED, UNDER_REVIEW, APPROVED, PUBLISHED (plus REJECTED, SUSPENDED, ARCHIVED). Creators cannot skip review. Submitting requires a completed test round. Published versions are immutable (API and database trigger). A new version is always reviewed again while players keep playing the live one.

## Discovery
`core/ranking.ts` scores games from distinct returning players, invited players who finished a round, completion rate and reports, with a decaying boost for new releases. It has no playtime or spend input by design.

## Operational notes
- Live sessions and sockets are held in one server process. Restarting abandons in-progress rounds. Scaling to several instances needs a shared pub/sub (Redis) and sticky routing.
- Rate limits are in-memory per process.
