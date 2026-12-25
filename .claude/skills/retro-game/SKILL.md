---
name: retro-game
description: Add a new game to Retro Game, or improve one of its games. Retro Game is the user's multi-game app, a React Native (Expo) phone app with a Node and Socket.IO server, in the project folder retro-game (raja-rani until December 2026). Use this whenever the user wants another game on the platform, or wants to improve, fix, redesign or change Raja Rani, WWE Cards, Paper Bingo, Ace in Cards, Cricket Cards (IPL, ODI, cricketers), the dashboard, sign-in (Google, email, passwords), the languages (English, Tamil, Hindi), computer players, settings, sounds, voice chat, rooms, Pass & Play, cards or photos. Also use it when they mention Retro Game, raja-rani, a room code, the mic, sideways play or the four-dot icon, even if they only say "improve this game" or "add one more game". It holds what every game shares and must keep, what each game needs of its own (theme, look, patterns, logic), the agreed rules of each game, the user's design taste, a step-by-step recipe for a new game, and how to check the work.
---

# Retro Game

One app and one account for many games. Today: **Raja Rani** (royal violet, find the roles), **WWE Cards** (dark arena, compare the stats), **Paper Bingo** (school notebook, call the numbers), **Ace in Cards** (green card room, get rid of your cards) and **Cricket Cards** (neon night match, IPL and ODI trump cards). More games will come.

The whole idea in one line: **the platform stays the same, every game looks and plays like its own game.**

Read before you start:

| You are going to… | Read |
|---|---|
| change a game that exists | `references/games.md`: its agreed rules and look. They stay unless the user asks to change them. |
| add a new game | `references/add-a-game.md`: the recipe, file by file |
| check your work (always) | `references/checks.md` |
| change WWE Cards or Cricket Cards, their cards or photos | also `guidelines.md` in the project: licence sentences, readable cards, the rules in every detail. Keep it true. |
| put it on GitHub and Render, when the user says so | `references/publishing.md` |

**Find the project.** It is the folder that holds `mobile/src/games/registry.js` and `server/src/games/index.js`, normally `~/Applications/retro-game` (it was called `raja-rani` before). If you are not in it:

```bash
find ~/Applications ~/Documents ~/Desktop ~/Downloads -path '*/mobile/src/games/registry.js' -not -path '*/node_modules/*' 2>/dev/null
```

If that finds nothing, ask the user where it is. Its `README.md` explains the app, `mobile/ANDROID_RELEASE.md` the phone build, and `mobile/AGENTS.md` how to work with this Expo version (its APIs have changed, so read the matching docs instead of relying on memory).

## 1. What every game shares: keep it

These are the user's standing decisions. A new game gets all of them, and improving one game never removes them from another.

