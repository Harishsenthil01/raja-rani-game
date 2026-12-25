# Cricket Cards: test report

25 December 2026, app version 2.1.1. This report is only about Cricket Cards.

| Test cases | Passed | Failed | Not run | Blocked |
|---|---|---|---|---|
| 36 | 33 | 0 | 1 | 2 |

Everything that was run passed, after the fixes below. 1 was **not run**: it needs a new build, and none was wanted now. 2 are **blocked**: they need things that aren't on this Mac. Nothing is claimed about these.

## Test cases

| # | Tested | Result | How |
|---|---|---|---|
| 1 | Choosing IPL | Passed | 48 whole matches: every card dealt was one of the 90 IPL cards, with its IPL figures |
| 2 | Choosing ODI / World Cup | Passed | 48 whole matches: every card dealt was one of the 120 ODI cards, with its ODI figures |
| 3 | IPL and ODI figures never mix | Passed | Every figure of every card in 96 matches compared with the list of its own format. A version in which some cards had the wrong format's figures was noticed at once. |
| 4 | The right players are loaded | Passed | 90 in IPL, 120 in ODI, 127 players in all; the number and name of every card compared |
| 5 | At most 150 players | Passed | The 151st is refused, also when two admins add one at the same moment |
| 6 | The figures of each format | Passed | IPL: 13, with the sixes. ODI: 12; the strike rate is printed but not played, because most cards say N/A. |
| 7 | How cards are drawn, all 210 | Passed | Every card of both formats upright and sideways: see *Card readability* |
| 8 | Shuffling and dealing | Passed | Everybody gets the same number, extra cards go to the right players or into the pot (96 deals checked) |
| 9 | The top card: only yours, and only the top one | Passed | 1,13,260 views of the table on all phones: never a card that wasn't open for that player |
| 10 | Choosing a figure | Passed | One tap plays it. 2,724 wrong tries were all refused. N/A can't be tapped. |
| 11 | Higher wins: runs, averages, wickets and so on | Passed | The referee followed 96 whole matches with 19,081 comparisons: no wrong winner |
| 12 | Lower wins: bowling average, economy rate | Passed | Part of the same comparisons; counted below |
| 13 | Best bowling: more wickets, then fewer runs | Passed | Compared as printed (6/29 beats 6/43) |
| 14 | Highest score: not out beats out | Passed | Compared as printed (113* beats 113) |
| 15 | A card with N/A | Passed | Can't be called for it, and never won with it |
| 16 | Ties | Passed | 431 ties, with all three rules a host can choose |
| 17 | Collecting: which card goes where | Passed | The order of every pile compared with the referee, card by card |
| 18 | The clock | Passed | The real clock: 40 seconds in an IPL match and 45 in an ODI match, the same on three phones (at most 5 ms apart). A tap 0.3 seconds before zero counts. |
| 19 | Time is up, whose turn is next | Passed | A random figure (called 57 times), the turn or the card is lost; the winner calls next, or it goes round the table |
| 20 | All phones show the same | Passed | 422 things compared on the screens of three phones in an IPL and an ODI match, and every message to every phone in 56 matches |
| 21 | Against computers: 1 to 7, easy, medium, hard | Passed | 24 whole matches, half of them IPL. The computers only saw their own top card. Also with *Skip to the end* once the player was out. Harder computers win more often: one against one Medium won all 600 matches against Easy, Hard 85 % (IPL) and 89 % (ODI) against Medium. |
| 22 | One phone, passed around | Passed | 16 whole matches with 2 to 8 players, half of them IPL |
| 23 | The winner, and playing again | Passed | In 94 matches one player held every card at the end. A new match in the same room is dealt afresh. |
| 24 | Somebody leaves or loses the connection | Passed | As in WWE Cards: the turn waits, nobody plays for them, then their cards go into the pot. The referee followed a player and a host who came back in time, and one who didn't, in both formats. |
| 25 | A running match keeps its figures | Passed | An admin changed a player in the middle of a match: the match went on with the old figures |
| 26 | The Information section | Passed | The sentence you gave, letter by letter, at the end of the rules and above the photo credits; complete in English, Tamil and Hindi on screens from 320 points |
| 27 | Nonsense from a phone | Passed | 27 strange values (empty, wrong kind, huge, text with odd characters) in every field of every message, from the host, a player and somebody outside, in the lobby and in the middle of a match: every one was refused with a clear sentence, nothing changed, and the match went on to its end |
| 28 | Names that are used but not there, unused imports, dead code (lint) | Passed | ESLint over the whole app and the server: nothing. There is no TypeScript in the project, so there are no type checks. |
| 29 | All automatic tests of the project | Passed | 800 of 800 pass, three times in a row (`npm test`, 39 files). In one run the referees of all five games follow 624 whole matches. |
| 30 | Nothing stays in memory after a match | Passed | In and out of the table five times: 21.4, 21.8, 21.9, 21.9 MB from the second time on, and no more elements or listeners than before |
| 31 | Nothing is drawn without need | Passed | While only the clock ticks, no card and no seat is drawn again (before: all of them, every second) |
| 32 | The list of cricketers scrolls smoothly on Android | Passed | Flung up and down for several seconds: 1 of 188 pictures late, no gaps |
| 33 | Android release APK of the final code | **Not run** | No build was wanted at the end of this test. A release build made earlier the same day, before the last correction in Ace in Cards, was signed with the existing release key, installed over 2.1.0 on an Android 16 emulator, opened in half a second without a crash and reached the online server. It was not kept. |
| 34 | Android: signing in, going through the pages, whole matches by touch | Passed | The same code built for a test server, on the Android 16 emulator, IPL and ODI. No crash. Today again: an IPL and an ODI match with 10 cards each, 16 of 16 figures that were touched were the ones that were played. |
| 35 | iOS build and a match on an iPhone | **Blocked** | Xcode, CocoaPods and an Apple Developer account are not on this Mac |
| 36 | Real phones, mobile data, headsets | **Blocked** | There was no real phone at hand: Android was tested on the emulator, everything else with browsers at phone size |

