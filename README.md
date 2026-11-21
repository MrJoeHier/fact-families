# Man vs. Math: Conquering Fact Families — prototype v0.1 (rough playable)

Open `index.html` from any static server (e.g. `python3 -m http.server`). Works offline; no Firebase yet (guest play, saved on this device).

- `index.html` — the whole game (one file). Pure logic is between `/*ENGINE-START*/` and `/*ENGINE-END*/` (`FFEngine`); tuning constants are at its top.
- `assets/` — Cinzel + Press Start fonts, Rex title art, Rex lose still, icon (copied from Surviving Long Division).
- `qa/engine.test.js` — unit tests for picker / mastery / lives (`node qa/engine.test.js`).
- `qa/play.test.py` — Playwright run at iPad portrait/landscape, iPhone portrait/landscape, desktop (`python3 qa/play.test.py http://127.0.0.1:PORT/`).
- Debug hook: `window.__FF` (`cur()`, `solve(ms)`, `wrong(ms)`, `answer(v, ms)`, `advance(ms)`, `setAnim(0)`, `reset()`, ...).
