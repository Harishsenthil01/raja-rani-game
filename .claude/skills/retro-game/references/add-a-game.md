# Add a game

WWE Cards is the model, and Paper Bingo is the second one built the same way: on the platform, touching nothing outside their own folders except a few lists. Copy the *shape* of their files, never their look. Paper Bingo is the shorter one to read, and the better start for a game without cards or for a light theme. Ace in Cards is the one to look at for hands of playing cards and for several rounds with a result after each.

**Shall it play like a game that exists?** Then it doesn't get a table of its own. Cricket Cards uses all of WWE Cards: on the server `new WweRooms({ game: '<id>', cards, … })` with `tableEvents`, `tableRoutes` and `tableSummary` from `games/wwe/table.js`, and a `cards` object with `builtInId`, `summary(id)` and `deck(id)`; on the phone a skin (`games/wwe/skin.js` says what is in it) and pages that are one line: `export { default } from '../wwe/friends';`. Its own are the cards, the look, the words that differ (`<id>.lobby` is used instead of `wwe.lobby`) and where the cards come from. When a WWE screen needs something new for it, take it from the skin; never write `if (game === …)`.

If something is missing when you follow these steps, add it here.

- [0. Decide what the game is](#0-decide-what-the-game-is)
- [1. The rules, on the server](#1-the-rules-on-the-server)
- [2. Rooms and events](#2-rooms-and-events)
- [3. The game on the phone](#3-the-game-on-the-phone)
- [4. Pass & Play](#4-pass--play)
- [5. The computer](#5-the-computer)
- [6. The words](#6-the-words)
- [7. Tests and bots](#7-tests-and-bots)
- [Traps](#traps)

`<id>` below is a short name in small letters, such as `ludo`. It is the folder name, the start of every event and web address, and the game's mark in the database. It can't change later.

## 0. Decide what the game is

Write it down in half a page before any code, and show the user only what they need to choose. For a well-known game take its usual rules.

- Name, one line for the dashboard, fewest and most players.
- What is secret, and from whom.
- What a turn is (one tap, if possible), what ends a round, what ends the match.
- Ties. Running out of time. A player who leaves, or loses the connection.
- What the host can choose, with sensible defaults.
- Does it work on one phone? Then it gets Pass & Play.
- How a computer plays it: what a beginner, a sensible player and a good one would do with only what their seat can see.
  Also what would look silly to everybody at the table (the same card or guess again right after it failed): no level may do that, not even Easy. Allowed is not enough.
- The look, as different as possible from the games that exist: three words for the mood, colours, lettering, background, what the cards or the board look like, how things move.

## 1. The rules, on the server

In `server/src/games/<id>/`:

| File | What is in it |
|---|---|
| `config.js` | `LIMITS`, `PACE` (how long each step is shown), the host's options with the words the app shows, `defaultConfig()`, and `sanitizeConfig(raw)` → `{ config, errors }`. Nothing from a phone is trusted: everything goes through this. |
| `engine.js` | The rules as plain functions over one `match` object that can be saved as JSON. No clock, no network, no database. The phone runs a copy, so leave out the newest JavaScript functions (such as `Object.groupBy`). |
| `host.js` | A copy of WWE's: `PlayError` and `randomInt`, the two things the rules need from outside. On the server `randomInt` comes from `crypto`, so nobody can predict a deal: use it for everything random. |
| `record.js` | What a finished match adds to its players' numbers: `tally(match)` → `[{ userId, rank, score, stats }]`. Everyone who won needs `rank: 1`, also in a shared win: the profile counts those. `stats` are plain numbers, added up over all matches; of a name that begins with `max:` or `min:` the best one stays. The match itself isn't kept. |

The engine usually has: `createMatch`, `begin`, one function per move, `advance` (after a result was shown), `timeUp`, `removePlayer`, `endMatch` and `viewMatch(match, viewerId)`.

- A match has a `phase` (such as `deal`, `choose`, `reveal`, `done`) and a `turn` number that goes up with every turn. A move names the turn it is for, so a second tap or a late one is refused.
- Every move checks in this order: right phase, a player of this match, their turn, this turn, an allowed choice. Each refusal is a `PlayError` with a sentence for the player.
- `viewMatch` builds what one player may see from nothing, instead of copying the match and deleting secrets. Then nothing slips through. Think about what a harmless looking fact gives away: in Paper Bingo, *which* line somebody completed would name five of their numbers, so only the count is sent.
- **Before you design the screens, play a few thousand random matches in a script.** It shows how long a round really takes, whether it always ends, and the largest hand or board the table has to hold.
- How long a step is shown is worked out in one function that both the server and Pass & Play use (`stepMs` in Paper Bingo's engine), so the two can't drift apart.

## 2. Rooms and events

`rooms.js` is a class that extends `GameRooms` from `server/src/platform/rooms.js`. Start from a copy of `games/wwe/rooms.js` and take out what is about cards (`this.cards`, everything with `set`, and the `deal` step if the game has none). The platform brings codes, joining, who is online, a new host when the host is away, timers, saving, restoring after a restart, renaming and deleted accounts. The game supplies:

| Method | Must do |
|---|---|
| `constructor` | `super({ ...rest, game: '<id>', timing: { ...PACE, ...timing } })` |
| `settings(user, raw, room)` | Check the host's rules and return what to store on the room. `room` is `null` for a new one: then also return the empty match fields. |
| `capacity(room)` | The most players. |
| `arm(room)` | Start the clock for the current step with `this.stepClock(room, step, ms, whoseTurn)`. It only restarts when the step changes, and stands still while that player is gone. If nobody is online, the match waits. When a turn runs out: `this.absence.missedTurn(userId)`. |
| `playerLeft(room, player, why)` | Someone is out of the match: they left, or didn't come back in time (`why` is `'away'`). The platform has decided that already; the game takes them out, goes on, and ends when too few are left. **Never let the game or a computer move for them.** |
| `stateFor(room, userId)` | What this player may see. Shared code needs `game`, `code`, `me`, `hostId`, `status` (`lobby`, `playing`, `finished`), `players: [{ userId, username, ready, online }]` and `serverNow`. |
| `start`, the moves, `end`, `again` | Each one runs in `this.exclusive(…)`, checks `requireRoom` (and `requireHost`), changes the match, then calls `this.touch(room)`, which sends everyone their view and saves. |

`index.js` ties it together: `{ id, name, create(ctx) }`. Copy Ace's, and keep `meta`, `routes` (`/rooms/:code`), `events` (`<id>:create`, `join`, `leave`, `config`, `ready`, `kick`, `start`, the moves, `end`, `again`, `sync`), `summary` (the numbers on the profile) and `sweep`. `publicRoutes` can be an empty function. `createGameStore(store.sql, '<id>')` from `platform/gameStore.js` saves the rooms and adds up what everybody has done. Leave out `takeOver` and the two old addresses that only app 2.0.0 asks for.

Then add it to the list in `server/src/games/index.js`:

```js
export const GAMES = [wwe, ludo];
```

Voice, room lookup across games, the numbers on the profile and the database tables (`game_rooms`, `player_totals`) now work without further changes. A game that needs tables of its own creates them itself, like `games/wwe/store.js`, with names starting with `<id>_`.

## 3. The game on the phone

Everything the game draws goes in `mobile/src/games/<id>/`, its screens in `mobile/src/app/(app)/<id>/`.

| File | What it is |
|---|---|
| `games/<id>/theme.js` | Colours `c`, letters `f` (`FONTS` from `lib/type.js`, not fonts of its own), buttons `btn`, with the same keys as `games/wwe/theme.js`. The shared kit draws itself with it. **Change all of it:** `slant` (slanted or round buttons), `btn` and `headerShade` too. With only new colours in `c`, every screen still looks like WWE. The top of `kit/index.js` lists what else a theme can set: `round` (corners), `caps: false` (ordinary letters instead of capitals), `panel` (a style for every panel) and `drop` (a button that stands up on an edge). Needs more? Add another optional key there; without it, the other games must look exactly as before. |
| `games/<id>/Poster.js` | Its picture on the dashboard: the background, something of the game at the right, and `<PosterLogo>` in front of it at the left. |
| its logo | A function in `mobile/art/names/make.mjs` draws it (900 × 600, metal, wax, neon, whatever fits the game), and one line in `platform/GameLogo.js` shows it. Look at it large and at 100 points wide. |
| `games/<id>/state.js` | Listens to `<id>:state`, `<id>:none` and `<id>:kicked`, asks for `<id>:sync` when connected, and offers `{ table, connected, send, now, game, rules, saveRules }`. Copy WWE's. |
| `games/<id>/Lobby.js`, `Match.js`, `Final.js`, … | Drawn new for this game. |
| `games/<id>/HowTo.js` and its `HowSheet` | All the rules in a `<RiseSheet>`, with something to try or to watch above the words. `top` keeps that in place while the words are scrolled. |
| `app/(app)/<id>/_layout.js` | Theme, background, provider and voice line around all its screens (below). |
| `app/(app)/<id>/index.js` | The first page: `<GameHome>` from `platform/GameHome.js`. The game gives it a picture with its name (about 236 high), how to play in four short sentences, and the sheet with all the rules. Nothing else goes there, so that all games stay alike. |
| `app/(app)/<id>/friends.js` | *Play with friends*: `<FriendsPage>` from `platform/FriendsPage.js`. The game says which rules a new room gets with one tap (`rules`). A new room, joining with a code and Pass & Play come with it. |
| `app/(app)/<id>/room/[code].js` | Shows Lobby, Match or Final by `table.status`; joins once when opened by a link. |
| `app/(app)/<id>/create.js` | The rules, for a new room or for the one the host is in. |

```jsx
export const unstable_settings = { anchor: 'index' };

export default function LudoLayout() {
  return (
    <Kit theme={LUDO}>
      <View style={{ flex: 1, backgroundColor: LUDO.c.bg }}>
        <Backdrop />
        <LudoProvider><Voice>
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: 'transparent' }, animation: 'fade' }} />
        </Voice></LudoProvider>
      </View>
    </Kit>
  );
}

function Voice({ children }) {
  const { table } = useLudo();
  return <VoiceProvider room={table} channel="ludo:" paused={onOnePhone(usePathname())}>{children}</VoiceProvider>;
}
```

**A light theme** also needs `<StatusBar style="dark" />` in this layout, colours for `<DashboardButton color border background />` (it is made for dark screens), and dark versions of `gold`, `good` and `bad`, which are used for text.

Then the entry in `mobile/src/games/registry.js`. The comment there explains each field; a game whose background runs under the notch sets `edges: true` and keeps its screens clear of it itself, as WWE's layout does. The dashboard, profile, curtain and pop-up messages pick the game up from this list.

On the match screen:
- `useSideways()` from `lib/orientation.js`, in the match only, so the lobby and the winner page stay upright.
- `<MicButton room={table} />` next to the player's own name, `<TalkBadge userId={…} />` on everyone else, `<SoundButton />` in the title bar (`kit/Voice.js`). The mic also belongs in the lobby and on the final screen.
- Keep the screen on with `expo-keep-awake`, and let Android's back button ask before leaving.
- Work out all places on the table in one function (like `games/wwe/layout.js`), for upright and sideways and every number of players. Things that fly between places need exact numbers. Give it a test like `server/test/bingo-table.test.js`: many screen sizes, every number of players, nothing overlaps and nothing leaves the screen.
- Read every animation off the server's clock (`match.opened`, `match.deadline` and `now()`), as `games/wwe/clock.js` and `motion.js` do. Then all phones show the same moment, and one that joins late is in step.

Spaces, sizes and corners come from `lib/design.js`. Pop-ups are the kit's `Sheet`: in the middle, with a ✕, closing with a tap beside them. Only the rules come up from the bottom, in a `RiseSheet`. A game with cards of its own shows them with `games/wwe/CardGrid.js` and names the photographers with `games/wwe/CreditsPage.js`.

## 4. Pass & Play

The phone runs the same rules as the server, as copies.

1. List the rule files in `COPIES` in `server/scripts/copy-rules.js` (`games/<id>/engine.js` → `games/<id>/local/engine.js`, and the same for `config.js`), then run `npm run copy-rules`. A test fails if a copy differs.
2. Write `local/host.js` (copy WWE's), `local/match.js` (the clock, saving after every step, taking the phone, carrying on) and `local/Table.js`, which gives the table screens the same things as `state.js`, so Match and Final are used unchanged. It wraps them in `<NoVoice>`. From WWE's `match.js`, take out `set` and `deck` and what `reason()` says about cards.
3. Screens: `app/(app)/<id>/pass/index.js` (carry on, who plays, rules) and `pass/play.js`. Set `offline: '/<id>/pass'` in the registry.
4. Save through `db/repo.js`: `createMatch`, `saveMatch` after every step, `activeMatch` to carry on, and `dropMatch` when it is over. They take the game's id, so no new tables are needed. Anything added to `repo.js` is added to `repo.web.js` too.

Before each turn a screen says who gets the phone and why: while `table.waiting` is set, the match screen shows that instead of the table, with a button that calls `take()`. Until that player taps, `tableOf()` leaves their secrets out and their clock stands still. When the app goes to the background, hide them again.

## 5. The computer

Everything around it is in `mobile/src/platform/computer/`: who the computers are, whose turn it is, how long they think, the levels, pausing, saving, carrying on, the record. A game brings four small things in `mobile/src/games/<id>/computer/`:

1. **`<Name>AIAdapter.js`** extends `GameSpecificAIAdapter`. `legal(view, me)` lists every move the rules allow now. `choose({ view, legal, memory, level, extra, rng })` picks one: *easy* any of them, *medium* sensibly, *hard* as well as the view and the memory allow. `observe(memory, view, me)` writes down what somebody with a good memory would have noticed; the memory is plain data and saved with the match. **`view` is what `viewMatch()` makes for that seat, and it is all there is.** Never pass the match itself.
2. **`match.js`**: `export const solo = createSoloMatch({ … })` tells the shared host how this game starts, whose turn it is, how to play a move, when time is up and who has won. Ace's is the shortest to read.
3. **`Table.js`** gives the table screens the same things as `state.js`, so Match and Final are used unchanged. They only ask `table.solo` where something differs (nobody to invite, *Change computers or rules* instead of the lobby).
   If the table needs time to show a move (an arrow that flies), say so with `shown(match)` in `match.js`: no computer plays before that.
4. **Screens**: `app/(app)/<id>/computer/index.js` (`<ComputerSetup>` with the game's own rules) and `play.js` (`<SoloPlay>`). Set `computer: '/<id>/computer'` in the registry.

Then let the levels play each other a few thousand times in a script. Hard has to win clearly more often than medium, or say honestly that the game is mostly luck, like Raja Rani.

Long names: next to small cards use `shortName()` from `AIPlayerFactory.js`. It leaves out the word "Computer", so the part that tells them apart isn't cut.

## 6. The words

A new file `platform/language/dictionary/<id>.js`, added to `AREAS` in its `index.js`: `'lobby.start': ['English', 'Tamil', 'Hindi']`. In the code: `tr('<id>.lobby.start')`.

- `{name}` is a gap, `one|many` are two forms chosen by `n`, and `key_you` is what is said when it is about the player who holds the phone. `rich()` is for a coloured word inside a sentence. Never glue sentences together from pieces, because the order of words differs.
- Names go in the registry's `common.game.<id>` and `account.line.<id>`, rules in `<id>.rule.<rule>.<option>` and the same with `.text`.
- Everything the rules and the server can say goes in `dictionary/server.js`, exactly as it is written there. `said()` finds it. New labels of the profile too.
- **Never call `tr()` outside a function.** The file is loaded before the language is known, and the English would stay. Every screen calls `useLanguage()` once.
- Never compare with a text that is shown (`name === 'You'`): in another language it is something else. Compare ids.
- Tamil is long. Buttons and chips get smaller by themselves (`lib/Line.js`), titles take a second line (`Lines`), but in a tight place a shorter word is better. Tamil in the polite form; Hindi without verbs that say whether somebody is a man or a woman.

## 7. Tests and bots

- `server/test/<id>-engine.test.js`: the rules, and a few hundred random matches from start to end. Check something that must always be true, such as "every card is in exactly one place".
- `server/test/<id>.test.js`: a real server with real connections (see `wwe.test.js`): a whole match, a move out of turn, a double tap, time running out, leaving, coming back, a restart. **Search everything that was sent to one player for what they must not see.** Leave out of that search what is public anyway: a list of called numbers matches a hidden row by chance now and then, and the test fails for nothing.
- `server/test/absence.test.js`: add the game to the list, so that players who disappear are tried there too.
- `server/test/<id>-phone.test.js`: Pass & Play with the phone's real database code (see `wwe-phone.test.js`).
- `server/test/computer.test.js`: add the game to `RULES` and `MOVE`. Then whole matches are played with every number of computers on every level.
- `server/test/language.test.js` finds missing texts, wrong gaps and sentences without a translation by itself.
- `server/test/rounds.test.js`: add the game to `GAMES` (how it is played) and `VIEWS` (what every view must be like). Then it is played with every size of table by people who double-tap, cheat, drop out and leave.
- **A referee of its own:** `server/test/referee-<id>.js`, written by hand from the words of the rules, without a line of the game's code, and `<id>-rounds.test.js` and `<id>-rounds-phone.test.js` that play whole matches under its eyes (copy Ace's, the shortest). Then break ten rules in copies of the server and see that it notices each one.
- `server/test/nonsense.test.js`: add the game to `GAMES`.
- `server/scripts/<id>-bots.js`: fills a room with test players (copy `wwe-bots.js`).

The older games' tests must pass without being touched. No test may count the games or expect a certain last one, or the next game breaks it. The tests run fast because the times can be set: `createApp({ timing: { <id>: { dealMs: 30, … } } })`.

## Traps

Each of these cost time once.

- **Opening two screens at once.** Pushing a game's first screen and its room together starts the game twice, and everything happens twice. `openGame()` in `platform/open.js` and `<DashboardButton />` do it one after the other: use them.
- **The voice line belongs in the layout,** not in the match screen, so it stays up from lobby to match to final.
- **Spoilers.** Don't write the result before the animation has shown it.
- **Words can give a secret away too.** While the phone changes hands, "You have no spades" tells everybody something. In Pass & Play say nothing about the next player's cards until they have taken the phone.
- **Don't announce what isn't certain yet.** "You're safe!" was wrong while the last card could still come back.
- **Two taps in one moment.** Remember the turn a move was sent for (`sent` in Ace's `Match.js`) and ignore the second tap. The server refuses it anyway, but the player would see a needless message.
- **Loops snap.** `Animated.loop` begins every turn from the value it was created with. A loop between 0.8 and 1 on a value that began at 0 jumps back to 0 each time. Let `useDrift` (0 to 1 and back) do the looping and multiply it with the rest, as `OpenFan` in Ace's `Poster.js` does.
- **Don't swap a running animation for a fixed value.** `opacity: over ? 1 : go.interpolate(…)` on an element that stays on the screen works in a browser. On Android the animation draws by itself (`useNativeDriver`) and can draw once more after the fixed value, and nobody corrects it: that is how a card stayed face down in Ace. Keep the animated value for as long as the element is there, and move it to its end instead. If the element has to look different afterwards, put something on top of it, or give it a new `key`.
- **Many cards at once.** A soft shadow on each of 30 cards is slow on older phones. `PlayingCard` has `flat` for that: a fine edge instead.
- **Long names.** Usernames have up to 20 letters. Write a name or a title with `<T fit>` from the kit, or with `lib/Fit.js` if it has a style of its own: one line that gets smaller instead of being cut off. Give it a parent with `minWidth: 0`; wrap icons beside it in a `<View>`, or they get squeezed. A sentence with a name in it may take two lines. At the table, where a size has to be known beforehand, `games/bingo/fit.js` works it out from the measured widths of the letters.
- **"You" in a list of names** comes first: "You and Priya win!", not "Priya and You".
- **A player who lost by a rule of the room needs to be told so.** All five letters crossed out and still second looks like a mistake; one sentence on the last screen explains it.
- **The voice code is shared** (`state/voice.js`, `platform/voice/VoiceLine.js`). For each pair one side calls, always the same one. The line checks by itself that sound really arrives, and builds the connection again if not. Test a change with bad lines too (`references/checks.md`): on one good Wi-Fi everything seems to work.
- **expo-audio on Android:** `remove()` doesn't stop a player. Use `letGo()` from `platform/sound/Sounds.js`. And it must be set to mix with other sounds before the first one plays, or every tap interrupts the music somebody is listening to.
- **Dragging inside a pop-up.** On a phone the window of a `Modal` takes every touch that nobody asks for when the finger lands. A `PanResponder` in there has to say yes in `onStartShouldSetPanResponder`; asking while the finger moves works in a browser only.
- **Two files that differ only in capitals** (`SoloMatch.js`, `soloMatch.js`) are one file on a Mac: the second overwrites the first.
- **Browsers round widths.** A text half a pixel too wide loses its last letters although `scrollWidth` says it fits. `Fit.web.js` measures with a `Range`.
- **Android draws differently.** A see-through button with a shadow shows a dark box: make disabled buttons solid, without shadow. A dashed border stays after it is removed: set `borderStyle: 'solid'`. In a pop-up, the area outside must be a normal part of the layout, not laid on top, or taps don't close it.
- **Two databases.** The server uses embedded PGlite here and real PostgreSQL online. New SQL is tested on both (`references/checks.md`).
- **A slow database must not stop a game.** Save with `this.background(…)` and never wait for it in the middle of a move.
- **Older app, newer server, and the other way round.** Phones update late. Don't change what an existing event or address means: add a new one. `isOn(game, meta)` tells whether the server knows a game.
- **Pictures** go in `mobile/assets/` at about the size they are shown. If a script draws them, keep it in `mobile/art/`. Flat drawings are smallest as PNG with few colours: 52 playing cards take 0.5 MB. 200 card photos at 720 × 641 take 6 MB.