## Card readability

Every card of both formats was opened in the app, on a phone 360 points wide and on one lying sideways (740 × 360). A script read the size of every text as it is really drawn, and the contrast between its colour and what lies behind it, pixel by pixel. 4.5 to 1 is what the accessibility rules for the web (WCAG AA) ask for.

|  | Before | Now |
|---|---|---|
| Cards checked | 69 IPL and 84 ODI views | **all 210 cards, upright and sideways (420 views)** |
| Weakest contrast of any text | 1.0 to 1 (the number on a light photo) | **5.5 to 1** |
| Cards with text below 4.5 to 1 | 37 of the 45 IPL cards that were measured upright, and every ODI card with an N/A | **none** |
| Smallest text on a card, upright | 8.8 | **10.2** |
| Smallest text on a card, sideways | 5.7 | **10.1** |
| Figures, upright | 14.1 | **17.6** |
| Figures, sideways | in different places from card to card | **23.1 (ODI) and 24.7 (IPL), in the same place on every card** |
| Text that is cut off | none | **none** |
| Text on the photo | team, number, "IPL", years, World Cups | **none** |

- Sizes are in points, as the letters are really drawn, in English. In Tamil and Hindi, checked on a sample of cards, the figures have 14 points or more upright and 19 or more sideways.
- The colours of all 15 teams and 18 countries are now also checked by an automatic test.
- At the table with eight players the cards in the middle are as small as a stamp. There they show the last name, and the value as large as fits. Names there grew from 3.6–5.1 to 6.6–8 points; the winning card is always large.
- Looked at as well: the list, the winner's collection, the card on your turn upright, sideways and on a tablet, and on Android.

## Comparing the figures

Counted over all 96 matches. The referee compared the figures as they are printed on the cards ("200*", "5/32", "N/A").

**IPL**

| Figure | Wins | Compared | Ties | With an N/A on the table | Wrong winner |
|---|---|---|---|---|---|
| Matches | highest | 1,315 | 7 | 0 | 0 |
| Runs | highest | 777 | 0 | 0 | 0 |
| Highest score | highest; not out beats out | 849 | 2 | 0 | 0 |
| Batting average | highest | 886 | 1 | 0 | 0 |
| Strike rate | highest | 893 | 0 | 0 | 0 |
| Centuries | highest | 568 | 184 | 0 | 0 |
| Half-centuries | highest | 587 | 27 | 0 | 0 |
| Wickets | highest | 952 | 62 | 0 | 0 |
| Bowling average | lowest | 479 | 0 | 230 | 0 |
| Economy rate | lowest | 789 | 8 | 261 | 0 |
| Best bowling | more wickets, then fewer runs | 634 | 3 | 292 | 0 |
| Catches | highest | 595 | 8 | 0 | 0 |
| Sixes | highest | 506 | 4 | 0 | 0 |

