# Retro Game

One app and one account for several games. Friends play together from their own phones, or around one phone without internet.

| Game | Players | In short |
|---|---|---|
| **Raja Rani** | 3–10 online, 3–5 on one phone | The classic chit game: **Raja → Rani → Mandri → Police → Thief**. A wrong guess can swap cards, and money adds up over the rounds. |
| **WWE Cards** | 2–8 | Trump cards with 200 wrestlers. Call your best stat, win everyone's card, and collect the whole deck. |
| **Paper Bingo** | 2–8 | The school notebook game with the numbers 1 to 25. Take turns calling a number; five lines on your own sheet cross out B-I-N-G-O. |
| **Ace in Cards** | 2–8 | The South Indian game Ace, also known as Kazhudhai (Donkey), with a full pack of 52 cards. Follow the suit, or cut. The last one holding cards loses the round and gets its penalty card. |

**Version 2.0.0** is the first with all four games. The server in this repository runs at `https://raja-rani-game-r9p6.onrender.com`. This repository holds everything that makes the app: the server, the website and the React Native phone app in `mobile/`. The finished APK is shared by itself. [Releasing](#releasing) has the steps for the next version.

## Quick start

```bash
npm install
npm run build      # builds the website into client/dist
npm start          # the game server, on http://localhost:4000
```

No database setup is needed on your own computer: without `DATABASE_URL` the server runs an embedded PostgreSQL (PGlite) stored in `server/data/`. Accounts, rooms, history and scores are kept when it restarts.

**See the phone app in a browser** (needs the server above running):

```bash
cd mobile
npm install
EXPO_PUBLIC_SERVER_URL=http://localhost:4000 npx expo start --web    # http://localhost:8081
```

**Fill a room with test players.** Create a room in the app, then use its code:

```bash
node server/scripts/bots.js <ROOM_CODE> 4        # Raja Rani
node server/scripts/wwe-bots.js <ROOM_CODE> 3    # WWE Cards
node server/scripts/bingo-bots.js <ROOM_CODE> 3  # Paper Bingo
node server/scripts/ace-bots.js <ROOM_CODE> 3    # Ace in Cards
```

## The app

1. **Sign in once.** The first screen belongs to Retro Game, not to one game. The same account works in every game.
2. **Pick a game** on the dashboard. If you left a room or a match open, the dashboard offers to take you back to it.
3. **Inside a game** you find everything that belongs to it: create a room, join with a code, Pass & Play, rules, history and how to play. The button with four dots at the top left goes back to all games.

What every game has:

- **Rooms** with a six-character code. Whoever creates a room is the host: only they change the rules, remove players and start. If the host is gone for 45 seconds (a lost connection, or a long chat in another app), someone who is there stands in, and the host gets the room back on returning. Only a host who leaves the room gives it up for good.
- **Voice chat**, described [below](#voice-chat).
- **Pass & Play:** everyone around one phone, without internet. The phone must have signed in once before. The player whose turn it is sees their cards or sheet only after taking the phone. A match is saved after every step and can be carried on later.
- **Upright screens.** The phone turns sideways only while a match is being played.

The website the server hosts (`client/`) is the older Raja Rani site, without voice and without the other games.

## WWE Cards

### How a match works

1. **Deal.** The server shuffles the deck and deals it face down, one card at a time. From then on nobody can change the order, look ahead or skip a card. An arrow spins and picks who starts, at random.
2. **Call a stat.** Whoever has the turn sees their top card large in the middle and taps one of its stats: rank, fights, chest, biceps, height or weight. The tap is the move; there is no confirm step.
3. **Compare.** Everyone's top card comes to the middle and turns over. For **rank the lowest** number wins, for everything else the highest.
4. **Collect.** The winner takes all the cards on the table and puts them under their own pile, then calls next.
5. **Win.** With no cards left you are out. Whoever holds every card is the champion.

**Out of time.** A tap before zero always counts. If there was none, the game calls one of the card's stats at random (the host can choose another rule).

**Ties.** The cards wait in the pot, everyone plays their next card, and whoever wins that takes the pot too. If only one of them still has a card, they take the pot. If none of them has, the cards just shown decide it on their other stats, in the order printed on the card; if all of those are level too, the caller takes it.

**Leaving.** A player who leaves during a match gives their cards to the pot. An offline player's turn is played for them after 20 seconds, and they can come back into the match.

### What the host can choose

| Rule | Choices (the first is the default) |
|---|---|
| Card set | Superstars (the 200 originals), or a set of your own |
| Cards to play with | All, up to **48** per match, or fewer. A bigger set is drawn from at random, so every match has a different mix. |
| Players | Up to 8 |
| Time per turn | 45 seconds (10–120) |
| Out of time | Random stat · lose the turn · lose the card |
| Ties | Next card, new stat · next card, same stat · tied players only |
| Who calls next | Round winner · around the table |
| Cards left over | Dealt out · into the pot |
| Open cards | Off · on (everybody sees each player's top card) |
| Rounds | Until one player has every card · a limit of 5–500 (most cards wins) |

### The cards

- **The 200 original cards are fixed.** Nobody can change their names, stats or photos, in the built-in set or in a copy of it. The server refuses it, puts the originals right again every time it starts, and a test fails if one of them is changed in the code.
- **Players can add their own.** *Card manager → New card set* starts from the 200 originals or from an empty set. In a set of your own you can add wrestlers with stats and a photo, change or delete the ones you added, and choose which cards are in the deck. A set without originals can also have its own stats.
- **New originals for everyone** go at the **end** of the list in `server/src/games/wwe/superstars.js`:
  1. Add a row after the last one. Never change, move or delete a row: a card is known by its place in the list.
  2. Put its photo in `mobile/assets/wrestlers/` as a JPEG of 720 × 641, like the others. The file name is the wrestler's name in small letters with dashes, for example `john-cena.jpg`.
  3. Add the photo to `PHOTOS`, and who took it to `CREDITS`, in `mobile/src/games/wwe/photos.js`.
  4. Run `npm run copy-rules` and `npm test`.
- **Without a new release,** the accounts named in the server's `ADMIN_USERS` setting can add cards for everyone from inside the app.

**Photos.** All 200 are real photos from Wikimedia Commons, under licences that allow this use: Creative Commons Attribution (68), Attribution-ShareAlike (92), public domain (38) and CC0 (2). Most licences ask for credit, so the app names the photographer on each card's page and under *Card manager → Photo credits*. Keep that list. Many of the public domain photos are only known to be free of copyright in the United States.

**Before you sell or publish the app:** the photo licences cover copyright in the pictures only. The WWE name, the wrestlers' names and their likenesses belong to WWE and the wrestlers, and need their permission. The stats are sample values for play.

## Paper Bingo

### How a match works

1. **Sheets.** When the host starts, the server writes a 5 × 5 sheet for every player: the numbers 1 to 25, each once, in a random order, and never two sheets alike. Nobody can write on a sheet, change it or ask for another one.
2. **Who starts.** A pencil spins and stops at one of the players, at random. From there the turns go round in the order of the player list, again and again. A round is over when everyone has called once.
3. **Call a number.** On your turn, tap a free number on the slips or on your own sheet. One tap is the call, and it can't be taken back. Each number can be called once.
4. **It is crossed out for everyone.** The number is shown large in the middle, flies to every player and gets an X on every sheet at the same moment. Nobody has to look for it.
5. **Lines.** Five in a row, a column or a corner-to-corner diagonal: 12 lines are possible. Each counts once, and one number can complete several at a time. A complete line is coloured in, and the next letter of B-I-N-G-O is crossed out in the same colour.
6. **BINGO.** The first player with five lines wins, and the match ends there.

**Out of time.** A tap before zero always counts. If there was none, the game calls a random free number.

**Leaving.** The others play on without that player; the last one left wins. An offline player's turns are played for them after 15 seconds, and they can come back to the same sheet with every mark on it.

**Your sheet is private.** While a match runs, a phone is only ever sent its own player's sheet. Of the others it knows how many lines they have, not which ones, because a line would give five of their numbers away. When the match is over everybody sees the winner's sheet. The history stores all sheets, but shows a player only their own and the winner's.

### What the host can choose

| Rule | Choices (the first is the default) |
|---|---|
| Room name | Empty, or up to 24 letters |
| Players | Up to 5 (2–8) |
| Time per turn | 30 seconds (10–120). In Pass & Play it can be off. |
| Two finish on the same number | Shared win · most lines · whoever called it (or the next one in turn) |
| Who starts | Picked at random · first in the list |

The number of players never changes the sheet. The size of the grid and the numbers on it come from `MODES` in `server/src/games/bingo/config.js`. The rules and screens work for other sizes too, so a 6 × 6 game with 1–36 or a 7 × 7 game with 1–49 is one more line there, plus a choice for it on the rules screen.

**The history** keeps the room, the players and their turn order, every sheet, every call with who made it, every line, the winner, and when the match started and ended.

## Ace in Cards

### How a round works

1. **Deal.** The server shuffles all 52 cards and deals them out as evenly as they go. The one card more that some players get moves on to others in the next round.
2. **The Ace of Spades goes first.** The game puts it on the table for whoever has it. Everyone adds a spade, or any card if they have none. These first cards are out of the round.
3. **Follow the suit.** The leader plays any card, and the others play the same suit if they can, clockwise. One tap plays a card. When all have followed, the cards are out of the round, and whoever played the highest one leads next. Aces are the highest, twos the lowest.
4. **Cut.** Whoever has no card of that suit plays any other one. That ends the turn at once, and the player with the highest card of the suit has to take all the cards on the table. They lead next.
5. **Safe.** With no cards left you are safe. The first one safe wins the round. If you should lead but have no cards, the next player does.
6. **The last one with cards loses the round** and gets its penalty card. If the last ones run out in the same turn, the one with the highest card loses.

**Out of time.** A tap before zero always counts. If there was none, the game plays a random card that is allowed. After two turns in a row like that it waits only 5 seconds for that player, until they play a card themselves again.

**Leaving.** That player's cards go out of the round and the others play on. If only one other player still had cards, the one who left loses the round. An offline player's turns are played for them after 10 seconds, and they can come back to their cards.

### The penalty cards

Which card a round costs depends only on its number, never on the player: round 1 the Ace of Spades, then the Aces of Clubs, Diamonds and Hearts, then the four Kings in the same order, the Queens, and so on down to the Two of Hearts in round 52. Each player's penalty cards lie next to their name for everyone to see. The button with the cards at the top right shows who has which, the whole sequence, and every round so far.

**Losing a round puts nobody out by itself.** That only happens if the host sets a limit.

### What the host can choose

| Rule | Choices (the first is the default) |
|---|---|
| Players | Up to 5 (2–8) |
| Rounds, and with them the last penalty card | 4, the four Aces (1–52) |
| Time per turn | 20 seconds (10–120). In Pass & Play it can be off. |
| Penalty limit | None · a number of penalty cards (1–12) · a set of them |
| Sets | Two, three or all four of a kind · two of the same suit · one of every suit |
| When a player reaches the limit | They are out and the others play on · the match ends |

**Who wins:** the fewest penalty cards after the last round. If that is equal, whoever won more rounds, and after that they share it. If all others are out, the last one left wins.

The result of a round stays up for about 17 seconds. The host can go on sooner.

**The history** keeps the players, their order, and for every round the winner, the loser, the order in which the others were safe, and the cards the loser was left with. *Statistics* adds it all up and shows which of the 52 penalty cards a player has been given.

**The cards.** The Jacks, Queens and Kings are the classic English figures drawn by Dmitry Fomin, from Wikimedia Commons (*English pattern king of spades.svg* and the others), under CC0: free to use, also in an app you sell. They are recoloured for this game, and the app names the artist at the end of the rules. Everything else on the cards was made for this game. All 52 are pictures in `mobile/assets/ace/`; the scripts that draw them are in `mobile/art/`.

### Where each part is

| Part | Server (`server/src/games/ace/`) | Phone (`mobile/src/games/ace/`) |
|---|---|---|
| Card deck, distribution | `deck.js` | `PlayingCard.js`, `Dealing.js`, `Hand.js` |
| Rounds, turns, following and cutting | `engine.js` | `Match.js`, `Trick.js`, `Middle.js` |
| Penalty cards and limits | `penalty.js` | `Stake.js`, `Penalties.js` |
| Winner | `winner.js` | `Final.js`, `Cascade.js` |
| Round result, history, statistics | `record.js`, `index.js` | `RoundResult.js`, `MatchDetail.js`, and `history.js`, `stats.js` in `app/(app)/ace/` |
| Home, rooms, lobby | `rooms.js`, `config.js` | `app/(app)/ace/`, `Lobby.js`, `Rules.js` |

## Raja Rani

### How a round works

1. **Deal** — every player gets a secret card. The Raja is announced to everyone.
2. **Hunt** — the seeker taps the player they think holds the next role in the chain.
   - **Correct:** that player is revealed and becomes the new seeker.
   - **Wrong:** the host‑chosen rule applies (below).
3. **Catch the Thief** — when only one hidden card is left, it is revealed automatically.
4. **Score** — everyone earns the amount on the card they hold at the end (minus any penalties).
   Totals carry across rounds; the highest total after the last round wins.

### The table

The game is set in a moonlit palace court. Players sit around the edges, with you and your card at the bottom and the others going clockwise. The centre always shows who is hunting whom (e.g. *Raja ↓ Rani ?*) and the timer. Every move is animated between the two seats: an arrow from the seeker to the accused, which turns green or red when it lands, and on a swap the two cards fly to each other's seats. After the last round the final screen highlights the **highest** and **lowest** player, with each player's games played, wins and win rate. The host can also end a game early from the leave menu.

### Host settings

- **Roles:** rename, reorder (priority), enable/disable, add up to 10 or remove, set each amount, and pick an icon and colour.
- **Players:** room size, up to one player per enabled role. With fewer players than roles, the deck
  uses the top roles plus the last one, so the chain still ends on the Thief.
- **Rounds:** 1–20.
- **Wrong‑guess rule:**
  - *Classic swap*: the accused takes the seeker's card and becomes the seeker; the seeker gets the accused's hidden card.
  - *Turn reset*: all hidden cards are secretly reshuffled and the seeker guesses again.
  - *Penalty & retry*: the seeker loses a set amount, the accused is cleared, and the seeker guesses again.
- **Misses before reveal:** after N wrong guesses in one hunt, the target reveals themselves (prevents endless swapping). Whoever made the last wrong guess scores ₹0 for the round. The player they wrongly accused keeps the card they got in the swap, and is paid for it.
- **Turn timer:** off or 20–90s. If the hunter runs out of time, they score ₹0 for the round, the card they were hunting is revealed, and that player hunts next. Offline players time out after 20s, so a game never stalls. In Pass & Play the clock stands still while the app is in the background, for example during a phone call.
- **Tap to accuse:** one tap on a player sends the guess (no confirm step). A double tap still counts as one guess.
- **Late joiners:** locked by default. When allowed, newcomers watch and are dealt in next round.
- **Save as my default:** reuse your setup for future rooms.

A player who leaves keeps their name and money on the scoreboard. If fewer than three are left when a round is over, the money so far decides the game.

## Voice chat

Tap the mic next to your name to talk; tap again to stop. Long-press it, or tap the label beside it, to choose who hears you: **everyone**, or **one player privately**. A private talk is sent only to that player's phone; the others see a "private" tag, but not who it's for. A green badge marks who is talking, a gold one means someone is talking only to you. The speaker button turns everyone's voices off on your phone. In Pass & Play there is no voice, because everyone is in the same place.

- Voices travel directly between phones, encrypted (WebRTC). The server only helps them connect and checks that both players are in the same room.
- While your mic is off, nothing is sent at all. If the player you're talking to privately leaves, your mic switches off rather than falling back to everyone.
- Phones on the same Wi-Fi, or on most home networks, connect directly. Strict networks (some mobile data, offices) need a relay: set the `TURN_*` variables below.
- In a browser, voice works on `https://` or `localhost` only. It is hidden in Expo Go, which lacks the native code for it.

## Releasing

Nothing here happens by itself. Do the steps in this order, because the new app needs the new server.

**1. Test.** `npm test` must pass.

**2. Put the code on GitHub.** The Render service `raja-rani-game` is connected to the repository [Harishsenthil01/retro-game](https://github.com/Harishsenthil01/retro-game) (called `raja-rani-game` until 24 December 2026). It is public and holds the server, the website and the phone app. The signing key (`mobile/credentials/`), the local database (`server/data/`) and the APKs are left out by `.gitignore`; keep it that way.

If this folder has fallen behind GitHub, for example after an upload through the website, join them first. No file changes, here or there:

```bash
git fetch origin && git reset origin/main
```

Then:

```bash
git add -A
```

```bash
git commit -m "What has changed"
```

```bash
git push origin main
```

If the push is refused because git is signed in with another GitHub account, upload through the website instead. This makes a folder with exactly the files that may be public:

```bash
git ls-files -co --exclude-standard | rsync -a --files-from=- ./ ~/Desktop/retro-game-upload/
```

On GitHub, signed in as the owner, choose **Add file → Upload files** and drag in everything from that folder, at most 100 files at a time. Below it choose **Create a new branch**, and merge the pull request when everything is there: Render deploys whatever arrives on `main`, and this way it never gets half of it. Never drag in the project folder itself: it also holds the local database and the signing key.

**3. Deploy.** On [dashboard.render.com](https://dashboard.render.com) open `raja-rani-game` → **Events** and see whether the deploy has started by itself. If not: **Manual Deploy → Deploy latest commit**. The new database tables are created on the first start; existing accounts, games and scores stay as they are. Check that `https://raja-rani-game-r9p6.onrender.com/api/health` answers.

Phones with the older app keep working with the new server.

**4. Build the APK** and send it to people: see [mobile/ANDROID_RELEASE.md](mobile/ANDROID_RELEASE.md).

**Hosting it somewhere else.** The server is one Node process (website, API and live connections), so any Node host with WebSocket support works.

| Option | How |
|---|---|
| **Render, new service** | *New → Blueprint* → pick the repository. `render.yaml` creates the service and a PostgreSQL database, and generates `JWT_SECRET`. |
| **Docker + Postgres** | `JWT_SECRET=$(openssl rand -hex 32) docker compose up -d` → port 4000. |
| **Docker, embedded database** | `docker build -t retro-game . && docker run -p 4000:4000 -v rr-data:/data -e JWT_SECRET=… retro-game` |
| Railway / Fly.io / a VPS | Build with `npm ci && npm run build`, start with `npm start`, and set the variables below. |

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string. Unset → embedded PGlite in `DATA_DIR`. |
| `JWT_SECRET` | Secret for login tokens. Unset → one is generated and kept in the database. |
| `PORT` | Default `4000`. |
| `DATA_DIR` | Where the embedded database lives (default `server/data/pgdata`). |
| `PGSSL` | `require` / `disable` to override automatic SSL detection for Postgres. |
| `CORS_ORIGIN` | Comma-separated websites that may use the API. Unset → any. |
| `ADMIN_USERS` | Comma-separated usernames that may add WWE cards for everyone. They can't change the originals. |
| `STUN_URLS` | Voice chat: comma-separated STUN servers (default: Google's public STUN). |
| `TURN_URL`, `TURN_USERNAME`, `TURN_CREDENTIAL` | Voice chat: a relay for players on strict networks. |

Free hosting sleeps when nobody plays, and the first connection then takes up to a minute; the app says so and waits. Rooms are saved to the database, so a restart restores games in progress.

## The phone app (Android and iOS)

`mobile/` is one React Native app (Expo SDK 58, Expo Router) for both. Its Android name is Retro Game, and it installs over the older Raja Rani app and keeps that app's data.

```bash
cd mobile
npm install
npx expo start          # Expo Go or a development build; press w for the browser
npm run apk             # release APK → android/app/build/outputs/apk/release/
```

**iPhone.** An iPhone can't install an APK. Two ways:
- Quick test: `cd mobile && npx expo start`, then scan the QR code with the Expo Go app (no voice there).
- Real app: `npx eas-cli build --platform ios` (needs an Apple Developer account), or build in Xcode after `npx expo prebuild --platform ios`.

**Packages added for 2.0.0**, all from Expo:

| Package | Why |
|---|---|
| `expo-image-picker` | Choose a photo for a card of your own, with the phone's own photo picker. The app never sees the other photos. |
| `expo-image-manipulator` | Crop that photo and shrink it to under 400 KB before it is uploaded. |
| `expo-keep-awake` | Keep the screen on while a match is being played. |
| `@expo-google-fonts/chewy`, `fredoka`, `kalam` | The lettering of Paper Bingo: crayon titles, labels and handwritten numbers. Fonts only, about 0.6 MB in the app, free to use (Apache and Open Font licences). |
| `@expo-google-fonts/abril-fatface`, `jost` | The lettering of Ace in Cards: titles with the look of classic playing cards, and clear labels. Fonts only, about 0.25 MB in the app, Open Font licence. |

## Security and fair play

- **The server decides everything.** It holds the only copy of the cards and sheets, checks every move (whose turn, which phase, a legal choice, the same move sent twice), and works out the results. Each player is sent their own view, without anybody's hidden cards or numbers.
- **One change at a time.** Every action in a room runs through a single queue, so two taps at once, or a tap and the clock, can't race.
- **Accounts.** Passwords are stored only as bcrypt hashes on the server, never on the phone. The sign-in token lives in the phone's secure keystore. Signing out wipes it, together with the phone's copy of that account's data.
- **Pass & Play** runs the same rules on the phone, as copies of the server's files. A test fails if the two ever differ.
- **Photos** that players upload are checked for type and size, and are opened through ids that can't be guessed.

## Architecture

```
server/                   Node, Express, Socket.IO
  src/app.js, auth.js     web requests, live connections, accounts (bcrypt, JWT, login rate limit)
  src/db.js               PostgreSQL or embedded PGlite, with the same SQL for both
  src/voice.js            introduces two phones to each other for voice
  src/platform/           what every game's rooms share: codes, joining, presence, timers, saving, match history
  src/games/wwe/          WWE Cards: engine (rules), config, rooms, cards and card store
  src/games/bingo/        Paper Bingo: engine (turns, calls, winning), grid (sheets and lines), config, rooms, history record
  src/games/ace/          Ace in Cards: engine (rounds, turns), deck, penalty (the sequence, limits), winner, config, rooms, history record
  src/game/, rooms.js     Raja Rani, as it always was
mobile/src/
  app/                    the screens (Expo Router): login, (app)/hub is the dashboard, (app)/wwe/…, (app)/bingo/…, (app)/ace/…, Raja Rani's own
  games/registry.js       the list of games that the dashboard, profile and pop-up messages read
  games/wwe/              everything that is WWE Cards on the phone; local/ is its Pass & Play
  games/bingo/, ace/      the same for Paper Bingo and Ace in Cards
  platform/               Retro Game itself: logo, curtain, four-dot button, sign-out, server status
  kit/                    buttons, sheets, inputs and the mic, coloured by each game's theme
  state/                  sign-in, connection, voice, messages
  db/                     the database on the phone
client/                   the older Raja Rani website
```

### Adding a game

No existing game has to change. In short:

1. **Server:** a folder `server/src/games/<id>/` with pure rules (`engine.js`), the host's options (`config.js`) and rooms that extend `GameRooms`; then add it to `GAMES` in `server/src/games/index.js`. Codes, presence, timers, saving, history and voice come with the platform.
2. **Phone:** its look and screens in `mobile/src/games/<id>/` and `mobile/src/app/(app)/<id>/`, and an entry in `mobile/src/games/registry.js`. Its first screen starts with `<DashboardButton />`.
3. **Pass & Play:** list the rule files in `server/scripts/copy-rules.js` and run `npm run copy-rules`.
4. **Tests:** the rules, a real game over live connections, and Pass & Play.

The full recipe, with everything a new game must keep and what it must have of its own, is the Claude skill in `.claude/skills/retro-game/`.

## Tests

```bash
npm test
```

232 tests: the rules of all four games (thousands of random matches: no card ever lost or doubled, every Bingo sheet right after every call, one penalty card for every round), real games over live connections, privacy of cards and sheets, turn order and double taps, timeouts, ties, reconnecting, restoring rooms after a restart, deleted accounts and database failures, the fixed 200 cards, the places on the table for every screen and number of players, and Pass & Play with the phone's real database code. Set `TEST_DATABASE_URL` to run the multiplayer tests against an external PostgreSQL server.

**Round testing.** `server/test/rounds.test.js` plays whole matches of every game with every size of table at the same time. Its players behave like people: they tap twice, tap when it isn't their turn, let the clock run out, lose their connection, use a second phone and walk away. Every view the server sends is compared with what is really on the table. It is part of `npm test`; for a longer run:

```bash
ROUNDS=40 node --test --test-timeout=600000 server/test/rounds.test.js
```

**Looking at it.** Two tools in `.claude/skills/retro-game/scripts/` play on real screens: `many-phones.mjs` opens as many phones as a match needs in a browser and finds text that is cut off or covered, and `emulator.mjs` taps through the installed app on the Android emulator. (`mobile/test/walkthrough.py` is the older one, for the screens of 1.2.0.)
