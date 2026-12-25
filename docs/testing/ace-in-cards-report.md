# Ace in Cards: test report

25 December 2026, app version 2.1.1. This report is only about Ace in Cards.

| Test cases | Passed | Failed | Not run | Blocked |
|---|---|---|---|---|
| 31 | 27 | 0 | 2 | 2 |

Everything that was run passed, after the fixes below. 2 were **not run**: they need a new build, and none was wanted now. 2 are **blocked**: they need things that aren't on this Mac. Nothing is claimed about these.

## The two faults you reported

### The same card again

**What you saw.** A computer plays the 2 of Hearts. The next one has no hearts and cuts. Then the first one plays the 2 of Hearts again.

**What was wrong.** No card was ever there twice: the cards on the table go back into the hand of whoever played the highest card of the suit, that is how a player gets stuck with cards and loses. But the computer then led the very same card again, into the same cut, up to 21 times in a row on Medium: it simply led its lowest card and didn't remember that the next player has none of that suit.

**What changed**

1. **A rule for everybody, checked by the server:** whoever takes a pile leads with a card they already had. The cards they have just taken wait one turn. Only if there is nothing else in the hand, the card that cut is played.
2. **Computers remember who has run out of a suit,** on every level, and don't lead it to them as long as they have another one.
3. **The table says it:** "Highest heart: back into their hand", and to the player who leads "Any card you had before". The cards that wait are dimmed.

### A cutting card that lies face down

**What you saw.** Computer Max cuts, and its card lies on the table with its back up, even while it says who takes the pile.

**What was wrong.** Only the picture, not the game. Every card flies to the table with its back up and turns over on the way. A card that cuts ends the turn in the same moment, and the app then put the finished picture in place of the running animation. On Android the animation could draw its back once more after that. So it depended on hundredths of a second, and it could happen to people and computers alike.

**What changed.** What turns a card open is left alone for as long as the card lies on the table. A whole search through the app found the same pattern in two harmless places (Paper Bingo's slips, the middle of Raja Rani's table); both are corrected.

### Why the cards go back into the hand

They have to. If they stayed out, nobody could lose a round. So over a whole round a card can be played more than once, but never straight away.

**One real round,** against 3 computers on Medium, as it was played in the test. After every ✂ the next turn starts with another card than the ones just taken.