**ODI / World Cup**

| Figure | Wins | Compared | Ties | With an N/A on the table | Wrong winner |
|---|---|---|---|---|---|
| Matches | highest | 1,256 | 2 | 0 | 0 |
| Runs | highest | 600 | 0 | 0 | 0 |
| Highest score | highest; not out beats out | 993 | 0 | 0 | 0 |
| Batting average | highest | 1,068 | 0 | 0 | 0 |
| Strike rate | highest | not played |  |  |  |
| Centuries | highest | 638 | 71 | 0 | 0 |
| Half-centuries | highest | 667 | 22 | 0 | 0 |
| Wickets | highest | 992 | 23 | 0 | 0 |
| Bowling average | lowest | 778 | 3 | 228 | 0 |
| Economy rate | lowest | 739 | 1 | 198 | 0 |
| Best bowling | more wickets, then fewer runs | 777 | 1 | 231 | 0 |
| Catches | highest | 743 | 2 | 0 | 0 |

## Round by round

**How the rounds were checked.** A program written for this test, the referee, knows the rules only as they are written for the players. It shares no code with the game. It got the cards as they were dealt and worked out every round by itself: who wins, which card goes under which pile, who calls next, who is out. Then it compared that with the piles on the server and with everything each phone was told. To see that it notices mistakes, eight rules were broken on purpose in copies of the game: it objected to all eight.

### IPL

|  | Matches | Rounds | Comparisons | Ties | Called by the clock |
|---|---|---|---|---|---|
| Over the network, everybody on their own phone | 28 | 4,205 | 4,256 | 51 | 15 |
| On one phone | 8 | 2,986 | 3,127 | 141 | 49 |
| Against computers | 12 | 2,333 | 2,447 | 114 | 0 |

**Every match over the network.** *Standard* means the rules as they are when nobody changes them: 48 cards, 45 seconds for a turn (much shorter in these tests), a random figure when the time is up, the next card and a new figure after a tie, and the winner calls next.

| # | Players | Rules | Rounds | Comparisons | Ties | Called by the clock | Winner |
|---|---|---|---|---|---|---|---|
| 1 | 2 | standard | 95 | 96 | 1 | 0 | player 1 |
| 2 | 2 | standard, played again in the same room | 232 | 234 | 2 | 0 | player 2 |
| 3 | 3 | standard | 51 | 51 | 0 | 0 | player 2 |
| 4 | 3 | standard, played again in the same room | 221 | 223 | 2 | 0 | player 3 |
| 5 | 4 | standard | 92 | 94 | 2 | 0 | player 2 |
| 6 | 4 | standard, played again in the same room | 53 | 53 | 0 | 0 | player 2 |
| 7 | 5 | standard | 76 | 76 | 0 | 0 | player 1 |
| 8 | 5 | standard, played again in the same room | 131 | 133 | 2 | 0 | player 4 |
| 9 | 6 | standard | 331 | 335 | 4 | 0 | player 5 |
| 10 | 6 | standard, played again in the same room | 441 | 444 | 3 | 0 | player 5 |
| 11 | 7 | standard | 193 | 195 | 2 | 0 | player 1 |
| 12 | 7 | standard, played again in the same room | 16 | 16 | 0 | 0 | player 2 |
| 13 | 8 | standard | 161 | 165 | 4 | 0 | player 4 |
| 14 | 8 | standard, played again in the same room | 44 | 44 | 0 | 0 | player 6 |
| 15 | 4 | 32 cards | 18 | 20 | 2 | 7 | player 2 |
| 16 | 3 | out of time: turn lost, 30 cards | 58 | 58 | 0 | 8 | player 3 |
| 17 | 5 | out of time: card lost, 40 cards | 98 | 99 | 1 | 0 | player 1 |
| 18 | 4 | tie: same stat again | 110 | 110 | 0 | 0 | player 2 |
| 19 | 6 | tie: only the tied players | 119 | 121 | 2 | 0 | player 2 |
| 20 | 3 | turn goes round the table | 709 | 722 | 13 | 0 | player 1 |
| 21 | 7 | left-over cards into the pot | 233 | 237 | 4 | 0 | player 2 |
| 22 | 4 | 12 rounds at most | 12 | 13 | 1 | 0 | most cards after the last round |
| 23 | 3 | 14 cards, open cards | 5 | 5 | 0 | 0 | player 3 |
| 24 | 5 | standard, player 3 leaves in the middle | 100 | 101 | 1 | 0 | player 2 |
| 25 | 4 | standard, player 1 leaves in the middle | 144 | 145 | 1 | 0 | player 3 |
| 26 | 4 | standard, player 2 loses the connection and comes back | 255 | 257 | 2 | 0 | player 4 |
| 27 | 3 | standard, player 1 loses the connection and comes back | 170 | 172 | 2 | 0 | player 2 |
| 28 | 4 | standard, player 3 leaves in the middle | 37 | 37 | 0 | 0 | player 2 |

