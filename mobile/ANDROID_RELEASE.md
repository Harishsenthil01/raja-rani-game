# Retro Game for Android: build, share, update

One APK, shared with everyone. Each phone runs it on its own: no Mac, no development server, no shared Wi-Fi.

> **The newest APK is `retro-game-2.0.0.apk`,** in the project folder, built on 24 December 2026. It talks to the hosted server, which runs the matching version. `raja-rani-1.2.0.apk` is the one before it, with Raja Rani only.

```
                 retro-game-2.0.0.apk  (same file for everyone)
                 /                                         \
   Phone A                                            Phone B
   Raja Rani, WWE Cards, Paper Bingo,                 Raja Rani, WWE Cards, Paper Bingo,
   Ace in Cards                                       Ace in Cards
   SQLite: rajarani.db (A's data only)                SQLite: rajarani.db (B's data only)
   Pass & Play works offline                          Pass & Play works offline
          \                                                 /
           \____ online rooms and voice: internet → the hosted game server ____/
```

- **Pass & Play:** one phone, passed around. Players, settings, matches in progress and finished matches are stored in that phone's own database. Works in airplane mode once someone has signed in on that phone.
- **Online rooms:** players on different phones meet through the hosted server. Its address is built in: `https://raja-rani-game-r9p6.onrender.com` (`extra.serverUrl` in `app.json`).

## 1. Build the APK

Needed on the Mac (already set up on this one): Node 20 or newer, Java 17 and the Android SDK. Run these one after another in the same terminal, starting in the project folder:

```bash
cd mobile && npm install
```

```bash
export JAVA_HOME=/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home ANDROID_HOME=$HOME/Library/Android/sdk
```

```bash
CI=1 npx expo prebuild --platform android --no-install
```

```bash
cd android && ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a,armeabi-v7a
```

The finished file is `mobile/android/app/build/outputs/apk/release/app-release.apk`. Copy it out as `retro-game-2.0.0.apk`. The last option makes the file smaller by leaving out the parts that only emulators on Intel computers need.

Before sharing it, check that:

- The build log does **not** say "signed with the DEBUG key".
- The app opens on a phone, and with Wi-Fi off you can sign in and create a room.
- It installs over 1.2.0, and the earlier Pass & Play games are still there.

**For the next release,** raise both numbers in `app.json`: `version` (what people see, now 2.0.0) and `android.versionCode` (must go up every time, now 6).

**Another server:** run `export EXPO_PUBLIC_SERVER_URL=https://your-server` before the last two commands. Never build a Wi-Fi address into an APK you share.

The `android/` folder is generated. Change native settings in `app.json` or in a config plugin (`plugins/`), never by hand.

### The signing key

Release builds are signed with `credentials/release.keystore`; its passwords are in `credentials/keystore.properties`. `plugins/withReleaseSigning.js` connects them. Both files are left out of git and of the source zip.

> **Back up the `mobile/credentials/` folder somewhere safe (password manager, encrypted drive).** Every update must be signed with this exact key. If it is lost, phones can't update: people would have to uninstall, and lose their Pass & Play data.

## 2. Install it on phones

1. Send the APK to the phone (WhatsApp, Google Drive, USB cable…).
2. Open it there. Android asks to allow installs from that app → **Settings → Allow from this source**, then go back and tap **Install**.
3. If Google Play Protect warns about an unknown developer, tap **More details → Install anyway**. That is normal for apps shared outside the Play Store.
4. Open **Retro Game** and sign in, or create an account. This needs internet once.

Works on Android 7.0 and newer.

**Updating:** install the new APK over the old one. Accounts, matches and settings stay. The icon on the phone changes from *Raja Rani* to *Retro Game*: it is the same app (`com.rajarani.game`). A phone with a version older than 1.1.0 has to uninstall that one first, because it was signed differently.

**Uninstalling** deletes that phone's database (its Pass & Play matches, players and settings) and the saved sign-in. Android backups are off for this app, so a reinstall starts empty. Online accounts, rooms and history live on the server and come back after signing in. *Clear storage* in Android's settings does the same as uninstalling.

**Moving to a new phone:** Pass & Play data stays on the old phone; there is no export yet.

## 3. The database on the phone

