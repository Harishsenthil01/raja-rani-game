# WWE Cards: test report

25 December 2026, app version 2.1.1. This report is only about WWE Cards.

| Test cases | Passed | Failed | Not run | Blocked |
|---|---|---|---|---|
| 35 | 32 | 0 | 1 | 2 |

Everything that was run passed, after the fixes below. 1 was **not run**: it needs a new build, and none was wanted now. 2 are **blocked**: they need things that aren't on this Mac. Nothing is claimed about these.

## Test cases

| # | Tested | Result | How |
|---|---|---|---|
| 1 | Opening a room and joining it | Passed | On three phones: opened with *Create room*, joined with the code, started. A full room, a wrong code and a match that is already running are refused. |
| 2 | Players: accounts, 2 to 8 in a room | Passed | Rooms with 2, 3, 4, 5, 6, 7, 8 players. One alone can't start, a ninth can't come in. |
| 3 | The cards: 200 superstars, always the same | Passed | Names, stats and photos compared with a fingerprint; nobody can change them, not in a copy either |
| 4 | Shuffling | Passed | Every card reaches every place; every match has another mix of 48 out of 200 |
| 5 | Dealing | Passed | Everybody gets the same number, extra cards go to the right players or into the pot (48 deals checked) |
| 6 | Who starts is picked at random | Passed | Over many deals everybody starts equally often |
| 7 | The top card: only yours, and only the top one | Passed | 66,232 views of the table on all phones: never a card that wasn't open for that player |
| 8 | Choosing a stat | Passed | One tap plays it. 1,372 wrong tries were all refused: a second tap, somebody else's turn, a stat that doesn't exist. |
| 9 | Comparing: the right card wins | Passed | The referee followed 48 whole matches with 13,299 comparisons: no wrong winner |
| 10 | Rank: the lowest wins; fights, chest, biceps, height, weight: the highest | Passed | Part of every comparison; the table below counts them |
| 11 | Ties | Passed | 257 ties, with all three rules a host can choose, and with players who had no card left |
| 12 | Collecting: which card goes where | Passed | The order of every pile compared with the referee, card by card |
| 13 | Whose turn is next | Passed | The winner of the round, or round the table if the host chose that |
| 14 | The 45-second clock | Passed | The real clock: 45, 45, 45 seconds on three phones, a stat called for them after 45.80 seconds, a tap 0.3 seconds before zero counts, the phones at most 1 ms apart |
| 15 | Time is up | Passed | Three rules: a random stat (called 33 times), the turn is lost, the card is lost (141 times together) |
| 16 | All phones show the same | Passed | 56 things compared on the screens of three phones during a whole match, and every message to every phone in 28 matches |
| 17 | Against computers: 1 to 7, easy, medium, hard | Passed | 12 whole matches. The computers only saw their own top card, and played what they had chosen. Also with *Skip to the end* once the player was out. Harder computers win more often: one against one Medium won all 300 matches against Easy, Hard 95 % against Medium. |
| 18 | One phone, passed around | Passed | 8 whole matches with 2 to 8 players. The card stays hidden and the clock stands until the phone is in the right hands. |
| 19 | Out: whoever has no cards left | Passed | In the right order, and never dealt in again |
| 20 | The winner | Passed | In 47 matches one player held every card at the end; the final table was added up again and is right |
| 21 | Play again | Passed | In the same room, dealt afresh, 7 times over the network, and on screens and Android |
| 22 | Somebody leaves, also the one who opened the room | Passed | Their cards go into the pot, the others play on |
| 23 | Somebody loses the connection, minimises the app or doesn't come back | Passed | The turn waits (60 seconds in the app, shortened for the test) and nobody plays for them; then they are out. The referee followed a player and a host who came back in time, with the same cards, and one who didn't. The match survives a restart of the server. |
| 24 | The Information section | Passed | The sentence you gave, letter by letter, at the end of the rules and above the photo credits; complete in English, Tamil and Hindi on screens from 320 points |
| 25 | The cards look as before | Passed | The photos and cards of WWE were not changed |
| 26 | Nonsense from a phone | Passed | 27 strange values (empty, wrong kind, huge, text with odd characters) in every field of every message, from the host, a player and somebody outside, in the lobby and in the middle of a match: every one was refused with a clear sentence, nothing changed, and the match went on to its end |
| 27 | Names that are used but not there, unused imports, dead code (lint) | Passed | ESLint over the whole app and the server: nothing. There is no TypeScript in the project, so there are no type checks. |
| 28 | All automatic tests of the project | Passed | 800 of 800 pass, three times in a row (`npm test`, 39 files). In one run the referees of all five games follow 624 whole matches. |
| 29 | Nothing stays in memory after a match | Passed | In and out of the table six times: 21.0 to 21.7 MB from the second time on, and no more elements or listeners than before |
| 30 | Nothing is drawn without need | Passed | While only the clock ticks, no card and no seat is drawn again (before: all of them, every second) |
| 31 | The list of superstars scrolls smoothly on Android | Passed | Flung up and down for several seconds: 1 of 191 pictures late, no gaps. Before: up to all of them late. |
| 32 | Android release APK of the final code | **Not run** | No build was wanted at the end of this test. A release build made earlier the same day, before the last correction in Ace in Cards, was signed with the existing release key, installed over 2.1.0 on an Android 16 emulator, opened in half a second without a crash and reached the online server. It was not kept. |
| 33 | Android: signing in, going through the pages, whole matches by touch | Passed | The same code built for a test server, on the Android 16 emulator. No crash. Today again: a match with 10 cards, the one figure that was touched was the one that was played. |
| 34 | iOS build and a match on an iPhone | **Blocked** | Xcode, CocoaPods and an Apple Developer account are not on this Mac |
| 35 | Real phones, mobile data, headsets | **Blocked** | There was no real phone at hand: Android was tested on the emulator, everything else with browsers at phone size |