**Every match on one phone and against computers**

| # | Players | Rules | Rounds | Comparisons | Ties | Called by the clock | Winner |
|---|---|---|---|---|---|---|---|
| 1 | 2 | standard | 966 | 1,012 | 46 | 0 | player 2 |
| 2 | 3 | standard | 289 | 298 | 9 | 0 | player 1 |
| 3 | 4 | standard | 246 | 255 | 9 | 0 | player 4 |
| 4 | 5 | standard | 200 | 209 | 9 | 0 | player 1 |
| 5 | 6 | standard | 354 | 367 | 13 | 0 | player 3 |
| 6 | 7 | standard | 118 | 124 | 6 | 0 | player 6 |
| 7 | 8 | standard | 667 | 706 | 39 | 0 | player 5 |
| 8 | 4 | 24 cards | 146 | 156 | 10 | 49 | player 1 |
| 9 | 1 + 1 computer, easy | standard | 370 | 386 | 16 | 0 | player 1 |
| 10 | 1 + 2 computers, medium | standard | 19 | 19 | 0 | 0 | player 3 |
| 11 | 1 + 3 computers, hard | standard | 117 | 117 | 0 | 0 | player 2 |
| 12 | 1 + 4 computers, easy | standard | 588 | 630 | 42 | 0 | player 2 |
| 13 | 1 + 5 computers, medium | standard | 64 | 66 | 2 | 0 | player 5 |
| 14 | 1 + 6 computers, hard | standard | 49 | 49 | 0 | 0 | player 4 |
| 15 | 1 + 7 computers, easy | standard | 408 | 427 | 19 | 0 | player 4 |
| 16 | 1 + 3 computers, easy | standard | 562 | 597 | 35 | 0 | player 2 |
| 17 | 1 + 3 computers, medium | standard | 44 | 44 | 0 | 0 | player 4 |
| 18 | 1 + 3 computers, hard | standard | 20 | 20 | 0 | 0 | player 2 |
| 19 | 1 + 4 computers, hard | standard | 39 | 39 | 0 | 0 | player 2 |
| 20 | 1 + 4 computers, hard | standard | 53 | 53 | 0 | 0 | player 4 |

**One match, round by round.** Three phones in a browser, 9 cards, played by tapping. "Cards afterwards" is in the order Asha · Balu · Chitra.