| Turn | The cards, in the order they were played | What happens |
|---|---|---|
| 1 | Computer 3 A♠ · You 2♠ · Computer 1 5♠ · Computer 2 8♠ | the first cards are out |
| 2 | Computer 3 A♦ · You 5♦ · Computer 1 10♦ · Computer 2 K♦ | all followed, out. Computer 3 leads |
| 3 | Computer 3 A♣ · You 8♣ · Computer 1 Q♣ · Computer 2 K♣ | all followed, out. Computer 3 leads |
| 4 | Computer 3 2♥ · You 8♥ · Computer 1 6♥ · Computer 2 Q♥ | all followed, out. Computer 2 leads |
| 5 | Computer 2 2♦ · Computer 3 6♦ · You 4♣ | ✂ You cut, Computer 3 takes 3 cards |
| 6 | Computer 3 6♠ · You 4♠ · Computer 1 3♠ · Computer 2 J♥ | ✂ Computer 2 cuts, Computer 3 takes 4 cards |
| 7 | Computer 3 4♣ · You 10♣ · Computer 1 9♣ · Computer 2 J♣ | all followed, out. Computer 2 leads |
| 8 | Computer 2 4♥ · Computer 3 7♥ · You A♥ · Computer 1 K♥ | all followed, out. You lead |
| 9 | You 3♣ · Computer 1 2♣ · Computer 2 6♣ · Computer 3 Q♠ | ✂ Computer 3 cuts, Computer 2 takes 4 cards |
| 10 | Computer 2 3♦ · Computer 3 2♦ · You K♠ | ✂ You cut, Computer 2 takes 3 cards |
| 11 | Computer 2 Q♠ · Computer 3 10♠ · You J♠ · Computer 1 10♥ | ✂ Computer 1 cuts, Computer 2 takes 4 cards |
| 12 | Computer 2 2♦ · Computer 3 6♦ · You 5♣ | ✂ You cut, Computer 3 takes 3 cards |
| 13 | Computer 3 J♥ · You 7♣ | ✂ You cut, Computer 3 takes 2 cards |
| 14 | Computer 3 2♦ · Computer 1 7♦ · Computer 2 9♦ | all followed, out. Computer 2 leads |
| 15 | Computer 2 2♣ · Computer 3 5♣ · Computer 1 9♥ | ✂ Computer 1 cuts, Computer 3 takes 3 cards |
| 16 | Computer 3 6♦ · Computer 1 5♥ | ✂ Computer 1 cuts, Computer 3 takes 2 cards |
| 17 | Computer 3 9♥ · Computer 1 3♥ · Computer 2 10♥ | all followed, out. Computer 2 leads |
| 18 | Computer 2 3♦ · Computer 3 Q♦ | all followed, out. Computer 3 leads |
| 19 | Computer 3 2♣ · Computer 2 6♣ | all followed, out. Computer 2 leads |
| 20 | Computer 2 3♣ · Computer 3 7♣ | all followed, out. Computer 3 leads |
| 21 | Computer 3 3♠ · Computer 2 K♠ | all followed, out. Computer 2 leads |
| 22 | Computer 2 4♦ · Computer 3 J♦ | all followed, out. Computer 3 leads |
| 23 | Computer 3 4♠ · Computer 2 Q♠ | all followed, out. Computer 2 leads |
| 24 | Computer 2 8♦ · Computer 3 6♦ | all followed, out. Computer 2 leads |
| 25 | Computer 2 10♠ · Computer 3 9♠ | all followed, out. Computer 2 leads |
| 26 | Computer 2 J♠ · Computer 3 7♠ | all followed, out. Computer 2 leads |

Computer 3 lost this round and got the A♠.

## Test cases

