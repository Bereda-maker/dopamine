# API reference

Generated from `packages/server/src/routes/*.ts` by `scripts/gen-docs.py`. All paths are under `/api`. JSON in, JSON out. Errors look like `{ "error": { "code", "message", "details?" } }`.

Authentication: an `HttpOnly` `dp_session` cookie (SameSite=Lax) or `Authorization: Bearer <token>`. Mutating requests with a cross-site `Origin` are rejected. Roles: `creator`, `moderator`, `admin`. See SECURITY.md.

Real-time: `GET /ws?code=ROOMCODE` upgrades to a WebSocket for room members. Server messages: `room`, `game`, `chat`, `rejected`, `closed`. Client messages: `{t:'action', action:{type:'MOVE'|'CALL_DIRECTION', actionId, direction}}` and `{t:'ping'}`.

## Account

| Method | Path |
|---|---|
| POST | `/auth/register` |
| POST | `/auth/login` |
| POST | `/auth/logout` |
| GET | `/me` |
| PATCH | `/me/profile` |
| PATCH | `/me/settings` |
| POST | `/me/password` |
| GET | `/me/sessions` |
| DELETE | `/me/sessions/:id` |
| DELETE | `/me` |

## Catalog and discovery

| Method | Path |
|---|---|
| GET | `/categories` |
| GET | `/games` |
| GET | `/search/suggest` |
| GET | `/home` |
| GET | `/games/:slug` |
| POST | `/events` |

## Social, profiles, safety

| Method | Path |
|---|---|
| POST | `/games/:id/${path}` |
| DELETE | `/games/:id/${path}` |
| GET | `/me/library` |
| GET | `/creators/:handle` |
| POST | `/creators/:id/follow` |
| DELETE | `/creators/:id/follow` |
| GET | `/following` |
| GET | `/players/:username` |
| GET | `/friends` |
| POST | `/friends/request` |
| POST | `/friends/:userId/accept` |
| DELETE | `/friends/:userId` |
| GET | `/blocks` |
| POST | `/blocks` |
| DELETE | `/blocks/:userId` |
| POST | `/reports` |
| GET | `/notifications` |
| POST | `/notifications/read-all` |
| POST | `/notifications/:id/read` |
| GET | `/me/moderation` |
| POST | `/appeals` |

## Rooms, invitations, chat, results

| Method | Path |
|---|---|
| GET | `/invite/:code` |
| POST | `/rooms` |
| GET | `/rooms/active` |
| GET | `/rooms/:code` |
| POST | `/rooms/:code/join` |
| POST | `/rooms/:code/leave` |
| POST | `/rooms/:code/ready` |
| POST | `/rooms/:code/settings` |
| POST | `/rooms/:code/start` |
| POST | `/rooms/:code/kick` |
| POST | `/rooms/:code/close` |
| POST | `/rooms/:code/rematch` |
| POST | `/rooms/:code/invite` |
| GET | `/invitations` |
| POST | `/invitations/:id/decline` |
| POST | `/rooms/:code/messages` |
| GET | `/sessions/:id` |

## Creator studio

| Method | Path |
|---|---|
| POST | `/creator/apply` |
| GET | `/creator/application` |
| GET | `/creator/dashboard` |
| GET | `/creator/games` |
| POST | `/creator/validate` |
| POST | `/creator/games` |
| GET | `/creator/games/:id` |
| PUT | `/creator/versions/:vid` |
| POST | `/creator/games/:id/versions` |
| POST | `/creator/versions/:vid/transition` |
| POST | `/creator/versions/:vid/test` |
| GET | `/creator/games/:id/analytics` |
| GET | `/creator/statements` |
| POST | `/creator/statements/:id/dispute` |
| GET | `/prompt-templates` |
| GET | `/creator/studio` |
| POST | `/creator/prompts/check` |
| POST | `/creator/ai/generate` |
| GET | `/creator/subscription` |
| POST | `/creator/subscription/upgrade` |
| POST | `/creator/subscription/cancel` |

## Administration

| Method | Path |
|---|---|
| GET | `/admin/overview` |
| GET | `/admin/users` |
| POST | `/admin/users/:id/moderate` |
| GET | `/admin/creators` |
| POST | `/admin/applications/:id/decide` |
| POST | `/admin/creators/:id/subscription` |
| GET | `/admin/games` |
| GET | `/admin/submissions` |
| GET | `/admin/versions/:vid` |
| POST | `/admin/versions/:vid/review` |
| POST | `/admin/versions/:vid/test` |
| GET | `/admin/reports` |
| POST | `/admin/reports/:id/resolve` |
| GET | `/admin/appeals` |
| POST | `/admin/appeals/:id/decide` |
| GET | `/admin/audit` |
| GET | `/admin/config` |
| PUT | `/admin/config/:key` |
| GET | `/admin/fund` |
| POST | `/admin/fund/run` |

Also: `GET /api/health`, `GET /og/:slug.svg` (share art), and, when the web build is served, `GET /g/:slug` and `GET /join/:code` return the app shell with Open Graph and canonical tags.