- **Retro Game is the common name.** The sign-in page, the dashboard and the profile belong to no single game. The sign-in page shows only the Retro Game logo, and the dashboard shows every game as one equal tile with its poster, one line and a "Play now" button. No game's Pass & Play or room code box goes there, because more games are coming and none should stand out.
- **One sign-in, one account, one name** for all games: *Continue with Google*, or a username (or email) and password, with *Forgot password?* by a link in an email: the new password is typed twice on a page of our server, then the app opens at the sign-in. After signing in, the dashboard opens and lists every game. **Firebase Authentication sends the emails and checks the links**, as the user asked; the accounts and all passwords stay in our own database (`server/src/firebase.js`). No SMS, no codes, no other mail service. Google and the emails are switched on by settings of the server (README, *Google sign-in and emails*); until then the app says so. Every password field has an eye to show what was typed.
- **English, Tamil and Hindi**, for the whole app at once, never per game. The user decided where it is chosen: **not on the sign-in page, which is always in English**, but after signing in, from a drop-down list on the dashboard right next to the profile picture (it shows "ENG"), and in the settings. Every text has a key in `mobile/src/platform/language/dictionary/`, with the three languages next to each other. No text in a component. Names of players and wrestlers, card values and numbers stay as they are. The rules and the server speak English; `said()` translates them.
- **One settings page** for all games: language, how you sign in, sounds, music, vibration, computer level and speed, signing out. It opens from the button at the bottom of the dashboard and from the profile. **No settings icon at the top of the dashboard:** the user had it taken away.
- **Every game has the same pages with the same parts in the same places.** The user compared the games and found something here that was missing there: "that is not a correct combination". So these pages exist once and take on each game's look: the first page (`platform/GameHome.js`: the game's picture, *Play with friends*, *Play with computer*, how to play in four lines), `platform/FriendsPage.js` (new room, join with a code, Pass & Play), Pass & Play and `platform/computer/ComputerSetup.js`. **Never add something to one game's page alone:** all games get it, or none. What the user had taken away stays away: the card with games, wins and earnings on a game's page (the profile has them), the bar with tabs at the bottom, big explanations.
- **Computer players** in every game: from one up to the game's maximum, easy, medium or hard, without internet, saved and carried on. They have names ("Computer Alex") and robot faces, show that they think, and never move at once. A level changes how well they play, **never what they know**: a computer gets the view of its own seat and nothing else. What can be chosen for a room can be chosen here and in Pass & Play too: the user asked for this by name.
- **The four-dot icon** at the top left of every game's first screen leads to the dashboard. It replaces a back arrow and any "Back to Retro Game" text there. Inner screens keep a normal one-step back arrow.
- **Voice chat** in every online room, lobby and match: the mic sits next to your own name; one tap to talk, one to stop; a label or a long press chooses everyone or one player privately; a badge shows who is talking; a speaker button silences the others. The line repairs itself and goes over the game server when two phones can't reach each other (`platform/voice/`). The app's own sounds and music are quiet while somebody talks.
- **Rooms live inside the game:** create a room, join with its code, a lobby with the code and the players, and a host who sets the rules and starts. Someone who is not the host can change nothing. If the host is away for 45 seconds someone stands in, and the host gets the room back on returning.
- **One lettering and one layout.** Outfit and Nunito Sans (`lib/type.js`), the spacing and sizes in `lib/design.js`, the same bar at the top (`platform/GameBar.js`, `Header`), pop-ups in the middle with a ✕ that scroll when they are long. A game has its character through colour, weight and pictures, not through fonts of its own.
- **Pass & Play** (one phone, passed around) in every game it suits, inside that game, after signing in. It works without internet. A player's secrets stay hidden until they have taken the phone. No voice there. Names of players are shared by all games.
- **Upright everywhere. Sideways only while a match is played,** from the moment it starts until it ends (`useSideways()`; it counts for the page in front, so a page opened from a match turns back).
- **Sounds** come with the vibrations (`lib/haptics.js`), the same few in every game; each game has a tune of its own, and music is off until somebody switches it on. All are made by `mobile/art/sound/make.mjs`.
- **How to play is inside the game:** four short lines on its first page with all the rules behind a link, and behind a "?" there, on the pages before a match, in the lobby and at the table. The rules are the one pop-up that is **pushed up from the bottom** (`RiseSheet` in the kit); all others open in the middle. Next to the words there is always something that moves and explains: a card, a sheet or a turn to try, or, in Raja Rani, a small court that plays each step while its words are lit (`games/raja-rani/Court.js`). The user asked for that in every game.
- **Every game has a logo,** not a title in letters: on its first page in front of its cards like on a film poster, and on the dashboard. `mobile/art/names/` draws them, `platform/GameLogo.js` shows them. Ace in Cards keeps the one it has, which the user likes best.
- **The server decides everything** in online play: dealing, whose turn it is, results, scores. The phone only shows and asks. No player is ever sent what they shouldn't see, not even hidden in the data.
- **Nobody can block a match, and nobody is ever played for.** Turns have a time limit. A tap before zero always counts; after that the game goes on by a rule everyone can read, and in Raja Rani nothing is found or shown for the player. **Whoever is gone** (no connection, app closed or minimised, another page) is shown as reconnecting, their turn waits, and after 60 seconds (`RECONNECT_SECONDS`) they are out of the match for good, the host like everybody else. No bot takes their place. If too few are left, the match ends with a sentence that says why. This is `platform/absence.js` on the server and `platform/missing/` on the phone, the same for every game. A phone without a connection says so on every room screen. In Pass & Play a phone call stops the clock.
- **No match history, in no game.** The user had it removed everywhere. A finished match only adds to its players' numbers, and the shared profile shows those (`server/src/platform/gameStore.js`, `solo_totals` on the phone). A running match is saved after every step, so it can be carried on.
- **No server addresses or technical details** on any screen.
- **Built-in content is fixed.** The 200 original WWE cards (names, stats, photos) can't be changed by anyone; new ones can only be added. Do the same for the built-in content of a new game, unless the user says otherwise, as with the cricketers, which admins may change.
- **Nothing is made up.** Figures of real people come from a named source, or the card says N/A.

## 2. What each game has of its own

A new game must not look like an old one in other colours. Give it its own:

- **Theme:** colours, background, button shape, icon and poster on the dashboard. (The letters are the same everywhere.)
- **Look and patterns:** how its cards, board, seats and results are drawn, and how things move.
- **Logic:** its own rules, options and words, in its own folders, and how a computer plays it (its adapter).
- **A tune** in `mobile/art/sound/make.mjs`.

Existing games' files don't change.

