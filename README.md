# Never Have I Ever Sinned

**Confess. Drink. Repeat.** A Berlin nightlife party game by Sin Alma, played on phones. Sister game of sinlash, same stack and look.

## How it plays

- 2 to 12 players join a 4-letter room on their own phones and pick one of the 12 Sin Alma avatars.
- 3 rounds × 6 confessions (editable). Each confession: "Never have I ever …". Everyone taps **I have** or **Never**.
  Answers are **open**: everyone sees who tapped what, live. No take-backs.
- Guilty = drink + 1 sin point. The only sinner in the room (3+ answers) gets +1 bonus.
- After each round the **Biggest Sinner** of that round (ties: all of them) picks a **drinking buddy**.
  All next round, the buddy drinks every time their sinner drinks. No pick in time = random buddy.
- Final: **Biggest Sinner of the Night** (most sin points) and **Saint of the Night** (fewest).

## How it works

- **Cloudflare Worker** (`src/worker.ts`) serves the app from `public/` and routes the API.
- **Room** Durable Object (`src/room.ts`), one per room code: players, phases, alarm timers, answers, sips and sin points.
  Rooms delete themselves 3 hours after the last activity.
- **Content** Durable Object (`src/content.ts`): one global SQLite database for decks, confessions and settings.
  Seeded once from `src/seed.ts` (5 decks × 30). Later changes to the live database go into `contentUpdates()`.
- **Presentation Mode**: open `/?present` (or "Presentation Mode" on the home screen, or the TV chip in the
  lobby, which opens `/?present=CODE`) on a TV, beamer or laptop. The screen joins the room as a spectator
  (`{ t: "present" }` on the room socket, `view(null)` on the server) and shows the code + QR, every confession,
  the live "I have" / "Never" board, who drinks and the sin meter in a 16:9 layout. It never counts as a player
  and can open a new room itself; the first phone that joins becomes the host. Press F for fullscreen.
- **Admin dashboard** at `/admin`, protected by the `ADMIN_TOKEN` secret. Write confessions without the opener;
  the game adds "Never have I ever".
- Avatars and the arcade style are shared with sinlash (`public/img/avatars`, `public/style.css`).

## Develop

```sh
npm install
echo 'ADMIN_TOKEN=dev-admin' > .dev.vars
npm run dev                 # http://localhost:8787 and /admin
npm run simulate            # plays full games (2, 3, 5 players) against the dev server and checks the rules
```

## Deploy

Cloudflare dashboard > Workers & Pages > Create > Import a repository > pick this repo (build command empty,
deploy command `npx wrangler deploy`). Then Settings > Variables and Secrets > add secret `ADMIN_TOKEN`.
Every push to `main` redeploys. Free plan is enough (SQLite Durable Objects are included).

## Shop embed

Add a second game block to the `page.games` template in the Shopify theme and paste the worker URL.
The app reads `?share=<shop page>` so invite links point to the shop.

## Releasing

Bump `BUILD` in `src/build.ts`, `public/app.js` and the `?v=` in `public/index.html` (same value) on every
release that changes the client or the room state. Open tabs reload themselves, old rooms reset to their lobby.
