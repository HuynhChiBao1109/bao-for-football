<div align="center">

<img src="apps/mobile/assets/brand/b4f-mark.svg" alt="B4F" width="168" />

# Bao For Football

**B4F** is an online football management game. You found a club, pick a line-up and tactics,
then watch an 11-a-side match play out live.

</div>

## Name and identity

The full name is Bao For Football and the short name is **B4F** (the 4 is read "for"). The app, its
icon and the documentation all use the short name.

| | |
| --- | --- |
| Primary colour | Cyan `#10C4EE` on white `#FFFFFF`, with ink-blue text `#0A2533` |
| Logo | The letters B4F on a cyan plane that leans with the lettering, the 4 in white |
| Logo files | [apps/mobile/assets/brand](apps/mobile/assets/brand) (SVG sources), `apps/mobile/assets/images` (PNG app icons) |
| Full palette | [apps/mobile/src/theme/index.ts](apps/mobile/src/theme/index.ts), with usage rules in [apps/mobile/AGENTS.md](apps/mobile/AGENTS.md) |

The game's interface and story are written in Vietnamese, and so are most of the documents linked
below.

## The game

The player is the head coach. A new account picks one of twenty default clubs, names the club and the coach,
receives that club's 20 players, and is walked through the first match by an assistant.

Matches are not computed in advance. The server simulates them tick by tick: each tick is produced
from the state of the previous one plus the coach's orders, then sent to viewers over Socket.IO. A
tactical change made during a match takes effect on the next tick.

| Part | Status | What it is |
| --- | --- | --- |
| Story | Playable | 5 chapters, 50 stages. Each stage is a match with its own objectives, with dialogue before and after |
| Tour (Du đấu) | Playable | Friendlies across 8 countries. Beating every club in one country unlocks the next |
| Line-up and tactics | Playable | Formation, each player's position and the coach's playing style, all adjustable during a match |
| Leaderboard | Playable | The ten clubs whose starting XI has the highest overall |
| Players | Playable | Stats, individual skills and a personal playing style. They level up with EXP from matches or training cards |
| Gacha | Playable | Draw on banners to recruit players |
| Shop | Playable | Buy training cards with the club budget |
| 7-day login reward | Playable | A gift each day. Days 1 and 7 give a special player |
| PvP | Not built | Only a "coming soon" screen |
| Training ground | Not open | The server code exists, the app has no way in yet |
| Leagues and championships | Not built | |

The detailed rules of each part are in [logic.md](logic.md), section 1.

## What is in the repository

```
apps/
  server/    API, match simulation engine, Socket.IO (NestJS)
  mobile/    mobile app (Expo, React Native)
story/       text and artwork for Story mode, read directly by the server
scripts/     data generation, image generation, Docker start-up
deployments/ docker-compose for MySQL, Redis and the API
```

The two apps are independent and each folder has its own `package.json`. There is no workspace at
the root, so install and run commands inside each folder.

| App | Main technology |
| --- | --- |
| `apps/server` | NestJS 10, TypeORM, MySQL 8, Redis, Socket.IO (MessagePack packets), Swagger |
| `apps/mobile` | Expo SDK 58, React Native, expo-router, TanStack Query |

The earlier web client (`apps/web`) is no longer in the repository. Its types, hooks and API calls
live on in `apps/mobile/src`, which is why [logic.md](logic.md) and [ui.md](ui.md) still mention
`apps/web` paths.

## Running locally

You need Node.js 22 or later, MySQL 8 and Redis 7. The last two are available through
docker-compose.

**1. Environment variables.** Copy `.env.example` at the root to `.env` and edit it for your machine.

```bash
cp .env.example .env
```

**2. MySQL and Redis.**

```bash
docker compose --env-file .env -f deployments/docker/docker-compose.yml up -d mysql redis
```

**3. Server.** The first run creates the database and its tables.

```bash
cd apps/server
npm install
npm run dev
```

The API is at `http://localhost:3001` (change it with `HOST_PORT`) and the Swagger docs are at `/api`.

**4. Data.** Run this once after the server has created the tables, and again whenever you pull code
with new migrations.

```bash
cd apps/server
npm run migration:run   # schema and data changes (TypeORM)
npm run migrate         # loads countries, leagues, clubs, players, skills, banners and BOT teams
```

`npm run migrate` also creates a default admin account (see `migrateAdminUser` in
`apps/server/src/database/migrations/migrate.js`). Change its password before deploying anywhere real.

**5. App.** Set `EXPO_PUBLIC_API_BASE_URL` in `apps/mobile/.env.local` to point at your server, then:

