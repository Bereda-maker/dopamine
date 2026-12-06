# Roadmap and known gaps

## Done
- Prompt library of 54 templates with gallery, tabs, chips, search, previews, copy; Academy; Games | Prompts header; dark-first theme setting
- Prompt Studio, Free and Premium creator plans, deterministic winnable-map generator, cinematic landing and creators pages
- Foundation: monorepo, pure game runtime, shared rules, Postgres schema and migrations
- Getaway Plan with timers, reconnection, hidden information
- Rooms, invitations, chat with moderation, block and report, WebSocket sync
- Player app (home, explore, detail, rooms, results, following, activity, profile, settings, help)
- Creator studio (onboarding, builder with AI draft and map editor, test rooms, review lifecycle, analytics, statements)
- Admin (review, moderation, appeals, users, creators, fund simulation, config, audit)

## Known gaps (honest list)
- **Browser verification is partial.** The main journeys were run in Chromium (`e2e/`): creator flow, a full two-browser multiplayer round, desktop and phone viewports, light and dark themes. Not covered: Safari and Firefox, real devices, screen readers, other screens (admin, settings, profile) in a browser, and any load or WebSocket stability testing.
- **The live AI path is untested.** The Anthropic provider has never been called with a real key. Tests use the offline template writer and mocked providers (including hostile replies). Try it with `ANTHROPIC_API_KEY` set and review the writing quality before relying on it.
- **Premium billing is not connected.** No payment provider, invoices or tax handling exist. Test mode and admin grants stand in. The price is unset.
- **Prompt validation is heuristic.** It catches the obvious (length, gibberish, links, markup, injection phrases, prize and gambling words, a short list of disallowed content) and will have false positives and negatives. Human review of every game still applies.
- **PostgreSQL via `pg` is untested here.** Everything ran on PGlite (real Postgres compiled to WASM). The SQL is standard, but run the suite against a real server (`DATABASE_URL`) before deploying. The Dockerfile and compose file are also untested.
- **54 templates, one game format.** They differ in story, category, difficulty, timing and map style, not in mechanics. New formats need new engines.
- **Not a pixel-exact copy of the reference site.** Only its page text could be read. Card previews are animated maps, not video. A hover-overlay card layout was dropped because it could not be verified in the available browser.
- **"Popular" is based on real generations only**, so it is empty until creators use templates. "Recent" is catalogue order, not dates.
- **One game template.** Creators configure Getaway Plan (text, roles, timing, custom maps). Phaser/Three.js runtimes, other mechanics and a general scene editor are not built.
- **No gameplay video.** The "see how a round plays" preview is a scripted illustration, labelled as such. No asset uploads or imports.
- **Player feedback and ratings are not collected**, so game pages show only real session counts.
- **Solo play and public matchmaking are not offered** (private rooms only), so those modes are not shown.
- **No password reset, email delivery or push notifications.**
- **Share previews use an SVG image.** Some platforms need PNG or JPEG; add a raster generator.
- **Single-instance realtime and rate limiting** (see ARCHITECTURE.md).
- **Legal texts are placeholders.** Identity, age and location verification, payments, prizes and self-exclusion enforcement are interfaces and constraints only.

## Next
1. Extend browser checks to admin, settings and profile; add Firefox and Safari; manual device and screen-reader audit.
   Connect a payment provider for Premium (with tax and refunds) and set the price.
2. Run against managed Postgres; add backups, monitoring and structured logging.
3. Password reset and email; admin MFA.
4. Asset pipeline and a second game template (solo precision challenge, group information game), per the business plan's "three different ways to play".
5. Raster share images, referral attribution for the plan's validation metrics (shares and invites that lead to completed rounds).
6. Only after legal clearance: provider integrations and a reviewed migration for prizes.