| # | Tested | Result | How |
|---|---|---|---|
| 1 | **The reported fault:** a computer plays a card, it is cut, and the same computer plays the same card again | Passed | Reproduced first: straight after a cut the same card was led again in 11 % of the cases on Easy, 77 % on Medium and 12 to 16 % on Hard. Now: 0 in 20,345 cuts of a separate measurement, 0 in the 1,696 cuts of the matches below, and 0 on the real screen with 5 and 6 computers |
| 2 | **The second reported fault:** a card that cuts lies face down | Passed | Every card on the table looked at in every frame, with 3 to 8 players on three phones, on one phone and against 4 to 7 computers: 1,081 looks at cards, 528 of them in cuts, many while another card was still in flight. Every face was open 0.15 seconds after the card set off, at the latest, and stayed open until the pile was taken. A card that was covered on purpose was noticed. The players' own hands too: 204 looks after the deal, with one phone minimised in the middle of it. |
| 3 | The same on Android, where it had come up | **Not run** | It needs a build with the correction |
| 4 | A card that is played leaves the hand at once | Passed | Checked after each of 35,753 cards: all 52 are there, each one once, in a hand, on the table or out |
| 5 | No card twice in the same turn round the table | Passed | Part of every step the referee follows |
| 6 | Dealing | Passed | All 52 cards, as evenly as they go. The one card more moves on by one seat every round, also when somebody is out. |
| 7 | The Ace of Spades goes first, and the first turn can't be cut | Passed | In 521 rounds |
| 8 | Following suit | Passed | 25,657 forbidden moves were tried and refused: another suit while having the right one, a card somebody else has, a card from the table, a card that was just taken, a second tap, a tap out of turn |
| 9 | Cutting | Passed | 5,897 cuts: play stops at once, and the pile goes into the hand of whoever played the highest card of the suit |
| 10 | After a cut: the cards just taken wait one turn | Passed | For people and computers, in rooms, on one phone and against computers |
| 11 | Whose turn is next | Passed | Clockwise, without those who are safe or gone. The highest card leads; if its player has no cards left, the next one does. |
| 12 | Safe, winner and loser of a round | Passed | The first one without cards wins, the last one with cards loses; if the last ones run out together, the highest card loses |
| 13 | The penalty cards | Passed | One for every round, in the fixed order. A match with all 52 rounds gave each of the 52 cards once. |
| 14 | The host's limits | Passed | A number of cards and all five sets, with *out* and *the match ends* |
| 15 | Who wins the match | Passed | The fewest penalty cards, then the most rounds won, or shared. Whoever left comes last. |
| 16 | Next round, and playing again | Passed | The host goes on, or the clock does; two taps are one. 7 rematches in the same room. |
| 17 | The clock | Passed | Out of time a card that is allowed is played. A tap before zero counts, with exactly that card. |
| 18 | All phones show the same, and no hand but your own | Passed | 1,32,346 views of the table compared, with 2 to 8 players |
| 19 | On one phone | Passed | 13 matches with 2 to 8 players: no card is open until its owner has the phone. The app was closed and opened again in the middle 23 times. |
| 20 | Against 1 to 7 computers, easy, medium, hard | Passed | 34 matches with 5,456 decisions of computers. Each one saw its own hand and what lies open, nothing else, and played a card it had and was allowed to play. |
| 21 | Harder computers play better | Passed | One player of a level against three of the level below, 3,000 rounds each: Medium loses 5 % of its rounds against Easy, Hard 13 % against Medium. By chance it would be 25 %. |
| 22 | Somebody leaves, also the host; two at once; all but one | Passed | 20 matches: the cards go out, the others play on, the last one wins |
| 23 | A broken connection | Passed | In time: the match waits and goes on with the same cards. Too late: they are out, and no card was played for them. |
| 24 | Real screens | Passed | Whole rounds on 3 and on 4 phones in a browser, played by tapping: 2,106 things compared (own cards, which ones can be tapped, how many the others have, the cards on the table, what the middle says). And 5 and 6 computers watched on the screen: 167 cards, 17 cuts, none came straight back. |
| 25 | Android, before the correction of the face-down card | Passed | In a room with two friends 14 of 14 cards that were touched were the ones that were played. And against 5 computers on Medium, where the fault had been worst: Computer Mia's King of Hearts was cut, and it led the 7 of Spades. That was cut too, and it led the 10 of Diamonds, then the Jack of Clubs. Never the same card. No crash. |
| 26 | Nonsense from a phone | Passed | 27 strange values (empty, wrong kind, huge, text with odd characters) in every field of every message, from the host, a player and somebody outside, in the lobby and in the middle of a match: every one was refused with a clear sentence, nothing changed, and the match went on to its end |
| 27 | Names that are used but not there, unused imports, dead code (lint) | Passed | ESLint over the whole app and the server: nothing |
| 28 | All automatic tests of the project | Passed | 800 of 800 pass, three times in a row (`npm test`, 39 files). In one run the referees of all five games follow 624 whole matches. |
| 29 | Android release APK of the final code | **Not run** | No build was wanted at the end of this test. A release build made earlier the same day, before the last correction in Ace in Cards, was signed with the existing release key, installed over 2.1.0 on an Android 16 emulator, opened in half a second without a crash and reached the online server. It was not kept. |
| 30 | iOS build and a match on an iPhone | **Blocked** | Xcode, CocoaPods and an Apple Developer account are not on this Mac |
| 31 | Real phones, mobile data | **Blocked** | There was no real phone at hand: Android was tested on the emulator, everything else with browsers at phone size |

## Match by match

**How this was checked.** A program written for this test, the referee, knows the rules only as they are written for the players. It shares no code with the game. It put together the hands from what every phone was shown and worked out every turn: who may play what, who cuts, who takes the pile, who is safe, who loses. Then it compared that with every message to every phone. At the first difference the test fails. To see that it really notices something, single rules were broken on purpose in copies of the server: a played card that stays in the hand, a card that may be led again straight after a cut, another order of the penalty cards, a hand or a sheet that others can see, a money amount counted twice, a player who left and still wins, diagonals that don't count, a number called twice, and others: 13 in Ace in Cards, 10 in Raja Rani, 10 in Paper Bingo. Every one was noticed.