| | |
|---|---|
| Library | `expo-sqlite` (Expo's own SQLite module) |
| File | `rajarani.db` in the app's private storage. Other apps can't read it, and it is not in Android's backups. |
| Created | On first launch. Later launches open the same file; nothing is recreated or dropped. |
| Crash safety | A write is either fully saved or not at all, even if the app is killed. Writes wait for each other. A match in progress is saved after every step. |
| Versions | `PRAGMA user_version` and the append-only `MIGRATIONS` list in `src/db/index.native.js`. Each one runs once, inside a transaction. |

**Version 1** (since 1.1.0): `settings`, `players`, `games`, `game_players`, `round_results` (Raja Rani's Pass & Play) and `online_cache` (a copy of the signed-in account's profile, history and card sets, for when there is no internet).

**Version 2** (new in 2.0.0): `matches`, `match_players`, `match_rounds`. Every other game's Pass & Play uses these three, told apart by the game's id, so the next game needs no new tables. The players' names are shared by all games. A phone with 1.x data is upgraded the first time the new app opens its database, and nothing it had is touched.

**Adding a change later:** append a new entry to `MIGRATIONS`. Never edit or reorder one that has shipped, and never drop a table with people's data.

Reading and writing goes through `src/db/repo.js`. In a browser, `repo.web.js` does the same job with the browser's storage.

**Security:** passwords are never stored on the phone. The sign-in token is kept in the Android Keystore, not in the database. Signing out, or signing in as someone else, wipes the token and that account's saved copy.

**Permissions:** internet and network state; microphone (asked when someone first turns it on); audio settings and Bluetooth (to send voices to a headset); vibration; keeping the screen on during a match. Camera, storage, overlay and fingerprint are blocked. Choosing a photo for a card uses Android's own photo picker, which needs no permission.

## 4. What works without internet

| | Offline |
|---|---|
| Pass & Play in every game: players, rules, playing, carrying on, results, history | Yes. The phone must have signed in once before. |
| Your own WWE card sets in Pass & Play | Yes, once they have been opened with internet. If a photo can't be loaded, the card shows a drawn portrait. |
| Profile and online history | The last saved copy, with a note that you're offline |
| Online rooms, voice, creating an account, signing in, renaming, editing cards | Needs internet; the app says so |

## 5. Test record

### 2.0.0 (24 December 2026)

**On an Android 16 emulator, with the real app** and friends on other phones in the same room:

- Updating from 1.2.0 with a Pass & Play game still running: the players and the game are kept, and it carries on after signing in.
- Opens upright, in under five seconds. Every table runs at 55 to 60 pictures a second, with about 1 in 100 late.
- Creating an account, the dashboard, and a room in every game with friends joining.
- Raja Rani, WWE Cards, Paper Bingo and Ace in Cards: the phone turns sideways when the match starts and upright when it ends, taps are taken, Android's Back button asks before leaving a match, and the screen stays on.
- The microphone question, and voice in both directions with a second player. Joining again five times: connected five times.
- Pass & Play in airplane mode in every game, with the app killed in the middle and the match carried on.
- Choosing a photo for a card of your own: Android's picker opens, the photo is cropped, saved and shown on the card.
- The phone set to large text, and names of 20 letters on a normal and a small phone.
- The APK that is shared: it installs over the older ones, opens, reaches the hosted server and shows no address. No account was made there.
- No crash of the app in any of these runs.

**In browsers at phone size,** up to ten real players at once, each with their own screen: whole matches of every game from sign-up to the rematch, with 2 to 8 players (Raja Rani 3 to 10), upright and sideways, from 640 × 320, with the longest names, with players who lose their connection and players who walk out.

**`npm test`: 232 of 232 pass.** They include whole matches of every game with every size of table, played by people who double-tap, cheat, drop out and leave (`server/test/rounds.test.js`), the phone's real database code and the upgrade from version 1 to 2.

### Still to check on real phones

An emulator can't show these:

- [ ] Two phones hear each other over mobile data. On strict networks this needs a relay server (README, `TURN_URL`).
- [ ] The animations run smoothly on an older phone.
- [ ] A whole match with friends on the hosted server.

### Earlier versions

1.1.0 to 1.2.0 were checked on an Android 16 emulator: launch without a development server, airplane mode, data kept after a forced close and after an update, private storage, sign-up and rooms against a test server, connecting over mobile data only, and tapping through every Raja Rani screen without a crash.

## 6. What changed

**2.0.0 — Retro Game**
- One sign-in and a dashboard for all games; the app's name and icon are Retro Game.
- New game WWE Cards: online rooms for up to 8, Pass & Play, card manager, 200 cards with real photos.
- New game Paper Bingo: online rooms for up to 8, private 5 × 5 sheets, Pass & Play, history.
- New game Ace in Cards: online rooms for up to 8, a full pack of cards, a penalty card for every round, limits the host can set, Pass & Play, history and statistics.
- The dashboard shows a "Play now" button for every game.
- Raja Rani: the four-dot button to all games; Pass & Play is reached inside the game, after signing in; the scoreboard shows five rounds in one row and keeps players who left. Its rules and look are unchanged.
- Voice chat in every game's rooms. Fixed: two players could stay silent to each other after one of them joined, because the answer to one call was taken for the answer to the next.
- Database version 2.
- **Fixed in round testing.** Raja Rani: the ₹0 for too many misses goes to whoever guessed wrong, not to the player they wrongly accused; the result says whether it was the misses or the time; a double tap is one guess; "next round" with too few players left shows the final result; up to ten players sit without covering each other; a phone call stops the clock in Pass & Play; a lost connection is shown. Every game: the host gets the room back after being away. Paper Bingo and Ace in Cards: the table reaches the edges of the screen, and titles are no longer cut off on Android. Everywhere: long names get smaller instead of being cut off (`src/lib/Fit.js`), so the winner's name no longer runs off a small screen.
- The app keeps its own text sizes, also when the phone is set to large text (`plugins/withOwnTextSize.js`), because the tables are measured to the point.
- New packages: `expo-image-picker` (choose a photo), `expo-image-manipulator` (crop and shrink it), `expo-keep-awake` (screen stays on during a match), three fonts for Paper Bingo (`chewy`, `fredoka`, `kalam`) and two for Ace in Cards (`abril-fatface`, `jost`).

**1.2.0** — fixed the app closing when History, Profile or Play was tapped; server details hidden; deleted accounts are signed out instead of blocking Start; a failed screen offers "Try again".

**1.1.1 / 1.1.2** — round results as playing cards; the hosted server's address built in; waits for a sleeping server.

**1.1.0** — standalone release: SQLite database, Pass & Play, own signing key, offline copy of the profile and history.