## Round by round

**How the rounds were checked.** A program written for this test, the referee, knows the rules only as they are written for the players. It shares no code with the game. It got the cards as they were dealt and worked out every round by itself: who wins, which card goes under which pile, who calls next, who is out. Then it compared that with the piles on the server and with everything each phone was told. To see that it notices mistakes, eight rules were broken on purpose in copies of the game: it objected to all eight.

|  | Matches | Rounds | Comparisons | Ties | Called by the clock |
|---|---|---|---|---|---|
| Over the network, everybody on their own phone | 28 | 4,678 | 4,757 | 79 | 33 |
| On one phone | 8 | 5,166 | 5,259 | 93 | 46 |
| Against computers | 12 | 3,198 | 3,283 | 85 | 0 |

### Every match over the network

*Standard* means the rules as they are when nobody changes them: 48 cards, 45 seconds for a turn (much shorter in these tests), a random stat when the time is up, the next card and a new stat after a tie, and the winner calls next.

| # | Players | Rules | Rounds | Comparisons | Ties | Called by the clock | Winner |
|---|---|---|---|---|---|---|---|
| 1 | 2 | standard | 23 | 24 | 1 | 0 | player 2 |
| 2 | 2 | standard, played again in the same room | 202 | 206 | 4 | 0 | player 1 |
| 3 | 3 | standard | 55 | 55 | 0 | 0 | player 2 |
| 4 | 3 | standard, played again in the same room | 100 | 104 | 4 | 0 | player 1 |
| 5 | 4 | standard | 552 | 560 | 8 | 0 | player 2 |
| 6 | 4 | standard, played again in the same room | 270 | 273 | 3 | 0 | player 1 |
| 7 | 5 | standard | 76 | 79 | 3 | 0 | player 3 |
| 8 | 5 | standard, played again in the same room | 112 | 115 | 3 | 0 | player 3 |
| 9 | 6 | standard | 110 | 110 | 0 | 0 | player 1 |
| 10 | 6 | standard, played again in the same room | 115 | 119 | 4 | 0 | player 2 |
| 11 | 7 | standard | 78 | 78 | 0 | 0 | player 7 |
| 12 | 7 | standard, played again in the same room | 488 | 498 | 10 | 0 | player 7 |
| 13 | 8 | standard | 86 | 87 | 1 | 0 | player 6 |
| 14 | 8 | standard, played again in the same room | 211 | 213 | 2 | 0 | player 3 |
| 15 | 4 | 32 cards | 57 | 60 | 3 | 26 | player 2 |
| 16 | 3 | out of time: turn lost, 30 cards | 76 | 77 | 1 | 7 | player 3 |
| 17 | 5 | out of time: card lost, 40 cards | 188 | 190 | 2 | 0 | player 5 |
| 18 | 4 | tie: same stat again | 116 | 119 | 3 | 0 | player 1 |
| 19 | 6 | tie: only the tied players | 63 | 64 | 1 | 0 | player 3 |
| 20 | 3 | turn goes round the table | 710 | 721 | 11 | 0 | player 2 |
| 21 | 7 | left-over cards into the pot | 161 | 164 | 3 | 0 | player 7 |
| 22 | 4 | 12 rounds at most | 12 | 12 | 0 | 0 | most cards after the last round |
| 23 | 3 | 14 cards, open cards | 13 | 13 | 0 | 0 | player 1 |
| 24 | 5 | standard, player 3 leaves in the middle | 130 | 133 | 3 | 0 | player 5 |
| 25 | 4 | standard, player 1 leaves in the middle | 432 | 436 | 4 | 0 | player 2 |
| 26 | 4 | standard, player 2 loses the connection and comes back | 114 | 115 | 1 | 0 | player 2 |
| 27 | 3 | standard, player 1 loses the connection and comes back | 49 | 52 | 3 | 0 | player 1 |
| 28 | 4 | standard, player 3 leaves in the middle | 79 | 80 | 1 | 0 | player 2 |

