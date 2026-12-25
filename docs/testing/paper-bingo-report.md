# Paper Bingo: test report

25 December 2026, app version 2.1.1. This report is only about Paper Bingo.

| Test cases | Passed | Failed | Not run | Blocked |
|---|---|---|---|---|
| 25 | 22 | 0 | 1 | 2 |

Everything that was run passed, after the fixes below. 1 was **not run**: it needs a new build, and none was wanted now. 2 are **blocked**: they need things that aren't on this Mac. Nothing is claimed about these.

## Test cases

| # | Tested | Result | How |
|---|---|---|---|
| 1 | The sheets: 5 × 5, 6 × 6, 7 × 7, 8 × 8 | Passed | 1,091 sheets: every number once, and at random never two alike |
| 2 | Random fill and own fill | Passed | An own sheet is kept exactly as it was filled in. Sheets with a number twice, a gap or a wrong number are refused. |
| 3 | Ready, and starting | Passed | Nobody can start before everybody is ready. A sheet can't change while its owner is ready. |
| 4 | Your sheet is yours | Passed | 47,696 views of the table compared: every phone got its own sheet, and of the others only how many lines they have |
| 5 | Whose turn it is | Passed | Round the table in the order of the list, without those who left. Who starts: at random, or the first in the list. |
| 6 | Calling a number | Passed | 6,904 numbers. 11,724 forbidden calls were tried and refused: a number twice, one that isn't on the sheet, out of turn, a second tap, a tap for an earlier turn. |
| 7 | Crossing out | Passed | On every sheet at once, compared with the referee's own sheets after every number |
| 8 | Lines: rows, columns and both diagonals | Passed | 5,065 lines, each one counted once, also when one number completes several |
| 9 | The letters and the win | Passed | 5, 6, 7 or 8 lines: BINGO, BINGOO, BINGOOO, BINGOOOO. The match stops at that number. |
| 10 | Two finish on the same number | Passed | Shared win, most lines, or whoever called it: tried with players who had the very same sheet |
| 11 | Out of time | Passed | A free number is called for them (24 times). A tap before zero counts. |
| 12 | Playing again | Passed | 77 rematches in the same room, each with new sheets |
| 13 | Somebody leaves, also the host; two at once; all but one | Passed | 22 matches: the others play on, the last one wins, and nobody wins who has left |
| 14 | A broken connection | Passed | In time: the same sheet with every cross. Too late: they are out, and no number was called for them. |
| 15 | On one phone | Passed | 49 matches with 2 to 8 players on every size. No sheet is open until its owner has the phone. The app was closed and opened again in the middle 16 times. |
| 16 | Against 1 to 7 computers, easy, medium, hard | Passed | 40 matches with 1,095 decisions of computers. Each one knew its own sheet only. |
| 17 | Harder computers play better | Passed | One against one: Medium wins 94 % against Easy, Hard 63 % against Medium |
| 18 | Real screens | Passed | Whole matches on 3 phones (5 × 5) and 4 phones (6 × 6) in a browser: two sheets filled in box by box, every number called by tapping, 924 things compared (which numbers can be tapped, which are crossed out, the letters of the others) |
| 19 | Android | Passed | A whole match in a room with two friends: 7 of 7 numbers that were touched were the ones that were called. No crash. |
| 20 | Nonsense from a phone | Passed | 27 strange values (empty, wrong kind, huge, text with odd characters) in every field of every message, from the host, a player and somebody outside, in the lobby and in the middle of a match: every one was refused with a clear sentence, nothing changed, and the match went on to its end |
| 21 | Names that are used but not there, unused imports, dead code (lint) | Passed | ESLint over the whole app and the server: nothing |
| 22 | All automatic tests of the project | Passed | 800 of 800 pass, three times in a row (`npm test`, 39 files). In one run the referees of all five games follow 624 whole matches. |
| 23 | Android release APK of the final code | **Not run** | No build was wanted at the end of this test. A release build made earlier the same day, before the last correction in Ace in Cards, was signed with the existing release key, installed over 2.1.0 on an Android 16 emulator, opened in half a second without a crash and reached the online server. It was not kept. |
| 24 | iOS build and a match on an iPhone | **Blocked** | Xcode, CocoaPods and an Apple Developer account are not on this Mac |
| 25 | Real phones, mobile data | **Blocked** | There was no real phone at hand: Android was tested on the emulator, everything else with browsers at phone size |

