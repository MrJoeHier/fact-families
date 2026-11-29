# Man vs. Math: Fact Families Treasure Hunt

Play the game: **https://mrjoehier.github.io/fact-families/**

A classroom game for fact families (addition, subtraction, multiplication, and division). Students play on iPads, Chromebooks, or computers. Progress saves on the device (guest play). No sign-in is required.

## The story

Rex Ranger, age 10, gets home from school and tells Mom that a dirty rascal named **Pirate Pete** stole the map to the ruby treasure. Mom says he can chase Pete only after his homework, so every math minute is homework. The whole game is one quest across **Pirate Island**. At the end, Pete tumbles into the lagoon, his parrot drops the ruby chest, and Rex brings the rubies home for dinner.

- **Title:** tap anywhere to hear Rex's narration (🔊/🔇 mutes all voices). The first time on a device, the arcade **intro cutscene** (Rex and Mom) plays next. It can be replayed from the title (🎬 Intro) and from teacher tools.
- **Ending:** after stop 10 comes the **final showdown** cutscene, then the **dinner ending**. Teacher tools have "Play ending".
- In cutscenes, tap or press Space to go on. **Skip** (or Esc) ends the cutscene.

## How it works

1. One map with 10 stops. Operations cycle Add, Sub, Mult, Div, Mixed twice. Games cycle Climb, Crossing, Runner, Cave:

| Stop | Name | Math | Game |
|---|---|---|---|
| 1 | Harbor Heist | Addition | Climb |
| 2 | Harbor Crossing | Subtraction | Crossing |
| 3 | Deck Chase | Multiplication | Runner |
| 4 | The Ship's Hold | Division | Cave |
| 5 | Crow's Nest | Mixed | Climb |
| 6 | Shipwreck Reef | Addition | Crossing |
| 7 | Skull Island Trail | Subtraction | Runner |
| 8 | Skull Rock Caves | Multiplication | Cave |
| 9 | Skull Rock Vault | Division | Climb |
| 10 | Shark Lagoon | Mixed | Crossing |

2. At each stop, a parchment banner tells the story. A one-minute math round (20 facts) in that stop's operation earns lives.
3. Next come **4 arcade levels**, each harder than the one before. Stops 6–10 start harder than stops 1–5. The 40 levels are made from the four hand-made games. Each level changes speed, enemies and timers, mirrors or flips the layout, moves coins, and adds hazards.
4. Running out of lives sends you back to a math minute. Win it to continue on the **same** level. Clearing level 4 moves you to the next stop, and leftover lives carry over.
5. Stops 1–5 ask for the answer after the equals sign. Stops 6–10 mix in missing first and second numbers. Answers are checked as you type. Each fact form needs 3 quick correct answers to "explode." Mixed stops draw from all four operations.
6. Progress saves on this device: stop, arcade level, lives, treasure, and facts mastered. The title shows **Continue**. Teacher tools can reset it.

**Arcade Test:** the 🕹️ Arcade Test button (title screen, map, or teacher tools) plays any of the four games right away, with 3 lives and no math. Test runs don't change the journey or the treasure total.

Controls: arrow keys or WASD, Space to jump or hop, P to pause. In The Ship's Hold, Z/Q digs left and X/E digs right. On iPads, big touch buttons sit beside the game.

Teacher tools: long-press the map title for one second, or open the site with `?debug=1`. You can jump to any stop and level, play the intro or ending, explode all facts, or reset.

## Run it locally

Open `index.html` from any static server, for example:

```bash
python3 -m http.server
```

Then visit `http://127.0.0.1:8000/`.

`assets/` holds fonts, pictures, and voice clips (`assets/audio/`, made with edge-tts). The buildable source parts are in `src/` (`bash src/build.sh` writes `index.html`). `python3 build-single.py` writes a one-file copy.

## Tests

- `node qa/engine.test.js`
- `python3 qa/play.test.py http://127.0.0.1:PORT/`
- `python3 qa/climb.test.py http://127.0.0.1:PORT/`
- `python3 qa/arcade.test.py http://127.0.0.1:PORT/`
- `python3 qa/runner-rope.test.py http://127.0.0.1:PORT/`
- `python3 qa/intro.test.py http://127.0.0.1:PORT/`
- `python3 qa/mastery.test.py http://127.0.0.1:PORT/`