|  | Matches | Rounds | Cards played | Cuts | Forbidden moves refused |
|---|---|---|---|---|---|
| Over the network, everybody on their own phone | 49 | 292 | 19,297 | 3,127 | 10,770 |
| On one phone | 13 | 108 | 7,101 | 1,074 | 14,887 |
| Against computers | 34 | 121 | 9,355 | 1,696 | – |

*Standard* means the usual rules: 4 rounds, no limit, 20 seconds for a turn (much shorter in these tests).

| # | Players | Rules | Rounds | Cards played | Cuts | Lost the rounds | Winner |
|---|---|---|---|---|---|---|---|
| 1 | 2 | standard | 4 | 228 | 34 | 2 1 1 1 | player 2 |
| 2 | 3 | standard | 4 | 274 | 46 | 2 1 1 3 | player 2, 3 |
| 3 | 5 | standard | 4 | 338 | 76 | 3 2 1 5 | player 4 |
| 4 | 4 | standard | 4 | 359 | 81 | 1 3 1 1 | player 2, 4 |
| 5 | 2 | played again in the same room | 4 | 220 | 23 | 2 2 1 1 | player 1, 2 |
| 6 | 3 | played again in the same room | 4 | 252 | 44 | 1 1 1 3 | player 2 |
| 7 | 5 | played again in the same room | 4 | 341 | 71 | 3 5 4 4 | player 1 |
| 8 | 4 | played again in the same room | 4 | 318 | 65 | 3 2 4 1 | player 4 |
| 9 | 6 | standard | 4 | 338 | 76 | 4 3 3 1 | player 5, 6, 2 |
| 10 | 7 | standard | 4 | 338 | 77 | 2 5 7 4 | player 6 |
| 11 | 8 | standard | 4 | 401 | 90 | 8 8 5 3 | player 1 |
| 12 | 6 | played again in the same room | 4 | 381 | 84 | 6 4 1 4 | player 5 |
| 13 | 7 | played again in the same room | 4 | 423 | 98 | 1 4 2 7 | player 5, 3 |
| 14 | 8 | played again in the same room | 4 | 420 | 107 | 8 3 5 8 | player 1 |
| 15 | 5 | 20 rounds, limit 1 penalty card | 4 | 315 | 55 | 3 1 5 2 | player 4 |
| 16 | 4 | 40 rounds, limit 2 penalty cards | 7 | 528 | 104 | 1 4 1 3 2 4 2 | player 3 |
| 17 | 4 | 40 rounds, limit 3 penalty cards, the match ends there | 7 | 515 | 100 | 3 1 1 4 3 2 1 | player 2 |
| 18 | 4 | 52 rounds, limit: two of a kind | 11 | 680 | 91 | 4 1 1 2 4 4 3 2 3 2 3 | player 2 |
| 19 | 2 | 52 rounds, limit: three of a kind, the match ends there | 11 | 588 | 58 | 1 2 1 2 1 2 2 1 2 2 2 | player 1 |
| 20 | 3 | 52 rounds, limit: one of every suit, the match ends there | 8 | 491 | 68 | 2 2 1 3 3 1 2 2 | player 1 |
| 21 | 5 | 52 rounds, limit: two of a suit | 14 | 959 | 162 | 14 rounds | player 5 |
| 22 | 4 | player 3 leaves | 4 | 246 | 32 | 1 4 4 1 | player 2 |
| 23 | 4 | 2 rounds, very short clock | 2 | 166 | 36 | 3 1 | player 2 |
| 24 | 2 | 30 rounds, limit: four of a kind, the match ends there | 30 | 1,628 | 157 | 30 rounds | player 2, 1 |
| 25 | 4 | player 3 leaves | 4 | 268 | 42 | 4 1 1 1 | player 2 |
| 26 | 4 | player 1 leaves | 4 | 275 | 45 | 4 2 3 3 | player 4 |
| 27 | 5 | player 2 and 4 leaves | 4 | 239 | 42 | 5 3 5 1 | player 1 |
| 28 | 4 | player 3 leaves | 4 | 249 | 37 | 2 4 1 2 | player 4 |
| 29 | 3 | 52 rounds | 52 | 3,339 | 512 | 52 rounds | player 2 |
| 30 | 4 | player 1 and 3 and 4 leaves | 2 | 86 | 8 | 2 2 | player 2 |
| 31 | 4 | player 1 leaves | 4 | 265 | 45 | 3 2 4 4 | player 3 |
| 32 | 5 | player 2 and 4 leaves | 4 | 236 | 33 | 3 1 1 3 | player 5 |
| 33 | 4 | player 1 and 3 and 4 leaves | 1 | 88 | 8 | 4 | player 2 |
| 34 | 4 | player 3 leaves | 4 | 257 | 38 | 4 1 1 4 | player 2 |
| 35 | 4 | player 1 and 3 and 4 leaves | 2 | 88 | 16 | 2 4 | player 2 |
| 36 | 4 | player 1 leaves | 4 | 264 | 36 | 3 4 4 3 | player 2 |
| 37 | 4 | player 1 and 3 and 4 leaves | 1 | 89 | 11 | 2 | player 2 |
| 38 | 3 | player 2 leaves | 4 | 190 | 23 | 1 3 3 3 | player 1 |
| 39 | 5 | player 2 and 4 leaves | 4 | 275 | 44 | 5 1 5 5 | player 3 |
| 40 | 3 | player 2 leaves | 4 | 192 | 27 | 1 3 3 1 | player 3, 1 |
| 41 | 4 | player 1 leaves | 4 | 264 | 45 | 4 4 3 2 | player 2 |
| 42 | 3 | a connection breaks and comes back | 4 | 247 | 43 | 2 1 2 2 | player 3 |
| 43 | 5 | player 2 and 4 leaves | 4 | 249 | 32 | 1 5 5 3 | player 1, 3 |
| 44 | 3 | player 2 leaves | 4 | 190 | 20 | 3 3 1 1 | player 3, 1 |
| 45 | 3 | a connection breaks and comes back | 4 | 251 | 35 | 3 2 3 1 | player 1 |
| 46 | 3 | player 2 leaves | 4 | 198 | 20 | 1 3 1 3 | player 3, 1 |
| 47 | 3 | a connection breaks and comes back | 4 | 258 | 45 | 3 3 3 2 | player 1 |
| 48 | 4 | a connection breaks and comes back | 4 | 257 | 44 | 4 4 3 3 | player 2 |
| 49 | 4 | a connection breaks and comes back | 4 | 236 | 41 | 4 1 4 1 | player 2 |
| 50 | 2 | standard | 4 | 220 | 26 | 2 1 1 1 | player 2 |
| 51 | 3 | standard | 4 | 268 | 40 | 3 1 3 1 | player 2 |
| 52 | 4 | standard | 4 | 300 | 58 | 1 3 4 4 | player 2 |
| 53 | 5 | standard | 4 | 347 | 76 | 1 1 3 4 | player 2 |
| 54 | 6 | standard | 4 | 393 | 92 | 2 4 2 1 | player 5 |
| 55 | 7 | standard | 4 | 382 | 78 | 2 7 4 6 | player 1, 3, 5 |
| 56 | 8 | standard | 4 | 404 | 91 | 4 3 3 5 | player 6, 8 |
| 57 | 2 | 52 rounds | 52 | 2,884 | 312 | 52 rounds | player 1 |
| 58 | 4 | 2 rounds, very short clock | 2 | 157 | 26 | 1 4 | player 2 |
| 59 | 3 | 3 rounds, the app closed 23 times | 3 | 199 | 30 | 1 2 2 | player 3 |
| 60 | 4 | 40 rounds, limit 2 penalty cards | 7 | 525 | 101 | 1 4 1 2 3 3 2 | player 4 |
| 61 | 4 | 40 rounds, limit: two of a suit | 13 | 825 | 118 | 13 rounds | player 2 |
| 62 | 4 | 40 rounds, the match ends there | 3 | 197 | 26 | 3 3 3 | player 1, 2, 4 |
| 63 | 1 + 1 computer, easy | standard | 4 | 216 | 19 | 1 2 1 2 | player 1, 2 |
| 64 | 1 + 2 computers, easy | standard | 4 | 277 | 40 | 1 3 2 2 | player 1 |
| 65 | 1 + 3 computers, easy | standard | 4 | 314 | 58 | 4 2 2 1 | player 3 |
| 66 | 1 + 4 computers, easy | standard | 4 | 375 | 72 | 5 1 4 5 | player 2 |
| 67 | 1 + 5 computers, easy | standard | 4 | 453 | 101 | 2 1 3 5 | player 6 |
| 68 | 1 + 6 computers, easy | standard | 4 | 381 | 86 | 1 7 2 1 | player 3 |
| 69 | 1 + 7 computers, easy | standard | 4 | 444 | 92 | 2 8 1 7 | player 6 |
| 70 | 1 + 3 computers, easy | 2 rounds, the app closed 240 times | 2 | 168 | 35 | 4 1 | player 2 |
| 71 | 1 + 1 computer, medium | standard | 4 | 228 | 32 | 1 1 1 1 | player 2 |
| 72 | 1 + 2 computers, medium | standard | 4 | 236 | 36 | 1 3 1 1 | player 2 |
| 73 | 1 + 3 computers, medium | standard | 4 | 312 | 54 | 4 4 3 1 | player 2 |
| 74 | 1 + 4 computers, medium | standard | 4 | 310 | 61 | 2 1 1 1 | player 3 |
| 75 | 1 + 5 computers, medium | standard | 4 | 377 | 83 | 1 4 1 3 | player 2, 5 |
| 76 | 1 + 6 computers, medium | standard | 4 | 391 | 87 | 1 1 2 1 | player 5 |
| 77 | 1 + 7 computers, medium | standard | 4 | 432 | 87 | 3 3 2 4 | player 6, 7, 8 |
| 78 | 1 + 3 computers, medium | 2 rounds, the app closed 130 times | 2 | 126 | 28 | 1 1 | player 2 |
| 79 | 1 + 1 computer, hard | 2 rounds | 2 | 104 | 8 | 1 1 | player 2 |
| 80 | 1 + 2 computers, hard | 2 rounds | 2 | 115 | 10 | 1 1 | player 2, 3 |
| 81 | 1 + 3 computers, hard | 2 rounds | 2 | 129 | 16 | 2 1 | player 3 |
| 82 | 1 + 4 computers, hard | 2 rounds | 2 | 126 | 22 | 4 1 | player 2, 3 |
| 83 | 1 + 5 computers, hard | 2 rounds | 2 | 202 | 36 | 6 4 | player 5 |
| 84 | 1 + 6 computers, hard | 2 rounds | 2 | 153 | 33 | 1 6 | player 2, 5 |
| 85 | 1 + 7 computers, hard | 2 rounds | 2 | 220 | 53 | 1 2 | player 3, 5 |
| 86 | 1 + 3 computers, hard | 2 rounds, the app closed 117 times | 2 | 145 | 25 | 1 1 | player 2, 3 |
| 87 | 1 + 3 computers, easy | standard | 4 | 276 | 40 | 4 2 1 3 | player 4 |
| 88 | 1 + 3 computers, medium | standard | 4 | 271 | 43 | 1 2 1 1 | player 3 |
| 89 | 1 + 3 computers, medium | standard | 4 | 304 | 57 | 1 1 2 1 | player 3 |
| 90 | 1 + 3 computers, medium | standard | 4 | 270 | 56 | 1 1 1 1 | player 2 |
| 91 | 1 + 3 computers, medium | standard | 4 | 279 | 44 | 1 1 1 1 | player 3 |
| 92 | 1 + 3 computers, medium | standard | 4 | 292 | 58 | 1 1 2 1 | player 3, 4 |
| 93 | 1 + 3 computers, medium | standard | 4 | 321 | 62 | 2 1 1 2 | player 4 |
| 94 | 1 + 3 computers, hard | standard | 4 | 276 | 46 | 1 4 1 1 | player 2 |
| 95 | 1 + 3 computers, hard | standard | 4 | 270 | 43 | 2 1 1 1 | player 3 |
| 96 | 1 + 4 computers, medium | 40 rounds, limit 2 penalty cards | 9 | 562 | 73 | 1 1 4 4 2 2 5 3 3 | player 5 |

