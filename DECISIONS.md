# Decisions

## D1. Monorepo with npm workspaces (2026-11-30)
Shared types between runtime, server and web. Alternatives: pnpm/turborepo (faster, more setup). Revisit when there are 4+ packages.

## D2. Pure, deterministic runtime with injected time and seed
Alternatives: stateful class with timers. Rejected: harder to test, replay and audit.

## D3. Creator games are data, not code
AI output and visual editor produce a validated spec. Alternative: sandboxed scripts. Deferred: much larger security surface.

## D4. Separate player and system entry points
`applyPlayerAction` vs `tick`/`markDisconnected`. Prevents spoofing system events from clients.

## D5. Hand-authored maps for the prototype
Procedural generation deferred. A solver test guarantees each map has exactly one winning plan.

## D6. Backend framework: Hono (proposed, not yet implemented)
Lightweight, good WebSocket support, simple to test. Alternative: NestJS (more structure, more boilerplate). Decide when the server package starts.

## D7. ORM: Drizzle (proposed, not yet implemented)
SQL-close, light. Alternative: Prisma (better tooling, heavier). Decide when the schema work starts.

## D6 (resolved). Backend framework: Hono
Chosen over NestJS: the engine is plain TypeScript, Hono's apps are testable without a network (`app.request`), and the surface is small. NestJS's structure would add ceremony without solving a problem we have.

## D7 (resolved). Database access: plain SQL with a tiny `Db` interface
Instead of Prisma or Drizzle. The schema relies on constraints, partial indexes and a trigger, and the same SQL runs on PGlite (dev/test) and `pg` (production). Revisit if the query surface grows.

## D8. Embedded Postgres (PGlite) for development and tests
Real Postgres semantics (constraints, triggers, jsonb) with zero setup, so integration tests exercise the actual schema. Production uses `DATABASE_URL`.

## D9. Vite + React single-page app instead of Next.js
The server already renders what needs server-side rendering (Open Graph tags for `/g/:slug` and `/join/:code`). A single deployable and simpler hosting outweigh Next.js features we do not use yet.

## D10. Creator games are a validated template spec
Creators configure Getaway Plan (text, roles, timing, custom maps) rather than writing scripts. This keeps review, versioning and sandboxing tractable. More templates come before any scripting.

## D11. Preview is an illustration, not video
No recorded footage exists yet. The detail page shows a scripted example round and says so.

## D12. Private rooms only
Getaway Plan needs exactly two players who know each other. Solo and matchmaking are hidden rather than shown disabled.

## D13. Product call: one primary action
"Play Now" and "Play With Friends" are the same action for a multiplayer-only game, so the page shows one: "Play with a friend".

## D14. The model writes the story; the engine builds the map and rules
LLM-drawn maps were unreliable and could exceed plan limits. The engine now generates maps that are provably winnable with one route, and sets rules from the difficulty preset. The offline writer keeps the studio usable without an API key.

## D15. Plans gate creator tools only
Free and Premium change generation quota, active games, difficulty, map size and prompt library. They never touch ranking, review order or the creator fund, so the existing business model and fairness promises hold. Players never pay.

## D16. Billing in explicit test mode, not faked
No provider is connected. `BILLING_MODE=test` lets the plan switch work without payment and says so in the UI and audit log. Otherwise the upgrade button is disabled. The price is unset config, not an invented number.

## D17. Prompt checks are advisory for quality, strict for safety
Missing a place or a goal lowers a visible score but does not block. Links, markup, injection phrases, prize and gambling requests and disallowed content do block, with a reason the creator can act on.

## D18. Inspiration from MotionSites: structure, not assets
Borrowed patterns: kinetic hero headline, Featured / Popular / Recent gallery with category chips, prompts as browsable products, an upgrade path and a pricing section. Everything is original: the road-map motif, copy, components and colours. Only the page text of the reference site could be read, not its visuals or animations.

## D19. Motion is optional
Kinetic text, the animated route background, marquee, scroll reveals and pointer glow all switch off when the player's device or Dopamine setting asks for reduced motion. The marquee becomes a scrollable row.

## D20. Map markers never rely on colour alone
Start is a ringed circle, dock is a square, barriers carry a "T2" label, and a text legend sits under every map.

## D21. 54 templates, one engine
The brief asked for at least 50 options. Without 50 engines, the honest answer is 54 templates that differ in story, category, difficulty, timing and map style (four map layouts, decoy barriers). The UI and docs say they share one format.

## D22. Gallery-first information architecture
The home page for visitors is the prompt library, with a Games \| Prompts toggle in the header, mirroring the reference's structure. Signed-in players keep a games home. Games remain one click away at /explore.

## D23. Dark by default
Dark is the default theme, with Light and "Match my device" in Settings. Marketing sections that sit on dark artwork carry their own tokens so they read in any theme.

## D24. Card actions are always visible
Copy prompt and Open sit under each preview for mouse, touch and keyboard alike. A hover-only overlay was removed because it could not be verified here and hides actions from touch users.

## D25. Academy content mirrors real behaviour
The six guides describe the checks, difficulties, review path and plan limits as implemented. They must be updated when the product changes.
