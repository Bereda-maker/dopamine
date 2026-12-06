# Security

## Implemented
- **Authentication:** scrypt password hashing; random 256-bit session tokens stored only as SHA-256 hashes; `HttpOnly`, `SameSite=Lax` cookie (`Secure` when `COOKIE_SECURE=true`); sessions can be listed and revoked; changing a password signs out other devices; account deletion anonymises the account.
- **Authorization:** role checks (`creator`, `moderator`, `admin`) on every privileged route; creators can only touch their own games; account statuses (restricted, suspended) are enforced server-side, including over WebSockets.
- **Input validation:** zod schemas on every body and query; strict game-spec validation that rejects unknown keys, HTML and scripts.
- **Abuse controls:** in-memory rate limits (global, auth, chat, invitations, AI generation); chat screening (length, links, blocked terms, repeated characters); block and report with snapshots for moderators.
- **Web:** cross-site `Origin` check on mutating requests and WebSocket upgrades; Content-Security-Policy (no inline scripts), `X-Frame-Options`, `nosniff`, no referrer; all user text rendered by React (escaped); Open Graph values HTML-escaped.
- **Prompts and AI:** prompts are validated server-side (length, gibberish, links, markup, injection phrases, prize and gambling words, disallowed content) and sent to the model as quoted data. The model's reply is parsed as JSON, rules and map are replaced by platform-built ones, and the full spec is validated, so a hostile reply cannot change limits or add scripts (tested). Generation is rate limited and quota-limited per creator, and prompt text is stored with each generation for abuse review.
- **Plans:** limits are enforced on the server at generation, create, save and submit. Premium template prompts are never sent to non-Premium viewers (tested).
- **Game integrity:** server-authoritative rules; duplicate action IDs are idempotent; late actions cannot enter an expired turn; per-player views prevent information leaks (tested).
- **Data:** parameterised SQL only; audit log of privileged actions; published game versions immutable by trigger.
- **Prizes:** `prize_rules.enabled` must be false and `prize_ledger_entries.simulated` must be true (CHECK constraints). There is no deposit, purchase, wagering or payout code.

## Not implemented yet (do before any public launch)
- Password reset and email verification (no email provider is connected).
- Multi-factor authentication for admins.
- Real age, identity and location verification (accounts only self-attest 18+).
- File uploads and a malware-scanned asset pipeline (creators cannot upload assets).
- Distributed rate limiting; WAF; secrets manager integration; automated backups and error monitoring (set these up in your hosting).
- Independent penetration test and legal review of Terms, Privacy and creator agreement (the texts in the app are drafts).
- The register and login responses also return the token in JSON for API clients and tests. The web app does not use or store it.

## Reporting a vulnerability
Add a contact address here before launch.
