# Raja Rani — online multiplayer

The classic chit game, played live with friends from any phone or browser.
Create a private room, share the 6‑character Room ID, deal the cards, and hunt down the chain:
**Raja → Rani → Mandri → Police → Thief**. A wrong guess can swap cards, and money adds up over the rounds.

## Quick start

```bash
npm install
npm run build      # builds the web app into client/dist
npm start          # http://localhost:4000
```

No database setup is needed locally: without `DATABASE_URL` the server runs an embedded PostgreSQL
(PGlite) stored in `server/data/`. Accounts, rooms, history and scores persist across restarts.

**Development** (hot reload, two processes): `npm run dev`, then open http://localhost:5173.

**Play on the same Wi‑Fi:** run `npm start` and have friends open `http://<your-computer's-IP>:4000`.

**Test with bots:** create a room in the browser, then fill the other seats:

```bash
node server/scripts/bots.js <ROOM_ID> 4
```

## Deploy so friends can play from anywhere

The app is one Node process that serves the web app, the REST API and the websockets, so any
Node host with websocket support works.

| Option | How |
|---|---|
| **Render** (easiest) | Push this folder to GitHub → Render → *New → Blueprint* → pick the repo. `render.yaml` creates the web service **and** a PostgreSQL database, and generates `JWT_SECRET`. |
| **Docker + Postgres** | `JWT_SECRET=$(openssl rand -hex 32) docker compose up -d` → port 4000. |
| **Docker, embedded DB** | `docker build -t raja-rani . && docker run -p 4000:4000 -v rr-data:/data -e JWT_SECRET=… raja-rani` |
| Railway / Fly.io / a VPS | Build `npm ci && npm run build`, start `npm start`, set the env vars below. |

Environment variables:

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string. Unset → embedded PGlite in `DATA_DIR`. |
| `JWT_SECRET` | Secret for login tokens. Unset → one is generated and kept in the database. |
| `PORT` | Default `4000`. |
| `DATA_DIR` | Where the embedded database lives (default `server/data/pgdata`). |
| `PGSSL` | `require` / `disable` to override automatic SSL detection for Postgres. |

> Free hosting tiers sleep when idle; the first visit after a while takes a few seconds to wake up.
> Live rooms are snapshotted to the database, so a restart restores games in progress.

## How a round works

1. **Deal** — every player gets a secret card. The Raja is announced to everyone.
2. **Hunt** — the seeker taps the player they think holds the next role in the chain.
   - **Correct:** that player is revealed and becomes the new seeker.
   - **Wrong:** the host‑chosen rule applies (below).
3. **Catch the Thief** — when only one hidden card is left, it is revealed automatically.
4. **Score** — everyone earns the amount on the card they hold at the end (minus any penalties).
   Totals carry across rounds; the highest total after the last round wins.

### The table

The game is set in a moonlit palace court. Players appear as gold-framed portraits around a royal rug, with you and your card at the bottom and the others going clockwise (with 5 players: top-left,
top-right, middle-left, middle-right). The centre always shows who is hunting whom (e.g. *Raja ↓ Rani ?*) and the timer.
Every move is animated between the two seats: an arrow from the seeker to the accused, which turns green or red when
it lands, and on a swap the two cards fly to each other's seats. When the last round ends the game stops and the final
screen highlights the **highest** and **lowest** player, with each player's games played, wins and win rate.
The host can also end a game early from the leave menu.

### Your profile

Home and Profile show your name, games, wins, win rate and money earned. Tap your name to change it (it's also your
sign‑in name; past games keep the old name).

### Host settings

- **Roles:** rename, reorder (priority), enable/disable, add up to 10 or remove, set each amount, and pick an icon and colour.
- **Players:** room size, up to one player per enabled role. With fewer players than roles, the deck
  uses the top roles plus the last one, so the chain still ends on the Thief.
- **Rounds:** 1–20.
- **Wrong‑guess rule:**
  - *Classic swap*: the accused takes the seeker's card and becomes the seeker; the seeker gets the accused's hidden card.
  - *Turn reset*: all hidden cards are secretly reshuffled and the seeker guesses again.
  - *Penalty & retry*: the seeker loses a set amount, the accused is cleared, and the seeker guesses again.
- **Misses before reveal:** after N wrong guesses in one hunt, the target reveals themselves (prevents endless swapping).
- **Turn timer:** off or 20–90s; when time runs out the server picks at random. Offline players are always auto‑played after 20s, so a game never stalls.
- **Late joiners:** locked by default. When allowed, newcomers watch and are dealt in next round.
- **Save as my default:** reuse your setup for future rooms.

## Architecture

```
client/  React 19 + Vite, mobile-first web app (with a web app manifest for add-to-home-screen)
  src/state/room.jsx     one socket per user; renders whatever state the server pushes
  src/screens/           Auth, Home, Create, Customize, Join, Room/{Lobby, Deal, Game, RoundResult, Final, Scores}, History, Profile
server/  Node + Express + Socket.IO
  src/game/engine.js     pure game rules (deal, guess, swap/reshuffle/penalty, scoring, per-player views)
  src/game/config.js     defaults, presets, strict validation of host settings
  src/rooms.js           authoritative room manager: lobby, turns, timers, reconnects, persistence
  src/db.js              PostgreSQL (pg) or embedded PGlite; same SQL for both
  src/auth.js            bcrypt passwords, JWT sessions, login rate limiting
```

**Game integrity:** the server holds the only copy of the cards. Each player gets a personalised view
that contains their own card and publicly revealed cards only. All moves are validated server-side
(turn, phase, legal target), scores are computed on the server, and every room action runs through
a single queue, so simultaneous clicks or timer expiries can't race. Only the host can change
settings, remove players or start the game.

## Tests

```bash
npm test
```

Covers the rules engine (900 randomised games across all rules, card-privacy checks, validation),
a real-socket game with five bots (joining, host-only controls, privacy, 3 scored rounds, history,
late-join lock, kick, reconnect, offline auto-play), and room restore after a server restart.
Set `TEST_DATABASE_URL` to run the multiplayer suite against an external PostgreSQL server.
