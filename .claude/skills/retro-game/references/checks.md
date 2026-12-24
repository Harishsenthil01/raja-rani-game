# Check the work

Say honestly what was checked and what wasn't. A browser can't show everything a phone does.

## 1. The tests

From the project folder:

```bash
npm test
```

All must pass. After a change to the rules, run `npm run copy-rules` first. A bug that was found gets a test, so it can't come back.

`server/test/rounds.test.js` is the round test: whole matches of every game with every size of table, played by people who tap twice, cheat, lose their connection and walk away. A new game is added to its `GAMES` and `VIEWS`. For a longer run after a big change:

```bash
ROUNDS=40 node --test --test-timeout=600000 server/test/rounds.test.js
```

In `mobile/`, look for real mistakes in what you changed (the project has many older style remarks; leave those):

```bash
npx eslint src 2>&1 | grep -E "no-undef|import/|no-unused|Parsing"
```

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
```

The user may have the app open too. Use a tab and a test account of your own, and close both afterwards.

The server allows only so many sign-ins in a few minutes. Scripts that sign in again and again get "Too many attempts": wait a little instead of changing the limit.

A browser tab in the background sleeps: animations stand still, places aren't measured, pictures stay white, and the screen can look empty. Bring it to the front or take a picture (which wakes it for a moment) before you call something broken. In Pass & Play, waking it counts as coming back to the app, so the secrets are covered again.

Sizes: **411 × 914** (a normal phone), **360 × 740** (a small one) and **914 × 411** (sideways, for matches).

**Many phones at once.** `scripts/many-phones.mjs` in this skill opens as many phones as a match needs, each with its own account, on a throwaway server. It touches them like a finger would, takes pictures, and reports text that is cut off, covered or off the screen, and buttons that something else lies on. How to use it is at the top of the file. Started by itself, it looks at the dashboard and at every game's first screen. This is what "round testing" means to the user: whole matches of every game with several people, and what goes wrong gets fixed.

Look at every screen this way, not only at the table. Histories, standings and the end of a match are where names were still cut off long after the table was right.

Go through this list, looking at real pictures of the screen:

- [ ] The whole way: sign in → dashboard → game → room → lobby → match → end → play again → four-dot icon → dashboard.
- [ ] Every number of players from the fewest to the most, upright and sideways.
- [ ] The longest names: 20 wide letters, such as `WWWWWWWWWWWWWWWWWWWW`. Nothing overlaps or is cut off, and each name is clearly next to its own cards.
- [ ] In the middle: whose turn it is, what to do, the clock. Someone who has never played knows what to tap.
- [ ] The movement: watch a whole turn. Can you follow who did what to whom?
- [ ] Time running out, a tie, a wrong move, a player leaving, the host leaving, the host ending a match early.
- [ ] A room code that belongs to another game: the message names that game.
- [ ] Reload the page in the middle of a match: you are back in it.
- [ ] No internet: the start of the app, Pass & Play, losing the connection and getting it back.
- [ ] Pass & Play from start to end, closing it halfway and carrying on. Nobody can see the next player's secrets.
- [ ] Pop-ups close with ✕ and with a tap outside.
- [ ] The *other* games still work: open each one and play a round.

## 3. Voice

A preview has no microphone. `scripts/voice-check.js` in this skill puts a steady tone in its place and measures what arrives.

1. Open the same room in two tabs with two different accounts. Two tabs share one sign-in on the same address, so use `http://localhost:8081` in one and `http://127.0.0.1:8081` in the other.
2. Run the script in both pages **before** they enter the room.
3. Turn a mic on in one tab, and run `await HEAR()` in the other.

Talking to everyone: about 100 packets in two seconds, with energy above 0. Talking privately to someone else, or with the mic off: 0 packets. Check both directions, and that the badge shows on the right player.

Then let one of them leave the room and come back, at least five times, and run `LINKS()` a second after each: the newest link must say `connected` every time. A fault that shows once in three joins is easy to miss.

One account in two tabs or on two phones is a known limit: voices go to whichever answers first.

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
- [ ] Updating from the version people have, with a Pass & Play game still running there.
- [ ] `smooth()` at every table: 55 pictures a second or more, and few of them late.

Seen only in the real app so far, so look at these first:

- Android draws text a little wider than a browser. Text fitted to the last point ends in "…". Use `src/lib/Fit.js` for names and titles, or leave some room.
- `adjustsFontSizeToFit` knows no lower limit on Android and makes a long name unreadably small. `Fit.js` adds one.
- A component that sets its own state from what it measures can go round without end ("Maximum update depth exceeded"), and the whole screen is gone. In a browser it was fine. `crashed()` in `emulator.mjs` notices it.
- The table has to reach the edges of the screen although nothing to tap may lie there: `platform/Backdrop.js`.
- Sideways, the status bar takes a strip of a table that has none to spare, so Raja Rani hides it: `components/room/SidewaysBar.js`.

Put the emulator back afterwards: airplane mode off, the settings above, and the release APK on it.

**Only on real phones:** two of them hearing each other over mobile data, an older phone, and a whole match on the live server.