## Match by match

**How this was checked.** A program written for this test, the referee, knows the rules only as they are written for the players. It shares no code with the game. It got the sheets as their owners saw them, crossed out every number on sheets of its own and counted the lines. Then it compared that with every message to every phone. At the first difference the test fails. To see that it really notices something, single rules were broken on purpose in copies of the server: a played card that stays in the hand, a card that may be led again straight after a cut, another order of the penalty cards, a hand or a sheet that others can see, a money amount counted twice, a player who left and still wins, diagonals that don't count, a number called twice, and others: 13 in Ace in Cards, 10 in Raja Rani, 10 in Paper Bingo. Every one was noticed.

|  | Matches | Numbers called | Lines | Called by the clock | Forbidden calls refused |
|---|---|---|---|---|---|
| Over the network, everybody on their own phone | 143 | 3,874 | 2,779 | 13 | 5,485 |
| On one phone | 49 | 1,580 | 1,317 | 11 | 6,239 |
| Against computers | 40 | 1,450 | 969 | 0 | – |

*Standard* means the usual rules: a shared win, and anybody may start.

| # | Sheet | Players | Rules | Numbers called | Lines | Winner |
|---|---|---|---|---|---|---|
| 1 | 5 × 5 | 2 | standard | 21 | 9 | player 2 |
| 2 | 5 × 5 | 3 | standard | 22 | 18 | player 1, 2, 3 |
| 3 | 5 × 5 | 4 | standard | 20 | 18 | player 1, 3 |
| 4 | 5 × 5 | 5 | standard | 20 | 19 | player 2, 4 |
| 5 | 5 × 5 | 2 | played again in the same room | 22 | 11 | player 1 |
| 6 | 5 × 5 | 3 | played again in the same room | 21 | 13 | player 3 |
| 7 | 5 × 5 | 4 | played again in the same room | 21 | 15 | player 3 |
| 8 | 5 × 5 | 5 | played again in the same room | 20 | 17 | player 4 |
| 9 | 5 × 5 | 6 | standard | 19 | 16 | player 6 |
| 10 | 6 × 6 | 2 | standard | 32 | 13 | player 1, 2 |
| 11 | 5 × 5 | 7 | standard | 22 | 38 | player 1, 2, 3, 4, 5, 7 |
| 12 | 5 × 5 | 8 | standard | 20 | 24 | player 8 |
| 13 | 5 × 5 | 6 | played again in the same room | 20 | 23 | player 6 |
| 14 | 5 × 5 | 7 | played again in the same room | 21 | 28 | player 1, 4, 7 |
| 15 | 6 × 6 | 2 | played again in the same room | 31 | 11 | player 2 |
| 16 | 5 × 5 | 8 | played again in the same room | 20 | 25 | player 7 |
| 17 | 6 × 6 | 3 | standard | 31 | 17 | player 2, 3 |
| 18 | 6 × 6 | 4 | standard | 30 | 16 | player 4 |
| 19 | 6 × 6 | 5 | standard | 29 | 19 | player 2 |
| 20 | 6 × 6 | 6 | standard | 30 | 24 | player 3 |
| 21 | 6 × 6 | 3 | played again in the same room | 30 | 14 | player 3 |
| 22 | 6 × 6 | 4 | played again in the same room | 31 | 23 | player 1, 3 |
| 23 | 6 × 6 | 5 | played again in the same room | 30 | 20 | player 5 |
| 24 | 6 × 6 | 6 | played again in the same room | 31 | 31 | player 2, 3, 6 |
| 25 | 6 × 6 | 7 | standard | 31 | 38 | player 1, 2, 7 |
| 26 | 6 × 6 | 8 | standard | 27 | 19 | player 8 |
| 27 | 7 × 7 | 2 | standard | 44 | 14 | player 1 |
| 28 | 7 × 7 | 3 | standard | 43 | 18 | player 1 |
| 29 | 6 × 6 | 7 | played again in the same room | 30 | 37 | player 1, 5, 7 |
| 30 | 6 × 6 | 8 | played again in the same room | 31 | 38 | player 8 |
| 31 | 7 × 7 | 2 | played again in the same room | 43 | 12 | player 1 |
| 32 | 7 × 7 | 3 | played again in the same room | 43 | 17 | player 3 |
| 33 | 7 × 7 | 4 | standard | 43 | 26 | player 3, 4 |
| 34 | 7 × 7 | 5 | standard | 43 | 31 | player 1 |
| 35 | 7 × 7 | 6 | standard | 43 | 33 | player 1 |
| 36 | 7 × 7 | 7 | standard | 42 | 34 | player 2 |
| 37 | 7 × 7 | 4 | played again in the same room | 44 | 29 | player 2, 1, 4 |
| 38 | 7 × 7 | 5 | played again in the same room | 43 | 30 | player 5 |
| 39 | 7 × 7 | 6 | played again in the same room | 41 | 23 | player 2 |
| 40 | 7 × 7 | 7 | played again in the same room | 41 | 31 | player 3 |
| 41 | 7 × 7 | 8 | standard | 42 | 43 | player 2, 5 |
| 42 | 8 × 8 | 2 | standard | 55 | 12 | player 1 |
| 43 | 8 × 8 | 3 | standard | 56 | 20 | player 3 |
| 44 | 8 × 8 | 4 | standard | 58 | 29 | player 1, 3 |
| 45 | 7 × 7 | 8 | played again in the same room | 43 | 45 | player 2 |
| 46 | 8 × 8 | 2 | played again in the same room | 58 | 17 | player 1, 2 |
| 47 | 8 × 8 | 3 | played again in the same room | 57 | 21 | player 3 |
| 48 | 8 × 8 | 4 | played again in the same room | 58 | 30 | player 1, 3 |
| 49 | 8 × 8 | 5 | standard | 56 | 27 | player 4 |
| 50 | 8 × 8 | 6 | standard | 56 | 34 | player 3 |
| 51 | 8 × 8 | 7 | standard | 56 | 42 | player 4, 5 |
| 52 | 8 × 8 | 5 | played again in the same room | 57 | 33 | player 4 |
| 53 | 8 × 8 | 8 | standard | 57 | 53 | player 8 |
| 54 | 8 × 8 | 6 | played again in the same room | 57 | 39 | player 6 |
| 55 | 8 × 8 | 7 | played again in the same room | 55 | 39 | player 4 |
| 56 | 5 × 5 | 2 | shared win, 2 the same sheet | 22 | 10 | player 2, 1 |
| 57 | 5 × 5 | 2 | most lines wins a tie, 2 the same sheet | 20 | 10 | player 1, 2 |
| 58 | 5 × 5 | 2 | shared win, 2 the same sheet, played again in the same room | 23 | 12 | player 2, 1 |
| 59 | 5 × 5 | 2 | the caller wins a tie, 2 the same sheet | 22 | 14 | player 2 |
| 60 | 8 × 8 | 8 | played again in the same room | 56 | 45 | player 6 |
| 61 | 5 × 5 | 2 | most lines wins a tie, 2 the same sheet, played again in the same room | 21 | 10 | player 1, 2 |
| 62 | 5 × 5 | 2 | shared win, 2 the same sheet, played again in the same room | 22 | 10 | player 2, 1 |
| 63 | 5 × 5 | 2 | the caller wins a tie, 2 the same sheet, played again in the same room | 22 | 10 | player 2 |
| 64 | 5 × 5 | 2 | most lines wins a tie, 2 the same sheet, played again in the same room | 22 | 12 | player 1, 2 |
| 65 | 5 × 5 | 4 | the first in the list starts | 20 | 16 | player 1, 4 |
| 66 | 5 × 5 | 2 | the caller wins a tie, 2 the same sheet, played again in the same room | 19 | 10 | player 2 |
| 67 | 5 × 5 | 2 | shared win, 2 the same sheet, played again in the same room | 22 | 10 | player 2, 1 |
| 68 | 5 × 5 | 2 | most lines wins a tie, 2 the same sheet, played again in the same room | 22 | 12 | player 1, 2 |
| 69 | 5 × 5 | 4 | the first in the list starts, played again in the same room | 20 | 17 | player 4 |
| 70 | 5 × 5 | 2 | the caller wins a tie, 2 the same sheet, played again in the same room | 20 | 10 | player 1 |
| 71 | 5 × 5 | 2 | shared win, 2 the same sheet, played again in the same room | 22 | 10 | player 2, 1 |
| 72 | 5 × 5 | 2 | most lines wins a tie, 2 the same sheet, played again in the same room | 22 | 10 | player 1, 2 |
| 73 | 5 × 5 | 4 | the first in the list starts, played again in the same room | 21 | 21 | player 1, 2, 3, 4 |
| 74 | 5 × 5 | 2 | the caller wins a tie, 2 the same sheet, played again in the same room | 22 | 12 | player 1 |
| 75 | 5 × 5 | 4 | shared win, 3 the same sheet | 20 | 19 | player 1, 3, 2 |
| 76 | 5 × 5 | 4 | most lines wins a tie, 3 the same sheet | 21 | 20 | player 1, 2, 3, 4 |
| 77 | 5 × 5 | 4 | standard | 19 | 10 | player 1 |
| 78 | 5 × 5 | 4 | the caller wins a tie, 3 the same sheet | 18 | 16 | player 2 |
| 79 | 5 × 5 | 4 | shared win, 3 the same sheet, played again in the same room | 21 | 21 | player 1, 3, 2, 4 |
| 80 | 5 × 5 | 4 | most lines wins a tie, 3 the same sheet, played again in the same room | 22 | 22 | player 1, 2, 3 |
| 81 | 5 × 5 | 4 | played again in the same room | 20 | 15 | player 2, 4 |
| 82 | 5 × 5 | 4 | the caller wins a tie, 3 the same sheet, played again in the same room | 21 | 19 | player 1 |
| 83 | 5 × 5 | 4 | shared win, 3 the same sheet, played again in the same room | 21 | 18 | player 4 |
| 84 | 5 × 5 | 4 | most lines wins a tie, 3 the same sheet, played again in the same room | 21 | 19 | player 1, 2, 3 |
| 85 | 5 × 5 | 4 | played again in the same room | 20 | 15 | player 2 |
| 86 | 5 × 5 | 4 | the caller wins a tie, 3 the same sheet, played again in the same room | 22 | 21 | player 3 |
| 87 | 5 × 5 | 4 | shared win, 3 the same sheet, played again in the same room | 21 | 20 | player 1, 3, 2, 4 |
| 88 | 5 × 5 | 4 | most lines wins a tie, 3 the same sheet, played again in the same room | 21 | 20 | player 1, 2, 3, 4 |
| 89 | 5 × 5 | 4 | played again in the same room | 20 | 16 | player 2 |
| 90 | 5 × 5 | 4 | shared win, 3 the same sheet, played again in the same room | 22 | 24 | player 1, 3, 2, 4 |
| 91 | 5 × 5 | 4 | the caller wins a tie, 3 the same sheet, played again in the same room | 22 | 25 | player 2 |
| 92 | 5 × 5 | 4 | most lines wins a tie, 3 the same sheet, played again in the same room | 21 | 21 | player 4 |
| 93 | 5 × 5 | 4 | played again in the same room | 21 | 18 | player 3, 1 |
| 94 | 5 × 5 | 4 | the caller wins a tie, 3 the same sheet, played again in the same room | 21 | 18 | player 2 |
| 95 | 5 × 5 | 6 | shared win, 2 the same sheet | 19 | 20 | player 2, 1 |
| 96 | 5 × 5 | 4 | played again in the same room | 22 | 22 | player 2, 3, 4, 1 |
| 97 | 5 × 5 | 6 | most lines wins a tie, 2 the same sheet | 21 | 25 | player 3, 6 |
| 98 | 5 × 5 | 6 | shared win, 2 the same sheet, played again in the same room | 20 | 23 | player 6 |
| 99 | 5 × 5 | 6 | the caller wins a tie, 2 the same sheet | 22 | 31 | player 6 |
| 100 | 5 × 5 | 4 | played again in the same room | 21 | 18 | player 2, 4 |
| 101 | 5 × 5 | 6 | most lines wins a tie, 2 the same sheet, played again in the same room | 21 | 27 | player 6, 1, 2 |
| 102 | 5 × 5 | 6 | the caller wins a tie, 2 the same sheet, played again in the same room | 20 | 24 | player 1 |
| 103 | 5 × 5 | 4 | played again in the same room | 20 | 16 | player 1 |
| 104 | 5 × 5 | 6 | shared win, 2 the same sheet, played again in the same room | 21 | 26 | player 3, 4 |
| 105 | 5 × 5 | 6 | most lines wins a tie, 2 the same sheet, played again in the same room | 20 | 21 | player 5 |
| 106 | 5 × 5 | 4 | played again in the same room | 20 | 18 | player 4, 1 |
| 107 | 5 × 5 | 6 | the caller wins a tie, 2 the same sheet, played again in the same room | 21 | 26 | player 5 |
| 108 | 5 × 5 | 6 | shared win, 2 the same sheet, played again in the same room | 21 | 26 | player 2, 1 |
| 109 | 5 × 5 | 6 | most lines wins a tie, 2 the same sheet, played again in the same room | 21 | 28 | player 4, 6, 1, 2 |
| 110 | 5 × 5 | 4 | played again in the same room | 21 | 18 | player 3, 4 |
| 111 | 5 × 5 | 6 | the caller wins a tie, 2 the same sheet, played again in the same room | 20 | 24 | player 1 |
| 112 | 5 × 5 | 6 | shared win, 2 the same sheet, played again in the same room | 20 | 19 | player 3 |
| 113 | 5 × 5 | 6 | most lines wins a tie, 2 the same sheet, played again in the same room | 20 | 21 | player 5 |
| 114 | 5 × 5 | 4 | played again in the same room | 21 | 16 | player 2, 3 |
| 115 | 5 × 5 | 6 | the caller wins a tie, 2 the same sheet, played again in the same room | 20 | 21 | player 3 |
| 116 | 5 × 5 | 4 | played again in the same room | 20 | 14 | player 3 |
| 117 | 5 × 5 | 4 | player 2 leaves | 20 | 12 | player 4 |
| 118 | 5 × 5 | 4 | player 1 leaves | 21 | 14 | player 2, 4 |
| 119 | 5 × 5 | 3 | player 3 leaves | 20 | 9 | player 1 |
| 120 | 5 × 5 | 4 | player 2 leaves | 20 | 10 | player 1 |
| 121 | 5 × 5 | 4 | player 1 leaves | 21 | 13 | player 2 |
| 122 | 5 × 5 | 3 | player 3 leaves | 20 | 8 | player 2 |
| 123 | 5 × 5 | 4 | player 2 leaves | 21 | 12 | player 1 |
| 124 | 5 × 5 | 2 | very short clock | 20 | 9 | player 2 |
| 125 | 5 × 5 | 4 | player 1 leaves | 20 | 12 | player 4 |
| 126 | 5 × 5 | 3 | player 3 leaves | 21 | 9 | player 2 |
| 127 | 5 × 5 | 4 | player 2 leaves | 21 | 14 | player 1 |
| 128 | 5 × 5 | 4 | player 1 leaves | 20 | 12 | player 3 |
| 129 | 5 × 5 | 3 | player 3 leaves | 21 | 9 | player 1 |
| 130 | 5 × 5 | 5 | player 2 and 3 leaves | 22 | 13 | player 1 |
| 131 | 5 × 5 | 3 | player 1 and 2 leaves | 6 | 0 | player 3 |
| 132 | 5 × 5 | 5 | very short clock | 19 | 15 | player 3 |
| 133 | 5 × 5 | 3 | player 1 and 2 leaves | 7 | 0 | player 3 |
| 134 | 5 × 5 | 3 | a connection breaks and comes back | 21 | 11 | player 1 |
| 135 | 5 × 5 | 5 | player 2 and 3 leaves | 21 | 13 | player 5 |
| 136 | 5 × 5 | 3 | player 1 and 2 leaves | 8 | 0 | player 3 |
| 137 | 5 × 5 | 3 | player 1 and 2 leaves | 8 | 0 | player 3 |
| 138 | 5 × 5 | 5 | player 2 and 3 leaves | 21 | 15 | player 4, 1, 5 |
| 139 | 5 × 5 | 3 | a connection breaks and comes back | 19 | 11 | player 2 |
| 140 | 5 × 5 | 5 | player 2 and 3 leaves | 21 | 15 | player 5, 1, 4 |
| 141 | 5 × 5 | 3 | a connection breaks and comes back | 19 | 9 | player 1 |
| 142 | 6 × 6 | 4 | player 1 leaves | 31 | 18 | player 2, 4, 3 |
| 143 | 6 × 6 | 4 | player 3 leaves | 31 | 18 | player 4, 1 |
| 144 | 5 × 5 | 2 | standard | 20 | 8 | player 1 |
| 145 | 5 × 5 | 3 | standard | 21 | 13 | player 2, 3 |
| 146 | 5 × 5 | 4 | standard | 21 | 15 | player 2 |
| 147 | 5 × 5 | 5 | standard | 21 | 22 | player 3, 4, 5 |
| 148 | 5 × 5 | 6 | standard | 20 | 21 | player 6 |
| 149 | 5 × 5 | 7 | standard | 21 | 33 | player 1, 2, 4, 7 |
| 150 | 5 × 5 | 8 | standard | 19 | 25 | player 4 |
| 151 | 5 × 5 | 4 | everybody fills in their own sheet | 19 | 15 | player 1 |
| 152 | 6 × 6 | 2 | standard | 32 | 13 | player 1, 2 |
| 153 | 6 × 6 | 3 | standard | 31 | 12 | player 2 |
| 154 | 6 × 6 | 4 | standard | 29 | 16 | player 3 |
| 155 | 6 × 6 | 5 | standard | 31 | 26 | player 1, 4 |
| 156 | 6 × 6 | 6 | standard | 31 | 29 | player 2, 6 |
| 157 | 6 × 6 | 7 | standard | 31 | 32 | player 2 |
| 158 | 6 × 6 | 8 | standard | 30 | 36 | player 3 |
| 159 | 6 × 6 | 4 | everybody fills in their own sheet | 31 | 22 | player 4 |
| 160 | 7 × 7 | 2 | standard | 43 | 14 | player 1, 2 |
| 161 | 7 × 7 | 3 | standard | 44 | 20 | player 1, 2 |
| 162 | 7 × 7 | 4 | standard | 43 | 24 | player 1 |
| 163 | 7 × 7 | 5 | standard | 43 | 27 | player 4 |
| 164 | 7 × 7 | 6 | standard | 43 | 36 | player 1, 2, 3 |
| 165 | 7 × 7 | 7 | standard | 42 | 39 | player 3 |
| 166 | 7 × 7 | 8 | standard | 43 | 46 | player 5 |
| 167 | 7 × 7 | 4 | everybody fills in their own sheet | 43 | 20 | player 4 |
| 168 | 8 × 8 | 2 | standard | 58 | 14 | player 1 |
| 169 | 8 × 8 | 3 | standard | 58 | 22 | player 2 |
| 170 | 8 × 8 | 4 | standard | 57 | 28 | player 4 |
| 171 | 8 × 8 | 5 | standard | 56 | 25 | player 2 |
| 172 | 8 × 8 | 6 | standard | 57 | 46 | player 1, 5, 6 |
| 173 | 8 × 8 | 7 | standard | 57 | 47 | player 2 |
| 174 | 8 × 8 | 8 | standard | 56 | 49 | player 7 |
| 175 | 8 × 8 | 4 | everybody fills in their own sheet | 56 | 24 | player 3 |
| 176 | 5 × 5 | 8 | standard | 20 | 29 | player 5, 8 |
| 177 | 5 × 5 | 8 | standard | 21 | 35 | player 5, 6, 7 |
| 178 | 5 × 5 | 8 | standard | 21 | 41 | player 2, 4, 5, 6, 7 |
| 179 | 5 × 5 | 8 | standard | 20 | 31 | player 1, 7 |
| 180 | 5 × 5 | 8 | standard | 20 | 32 | player 4, 5 |
| 181 | 5 × 5 | 8 | most lines wins a tie | 19 | 20 | player 4 |
| 182 | 5 × 5 | 8 | most lines wins a tie | 20 | 28 | player 2, 5 |
| 183 | 5 × 5 | 8 | most lines wins a tie | 20 | 29 | player 4, 6 |
| 184 | 5 × 5 | 8 | most lines wins a tie | 21 | 39 | player 5 |
| 185 | 5 × 5 | 8 | most lines wins a tie | 21 | 37 | player 6 |
| 186 | 5 × 5 | 8 | the caller wins a tie | 19 | 24 | player 4 |
| 187 | 5 × 5 | 8 | the caller wins a tie | 19 | 24 | player 5 |
| 188 | 5 × 5 | 8 | the caller wins a tie | 20 | 30 | player 5 |
| 189 | 5 × 5 | 8 | the caller wins a tie | 20 | 29 | player 7 |
| 190 | 5 × 5 | 8 | the caller wins a tie | 20 | 30 | player 2 |
| 191 | 6 × 6 | 4 | very short clock | 30 | 22 | player 1, 2 |
| 192 | 7 × 7 | 3 | the app closed 16 times | 42 | 18 | player 2 |
| 193 | 5 × 5 | 1 + 1 computer, medium | standard | 19 | 9 | player 2 |
| 194 | 5 × 5 | 1 + 2 computers, hard | standard | 20 | 14 | player 2, 3 |
| 195 | 5 × 5 | 1 + 3 computers, easy | standard | 20 | 14 | player 3 |
| 196 | 5 × 5 | 1 + 4 computers, medium | standard | 19 | 17 | player 4 |
| 197 | 5 × 5 | 1 + 5 computers, hard | standard | 18 | 22 | player 5 |
| 198 | 5 × 5 | 1 + 6 computers, easy | standard | 21 | 30 | player 1, 2, 4 |
| 199 | 5 × 5 | 1 + 7 computers, medium | standard | 20 | 30 | player 4, 8 |
| 200 | 5 × 5 | 1 + 3 computers, easy | the app closed 41 times | 21 | 17 | player 1, 2 |
| 201 | 5 × 5 | 1 + 3 computers, medium | the app closed 294 times | 19 | 16 | player 3 |
| 202 | 5 × 5 | 1 + 3 computers, hard | the app closed 165 times | 20 | 20 | player 2, 3, 4 |
| 203 | 6 × 6 | 1 + 1 computer, hard | standard | 28 | 7 | player 2 |
| 204 | 6 × 6 | 1 + 2 computers, easy | standard | 29 | 15 | player 1 |
| 205 | 6 × 6 | 1 + 3 computers, medium | standard | 28 | 17 | player 3 |
| 206 | 6 × 6 | 1 + 4 computers, hard | standard | 29 | 25 | player 4, 5 |
| 207 | 6 × 6 | 1 + 5 computers, easy | standard | 30 | 29 | player 2, 6 |
| 208 | 6 × 6 | 1 + 6 computers, medium | standard | 30 | 36 | player 1, 2, 6 |
| 209 | 6 × 6 | 1 + 7 computers, hard | standard | 30 | 37 | player 2, 3, 8 |
| 210 | 6 × 6 | 1 + 3 computers, easy | the app closed 481 times | 32 | 25 | player 1, 2, 3, 4 |
| 211 | 6 × 6 | 1 + 3 computers, medium | the app closed 471 times | 29 | 21 | player 2, 4 |
| 212 | 6 × 6 | 1 + 3 computers, hard | the app closed 196 times | 29 | 19 | player 2 |
| 213 | 7 × 7 | 1 + 1 computer, easy | standard | 44 | 15 | player 1, 2 |
| 214 | 7 × 7 | 1 + 2 computers, medium | standard | 41 | 16 | player 2 |
| 215 | 7 × 7 | 1 + 3 computers, hard | standard | 40 | 21 | player 2 |
| 216 | 7 × 7 | 1 + 4 computers, easy | standard | 44 | 33 | player 2, 3, 4 |
| 217 | 7 × 7 | 1 + 5 computers, medium | standard | 41 | 32 | player 4 |
| 218 | 7 × 7 | 1 + 6 computers, hard | standard | 39 | 30 | player 7 |
| 219 | 7 × 7 | 1 + 7 computers, easy | standard | 42 | 43 | player 8 |
| 220 | 7 × 7 | 1 + 3 computers, easy | the app closed 539 times | 42 | 23 | player 1, 3 |
| 221 | 7 × 7 | 1 + 3 computers, medium | the app closed 651 times | 42 | 25 | player 3, 4 |
| 222 | 7 × 7 | 1 + 3 computers, hard | the app closed 412 times | 39 | 21 | player 4 |
| 223 | 8 × 8 | 1 + 1 computer, medium | standard | 50 | 10 | player 2 |
| 224 | 8 × 8 | 1 + 2 computers, hard | standard | 53 | 20 | player 2, 3 |
| 225 | 8 × 8 | 1 + 3 computers, easy | standard | 57 | 28 | player 3 |
| 226 | 8 × 8 | 1 + 4 computers, medium | standard | 54 | 30 | player 4 |
| 227 | 8 × 8 | 1 + 5 computers, hard | standard | 55 | 39 | player 3, 6 |
| 228 | 8 × 8 | 1 + 6 computers, easy | standard | 57 | 39 | player 4 |
| 229 | 8 × 8 | 1 + 7 computers, medium | standard | 57 | 57 | player 1, 2 |
| 230 | 8 × 8 | 1 + 3 computers, easy | the app closed 423 times | 55 | 19 | player 3 |
| 231 | 8 × 8 | 1 + 3 computers, medium | the app closed 344 times | 53 | 23 | player 2 |
| 232 | 8 × 8 | 1 + 3 computers, hard | the app closed 377 times | 54 | 25 | player 3 |

