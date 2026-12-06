# Dopamine

A creator-powered social games platform. **Creators describe a game in a prompt**, test it with a friend and publish it after review, on a Free or Premium creator plan. **Players** open a shared link, join a friend's private room and play a synchronized multiplayer round. Staff review, moderate and audit everything.

**All results are simulated. No real-money, prize, purchase or payout functionality exists, and the database refuses to store it.** Turning that on needs written legal clearance first (see `SECURITY.md`).

## Run it

Requires Node 20 or newer. No database server is needed in development (embedded Postgres is used).

```bash
npm install
npm run build        # builds the web app
npm start            # server + web on http://localhost:8787
# To try the Premium plan switch without payments (development only):
BILLING_MODE=test npm start
```

For development with hot reload, use two terminals: `npm run dev:server` and `npm run dev:web` (open http://localhost:5173).

Verify everything: `npm run check` (typecheck, all tests, production build).

### Demo accounts (local development only, seeded when `SEED_DEMO=true`)

| Account | Email | Password | Role |
|---|---|---|---|
| Admin | admin@dopamine.local | `ChangeMe-Admin-123` (or `ADMIN_PASSWORD`) | admin |
| Creator "Sacha" | sacha@dopamine.local | `Demo-Password-123` | creator |
| Creator "Nova Studio" | nova@dopamine.local | `Demo-Password-123` | creator |

Players register themselves. To try the multiplayer journey alone, use two browsers (or one normal and one private window) signed in as two different players.

Set `SEED_DEMO=false` and a real `DATABASE_URL` for anything beyond local use. See `.env.example`.

## What is in the box

| Area | Status |
|---|---|
| Player app: Home, Explore (search, filters, sorting), Game detail, entry flow, rooms, gameplay, results, sharing, Following, Activity, Profile, Settings, Help | Built and tested |
| Multiplayer: private rooms with codes and invite links, ready states, host controls, reconnection, room chat with moderation, block and report | Built and tested over real WebSockets |
| Getaway Plan: server-authoritative, hidden information per role, timers, disconnect handling | Built, 35 unit tests |
| **Prompt Studio**: template gallery, guided prompt writing with live validity and quality checks, generation, preview, then builder, test rooms, review lifecycle, analytics, statements | Built and tested |
| **Free and Premium creator plans**: monthly generation quota, active-game limits, difficulty and map-size limits, Premium prompt templates, enforced on the server | Built and tested. Billing itself is not connected (see below) |
| **Prompt library: 54 templates** (30 free, 24 Premium) in 10 categories, browsed in a gallery with Featured / Popular / Recent tabs, category chips, search, animated map previews, detail dialogs and Copy prompt | Built, checked in Chromium |
| Reference-inspired UI: Games \| Prompts header toggle, rolling hero headline, Pricing, Academy (6 guides), legal footer, dark-first theme with light and device options, motion that respects reduced-motion settings | Built, checked in Chromium |
| Admin: overview, review queue, moderation, appeals, users, creators, fund, configuration, audit log | Built and tested |
| Creator fund calculation (25% of positive margin, one point per verified adult per title per month) | Built as a pure, tested function. Simulation only |

## About the 54 prompt templates

Every Dopamine game is the same format: a two-player cooperative getaway. The 54 templates are 54 different **stories, moods, categories, difficulties, timings and map styles** (city grid, long corridor, tall tower, wide sprawl, with different amounts of decoy barriers). They are not 54 different game formats. Each template is checked by the same prompt validator creators face, and each builds a winnable single-route map in its own style. More formats would need new game engines.

## About "as MotionSites"

The layout, information architecture and interaction patterns follow what the reference site shows in its page text: a Sites/Dashboards-style toggle (here Games \| Prompts), nav links with a badge, a "fresh" pill, a rolling headline, Featured / Popular / Recent tabs, category chips, a prompt gallery with preview cards and Copy, an upgrade call to action, Pricing, Academy and a legal footer. Only that text could be read, so this is **not a pixel-exact copy**, and no assets, copy or code were taken. The card previews are animated maps drawn from each template's own layout rather than video.

## Creators, prompts and plans

1. A creator browses the **prompt library** (54 templates), opens one, copies it or sends it to **Prompt Studio**, or writes their own prompt (a live checker scores it and blocks invalid ones), chooses a difficulty and generates.
2. The AI writes the story. **The engine builds the rules and the map**, so every generated game is playable, has exactly one winning route and stays inside the plan's limits. The model cannot override those parts.
3. The creator saves it as a draft, playtests it in a private room with a friend, submits it, and publishes it after review. Players then discover it and play it together.

| | Free | Premium |
|---|---|---|
| Prompt generations per month | 5 | 100 |
| Active games | 2 | 25 |
| Difficulty | Easy, Standard | + Hard, Expert |
| Max turns / intersections | 3 / 10 | 5 / 25 |
| Prompt templates | 30 | all 54 |

Players always play free. **Plans only gate creator tools. They have no effect on discovery ranking, review order or the creator fund**, and the business model in the plan (sweep-coin pack sales, prize costs, 25% creator fund) is unchanged. A test proves ranking has no plan input.

**Billing is not connected.** In normal mode Premium shows "Premium opens soon" and nothing can be bought. With `BILLING_MODE=test` the switch works without taking payment and says so everywhere. Admins can also grant Premium. The price is a config value that has not been set (the app shows "Price to be announced"), so no number has been invented.

## Tests

| Package | Tests | What they cover |
|---|---|---|
| `game-runtime` | 35 | Rules, timers, disconnects, hidden information, idempotency, abandon, custom maps |
| `core` | 50 | Review lifecycle, creator fund, ranking, chat screening, spec validation, prompt validation, plans, templates, map generator and map styles, all 54 templates |
| `server` | 56 | Full API on real Postgres: auth, journey, chat, creator publishing, moderation, authorization, fund, plans and quotas, real WebSocket play |
| `web` | 46 | Accessibility behaviour, loading/error/empty states, prompt composer, prompt library (tabs, chips, search, locked prompts, copy), pricing, header, Academy, theme, map preview |
| `e2e/` | 2 scripts | Real Chromium: creator flow, and a two-browser multiplayer round (one on a phone viewport). See `e2e/README.md` |

## Read next

`ARCHITECTURE.md` · `DECISIONS.md` · `DATABASE.md` · `API.md` · `SECURITY.md` · `DEVELOPMENT.md` · `ROADMAP.md` (includes known gaps) · `CHANGELOG.md`
