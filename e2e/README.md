# Browser checks (Chromium)

These drive the real app in a real browser and save screenshots to `e2e/out/`. They also fail on console errors, HTTP 5xx and horizontal overflow on phones.

```bash
npm run build
BILLING_MODE=test WEB_DIST=packages/web/dist npm start      # terminal 1 (demo accounts must be seeded)
cd e2e && npm install && npm run all                          # terminal 2
```

- `creator-and-landing.mjs`: the visitor home (dark and light, desktop and phone, menu open), expands the whole prompt library and **fails if fewer than 50 prompts are visible**, plays a card preview, opens free and locked prompt dialogs, pricing, Academy, then signs in as a demo creator, opens Prompt Studio from a template link (checks the prompt is prefilled), generates a game, opens the builder and map editor, switches plans in test mode and checks no templates stay locked.
- `multiplayer-round.mjs`: two sessions (desktop host, phone guest) create a room, join by link, ready up, start, play a full round over live WebSockets, reach the result and replay. It also checks on the wire that the driver's socket never carried the map or car position.

Chromium comes from `@sparticuz/chromium`, which bundles a binary inside the npm package, so no separate download is needed. This is a convenience for restricted environments. On a normal machine you can use `npx playwright install chromium` instead.
These are not a cross-browser, real-device or screen-reader test.
