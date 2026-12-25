# Check the work

Say honestly what was checked and what wasn't. A browser can't show everything a phone does.

## 1. The tests

From the project folder:

```bash
npm test
```

All must pass, also when everything runs at once and the Mac is busy. A test that fails only now and then has a reason as well: find it (usually it reads from one phone what another has seen) instead of running it again. After a change to the rules, run `npm run copy-rules` first. A bug that was found gets a test, so it can't come back.

`server/test/rounds.test.js` is the round test: whole matches of every game with every size of table, played by people who tap twice, cheat, lose their connection and walk away. A new game is added to its `GAMES` and `VIEWS`. For a longer run after a big change:

```bash
ROUNDS=40 node --test --test-timeout=600000 server/test/rounds.test.js
```

**Every game has a referee,** a program that knows the rules only as they are written for the players, shares no code with the game, works out every move by itself and compares it with what every phone was told: `server/test/referee.js` (WWE and Cricket Cards), `referee-ace.js`, `referee-raja.js`, `referee-bingo.js`. `<game>-rounds.test.js` plays whole matches in rooms (every number of players, every rule of the host, forbidden moves in between, people who leave or lose the connection), `<game>-rounds-phone.test.js` on one phone and against computers. If a rule changes, change the referee by hand, from the words of the rule. A new game gets one, too. To see that a referee really notices something, break a rule in a copy of the server and run the test there: it has to fail.

`nonsense.test.js` sends strange values in every message of every game. Add a new game to its `GAMES`.

**Look at what a person would call silly, not only at what is forbidden.** The computers of Ace once led the very card that had just been cut, again and again: every move was allowed, every test was green, and to the user it was plainly broken. So count such things over many matches: the same card, guess or number again right after it failed, a move the whole table has just seen to be wrong. And see that a harder level really wins more often.

**A page that changes when the state changes** must decide that while drawing, not in an effect: an effect comes one frame late, the wrong page flashes up and animations are lost (that was how Raja Rani lost the last arrow of every round). Computers must not play faster than the table can show it.

**That a card is there doesn't prove that people can see it.** Its label was right all the time while it lay face down on Android. So look at what is on top: in every frame, for every card on the table, is its face visible and no back over it? Above all when something ends the turn in the same moment, as a cut does. Then cover a card on purpose and see that the check notices. What only Android draws wrongly (see *Don't swap a running animation* in `add-a-game.md`) no browser will show: say so in the report until a build has been looked at.

When the user wants a **test report**: one for each game, never mixed, with passed, failed and blocked, and only what was really run. `ROUND_LOG=<file>` writes down every comparison (`ROUND_LOG_ACE`, `ROUND_LOG_RAJA`, `ROUND_LOG_BINGO`, and each with `_PHONE`). The last ones are in `docs/testing/`.

In `mobile/`, look for real mistakes in what you changed (the project has many older style remarks; leave those):

```bash
npx eslint src --rule '{"no-undef":"error"}' 2>&1 | grep -E "no-undef|import/|no-unused|Parsing"
```

Run it after every larger change, before the user sees it: a name that is used but not imported stops the whole app ("DarkTheme is not defined").

**New SQL** also has to work on real PostgreSQL. With a PostgreSQL server at hand, run a game's connection tests against an empty database there:

```bash
TEST_DATABASE_URL=postgres://… node --test server/test/<id>.test.js
```

Never point tests at the online database, and don't create test accounts on the live server: real players are on it.

## 2. Look at it

Start the server on this computer and the app in a browser, or use the names in `.claude/launch.json`:

```bash
npm start
```

```bash
cd mobile && EXPO_PUBLIC_SERVER_URL=http://localhost:4000 npx expo start --web
```

**Never leave out `EXPO_PUBLIC_SERVER_URL`.** Without it the app talks to the live server, and your test accounts land among real players. Before the first sign-in, look at the network requests: they must go to `localhost:4000`.

Fill a room with test players:

```bash
node server/scripts/bots.js <ROOM_CODE> 4        # Raja Rani
node server/scripts/wwe-bots.js <ROOM_CODE> 3    # WWE Cards
node server/scripts/bingo-bots.js <ROOM_CODE> 3  # Paper Bingo
node server/scripts/ace-bots.js <ROOM_CODE> 3    # Ace in Cards; a new game gets its own
node server/scripts/wwe-bots.js <ROOM_CODE> 3 http://localhost:4000 cricket    # Cricket Cards
```

