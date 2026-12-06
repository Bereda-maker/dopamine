# Database

PostgreSQL 15+. Migrations live in `packages/server/migrations` and are applied automatically at boot (tracked in `schema_migrations`). Development and tests run real Postgres through PGlite (WASM). Production uses `DATABASE_URL` with `pg`.

## Tables (38)

`users`, `user_profiles`, `user_settings`, `auth_sessions`, `roles`, `user_roles`, `creators`, `creator_applications`, `game_categories`, `games`, `game_versions`, `game_reviews`, `game_rooms`, `room_members`, `game_sessions`, `game_players`, `game_events`, `invitations`, `friendships`, `follows`, `favorites`, `blocks`, `chat_messages`, `notifications`, `player_reports`, `moderation_actions`, `appeals`, `eligibility_records`, `prize_rules`, `prize_ledger_entries`, `creator_fund_periods`, `creator_points`, `creator_statements`, `audit_logs`, `analytics_events`, `platform_config`, `creator_subscriptions`, `prompt_generations`

## Design decisions

- **Versioned games.** `games` is the catalog identity; `game_versions` holds each immutable spec. `games.published_version_id` points to what players get. A trigger blocks changing `spec` once a version leaves DRAFT/TESTING, so a published version can never be edited in place.
- **Review trail.** `game_reviews` records every decision with the reason the creator sees. `audit_logs` records privileged actions.
- **Prizes are locked at the schema level.** `prize_rules.enabled` has `CHECK (enabled = false)` and `prize_ledger_entries.simulated` has `CHECK (simulated = true)`. Turning real prizes on needs a deliberate, reviewed migration after legal clearance.
- **Eligibility** (`eligibility_records`) has AGE, IDENTITY and LOCATION rows per user, all UNVERIFIED because no provider is integrated. The creator fund only counts users with AGE and IDENTITY VERIFIED.
- **Creator fund** is stored per period (`creator_fund_periods`, `creator_points`, `creator_statements`) with the full calculation steps in JSON, so statements are auditable and disputable. All rows are marked `simulated`.
- **Test sessions** are flagged `is_test` and excluded from every public stat and from the fund.
- **Friendships** store one row per pair with `user_a < user_b` to avoid duplicates. Blocks are directional but enforced both ways.
- **Game state** is saved as JSON in `game_sessions.state` after every change, with each event appended to `game_events` (unique per session and sequence).
- Money is integer cents everywhere. Timestamps are `timestamptz`.
- Ranking stats are computed with SQL aggregates on read. Fine for a curated catalog; materialise them before the catalog grows large.
- Not modelled yet: `game_assets` (no uploads), player ratings, email outbox.
