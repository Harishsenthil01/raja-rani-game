# Raja Rani: test report

25 December 2026, app version 2.1.1. This report is only about Raja Rani.

| Test cases | Passed | Failed | Not run | Blocked |
|---|---|---|---|---|
| 27 | 24 | 0 | 1 | 2 |

Everything that was run passed, after the fixes below. 1 was **not run**: it needs a new build, and none was wanted now. 2 are **blocked**: they need things that aren't on this Mac. Nothing is claimed about these.

## Test cases

| # | Tested | Result | How |
|---|---|---|---|
| 1 | Dealing | Passed | Every role once in 996 rounds, for 3 to 10 players: the first roles by rank, and always the last one |
| 2 | The host's own roles | Passed | Other names, amounts and order, some switched off, over 20 rounds |
| 3 | Your card is yours | Passed | 33,113 views of the table compared: every phone knew its own card and what lies open, nothing else |
| 4 | Raja → Rani → Mandri → Police → Thief | Passed | 8,271 guesses, 3,519 of them right: the right player is revealed and hunts next |
| 5 | A wrong guess: swap, turn reset, penalty & retry | Passed | Each with no limit, with 1 and with 3 wrong guesses, for 3, 5 and 10 players |
| 6 | Too many wrong guesses | Passed | ₹0 for whoever made the last one, and the role that was looked for shows itself |
| 7 | Out of time | Passed | 316 times: ₹0, nobody is picked, nobody is revealed, and the next one hunts in secret |
| 8 | Forbidden moves | Passed | 7,104 tried and refused: accusing yourself, a stranger or somebody already revealed, out of turn, a second tap, a tap for an earlier turn, starting or going on without being the host |
| 9 | Money | Passed | Every round added up again from the roles, the fines and the ₹0; the totals compared after every round |
| 10 | Who wins | Passed | The most money, shared if it is the same. Whoever left can't win. |
| 11 | Next round, and playing again | Passed | Only the host, once. 8 rematches in the same room. |
| 12 | Somebody leaves: the Raja, the Thief, the host, the one who is looked for, two at once | Passed | 26 games: the hunt goes on with the next role |
| 13 | Too few left | Passed | With fewer than three the game ends with the money so far |
| 14 | A broken connection | Passed | In time: same card, the game waited. Too late: they are out, and nobody guessed for them. |
| 15 | On one phone | Passed | 31 games with 3 to 5 players and every rule. The app was closed and opened again in the middle 27 times. |
| 16 | Against 2 to 9 computers, easy, medium, hard | Passed | 39 games with 3,500 decisions of computers. Each one knew its own card and what lies open, and never pointed at a player who had just been shown to be wrong. |
| 17 | Harder computers play better | Passed | With *Classic swap* and 5 players Easy is right in 44 % of its guesses, Medium in 48 %, Hard in 50 %; with 10 players in 25, 27 and 32 % |
| 18 | Real screens | Passed | Whole games on 3, 4 and 5 phones in a browser, played by tapping: own card, whom you can accuse, whose turn it is, the result of every round, the last page |
| 19 | Open cards are open for everybody | Passed | Which side of every card is up, on five phones during a round: 120 looks, all right |
| 20 | The arrows | Passed | Recorded frame by frame: every arrow starts where the last one ended, also against 9 computers at the quickest speed; the last arrow of the round is shown, and no page flashes up |
| 21 | Android | Passed | A whole game of 3 rounds in a room with three friends: 4 of 4 players that were touched were the ones that were accused. No crash. |
| 22 | Nonsense from a phone | Passed | 27 strange values (empty, wrong kind, huge, text with odd characters) in every field of every message, from the host, a player and somebody outside, in the lobby and in the middle of a match: every one was refused with a clear sentence, nothing changed, and the match went on to its end |
| 23 | Names that are used but not there, unused imports, dead code (lint) | Passed | ESLint over the whole app and the server: nothing |
| 24 | All automatic tests of the project | Passed | 800 of 800 pass, three times in a row (`npm test`, 39 files). In one run the referees of all five games follow 624 whole matches. |
| 25 | Android release APK of the final code | **Not run** | No build was wanted at the end of this test. A release build made earlier the same day, before the last correction in Ace in Cards, was signed with the existing release key, installed over 2.1.0 on an Android 16 emulator, opened in half a second without a crash and reached the online server. It was not kept. |
| 26 | iOS build and a match on an iPhone | **Blocked** | Xcode, CocoaPods and an Apple Developer account are not on this Mac |
| 27 | Real phones, mobile data | **Blocked** | There was no real phone at hand: Android was tested on the emulator, everything else with browsers at phone size |

