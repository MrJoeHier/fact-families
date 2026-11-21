# Man vs. Math: Fact Families Treasure Hunt — prototype v0.3 (first real arcade: the Climb)

Open `index.html` from any static server (e.g. `python3 -m http.server`). Works offline; no Firebase yet (guest play, saved on this device).
One-file copy (assets inlined): `python3 build-single.py` -> `/workspace/Fact-Families-prototype.html`.
Source parts live in `/workspace/ff-scratch` (`head-part.html`, `engine-part.js`, `climb-part.js`, `app-part.js`); `build.sh` joins them into `index.html`.

- Flow: title -> episode map (10 stops + treasure) -> story banner -> 1-minute math round -> that stop's arcade -> map, Rex walks on.
  Episodes: 1 Pirate Island (Addition), 2 Arctic Expedition (Subtraction), 3 Lost Jungle Temple (Multiplication),
  4 Savanna Safari (Division), 5 Volcano Kingdom (Mixed, placeholder tab).
- Arcade engine at each stop (every episode): 1 Climb, 2 Crossing, 3 Runner, 4 Cave, 5 Climb, 6 Crossing, 7 Runner, 8 Crossing, 9 Cave, 10 Climb.
  Built so far: Pirate Island stop 1 "Harbor Heist" (Climb). Other stops still use the test placeholder (Beat it / Lose a life).
- Math: no Go key. The answer is checked as it is typed: right the moment it matches; a wrong entry with as many digits as the answer = a mistake.
- Stops 1-5: answer after "=". Stops 6-10: a mix of answer-after-"=" items plus missing-first and missing-second items.
- Climb = `ClimbEngine` (between `/*CLIMB-START*/` and `/*CLIMB-END*/`) + layout data `CLIMB_LAYOUTS.harborHeist`
  (beams, ladders, coins, captain, skin colors, difficulty knobs). Controls: arrows/WASD + Space, or touch d-pad + JUMP (multi-touch). P/Esc pauses.
- Story text per stop: `EPISODES[i].story` / `endStory` in `app-part.js`.
- Teacher/test tools: long-press the map title for 1 s, or open with `?debug=1` (gear button). Jump to any episode/stop,
  "Play arcade for this stop", explode all facts, reset all progress.
- `qa/engine.test.js`, `qa/play.test.py`, `qa/climb.test.py` (`python3 qa/climb.test.py http://127.0.0.1:PORT/`).
- Debug hook: `window.__FF` (`climb(lives)`, `arc` = running arcade, `cur()`, `solve(ms)`, `wrong(ms)`, `jump(op, stop)`, `J`, `reset()`, ...).