| Round | Whose turn | Called | The cards and their values | Wins | Cards afterwards |
|---|---|---|---|---|---|
| 1 | Chitra | Bowling average | Asha: Eoin Morgan N/A; Balu: Tilak Varma N/A; Chitra: Josh Hazlewood 23.47 | Chitra (3 cards) | 2 · 2 · 5 |
| 2 | Chitra | Sixes | Asha: Ravindra Jadeja 122; Balu: Dwayne Bravo 66; Chitra: Ross Taylor 46 | Asha (3 cards) | 4 · 1 · 4 |
| 3 | Asha | Sixes | Asha: Ishan Kishan 166; Balu: Rashid Khan 43; Chitra: Mohammad Nabi 11 | Asha (3 cards) | 6 · 0 · 3 |
| 4 | Asha | Matches | Asha: Ravindra Jadeja 267; Chitra: Josh Hazlewood 52 | Asha (2 cards) | 7 · 0 · 2 |
| 5 | Asha | Wickets | Asha: Dwayne Bravo 183; Chitra: Eoin Morgan 0 | Asha (2 cards) | 8 · 0 · 1 |
| 6 | Asha | Sixes | Asha: Ross Taylor 46; Chitra: Tilak Varma 91 | Chitra (2 cards) | 7 · 0 · 2 |
| 7 | Chitra | Strike rate | Asha: Ishan Kishan 143.54; Chitra: Tilak Varma 144.70 | Chitra (2 cards) | 6 · 0 · 3 |
| 8 | Chitra | Sixes | Asha: Rashid Khan 43; Chitra: Ross Taylor 46 | Chitra (2 cards) | 5 · 0 · 4 |
| 9 | Chitra | Batting average | Asha: Mohammad Nabi 13.43; Chitra: Tilak Varma 35.73 | Chitra (2 cards) | 4 · 0 · 5 |
| 10 | Chitra | Half-centuries | Asha: Ravindra Jadeja 5; Chitra: Ishan Kishan 23 | Chitra (2 cards) | 3 · 0 · 6 |
| 11 | Chitra | Batting average | Asha: Josh Hazlewood 19.00; Chitra: Ross Taylor 25.42 | Chitra (2 cards) | 2 · 0 · 7 |
| 12 | Chitra | Strike rate | Asha: Dwayne Bravo 129.56; Chitra: Rashid Khan 156.40 | Chitra (2 cards) | 1 · 0 · 8 |
| 13 | Chitra | Batting average | Asha: Eoin Morgan 22.66; Chitra: Tilak Varma 35.73 | Chitra (2 cards) | 0 · 0 · 9 |

**One match on Android, round by round.** The app on the Android emulator and two other players over the network, 9 cards. The Android player's 3 turns were played by touching the screen, and every touched figure was the one that was played. "Cards afterwards" is in the order Ravi · Meena · Android.

| Round | Whose turn | Called | The cards and their values | Wins | Cards afterwards |
|---|---|---|---|---|---|
| 1 | Android | Matches | Ravi: Virender Sehwag 104; Meena: Rahul Dravid 89; Android: Virat Kohli 282 | Android (3 cards) | 2 · 2 · 5 |
| 2 | Android | Centuries | Ravi: Dwayne Bravo 0; Meena: Matthew Hayden 0; Android: Ben Stokes 2 | Android (3 cards) | 1 · 1 · 7 |
| 3 | Android | Best bowling | Ravi: Shreyas Iyer N/A; Meena: Travis Head 2/30; Android: Amit Mishra 5/17 | Android (3 cards) | 0 · 0 · 9 |

### ODI / World Cup

|  | Matches | Rounds | Comparisons | Ties | Called by the clock |
|---|---|---|---|---|---|
| Over the network, everybody on their own phone | 28 | 5,201 | 5,235 | 34 | 42 |
| On one phone | 8 | 2,085 | 2,117 | 32 | 7 |
| Against computers | 12 | 1,840 | 1,899 | 59 | 0 |

**Every match over the network.** *Standard* means the rules as they are when nobody changes them: 48 cards, 45 seconds for a turn (much shorter in these tests), a random figure when the time is up, the next card and a new figure after a tie, and the winner calls next.