What may be shared is the plain furniture in `mobile/src/kit/` (buttons, sheets, inputs, mic), which takes on each game's theme by itself. **When the user wants a game to play exactly like one that exists** (Cricket Cards like WWE Cards), don't copy it: it uses the same table through a skin, `games/wwe/skin.js`.

## 3. The user's taste

Learned from many rounds of feedback. Following this saves a round.

**At the table**
- Players sit round the edges and in the corners, you at the bottom. The action and the instructions are in the middle.
- Each player's name is right next to their own cards, so nobody has to guess whose is whose.
- No oval or round table shape in the middle.
- The middle always says whose turn it is and what to do, in a few words.
- One tap does it. No "Are you sure?" for a normal move.
- Who starts is picked by the system at random, and everyone sees it being picked.
- Movement tells the story: cards travel from player to player, an arrow goes from A to B, results land. Nothing important just appears. A static table feels unfinished to them.

**On the screen**
- No pointing hands or fingers as hints. Make the thing itself look tappable, and make "How to play" something you can try.
- Names and numbers are big and easy to read; a name and its value belong together. Nobody should have to zoom in: no letters on photos, a plain colour behind every text with a contrast of at least 4.5 to 1, and nothing on a card smaller than 10 points. The same thing stands in the same place on every card.
- Pictures with depth and light, not flat drawings. When a stadium and card backs came as plain shapes, the user sent two pictures instead: a batsman and glowing stumps in coral and blue powder on navy. That is the look of Cricket Cards now. Pictures can be worked out point by point in a script (`mobile/art/cricket/make.mjs`).
- Real photos, not vector art, when the game is about real people or things. All of them, not a few. Photos of real people are cropped, never altered. Check that each photo's licence allows it and credit it in the app.
- Nothing overlaps, touches the edge or is cut off, with long names too. Lists don't scroll sideways.
- Pop-ups close with an ✕ and with a tap outside, the one from the bottom also when it is pulled down.
- An icon says what is behind it. A camera for the photo credits was wrong (it is a © now); a box to find something has a magnifying glass. The same thing has the same icon in the same place in every game.
- Long explanations above a list go. The user had "these cards come with the game and can't be changed …" taken away.
- Labels that repeat what is already clear ("Tap to accuse" on every player) are clutter.
- Compact pages. Three cards and a long explanation on Paper Bingo's first page "take too much space"; a short sentence each is enough.

## 4. How to work

1. **List every wish.** A message often holds several at once, sometimes spoken; for a new game it is usually a whole project prompt with numbered sections. Write them all down, and tick each one off before you report. Where a prompt contradicts itself or leaves something open, take the usual rule of that game and say in the report what you chose. Only when the heart of the game is missing (Ace in Cards came without saying how a round is lost), look up the usual game first and then ask once, with the likely one recommended: everything else is built on that answer. An old prompt may say "Retro K": the name is Retro Game.
2. **Look first.** Open the screens and the code as they are now. Keep everything that wasn't mentioned.
3. **The user often watches the browser preview while you work,** and it reloads with every saved file. A change that is half done shows them an error at once. Write new files first, then change everything that uses them in one command, and run the check for undefined names (`references/checks.md`) after it.
4. **Change the rules on the server,** then run `npm run copy-rules`, so Pass & Play follows. Never edit the copies in `mobile/src/games/<id>/local/` or `mobile/src/game/`.
5. **Explain a new package before installing it:** what it is and why it's needed. **Ask before downloading** pictures or drawings: what, how many, from where, the size and the licence. The licence has to allow use in an app that is sold; name the artist in the app.
6. **Protect people's data.** The database on phones only grows by adding a new step at the end of `MIGRATIONS`. Nothing people have is dropped or reset.
7. **Check it** with `references/checks.md`, on a small phone, with the longest names and in all three languages: Tamil words are long.
8. **Update** `README.md` and `mobile/ANDROID_RELEASE.md` when something they describe has changed.
9. **Report in plain words:** what changed, what you checked, what you couldn't check.

**Building an APK, pushing to GitHub and deploying to Render happen only when the user says so.** The steps are in `references/publishing.md` and, for the user, in `README.md` under *Releasing*. The GitHub repository, `Harishsenthil01/retro-game`, is public. It holds all the code, since 24 December 2026 also the phone app's, as the user decided. `mobile/credentials/` (the signing key), `server/data/` and the APKs never go there. A new APK must be signed with that same key and have a higher `versionCode`, or phones can't update.

## 5. Keep this skill current

When the user decides something new that should hold from now on, add it here in the same session: a shared rule to section 1, taste to section 3, a game's rules to `references/games.md`. The skill exists twice, so copy it after every change:

```bash
rsync -a --delete .claude/skills/retro-game/ ~/.claude/skills/retro-game/
```
