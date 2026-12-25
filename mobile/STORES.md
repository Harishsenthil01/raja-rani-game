# Into Google Play and the App Store

One code base makes both apps. This page says what is ready, what only you can do, and what could stop it.

## Read this first: what could stop it

1. **Names and pictures.** WWE and its wrestlers, "IPL", its teams and the cricketers own their names and likenesses. Both stores refuse apps that use them without permission. The photo licences only cover the photographers. Without permission, a store version should leave out WWE Cards and Cricket Cards, or use invented players. Take them out of `GAMES` in `server/src/games/index.js` and `mobile/src/games/registry.js`. Sharing the APK with friends is a different matter from selling.
2. **Voice and names people choose** count as user content for Apple ([guideline 1.2](https://developer.apple.com/app-store/review/guidelines/)). Ready: a host can remove a player, everybody can silence the others, and *Report a player or a problem* writes to `CONTACT_EMAIL`. Not there: a filter for rude names.
3. **Google Play and new personal accounts:** an account made after 13 November 2023 first needs a closed test with [at least 12 testers for 14 days in a row](https://support.google.com/googleplay/android-developer/answer/14151465).
4. **Google sign-in on iPhone.** Apple asks for a second way to sign in that keeps the email private (guideline 4.8). A username without an email may count as that. If Apple says no, build without `GOOGLE_IOS_CLIENT_ID`: then the button isn't there.
5. **The free server sleeps.** Whoever reviews the app may wait a minute for it. Use a paid plan while it is being reviewed.

## What is ready

| | Android | iPhone and iPad |
|---|---|---|
| App ID | `com.rajarani.game` | `com.rajarani.game` |
| Version | 2.1.1 (8) | 2.1.1 (8) |
| For the store | `npm run aab` makes the bundle, signed with your key | `eas.json`, profile `production` |
| To share directly | `npm run apk` | not possible on iPhone |
| Newest system it is made for | Android 16 (API 36), which Google Play [has asked for since 31 August 2026](https://support.google.com/googleplay/android-developer/answer/11926878) | the newest one of the build machine |
| Microphone | asked for at the first tap on the mic, with the reason | the same; the reason is in `app.json` |
| Other permissions | internet, network state, Wi-Fi state, vibration, audio settings, Bluetooth headsets, keeping the screen on. Camera, storage, location, contacts: none. | none |
| Connections | `https://` only | `https://` only |
| In the background | the mic is off, no sound is played, the match waits for the player | the same |
| Notch and home bar | kept clear | kept clear, the Dynamic Island too |
| Deleting the account | in the settings, and on the page `/delete-account`: [Google](https://support.google.com/googleplay/android-developer/answer/13327111) and Apple (5.1.1) both ask for it | the same |
| Privacy text | *Settings → Privacy*, and the page `/privacy` | the same, and the privacy manifest in `app.json` |
| Reports of crashes | the app's own, and Play Console's | the app's own, and App Store Connect's |

## What has been tested, and what hasn't

| | Android | iPhone |
|---|---|---|
| Install and open | emulator | **not yet** |
| Create and join rooms, all five games | emulator and browser | browser at iPhone sizes only |
| Voice: everybody, one player, bad lines, another network | emulator and browser; **not yet on real phones with mobile data** | the iPhone part compiles and carries sound in a test on the Mac; **never on an iPhone** |
| Android and iPhone in one voice chat | – | **not yet** |
| Background, screen lock, a phone call | emulator, except the call | **not yet** |
| Losing the network and getting it back | emulator and browser | browser |
| The question for the microphone | emulator | **not yet** |
| Updating from an older version | emulator | first version |

This Mac has no Xcode, so nothing could be started on an iPhone or its simulator.

## Google Play, step by step

1. Make an account in the [Play Console](https://play.google.com/console) (a one-time fee), and create the app: *Retro Game*, a game, free.
2. Build the bundle as [ANDROID_RELEASE.md](ANDROID_RELEASE.md) says, with `npm run aab` at the end.
3. **App signing: choose "Use an existing key" and give Google `credentials/release.keystore`.** Then phones that have your APK can later update from the store. With a key made by Google they couldn't.
4. Links: privacy policy `https://raja-rani-game-r9p6.onrender.com/privacy`, deleting an account `https://raja-rani-game-r9p6.onrender.com/delete-account`. Set `CONTACT_EMAIL` on the server first.
5. **Data safety.** Everything is sent encrypted, nothing is shared or sold, and it can be deleted:

   | | Collected | Why |
   |---|---|---|
   | Name, user ID | yes | the account |
   | Email address | only if the player adds one or uses Google | signing in, a forgotten password. Google's Firebase sends the emails for us, which counts as a service provider and not as sharing |
   | Photos | only one the player chooses for a card of their own | the game |
   | Voice | passed on while talking, never kept | voice chat |
   | Game activity | yes, only added up: games, wins and each game's own numbers | the profile |
   | Crash logs | yes, not linked to the person | repairing the app |

6. Age: the app has voice chat between players, so say so in the questionnaire. 13 and over is the simplest choice.
7. Start with the closed test, then ask for production.

## App Store, step by step

1. Join the [Apple Developer Program](https://developer.apple.com/programs/) (a yearly fee).
2. Build it. Either on a Mac with Xcode, or with Expo's build service and a free Expo account:

   ```bash
   cd mobile && npx eas-cli@latest build --platform ios --profile production
   ```

   It asks you to sign in to Expo and to Apple, and makes the certificates itself.
3. Send it to TestFlight:

   ```bash
   cd mobile && npx eas-cli@latest submit --platform ios
   ```

4. **Try it on a real iPhone before anything else,** because nobody has yet. In this order: opening, signing in, a room with an Android phone, the microphone question, voice both ways, voice with one of them on mobile data, a Bluetooth headset, a phone call in the middle, locking the screen, turning to the side when a match starts.
5. In App Store Connect: the same privacy link, the same answers as in the table above, an age rating, and a username with a password for the reviewer.
6. Screenshots: 6.9-inch iPhone and 13-inch iPad.