The user may have the app open too. Use a tab and a test account of your own, and close both afterwards.

The server allows only so many sign-ins in a few minutes. Scripts that sign in again and again get "Too many attempts": wait a little instead of changing the limit.

`many-phones.mjs` can also make a phone slower (`p.slow(6)`) and, with `DEV=1`, take the pages from the live preview. In its pages movement is switched off by default in the look tools; the rules only play their scenes with movement on.

A browser tab in the background sleeps: animations stand still, places aren't measured, pictures stay white, and the screen can look empty. Bring it to the front or take a picture (which wakes it for a moment) before you call something broken. In Pass & Play, waking it counts as coming back to the app, so the secrets are covered again.

Sizes: **411 × 914** (a normal phone), **360 × 740** (a small one) and **914 × 411** (sideways, for matches).

**Many phones at once.** `scripts/many-phones.mjs` in this skill opens as many phones as a match needs, each with its own account, on a throwaway server. It touches them like a finger would, takes pictures, and reports text that is cut off, covered or off the screen, and buttons that something else lies on. How to use it is at the top of the file. Started by itself, it looks at the dashboard and at every game's first screen. This is what "round testing" means to the user: whole matches of every game with several people, and what goes wrong gets fixed.

Look at every screen this way, not only at the table. Standings and the end of a match are where names were still cut off long after the table was right.

Go through this list, looking at real pictures of the screen:

- [ ] The whole way: sign in → dashboard → game → room → lobby → match → end → play again → four-dot icon → dashboard.
- [ ] Every number of players from the fewest to the most, upright and sideways.
- [ ] The longest names: 20 wide letters, such as `WWWWWWWWWWWWWWWWWWWW`. Nothing overlaps or is cut off, and each name is clearly next to its own cards.
- [ ] In the middle: whose turn it is, what to do, the clock. Someone who has never played knows what to tap.
- [ ] The movement: watch a whole turn. Can you follow who did what to whom?
- [ ] Time running out, a tie, a wrong move, a player leaving, the host leaving, the host ending a match early.
- [ ] **Somebody disappears,** on their own turn and on another's: the others see it at once, the match waits, coming back in time changes nothing, not coming back takes them out, and too few left ends it with a reason. Nobody plays for them, ever.
- [ ] A room code that belongs to another game: the message names that game.
- [ ] Reload the page in the middle of a match: you are back in it.
- [ ] No internet: the start of the app, Pass & Play, losing the connection and getting it back.
- [ ] Pass & Play from start to end, closing it halfway and carrying on. Nobody can see the next player's secrets.
- [ ] Pop-ups close with ✕ and with a tap outside.
- [ ] The *other* games still work: open each one and play a round.
- [ ] **The same page of all games side by side** (first page, friends, one phone, computer): the same parts in the same places. The user notices what one game has and another hasn't.
- [ ] **In Tamil and in Hindi** too, on the small phone: every screen and a whole match. The account's setting decides: `srv.app.store.savePreferences(userId, { language: 'ta' })` before the page opens.
- [ ] **Against the computer:** the page before it, a match with few and with the most computers, thinking, the break, *Save and exit* and carrying on, *End it now* and the result.
- [ ] **Signing in,** when something there has changed. `createApp({ google: { clientIds, keyFor }, firebase: firebaseStandIn().options })` takes stand-ins; `server/test/sign-in.test.js` and `server/test/firebase.js` show how, and the links are at `/auth/action?mode=…&oobCode=…`. The same tests run against Firebase's own test tool with `FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099` (README, *Switch on the emails*). In a page, `window.retroGoogle = async ({ nonce }) => token` answers for Google's window.

## 3. Voice

A preview has no microphone. `scripts/voice-check.js` in this skill puts a steady tone in its place and measures what arrives.

1. Open the same room in two tabs with two different accounts. Two tabs share one sign-in on the same address, so use `http://localhost:8081` in one and `http://127.0.0.1:8081` in the other.
2. Run the script in both pages **before** they enter the room.
3. Turn a mic on in one tab, and run `await HEAR()` in the other.

Talking to everyone: about 100 packets in two seconds, with energy above 0. Talking privately to someone else, or with the mic off: 0 packets. Check both directions, and that the badge shows on the right player.

Then let one of them leave the room and come back, at least five times, and run `LINKS()` a second after each: the newest link must say `connected` every time. A fault that shows once in three joins is easy to miss.

One account in two tabs or on two phones is a known limit: voices go to whichever answers first.