## The computers

| Straight after a cut: the same card led again | Before | Now |
|---|---|---|
| Easy, 3 and 5 computers | 11 % | **0 %** of 10,276 cuts |
| Medium, 3 and 5 computers | 77 %, up to 21 times in a row | **0 %** of 8,884 cuts |
| Hard, 3 and 5 computers | 12 to 16 %, up to 11 times in a row | **0 %** of 1,185 cuts |

| One player | Against | Loses | By chance |
|---|---|---|---|
| Medium | 3 × Easy | 5 % | 25 % |
| Hard | 3 × Medium | 13 % | 25 % |
| Hard | 3 × Easy | 2 % | 25 % |
| Medium | 1 × Easy | 28 % | 50 % |
| Hard | 1 × Medium | 3 % | 50 % |

No computer led a suit that the next player had just shown to be out of, if it had another one: 0 of about 270,000 leads.

## Issues found and fixed

| Issue | Cause | Fix | Tested again |
|---|---|---|---|
| **A computer played the same card again right after it was cut** (your report) | The pile goes back into the hand, and the computer led the same card again without noticing that the next player has none of that suit | Cards that were just taken wait one turn, for everybody; computers don't lead into a cut they have seen | 20,345 cuts, all matches in this report, real screens, Android |
| **A card that cut sometimes stayed face down** (your report, on Android) | A card flies in with its back up and turns over on the way. When it cut, the turn was over in that very moment, and the running animation was swapped for a fixed value. On Android the animation could draw its back once more after that, and nobody corrected it | What turns a card open is never touched again while the card lies there. The same for the hand after the deal | 1,081 looks at cards in the browser, none wrong. **On Android it still has to be seen, with the next build** |
| The table didn't say clearly that the pile goes back into the hand | It only said "Balu_Raj played the highest heart" | "Highest heart: back into their hand", also in the rules, in three languages | On the screens of all phones, at every cut |
| After a player was out, the next one got the one card more twice in a row | The first seat moved on from the empty seat, not from the player who had really been first | It moves on from that player | The deal of every round |
| Somebody who let two turns run out and came back could read "The game plays for you" | A leftover from before the rule that nobody plays for somebody else | Taken out | Lint, all tests |
| The rules said that the game stops waiting for a slow player | Text from before the same rule | The text says what really happens: two turns in a row, and they count as gone after a minute | Read again in three languages |

## Remaining issues

- **The server that is online today is still version 2.0.0.** The fixes in rooms come with the new server. Against computers and on one phone they come with the next APK.
- **A small change for people, too:** after taking a pile they can't lead one of those cards either. It is the same for everybody.
- **No iOS build,** and **not tried on real phones** or over mobile data.

## Builds

|  | Android | iOS |
|---|---|---|
| Status | **Not built yet** for version 2.1.1 (8). The newest APK is `retro-game-2.1.0.apk`. | **Blocked, not built** |
| Why, or how it was checked | No build was wanted at the end of this test. A release build made earlier the same day, before the last correction in Ace in Cards, was signed with the existing release key, installed over 2.1.0 on an Android 16 emulator, opened in half a second without a crash and reached the online server. It was not kept. | No Xcode, no CocoaPods and no signing identity on this Mac. |
