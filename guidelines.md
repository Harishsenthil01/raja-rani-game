# Guidelines for WWE Cards and Cricket Cards

How the two card games work, what has to stay true when somebody changes them, and how to test and build them. The app as a whole is explained in [README.md](README.md); the Android build and its history in [mobile/ANDROID_RELEASE.md](mobile/ANDROID_RELEASE.md); the stores in [mobile/STORES.md](mobile/STORES.md).

Everything here describes the app as it is. When you change a rule, change its line here too.

- [1. The licence statements](#1-the-licence-statements)
- [2. Pictures](#2-pictures)
- [3. Readable cricket cards](#3-readable-cricket-cards)
- [4. The rules and a round, step by step](#4-the-rules-and-a-round-step-by-step)
- [5. How values are compared](#5-how-values-are-compared)
- [6. The clock and the turns](#6-the-clock-and-the-turns)
- [7. Several phones, one phone, computers](#7-several-phones-one-phone-computers)
- [8. Testing](#8-testing)
- [9. Checking the code](#9-checking-the-code)
- [10. Building](#10-building)
- [11. Fixed in December 2026](#11-fixed-in-december-2026)

## 1. The licence statements

Each game has an **Information** section with its own sentence. The wording is fixed: it is what the licences of the photos ask for, and it has to be true.

**WWE Cards** (`wwe.info.photos`):

> These photos are shared by the people who took them under free licences. Each one was cut out and placed on a new background for its card. The changed pictures are shared under the same licence as the original.

**Cricket Cards** (`cricket.info.photos`):

> These photos are shared by the people who took them under free licences. They are cropped for the cards and not changed otherwise.

- **Where it stands:** at the end of the rules (*How to play* → *All the rules*, and the **?** at the table), and at the top of *Photo credits*, the page behind the **©**.
- **One component for both games:** `mobile/src/games/wwe/Information.js`. It takes the words and colours of the game it is shown in.
- **Three languages:** the texts are in `mobile/src/platform/language/dictionary/wwe.js` and `cricket.js`. The Tamil and Hindi versions say the same thing, no more and no less.
- **A test** in `server/test/language.test.js` compares both English sentences letter by letter.
- The sentences are whole on every screen from 320 points wide; the text wraps and is never shortened.

If you ever change a cricketer's photo in another way than by cropping it, the cricket sentence is no longer true. Don't.

## 2. Pictures

| | WWE Cards | Cricket Cards |
|---|---|---|
| Photos | 200, in `mobile/assets/wrestlers/`, JPEG 720 × 641 | 127, in `mobile/assets/cricketers/`, JPEG 560 × 500 |
| What was done to them | cut out and placed on a new background | cropped, nothing else |
| Who took them | `CREDITS` in `mobile/src/games/wwe/photos.js` | `CREDITS` in `mobile/src/games/cricket/photos.js` |
| May they be changed? | No. `server/test/originals.test.js` fails if one of them or its card is different. | Only by a better photo with a licence of its own |

- **Only photos with a licence that allows this use,** also in an app that is sold. Every photo has its photographer, its licence and a link to the original on the *Photo credits* page. No photo without that entry.
- **Never alter how a real person looks.** Crop only.
- **On a card the face has to be in view.** A cricket photo is 1.12 times as wide as it is high. Where its place on the card is flatter than that, the upper part is shown (`Photo` in `mobile/src/games/cricket/Card.js`, its `room`).
- **No letters on a photo** in Cricket Cards.
- **Teams have letters in their colours, not logos;** countries have flags from flag-icons (MIT License), and the West Indies have letters, because they play as many countries.
- A player without a photo gets a drawn figure in a cap in the colours of the side. An admin's upload may be up to 400 KB.
- The backs of the cards and the arenas are drawn by scripts: see [mobile/art/README.md](mobile/art/README.md).

## 3. Readable cricket cards

Nobody should have to zoom in. All sizes are in points and mean the size at which a letter is really drawn.

**Where things stand,** upright and sideways, IPL and ODI alike:

1. **A solid bar over the photo:** the badge or flag, the team or country, and on the right the format with the card's number (*IPL 31*, *ODI 13*).
2. **The photo,** without any letters on it.
3. **The name** on a white strip, dark on white. If it is long, it takes two lines instead of getting tiny.
4. **The role, the years and the World Cups won** on a plain colour. What doesn't fit in readable letters is left out, from the end.
5. **The figures** on plates of their own: the name of the figure and its value belong together. Every card of a format has the same arrangement, laid out for the longest number the format has, so a figure is always in the same place.

**Sizes**

| | At least |
|---|---|
| Any letter on a card that is looked at alone, on a phone 360 points wide or 740 × 360 sideways | 10 (Tamil and Hindi 9: their letters are larger at the same size) |
| The player's name there | 12.9 |
| Figures there | 17 upright, 22 sideways (Tamil and Hindi 14 and 19) |

Next to seven other cards at the table a card is only as large as a stamp. There it shows the last name (the first name for Singh, Khan and Kumar), and the value as large as fits.

**Contrast** (as WCAG counts it, the light colour against the dark one)

| | At least |
|---|---|
| Every letter on a card | 4.5 to 1 |
| The player's name, the side in the bar, ODI figures | 7 to 1 |

- The colours of all teams and countries are in `mobile/src/games/cricket/sides.js`, together with those of the letters (`CARD`). For a new team or country choose `deep` dark enough for white letters, and `trim` light enough for dark ones.
- **A test** in `server/test/cricket-phone.test.js` works out the contrast for all 15 teams and 18 countries and fails below these numbers.
- **N/A** is printed a little paler than a value, but never below 4.5 to 1.
- At the table a card that hasn't won steps back into the dark for a moment. That is on purpose: until then everybody could read it.

After a change to `Card.js` look at **every** card, not at one: open *Cricketers*, tap the first and swipe through, once upright and once sideways, for IPL and for ODI.

## 4. The rules and a round, step by step

Both games are played by the same engine, `server/src/games/wwe/engine.js`. The app has a copy for playing without a server; after a change run `npm run copy-rules`.

**Before the match**

- 2 to 8 players. Whoever opens the room is the host, chooses the rules and starts. Others join with the code. For Cricket Cards the host chooses **IPL** or **ODI / World Cup** for the whole room.
- A match has at most 48 cards and at least 2 for each player. The deck is drawn at random: from 200 superstars, 90 IPL cards or 120 ODI cards.

**The deal**

- The cards are shuffled and dealt one at a time round the table. Everybody gets the same number. Cards that are left over go one each to the players after the one who starts (or into the pot, if the host chose that).
- Who starts is picked at random, and everybody sees it.
- From then on the order of a pile never changes, except by playing the top card and by putting won cards under the pile.

**A round**

1. Everybody's top card is played. You see your own; the others stay face down.
2. The player whose turn it is taps one figure of their card. One tap is the move. A figure the card doesn't have (–, N/A) can't be tapped.
3. All top cards turn over and are compared on that figure.
4. The best card takes them all. They go under the winner's pile: first the winner's own card, then the others in the order the players sit, then what was in the pot.
5. The winner calls next (or the turn goes round the table, if the host chose that).

**A tie:** the cards go into the pot. Everybody plays the next card, the same player calls again, and whoever wins takes the pot too. The host can also choose the same figure again, or that only the tied players go on. If only one of them still has a card, that player takes the pot. If nobody has one, the cards on the table decide it on their other figures, in the order they are printed; if they are level in all of them, the caller takes it.

**Out:** whoever has no cards left. **The end:** one player holds every card. If the host set a limit of rounds, the most cards win. Then everybody sees the final table, and the host can play again in the same room.

## 5. How values are compared

| WWE Cards | Wins |
|---|---|
| Rank | lowest |
| Fights, chest, biceps, height, weight | highest |

| Cricket Cards | Wins |
|---|---|
| Matches, runs, batting average, strike rate, centuries, half-centuries, wickets, catches; sixes (IPL only) | highest |
| Highest score | highest; not out beats out (113* beats 113) |
| Bowling average, economy rate | lowest |
| Best bowling | more wickets, then fewer runs (5/32 beats 5/40, which beats 4/10) |

- **The direction is data, not code:** one line for each figure, in `server/src/games/wwe/superstars.js` (`ATTRIBUTES`) and `server/src/games/cricket/formats.js` (`FORMATS`).
- **A card without a figure** can't be called for it and can't win with it.
- **A figure that fewer than half of a format's cards have** is printed, but not played: any number would beat every N/A. Today that is only the strike rate in ODIs.
- **IPL and ODI never mix.** A player who has both has two cards with separate figures, from two separate lists. The label in the title bar says which one is being played.
- **No figure is made up.** IPL figures are added up from Cricsheet's records, ODI figures come from Wikipedia and were checked against Cricsheet; what neither has says N/A. The stats of WWE Cards are sample values for play.
- There can be at most 150 cricketers. 127 come with the game.
- A running match keeps the figures it started with, whatever an admin changes meanwhile.

## 6. The clock and the turns

- A turn has **45 seconds**; the host can choose 10 to 120.
- **The server's clock counts.** Every phone shows the same time, worked out from the server's deadline.
- **A tap before zero always counts.** The server waits another 0.8 seconds for one that is still on its way.
- When nobody has tapped, the game calls **one of the card's figures at random**. The host can choose instead that the turn or the card is lost.
- Only the player whose turn it is can call, once, for exactly this turn, and only a figure that is on the card. Everything else is refused by the server.
- **Somebody is gone:** the turn waits for a player who has lost the connection, minimised the app or missed two turns in a row, for 60 seconds. Nobody plays for them. Then they are out, and their cards go to the pot. Any tap shows that somebody is there, also one that comes too late.
- After the deal and after each comparison the cards have time to move: 6.2 seconds, and 4.8 seconds plus 0.3 for each card (`PACE` in `server/src/games/wwe/config.js`).

## 7. Several phones, one phone, computers

**Online.** The server shuffles, deals, compares, collects, keeps the clock and says who has won (`server/src/games/wwe/rooms.js`). A phone only shows and asks. No phone is ever sent a card that isn't face up on it: not the piles, not their order, not the coming cards. If the phone loses the connection, the app shows the table again as it is as soon as it is back. The microphone works in every room, as in the other games.

**One phone (Pass & Play).** 2 to 8 players, no internet needed. The card stays hidden and the clock stands still until its owner has taken the phone. The match is saved after every step.

**Against the computer.** 1 to 7 opponents, no internet needed. They know what a person could know: their own top card and what has been played.

| Level | Calls |
|---|---|
| Easy | any figure of the card |
| Medium | what looks strong on the card, now and then the second best |
| Hard | what is strong among all cards of the set, and remembers which cards the others have won |

## 8. Testing

**Everything at once,** from the project folder. All must pass:

```bash
npm test
```

**The card games, round by round.** `server/test/referee.js` is a referee that shares no code with the game. It gets the cards as they were dealt, works out every round by itself (who wins, which card goes where, who calls next, who is out) and compares that with what every phone was told and with the piles on the server.

```bash
node --test server/test/card-rounds.test.js server/test/card-rounds-phone.test.js
```

- `card-rounds.test.js` plays over real connections: WWE, IPL and ODI, 2 to 8 players, until one has every card, a second time in the same room, and with every rule a host can choose. The players tap twice, call when it isn't their turn, miss their time, leave, and lose their connection: for a moment, and for good.
- `card-rounds-phone.test.js` does the same with the app's own code for one phone and for matches against 1 to 7 computers on every level, also with *Skip to the end*.
- With `ROUND_LOG=<file>` and `ROUND_LOG_PHONE=<file>` they write down every comparison.

**Strange values.** `server/test/nonsense.test.js` sends empty, wrong and huge values in every message a phone can send, for all five games, in the lobby and in the middle of a match. Each one has to be refused with a sentence of its own.

**If you change a rule, change the referee too,** by hand, from the rule as it is written here. Never copy the engine into it: then it would agree with every mistake.

**On screens.** Tests don't see what is drawn. After a change to the table or the cards play a match on phones (the browser is enough for the layout) upright and sideways, with 2 and with 8 players and with long names. The list is in `.claude/skills/retro-game/references/checks.md`.

The results of the last full round are in [docs/testing/wwe-cards-report.md](docs/testing/wwe-cards-report.md) and [docs/testing/cricket-cards-report.md](docs/testing/cricket-cards-report.md). A test only counts as passed there if it was really run.

## 9. Checking the code

- The project is plain JavaScript. There is no TypeScript, so there are no type checks.
- **Names that are used but not imported** stop the whole app. After every larger change, in `mobile/`:

```bash
npx eslint src --rule '{"no-undef":"error"}' 2>&1 | grep -E "no-undef|import/|no-unused|Parsing"
```

It should print nothing but lines about unused `eslint` comments.

- **A bug that was found gets a test,** so it can't come back. Don't loosen a test or a setting to make it pass.
- **A test that only sometimes fails** has a reason too. `npm test` runs all files at once, which makes the computer slow, and that shows tests that rely on luck: wait until *every* phone has seen a step before reading from one of them, don't measure single moments with a clock, and don't ask chance for something in every match. Connections come from `server/test/sockets.js`, so a failed test can't keep the run from ending.
- **New SQL** also has to run on PostgreSQL, not only on the small database for development: `TEST_DATABASE_URL=postgres://… node --test server/test/cricket.test.js`, with an empty database.
- **Draw only what has changed.** The clock ticks every second; the cards, seats and piles don't have to be drawn again for it. They are wrapped in `memo`, so give them the same objects as long as nothing has changed.
- **Not too many pictures at once.** Android keeps every photo that is on a page in its graphics memory, also those far below the screen (124 MB on the emulator, less on cheaper phones). A long list draws three screens ahead and no more (`windowSize` in `mobile/src/games/wwe/CardGrid.js`). To see whether a list is in trouble, scroll and look for *Slow bitmap uploads* in `adb shell dumpsys gfxinfo com.rajarani.game`.
- **Everything that is started is stopped:** timers, animations and listeners in the function a `useEffect` returns.
- **An animated value stays animated for as long as the element is there.** Swapped for a fixed value in the middle of an animation, Android can draw the old picture once more, and it stays (in Ace in Cards a card that cut lay face down like that). A browser doesn't show it.
- Every text goes through `tr()` and exists in English, Tamil and Hindi. A test finds missing ones.

## 10. Building

**Android.** The steps, the signing key and the checks are in [mobile/ANDROID_RELEASE.md](mobile/ANDROID_RELEASE.md). In short:

- Same package name (`com.rajarani.game`) and same key (`mobile/credentials/`) every time, or phones can't update. Raise `android.versionCode` in `mobile/app.json` for each APK that is shared.
- Build without `EXPO_PUBLIC_SERVER_URL`, so the app talks to the hosted server.
- **The server first:** an app that needs a newer server gets it before the app is shared.
- Before sharing: the build log doesn't mention the debug key, the APK installs over the version people have, it opens, and both card games open.

**iOS.** Same code, bundle identifier `com.rajarani.game`. It needs a Mac with **Xcode**, **CocoaPods** and an **Apple Developer account** for signing, or an Expo account for building in the cloud (`mobile/eas.json` has the profiles). The steps are in [mobile/STORES.md](mobile/STORES.md). Neither is set up on the Mac this was written on, so there is no iOS build yet.

## 11. Fixed in December 2026

| What was wrong | Why | Now |
|---|---|---|
| Cricket cards were hard to read | Team, number and years stood on the photo, some letters were smaller than 6 points, and some names were in a team colour that was too light on white | Section 3. The weakest contrast went from 1.0 to 5.5 to 1, the smallest letters on a card from 5.7 to 10 points |
| Sideways, a figure was in a different place from card to card | Each card was laid out for its own numbers | All cards of a format are laid out for the longest ones |
| Two taps that came just too late looked like a player who had gone, and the table waited | Only a tap that counted was taken as a sign of life | Any tap is |
| The whole table was drawn again every second | The clock is part of the table | Cards and seats are drawn only when they change |
| A room asked for card set number 1e308 got "Something went wrong" | The number went to the database as it was | What can't be the number of a row is "not found" (`server/src/platform/ids.js`) |
| `npm test` sometimes failed or never ended | Six tests relied on luck or on a fast computer, and a failed one left connections open that tried to connect for ever | The tests wait for what they need, and leftover connections are closed |
| The list of superstars stuttered on Android: every picture came late | All 200 photos were kept ready, more than the graphics memory holds, so Android loaded them again for every picture | Rows are drawn three screens ahead. At most 1 picture in 100 comes late, and there are no gaps in the hardest fling |