## Game by game

**How this was checked.** A program written for this test, the referee, knows the rules only as they are written for the players. It shares no code with the game. It put together the cards from what every phone was told about its own, and worked out every move: who may be accused, what a wrong guess costs, who hunts next, what everybody earns. Then it compared that with every message to every phone. At the first difference the test fails. To see that it really notices something, single rules were broken on purpose in copies of the server: a played card that stays in the hand, a card that may be led again straight after a cut, another order of the penalty cards, a hand or a sheet that others can see, a money amount counted twice, a player who left and still wins, diagonals that don't count, a number called twice, and others: 13 in Ace in Cards, 10 in Raja Rani, 10 in Paper Bingo. Every one was noticed.

|  | Games | Rounds | Guesses | Right | Out of time | Forbidden moves refused |
|---|---|---|---|---|---|---|
| Over the network, everybody on their own phone | 82 | 410 | 2,789 | 1,478 | 119 | 4,608 |
| On one phone | 31 | 340 | 1,248 | 683 | 197 | 2,496 |
| Against computers | 39 | 246 | 4,234 | 1,358 | 0 | – |

*Standard* means the usual rules: 5 rounds, *Classic swap*, 3 wrong guesses at most.

| # | Players | Rules | Rounds | Guesses | Right | Out of time |
|---|---|---|---|---|---|---|
| 1 | 3 | standard | 5 | 13 | 9 | 0 |
| 2 | 4 | standard | 5 | 17 | 14 | 0 |
| 3 | 5 | standard | 5 | 34 | 20 | 0 |
| 4 | 3 | played again in the same room | 5 | 12 | 10 | 0 |
| 5 | 6 | standard | 5 | 40 | 24 | 0 |
| 6 | 4 | played again in the same room | 5 | 23 | 13 | 0 |
| 7 | 5 | played again in the same room | 5 | 32 | 17 | 0 |
| 8 | 6 | played again in the same room | 5 | 35 | 24 | 0 |
| 9 | 7 | standard | 5 | 46 | 27 | 0 |
| 10 | 8 | standard | 5 | 55 | 31 | 0 |
| 11 | 9 | standard | 5 | 66 | 36 | 0 |
| 12 | 7 | played again in the same room | 5 | 48 | 28 | 0 |
| 13 | 10 | standard | 5 | 78 | 38 | 0 |
| 14 | 8 | played again in the same room | 5 | 56 | 31 | 0 |
| 15 | 3 | 6 rounds, swap, wrong guesses without limit | 6 | 14 | 12 | 0 |
| 16 | 3 | 6 rounds, swap, 1 wrong guess at most | 6 | 12 | 9 | 0 |
| 17 | 9 | played again in the same room | 5 | 63 | 38 | 0 |
| 18 | 5 | 6 rounds, swap, wrong guesses without limit | 6 | 38 | 24 | 0 |
| 19 | 5 | 6 rounds, swap, 1 wrong guess at most | 6 | 24 | 14 | 0 |
| 20 | 3 | 6 rounds, swap, 3 wrong guesses at most | 6 | 17 | 11 | 0 |
| 21 | 10 | played again in the same room | 5 | 84 | 36 | 0 |
| 22 | 3 | 6 rounds, turn reset, wrong guesses without limit | 6 | 18 | 12 | 0 |
| 23 | 5 | 6 rounds, swap, 3 wrong guesses at most | 6 | 46 | 18 | 0 |
| 24 | 10 | 6 rounds, swap, 1 wrong guess at most | 6 | 54 | 22 | 0 |
| 25 | 3 | 6 rounds, turn reset, 1 wrong guess at most | 6 | 12 | 8 | 0 |
| 26 | 5 | 6 rounds, turn reset, wrong guesses without limit | 6 | 54 | 24 | 0 |
| 27 | 5 | 6 rounds, turn reset, 1 wrong guess at most | 6 | 24 | 16 | 0 |
| 28 | 10 | 6 rounds, swap, wrong guesses without limit | 6 | 174 | 54 | 0 |
| 29 | 10 | 6 rounds, swap, 3 wrong guesses at most | 6 | 113 | 37 | 0 |
| 30 | 3 | 6 rounds, turn reset, 3 wrong guesses at most | 6 | 15 | 12 | 0 |
| 31 | 10 | 6 rounds, turn reset, 1 wrong guess at most | 6 | 54 | 25 | 0 |
| 32 | 3 | 6 rounds, penalty & retry, wrong guesses without limit | 6 | 13 | 12 | 0 |
| 33 | 5 | 6 rounds, turn reset, 3 wrong guesses at most | 6 | 40 | 18 | 0 |
| 34 | 3 | 6 rounds, penalty & retry, 1 wrong guess at most | 6 | 12 | 11 | 0 |
| 35 | 10 | 6 rounds, turn reset, wrong guesses without limit | 6 | 167 | 54 | 0 |
| 36 | 5 | 6 rounds, penalty & retry, wrong guesses without limit | 6 | 46 | 24 | 0 |
| 37 | 5 | 6 rounds, penalty & retry, 1 wrong guess at most | 6 | 24 | 17 | 0 |
| 38 | 3 | 6 rounds, penalty & retry, 3 wrong guesses at most | 6 | 16 | 12 | 0 |
| 39 | 10 | 6 rounds, turn reset, 3 wrong guesses at most | 6 | 109 | 43 | 0 |
| 40 | 5 | 6 rounds, penalty & retry, 3 wrong guesses at most | 6 | 33 | 24 | 0 |
| 41 | 10 | 6 rounds, penalty & retry, 1 wrong guess at most | 6 | 54 | 26 | 0 |
| 42 | 10 | 6 rounds, penalty & retry, wrong guesses without limit | 6 | 105 | 54 | 0 |
| 43 | 3 | 6 rounds, swap, very short clock | 6 | 10 | 9 | 3 |
| 44 | 10 | 6 rounds, penalty & retry, 3 wrong guesses at most | 6 | 106 | 41 | 0 |
| 45 | 4 | 20 rounds | 20 | 84 | 57 | 0 |
| 46 | 5 | 4 rounds, swap, player 4 leaves | 4 | 16 | 13 | 0 |
| 47 | 5 | 4 rounds, turn reset, player 2 leaves | 4 | 22 | 11 | 0 |
| 48 | 3 | 6 rounds, turn reset, very short clock | 6 | 10 | 8 | 4 |
| 49 | 5 | 4 rounds, penalty & retry, player 1 leaves | 4 | 19 | 12 | 0 |
| 50 | 5 | 4 rounds, swap, player 3 leaves | 4 | 19 | 10 | 0 |
| 51 | 5 | 4 rounds, turn reset, player 3 leaves | 4 | 18 | 10 | 0 |
| 52 | 5 | 4 rounds, penalty & retry, player 3 leaves | 4 | 18 | 12 | 0 |
| 53 | 5 | 4 rounds, swap, player 2 leaves | 4 | 20 | 9 | 0 |
| 54 | 5 | 4 rounds, turn reset, player 1 leaves | 4 | 18 | 10 | 0 |
| 55 | 5 | 4 rounds, penalty & retry, player 5 leaves | 4 | 15 | 12 | 0 |
| 56 | 5 | 4 rounds, swap, player 1 leaves | 4 | 20 | 13 | 0 |
| 57 | 5 | 4 rounds, turn reset, player 1 leaves | 4 | 18 | 14 | 0 |
| 58 | 5 | 4 rounds, penalty & retry, player 1 leaves | 4 | 15 | 13 | 0 |
| 59 | 3 | 6 rounds, penalty & retry, very short clock | 6 | 8 | 7 | 5 |
| 60 | 6 | 4 rounds, swap, player 3 and 4 leaves | 4 | 18 | 12 | 0 |
| 61 | 6 | 4 rounds, turn reset, player 1 and 2 leaves | 4 | 19 | 11 | 0 |
| 62 | 6 | 4 rounds, penalty & retry, player 4 and 1 leaves | 4 | 18 | 12 | 0 |
| 63 | 5 | 2 rounds, penalty & retry, wrong guesses without limit, player 4 leaves | 2 | 8 | 6 | 0 |
| 64 | 5 | 2 rounds, penalty & retry, wrong guesses without limit, player 3 leaves | 2 | 11 | 6 | 0 |
| 65 | 5 | 2 rounds, penalty & retry, wrong guesses without limit, player 5 leaves | 2 | 12 | 6 | 0 |
| 66 | 5 | 2 rounds, penalty & retry, wrong guesses without limit, player 2 leaves | 2 | 10 | 6 | 0 |
| 67 | 5 | 2 rounds, penalty & retry, wrong guesses without limit, player 3 leaves | 2 | 9 | 6 | 0 |
| 68 | 5 | 2 rounds, penalty & retry, wrong guesses without limit, player 1 leaves | 2 | 8 | 6 | 0 |
| 69 | 4 | 5 rounds, player 3 leaves | 5 | 16 | 14 | 0 |
| 70 | 5 | 5 rounds, player 3 leaves | 5 | 25 | 18 | 0 |
| 71 | 3 | 5 rounds, player 2 leaves | 2 | 5 | 4 | 0 |
| 72 | 5 | 6 rounds, turn reset, very short clock | 6 | 18 | 14 | 10 |
| 73 | 5 | 6 rounds, swap, very short clock | 6 | 21 | 11 | 12 |
| 74 | 5 | 2 rounds, a connection breaks and comes back | 2 | 13 | 7 | 0 |
| 75 | 5 | 2 rounds, a connection breaks and comes back | 2 | 12 | 7 | 0 |
| 76 | 5 | 2 rounds, a connection breaks and comes back | 2 | 11 | 7 | 0 |
| 77 | 5 | 6 rounds, penalty & retry, very short clock | 6 | 11 | 8 | 16 |
| 78 | 5 | 2 rounds, player 1 leaves | 2 | 8 | 6 | 0 |
| 79 | 8 | 6 rounds, turn reset, very short clock | 6 | 39 | 18 | 23 |
| 80 | 8 | 6 rounds, swap, very short clock | 6 | 29 | 19 | 23 |
| 81 | 5 | 2 rounds, player 4 leaves | 2 | 9 | 5 | 0 |
| 82 | 8 | 6 rounds, penalty & retry, very short clock | 6 | 33 | 19 | 23 |
| 83 | 3 | 20 rounds | 20 | 54 | 39 | 0 |
| 84 | 4 | 20 rounds | 20 | 104 | 45 | 0 |
| 85 | 5 | 20 rounds | 20 | 141 | 62 | 0 |
| 86 | 3 | 10 rounds, swap, wrong guesses without limit | 10 | 21 | 15 | 5 |
| 87 | 4 | 10 rounds, swap, wrong guesses without limit | 10 | 37 | 23 | 7 |
| 88 | 5 | 10 rounds, swap, wrong guesses without limit | 10 | 65 | 27 | 13 |
| 89 | 3 | 10 rounds, swap, 1 wrong guess at most | 10 | 15 | 12 | 5 |
| 90 | 4 | 10 rounds, swap, 1 wrong guess at most | 10 | 22 | 12 | 8 |
| 91 | 5 | 10 rounds, swap, 1 wrong guess at most | 10 | 32 | 16 | 8 |
| 92 | 3 | 10 rounds, swap, 3 wrong guesses at most | 10 | 22 | 16 | 4 |
| 93 | 4 | 10 rounds, swap, 3 wrong guesses at most | 10 | 35 | 20 | 8 |
| 94 | 5 | 10 rounds, swap, 3 wrong guesses at most | 10 | 56 | 25 | 10 |
| 95 | 3 | 10 rounds, turn reset, wrong guesses without limit | 10 | 25 | 16 | 4 |
| 96 | 4 | 10 rounds, turn reset, wrong guesses without limit | 10 | 41 | 21 | 9 |
| 97 | 5 | 10 rounds, turn reset, wrong guesses without limit | 10 | 46 | 23 | 17 |
| 98 | 3 | 10 rounds, turn reset, 1 wrong guess at most | 10 | 18 | 13 | 2 |
| 99 | 4 | 10 rounds, turn reset, 1 wrong guess at most | 10 | 25 | 14 | 5 |
| 100 | 5 | 10 rounds, turn reset, 1 wrong guess at most | 10 | 39 | 23 | 1 |
| 101 | 3 | 10 rounds, turn reset, 3 wrong guesses at most | 10 | 20 | 17 | 3 |
| 102 | 4 | 10 rounds, turn reset, 3 wrong guesses at most | 10 | 32 | 20 | 8 |
| 103 | 5 | 10 rounds, turn reset, 3 wrong guesses at most | 10 | 56 | 22 | 11 |
| 104 | 3 | 10 rounds, penalty & retry, wrong guesses without limit | 10 | 21 | 15 | 5 |
| 105 | 4 | 10 rounds, penalty & retry, wrong guesses without limit | 10 | 35 | 25 | 5 |
| 106 | 5 | 10 rounds, penalty & retry, wrong guesses without limit | 10 | 57 | 25 | 15 |
| 107 | 3 | 10 rounds, penalty & retry, 1 wrong guess at most | 10 | 17 | 11 | 3 |
| 108 | 4 | 10 rounds, penalty & retry, 1 wrong guess at most | 10 | 22 | 13 | 8 |
| 109 | 5 | 10 rounds, penalty & retry, 1 wrong guess at most | 10 | 37 | 18 | 3 |
| 110 | 3 | 10 rounds, penalty & retry, 3 wrong guesses at most | 10 | 21 | 18 | 2 |
| 111 | 4 | 10 rounds, penalty & retry, 3 wrong guesses at most | 10 | 32 | 22 | 8 |
| 112 | 5 | 10 rounds, penalty & retry, 3 wrong guesses at most | 10 | 44 | 25 | 14 |
| 113 | 5 | 10 rounds, the app closed 27 times | 10 | 56 | 30 | 6 |
| 114 | 1 + 2 computers, easy | standard | 5 | 12 | 10 | 0 |
| 115 | 1 + 3 computers, easy | standard | 5 | 27 | 15 | 0 |
| 116 | 1 + 4 computers, easy | standard | 5 | 32 | 17 | 0 |
| 117 | 1 + 5 computers, easy | standard | 5 | 52 | 18 | 0 |
| 118 | 1 + 6 computers, easy | standard | 5 | 55 | 24 | 0 |
| 119 | 1 + 7 computers, easy | standard | 5 | 75 | 22 | 0 |
| 120 | 1 + 8 computers, easy | standard | 5 | 78 | 31 | 0 |
| 121 | 1 + 9 computers, easy | standard | 5 | 106 | 22 | 0 |
| 122 | 1 + 9 computers, easy | swap, wrong guesses without limit, 8 rounds | 8 | 230 | 72 | 0 |
| 123 | 1 + 9 computers, easy | turn reset, wrong guesses without limit, 8 rounds | 8 | 317 | 72 | 0 |
| 124 | 1 + 9 computers, easy | penalty & retry, wrong guesses without limit, 8 rounds | 8 | 219 | 72 | 0 |
| 125 | 1 + 5 computers, easy | 10 rounds | 10 | 93 | 36 | 0 |
| 126 | 1 + 4 computers, easy | 8 rounds, the app closed 141 times | 8 | 56 | 25 | 0 |
| 127 | 1 + 2 computers, medium | standard | 5 | 13 | 10 | 0 |
| 128 | 1 + 3 computers, medium | standard | 5 | 23 | 15 | 0 |
| 129 | 1 + 4 computers, medium | standard | 5 | 38 | 16 | 0 |
| 130 | 1 + 5 computers, medium | standard | 5 | 51 | 21 | 0 |
| 131 | 1 + 6 computers, medium | standard | 5 | 65 | 22 | 0 |
| 132 | 1 + 7 computers, medium | standard | 5 | 69 | 27 | 0 |
| 133 | 1 + 8 computers, medium | standard | 5 | 92 | 23 | 0 |
| 134 | 1 + 9 computers, medium | standard | 5 | 100 | 31 | 0 |
| 135 | 1 + 9 computers, medium | swap, wrong guesses without limit, 8 rounds | 8 | 196 | 72 | 0 |
| 136 | 1 + 9 computers, medium | turn reset, wrong guesses without limit, 8 rounds | 8 | 465 | 72 | 0 |
| 137 | 1 + 9 computers, medium | penalty & retry, wrong guesses without limit, 8 rounds | 8 | 195 | 72 | 0 |
| 138 | 1 + 5 computers, medium | 10 rounds | 10 | 86 | 45 | 0 |
| 139 | 1 + 4 computers, medium | 8 rounds, the app closed 26 times | 8 | 56 | 30 | 0 |
| 140 | 1 + 2 computers, hard | standard | 5 | 15 | 10 | 0 |
| 141 | 1 + 3 computers, hard | standard | 5 | 23 | 15 | 0 |
| 142 | 1 + 4 computers, hard | standard | 5 | 31 | 17 | 0 |
| 143 | 1 + 5 computers, hard | standard | 5 | 42 | 23 | 0 |
| 144 | 1 + 6 computers, hard | standard | 5 | 53 | 25 | 0 |
| 145 | 1 + 7 computers, hard | standard | 5 | 65 | 26 | 0 |
| 146 | 1 + 8 computers, hard | standard | 5 | 82 | 27 | 0 |
| 147 | 1 + 9 computers, hard | standard | 5 | 88 | 34 | 0 |
| 148 | 1 + 9 computers, hard | swap, wrong guesses without limit, 8 rounds | 8 | 198 | 72 | 0 |
| 149 | 1 + 9 computers, hard | turn reset, wrong guesses without limit, 8 rounds | 8 | 464 | 72 | 0 |
| 150 | 1 + 9 computers, hard | penalty & retry, wrong guesses without limit, 8 rounds | 8 | 225 | 72 | 0 |
| 151 | 1 + 5 computers, hard | 10 rounds | 10 | 91 | 45 | 0 |
| 152 | 1 + 4 computers, hard | 8 rounds, the app closed 135 times | 8 | 56 | 28 | 0 |

