# Man vs. Math: Fact Families Treasure Hunt

Play the game: **https://mrjoehier.github.io/fact-families/**

A classroom game for fact families (addition, subtraction, multiplication, and division). Students play on iPads, Chromebooks, or computers. Progress saves on the device (guest play). No sign-in is required.

## How it works

1. Open the map for **Pirate Island** (Addition). Other episodes are Arctic Expedition, Lost Jungle Temple, Savanna Safari, and Volcano Kingdom (coming later).
2. A parchment banner tells the stop's story. Tap **Go to Stop** to start a one-minute math round (20 facts).
3. Answers are checked as you type — no Go button. A correct answer moves on right away. A wrong answer of the same length is a miss.
4. Pass the round to play that stop's arcade game. Pirate Island has four games:
   - Stop 1 **Harbor Heist** (Climb): climb ladders and jump cannonballs.
   - Stop 2 **Harbor Crossing** (Crossing): hop across the dock and ride boats and barrels to the ship.
   - Stop 3 **Deck Chase** (Runner): run the deck, jump barrels and holes, swing on a rope.
   - Stop 4 **The Ship's Hold** (Treasure Cave): grab all the gold, dig holes to trap the deckhands.
   - Stops 5–10 replay those four levels, a little harder each time. Later episodes still have a test placeholder.
5. Leftover lives carry to the next stop.

**Arcade Test:** the 🕹️ Arcade Test button (title screen, map, or teacher tools) plays any of the four games right away, with 3 lives and no math. Test runs don't change the journey or the treasure total.

Controls: arrow keys or WASD, Space to jump or hop, P to pause. In The Ship's Hold, Z/Q digs left and X/E digs right. On iPads, big touch buttons sit beside the game.

Teacher tools: long-press the map title for one second, or open the site with `?debug=1`.

## Run it locally

Open `index.html` from any static server, for example:

```bash
python3 -m http.server
```

Then visit `http://127.0.0.1:8000/`.

`assets/` holds fonts and pictures. The buildable source parts are in `src/` (`bash src/build.sh` writes `index.html`). `python3 build-single.py` writes a one-file copy.

## Tests

- `node qa/engine.test.js`
- `python3 qa/play.test.py http://127.0.0.1:PORT/`
- `python3 qa/climb.test.py http://127.0.0.1:PORT/`
- `python3 qa/arcade.test.py http://127.0.0.1:PORT/`