### Every match on one phone and against computers

| # | Players | Rules | Rounds | Comparisons | Ties | Called by the clock | Winner |
|---|---|---|---|---|---|---|---|
| 1 | 2 | standard | 907 | 932 | 25 | 0 | player 2 |
| 2 | 3 | standard | 337 | 340 | 3 | 0 | player 2 |
| 3 | 4 | standard | 335 | 338 | 3 | 0 | player 2 |
| 4 | 5 | standard | 1,518 | 1,548 | 30 | 0 | player 2 |
| 5 | 6 | standard | 1,324 | 1,345 | 21 | 0 | player 4 |
| 6 | 7 | standard | 422 | 431 | 9 | 0 | player 7 |
| 7 | 8 | standard | 151 | 152 | 1 | 0 | player 3 |
| 8 | 4 | 24 cards | 172 | 173 | 1 | 46 | player 2 |
| 9 | 1 + 1 computer, easy | standard | 1,123 | 1,164 | 41 | 0 | player 1 |
| 10 | 1 + 2 computers, medium | standard | 50 | 53 | 3 | 0 | player 3 |
| 11 | 1 + 3 computers, hard | standard | 267 | 271 | 4 | 0 | player 3 |
| 12 | 1 + 4 computers, easy | standard | 464 | 471 | 7 | 0 | player 3 |
| 13 | 1 + 5 computers, medium | standard | 44 | 46 | 2 | 0 | player 4 |
| 14 | 1 + 6 computers, hard | standard | 39 | 40 | 1 | 0 | player 3 |
| 15 | 1 + 7 computers, easy | standard | 106 | 107 | 1 | 0 | player 5 |
| 16 | 1 + 3 computers, easy | standard | 448 | 459 | 11 | 0 | player 1 |
| 17 | 1 + 3 computers, medium | standard | 19 | 20 | 1 | 0 | player 2 |
| 18 | 1 + 3 computers, hard | standard | 172 | 177 | 5 | 0 | player 3 |
| 19 | 1 + 4 computers, hard | standard | 223 | 227 | 4 | 0 | player 3 |
| 20 | 1 + 4 computers, hard | standard | 243 | 248 | 5 | 0 | player 5 |

### One match, round by round

Three phones in a browser, 6 cards, played by tapping. "Cards afterwards" is in the order Asha · Balu · Chitra.