```bash
cd apps/mobile
npm install
npx expo start
```

More detail is in [apps/mobile/README.md](apps/mobile/README.md).

## Common commands

| Where | Command | What it does |
| --- | --- | --- |
| `apps/server` | `npm run dev` | Runs the server and reloads on code changes |
| | `npm run build`, then `npm run start:prod` | Production build and run |
| | `npm run test:match` | The match engine tests |
| | `node --test test/*.test.js` | Every test, including Story and Tour |
| | `npm run sim:batch` | Simulates 200 matches and compares them with the baseline |
| | `npm run sim:baseline` | Records a new baseline after an intended change |
| `apps/mobile` | `npx expo start` | Runs the app |
| | `npm run typecheck`, `npm run lint` | Type check and lint |
| | `npm run sync-assets` | Rewrites the image registry after adding or removing images in `assets/game` |

## Changing the match engine

The engine lives in `apps/server/src/modules/match`. Every change goes through two checks:

1. `npm run sim:batch`. The same seed always produces the same match, so a change that only
   rearranges code must produce exactly the same matches as before. For a gameplay change, read the
   stats table to see how far the numbers moved.
2. `node --test test/*.test.js`.

When a gameplay change is intended, record the new baseline with `npm run sim:baseline`.

## Writing Story content

The text, the story bible and the artwork are all in the `story/` folder. The server reads
`story/story.md` directly and reloads it when the file changes, so editing the story needs no
rebuild. How to write stages and add artwork is covered in [story/README.md](story/README.md).

## Documentation

All of these are in Vietnamese except `apps/mobile/AGENTS.md`.

| File | Contents |
| --- | --- |
| [logic.md](logic.md) | What the code does today: game modes, pitch, ball, players, tactics, skills, movement AI, server, rendering. Includes a "known issues" section |
| [plan.md](plan.md) | The engine development plan, phase by phase |
| [scenarios.md](scenarios.md) | A catalogue of on-pitch situations and the expected decisions, used as the brief for tests |
| [ui.md](ui.md) | The interface system of the old web client (red and black), kept for reference |
| [issue.md](issue.md) | Notes on problems found while play-testing |
| [story/README.md](story/README.md) | How to write chapters, stages and dialogue, and how to add Story artwork |
| [apps/mobile/README.md](apps/mobile/README.md) | How to run the mobile app |
| [apps/mobile/AGENTS.md](apps/mobile/AGENTS.md) | Code structure and design rules of the mobile app |

## Environment variables

| Variable | Used by | Meaning |
| --- | --- | --- |
| `HOST_PORT` | Server | API port, 3001 by default |
| `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_DATABASE`, `MYSQL_USER`, `MYSQL_PASSWORD` | Server | MySQL connection |
| `REDIS_HOST`, `REDIS_PORT` | Server | Redis connection |
| `JWT_SECRET` | Server | Key that signs login sessions. Set your own value in production |
| `SOCKET_WIRE_FORMAT` | Server | Socket.IO packet format: `msgpack` (default) or `json` |
| `MATCH_SNAPSHOT_DEBUG` | Server | `true` adds the AI's debug data to every match frame |
| `DB_DROP_UNMAPPED_TABLES` | Server | `true` drops every table that no longer has an entity at start-up. Leave it `false` unless you mean to clean up tables |
| `STORY_FILE`, `STORY_ART_DIR` | Server | Where to read the story text and artwork from. Leave empty to use the `story/` folder |
| `EXPO_PUBLIC_API_BASE_URL` | Mobile | API address. Leave empty to use the production server |
| `EXPO_PUBLIC_SOCKET_WIRE_FORMAT` | Mobile | Must match the server's `SOCKET_WIRE_FORMAT` |

The `VITE_*` variables in `.env.example` belong to the old web client.

## Deployment

[deployments/docker/docker-compose.yml](deployments/docker/docker-compose.yml) declares MySQL, Redis
and the API (port 3001). The `story/` folder is mounted into the API read-only, so editing the story
or its artwork does not need a new image.

```bash
sh scripts/start-docker.sh
```

The script starts MySQL, waits until it is ready, creates the database if it is missing, then builds
and runs every service in the compose file. It reads `.env` at the root if there is one.
[Jenkinsfile](Jenkinsfile) pulls the `master` branch and runs this same script.

> The compose file still declares a `frontend` service built from `apps/web`. That folder is no
> longer in the repository, so remove the `frontend` service from the compose file first, or the
> build step will stop there.

The production API is at `apifootball.b4f.site`. The mobile app points there when
`EXPO_PUBLIC_API_BASE_URL` is not set.
