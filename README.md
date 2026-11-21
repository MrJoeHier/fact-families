# Man vs. Math: Conquering Fact Families — prototype v0.2 (rough playable, journey map)

Open `index.html` from any static server (e.g. `python3 -m http.server`). Works offline; no Firebase yet (guest play, saved on this device).
One-file copy (assets inlined): `python3 build-single.py` -> `/workspace/Fact-Families-prototype.html`.

- Flow: title -> journey map (10 stops + END) -> stop -> 1-minute math rounds -> stop's arcade (placeholder) -> next stop.
  Journeys in order: Addition, Subtraction, Multiplication, Division (each starts over at stop 1).
- Stops 1-5: answer after "=". Stops 6-10: a mix of answer-after-"=" items plus missing-first and missing-second items.
- Every question form is its own item (2+2=__, 2+__=4, __+2=4); status is per operation and shared by all stops of that journey.
- Teacher/test tools: long-press the map title for 1 s, or open with `?debug=1` (gear button). Jump to any operation/stop,
  explode all facts at a stop (to test review mode), reset all progress.
- `index.html` — whole game. Pure logic between `/*ENGINE-START*/` and `/*ENGINE-END*/` (`FFEngine`); tuning constants at its top.
- `assets/` — fonts, Rex title art, Rex lose still, icon (copied from Surviving Long Division).
- `qa/engine.test.js` (`node qa/engine.test.js`), `qa/play.test.py` (`python3 qa/play.test.py http://127.0.0.1:PORT/`).
- Debug hook: `window.__FF` (`cur()`, `solve(ms)`, `wrong(ms)`, `answer(v, ms)`, `advance(ms)`, `jump(op, stop)`, `J`, `reset()`, ...).
