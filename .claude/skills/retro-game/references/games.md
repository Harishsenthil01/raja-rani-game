# The games as they are agreed

The rules and the look the user has settled on. Keep them when you improve something else. When the user changes one, change it here too.

- [Raja Rani](#raja-rani)
- [WWE Cards](#wwe-cards)
- [Paper Bingo](#paper-bingo)
- [Ace in Cards](#ace-in-cards)
- [Cricket Cards](#cricket-cards)

## Raja Rani

**In short.** Everyone gets a secret role. Each role has to find the next one: Raja → Rani → Mandri → Police → Thief. Money adds up over the rounds; the most money wins.

**Players.** 3–10 online, 3–5 in Pass & Play.

**Roles.** Raja ₹1,000, Rani ₹500, Mandri ₹300, Police ₹100, Thief ₹0. The host can rename, reorder, add, remove or switch off roles, change the amounts and pick icon and colour. With fewer players than roles, the deck is the top roles plus the last one, so the chain still ends on the Thief.

**A round**
1. Roles are dealt in secret. Only the Raja is announced.
2. The hunter taps the player they think holds the next role. One tap is the guess, without a confirm step.
3. Right: that player is revealed and hunts next.
4. Wrong, by the host's choice: *Classic swap* (default: the accused takes the hunter's card and hunts; the hunter gets the hidden card), *Turn reset* (all hidden cards are reshuffled, same hunter) or *Penalty & retry* (the hunter loses an amount, the accused is cleared).
5. **Time runs out: the hunter gets ₹0 for the round, and that is all. Nobody is picked for them and nobody's card is shown.** The player who holds the role that was hunted goes on in secret: they see that it is their turn, the others only see which role is hunting. The user was very clear about this, for Raja, Rani, Mandri and Police alike. Too many wrong guesses (3 by default) is another thing: there the hunted role shows itself, and the ₹0 goes to whoever made the last wrong guess, never to the player they wrongly accused (after a swap that one holds the hunter's card). The result says which it was: "Timed out" or "Too many misses".
6. The last hidden card has to be tapped like every other. Nothing is found for anybody.
7. Everyone earns the amount on the card they hold, minus penalties.

After the last round (5 by default) the game stops and shows the highest and the lowest player. If fewer than three players are left when a round is over, it stops there with the money so far.

**Look.** Moonlit palace court, royal violet and gold, purple and gold card backs, a crown on whoever's turn it is. Players round the edges, you at the bottom with your card. From seven players up they go up the left side, along the top and down the right side, so no seat covers another. In the middle: who hunts whom and the timer. An arrow goes from the hunter to the accused and turns green or red; on a swap the two cards fly across. The text says "Correct!" or "Wrong!" only once the arrow has landed. Sideways for the deal, the table and the round results; upright for the lobby and the winner page.

**Results.** Round result: one playing card per player, flipping over one by one, with the money under it; the overall score is a bar at the bottom. Scoreboard: one card per player with rank, name and total, and each round as a small chip, five in a row. A player who left keeps their name and money, but comes after everybody who stayed and can't win. Winner page: podium in the order 2–1–3, one highest/lowest panel, then the standings.

**Against the computer.** 2–9 computers. With more than five players Senapati, Guru, Poet, Merchant and Soldier join the court between Mandri and Police, so everybody has a role. A computer goes by who has been ruled out and whose card has moved. On no level it points at the player who has just been shown not to have the card. No computer plays before the arrow of the last move has landed (`games/raja-rani/moves.js`). It stays mostly luck: hard is right in about half of its guesses, easy in a third.

**Code.** It was here before the platform and keeps its own files:
- Server: `server/src/game/engine.js` (rules), `game/config.js`, `rooms.js`, its routes in `app.js`.
- Phone: `mobile/src/games/raja-rani/` (theme, poster, the rules with their little court), `mobile/src/components/` (its own `ui.js`, `Voice.js`, `room/`), `app/(app)/home.js`, `friends.js`, `create.js`, `room/`, `computer/`, `app/offline/` (Pass & Play), `state/room.js`, `state/localGame.js`.

A change here must not reach the other games, and the other way round.

## WWE Cards

**In short.** Trump cards with 200 real wrestlers. Call your best stat; the best card takes them all; whoever holds every card is the champion.

**Players.** 2–8, online and in Pass & Play.

**The cards**
- Six stats: rank, fights, chest, biceps, height, weight. For rank the lowest number wins, for the rest the highest.
- The base set has 200 cards with real photos. **It is fixed: no name, stat or photo of these can change, not in a copied set either.** The server refuses it, repairs them at every start, and `server/test/originals.test.js` fails if one is changed in the code.
- Only new cards can be added: by players in a set of their own, by accounts in `ADMIN_USERS` for everyone, or in a release at the **end** of the list in `server/src/games/wwe/superstars.js` (see the README, *The cards*).
- A match uses at most **48** cards, drawn at random from the set.
- The rules end with a section *Information*, which is also at the top of the photo credits. Its sentence was given by the user word for word (`wwe.info.photos`), and a test compares it: "These photos are shared by the people who took them under free licences. Each one was cut out and placed on a new background for its card. The changed pictures are shared under the same licence as the original."

**A match**
1. The deck is shuffled on the server and dealt face down. The order never changes; nobody can look ahead, skip or rearrange.
2. An arrow spins and picks who starts, at random.
3. Whoever has the turn sees their own top card large in the middle, and taps a stat. That is the move. Until then nobody sees another player's card (unless the host plays with open cards).
4. All top cards go to the middle and turn over one by one. The best one lights up, the cards are gathered and travel to the winner's pile.
5. The winner calls next (or the turn goes round the table, by the host's choice).
6. **Out of time:** a tap before zero always counts; otherwise the game calls a random stat (or, by choice, the turn or the card is lost).
7. **Tie:** the cards wait in the pot, everyone plays the next card, the winner takes the pot too. If only one of them has a card left, they take it. If none has, the shown cards decide on their other stats.
8. No cards left: out. A player who leaves gives their cards to the pot.

**Look.** Dark wrestling arena, crimson light, steel, gold only for champions; bold slanted capitals. A rectangular ring, never an oval. Seats round the edges with picture, name, pile and card count close together; at the top and bottom they form one line. The back of the cards is a champion's gold plate with a steel star on quilted red leather (`mobile/art/wwe/back.mjs`); the flat star it had before looked poor to the user. Stats are big buttons: name on one side, value on the other. No pointing hand: the buttons themselves show they can be tapped. "How to play" has a card to try it on.

**Against the computer.** 1–7 computers. They see their own top card and know how good each value is among all cards of the set.

**Code.** Server `server/src/games/wwe/`, phone `mobile/src/games/wwe/` and `mobile/src/app/(app)/wwe/`. It is the model for new games: built on the platform, touching nothing of Raja Rani.

## Paper Bingo

**In short.** The game from the back page of a school notebook: a sheet full of numbers. Players take turns calling a number, it is crossed out on every sheet, and the first with all lines (B-I-N-G-O) wins.

**Players.** 2–8 online and in Pass & Play, 5 by default. **The number of players never changes the size of the sheet.** The host picks it for the whole room: 5 × 5 (1–25), 6 × 6 (1–36), 7 × 7 (1–49) or 8 × 8 (1–64), and it takes as many lines as the sheet is wide. The word grows with it by an O for every line more, as the user wanted instead of exclamation marks: BINGO, BINGOO, BINGOOO, BINGOOOO.

**A match**
1. **Everybody fills in their own sheet:** *Random fill* (the game mixes it) or *Own fill* (tap the boxes: the first gets the 1, the next the 2, and so on). Then *I'm ready*. The others see Waiting or Ready, never a number. A ready sheet can only be started over, and only before the match. Another size empties all sheets. **The match starts only when everybody is ready.** The server checks every sheet.
2. A pencil spins and picks who starts, at random (or the first in the list, by the host's choice). From there the turns go round in list order. One round is one call from everybody.
3. On your turn you tap a free number, on the slips or on your own sheet. One tap is the call. Each number can be called once, and a call can't be taken back.
4. The number shows large in the middle, flies to every player and is crossed out on all sheets at the same moment. **Nobody marks by hand.**
5. Rows, columns and the 2 diagonals count, each one once. One number can complete several, and all of them count. Every line crosses out the next letter.
6. **Five lines win on a 5 × 5 sheet, and the match stops there.** If two get there on the same number they share the win (or, by the host's choice: most lines, or whoever called it).
7. **Out of time** (30 seconds, the host can set 10–120): a tap before zero always counts; otherwise the game calls a random free number.
8. A player who leaves is out and the others play on; the last one left wins. When the host ends a match early, most lines win, and with no lines at all nobody wins.

**What is secret.** A phone only ever gets its own player's sheet. Of the others it knows *how many* lines they have, never *which*: a line gives away five numbers. When the match is over, everyone sees the winner's sheet.

**Look.** Fun, colourful, nostalgic: cream squared paper with a red margin line, navy ballpoint ink, five crayon colours (one for each letter, and its line is coloured in with the same one), yellow sticky notes, tape, doodles, a wooden desk while a match is played. Ordinary letters instead of capitals. Buttons stand up on a coloured edge. The crosses are light enough that the number under them can still be read. Confetti and paper planes for the winner. It is the only light game so far, so its text and the phone's clock and signal icons are dark.

**Against the computer.** 1–7 computers. They go by their own sheet only: *medium* fills up one line after the other, *hard* looks for the five lines that need the fewest numbers altogether.

**Code.** Server `server/src/games/bingo/` (`grid.js` has the sheets and lines), phone `mobile/src/games/bingo/` and `mobile/src/app/(app)/bingo/`. `layout.js` holds every place on the table for all sizes and numbers of players.

## Ace in Cards

**In short.** The South Indian game Ace, also called Kazhudhai (Donkey), with a full pack of 52 cards. Get rid of your cards. The last one still holding cards loses the round and gets its penalty card. The fewest penalty cards win. The user chose these rules when asked how a round is lost.

**Players.** 2–8 online and in Pass & Play, 5 by default.

**A round**
1. All 52 cards are dealt, as evenly as they go.
2. **The Ace of Spades goes first, by itself.** Everyone adds a spade, or any card if they have none. These first cards always go out of the round.
3. The leader plays any card, the others follow suit if they can, clockwise. One tap plays a card. When all have followed, the cards are out, and the highest one leads next. Aces are high.
4. **Cut:** without a card of that suit you play any other one. That ends the turn at once, and whoever played the highest card *of the suit* takes everything on the table into their hand and leads.
   **The cards just taken wait one turn:** the lead is a card they already had (`pile` in the engine, `playable()` in `deck.js`; with nothing else in the hand it is the card that cut). The user had seen a computer lead the Two of Hearts, get it back cut, and lead it again: to them that looked like one card played twice. They want this never to happen. The cards have to go back into the hand all the same, or nobody could lose a round.
5. No cards left is safe, but only once the table is cleared: a last card that gets cut can come back. The first one safe wins the round.
6. The last one with cards loses. If the last ones run out together, the highest card loses.

**Penalty cards.** Fixed by the number of the round, never by the player: Ace of Spades, Clubs, Diamonds, Hearts, then the Kings, the Queens, … down to the Two of Hearts in round 52. They lie next to each player's name, open to all. **Losing puts nobody out**, unless the host sets a limit: a number of penalty cards, or a set of them (`SETS` in `penalty.js`; a new one is one more line). At the limit the player is out, or the match ends. The user wants this to stay a choice.

**A match** has 4 rounds by default (the four Aces), up to 52. Fewest penalty cards wins, then most rounds won, then they share it.

**Time.** 20 seconds a turn; then a random allowed card. After two turns in a row like that the player is asked whether they are still there, as in every game.

**Leaving.** The cards go out of the round, the others play on. If only one other player still had cards, the one who left loses the round.

**Look.** A private card room at night: dark green felt, art deco lines and fans in brass, ivory cards, black and ruby suits. Main buttons look like a card with a gilded edge. The court cards are the classic English figures by Dmitry Fomin (Wikimedia Commons, CC0) in the game's colours; the user approved them. In the middle: what happens and whose turn it is, the cards of this turn in the order they were played with the names under them, and the cards that are out on the right. **The round's penalty card isn't shown while they play,** the user had that taken away: it turns up in the middle when the round is lost, and flies to the loser. A red "Cut!" is stamped on the cutting card, and the pile flies to whoever takes it. **Every card that is played is face up for everybody, above all the one that cuts,** also when it ends the turn while it is still flying in: the user saw a computer cut with a card that stayed face down. The winner page has cards bouncing off as in the old Solitaire.

**Against the computer.** 1–7 computers. On no level they lead a suit that the next player has just shown to be out of, as long as they have another one: everybody at the table saw that, so it looks like a mistake. *Hard* also remembers which cards are out and who took which pile, and gets rid of high cards in time. Among three of the other level *medium* loses 5 % of its rounds against easy and *hard* 13 % against medium (25 % would be chance).

**Code.** Server `server/src/games/ace/` (`deck.js`, `penalty.js`, `winner.js`, `engine.js`), phone `mobile/src/games/ace/` and `mobile/src/app/(app)/ace/`. `layout.js` places the table and any hand from 1 to 52 cards. `mobile/art/ace/` has the scripts that draw the cards.

## Cricket Cards

**In short.** WWE Cards with cricketers: call your best figure, the best card takes them all, whoever holds every card wins. **The rules are exactly those of WWE Cards**, and the user wants them to stay so: change them there, and both games follow.

**Players.** 2–8, online, in Pass & Play and against computers. All three can be played with IPL or with ODI cards.

**Information.** The rules end with a section *Information*, which is also at the top of the photo credits. Its sentence about the photos was given by the user word for word (`cricket.info.photos`) and a test compares it: "These photos are shared by the people who took them under free licences. They are cropped for the cards and not changed otherwise." It has to stay true, so photos are only ever cropped.

**Two formats, never mixed.** *IPL* (T20) or *ODI / World Cup*. Chosen on the game's first screen, and again wherever a match is set up; in a room by the host, for everybody. A label in the title bar shows it all the time. A player with both has two cards with separate figures.

**The figures**
- Matches, runs, highest score, batting average, strike rate, 100s, 50s, wickets, bowling average, economy rate, best bowling, catches, and sixes for the IPL. One line each in `formats.js`, with its direction.
- The highest wins; for the bowling average and the economy rate the lowest. 113* beats 113. Best bowling: more wickets, then fewer runs.
- **No figure is ever made up.** IPL from Cricsheet, ODI from Wikipedia, checked against each other. Missing ones say N/A: they can't be called and can't win. A figure that fewer than half of the cards have is printed but not played (today the ODI strike rate).
- 127 players come with the game, at most 150 fit. Admins (`ADMIN_USERS`) add, change and switch them off in the app, each format apart. What an admin has changed stays. A running match keeps its figures.

**Look.** A night match in neon, after two pictures the user sent: navy that turns to purple, stumps of blue light, coral and blue powder in the air. The table is mown grass with a rope of light and the pitch across it. Winners are gold. **IPL cards** are in the colours of the team, with the figures on dark plates. **ODI cards** are white with the colours and the flag of the country. Both have the name on a slanted strip and follow the printed cards the user photographed. Teams have letters in their colours, not logos, which are protected.

**Every card has to be readable without zooming in.** The user said so after text on the photos got lost. Nothing is written on a photo: the side, the format and the number stand in a solid bar over it, the name, the role and the years under it. A long name takes two lines, a tiny card has the last name only, and every card of a format has its figures in the same places. The sizes and contrasts are in the project's `guidelines.md` (section 3), and a test checks the colours. After a change look at every card, not at one.

**Code.** Server `server/src/games/cricket/` (`formats.js`, `players.js`, `store.js`) with the rooms and rules of `games/wwe/`. Phone `mobile/src/games/cricket/` (`Card.js`, `Deco.js`, `skin.js`, `phone.js`) and `mobile/src/app/(app)/cricket/`, where most pages are WWE's in cricket's skin. `mobile/art/cricket/make.mjs` draws the ground and the card backs. The plan is in `docs/cricket-cards-plan.md`.