| # | Players | Rules | Rounds | Comparisons | Ties | Called by the clock | Winner |
|---|---|---|---|---|---|---|---|
| 1 | 2 | standard | 241 | 242 | 1 | 0 | player 2 |
| 2 | 2 | standard, played again in the same room | 120 | 120 | 0 | 0 | player 1 |
| 3 | 3 | standard | 169 | 170 | 1 | 0 | player 3 |
| 4 | 3 | standard, played again in the same room | 178 | 180 | 2 | 0 | player 2 |
| 5 | 4 | standard | 97 | 98 | 1 | 0 | player 2 |
| 6 | 4 | standard, played again in the same room | 298 | 298 | 0 | 0 | player 4 |
| 7 | 5 | standard | 289 | 291 | 2 | 0 | player 2 |
| 8 | 5 | standard, played again in the same room | 338 | 338 | 0 | 0 | player 5 |
| 9 | 6 | standard | 277 | 278 | 1 | 0 | player 2 |
| 10 | 6 | standard, played again in the same room | 44 | 44 | 0 | 0 | player 1 |
| 11 | 7 | standard | 171 | 172 | 1 | 0 | player 4 |
| 12 | 7 | standard, played again in the same room | 116 | 119 | 3 | 0 | player 6 |
| 13 | 8 | standard | 381 | 384 | 3 | 0 | player 7 |
| 14 | 8 | standard, played again in the same room | 126 | 127 | 1 | 0 | player 1 |
| 15 | 4 | 32 cards | 25 | 25 | 0 | 9 | player 1 |
| 16 | 3 | out of time: turn lost, 30 cards | 337 | 338 | 1 | 33 | player 3 |
| 17 | 5 | out of time: card lost, 40 cards | 161 | 164 | 3 | 0 | player 5 |
| 18 | 4 | tie: same stat again | 74 | 75 | 1 | 0 | player 1 |
| 19 | 6 | tie: only the tied players | 229 | 231 | 2 | 0 | player 3 |
| 20 | 3 | turn goes round the table | 519 | 522 | 3 | 0 | player 2 |
| 21 | 7 | left-over cards into the pot | 183 | 185 | 2 | 0 | player 2 |
| 22 | 4 | 12 rounds at most | 12 | 12 | 0 | 0 | most cards after the last round |
| 23 | 3 | 14 cards, open cards | 20 | 20 | 0 | 0 | player 1 |
| 24 | 5 | standard, player 3 leaves in the middle | 327 | 330 | 3 | 0 | player 2 |
| 25 | 4 | standard, player 1 leaves in the middle | 12 | 12 | 0 | 0 | player 2 |
| 26 | 4 | standard, player 2 loses the connection and comes back | 279 | 280 | 1 | 0 | player 4 |
| 27 | 3 | standard, player 1 loses the connection and comes back | 89 | 89 | 0 | 0 | player 3 |
| 28 | 4 | standard, player 3 leaves in the middle | 89 | 91 | 2 | 0 | player 1 |

**Every match on one phone and against computers**

| # | Players | Rules | Rounds | Comparisons | Ties | Called by the clock | Winner |
|---|---|---|---|---|---|---|---|
| 1 | 2 | standard | 255 | 258 | 3 | 0 | player 1 |
| 2 | 3 | standard | 246 | 249 | 3 | 0 | player 3 |
| 3 | 4 | standard | 411 | 415 | 4 | 0 | player 2 |
| 4 | 5 | standard | 74 | 75 | 1 | 0 | player 3 |
| 5 | 6 | standard | 108 | 110 | 2 | 0 | player 3 |
| 6 | 7 | standard | 421 | 430 | 9 | 0 | player 1 |
| 7 | 8 | standard | 547 | 557 | 10 | 0 | player 5 |
| 8 | 4 | 24 cards | 23 | 23 | 0 | 7 | player 4 |
| 9 | 1 + 1 computer, easy | standard | 193 | 200 | 7 | 0 | player 1 |
| 10 | 1 + 2 computers, medium | standard | 67 | 67 | 0 | 0 | player 3 |
| 11 | 1 + 3 computers, hard | standard | 28 | 28 | 0 | 0 | player 2 |
| 12 | 1 + 4 computers, easy | standard | 698 | 720 | 22 | 0 | player 1 |
| 13 | 1 + 5 computers, medium | standard | 78 | 79 | 1 | 0 | player 4 |
| 14 | 1 + 6 computers, hard | standard | 72 | 72 | 0 | 0 | player 6 |
| 15 | 1 + 7 computers, easy | standard | 465 | 492 | 27 | 0 | player 5 |
| 16 | 1 + 3 computers, easy | standard | 69 | 71 | 2 | 0 | player 4 |
| 17 | 1 + 3 computers, medium | standard | 24 | 24 | 0 | 0 | player 3 |
| 18 | 1 + 3 computers, hard | standard | 48 | 48 | 0 | 0 | player 4 |
| 19 | 1 + 4 computers, hard | standard | 45 | 45 | 0 | 0 | player 5 |
| 20 | 1 + 4 computers, hard | standard | 53 | 53 | 0 | 0 | player 3 |

**One match, round by round.** Three phones in a browser, 9 cards, played by tapping. "Cards afterwards" is in the order Asha · Balu · Chitra.

| Round | Whose turn | Called | The cards and their values | Wins | Cards afterwards |
|---|---|---|---|---|---|
| 1 | Balu | Wickets | Asha: Michael Clarke 57; Balu: Javagal Srinath 315; Chitra: Rishabh Pant 0 | Balu (3 cards) | 2 · 5 · 2 |
| 2 | Balu | Highest score | Asha: Sunil Narine 36; Balu: Shane Watson 185*; Chitra: Matthew Hayden 181* | Balu (3 cards) | 1 · 7 · 1 |
| 3 | Balu | Runs | Asha: Kagiso Rabada 401; Balu: Sanath Jayasuriya 13,430; Chitra: Mohammed Siraj 71 | Balu (3 cards) | 0 · 9 · 0 |

