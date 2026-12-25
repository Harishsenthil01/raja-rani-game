# Retro Game for Android: build, share, update

One APK, shared with everyone. Each phone runs it on its own: no Mac, no development server, no shared Wi-Fi. For Google Play and for iPhones see [STORES.md](STORES.md).

> **The newest APK is `retro-game-2.1.0.apk`,** in the project folder, built on 25 December 2026. It is signed with the same key as before and installs over 2.0.0. **The code is already at 2.1.1** ([what changed](#6-what-changed)); that APK still has to be built, as described in section 2.
>
> **Put the new server online before you share it.** The one that is online is still 2.0.0. With it, the new app can sign in, play Raja Rani, WWE Cards and Ace in Cards with friends, and play every game on one phone and against the computer. **Cricket Cards and Paper Bingo with friends need the new server,** and so do Google sign-in, the emails, part of the repaired voice chat, and in rooms the corrections of 2.1.1 (against computers and on one phone they will be in the app). The steps are in the [README](../README.md#releasing).
>
> `retro-game-2.0.0.apk` is the one before it, with the first four games, and `raja-rani-1.2.0.apk` the one before that, with Raja Rani only.

```
                 retro-game-2.1.1.apk  (same file for everyone)
                 /                                         \
   Phone A                                            Phone B
   Raja Rani, WWE Cards, Paper Bingo,                 Raja Rani, WWE Cards, Paper Bingo,
   Ace in Cards, Cricket Cards                        Ace in Cards, Cricket Cards
   SQLite: rajarani.db (A's data only)                SQLite: rajarani.db (B's data only)
   Pass & Play works offline                          Pass & Play works offline
          \                                                 /
           \____ online rooms and voice: internet → the hosted game server ____/
```

- **Pass & Play:** one phone, passed around. Players, settings and matches in progress are stored in that phone's own database. Works in airplane mode once someone has signed in on that phone.
- **Playing with the computer:** on this phone alone, also in airplane mode. The match that is waiting and the record against each level are in that phone's own database.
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

The finished file is `mobile/android/app/build/outputs/apk/release/app-release.apk`. Copy it out as `retro-game-2.1.1.apk`. The last option makes the file smaller by leaving out the parts that only emulators on Intel computers need.

Before sharing it, check that:

- The build log does **not** say "signed with the DEBUG key".
- The app opens on a phone, and with Wi-Fi off you can sign in and create a room.
- It installs over the version people have, and the earlier Pass & Play games are still there.
- *Continue with Google* opens Google's window. It only works in an APK signed with the release key, because Google knows the app by its package name and that key (README, *Switch on Google*).

**The version** is already set for this release: `version` 2.1.1 (what people see) and `android.versionCode` 8. For the one after it raise both in `app.json`; the `versionCode` must go up every time.

**For Google Play** the last command is `./gradlew bundleRelease` instead. The bundle is in `mobile/android/app/build/outputs/bundle/release/`.

**Another server:** run `export EXPO_PUBLIC_SERVER_URL=https://your-server` before the last two commands. Never build a Wi-Fi address into an APK you share: with an `http://` address the app also accepts unencrypted connections (`app.config.js`).

The `android/` folder is generated. Change native settings in `app.json`, `app.config.js` or in a config plugin (`plugins/`), never by hand.

### The signing key

Release builds are signed with `credentials/release.keystore`; its passwords are in `credentials/keystore.properties`. `plugins/withReleaseSigning.js` connects them. Both files are left out of git and of the source zip.

> **Back up the `mobile/credentials/` folder somewhere safe (password manager, encrypted drive).** Every update must be signed with this exact key. If it is lost, phones can't update: people would have to uninstall, and lose their Pass & Play data.

## 2. Install it on phones

1. Send the APK to the phone (WhatsApp, Google Drive, USB cable…).
2. Open it there. Android asks to allow installs from that app → **Settings → Allow from this source**, then go back and tap **Install**.
3. If Google Play Protect warns about an unknown developer, tap **More details → Install anyway**. That is normal for apps shared outside the Play Store.
4. Open **Retro Game** and sign in, or create an account. This needs internet once.

Works on Android 7.0 and newer.

**Updating:** install the new APK over the old one. Accounts, matches in progress and settings stay. The icon on the phone changes from *Raja Rani* to *Retro Game*: it is the same app (`com.rajarani.game`). A phone with a version older than 1.1.0 has to uninstall that one first, because it was signed differently.

**Uninstalling** deletes that phone's database (its Pass & Play matches, players and settings) and the saved sign-in. Android backups are off for this app, so a reinstall starts empty. Online accounts, rooms and what everybody has won live on the server and come back after signing in. *Clear storage* in Android's settings does the same as uninstalling.

**Moving to a new phone:** Pass & Play data stays on the old phone; there is no export yet.

## 3. The database on the phone

| | |
|---|---|
| Library | `expo-sqlite` (Expo's own SQLite module) |
| File | `rajarani.db` in the app's private storage. Other apps can't read it, and it is not in Android's backups. |
| Created | On first launch. Later launches open the same file; nothing is recreated or dropped. |
| Crash safety | A write is either fully saved or not at all, even if the app is killed. Writes wait for each other. A match in progress is saved after every step. |
| Versions | `PRAGMA user_version` and the append-only `MIGRATIONS` list in `src/db/index.native.js`. Each one runs once, inside a transaction. |

**Version 1** (since 1.1.0): `settings`, `players`, `games`, `game_players`, `round_results` (Raja Rani's Pass & Play) and `online_cache` (a copy of the signed-in account's profile and card sets, for when there is no internet).

**Version 2** (new in 2.0.0): `matches`, `match_players`, `match_rounds`. Every other game's Pass & Play uses these three, told apart by the game's id, so the next game needs no new tables. The players' names are shared by all games. A phone with 1.x data is upgraded the first time the new app opens its database, and nothing it had is touched.

**Version 3** (new in 2.1.0): `solo_matches` and `solo_rounds`, the matches against the computer in every game. Nothing from before is touched. The language and the other settings are in `settings`, as before; with an account they are also kept on the server.

**Version 4** (new in 2.1.0): finished matches aren't kept any more. `solo_totals` holds how many matches against each level were played and won, and takes over those from before. The old records stay in the file untouched. A player who is removed from the list is only put aside (`players.gone`) if there are old records with them.

**Adding a change later:** append a new entry to `MIGRATIONS`. Never edit or reorder one that has shipped, and never drop a table with people's data.

Reading and writing goes through `src/db/repo.js`. In a browser, `repo.web.js` does the same job with the browser's storage.

**Security:** passwords are never stored on the phone, and Google's are never seen by the app at all. The sign-in token is kept in the Android Keystore, not in the database. Signing out, or signing in as someone else, wipes the token and that account's saved copy.

**Permissions** (the same as in 2.0.0): internet and network state; microphone (asked when someone first turns it on); audio settings and Bluetooth (to send voices to a headset); vibration; keeping the screen on during a match. Camera, storage, overlay and fingerprint are blocked. Choosing a photo for a card uses Android's own photo picker, which needs no permission.

## 4. What works without internet

| | Offline |
|---|---|
| Pass & Play in every game: players, rules, playing, carrying on, results | Yes. The phone must have signed in once before. |
| Playing with the computer in every game, on every level | Yes, the same |
| Changing the language and the settings | Yes. The account gets the change as soon as there is internet. |
| Cricket Cards, IPL and ODI, on one phone and against the computer | Yes, with the players that come with the app. What an admin has changed is there as soon as the phone has been online. |
| Your own WWE card sets in Pass & Play | Yes, once they have been opened with internet. If a photo can't be loaded, the card shows a drawn portrait. |
| Profile | The last saved copy, with a note that you're offline |
| Online rooms, voice, creating or deleting an account, signing in (also with Google), email, a forgotten password, renaming, editing cards and cricketers | Needs internet; the app says so |

## 5. Test record

### 2.1.1 (25 December 2026)

A deep test of all five games: rules, turns, dealing, computers, money and points, winning, playing again, leaving, lost connections and nonsense. **Each game has a report of its own** in [docs/testing](../docs/testing), with every match that was played: [Raja Rani](../docs/testing/raja-rani-report.md), [WWE Cards](../docs/testing/wwe-cards-report.md), [Paper Bingo](../docs/testing/paper-bingo-report.md), [Ace in Cards](../docs/testing/ace-in-cards-report.md), [Cricket Cards](../docs/testing/cricket-cards-report.md).

**The APK of this version has not been built yet.** While testing, a release build was made once: signed with the same key, it installed over 2.1.0, opened in half a second and reached the online server. It was from before the last correction (Ace in Cards: a cutting card that stayed face down), so it was not kept.

**In the real app on an Android 16 emulator,** also before that last correction, with a test server on the Mac and friends on browser phones: a whole match of Ace in Cards, Raja Rani, Paper Bingo, WWE Cards, IPL and ODI. All 42 turns of the Android player were played by touching the screen, and each time exactly that card, player, number or figure arrived. And Ace in Cards against five computers: no card came straight back after a cut. No crash. That match also showed the card that stayed face down.

**Still to do with the next build:** see on Android that a card that cuts is face up for everybody. In the browser it is, for more than 1,000 cards; the fault only came up on Android.

**`npm test`: 800 of 800 pass,** three times in a row.

### 2.1.0 (25 December 2026)

WWE Cards and Cricket Cards have reports of their own: [wwe-cards-report.md](../docs/testing/wwe-cards-report.md) and [cricket-cards-report.md](../docs/testing/cricket-cards-report.md).

**The APK that is shared,** on an Android 16 emulator: it installs over 2.0.0, opens in one second and doesn't crash. It has the same certificate as 2.0.0, no test address in it, and only encrypted connections. A made-up name is refused by the online server, so it reaches it. Nobody has signed in with it yet, because that would put a test account among the real players: signing in and everything below was tested with the same code, built for a test server.

**In the real app on an Android 16 emulator,** with a test server on the Mac:

- Installed over 2.0.0 and over earlier builds of this version. It opens, and what was on the phone is kept.
- A new account with an email, and the email confirmed through its link. *Forgot password?*, the link, the new password typed twice (a difference is noticed), back in the app at the sign-in with the name filled in, and signed in. The old password is refused. The eye in every password field. **The links came from a stand-in for Firebase;** the server's part also passes against Firebase's own test tool. A real Firebase project and a real email have not been tried.
- The dashboard, the five first pages with their logos, and the rules of every game: they come up from the bottom, and go with the ✕, with Back, with a tap above them and when pulled down. 60 pictures a second, 1 to 2 in 100 late.
- Both lists of cards, flung through as hard as possible from top to bottom: no gap, and at most 1 picture in 100 late, also on a screen of 720 × 1600.
- Cricket Cards in both formats, against computers and in a room with friends: the app minimised and opened again, the host leaving, the winner page.
- An IPL, an ODI and a WWE match with two other players over the network, from the deal until one had every card, played by touching the screen. Every figure that was touched was the one that was played.
- The *Information* section in the rules and above the photo credits of both games.
- Paper Bingo with a sheet of 6 × 6 filled in by hand.
- Raja Rani: the time runs out (₹0, and the card stays secret), and a game that ends because too few are left. Against computers: the app closed in the middle, carried on, ended early, and counted in the record.
- Deleting the account.
- Voice between the app and a browser with the direct way blocked, so everything goes over the game server: both hear each other, 148 packets in 3 seconds one way and 295 in 5.5 seconds the other, none lost. After 6 seconds of airplane mode the app is heard again 3.5 seconds later, with the mic still on.

**In browsers at phone size,** in English, Tamil and Hindi: every screen before a match on phones from 320 points to a tablet, all pop-ups, all sizes of Bingo sheets, whole matches against computers in all five games, Cricket Cards with 2 to 8 players in both formats, and players who lose the connection, minimise the app or walk away in every game.

**Voice chat** with four, five and eight browser phones in Cricket Cards, Raja Rani, Paper Bingo and Ace in Cards: Wi-Fi with mobile data, everybody on a different network, private talk (not one packet reaches anybody else), 10 of 100 packets lost, changing the network in the middle of a sentence, and no network at all (heard again 1.4 seconds after it is back).

**`npm test`: 503 of 503 pass,** the new database parts also on PostgreSQL.

### Earlier in the same version (24 December 2026)

**In the real app on an Android 16 emulator,** with a test server on the Mac:

- Opens on the new sign-in page; a new account; still signed in after the app was closed.
- The three languages from the list on the dashboard. Tamil and Hindi letters are drawn right in every lettering, and the choice is still there after a restart.
- Settings, sounds and music. The music stops when it is switched off and pauses while the app is in the background.
- *Continue with Google* on a phone without Google Play services: the app says so and goes on working. **Google's own window has not been tried,** because it needs the client IDs from the README first.
- Voice over the game server between the app and a browser, with the direct way blocked: both hear each other, nothing lost, and again about 4 seconds after airplane mode.

**In browsers at phone size,** in English, Tamil and Hindi: every screen, whole matches against computers in all four games, and every way into an account, with stand-ins for Google and the mail service.

**Voice chat, old against new,** with four browser phones and a wire that can be cut or made bad: after the talker lost the connection for 2 seconds the old one stayed silent with the mic off, the new one is heard again with the mic still on. With no direct way the old one stayed silent, the new one goes over the server after 0.2 to 0.3 seconds. With 15 of 100 packets lost, the share of speech that has to be guessed falls from about 10 to 1–3 in 100.

**`npm test`: 275 of 275 pass.**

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

- [ ] Two phones hear each other over mobile data, with version 2.1.1 on both and the new server.
- [ ] An Android phone and an iPhone in one voice chat.
- [ ] Voice with a headset, and with a phone call in between.
- [ ] Signing in with a real Google account, once the client IDs are set.
- [ ] How the sounds and the music sound. They were made from numbers and only checked by measuring them.
- [ ] The animations run smoothly on an older phone.
- [ ] A whole match with friends on the hosted server.

### Earlier versions

1.1.0 to 1.2.0 were checked on an Android 16 emulator: launch without a development server, airplane mode, data kept after a forced close and after an update, private storage, sign-up and rooms against a test server, connecting over mobile data only, and tapping through every Raja Rani screen without a crash.

## 6. What changed

**2.1.1**
- **Ace in Cards: a card never comes straight back.** A computer led a card, it was cut, and the computer led the same card again. Now the cards somebody has just had to take wait one turn, for people and computers alike, and computers remember who has run out of a suit. The table says that the pile goes back into the hand.
- **Ace in Cards: a card that cuts is seen by everybody.** On Android it sometimes stayed face down.
- **Raja Rani:** a round could never end when the wanted player left after a wrong guess (*Penalty & retry*). A player who left can't win any more. The last arrow of every round is shown again, and against computers each arrow lands before the next one flies. After too many wrong guesses the role shows itself without an arrow. Computers notice everything in long rounds too, and never point at somebody who has just been shown to be wrong.
- **Ace in Cards:** the one card more is dealt in turn also when somebody is out. The rules say what really happens when the time runs out twice.
- The server answers properly to numbers that can't exist.

**2.1.0**
- **New game Cricket Cards:** 127 real cricketers with their real figures, as IPL cards or as ODI / World Cup cards. Rooms for up to 8, Pass & Play, computers on three levels, and a player manager for admins. It is played at the table of WWE Cards.
- **Nobody plays for a player who is gone,** in any game. The match waits up to 60 seconds, then that player is out of it. If too few are left, it ends with a sentence that says why.
- **Raja Rani:** when the time runs out the hunter scores ₹0, and nobody is picked or shown for them. The last hidden card has to be tapped too.
- **Paper Bingo:** sheets of 5 × 5, 6 × 6, 7 × 7 and 8 × 8, filled in by the game or by yourself. A match starts when everybody is ready. On the larger ones the word has an O more for every line: BINGOO, BINGOOO, BINGOOOO.
- **Ace in Cards:** the penalty card of a round isn't on the table while it is played. It turns up when the round is lost, and flies to the loser.
- **WWE Cards:** a new back for the cards. The list of superstars doesn't stutter any more.
- **Cricket Cards can be read without zooming in:** nothing is written on the photos, larger letters and figures, stronger colours, and every figure in the same place on every card.
- **Information** at the end of the rules of WWE Cards and Cricket Cards, and above their photo credits: on what terms the photos are used.
- **One lettering and one layout** for the whole app: the same bar at the top of every screen, the same distances, and every pop-up in the middle with a ✕.
- **Settings:** privacy, deleting the account, and an address to report something to. The app tells the server when something goes wrong, without saying whose phone it was.
- **Play with computer** in every game: one to nine computers, three levels, names and robot faces, saved and carried on like Pass & Play. Every game's first screen now offers two ways: with friends, or with the computer.
- **Sign in with Google,** or with a username or email and a password. *Forgot password?* sends a link by email (through Firebase); behind it the new password is typed twice, and then the app opens at the sign-in. An email can be added and confirmed, and the password changed, in the settings. Every password field has an eye.
- **The same pages in every game,** with the same parts in the same places. Raja Rani's card with games and earnings and its bar at the bottom are gone; the profile has the numbers.
- **No match history any more,** in no game. What everybody has done altogether stays, also from the matches before.
- **Logos** for Raja Rani, WWE Cards, Paper Bingo and Cricket Cards.
- **The rules** come up from the bottom, and Raja Rani plays them in a small court.
- **Lists of cards:** the same in WWE Cards and Cricket Cards, with a box to search, and the photo credits behind a ©.
- **English, Tamil and Hindi** for the whole app, from a list next to the profile picture. The sign-in page stays in English.
- **Settings** for all games in one place: language, sign-in, sounds, music, vibration, computer level and speed.
- **Sounds,** and a quiet tune for every game (off at first).
- **Voice chat repaired:** connections mend themselves, the mic stays on after a short loss of internet, voices go over the game server when phones can't reach each other directly (on iPhone too), lost packets are covered, the sound adapts to the line, everybody's connection is shown, and headsets are used when they are plugged in. Everybody needs the new version for this; the new server alone already helps 2.0.0 a little.
- WWE Cards: the text about removing a player now says that they can't come back.
- Database versions 3 and 4.
- New packages: `expo-audio`, `react-native-nitro-google-signin` with `react-native-nitro-modules`, the letters `outfit` and `nunito-sans`, with `catamaran` for Tamil and `poppins` for Hindi, and a small part of our own for voice on Android and iPhone, `modules/voice-relay`. The fonts each game had before are gone.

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
