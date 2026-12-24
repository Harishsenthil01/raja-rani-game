---
name: retro-game
description: Add a new game to Retro Game, or improve one of its games (Raja Rani, WWE Cards, Paper Bingo, Ace in Cards). Retro Game is the user's multi-game app, a React Native (Expo) phone app with a Node and Socket.IO server, in the project folder retro-game (raja-rani until December 2026). Use this whenever the user wants another game on the platform, or wants to improve, fix, redesign or change Raja Rani, WWE Cards, Paper Bingo, Ace in Cards, the dashboard, sign-in, voice chat, rooms, Pass & Play, cards or photos. Also use it when they mention Retro Game, raja-rani, a room code, the mic, sideways play or the four-dot icon, even if they only say "improve this game" or "add one more game". It holds what every game shares and must keep, what each game needs of its own (theme, look, patterns, logic), the agreed rules of each game, the user's design taste, a step-by-step recipe for a new game, and how to check the work.
---

# Retro Game

One app and one account for many games. Today: **Raja Rani** (royal violet, find the roles), **WWE Cards** (dark arena, compare the stats), **Paper Bingo** (school notebook, call the numbers) and **Ace in Cards** (green card room, get rid of your cards). More games will come.

The whole idea in one line: **the platform stays the same, every game looks and plays like its own game.**

Read before you start:

| You are going to… | Read |
|---|---|
| change a game that exists | `references/games.md`: its agreed rules and look. They stay unless the user asks to change them. |
| add a new game | `references/add-a-game.md`: the recipe, file by file |
| check your work (always) | `references/checks.md` |

**Find the project.** It is the folder that holds `mobile/src/games/registry.js` and `server/src/games/index.js`, normally `~/Applications/retro-game` (it was called `raja-rani` before). If you are not in it:

```bash
find ~/Applications ~/Documents ~/Desktop ~/Downloads -path '*/mobile/src/games/registry.js' -not -path '*/node_modules/*' 2>/dev/null
```

If that finds nothing, ask the user where it is. Its `README.md` explains the app, `mobile/ANDROID_RELEASE.md` the phone build, and `mobile/AGENTS.md` how to work with this Expo version (its APIs have changed, so read the matching docs instead of relying on memory).

## 1. What every game shares: keep it

These are the user's standing decisions. A new game gets all of them, and improving one game never removes them from another.

- **Retro Game is the common name.** The sign-in page, the dashboard and the profile belong to no single game. The sign-in page shows only the Retro Game logo, and the dashboard shows every game as one equal tile with its poster, one line and a "Play now" button. No game's Pass & Play or room code box goes there, because more games are coming and none should stand out.
- **One sign-in, one account, one name** for all games. After signing in, the dashboard opens and lists every game.
- **The four-dot icon** at the top left of every game's first screen leads to the dashboard. It replaces a back arrow and any "Back to Retro Game" text there. Inner screens keep a normal one-step back arrow.
- **Voice chat** in every online room, lobby and match: the mic sits next to your own name; one tap to talk, one to stop; a label or a long press chooses everyone or one player privately; a badge shows who is talking; a speaker button silences the others.
- **Rooms live inside the game:** create a room, join with its code, a lobby with the code and the players, and a host who sets the rules and starts. Someone who is not the host can change nothing. If the host is away for 45 seconds someone stands in, and the host gets the room back on returning.
- **Pass & Play** (one phone, passed around) in every game it suits, inside that game, after signing in. It works without internet. A player's secrets stay hidden until they have taken the phone. No voice there. Names of players are shared by all games.
- **Upright everywhere. Sideways only while a match is played,** from the moment it starts until it ends.
- **How to play is inside the game:** on its first screen, and behind a "?" at the table.
- **The server decides everything** in online play: dealing, whose turn it is, results, scores. The phone only shows and asks. No player is ever sent what they shouldn't see, not even hidden in the data.
- **Nobody can block a match.** Turns have a time limit. A tap before zero always counts; after that the game goes on by itself, by a rule everyone can read. Offline players are played for and can come back. A phone without a connection says so on every room screen. In Pass & Play a phone call stops the clock.
- **Results are kept:** history with every round, and the player's numbers on the shared profile.
- **No server addresses or technical details** on any screen.
- **Built-in content is fixed.** The 200 original WWE cards (names, stats, photos) can't be changed by anyone; new ones can only be added. Do the same for the built-in content of a new game, unless the user says otherwise.

## 2. What each game has of its own

A new game must not look like an old one in other colours. Give it its own:

- **Theme:** colours, lettering, background, button shape, icon and poster on the dashboard.
- **Look and patterns:** how its cards, board, seats and results are drawn, and how things move.
- **Logic:** its own rules, options and words, in its own folders. Existing games' files don't change.

What may be shared is the plain furniture in `mobile/src/kit/` (buttons, sheets, inputs, mic), which takes on each game's theme by itself.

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
- Names and numbers are big and easy to read; a name and its value belong together.
- Real photos, not vector art, when the game is about real people or things. All of them, not a few. Check that each photo's licence allows it and credit it in the app.
- Nothing overlaps, touches the edge or is cut off, with long names too. Lists don't scroll sideways.
- Pop-ups close with an ✕ and with a tap outside.
- Labels that repeat what is already clear ("Tap to accuse" on every player) are clutter.

## 4. How to work

1. **List every wish.** A message often holds several at once, sometimes spoken; for a new game it is usually a whole project prompt with numbered sections. Write them all down, and tick each one off before you report. Where a prompt contradicts itself or leaves something open, take the usual rule of that game and say in the report what you chose. Only when the heart of the game is missing (Ace in Cards came without saying how a round is lost), look up the usual game first and then ask once, with the likely one recommended: everything else is built on that answer. An old prompt may say "Retro K": the name is Retro Game.
2. **Look first.** Open the screens and the code as they are now. Keep everything that wasn't mentioned.
3. **Change the rules on the server,** then run `npm run copy-rules`, so Pass & Play follows. Never edit the copies in `mobile/src/games/<id>/local/` or `mobile/src/game/`.
4. **Explain a new package before installing it:** what it is and why it's needed. **Ask before downloading** pictures or drawings: what, how many, from where, the size and the licence. The licence has to allow use in an app that is sold; name the artist in the app.
5. **Protect people's data.** The database on phones only grows by adding a new step at the end of `MIGRATIONS`. Nothing people have is dropped or reset.
6. **Check it** with `references/checks.md`, on a small phone and with the longest names.
7. **Update** `README.md` and `mobile/ANDROID_RELEASE.md` when something they describe has changed.
8. **Report in plain words:** what changed, what you checked, what you couldn't check.

**Building an APK, pushing to GitHub and deploying to Render happen only when the user says so.** The steps are in `README.md` under *Releasing*. The GitHub repository, `Harishsenthil01/retro-game`, is public. It holds all the code, since 24 December 2026 also the phone app's, as the user decided. `mobile/credentials/` (the signing key), `server/data/` and the APKs never go there. A new APK must be signed with that same key and have a higher `versionCode`, or phones can't update.

## 5. Keep this skill current

When the user decides something new that should hold from now on, add it here in the same session: a shared rule to section 1, taste to section 3, a game's rules to `references/games.md`. The skill exists twice, so copy it after every change:

```bash
rsync -a --delete .claude/skills/retro-game/ ~/.claude/skills/retro-game/
```