### One round, move by move

Against 4 computers on Hard, as it was played in the test.

| Move | Who hunts | For whom | Points at | Result |
|---|---|---|---|---|
| 1 | Computer 3 (Raja) | Rani | Computer 2 | wrong: the cards are swapped |
| 2 | Computer 2 (Raja) | Rani | Computer 1 | wrong: the cards are swapped |
| 3 | Computer 1 (Raja) | Rani | You | right |
| 4 | You (Rani) | Mandri | Computer 4 | right |
| 5 | Computer 4 (Mandri) | Police | Computer 3 | right |
| 6 | Computer 3 (Police) | Thief | Computer 2 | right |

| Player | Role at the end | Earned |
|---|---|---|
| Computer 1 | Raja | ₹1,000 |
| You | Rani | ₹500 |
| Computer 4 | Mandri | ₹300 |
| Computer 3 | Police | ₹100 |
| Computer 2 | Thief | ₹0 |

## The computers

How often a computer points at the right player, when there is more than one to choose from:

| Players, *Classic swap* | Easy | Medium | Hard |
|---|---|---|---|
| 4 | 52 % | 57 % | 57 % |
| 5 | 44 % | 48 % | 50 % |
| 7 | 33 % | 36 % | 40 % |
| 10 | 25 % | 27 % | 32 % |

