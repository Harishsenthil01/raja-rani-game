# Cricket Cards: what is reused from WWE Cards, and what is new

Written on 25 December 2026, after reading all of WWE Cards and before building.

> Later that day the match history was taken out of all games. What this plan says about history and `platform/matches.js` is now the totals in `platform/gameStore.js`.

**In one line:** Cricket Cards plays with the engine, rooms, clocks and table of WWE Cards. New are the players, their figures, the cards themselves, the look, and the player manager for admins.

## Reused as it is

| Part | File | Why it fits |
|---|---|---|
| Rules: shuffle, deal, compare, tie, collect, win | `server/src/games/wwe/engine.js` | It already takes any list of statistics, each with its own direction (`better: 'high'` or `'low'`), and knows cards without a value: they can't be called and can't win. Every match gets its own copy of the cards, so editing a player never changes a running match. |
| Options of the host, limits, pace | `server/src/games/wwe/config.js` | Same choices: 2 to 8 players, up to 48 cards, 45 seconds, tie and timeout rules. |
| What is kept of a match | `server/src/games/wwe/record.js`, `platform/matches.js` | Same history, told apart by the game's id. |
| Rooms, missing players, voice, history, sign-in, languages, sounds | `server/src/platform/`, `mobile/src/platform/` | Shared by every game already. |
| Computer players | `mobile/src/games/wwe/computer/WWEAIAdapter.js` | It reasons about statistics, not about wrestlers. It never sees a hidden card. |

## Reused after a small opening

These files stay where they are and WWE Cards behaves exactly as before. They now ask which game they belong to instead of always answering "WWE".

| Part | What was opened |
|---|---|
| `server/src/games/wwe/rooms.js` | the id of the game |
| `server/src/games/wwe/index.js` | its live events, history and totals moved to `table.js`, for both games |
| `mobile/src/games/wwe/*.js` (table, lobby, result, how to play, sheets) | colours, words, routes and card faces come from a *skin* (`wwe/skin.js`); WWE's own is the default |
| `mobile/src/games/wwe/local/match.js`, `computer/match.js` | made by a function that is given the game's id and its cards |

## New

| Part | File |
|---|---|
| The players, with separate IPL and ODI figures | `server/src/games/cricket/players.js` |
| The two formats: which statistics, their order, their direction | `server/src/games/cricket/formats.js` |
| Player manager: 150 at most, admins only | `server/src/games/cricket/store.js` |
| Card faces, flags, team badges, look, words | `mobile/src/games/cricket/` |

## New tables in the database

- `cricket_players`: name, country, role, photo, active or not. At most 150, no name twice.
- `cricket_records`: one row for each player **and format**: team, years, figures, active or not. IPL and ODI figures can't mix, because they are different rows.
- `cricket_photos`: photos uploaded by an admin.

Nothing existing is changed or removed.

## How the figures are kept right

- IPL: added up from Cricsheet's ball-by-ball records of every IPL match since 2008.
- ODI: career figures from Wikipedia, checked against Cricsheet's records since 2002.
- What neither has shows **N/A**. Nothing is estimated.
- An admin's change stays, also when a new version of the app brings newer figures.

## How figures are compared

`formats.js` has one line for each statistic. To change a direction or to add or remove a statistic, change that line.

| Statistic | Wins |
|---|---|
| Matches, runs, batting average, strike rate, centuries, half-centuries, wickets, catches, sixes | highest |
| Highest score | highest; the same score **not out** beats out |
| Bowling average, economy rate | lowest |
| Best bowling | most wickets, then fewest runs |

A statistic that fewer than half of a format's cards have can't be called until the figures are there, because any value would beat every N/A. It is still printed on the card. Today that is only the ODI strike rate.

A tie follows the host's tie rule, as in WWE Cards.