**Bad lines.** On one good Wi-Fi everything works; people's complaints come from everywhere else. `many-phones.mjs` puts a wire between its phones that can be made bad: `wire.loss = 0.15` loses packets, `wire.delay` holds them back, `wire.cut = () => true` leaves no direct way (then voices have to go over the server), `p.net(false)` takes the internet away. After each of these somebody has to be heard again within a few seconds, with the mic still on.

## 4. The real app

An APK is built only when the user asks. Until then, name what is in this section as not checked. When they do ask, check it on the emulator before you hand it over: things show up there that a browser doesn't show.

1. **The emulator,** in a terminal tab of its own:

   ```bash
   $HOME/Library/Android/sdk/emulator/emulator -avd rajarani -no-snapshot-save -no-boot-anim -gpu host
   ```

2. **A test build,** made as `mobile/ANDROID_RELEASE.md` says, but with `EXPO_PUBLIC_SERVER_URL=http://10.0.2.2:4600` and only `arm64-v8a`. It talks to a throwaway server on this Mac: `testServer(4600)` from `many-phones.mjs`. Never share this one.
3. **`scripts/emulator.mjs`** taps, types, reads the screen, takes pictures and brings friends into the room. Its rules are at the top of the file; most time was lost by not knowing them.
4. **The APK that is shared** comes last. Run `unset EXPO_PUBLIC_SERVER_URL` before building it, and see that no test address is in it: `unzip -p <the apk> assets/index.android.bundle | grep -a -c 10.0.2.2:4600` has to say 0 (and 1 for the test build, or its made-up people land on the live server). Install it over the older one and open it. Sign in with a name that doesn't exist: "Wrong username or password" shows that it reaches the live server, without making an account there.

What to go through:

- [ ] Sideways when the match starts, upright when it ends; the notch and the phone's buttons at the edges; every tap is taken.
- [ ] Android's Back button asks before leaving a match. The screen stays on during one.
- [ ] The question for the microphone, voices in both directions, and five times leaving and coming back.
- [ ] Pass & Play in airplane mode, with the app killed halfway and the match carried on.
- [ ] The longest names, a small phone (`adb shell wm density 480`, afterwards `wm density reset`) and large text (`settings put system font_scale 1.3`, afterwards `1.0`).
- [ ] Choosing a photo, where a game has that.
- [ ] Tamil and Hindi letters in every lettering, sounds and music (`adb shell dumpsys audio` shows what plays: nothing may be left `started` after the music is off).
- [ ] *Continue with Google* with a real account, in an APK signed with the release key. The emulator has no Google Play services.
- [ ] Updating from the version people have, with a Pass & Play game still running there.
- [ ] `smooth()` at every table: 55 pictures a second or more, and few of them late.

Seen only in the real app so far, so look at these first:

- **Long lists of photos stutter** although a browser shows them smoothly. Android keeps every photo that is on the page in its graphics memory, also far below the screen; when they don't fit, it loads them again for every picture. `adb shell dumpsys gfxinfo com.rajarani.game` counts them as *Slow bitmap uploads*. Scroll to the end and back before you measure. A `windowSize` of 7 is enough even for hard flings; photograph the list while it moves to see that there are no gaps.
- **Reading the screen hangs** on pages that never stand still, such as the dashboard and every table. Go on by time there, and take the places to touch from a picture.
- Android draws text a little wider than a browser. Text fitted to the last point ends in "…". Use `src/lib/Fit.js` for names and titles, or leave some room.
- `adjustsFontSizeToFit` knows no lower limit on Android and makes a long name unreadably small. `Fit.js` adds one.
- A component that sets its own state from what it measures can go round without end ("Maximum update depth exceeded"), and the whole screen is gone. In a browser it was fine. `crashed()` in `emulator.mjs` notices it.
- The dashboard never stands still (its posters move), so `nodes()` stays empty there. Open pages with `open('/settings')`, or tap by position.
- The table has to reach the edges of the screen although nothing to tap may lie there: `platform/Backdrop.js`.
- Sideways, the status bar takes a strip of a table that has none to spare, so Raja Rani hides it: `components/room/SidewaysBar.js`.

Put the emulator back afterwards: airplane mode off, the settings above, and the release APK on it.

**Only on real phones:** two of them hearing each other over mobile data, an older phone, and a whole match on the live server.

**An iPhone** has never run this app: no Xcode on this Mac. Say so whenever something is about iPhones. `mobile/STORES.md` has the table of what was tested where; keep it true.