| Round | Whose turn | Called | The cards and their values | Wins | Cards afterwards |
|---|---|---|---|---|---|
| 1 | Asha | Fights | Asha: Ric Flair 2,290; Balu: Greg Valentine 1,264; Chitra: Jim Neidhart 816 | Asha (3 cards) | 4 · 1 · 1 |
| 2 | Asha | Chest | Asha: Yokozuna 74"; Balu: Triple H 52.5"; Chitra: Jack Swagger 51.5" | Asha (3 cards) | 6 · 0 · 0 |

### One match on Android, round by round

The app on the Android emulator and two other players over the network, 10 cards. The Android player's 9 turns were played by touching the screen. "Cards afterwards" is in the order Ravi · Meena · Android.

| Round | Whose turn | Called | The cards and their values | Wins | Cards afterwards |
|---|---|---|---|---|---|
| 1 | Meena | Height | Ravi: Triple H 6'4"; Meena: JBL 6'6"; Android: Ultimate Warrior 6'2" | Meena (3 cards) | 2 · 5 · 3 |
| 2 | Meena | Weight | Ravi: Wade Barrett 246 lbs; Meena: George Steele 275 lbs; Android: Billy Graham 275 lbs | tie, 3 cards wait | 1 · 4 · 2 |
| 2 (again after a tie) | Meena | Biceps | Ravi: Jimmy Uso 16.6"; Meena: Chavo Guerrero 15.5"; Android: The Great Khali 20.8" | Android (6 cards) | 0 · 3 · 7 |
| 3 | Android | Rank | Meena: JBL 74; Android: Sting 35 | Android (2 cards) | 0 · 2 · 8 |
| 4 | Android | Weight | Meena: Ultimate Warrior 280 lbs; Android: The Great Khali 347 lbs | Android (2 cards) | 0 · 1 · 9 |
| 5 | Android | Height | Meena: Triple H 6'4"; Android: Jimmy Uso 6'3" | Meena (2 cards) | 0 · 2 · 8 |
| 6 | Meena | Rank | Meena: Triple H 6; Android: Chavo Guerrero 142 | Meena (2 cards) | 0 · 3 · 7 |
| 7 | Meena | Chest | Meena: Jimmy Uso 48.5"; Android: Wade Barrett 46" | Meena (2 cards) | 0 · 4 · 6 |
| 8 | Meena | Height | Meena: Triple H 6'4"; Android: George Steele 6'1" | Meena (2 cards) | 0 · 5 · 5 |
| 9 | Meena | Chest | Meena: Chavo Guerrero 44.5"; Android: Billy Graham 52.5" | Android (2 cards) | 0 · 4 · 6 |
| 10 | Android | Biceps | Meena: Jimmy Uso 16.6"; Android: Sting 17" | Android (2 cards) | 0 · 3 · 7 |
| 11 | Android | Chest | Meena: Wade Barrett 46"; Android: JBL 52.5" | Android (2 cards) | 0 · 2 · 8 |
| 12 | Android | Fights | Meena: Triple H 1,825; Android: The Great Khali 634 | Meena (2 cards) | 0 · 3 · 7 |
| 13 | Meena | Biceps | Meena: George Steele 17.6"; Android: Ultimate Warrior 19.4" | Android (2 cards) | 0 · 2 · 8 |
| 14 | Android | Rank | Meena: Triple H 6; Android: Billy Graham 104 | Meena (2 cards) | 0 · 3 · 7 |
| 15 | Meena | Height | Meena: The Great Khali 7'1"; Android: Chavo Guerrero 5'9" | Meena (2 cards) | 0 · 4 · 6 |
| 16 | Meena | Weight | Meena: Triple H 255 lbs; Android: Sting 250 lbs | Meena (2 cards) | 0 · 5 · 5 |
| 17 | Meena | Fights | Meena: Billy Graham 1,632; Android: Jimmy Uso 1,521 | Meena (2 cards) | 0 · 6 · 4 |
| 18 | Meena | Height | Meena: The Great Khali 7'1"; Android: JBL 6'6" | Meena (2 cards) | 0 · 7 · 3 |
| 19 | Meena | Weight | Meena: Chavo Guerrero 215 lbs; Android: Wade Barrett 246 lbs | Android (2 cards) | 0 · 6 · 4 |
| 20 | Android | Weight | Meena: Triple H 255 lbs; Android: Ultimate Warrior 280 lbs | Android (2 cards) | 0 · 5 · 5 |
| 21 | Android | Height | Meena: Sting 6'2"; Android: George Steele 6'1" | Meena (2 cards) | 0 · 6 · 4 |
| 22 | Meena | Chest | Meena: Billy Graham 52.5"; Android: Wade Barrett 46" | Meena (2 cards) | 0 · 7 · 3 |
| 23 | Meena | Height | Meena: Jimmy Uso 6'3"; Android: Chavo Guerrero 5'9" | Meena (2 cards) | 0 · 8 · 2 |
| 24 | Meena | Height | Meena: The Great Khali 7'1"; Android: Ultimate Warrior 6'2" | Meena (2 cards) | 0 · 9 · 1 |
| 25 | Meena | Height | Meena: JBL 6'6"; Android: Triple H 6'4" | Meena (2 cards) | 0 · 10 · 0 |