**One match on Android, round by round.** The app on the Android emulator and two other players over the network, 9 cards. The Android player's only turn was played by touching the screen, and the touched figure was the one that was played. "Cards afterwards" is in the order Ravi · Meena · Android.

| Round | Whose turn | Called | The cards and their values | Wins | Cards afterwards |
|---|---|---|---|---|---|
| 1 | Meena | Best bowling | Ravi: Graeme Smith 3/30; Meena: Javagal Srinath 5/23; Android: Allan Donald 6/23 | Android (3 cards) | 2 · 2 · 5 |
| 2 | Android | Matches | Ravi: Trent Boult 114; Meena: Steve Waugh 325; Android: Hardik Pandya 94 | Meena (3 cards) | 1 · 4 · 4 |
| 3 | Meena | Economy rate | Ravi: Shoaib Akhtar 4.77; Meena: Harbhajan Singh 4.31; Android: Andre Russell 5.84 | Meena (3 cards) | 0 · 6 · 3 |
| 4 | Meena | Highest score | Meena: Steve Waugh 120*; Android: Allan Donald 13 | Meena (2 cards) | 0 · 7 · 2 |
| 5 | Meena | Wickets | Meena: Hardik Pandya 91; Android: Graeme Smith 18 | Meena (2 cards) | 0 · 8 · 1 |
| 6 | Meena | Centuries | Meena: Trent Boult 0; Android: Javagal Srinath 0 | Meena (2 cards; a tie, and nobody else has a card left) | 0 · 9 · 0 |

## Issues found and fixed

No mistake was found in the rules, the dealing or the comparing, and IPL and ODI figures never mixed. These were found around them:

| Issue | Cause | Fix | Tested again |
|---|---|---|---|
| Text on the cards was hard to read | Team, number, years and World Cups were printed on the photo; some letters were tiny; some names were in a light team colour on white | Nothing is written on the photo any more: a solid bar over it, the name, role and years on plain strips under it, larger letters, darker colours | All 420 views measured again, and looked at |
| Sideways, the same figure was in another place on some cards | Each card was laid out for its own numbers | All cards of a format are laid out for the longest numbers | All 210 cards sideways |
| A room asked for a card set with an impossible number got "Something went wrong" | The number went to the database as it was | It is "not found" now | 27 strange values in every field |
| Somebody who tapped just too late twice in a row counted as gone, and the whole table waited for them | Only a tap that counted was taken as a sign that the player is there | Any tap is | New test; all matches repeated |
| The whole table was drawn again every second | The clock is part of the table | Cards and seats are only drawn when they change | Counted: 0 instead of 13 figures and 4 seats a second |

## Remaining issues

- **The server that is online today is still version 2.0.0.** It doesn't know Cricket Cards yet: rooms with friends show "Online rooms aren't on yet" until the new server is put online. One phone and computers work without it.
- **No iOS build.** It needs Xcode, CocoaPods and an Apple Developer account (or an Expo account for building in the cloud).
- **Not tried on real phones,** and not over mobile data.
- **Long matches.** With all 48 cards it takes a while until one player has every card: 161 rounds in the median of these tests, 966 in the longest. At 10 to 15 seconds for a round, 161 rounds are about 25 to 40 minutes. That is the rule as it was asked for. For a shorter match the host can choose fewer cards or a limit of rounds.
- **The ODI strike rate** is N/A on most cards, because no free source has it. It is played as soon as at least half of the cards have one.

## Builds

|  | Android | iOS |
|---|---|---|
| Status | **Not built yet** for version 2.1.1 (8). The newest APK is `retro-game-2.1.0.apk`. | **Blocked, not built** |
| Why, or how it was checked | No build was wanted at the end of this test. A release build made earlier the same day, before the last correction in Ace in Cards, was signed with the existing release key, installed over 2.1.0 on an Android 16 emulator, opened in half a second without a crash and reached the online server. It was not kept. | No Xcode, no CocoaPods and no signing identity on this Mac. The JavaScript part for iOS and the iOS project files were generated without errors; that is not a build. |