### One match, number by number

Against 3 computers on Easy, 5 × 5.

| Numbers | You | Computer 1 | Computer 2 | Computer 3 |
|---|---|---|---|---|
| 1 to 4 | 1 | 20 | 18 | 21 |
| 5 to 8 | 15 | 11 | 9 | 24 |
| 9 to 12 | 5 | 23 | 4 | 14 |
| 13 to 16 | 17 | 2 | 13 | 7 |
| 17 to 20 | 25 | 3 | 8 | 16 |

Computer 2 won with the 20th number.

## The computers

| One player | Against | Wins | By chance |
|---|---|---|---|
| Medium | 1 × Easy | 94 % | 50 % |
| Hard | 1 × Medium | 63 % | 50 % |
| Hard | 1 × Easy | 98 % | 50 % |
| Medium | 3 × Easy | 51 % | 25 % |
| Hard | 3 × Medium | 34 % | 25 % |
| Hard, 8 × 8 | 1 × Medium | 59 % | 50 % |

## Issues found and fixed

| Issue | Cause | Fix | Tested again |
|---|---|---|---|
| Number slips could stay a few points above their place on Android, when a number was tapped while they hop | The hop was swapped for a fixed place in the middle of it | The hop always ends at its place | 189 looks at slips in the browser, tapped in the middle of their hop 9 times; on Android with the next build |
| Nothing else was found: no mistake in the sheets, the turns, the crosses, the lines or the winners | – | – | – |

## Remaining issues

- **The server that is online today is still version 2.0.0.** The fixes in rooms come with the new server. Against computers and on one phone they come with the next APK.
- **No iOS build,** and **not tried on real phones** or over mobile data.

## Builds

|  | Android | iOS |
|---|---|---|
| Status | **Not built yet** for version 2.1.1 (8). The newest APK is `retro-game-2.1.0.apk`. | **Blocked, not built** |
| Why, or how it was checked | No build was wanted at the end of this test. A release build made earlier the same day, before the last correction in Ace in Cards, was signed with the existing release key, installed over 2.1.0 on an Android 16 emulator, opened in half a second without a crash and reached the online server. It was not kept. | No Xcode, no CocoaPods and no signing identity on this Mac. |