### How often each stat was compared

| Stat | Wins | Compared | Ties | Wrong winner |
|---|---|---|---|---|
| Rank | lowest | 3,592 | 0 | 0 |
| Fights | highest | 2,878 | 0 | 0 |
| Chest | highest | 1,494 | 43 | 0 |
| Biceps | highest | 1,797 | 21 | 0 |
| Height | highest | 1,869 | 176 | 0 |
| Weight | highest | 1,669 | 17 | 0 |

## Issues found and fixed

No mistake was found in the rules, the dealing or the comparing. These were found around them:

| Issue | Cause | Fix | Tested again |
|---|---|---|---|
| A room asked for a card set with an impossible number got "Something went wrong" | The number went to the database as it was | It is "not found" now | 27 strange values in every field |
| Somebody who tapped just too late twice in a row counted as gone, and the whole table waited for them | Only a tap that counted was taken as a sign that the player is there | Any tap is | New test; all matches repeated |
| On Android the list of superstars stuttered | All 200 photos were kept ready at once, more than the graphics memory holds, so they were loaded again for every picture | Fewer rows are kept ready ahead of the finger, and small cards have no glow | Flung up and down for several seconds: 1 of 191 pictures late, no gaps. Before: up to all of them late. |
| The whole table was drawn again every second | The clock is part of the table | Cards and seats are only drawn when they change | Counted in Cricket Cards, which uses the same table: 0 instead of 13 figures and 4 seats a second |
| Three lists of dependencies in the code were incomplete (no effect so far) | Left out when the table was opened for a second game | Completed | Lint |
| One automatic test (coming back after losing the connection) failed now and then when all tests ran at once | The test waited for one phone to see the turn and read it from another that hadn't heard of it yet. The game was right. | The test waits for every phone | Eight runs on a busy computer, and all tests of the project three times in a row |

## Remaining issues

- **The server that is online today is still version 2.0.0.** WWE Cards with friends works with it in version 2.1 of the app; that was tried. The fix for late taps comes with the new server.
- **No iOS build.** It needs Xcode, CocoaPods and an Apple Developer account (or an Expo account for building in the cloud).
- **Not tried on real phones,** and not over mobile data.
- **Long matches.** With all 48 cards it takes a while until one player has every card: 161 rounds in the median of these tests, 1,518 in the longest. At 10 to 15 seconds for a round, 161 rounds are about 25 to 40 minutes. That is the rule as it was asked for. For a shorter match the host can choose fewer cards or a limit of rounds.

## Builds

|  | Android | iOS |
|---|---|---|
| Status | **Not built yet** for version 2.1.1 (8). The newest APK is `retro-game-2.1.0.apk`. | **Blocked, not built** |
| Why, or how it was checked | No build was wanted at the end of this test. A release build made earlier the same day, before the last correction in Ace in Cards, was signed with the existing release key, installed over 2.1.0 on an Android 16 emulator, opened in half a second without a crash and reached the online server. It was not kept. | No Xcode, no CocoaPods and no signing identity on this Mac. The JavaScript part for iOS and the iOS project files were generated without errors; that is not a build. |
