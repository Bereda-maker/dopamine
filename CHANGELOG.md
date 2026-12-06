# Changelog

## 0.4.0
- 54 prompt templates (30 free, 24 Premium) in all 10 categories, with per-template timing, map style and decoy barriers
- Map generator styles: city grid, corridor, tower, sprawl; decoy barriers that never change the solution
- Gallery-first home: Games | Prompts header toggle, rolling hero headline, Featured / Popular / Recent tabs, category chips, search, animated map previews, detail dialog, Copy prompt, Pricing, Academy (6 guides), legal footer with cookies notice
- Dark-first theme with Light and device options
- Prompt checker fixes: plural obstacle words ("barriers"), more place words
- Fixes found by browser testing: header overflow on phones, hero glow edge and overflow, cropped map previews, squashed dialog preview
- Tests: 35 runtime, 50 core, 56 server, 46 web

## 0.3.0
- Prompt Studio: template gallery (12 templates), guided prompt writing, live validity and quality checks, generation and preview
- Free and Premium creator plans with server-enforced limits; subscription endpoints (test mode and admin grant); admin-configurable price
- Deterministic map generator: always winnable, exactly one winning route
- AI layer reworked: the model writes the story, the platform builds rules and map
- Cinematic UI: landing page, creators page, pricing, Featured / Popular / Recent gallery, motion with reduced-motion fallbacks
- Map markers use shapes plus a text legend
- Fixes found by browser testing: unreadable hero in light theme, internal wrapper text leaking into generated titles, overlapping map labels
- Browser checks in `e2e/`; tests now 35 runtime, 43 core, 51 server, 33 web

## 0.2.0
- Server (Hono): accounts, catalog and discovery, friends, rooms, chat, reports, notifications, creator studio, admin, creator fund simulation
- Real-time hub and WebSocket transport with reconnection handling
- PostgreSQL schema (36 tables) with prize tables locked to simulation
- Web app (React): player, creator and admin applications; design system and component kit
- Game spec validation, AI-assisted drafting with provider abstraction and offline fallback
- Tests: 35 runtime, 26 core, 33 server, 14 web

## 0.1.0
- Monorepo, Getaway Plan runtime
