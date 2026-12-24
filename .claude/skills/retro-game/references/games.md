# The games as they are agreed

The rules and the look the user has settled on. Keep them when you improve something else. When the user changes one, change it here too.

- [Raja Rani](#raja-rani)
- [WWE Cards](#wwe-cards)
- [Paper Bingo](#paper-bingo)
- [Ace in Cards](#ace-in-cards)

## Raja Rani

**In short.** Everyone gets a secret role. Each role has to find the next one: Raja → Rani → Mandri → Police → Thief. Money adds up over the rounds; the most money wins.

**Players.** 3–10 online, 3–5 in Pass & Play.

**Roles.** Raja ₹1,000, Rani ₹500, Mandri ₹300, Police ₹100, Thief ₹0. The host can rename, reorder, add, remove or switch off roles, change the amounts and pick icon and colour. With fewer players than roles, the deck is the top roles plus the last one, so the chain still ends on the Thief.

**A round**
1. Roles are dealt in secret. Only the Raja is announced.
2. The hunter taps the player they think holds the next role. One tap is the guess, without a confirm step.
3. Right: that player is revealed and hunts next.
4. Wrong, by the host's choice: *Classic swap* (default: the accused takes the hunter's card and hunts; the hunter gets the hidden card), *Turn reset* (all hidden cards are reshuffled, same hunter) or *Penalty & retry* (the hunter loses an amount, the accused is cleared).
5. **Time runs out: the hunter gets ₹0 for the round, the role they were hunting is revealed, and that player hunts next.** Too many wrong guesses (3 by default) ends the same way: the ₹0 goes to whoever made the last wrong guess, never to the player they wrongly accused (after a swap that one holds the hunter's card). The result says which it was: "Timed out" or "Too many misses".
6. When one hidden card is left, it is revealed by itself.
7. Everyone earns the amount on the card they hold, minus penalties.

After the last round (5 by default) the game stops and shows the highest and the lowest player. If fewer than three players are left when a round is over, it stops there with the money so far.

**Look.** Moonlit palace court, royal violet and gold, serif headings (Cinzel), purple and gold card backs, a crown on whoever's turn it is. Players round the edges, you at the bottom with your card. From seven players up they go up the left side, along the top and down the right side, so no seat covers another. In the middle: who hunts whom and the timer. An arrow goes from the hunter to the accused and turns green or red; on a swap the two cards fly across. The text says "Correct!" or "Wrong!" only once the arrow has landed. Sideways for the deal, the table and the round results; upright for the lobby and the winner page.

**Results.** Round result: one playing card per player, flipping over one by one, with the money under it; the overall score is a bar at the bottom. Scoreboard: one card per player with rank, name and total, and each round as a small chip, five in a row. A player who left keeps their name and money. Winner page: podium in the order 2–1–3, one highest/lowest panel, then the standings.

**Code.** It was here before the platform and keeps its own files:
- Server: `server/src/game/engine.js` (rules), `game/config.js`, `rooms.js`, its routes in `app.js`.
- Phone: `mobile/src/components/` (its own `ui.js`, `Voice.js`, `room/`), `app/(app)/(tabs)/`, `app/(app)/room/`, `app/(app)/game/`, `app/offline/` (Pass & Play), `state/room.js`, `state/localGame.js`.

A change here must not reach the other games, and the other way round.

## WWE Cards

**In short.** Trump cards with 200 real wrestlers. Call your best stat; the best card takes them all; whoever holds every card is the champion.

**Players.** 2–8, online and in Pass & Play.

**The cards**
- Six stats: rank, fights, chest, biceps, height, weight. For rank the lowest number wins, for the rest the highest.
- The base set has 200 cards with real photos. **It is fixed: no name, stat or photo of these can change, not in a copied set either.** The server refuses it, repairs them at every start, and `server/test/originals.test.js` fails if one is changed in the code.
- Only new cards can be added: by players in a set of their own, by accounts in `ADMIN_USERS` for everyone, or in a release at the **end** of the list in `server/src/games/wwe/superstars.js` (see the README, *The cards*).
- A match uses at most **48** cards, drawn at random from the set.

**A match**
1. The deck is shuffled on the server and dealt face down. The order never changes; nobody can look ahead, skip or rearrange.
2. An arrow spins and picks who starts, at random.
3. Whoever has the turn sees their own top card large in the middle, and taps a stat. That is the move. Until then nobody sees another player's card (unless the host plays with open cards).
4. All top cards go to the middle and turn over one by one. The best one lights up, the cards are gathered and travel to the winner's pile.
5. The winner calls next (or the turn goes round the table, by the host's choice).
6. **Out of time:** a tap before zero always counts; otherwise the game calls a random stat (or, by choice, the turn or the card is lost).
7. **Tie:** the cards wait in the pot, everyone plays the next card, the winner takes the pot too. If only one of them has a card left, they take it. If none has, the shown cards decide on their other stats.
8. No cards left: out. A player who leaves gives their cards to the pot.

**Look.** Dark wrestling arena, crimson light, steel, gold only for champions; bold slanted Barlow Condensed. A rectangular ring, never an oval. Seats round the edges with picture, name, pile and card count close together; at the top and bottom they form one line. Stats are big buttons: name on one side, value on the other. No pointing hand: the buttons themselves show they can be tapped. "How to play" has a card to try it on.

**Code.** Server `server/src/games/wwe/`, phone `mobile/src/games/wwe/` and `mobile/src/app/(app)/wwe/`. It is the model for new games: built on the platform, touching nothing of Raja Rani.

## Paper Bingo

**In short.** The game from the back page of a school notebook: a 5 × 5 sheet with the numbers 1 to 25. Players take turns calling a number, it is crossed out on every sheet, and the first with five lines (B-I-N-G-O) wins.

**Players.** 2–8 online and in Pass & Play, 5 by default. **The number of players never changes the size of the sheet.** Other sizes are separate modes (`MODES` in `config.js`), and today there is only 5 × 5.

**A match**
1. The server writes a sheet for every player: each number once, in random order, never two alike. Nobody can fill in, change or redraw a sheet.
2. A pencil spins and picks who starts, at random (or the first in the list, by the host's choice). From there the turns go round in list order. One round is one call from everybody.
3. On your turn you tap a free number, on the slips or on your own sheet. One tap is the call. Each number can be called once, and a call can't be taken back.
4. The number shows large in the middle, flies to every player and is crossed out on all sheets at the same moment. **Nobody marks by hand.**
5. 12 lines count: 5 rows, 5 columns, 2 diagonals, each one once. One number can complete several, and all of them count. Every line crosses out the next letter.
6. **Five lines win, and the match stops there.** If two get there on the same number they share the win (or, by the host's choice: most lines, or whoever called it).
7. **Out of time** (30 seconds, the host can set 10–120): a tap before zero always counts; otherwise the game calls a random free number.
8. A player who leaves is out and the others play on; the last one left wins. When the host ends a match early, most lines win, and with no lines at all nobody wins.

**What is secret.** A phone only ever gets its own player's sheet. Of the others it knows *how many* lines they have, never *which*: a line gives away five numbers. When the match is over, everyone sees the winner's sheet. The history stores all sheets, but shows a player only their own and the winner's (`seenBy` in `record.js`).

**Look.** Fun, colourful, nostalgic: cream squared paper with a red margin line, navy ballpoint ink, five crayon colours (one for each letter, and its line is coloured in with the same one), yellow sticky notes, tape, doodles, a wooden desk while a match is played. Chewy for titles, Fredoka for labels, Kalam as the handwriting on the sheets; ordinary letters instead of capitals. Buttons stand up on a coloured edge. The crosses are light enough that the number under them can still be read. Confetti and paper planes for the winner. It is the only light game so far, so its text and the phone's clock and signal icons are dark.

**Code.** Server `server/src/games/bingo/` (`grid.js` has the sheets and lines), phone `mobile/src/games/bingo/` and `mobile/src/app/(app)/bingo/`. `layout.js` holds every place on the table for all sizes and numbers of players.

## Ace in Cards

**In short.** The South Indian game Ace, also called Kazhudhai (Donkey), with a full pack of 52 cards. Get rid of your cards. The last one still holding cards loses the round and gets its penalty card. The fewest penalty cards win. The user chose these rules when asked how a round is lost.

**Players.** 2–8 online and in Pass & Play, 5 by default.

**A round**
1. All 52 cards are dealt, as evenly as they go.
2. **The Ace of Spades goes first, by itself.** Everyone adds a spade, or any card if they have none. These first cards always go out of the round.
3. The leader plays any card, the others follow suit if they can, clockwise. One tap plays a card. When all have followed, the cards are out, and the highest one leads next. Aces are high.
4. **Cut:** without a card of that suit you play any other one. That ends the turn at once, and whoever played the highest card *of the suit* takes everything on the table and leads.
5. No cards left is safe, but only once the table is cleared: a last card that gets cut can come back. The first one safe wins the round.
6. The last one with cards loses. If the last ones run out together, the highest card loses.

**Penalty cards.** Fixed by the number of the round, never by the player: Ace of Spades, Clubs, Diamonds, Hearts, then the Kings, the Queens, … down to the Two of Hearts in round 52. They lie next to each player's name, open to all. **Losing puts nobody out**, unless the host sets a limit: a number of penalty cards, or a set of them (`SETS` in `penalty.js`; a new one is one more line). At the limit the player is out, or the match ends. The user wants this to stay a choice.

**A match** has 4 rounds by default (the four Aces), up to 52. Fewest penalty cards wins, then most rounds won, then they share it.

**Time.** 20 seconds a turn; then a random allowed card. After two turns in a row not played, the game waits only 5 seconds for that player until they play again. A round takes 60 to 110 cards, so a player who is away must not cost 20 seconds each time.

**Leaving.** The cards go out of the round, the others play on. If only one other player still had cards, the one who left loses the round.

**Look.** A private card room at night: dark green felt, art deco lines and fans in brass, ivory cards, black and ruby suits. Abril Fatface for titles and card corners, Jost for labels. Main buttons look like a card with a gilded edge. The court cards are the classic English figures by Dmitry Fomin (Wikimedia Commons, CC0) in the game's colours; the user approved them. In the middle: what happens and whose turn it is, the cards of this turn in the order they were played with the names under them, the round's penalty card on the left, the cards that are out on the right. A red "Cut!" is stamped on the cutting card, and the pile flies to whoever takes it. The winner page has cards bouncing off as in the old Solitaire.

**Code.** Server `server/src/games/ace/` (`deck.js`, `penalty.js`, `winner.js`, `engine.js`), phone `mobile/src/games/ace/` and `mobile/src/app/(app)/ace/`. `layout.js` places the table and any hand from 1 to 52 cards. `mobile/art/ace/` has the scripts that draw the cards.
