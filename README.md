# Retro Game

One app and one account for several games. Friends play together from their own phones, or around one phone without internet. Whoever is alone plays against the computer. The app speaks English, Tamil and Hindi.

| Game | Players | In short |
|---|---|---|
| **Raja Rani** | 3–10 online, 3–5 on one phone | The classic chit game: **Raja → Rani → Mandri → Police → Thief**. A wrong guess can swap cards, and money adds up over the rounds. |
| **WWE Cards** | 2–8 | Trump cards with 200 wrestlers. Call your best stat, win everyone's card, and collect the whole deck. |
| **Paper Bingo** | 2–8 | The school notebook game, with sheets from 5 × 5 to 8 × 8 that you fill in yourself or let the game fill in. Take turns calling a number; full lines on your own sheet cross out B-I-N-G-O. |
| **Ace in Cards** | 2–8 | The South Indian game Ace, also known as Kazhudhai (Donkey), with a full pack of 52 cards. Follow the suit, or cut. The last one holding cards loses the round and gets its penalty card. |
| **Cricket Cards** | 2–8 | Trump cards with 127 real cricketers and their real figures, in two formats: **IPL**, or **ODI / World Cup**. Call your best figure and collect the whole deck. |

The app for Android is at **version 2.1.0** (`retro-game-2.1.0.apk`). The code is already at **2.1.1**, with what a deep test of all five games has found ([what changed](mobile/ANDROID_RELEASE.md#6-what-changed)); **its APK has not been built yet.** **The server that is online is still 2.0.0,** with the first four games; put the new one online before you share the new app (see [Releasing](#releasing)). New in 2.1.0: Cricket Cards, Google sign-in, a new password by email, three languages, computer players, settings, sounds, Bingo sheets up to 8 × 8, a new rule for players who are gone, repaired voice chat, new lettering and one layout for all screens. It goes out in this order: [first the server, then the app](#releasing). The server in this repository runs at `https://raja-rani-game-r9p6.onrender.com`. This repository holds everything that makes the app: the server, the website and the React Native phone app in `mobile/`.

## Quick start

```bash
npm install
npm run build      # builds the website into client/dist
npm start          # the game server, on http://localhost:4000
```

No database setup is needed on your own computer: without `DATABASE_URL` the server runs an embedded PostgreSQL (PGlite) stored in `server/data/`. Accounts, rooms and scores are kept when it restarts.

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
node server/scripts/wwe-bots.js <ROOM_CODE> 3 http://localhost:4000 cricket    # Cricket Cards
```

## The app

1. **Sign in once,** with Google, or with a username (or email) and password. The first screen belongs to Retro Game, not to one game. The same account works in every game.
2. **Pick a game** on the dashboard. If you left a room open, the dashboard offers to take you back to it. The list next to your picture changes the language.
3. **Inside a game** you choose between two ways to play:
   - **Play with friends:** create a room, join with a code, or Pass & Play around one phone.
   - **Play with computer:** you against one or more computers, on this phone, without internet.

   Below that is how to play, in four lines, with all the rules behind a link. The button with four dots at the top left goes back to all games.

**Every game has the same pages, with the same parts in the same places:** the first page, *Play with friends*, Pass & Play and *Play with computer*. Only the look differs. They are built once, in `mobile/src/platform/` (`GameHome.js`, `FriendsPage.js`, `computer/ComputerSetup.js`). **All the rules** come up from the bottom edge, and there is always something to try or to watch next to the words; in Raja Rani a small court plays every step while its words are lit. Every game has a logo of its own; four of them are drawn by `mobile/art/names/make.mjs`.

What every game has:

- **Rooms** with a six-character code. *Create room* makes one with the rules used last time; *Set the rules first* opens them before. Whoever creates a room is the host: only they change the rules, remove players and start. If the host is gone for 45 seconds, someone who is there stands in, and the host gets the room back on returning. Only a host who leaves the room, or who is taken out of a match, gives it up for good.
- **Nobody plays for somebody who is gone:** see [below](#when-a-player-is-gone).
- **Voice chat**, described [below](#voice-chat).
- **Pass & Play:** everyone around one phone, without internet. The phone must have signed in once before. The player whose turn it is sees their cards or sheet only after taking the phone. A match is saved after every step and can be carried on later.
- **No history.** A match that is over isn't kept. What stays is what everybody has done altogether: games, wins and each game's own numbers, on the profile.
- **Computer players**, described [below](#playing-with-the-computer).
- **Three languages** and **one page of settings** for all games, [below](#languages-and-settings).
- **Upright screens.** The phone turns sideways only while a match is being played.

The website the server hosts (`client/`) is the older Raja Rani site, without voice and without the other games.

## When a player is gone

The same in every game, and the same for the host as for everybody else. The server decides it (`server/src/platform/absence.js`).

1. **Noticed at once.** A lost connection, a closed app, another page or a minimised app: the others see *Reconnecting* with the seconds that are left, next to the name.
2. **The match waits.** If it is that player's turn, the clock stands still. Nobody, and no computer, plays for them.
3. **Coming back** within **60 seconds** puts them where they were: same cards, same place, same money.
4. **After that they are out of the match,** and everybody is told. The others go on; the turn order leaves them out. Whoever comes back later can't get into that match again, but into the next one.
5. **Too few left** (each game knows its own number, Raja Rani needs three): the match ends with a sentence that says why, and everybody is back in the lobby or at the result.
6. **Somebody who is there but lets two turns in a row run out** is asked "Are you still there?". One tap, and nothing has happened.

In a lobby there is no hurry, so it is 10 minutes there: people leave the app to send the code to friends. Both times can be changed with `RECONNECT_SECONDS` and `LOBBY_AWAY_SECONDS`.

## Playing with the computer

*Play with computer* is on the first screen of every game. You choose how many computers sit at the table (up to the game's own maximum), how good they are, and the game's usual rules. The match runs on the phone alone, by the same rules as everywhere else.

| | Computers | What they go by |
|---|---|---|
| **Raja Rani** | 2–9 | Who has been ruled out, whose card has moved, and how often a player has been accused. With more than five players extra roles join the court (Senapati, Guru, Poet, Merchant, Soldier), so everybody has one. |
| **WWE Cards** | 1–7 | Their own top card, and how good each of its stats is among all 200. |
| **Paper Bingo** | 1–7 | Their own sheet only: which lines need the fewest numbers, on every size. |
| **Ace in Cards** | 1–7 | Their own hand, what has been played, and who had none of a suit. |
| **Cricket Cards** | 1–7 | Like WWE Cards, for IPL and for ODI: their own top card, and how good each figure is among all cards of the format. |

- **Easy** plays anything the rules allow, and takes its time. **Medium** plays sensibly. **Hard** remembers what was played and thinks ahead.
- **They play fair.** A computer is only given what a player in its seat would see: the same view the server would send to a phone there. A harder level plays better; it never knows more. Raja Rani is mostly luck, so there the levels are closer together than in the other games.
- They have names and robot faces, think for a moment (bubbles show it), and every move they make is animated.
- **Stopping:** the match is saved after every step. Leave it and carry on later, or end it with the result so far. When the app goes to the background, the match pauses.
- The match that is waiting and your record against each level are kept on the phone (`solo_matches`, `solo_totals`).

## Languages and settings

**English, Tamil and Hindi.** The sign-in page is always in English. After signing in, the app speaks the language of the account; for a new one that is the phone's language if it is one of the three, otherwise English. The list next to your picture on the dashboard changes it, and so does the one in the settings. Every game changes at once. The choice is saved with the account, so it comes back on another phone.

All texts are in one place, `mobile/src/platform/language/dictionary/`: a key with the English, Tamil and Hindi text next to each other. The screens only use keys. Names of players and wrestlers, card values and numbers are not translated. The rules and the server speak English; the phone translates what they say. `server/test/language.test.js` fails if a text is missing in a language, if a screen asks for one that doesn't exist, or if the server can say something that has no translation.

**Settings** (from the dashboard or the profile): the language, how you sign in (name, email, Google, password), sounds, music, vibration, how good and how fast the computers usually play, privacy, deleting the account, and signing out. They are kept on the phone at once and with the account as soon as there is internet.

**Sounds and music** were made for this app by `mobile/art/sound/make.mjs`, so there is nothing to license. Every game has a tune of its own. Music is off until somebody switches it on. While somebody talks in the voice chat, the app's own sounds and music are quiet.

## WWE Cards

### How a match works

1. **Deal.** The server shuffles the deck and deals it face down, one card at a time. From then on nobody can change the order, look ahead or skip a card. An arrow spins and picks who starts, at random.
2. **Call a stat.** Whoever has the turn sees their top card large in the middle and taps one of its stats: rank, fights, chest, biceps, height or weight. The tap is the move; there is no confirm step.
3. **Compare.** Everyone's top card comes to the middle and turns over. For **rank the lowest** number wins, for everything else the highest.
4. **Collect.** The winner takes all the cards on the table and puts them under their own pile, then calls next.
5. **Win.** With no cards left you are out. Whoever holds every card is the champion.

**Out of time.** A tap before zero always counts. If there was none, the game calls one of the card's stats at random (the host can choose another rule).

**Ties.** The cards wait in the pot, everyone plays their next card, and whoever wins that takes the pot too. If only one of them still has a card, they take the pot. If none of them has, the cards just shown decide it on their other stats, in the order printed on the card; if all of those are level too, the caller takes it.

**Leaving.** The cards of a player who leaves, or doesn't [come back in time](#when-a-player-is-gone), go to the pot.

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

**Rules, cards and tests in detail:** [guidelines.md](guidelines.md), for WWE Cards and Cricket Cards.

**Photos.** All 200 are real photos from Wikimedia Commons, under licences that allow this use: Creative Commons Attribution (68), Attribution-ShareAlike (92), public domain (38) and CC0 (2). Most licences ask for credit, so the app names the photographer on each card's page and behind the © at the top of the card manager. The *Information* section at the end of the rules, and above that list, says on what terms the photos are used and that they were changed. Keep both. Many of the public domain photos are only known to be free of copyright in the United States.

**Before you sell or publish the app:** the photo licences cover copyright in the pictures only. The WWE name, the wrestlers' names and their likenesses belong to WWE and the wrestlers, and need their permission. The stats are sample values for play.

## Paper Bingo

### How a match works

1. **Sheets.** The host chooses the size for the whole room: 5 × 5 with the numbers 1 to 25, 6 × 6 (1–36), 7 × 7 (1–49) or 8 × 8 (1–64). Another size empties every sheet. Then everybody fills in their own:
   - **Random fill:** the game mixes the numbers. Tap again for another mix.
   - **Own fill:** tap the boxes in any order. The first gets the 1, the next the 2, and so on. A box can be emptied again, or the whole sheet.
   - **I'm ready** when it is full. From then on it can't be changed, only started over before the match begins. The others see *Waiting* or *Ready* next to your name, never a number.

   The server checks every sheet itself: each number once, nothing missing. **The match can only start when everybody is ready.** Whoever loses the connection finds the sheet as it was.
2. **Who starts.** A pencil spins and stops at one of the players, at random. From there the turns go round in the order of the player list, again and again. A round is over when everyone has called once.
3. **Call a number.** On your turn, tap a free number on the slips or on your own sheet. One tap is the call, and it can't be taken back. Each number can be called once.
4. **It is crossed out for everyone.** The number is shown large in the middle, flies to every player and gets an X on every sheet at the same moment. Nobody has to look for it.
5. **Lines.** A full row, column or corner-to-corner diagonal. On a 5 × 5 sheet 12 lines are possible, on 8 × 8 it is 18. Each counts once, and one number can complete several at a time. A complete line is coloured in, and the next letter of B-I-N-G-O is crossed out in the same colour. A 6 × 6 sheet needs six lines, so there the word is BINGOO, and BINGOOO and BINGOOOO on the larger ones.
6. **BINGO.** The first player with all the lines wins, and the match ends there.

**Out of time.** A tap before zero always counts. If there was none, the game calls a random free number.

**Leaving.** The others play on without that player; the last one left wins. Whoever comes back in time finds the same sheet with every mark on it.

**Your sheet is private.** While a match runs, a phone is only ever sent its own player's sheet. Of the others it knows how many lines they have, not which ones, because a line would give five of their numbers away. When the match is over everybody sees the winner's sheet.

### What the host can choose

| Rule | Choices (the first is the default) |
|---|---|
| Room name | Empty, or up to 24 letters |
| Sheet | 5 × 5 · 6 × 6 · 7 × 7 · 8 × 8 |
| Players | Up to 5 (2–8) |
| Time per turn | 30 seconds (10–120). In Pass & Play it can be off. |
| Two finish on the same number | Shared win · most lines · whoever called it (or the next one in turn) |
| Who starts | Picked at random · first in the list |

The number of players never changes the sheet. The sizes are the lines of `MODES` in `server/src/games/bingo/config.js`. Phones with version 2.0.0 don't know about filling in; the server gives them a random 5 × 5 sheet.

## Ace in Cards

### How a round works

1. **Deal.** The server shuffles all 52 cards and deals them out as evenly as they go. The one card more that some players get moves on to others in the next round.
2. **The Ace of Spades goes first.** The game puts it on the table for whoever has it. Everyone adds a spade, or any card if they have none. These first cards are out of the round.
3. **Follow the suit.** The leader plays any card, and the others play the same suit if they can, clockwise. One tap plays a card. When all have followed, the cards are out of the round, and whoever played the highest one leads next. Aces are the highest, twos the lowest.
4. **Cut.** Whoever has no card of that suit plays any other one. That ends the turn at once, and the player with the highest card of the suit has to take all the cards on the table **into their hand**. They lead next, with a card they already had: **the cards they have just taken wait one turn.** So a card never comes straight back. (With nothing else in the hand, the card that cut goes next.)
5. **Safe.** With no cards left you are safe. The first one safe wins the round. If you should lead but have no cards, the next player does.
6. **The last one with cards loses the round** and gets its penalty card. If the last ones run out in the same turn, the one with the highest card loses.

**Out of time.** A tap before zero always counts. If there was none, the game plays a random card that is allowed. Two turns in a row like that count as gone, as in every game: see [When a player is gone](#when-a-player-is-gone).

**Leaving.** That player's cards go out of the round and the others play on. If only one other player still had cards, the one who left loses the round.

### The penalty cards

Which card a round costs depends only on its number, never on the player: round 1 the Ace of Spades, then the Aces of Clubs, Diamonds and Hearts, then the four Kings in the same order, the Queens, and so on down to the Two of Hearts in round 52. While a round is played its penalty card isn't on the table; it turns up when the round is lost and flies to the loser. Each player's penalty cards lie next to their name for everyone to see. The button with the cards at the top right shows who has which, the whole sequence, and every round so far.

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

**The cards.** The Jacks, Queens and Kings are the classic English figures drawn by Dmitry Fomin, from Wikimedia Commons (*English pattern king of spades.svg* and the others), under CC0: free to use, also in an app you sell. They are recoloured for this game, and the app names the artist at the end of the rules. Everything else on the cards was made for this game. All 52 are pictures in `mobile/assets/ace/`; the scripts that draw them are in `mobile/art/`.

### Where each part is

| Part | Server (`server/src/games/ace/`) | Phone (`mobile/src/games/ace/`) |
|---|---|---|
| Card deck, distribution | `deck.js` | `PlayingCard.js`, `Dealing.js`, `Hand.js` |
| Rounds, turns, following and cutting | `engine.js` | `Match.js`, `Trick.js`, `Middle.js` |
| Penalty cards and limits | `penalty.js` | `Stake.js`, `Penalties.js` |
| Winner | `winner.js` | `Final.js`, `Cascade.js` |
| Round result, and what a match adds to the profile | `record.js`, `index.js` | `RoundResult.js` |
| Home, rooms, lobby | `rooms.js`, `config.js` | `app/(app)/ace/`, `Lobby.js`, `Rules.js` |

## Cricket Cards

Played at the table of WWE Cards, by the same rules: shuffle, deal, call a figure, the best card takes them all, whoever holds every card wins. The same choices for the host, the same timer, ties and pot. What is new is in the cards.

### Two formats

| | IPL | ODI / World Cup |
|---|---|---|
| Players today | 90 | 120 |
| The card shows | the team, its colours, the player's number, the role, the years | the country and its flag, the player's number, the role, the years, World Cups won |
| Figures | matches, runs, highest score, batting average, strike rate, 100s, 50s, wickets, bowling average, economy rate, best bowling, catches, **sixes** | the same without the sixes |

The format is chosen on the game's first screen and can be changed wherever a match is set up: in a room (by the host, for everybody), on one phone, and against the computer. A label in the title bar shows it during the match. 83 players have both cards, with separate figures.

### How the figures are compared

The highest wins, except for the **bowling average** and the **economy rate**, where the lowest wins. For the **highest score**, 113* (not out) beats 113. For the **best bowling**, more wickets win, then fewer runs: 5/32 beats 5/40, which beats 4/10. One line for each figure in `server/src/games/cricket/formats.js` says all this; to add, remove or turn one round, change that line and run `npm run copy-rules`.

**N/A** means that there is no such figure (whoever never took a wicket has no bowling average), or that no source has it. It can't be called and can't win. A figure that fewer than half of a format's cards have is printed but not played, because any number would beat every N/A. Today that is only the ODI strike rate. It is played as soon as enough of them are filled in.

### Where the figures come from

- **IPL:** added up ball by ball from all 1,243 matches from 2008 to 31 May 2026, from [Cricsheet](https://cricsheet.org) (Open Data Commons Attribution License, named in the app).
- **ODI:** the career figures in Wikipedia's player boxes, checked against Cricsheet's records since 2002. The strike rate isn't in those boxes; it is only there for the 13 players whose whole career Cricsheet has.
- Averages are cut off after two decimals, not rounded, as cricket does.

Nothing is estimated. To bring newer figures, change the player's line in `server/src/games/cricket/players.js`, or let an admin do it in the app.

### The player manager

*Cricketers* shows all players to everybody. The accounts named in `ADMIN_USERS` can also add players, change figures for each format, put up a photo, and switch a player, or one of the two cards, off and on. (An account has to exist when the server starts to count as an admin.)

- At most **150 players**, and no name twice. There are 127, so 23 places are free.
- The game's own players can be switched off but not deleted; players an admin added can.
- What an admin has changed stays, also when a new version brings newer figures. A match that is running keeps the figures it started with.

### Photos, teams and names

All 127 photos are real ones from Wikimedia Commons under licences that allow this use. They are cropped and not changed otherwise, and the *Information* section at the end of the rules says so. The app names every photographer behind the © at the top of *Cricketers*. The flags are from flag-icons (MIT License). **The teams have letters in their colours instead of logos,** because the logos are protected.

**Before you sell or publish the app:** the names and pictures of players, "IPL" and the names of the teams belong to the players, the BCCI and the teams. The photo licences cover the photographers' rights only. See [mobile/STORES.md](mobile/STORES.md).

The ground and the backs of the cards are drawn by `mobile/art/cricket/make.mjs`.

## Raja Rani

### How a round works

1. **Deal** — every player gets a secret card. The Raja is announced to everyone.
2. **Hunt** — the seeker taps the player they think holds the next role in the chain.
   - **Correct:** that player is revealed and becomes the new seeker.
   - **Wrong:** the host‑chosen rule applies (below).
3. **Catch the Thief** — the hunt goes on down to the last card. That one has to be tapped as well: nothing is found for anybody.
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
- **Turn timer:** off or 20–90s. If the hunter runs out of time, they score ₹0 for the round. **Nobody is picked for them, and nobody's card is shown.** The hunt goes on with whoever holds the card that was looked for; they hunt in secret, and the others only see which role is hunting. In Pass & Play the clock stands still while the app is in the background, for example during a phone call.
- **Tap to accuse:** one tap on a player sends the guess (no confirm step). A double tap still counts as one guess.
- **Late joiners:** locked by default. When allowed, newcomers watch and are dealt in next round.
- **Save as my default:** reuse your setup for future rooms.

A player who leaves keeps their name and money on the scoreboard, but comes after everybody who stayed: the winner is always somebody who played to the end. If fewer than three are left when a round is over, the game ends with the money so far. If the player who is being looked for leaves, the next role is looked for, and whoever was ruled out before can be accused again.

## Voice chat

Tap the mic next to your name to talk; tap again to stop. Long-press it, or tap the label beside it, to choose who hears you: **everyone**, or **one player privately**. A private talk is sent only to that player's phone; the others see a "private" tag, but not who it's for. A green badge marks who is talking, a gold one means someone is talking only to you. The speaker button turns everyone's voices off on your phone. In Pass & Play there is no voice, because everyone is in the same place.

- Voices travel directly between phones, encrypted (WebRTC). The server helps them connect and checks that both players are in the same room.
- **When there is no direct way** (many mobile networks, some offices), the app sends the same encrypted sound over the game server instead (`/voice`, `server/src/voiceRelay.js`), on Android and on iPhone. This needs no setting. The server passes the packets on and can't listen to them.
- **The line repairs itself.** Each phone keeps checking that sound really leaves and arrives. A connection that breaks, or never came about, is built again, also in the middle of a sentence, and without touching the match. After a short loss of internet the mic is still on.
- **You can see how it stands.** The list behind the mic says for everybody, and for yourself: connected with the mic on or off, speaking, connecting, reconnecting, or failed and still trying.
- **Bad reception:** the sound gets lighter when the line is weak and better again when it recovers, and every bit of speech is sent twice when up to four people listen, so single lost packets aren't heard. Echo and noise are taken out by the phone.
- While your mic is off, nothing is sent at all. In the background, or during a phone call, the mic is off by itself and comes back with the app. If the player you're talking to privately leaves, your mic switches off rather than falling back to everyone.
- **Browsers** only have the direct way. If they have to be reached on strict networks too, give the server a TURN service: the `CLOUDFLARE_TURN_*` or `TURN_*` variables below.
- **Why not everything over one server (SFU)?** With eight people at most, phone to phone is the shortest way and costs nothing, and free hosting has no open UDP ports, which such a server needs. What didn't work before were the pairs without a direct way, and those now go over the game server.
- In a browser, voice works on `https://` or `localhost` only. It is hidden in Expo Go, which lacks the native code for it.

## Google sign-in and emails

Both work as soon as the server has the settings for them; the app doesn't have to be built again. Until then *Continue with Google* and *Forgot password?* say that they aren't switched on yet, and signing in with a name and password works as always.

**One Google project does both.** A Firebase project is a Google Cloud project with more in it, so make it in Firebase and use the same one for the Google sign-in.

### Switch on the emails (Firebase)

*Forgot password?* and the confirmation of an email address are sent by **Firebase Authentication**, on its free plan: [150 password emails and 1,000 confirmations a day](https://firebase.google.com/docs/auth/limits). No card is asked for.

1. In the [Firebase console](https://console.firebase.google.com), signed in with the account that should own this, create a project, for example *Retro Game*. Analytics isn't needed.
2. **Authentication → Get started → Sign-in method → Email/Password →** switch on the first one, and save.
3. **Authentication → Templates → Password reset → pencil → Customize action URL.** Type the address below and save. It is the page where the new password is typed, and it counts for all emails.

   ```
   https://raja-rani-game-r9p6.onrender.com/auth/action
   ```

4. **Project settings → General:** *Public-facing name* is `Retro Game` (the emails say it), and choose a support email.
5. On the same page copy the **Web API Key**. On [dashboard.render.com](https://dashboard.render.com): `raja-rani-game` → **Environment** → add `FIREBASE_API_KEY` with it, and save. The server restarts by itself. This key only names the project; it [isn't a secret](https://firebase.google.com/docs/projects/api-keys).

Tell people to look in the spam folder the first time: the emails come from an address of Firebase's. One of your own domain can be set in the same *Templates* page.

**What happens:** the player types their email, gets a link, and types the new password twice on the page behind it. Then the app opens at the sign-in with their name filled in. The link works once and only for a short time. The answer is the same whether an account exists or not. One email a minute, five in ten minutes for an address, ten for a connection.

**What Firebase gets:** the email address, when its first email is due, and nothing else. **Passwords stay on this server,** as bcrypt hashes. Firebase makes and checks the secret in the link, so none is kept here (`server/src/firebase.js`).

**To try it without a project,** Firebase's own test tool prints the links instead of sending them (it needs Java):

```bash
npx firebase-tools emulators:start --only auth --project demo-retro
```

Then start the server in another terminal with `FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 npm start`.

### Switch on Google

In the [Google Cloud console](https://console.cloud.google.com), signed in with the account that should own this:

1. Choose the project at the top (the one made in Firebase is in the list), and open **Google Auth Platform**. Fill in the app's name and your support email. Under **Audience** choose *External*.
2. **Clients → Create client → Android.** Package name `com.rajarani.game`, SHA-1 of the release key:

   ```
   33:CE:78:17:4F:53:6D:50:BE:4B:C2:56:B4:84:65:A3:9E:7E:17:BC
   ```

   Nothing has to be copied from this one. Google uses it to recognise the app.
3. **Clients → Create client → Web application.** Leave the addresses empty. Copy its **Client ID** (it ends in `.apps.googleusercontent.com`).
4. **Audience → Publish app,** so that everybody can sign in and not only test users. The app asks for name, email and picture only, which needs no review by Google. Showing the app's name and logo in Google's window does need their short *brand verification*.
5. On [dashboard.render.com](https://dashboard.render.com): `raja-rani-game` → **Environment** → add `GOOGLE_CLIENT_ID` with the client ID from step 3, and save. The server restarts by itself.

If Google's window closes and nothing happens, the package name or the SHA-1 in step 2 is wrong. An app from the Play Store is signed with a key of Google's; its SHA-1 (Play Console → *App integrity*) needs an Android client of its own. An iPhone app needs a third client, **iOS**, with the bundle ID `com.rajarani.game`: add its client ID to `GOOGLE_CLIENT_ID` on Render too, and give it to the build as `GOOGLE_IOS_CLIENT_ID`. Without it, an iPhone doesn't show the Google button.

### How accounts fit together

- **Google, first time:** a new account with a player name made from the person's name. They can change it.
- **The same email twice:** if the account has confirmed that email, Google simply opens it. If not, the app asks for that account's password once and connects the two, because anybody could have typed that address.
- **Kept on the server:** number, player name, full name, email, picture (its web address), how the account signs in, when it was made and last used, and the settings. Other players only ever see the player name.
- **A new password** signs out every other phone.
- **Only Google, no password:** such an account gets no link. The app says that Google helps with a forgotten Google password, and makes no password of its own unless the player asks for one in the settings.
- **No email in the account:** then nobody can send a link. The app says so, and an email can be added in the settings.
- **Deleting an account:** in the app under *Settings → Delete account*, or without the app on the server's page `/delete-account`, with the password. Everything about the person goes at once, also the entry at Firebase.

## Privacy and problems

- **`/privacy`** on the server, and *Settings → Privacy* in the app, say what is kept. Both come from `server/src/platform/privacy.js`. When something new is stored or sent, say it there.
- **Matches from before 25 December 2026** are still in the database, although nothing shows them any more. They were added up once, so everybody keeps their games and wins. They stay until somebody deletes them.
- **Reports from phones.** If the app has a problem, it sends what went wrong, on which screen, and the versions of the app and the phone's system, never whose phone it was. The newest 500 are in the table `crash_reports`, and each one is a line in the server's log. Crashes below the app's own code are collected by Google Play and the App Store.
- **`CONTACT_EMAIL`** is shown on both pages and in the app's settings as *Report a player or a problem*. Both stores want such an address.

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

**3. Deploy.** On [dashboard.render.com](https://dashboard.render.com) open `raja-rani-game` → **Events** and see whether the deploy has started by itself. If not: **Manual Deploy → Deploy latest commit**. The new database tables are created on the first start, and all matches from before are added up once; existing accounts and scores stay as they are. Check that `https://raja-rani-game-r9p6.onrender.com/api/health` answers.

Phones with the older app keep working with the new server. Their *History* pages are empty from then on, because matches aren't kept any more.

**4. Send the app to people.** Build the APK of 2.1.1 first: `retro-game-2.1.0.apk`, the newest one in this folder, doesn't have its corrections. How to build and how to install it is in [mobile/ANDROID_RELEASE.md](mobile/ANDROID_RELEASE.md).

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
| `ADMIN_USERS` | Comma-separated usernames that may add WWE cards for everyone (they can't change the originals) and manage the cricketers. |
| `CONTACT_EMAIL` | Shown on the privacy page, the page for deleting an account, and in the app's settings. |
| `RECONNECT_SECONDS`, `LOBBY_AWAY_SECONDS` | How long a match waits for a player who is gone (60), and a lobby (600). |
| `STUN_URLS` | Voice chat: comma-separated STUN servers (default: Google's public STUN). |
| `CLOUDFLARE_TURN_KEY_ID`, `CLOUDFLARE_TURN_API_TOKEN` | Voice chat, if you want it: [Cloudflare's TURN service](https://developers.cloudflare.com/realtime/turn/) for browsers on strict networks. The app itself doesn't need it. |
| `TURN_URL` with `TURN_SECRET`, or with `TURN_USERNAME` and `TURN_CREDENTIAL` | The same with a TURN server of your own. |
| `GOOGLE_CLIENT_ID` | Switches on *Continue with Google*: the ID of the **Web application** client. Several with commas between them. |
| `FIREBASE_API_KEY` | Switches on the emails for a forgotten password and for confirming an address: the **Web API Key** of the Firebase project. |

Free hosting sleeps when nobody plays, and the first connection then takes up to a minute; the app says so and waits. Rooms are saved to the database, so a restart restores games in progress.

## The phone app (Android and iOS)

`mobile/` is one React Native app (Expo SDK 58, Expo Router) for both. Its Android name is Retro Game, and it installs over the older Raja Rani app and keeps that app's data.

```bash
cd mobile
npm install
npx expo start          # Expo Go or a development build; press w for the browser
npm run apk             # release APK → android/app/build/outputs/apk/release/
npm run aab             # the same for Google Play → android/app/build/outputs/bundle/release/
```

**iPhone.** An iPhone can't install an APK, and this Mac can't build an iPhone app: that takes Xcode, or Expo's build service, and an Apple Developer account. Everything for it is prepared (`eas.json`, `app.config.js`). [mobile/STORES.md](mobile/STORES.md) has the way into both stores.

`app.json` holds the app's settings. `app.config.js` adds what depends on the build: a version for people only talks `https://`; only a test build with an `http://` address opens itself to unencrypted connections.

**Packages for the next version:**

| Package | Why |
|---|---|
| `expo-audio` | Plays the sounds and the music. From Expo. |
| `react-native-nitro-google-signin`, with `react-native-nitro-modules` | Google's own sign-in window: Credential Manager on Android, Google Sign-In on iPhone. Loaded only when somebody taps the button. |
| `@expo-google-fonts/outfit`, `nunito-sans` | The lettering of the whole app: Outfit for titles, buttons and numbers, Nunito Sans for everything that is read. Fonts only, Open Font licence. |
| `@expo-google-fonts/catamaran`, `poppins` | The letters that go with them in Tamil and Hindi. The same licence. |
| `mobile/modules/voice-relay` | Not a package but a small piece of our own, for Android and iPhone: the way for voices over the game server. |
| `ws` (on the server) | The connection those voices use. It was there already, as a part of Socket.IO. |

The 14 fonts the games had of their own are gone: `mobile/src/lib/type.js` is the lettering for all of them now, and `mobile/src/lib/design.js` the spacing, sizes and corners.

**Packages added for 2.0.0**, all from Expo:

| Package | Why |
|---|---|
| `expo-image-picker` | Choose a photo for a card of your own, with the phone's own photo picker. The app never sees the other photos. |
| `expo-image-manipulator` | Crop that photo and shrink it to under 400 KB before it is uploaded. |
| `expo-keep-awake` | Keep the screen on while a match is being played. |

## Security and fair play

- **The server decides everything.** It holds the only copy of the cards and sheets, checks every move (whose turn, which phase, a legal choice, the same move sent twice), and works out the results. Each player is sent their own view, without anybody's hidden cards or numbers.
- **One change at a time.** Every action in a room runs through a single queue, so two taps at once, or a tap and the clock, can't race.
- **Accounts.** Passwords are stored only as bcrypt hashes on the server, never on the phone. The sign-in token lives in the phone's secure keystore. Signing out wipes it, together with the phone's copy of that account's data.
- **A forgotten password.** The link in the email is made by Firebase and works once. Setting the new password signs out every other phone.
- **Google.** The app never sees a Google password. Google's answer is checked on the server: its signature against Google's own keys, that it was made for this app, that it is fresh, that it answers a question this server asked, and that Google has verified the email. Each answer works once.
- **Pass & Play and the computers** use the same rules on the phone, as copies of the server's files. A test fails if the two ever differ. A computer gets the view of its own seat and nothing else.
- **Photos** that players upload are checked for type and size, and are opened through ids that can't be guessed.

## Architecture

```
server/                   Node, Express, Socket.IO
  src/app.js, auth.js     web requests, live connections, accounts (bcrypt, JWT, login rate limit)
  src/google.js           checks Google's sign-in
  src/firebase.js         has Firebase send the emails, and asks it whether a link is good
  src/db.js               PostgreSQL or embedded PGlite, with the same SQL for both
  src/voice.js            introduces two phones to each other for voice
  src/voiceRelay.js       carries their voices when they can't reach each other directly
  src/ice.js              the ways two phones can find each other for voice (STUN, TURN)
  src/platform/           what every game's rooms share: codes, joining, who is gone (absence.js), timers, saving, what everybody
                          has done altogether (gameStore.js); the privacy text, and the web pages (pages.js): a new password, privacy,
                          deleting an account
  src/games/wwe/          WWE Cards: engine (rules), config, rooms, table (events, totals), cards and card store
  src/games/cricket/      Cricket Cards at the same table: formats (the figures), players, store (the player manager)
  src/games/bingo/        Paper Bingo: engine (turns, calls, winning), grid (sheets and lines), config, rooms, record (what a match adds up)
  src/games/ace/          Ace in Cards: engine (rounds, turns), deck, penalty (the sequence, limits), winner, config, rooms, record (what a match adds up)
  src/game/, rooms.js     Raja Rani, as it always was
mobile/src/
  app/                    the screens (Expo Router): login, (app)/hub is the dashboard, (app)/wwe/…, (app)/bingo/…, (app)/ace/…, Raja Rani's own
  games/registry.js       the list of games that the dashboard, profile and pop-up messages read
  games/wwe/              everything that is WWE Cards on the phone; local/ is its Pass & Play
  games/cricket/          Cricket Cards: its cards, look and words. It uses the table of games/wwe/ through a skin (wwe/skin.js)
  games/bingo/, ace/      the same for Paper Bingo and Ace in Cards
  games/*/computer/       how the computers play that game (its AI adapter), and the table of such a match
  platform/               Retro Game itself: logo, opening (Splash.js), curtain, four-dot button, sign-out, server status;
                          and what is the same in every game: GameHome.js, FriendsPage.js, GameLogo.js
  platform/auth/          Google, email and password (GoogleAuthService, UserAuthService, SessionManager)
  platform/missing/       who is gone, how long the match waits, and what the others are told
  platform/computer/      the computer players for all games: who they are, whose turn, how long they think, levels, saving
  platform/language/      LanguageManager, TranslationProvider, LanguagePreferenceService and the dictionary
  platform/settings/, sound/, voice/   preferences and their copy in the account; sounds and music; the voice line
  kit/                    buttons, sheets, inputs and the mic, coloured by each game's theme
  state/                  sign-in, connection, voice, messages
  db/                     the database on the phone
client/                   the older Raja Rani website
```

### Adding a game

No existing game has to change. In short:

1. **Server:** a folder `server/src/games/<id>/` with pure rules (`engine.js`), the host's options (`config.js`) and rooms that extend `GameRooms`; then add it to `GAMES` in `server/src/games/index.js`. Codes, presence, timers, saving, totals and voice come with the platform.
2. **Phone:** its look and screens in `mobile/src/games/<id>/` and `mobile/src/app/(app)/<id>/`, and an entry in `mobile/src/games/registry.js`. Its first page is `platform/GameHome.js` and its friends page `platform/FriendsPage.js`, so it has the same parts in the same places as every other game.
3. **Pass & Play:** list the rule files in `server/scripts/copy-rules.js` and run `npm run copy-rules`.
4. **The computer:** an adapter with every legal move and how to choose one, in `mobile/src/games/<id>/computer/`. Everything around it is there already.
5. **Words:** every text gets a key with English, Tamil and Hindi in the dictionary.
6. **Tests:** the rules, a real game over live connections, Pass & Play, and matches against the computer.

The full recipe, with everything a new game must keep and what it must have of its own, is the Claude skill in `.claude/skills/retro-game/`.

## Tests

```bash
npm test
```

800 tests: the rules of all five games (thousands of random matches: no card ever lost or doubled, every Bingo sheet right after every call, one penalty card for every round), real games over live connections, privacy of cards and sheets, turn order and double taps, timeouts, ties, reconnecting, restoring rooms after a restart, deleted accounts and database failures, the fixed 200 cards, the places on the table for every screen and number of players, Pass & Play with the phone's real database code, whole matches against one to nine computers on every level, Google sign-in and the links for a new password (with stand-ins for Google and Firebase), the matches of earlier versions added up exactly once, players who disappear in every possible way, the cricketers and their figures, the contrast of all card colours, whole matches of all five games under the eyes of a referee, deleting an account, the voice line with its iPhone part, and the three languages. Set `TEST_DATABASE_URL` to run the multiplayer tests against an external PostgreSQL server, and `FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099` to run `server/test/sign-in.test.js` against Firebase's own test tool.

**A referee for every game.** All five games are also played under the eyes of a referee that shares no code with the game. It knows the rules as they are written for the players, works out every move by itself and compares it with what every phone was told. The results of the last full test are in [docs/testing](docs/testing), one report for each game:

| Game | Referee (`server/test/`) | Rooms with 2 to 10 people | One phone, and against computers | Report |
|---|---|---|---|---|
| Raja Rani | `referee-raja.js` | `raja-rounds.test.js` | `raja-rounds-phone.test.js` | [raja-rani-report.md](docs/testing/raja-rani-report.md) |
| WWE Cards | `referee.js` | `card-rounds.test.js` | `card-rounds-phone.test.js` | [wwe-cards-report.md](docs/testing/wwe-cards-report.md) |
| Cricket Cards | `referee.js` | `card-rounds.test.js` | `card-rounds-phone.test.js` | [cricket-cards-report.md](docs/testing/cricket-cards-report.md) |
| Paper Bingo | `referee-bingo.js` | `bingo-rounds.test.js` | `bingo-rounds-phone.test.js` | [paper-bingo-report.md](docs/testing/paper-bingo-report.md) |
| Ace in Cards | `referee-ace.js` | `ace-rounds.test.js` | `ace-rounds-phone.test.js` | [ace-in-cards-report.md](docs/testing/ace-in-cards-report.md) |

If a rule changes, change the referee by hand, from the words of the rule. Copying the game's code into it would make it useless.

**Nonsense from a phone.** `server/test/nonsense.test.js` sends empty, wrong and huge values in every message of every game, in the middle of a running match.

**Round testing.** `server/test/rounds.test.js` plays whole matches of every game with every size of table at the same time. Its players behave like people: they tap twice, tap when it isn't their turn, let the clock run out, lose their connection, use a second phone and walk away. Every view the server sends is compared with what is really on the table. It is part of `npm test`; for a longer run:

```bash
ROUNDS=40 node --test --test-timeout=600000 server/test/rounds.test.js
```

**Looking at it.** Two tools in `.claude/skills/retro-game/scripts/` play on real screens: `many-phones.mjs` opens as many phones as a match needs in a browser and finds text that is cut off or covered, and `emulator.mjs` taps through the installed app on the Android emulator. (`mobile/test/walkthrough.py` is the older one, for the screens of 1.2.0.)