No computer pointed at a player who had just been shown to be wrong, if there was somebody else.

## Issues found and fixed

| Issue | Cause | Fix | Tested again |
|---|---|---|---|
| **A round that could never end:** with *Penalty & retry* the hunter could no longer find anybody after the wanted player had left | Whoever had been ruled out as the Rani stayed ruled out, although now the Mandri was wanted | When another role is looked for, everybody can be accused again | Before: 2,000 of 2,000 tries stuck. Now none, and a match of its own in the tests |
| **A player who had left could win the game** | Only the money counted | They keep name and money, but come after everybody who stayed | The richest player leaves in the last round |
| **The last arrow of every round was missing,** and the result flashed up for a moment | The app decided to hold the table one frame too late and built it anew | It is decided while drawing | Recorded frame by frame on three phones |
| Against computers the arrows fell behind, and cards opened before their arrow landed | Once you were found, computers played every 0.3 to 0.9 seconds; an arrow takes 1.6 to 2.3 | No computer plays before the last arrow has landed | Recorded against 4 and 9 computers |
| After too many wrong guesses the table said "Alex points at Eva", which nobody had done | The same picture was used as for a guess | The role shows itself, without an arrow | Recorded, and looked at |
| In long rounds the computers stopped noticing things | They only got the last 30 moves and counted them wrongly | They know how many are left out | Rounds with 10 players without a limit of guesses |
| On Easy a computer could point at the player who had just been shown to be wrong | It took anybody | Not that one, on no level | Counted in all games: never |
| The middle of the table could stay a little too large on Android (at most 4 %) | A running animation was swapped for a fixed value in the middle of its pulse | The pulse is never swapped | Read by a parser through the whole app; on Android with the next build |

## Remaining issues

- **The server that is online today is still version 2.0.0.** The fixes in rooms come with the new server. Against computers and on one phone they come with the next APK.
- **It stays mostly luck:** with *Turn reset* and *Penalty & retry* there is nothing to remember, so all three levels guess equally well there.
- **No iOS build,** and **not tried on real phones** or over mobile data.

## Builds

|  | Android | iOS |
|---|---|---|
| Status | **Not built yet** for version 2.1.1 (8). The newest APK is `retro-game-2.1.0.apk`. | **Blocked, not built** |
| Why, or how it was checked | No build was wanted at the end of this test. A release build made earlier the same day, before the last correction in Ace in Cards, was signed with the existing release key, installed over 2.1.0 on an Android 16 emulator, opened in half a second without a crash and reached the online server. It was not kept. | No Xcode, no CocoaPods and no signing identity on this Mac. |
