/*CAVE-START*/
/* Treasure Cave arcade engine (Lode Runner style). A 14x15 tile grid of planks (#, diggable), beams (=), ladders (H) and
   hand-over-hand ropes (-). Collect all the gold ($) while deckhand guards (G) chase Rex (bump = a life). Rex digs a
   hole left or right in a plank to trap a guard for a moment; holes fill back in. When all gold is taken, the exit
   ladder (S) appears; climb to the top row to win. Map, skin and knobs are data (CAVE_LAYOUTS).
   More tiles: C crate (diggable like a plank), T trapdoor (looks like a hatch in the floor: anyone on it drops through),
   Q rat (patrols its floor, turns at walls and drops, falls into holes like a deckhand).
   Sleepy deckhands: knobs.napEvery / napFrames make an awake deckhand doze off now and then (harmless while asleep,
   so Rex can tiptoe right past him). layout.intro = a story line over Rex on the first READY (knobs.introFrames).
   layout.footsteps = the win scene plays Pete's footsteps going up the ladder (we never see him).
   Crystal Caves (landmark 8, skin.scene "crystal"): layout.guardKind "gorilla" draws the G guards as Gorilla Guardians (same chase
   rules: they fall into dug holes, grumble and climb out). B = a cave bat on a fixed flight path: it flaps back and forth along
   its row, turning at walls (never chases, never falls, can't be trapped: just keep out of its way). K = the ruby treasure chest
   (counts as gold). U = crystal steps: solid crystal until the ruby chest is taken, then they light up into a ladder.
   layout.rubyEnding = the win scene on the mountain top (Rex, the parrot and Pete). */
const CaveEngine = (() => {
  const { W, H, spr, seeded, clamp, makeGame } = ArcadeKit;
  const T = 16, COLS = 14, ROWS = 15, Y0 = 16;
  // turnHold: a short left/right tap only turns Rex to face that way (so he can dig in tight spots); holding it this many frames, or a second tap, walks
  const DEFAULT_KNOBS = { turnHold: 9, rexFrames: 8, climbFrames: 9, fallFrames: 6, guardFrames: 14, guardFall: 8, digFrames: 14, holeFrames: 330, refillFrames: 50,
    trapFrames: 140, wakeFrames: 100, trapPoints: 75, winFrames: 250, ratFrames: 11, napEvery: 0, napFrames: 200, batFrames: 18 };
  const SP = {
    guard: ["..eeeeee..", ".eeeeeeee.", ".eSSSSSSe.", "..SESSES..", "..SSSSSS..", "...SSSS...", "..WbWbWbW.", ".SWbWbWbWS",
      ".SbWbWbWb.", "..WbWbWbW.", "..bWbWbWb.", "..NNNNNN..", "..NN..NN..", "..NN..NN..", "..NN..NN..", "..OO..OO.."],
    guardW: ["..eeeeee..", ".eeeeeeee.", ".eSSSSSSe.", "..SESSES..", "..SSSSSS..", "...SSSS...", "..WbWbWbW.", ".SWbWbWbW.",
      ".SbWbWbWbS", "..WbWbWbW.", "..bWbWbWb.", "..NNNNNN..", ".NN....NN.", "NN......NN", "NN......NN", "OO......OO"],
    guardSleep: ["..eeeeee..", ".eeeeeeee.", ".eSSSSSSe.", "..SlSSlS..", "..SSSSSS..", "...SSSS...", "..WbWbWbW.", ".SWbWbWbWS",
      ".SbWbWbWb.", "..WbWbWbW.", "..bWbWbWb.", "..NNNNNN..", "..NN..NN..", "..NN..NN..", "..NN..NN..", "..OO..OO.."],
    z: ["WWW", "..W", ".W.", "WWW"],
    rat: ["......s..", ".sssssss.", "hsssssssE", ".ssssssss", "..s...s.."],
    ratW: ["......s..", ".sssssss.", "hsssssssE", ".ssssssss", ".s.....s."],
    boot: [".DDD", ".DDD", "DDDD", "DDDD"],
    // Crystal Caves: Gorilla Guardians, cave bats, the ruby chest, and a big parrot for the mountain-top ending
    gor: ["...FFFFFF...", "..FFFFFFFF..", "..FffffffF..", "..FfEffEfF..", "..FffffffF..", "...FfnnfF...", "..FFFFFFFF..", ".FFFccccFFF.",
      "FFFccccccFFF", "FF.cccccc.FF", "FF.FFFFFF.FF", "ff.FFFFFF.ff", "...FFFFFF...", "...FF..FF...", "...FF..FF...", "..fff..fff.."],
    gorW: ["...FFFFFF...", "..FFFFFFFF..", "..FffffffF..", "..FfEffEfF..", "..FffffffF..", "...FfnnfF...", "..FFFFFFFF..", ".FFFccccFFF.",
      "FFFccccccFFF", "FF.cccccc.FF", "ff.FFFFFF.FF", "...FFFFFF.ff", "...FFFFFF...", "..FF....FF..", ".FF......FF.", "fff......fff"],
    gorSleep: ["...FFFFFF...", "..FFFFFFFF..", "..FffffffF..", "..FfnffnfF..", "..FffffffF..", "...FfnnfF...", "..FFFFFFFF..", ".FFFccccFFF.",
      "FFFccccccFFF", "FF.cccccc.FF", "FF.FFFFFF.FF", "ff.FFFFFF.ff", "...FFFFFF...", "...FF..FF...", "...FF..FF...", "..fff..fff.."],
    bat: ["V.......V", "VV.....VV", "VVVvvvVVV", ".VVvYvVV.", "...v.v..."],
    bat2: ["...vvv...", "..VvYvV..", "VVVVVVVVV", "VV.....VV", "V.......V"],
    chest: ["..h.hh.h..", ".hhhhhhhh.", "DDDDDDDDDD", "Ddddoddddd", "oooooooooo", "DddddodddD", "DdddoYoddD", "DddddodddD", "DDDDDDDDDD"],
    bird: ["....eee...", "...eeEey..", "...eeeeyy.", "gg.eeee...", "gggggeeg..", ".gggggggg.", "..ggggggbb", "....gg.bb.", "....y..y.."],
    bird2: ["....eee...", "...eeEey..", "...eeeeyy.", "...eeee...", "...geeeg..", ".gggggggg.", "ggggggggbb", "gg..gg.bb.", "....y..y.."]
  };
  const CPAL = { F: "#3b3a46", f: "#9a8270", E: "#1a1a1a", n: "#241c18", c: "#6a6878", V: "#9a82d8", v: "#5a4a8a", Y: "#ffd23f",
    h: "#ff4d6d", D: "#5a3214", d: "#8a5426", o: "#f3c65a", e: "#e74c3c", g: "#3fae49", y: "#ffd23f", b: "#2f6fb0" };
  function parse(layout) {
    const g = layout.map.map(row => row.split("")), out = { grid: g, gold: [], guards: [], rex: null, exit: [] };
    g.forEach((row, r) => row.forEach((ch, c) => {
      if (ch === "$") { out.gold.push({ c, r, got: false }); row[c] = "."; }
      else if (ch === "G" || ch === "Q" || ch === "B") { out.guards.push({ c, r, kind: ch === "Q" ? "rat" : ch === "B" ? "bat" : layout.guardKind || "deckhand" }); row[c] = "."; }
      else if (ch === "K") { out.gold.push({ c, r, got: false, ruby: true }); row[c] = "."; }
      else if (ch === "R") { out.rex = { c, r }; row[c] = "."; }
      else if (ch === "S") { out.exit.push({ c, r }); row[c] = "."; }
    }));
    return out;
  }
  function prerender(layout) {
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const c = cv.getContext("2d"), sk = layout.skin, r = seeded(53);
    c.fillStyle = sk.wall; c.fillRect(0, 0, W, H);
    if (sk.scene === "crystal") { crystalDecor(c, sk, layout, r); return cv; }
    for (let x = 0; x < W; x += 12) { c.fillStyle = (x / 12) & 1 ? sk.wall2 : sk.wall; c.fillRect(x, 13, 12, H); c.fillStyle = sk.wallLine; c.fillRect(x, 13, 1, H); }
    for (let i = 0; i < 40; i++) { c.fillStyle = sk.wallLine; c.fillRect(Math.floor(r() * W), 13 + Math.floor(r() * H), 2, 1); }
    // ribs of the hull + lanterns
    c.fillStyle = sk.rib; [30, 110, 190].forEach(x => c.fillRect(x, 13, 6, H));
    if (sk.scene === "hold") { holdDecor(c, sk, layout, r); return cv; }
    [[70, 40], [150, 104], [40, 168], [180, 216]].forEach(([x, y]) => { const gr = c.createRadialGradient(x, y, 1, x, y, 26); gr.addColorStop(0, "rgba(255,200,90,.35)"); gr.addColorStop(1, "rgba(255,200,90,0)"); c.fillStyle = gr; c.fillRect(x - 26, y - 26, 52, 52); c.fillStyle = "#ffcc55"; c.fillRect(x - 2, y - 3, 4, 5); c.fillStyle = "#3a2410"; c.fillRect(x - 1, y - 6, 2, 3); });
    return cv;
  }
  // the lantern-lit hold: hammocks slung between the ribs, sacks, barrels and stacked crates in the dark (only where the grid is empty)
  function holdDecor(c, sk, layout, r) {
    const free = (col, row) => row >= 0 && row < ROWS && col >= 0 && col < COLS && ".$GQRS".includes(layout.map[row][col]);
    // the Black Factor's spare Jolly Roger, nailed up on the hold wall in the first open spot near the top
    flag: for (let row = 0; row < 5; row++) for (let col = 1; col < COLS - 1; col++) if (free(col, row) && free(col, row + 1) && (row * 7 + col * 13) % 11 === 9) {
      const fx = col * T + Math.round((T - 15) / 2), fy = Y0 + row * T + 4; c.fillStyle = sk.wallLine; c.fillRect(fx - 1, fy - 1, 17, 1); c.fillRect(fx, fy - 2, 1, 2); c.fillRect(fx + 14, fy - 2, 1, 2);
      ArcadeKit.jollyRoger(c, fx, fy, 1); break flag; }
    const sag = (x1, x2, y, d, col) => { c.fillStyle = col; for (let x = x1; x <= x2; x++) { const q = (x - x1) / (x2 - x1); c.fillRect(x, Math.round(y + Math.sin(q * Math.PI) * d), 1, 2); } };
    for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS - 1; col++) {
      const x = col * T, y = Y0 + row * T, k = (row * 7 + col * 13) % 11;
      if (!free(col, row) || !free(col + 1, row)) continue;
      if (k === 0 && row < ROWS - 2) { sag(x + 2, x + 30, y + 3, 6, sk.hammock); sag(x + 4, x + 28, y + 4, 5, sk.hammockDark); c.fillStyle = sk.wallLine; c.fillRect(x + 1, y + 1, 2, 3); c.fillRect(x + 29, y + 1, 2, 3); }
      else if (k === 3 && !free(col, row + 1) && !free(col + 1, row + 1)) {   // a sack and a barrel on the floor
        c.fillStyle = sk.sack; c.fillRect(x + 3, y + 7, 9, 9); c.fillRect(x + 4, y + 5, 7, 2); c.fillStyle = sk.sackDark; c.fillRect(x + 6, y + 4, 3, 2); c.fillRect(x + 3, y + 15, 9, 1);
        c.fillStyle = sk.barrel; c.fillRect(x + 17, y + 5, 10, 11); c.fillStyle = sk.barrelBand; c.fillRect(x + 17, y + 7, 10, 1); c.fillRect(x + 17, y + 13, 10, 1); c.fillStyle = sk.wallLine; c.fillRect(x + 17, y + 5, 1, 11);
      } else if (k === 6 && !free(col, row + 1)) {   // a dim background crate
        c.fillStyle = sk.crateBack; c.fillRect(x + 2, y + 4, 12, 12); c.fillStyle = sk.wallLine; c.fillRect(x + 2, y + 4, 12, 1); c.fillRect(x + 2, y + 15, 12, 1); c.fillRect(x + 2, y + 4, 1, 12); c.fillRect(x + 13, y + 4, 1, 12);
        for (let i = 0; i < 10; i++) c.fillRect(x + 3 + i, y + 5 + i, 1, 1);
      }
    }
  }
  // the glowing crystal caves: dark purple rock, clusters of purple and teal crystals on the walls, glowing mushrooms on the
  // ledges and little pools on the floor (decor only where the grid is empty)
  function crystalDecor(c, sk, layout, r) {
    const gr0 = c.createLinearGradient(0, 13, 0, H); gr0.addColorStop(0, sk.wall); gr0.addColorStop(1, sk.wall2); c.fillStyle = gr0; c.fillRect(0, 13, W, H);
    for (let i = 0; i < 70; i++) { c.fillStyle = i & 1 ? sk.wallLine : sk.wallSpeck; c.fillRect(Math.floor(r() * W), 13 + Math.floor(r() * H), 2 + (i % 3), 1); }
    const free = (col, row) => row >= 0 && row < ROWS && col >= 0 && col < COLS && ".$GQRSBK".includes(layout.map[row][col]);
    const glow = (x, y, rad, col) => { const g = c.createRadialGradient(x, y, 1, x, y, rad); g.addColorStop(0, col); g.addColorStop(1, "rgba(0,0,0,0)"); c.fillStyle = g; c.fillRect(x - rad, y - rad, rad * 2, rad * 2); };
    const crystal = (x, y, h, col, hi) => { for (let k = 0; k < h; k++) { const w = Math.max(1, Math.round((h - k) / 2)); c.fillStyle = col; c.fillRect(x - (w >> 1), y - k, w, 1); } c.fillStyle = hi; c.fillRect(x, y - h + 1, 1, Math.max(1, h >> 1)); };
    for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
      if (!free(col, row)) continue;
      const x = col * T, y = Y0 + row * T, k = (row * 7 + col * 13) % 9, onFloor = !free(col, row + 1) && row + 1 < ROWS;
      if (k === 1) { const pc = (row + col) & 1 ? sk.crysA : sk.crysB; glow(x + 8, y + 6, 14, (row + col) & 1 ? sk.glowA : sk.glowB); crystal(x + 5, y + 9, 7, pc, sk.crysHi); crystal(x + 9, y + 9, 10, pc, sk.crysHi); crystal(x + 12, y + 9, 5, pc, sk.crysHi); }
      else if (k === 4 && onFloor) { glow(x + 8, y + 13, 10, sk.glowM); [[4, 4], [9, 6], [12, 3]].forEach(([dx, h]) => { c.fillStyle = sk.stem; c.fillRect(x + dx, y + 16 - h, 1, h); c.fillStyle = sk.cap; c.fillRect(x + dx - 2, y + 15 - h, 5, 2); c.fillStyle = sk.capHi; c.fillRect(x + dx - 1, y + 15 - h, 2, 1); }); }
      else if (k === 7 && onFloor && row === ROWS - 2) { c.fillStyle = sk.pool; c.fillRect(x + 1, y + 13, 14, 3); c.fillStyle = sk.poolHi; c.fillRect(x + 3, y + 13, 5, 1); c.fillRect(x + 10, y + 14, 3, 1); }
      else if (k === 6 && !onFloor && row > 0) { c.fillStyle = sk.crysB; crystal(x + 8, y + 2 + 4, 4, sk.crysB, sk.crysHi); }   // a few wee crystals poking out of the dark
    }
  }
  function create(canvas, layout, opts) {
    const P = parse(layout), grid = P.grid, gold = P.gold, exitCells = P.exit;
    const rex = { c: 0, r: 0, tc: 0, tr: 0, p: 1, frames: 8, mv: null, face: 1, anim: 0, inv: 0, digT: 0, x: 0, y: 0, kind: "rex" }, held = { left: 0, right: 0 }; let turnKey = null;
    let G, holes = new Map(), exitOpen = false, guards = [], guardsOn = true, playT = 0, peteWin = null, rubyOpen = false;
    const key = (c, r) => c + "," + r;
    const tile = (c, r) => (c < 0 || c >= COLS || r >= ROWS) ? "=" : r < 0 ? "." : grid[r][c];
    const hole = (c, r) => holes.get(key(c, r));
    const holeOpen = (c, r) => { const h = hole(c, r); return !!h && h.t >= G.K.digFrames; };
    const diggable = (c, r) => { const ch = tile(c, r); return ch === "#" || ch === "C"; };
    const isSolid = (c, r) => { const ch = tile(c, r); return ch === "=" || (ch === "U" && !rubyOpen) || (diggable(c, r) && !holeOpen(c, r)); };
    const isExit = (c, r) => exitOpen && exitCells.some(e => e.c === c && e.r === r);
    const isLadder = (c, r) => tile(c, r) === "H" || (rubyOpen && tile(c, r) === "U") || isExit(c, r);
    const isRope = (c, r) => tile(c, r) === "-";
    const trappedAt = (c, r, not) => guards.find(g => g !== not && g.trap > 0 && g.c === c && g.r === r && g.p >= 1);
    const guardAt = (c, r, not) => guards.find(g => g !== not && ((g.c === c && g.r === r) || (g.p < 1 && g.tc === c && g.tr === r)));
    const supported = (e, c, r) => isLadder(c, r) || isRope(c, r) || isSolid(c, r + 1) || isLadder(c, r + 1) || !!trappedAt(c, r + 1, e) || r + 1 >= ROWS;
    function px(e) { const c = e.c + (e.tc - e.c) * e.p, r = e.r + (e.tr - e.r) * e.p; e.x = c * T + 8; e.y = Y0 + r * T + T; }
    function begin(e, c, r, frames, mv) { e.tc = c; e.tr = r; e.p = 0; e.frames = frames; e.mv = mv; if (c !== e.c) e.face = c > e.c ? 1 : -1; }
    function advance(e) { if (e.p >= 1) return false; e.p = Math.min(1, e.p + 1 / e.frames); e.anim++; if (e.p >= 1) { e.c = e.tc; e.r = e.tr; return true; } return false; }
    function resetEntities() {
      Object.assign(rex, { c: P.rex.c, r: P.rex.r, tc: P.rex.c, tr: P.rex.r, p: 1, mv: null, face: 1, digT: 0 }); px(rex); held.left = held.right = 0; turnKey = null;
      guards = P.guards.map((s, i) => ({ c: s.c, r: s.r, tc: s.c, tr: s.r, p: 1, frames: 14, mv: null, face: -1, anim: 0, trap: 0, home: s, id: i, x: 0, y: 0, poof: 0,
        kind: s.kind || "deckhand", dir: i % 2 ? 1 : -1, nap: 0, awake: -90 * i }));
      guards.forEach(px); holes = new Map(); playT = 0;
    }
    resetEntities();
    function rexMoveFor(dir) {
      const { c, r } = rex, K = G.K;
      if (dir === "up" && (isLadder(c, r) || holeOpen(c, r)) && !isSolid(c, r - 1)) return [c, r - 1, K.climbFrames, "climb"];
      if (dir === "down" && !isSolid(c, r + 1) && !trappedAt(c, r + 1) && !(tile(c, r + 1) === "." && !isLadder(c, r) && !isRope(c, r) && !isLadder(c, r + 1))) return [c, r + 1, isLadder(c, r + 1) || isLadder(c, r) ? K.climbFrames : K.fallFrames, isLadder(c, r + 1) || isLadder(c, r) ? "climb" : "fall"];
      if (dir === "left" && !isSolid(c - 1, r)) return [c - 1, r, K.rexFrames, isRope(c - 1, r) ? "rope" : "walk"];
      if (dir === "right" && !isSolid(c + 1, r)) return [c + 1, r, K.rexFrames, isRope(c + 1, r) ? "rope" : "walk"];
      return null;
    }
    function dig(d) {
      if (rex.p < 1 || rex.digT > 0 || G.S.mode !== "play" || !supported(rex, rex.c, rex.r) || isRope(rex.c, rex.r)) return false;
      const c = rex.c + d, r = rex.r + 1; rex.face = d;
      if (!diggable(c, r) || hole(c, r) || isSolid(c, rex.r) || isLadder(c, rex.r) || isRope(c, rex.r) || guardAt(c, rex.r) || gold.some(g => !g.got && g.c === c && g.r === rex.r)) { G.sfx("bump"); return false; }
      holes.set(key(c, r), { c, r, t: 0 }); rex.digT = G.K.digFrames; G.sfx("dig"); return true;
    }
    function collect() {
      gold.forEach((g, i) => { if (!g.got && g.c === rex.c && g.r === rex.r) { g.got = true; px(rex); G.coin(rex.x, rex.y - 12, i);
        if (g.ruby) { rubyOpen = true; G.fx("text", rex.x - 14, rex.y - 26, "THE RUBY TREASURE!"); if (grid.some(row => row.includes("U"))) G.fx("text", 112 - 26, 44, "CRYSTAL STEPS!"); G.sfx("exit"); }
        if (gold.every(q => q.got) && !exitOpen) { exitOpen = true; G.fx("text", 112 - 20, 30, "EXIT OPEN!"); G.sfx("exit"); } } });
    }
    function bfsStep(g) {
      const goalC = rex.p < 1 ? rex.tc : rex.c, goalR = rex.p < 1 ? rex.tr : rex.r;
      const prev = new Map(), start = key(g.c, g.r), q = [[g.c, g.r]]; prev.set(start, null);
      const nb = (c, r) => {
        if (!supported(g, c, r)) return isSolid(c, r + 1) ? [] : [[c, r + 1]];
        const out = []; if (!isSolid(c - 1, r)) out.push([c - 1, r]); if (!isSolid(c + 1, r)) out.push([c + 1, r]);
        if (isLadder(c, r) && !isSolid(c, r - 1)) out.push([c, r - 1]); if (!isSolid(c, r + 1) && !trappedAt(c, r + 1, g)) out.push([c, r + 1]); return out;
      };
      while (q.length) {
        const [c, r] = q.shift(); if (c === goalC && r === goalR) break;
        for (const [nc, nr] of nb(c, r)) { const k = key(nc, nr); if (nr < 0 || prev.has(k)) continue; prev.set(k, key(c, r)); q.push([nc, nr]); }
      }
      let k = key(goalC, goalR); if (!prev.has(k)) return null;
      while (prev.get(k) && prev.get(k) !== start) k = prev.get(k);
      if (k === start) return null; const [c, r] = k.split(",").map(Number); return [c, r];
    }
    function updateGuard(g) {
      const K = G.K;
      if (g.poof > 0) { g.poof--; return; }
      if (g.kind === "bat") {   // a fixed flight path: back and forth along its row, turning at walls
        if (g.p < 1) { advance(g); return; }
        const nc = g.c + g.dir; if (nc < 0 || nc >= COLS || isSolid(nc, g.r) || guardAt(nc, g.r, g)) { g.dir = -g.dir; g.face = g.dir; return; }
        return begin(g, nc, g.r, K.batFrames, "fly");
      }
      if (g.p < 1) { if (advance(g)) { if (holeOpen(g.c, g.r) && g.mv !== "out") { g.trap = K.trapFrames; G.S.score += K.trapPoints;
        G.fx("text", g.c * T + 8, Y0 + g.r * T, g.kind === "rat" ? "SQUEAK!" : (layout.trapText != null ? layout.trapText : "TRAPPED!")); G.sfx("trap"); } } return; }
      if (g.trap > 0) { if (--g.trap === 0) { if (!isSolid(g.c, g.r - 1) && !guardAt(g.c, g.r - 1, g)) begin(g, g.c, g.r - 1, K.guardFrames + 6, "out"); else g.trap = 30; } return; }
      if (!supported(g, g.c, g.r) && !isSolid(g.c, g.r + 1)) return begin(g, g.c, g.r + 1, K.guardFall, "fall");
      if (g.kind === "rat") {   // back and forth along its floor; walks into open holes, turns at walls, drops and other critters
        for (let k = 0; k < 2; k++) { const nc = g.c + g.dir;
          if (!isSolid(nc, g.r) && !guardAt(nc, g.r, g) && (supported(g, nc, g.r) || holeOpen(nc, g.r + 1))) return begin(g, nc, g.r, K.ratFrames, "walk");
          g.dir = -g.dir; g.face = g.dir; }
        return;
      }
      if (g.nap > 0) {   // dozing: wakes up on his own, or when Rex walks right up to him
        if (--g.nap === 0) { G.fx("text", g.c * T + 8, Y0 + g.r * T, "HUH?"); g.awake = 0; g.poof = 24; }   // a short stretch before he gets going again
        return;
      }
      if (K.napEvery > 0 && ++g.awake >= K.napEvery && supported(g, g.c, g.r) && !isLadder(g.c, g.r) && !isRope(g.c, g.r) && Math.abs(rex.c - g.c) + Math.abs(rex.r - g.r) > 2) {
        g.nap = K.napFrames; g.awake = 0; G.fx("text", g.c * T + 8, Y0 + g.r * T, "YAWN!"); return;
      }
      const s = bfsStep(g); let t = s;
      if (!t) { const d = Math.sign(rex.c - g.c); if (d && !isSolid(g.c + d, g.r)) t = [g.c + d, g.r]; }
      if (t && !guardAt(t[0], t[1], g)) begin(g, t[0], t[1], t[1] < g.r && isLadder(g.c, g.r) ? K.guardFrames + 2 : K.guardFrames, t[1] < g.r ? "climb" : isRope(t[0], t[1]) ? "rope" : "walk");
    }
    function update() {
      const K = G.K, inp = G.input; playT++;
      // holes: dig -> open -> refill -> solid (anything inside then gets squeezed out)
      for (const [k, h] of holes) {
        h.t++;
        if (h.t >= K.holeFrames) {
          holes.delete(k);
          if ((rex.c === h.c && rex.r === h.r) || (rex.p < 1 && rex.tc === h.c && rex.tr === h.r)) { px(rex); return G.die("hit", null, "STUCK!"); }
          guards.forEach(g => { if ((g.c === h.c && g.r === h.r) || (g.p < 1 && g.tc === h.c && g.tr === h.r)) {
            G.fx("spark", g.c * T + 8, Y0 + g.r * T + 8); G.fx("text", g.c * T + 8, Y0 + g.r * T, "POOF!"); Object.assign(g, { c: g.home.c, r: g.home.r, tc: g.home.c, tr: g.home.r, p: 1, trap: 0, poof: 60 }); } });
        }
      }
      held.left = inp.left ? held.left + 1 : 0; held.right = inp.right ? held.right + 1 : 0; if (turnKey && !held[turnKey]) turnKey = null;
      if (inp.jumpQ > 0) { inp.jumpQ = 0; dig(rex.face); }
      if (rex.digT > 0) rex.digT--;
      else if (rex.p < 1) { if (advance(rex)) collect(); }
      if (exitOpen && rex.p >= 1 && rex.r <= 0) { px(rex); return G.win(); }   // out the top of the hold
      if (rex.p >= 1 && rex.digT <= 0) {
        if (!supported(rex, rex.c, rex.r) && !isSolid(rex.c, rex.r + 1)) begin(rex, rex.c, rex.r + 1, K.fallFrames, "fall");
        else {
          const order = (isLadder(rex.c, rex.r) || isRope(rex.c, rex.r) || isLadder(rex.c, rex.r + 1)) ? ["up", "down", "left", "right"] : ["left", "right", "up", "down"];
          for (const d of order) if (inp[d]) {
            if (d === "left" || d === "right") {   // facing the other way: a short tap just turns him; keep holding (or tap again) to walk
              const fd = d === "left" ? -1 : 1, hold = K.turnHold || 0;
              if (rex.face !== fd && held[d] < hold) { rex.face = fd; turnKey = d; break; }
              if (turnKey === d && held[d] < hold) break;   // still the same tap that turned him: wait for a hold before walking
            }
            const m = rexMoveFor(d); if (m) { begin(rex, m[0], m[1], m[2], m[3]); if (d === "left" || d === "right") rex.face = d === "left" ? -1 : 1; break; } }
        }
      }
      px(rex);
      if (guardsOn && playT > K.wakeFrames) guards.forEach(updateGuard);
      guards.forEach(px);
      const dozing = g => g.kind !== "rat" && g.kind !== "bat" && (g.nap > 0 || !guardsOn || playT <= K.wakeFrames);   // sleeping deckhands are harmless
      if (rex.inv <= 0) { const hit = guards.find(g => g.poof <= 0 && g.trap <= 0 && !dozing(g) && Math.abs(g.x - rex.x) < 10 && Math.abs(g.y - rex.y) < 10); if (hit) return G.die("hit", hit.x); }
    }
    function drawTiles(b) {
      const sk = layout.skin, K = G.K, f = G.S.frame;
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
        const ch = grid[r][c], x = c * T, y = Y0 + r * T;
        if (ch === "#" || ch === "C") {
          const h = hole(c, r); let top = 0, hgt = T;
          if (h) { if (h.t < K.digFrames) { top = Math.round(T * h.t / K.digFrames); } else if (h.t > K.holeFrames - K.refillFrames) { const q = (h.t - (K.holeFrames - K.refillFrames)) / K.refillFrames; top = Math.round(T * (1 - q)); } else top = T; hgt = T - top; }
          if (hgt > 0 && sk.scene === "crystal") {   // soft layered cave dirt with crystal flecks (diggable)
            b.fillStyle = sk.plank; b.fillRect(x, y + top, T, hgt); b.fillStyle = sk.plankDark; [5, 10, 14].forEach(k => { if (k >= top) b.fillRect(x, y + k, T, 1); });
            b.fillStyle = sk.nail; [[3, 3], [11, 7], [6, 12], [13, 2]].forEach(([dx, dy]) => { if (dy >= top && ((c * 3 + r + dx) % 4)) b.fillRect(x + dx, y + dy, 1, 1); });
            if (top === 0) { b.fillStyle = sk.plankTop; b.fillRect(x, y, T, 2); b.fillStyle = sk.mossy; for (let i = 0; i < T; i += 3) b.fillRect(x + i, y + 2, 1, 1 + ((c + i) & 1)); }
          } else if (hgt > 0 && ch === "C") {   // a cargo crate: frame, cross brace, nails (dug from the top down like a plank)
            b.fillStyle = sk.crate || sk.plank; b.fillRect(x, y + top, T, hgt); b.fillStyle = sk.crateDark || sk.plankDark;
            b.fillRect(x, y + top, 1, hgt); b.fillRect(x + T - 1, y + top, 1, hgt); b.fillRect(x, y + T - 2, T, 2);
            for (let i = 2; i < T - 2; i++) if (i >= top) { b.fillRect(x + i, y + i, 1, 1); b.fillRect(x + T - 1 - i, y + i, 1, 1); }
            if (top === 0) { b.fillStyle = sk.crateTop || sk.plankTop; b.fillRect(x, y, T, 2); b.fillStyle = sk.nail; b.fillRect(x + 2, y + 3, 1, 1); b.fillRect(x + 13, y + 3, 1, 1); }
          } else if (hgt > 0) { b.fillStyle = sk.plank; b.fillRect(x, y + top, T, hgt); b.fillStyle = sk.plankDark; b.fillRect(x, y + top + hgt - 1, T, 1); b.fillRect(x + 7, y + top, 1, hgt);
            if (top === 0) { b.fillStyle = sk.plankTop; b.fillRect(x, y, T, 2); b.fillStyle = sk.nail; b.fillRect(x + 3, y + 4, 1, 1); b.fillRect(x + 12, y + 4, 1, 1); } b.fillStyle = sk.plankDark; if (hgt > 9) b.fillRect(x, y + top + Math.floor(hgt / 2), T, 1); }
          if (h && h.t < K.digFrames) { b.fillStyle = "#e8d2a0"; for (let i = 0; i < 4; i++) b.fillRect(x + 2 + ((h.t * 3 + i * 5) % 12), y + top - 2 - (i & 1), 1, 1); }
        } else if ((ch === "=" || (ch === "U" && !rubyOpen)) && sk.scene === "crystal") {   // hard carved stone (can't be dug); crystal steps glint inside it
          b.fillStyle = sk.beam; b.fillRect(x, y, T, T); b.fillStyle = sk.beamLight; b.fillRect(x, y, T, 1); b.fillStyle = sk.beamDark; b.fillRect(x, y + 7, T, 1); b.fillRect(x, y + T - 1, T, 1);
          b.fillRect(x + ((r & 1) ? 4 : 11), y, 1, 7); b.fillRect(x + ((r & 1) ? 11 : 4), y + 8, 1, 7); b.fillStyle = sk.rivet; b.fillRect(x + 1, y + 1, 2, 1); b.fillRect(x + 8, y + 9, 2, 1);
          if (ch === "U") { b.fillStyle = (f >> 4) & 1 ? sk.crysA : sk.crysB; b.fillRect(x + 6, y + 3, 4, 2); b.fillRect(x + 6, y + 10, 4, 2); }
        } else if (ch === "U") drawLadder(b, x, y, (f >> 3) & 1 ? sk.crysA : sk.crysB, sk.crysHi);
        else if (ch === "=") { b.fillStyle = sk.beam; b.fillRect(x, y, T, T); b.fillStyle = sk.beamLight; b.fillRect(x, y, T, 2); b.fillStyle = sk.rivet; b.fillRect(x + 3, y + 5, 2, 2); b.fillRect(x + 11, y + 5, 2, 2); b.fillRect(x + 3, y + 11, 2, 2); b.fillRect(x + 11, y + 11, 2, 2); b.fillStyle = sk.beamDark; b.fillRect(x, y + T - 1, T, 1); }
        else if (ch === "H") drawLadder(b, x, y, sk.ladder, sk.rung);
        else if (ch === "T") {   // trapdoor: a hatch set into the floor, with a ring. It looks like floor but won't hold anyone.
          b.fillStyle = sk.plank; b.fillRect(x, y, T, 5); b.fillStyle = sk.plankTop; b.fillRect(x, y, T, 2); b.fillStyle = sk.hatch || "#4a2a10";
          b.fillRect(x + 1, y + 1, T - 2, 1); b.fillRect(x + 1, y + 4, T - 2, 1); b.fillRect(x + 1, y + 1, 1, 4); b.fillRect(x + T - 2, y + 1, 1, 4);
          b.fillStyle = "#e0c080"; b.fillRect(x + 6, y + 2, 4, 1); b.fillRect(x + 6, y + 3, 1, 1); b.fillRect(x + 9, y + 3, 1, 1);
        }
        else if (ch === "-" && sk.scene === "hold") {   // a hammock slung between the ladders: taut ropes with the canvas sagging below
          b.fillStyle = sk.rope; b.fillRect(x, y + 3, T, 1); b.fillStyle = sk.hammock;
          for (let i = 0; i < T; i++) { const q = ((c * T + i) % 32) / 32; b.fillRect(x + i, y + 4, 1, 1 + Math.round(Math.sin(q * Math.PI) * 3)); }
          b.fillStyle = sk.hammockDark; for (let i = 0; i < T; i++) { const q = ((c * T + i) % 32) / 32; b.fillRect(x + i, y + 5 + Math.round(Math.sin(q * Math.PI) * 3), 1, 1); }
        }
        else if (ch === "-") { b.fillStyle = sk.rope; b.fillRect(x, y + 3, T, 1); b.fillStyle = sk.ropeDark; for (let i = 0; i < T; i += 3) b.fillRect(x + i, y + 4, 1, 1); }
      }
      if (exitOpen) exitCells.forEach(e => drawLadder(b, e.c * T, Y0 + e.r * T, (f >> 3) & 1 ? "#ffe27a" : sk.ladder, "#fff1b0"));
    }
    function drawLadder(b, x, y, side, rung) { b.fillStyle = side; b.fillRect(x + 3, y, 1, T); b.fillRect(x + 12, y, 1, T); b.fillStyle = rung; for (let i = 2; i < T; i += 4) b.fillRect(x + 4, y + i, 8, 1); }
    // Crystal Caves ending, on top of Danger Mountain: Rex climbs out with the ruby chest, the parrot swoops in and takes it,
    // carries it to Pete hiding behind a rock, and Pete laughs and runs off with it. (t = frames since the win.)
    let topBg;
    function rubyEnding(b, t) {
      const sk = layout.skin, f = G.S.frame, gy = 196;
      if (!topBg) {
        topBg = document.createElement("canvas"); topBg.width = W; topBg.height = H; const c = topBg.getContext("2d");
        const sky = c.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, "#3f7fcf"); sky.addColorStop(0.6, "#9fd3ff"); sky.addColorStop(1, "#d8f0ff"); c.fillStyle = sky; c.fillRect(0, 0, W, H);
        c.fillStyle = "rgba(255,255,255,.85)"; [[30, 40, 34], [150, 28, 44], [96, 70, 26]].forEach(([x, y, w]) => { c.fillRect(x, y, w, 6); c.fillRect(x + 6, y - 4, w - 14, 4); });
        c.fillStyle = "#7d8fb0"; for (let x = 0; x < W; x++) { const h = 40 + Math.abs(((x * 3) % 140) - 70) * 0.6; c.fillRect(x, H - h - 30, 1, h + 30); }   // far peaks
        c.fillStyle = "#2f5a2c"; for (let x = 0; x < W; x++) c.fillRect(x, H - 34 + Math.round(Math.sin(x / 9) * 3), 1, 40);   // jungle far below
        c.fillStyle = "#7a6a5a"; c.beginPath(); c.moveTo(0, H); c.lineTo(0, gy + 30); c.lineTo(30, gy + 4); c.lineTo(196, gy); c.lineTo(224, gy + 26); c.lineTo(224, H); c.fill();   // the summit
        c.fillStyle = "#968572"; c.fillRect(30, gy, 166, 3); c.fillStyle = "#5a4c3e"; for (let i = 0; i < 18; i++) c.fillRect(34 + i * 9 % 160, gy + 8 + (i * 7) % 40, 4, 2);
        c.fillStyle = "#1a1020"; c.fillRect(68, gy - 1, 20, 4); c.fillStyle = sk.crysA; c.fillRect(70, gy + 1, 2, 2); c.fillRect(84, gy + 1, 2, 2);   // the hole Rex dug out of (crystals glint inside)
        c.fillStyle = "#3a8ab0"; c.fillRect(0, H - 8, W, 8);
      }
      b.drawImage(topBg, 0, 0);
      const rx = 78, ry = gy - Math.max(0, Math.min(16, (t - 4) * 0.7)) + 16;   // Rex climbs up out of the hole
      const rock = (x) => { b.fillStyle = "#6a5c4e"; b.fillRect(x, gy - 30, 40, 30); b.fillRect(x + 4, gy - 36, 30, 6); b.fillRect(x + 10, gy - 40, 16, 4); b.fillStyle = "#857462"; b.fillRect(x + 4, gy - 36, 12, 3); b.fillRect(x + 2, gy - 28, 6, 14); b.fillStyle = "#4a3e34"; b.fillRect(x, gy - 2, 40, 2); b.fillRect(x + 30, gy - 26, 3, 20); };
      // the chest: Rex holds it up, the parrot carries it, Pete runs off with it
      const birdIn = t >= 110, grab = t >= 182, toPete = t >= 270;
      const hov = gy - 34;   // Joe t253u: the parrot swoops down until its feet touch the chest Rex holds up (chest top about gy - 27); it used to stop 28 px above it
      const bx = t < 110 ? -20 : t < 165 ? -20 + (rx + 20) * (t - 110) / 55 : t < 205 ? rx : t < 260 ? rx + (172 - rx) * (t - 205) / 55 : 172;
      const by = t < 165 ? 40 + (hov - 40) * Math.min(1, (t - 110) / 55) - Math.sin(Math.min(1, (t - 110) / 55) * Math.PI) * 20 : t < 205 ? hov + Math.sin(t / 5) : t < 260 ? hov - Math.sin((t - 205) / 55 * Math.PI) * 26 : hov;
      // Pete steps out from behind the rock, takes the chest, laughs, runs off to the right
      const pX = t < 236 ? 196 : t < 266 ? 196 - (196 - 166) * (t - 236) / 30 : t < 410 ? 166 : 166 + (t - 410) * 1.6;
      const peteVisible = pX < 240;
      if (t >= 266) rock(176);   // once he has stepped out, Pete is in front of the rock
      if (peteVisible) { if (t >= 410) G.drawCaptain(pX, gy, (f >> 3) & 1 ? "run" : "stand", false); else spr(b, G.SPR.cap, pX - 7, gy - 19, true); }
      if (t < 266) rock(176);
      // Rex
      b.save(); b.beginPath(); b.rect(0, 0, W, gy + 1); b.clip(); G.drawRex(t < 30 ? "climb" : "stand", rx, ry, t >= 205, t); b.restore();
      if (!grab) spr(b, SP.chest, rx - 5, ry - 27, false, CPAL);
      else if (!toPete) spr(b, SP.chest, bx - 5, by + 8, false, CPAL);
      else if (t < 410) spr(b, SP.chest, pX - 18, gy - 16, false, CPAL);
      else if (peteVisible) spr(b, SP.chest, pX - 5, gy - 30, false, CPAL);
      if (birdIn && !toPete) spr(b, (f >> 2) & 1 ? SP.bird : SP.bird2, bx - 5, by - 2, bx > 160, CPAL);
      if (toPete && t < 410) spr(b, (f >> 4) & 1 ? SP.bird : SP.bird2, pX - 1, gy - 28, true, CPAL);   // back on Pete's shoulder
      if (t > 4 && t < 600 && (f >> 3) % 4 === 0 && !grab) { b.fillStyle = "#fff"; b.fillRect(rx - 3 + ((f >> 5) % 8), ry - 30, 1, 1); }
      // what everyone says
      if (t >= 30 && t < 112) G.bubble(rx, ry - 30, "HOORAY! I GOT THE\nRUBY TREASURE!");
      if (t >= 165 && t < 215) G.bubble(bx + 10, by - 6, "I'LL TAKE THAT.\nSQUAWK!");
      if (t >= 205 && t < 262) G.bubble(rx, ry - 22, "HEY! MY RUBIES!");
      if (t >= 276 && t < 410) G.bubble(pX - 30, gy - 34, "HA, HA, HA! THANKS FOR\nEXTRACTING THAT FOR ME!\nHA, HA, HA!");
      if (t >= 420 && t < G.K.winFrames - 112) G.bubble(rx, ry - 22, (layout.rexLine != null ? layout.rexLine : "GOT TO CATCH THAT\nPIRATE PETE!"));
      peteWin = { t, x: pX, chest: !grab ? "rex" : !toPete ? "parrot" : "pete", visible: peteVisible };
    }
    let bg;
    const hooks = {
      knobs: DEFAULT_KNOBS, rex,
      coinTotal: () => gold.length,
      respawn: resetEntities,
      update,
      drawWorld(b) {
        if (!bg) bg = prerender(layout); b.drawImage(bg, 0, 0);
        const f = G.S.frame;
        if (layout.skin.lanterns) layout.skin.lanterns.forEach(([lx, ly], i) => {   // lanterns swinging with the ship
          const a = Math.sin(f / 46 + i * 1.7) * 0.28, len = ly - 13, x = lx + Math.sin(a) * len, y = 13 + Math.cos(a) * len;
          b.fillStyle = "#3a2410"; for (let k = 0; k <= 8; k++) b.fillRect(Math.round(lx + (x - lx) * k / 8), Math.round(13 + (y - 13) * k / 8), 1, 1);
          const gr = b.createRadialGradient(x, y + 3, 1, x, y + 3, 28); gr.addColorStop(0, "rgba(255,200,90,.38)"); gr.addColorStop(1, "rgba(255,200,90,0)"); b.fillStyle = gr; b.fillRect(x - 28, y - 25, 56, 56);
          b.fillStyle = "#2a1a0e"; b.fillRect(Math.round(x) - 3, Math.round(y), 6, 1); b.fillStyle = "#ffcc55"; b.fillRect(Math.round(x) - 2, Math.round(y) + 1, 4, 5); b.fillStyle = "#fff1b0"; b.fillRect(Math.round(x) - 1, Math.round(y) + 2, 2, 2);
        });
        drawTiles(b);
        gold.forEach(g => { if (g.got) return; if (g.ruby) { const x = g.c * T + 3, y = Y0 + g.r * T + 7; spr(b, SP.chest, x, y, false, CPAL); if ((f >> 3) % 3 === 0) { b.fillStyle = "#fff"; b.fillRect(x + 2 + ((f >> 5) % 6), y - 1, 1, 1); } } else G.drawCoin(g.c * T + 8, Y0 + g.r * T + 11); });
        guards.forEach(g => {
          if (g.poof > 0 && (f >> 2) & 1) return;
          if (g.kind === "bat") { spr(b, (f >> 3) & 1 ? SP.bat2 : SP.bat, g.x - 4, g.y - 12 + Math.round(Math.sin(f / 7 + g.id) * 2), false, CPAL); return; }
          if (g.kind === "gorilla") {
            const asleep = ((G.S.mode === "ready" || playT <= G.K.wakeFrames) && G.S.mode !== "win") || g.nap > 0, s = asleep ? SP.gorSleep : g.p < 1 && (g.anim >> 3) & 1 ? SP.gorW : SP.gor;
            if (g.trap > 0) { b.save(); b.beginPath(); b.rect(0, 0, W, g.y - 7); b.clip(); spr(b, s, g.x - 6, g.y - 16 + 6, g.face < 0, CPAL); b.restore(); if ((f >> 4) & 1) { b.font = G.fontS; b.fillStyle = "#ffd23f"; b.fillText("!", g.x - 1, g.y - 14); } }
            else if (g.mv === "climb" || g.mv === "out") spr(b, s, g.x - 6, g.y - 16, ((g.anim >> 3) & 1) === 1, CPAL);
            else spr(b, s, g.x - 6, g.y - 16, g.face < 0, CPAL);
            if (asleep) { const zy = g.y - 20 - ((f >> 3) % 4); spr(b, SP.z, g.x + 4, zy, false); }
            return;
          }
          if (g.kind === "rat") { const s = g.p < 1 && (g.anim >> 2) & 1 ? SP.ratW : SP.rat;
            if (g.trap > 0) { b.save(); b.beginPath(); b.rect(0, 0, W, g.y - 3); b.clip(); spr(b, s, g.x - 4, g.y - 5 + 3, g.face > 0); b.restore(); }
            else spr(b, s, g.x - 4, g.y - 5, g.face > 0); return; }
          const asleep = ((G.S.mode === "ready" || playT <= G.K.wakeFrames) && G.S.mode !== "win") || g.nap > 0;
          const s = asleep ? SP.guardSleep : g.p < 1 && (g.anim >> 3) & 1 ? SP.guardW : SP.guard;
          if (g.trap > 0) { b.save(); b.beginPath(); b.rect(0, 0, W, g.y - 7); b.clip(); spr(b, s, g.x - 5, g.y - 16 + 6, g.face < 0); b.restore(); if ((f >> 4) & 1) { b.font = G.fontS; b.fillStyle = "#ffd23f"; b.fillText("!", g.x - 1, g.y - 14); } }
          else if (g.mv === "climb" || g.mv === "out") { spr(b, s, g.x - 5, g.y - 16, ((g.anim >> 3) & 1) === 1); }
          else spr(b, s, g.x - 5, g.y - 16, g.face < 0);
          if (asleep) { const zy = g.y - 20 - ((f >> 3) % 4); spr(b, SP.z, g.x + 3, zy, false); }
        });
      },
      drawRex(b) {
        const onLadder = isLadder(rex.c, rex.r) && (rex.mv === "climb" || rex.p >= 1) && !(rex.p >= 1 && supported({}, rex.c, rex.r) && isSolid(rex.c, rex.r + 1) && rex.mv !== "climb");
        const st = rex.digT > 0 ? "stand" : isRope(rex.c, rex.r) || (rex.p < 1 && isRope(rex.tc, rex.tr)) ? "hang" : rex.mv === "climb" && (rex.p < 1 || isLadder(rex.c, rex.r)) ? "climb" : rex.mv === "fall" && rex.p < 1 ? "jump" : rex.p < 1 ? "walk" : onLadder && rex.mv === "climb" ? "climb" : "stand";
        G.drawRex(st, rex.x, rex.y, rex.face < 0, rex.anim);
        if (rex.digT > 0) { b.fillStyle = "#cfd6e0"; const hx = rex.x + rex.face * 7; b.fillRect(hx - 1, rex.y - 9, 3, 1); b.fillRect(hx + rex.face * 2, rex.y - 9 + (rex.digT & 2 ? 2 : 0), 1, 6); }
      },
      drawFront(b) {
        const S = G.S, K = G.K;
        if (layout.intro && S.mode === "ready" && !S.deaths && K.introFrames && S.t > 15) G.bubble(rex.x, rex.y - 22, layout.intro);
      },
      winStep(t) { if (layout.rubyEnding) { if (t === 150 || t === 180) G.sfx("bump"); if (t === 290 || t === 330 || t === 370) G.sfx("clomp"); } if (layout.footsteps && t >= 40 && t <= 200 && (t - 40) % 32 === 0) G.sfx("clomp"); },
      drawWin(b, t) {
        // Pete is never seen in the hold. On the last Treasure Hold level we hear his footsteps going up the ladder above.
        peteWin = null;
        if (layout.rubyEnding) return rubyEnding(b, t);
        if (!layout.footsteps) return;
        const ex = exitCells.length ? exitCells[0].c * T + 8 : rex.x;
        const tx = ex > W / 2 ? ex - 44 : ex + 12;   // the words sit on the open side of the ladder
        for (let k = 0; k < 6; k++) {   // CLOMP... CLOMP... boot prints going up the ladder above the hold, with a little dust shaken loose
          const t0 = 40 + k * 32, u = t - t0; if (u < 0 || u > 60) continue;
          const y = Math.max(16, rex.y + 10 - k * 3 - u * 0.25);
          b.globalAlpha = Math.max(0, 1 - u / 60); spr(b, SP.boot, ex - 2 + (k & 1 ? 3 : -3), y - 6, (k & 1) === 0);
          b.font = G.fontS; b.fillStyle = "#000"; b.fillText("CLOMP!", tx + 1, y + 6 + (k & 1) * 6); b.fillStyle = "#f3e2b8"; b.fillText("CLOMP!", tx, y + 5 + (k & 1) * 6);
          b.globalAlpha = 1;
          b.fillStyle = "#cdb48a"; for (let i = 0; i < 5; i++) b.fillRect(ex - 20 + ((k * 37 + i * 11) % 40), 14 + ((u * 1.5 + i * 9) % 60), 1, 2);
        }
        if (t > 220 && t < G.K.winFrames - 100) G.bubble(rex.x, rex.y - 22, (layout.footLine != null ? layout.footLine : "FOOTSTEPS! PETE'S GOING UP!"));
      },
      api: g2 => ({
        applyCollected(idxs) { (idxs || []).forEach(i => { if (gold[i] && !gold[i].got) { gold[i].got = true; g2.S.coins++; if (gold[i].ruby) rubyOpen = true; } }); if (gold.length && gold.every(q => q.got)) exitOpen = true; },
        rubyOpen: () => rubyOpen,
        teleport(c, r) { Object.assign(rex, { c, r, tc: c, tr: r, p: 1, mv: null, digT: 0 }); px(rex); collect(); },
        holdGuards(v) { guardsOn = !v; },
        guards: () => guards, holes: () => [...holes.values()], gold, exitOpen: () => exitOpen, grid,
        collectAllBut(n) { let left = n; gold.forEach(g => { if (!g.got) { if (left > 0) { left--; } else { g.got = true; G.S.coins++; } } }); },
        peteWin: () => peteWin,
        placeGuard(i, c, r) { const g = guards[i]; Object.assign(g, { c, r, tc: c, tr: r, p: 1, trap: 0, poof: 0 }); px(g); },
        pressDig(d) { return dig(d); }, T, Y0,
        // search-bot helpers: step without drawing, rewindable snapshots, and the grid rules
        tick(n) { for (let i = 0; i < n; i++) g2.stepOnly(); },
        snapshot() { return { S: Object.assign({}, g2.S, { fx: [] }), rex: Object.assign({}, rex), guards: guards.map(q => Object.assign({}, q)), holes: [...holes.values()].map(h => Object.assign({}, h)),
          gold: gold.map(q => q.got), exitOpen, rubyOpen, playT, guardsOn, input: Object.assign({}, g2.input), held: Object.assign({}, held), turnKey }; },
        restore(sn) { Object.assign(g2.S, sn.S, { fx: [] }); Object.assign(rex, sn.rex); guards = sn.guards.map(q => Object.assign({}, q)); holes = new Map(sn.holes.map(h => [key(h.c, h.r), Object.assign({}, h)]));
          sn.gold.forEach((v, i) => { gold[i].got = v; }); exitOpen = sn.exitOpen; rubyOpen = !!sn.rubyOpen; playT = sn.playT; guardsOn = sn.guardsOn; Object.assign(g2.input, sn.input); if (sn.held) Object.assign(held, sn.held); turnKey = sn.turnKey || null; },
        rules: { tile, diggable, isSolid, isLadder, isRope, holeOpen, supported: (c, r) => supported({}, c, r), COLS, ROWS }
      })
    };
    G = makeGame(canvas, layout, opts, hooks);
    G.api.pressDig = d => { if (G.S.mode === "ready" && G.K.introFrames && !G.S.deaths) { G.input.jumpQ = 8; return false; } return dig(d); };   // a dig tap skips the intro line
    return G.api;
  }
  return { W, H, DEFAULT_KNOBS, create, parse };
})();

const CAVE_SKIN_HOLD = { wall: "#2a1a0e", wall2: "#2f1f12", wallLine: "#1c1008", rib: "#3d2614", plank: "#a8703a", plankTop: "#d29a5a", plankDark: "#6b3e1f", nail: "#e0c080",
  beam: "#4b4f5a", beamLight: "#7a808c", beamDark: "#2f323a", rivet: "#9aa0ac", ladder: "#d8b27a", rung: "#e9cc94", rope: "#d8b27a", ropeDark: "#8a6a3a" };
const CAVE_SKIN_TREASURE = Object.assign({}, CAVE_SKIN_HOLD, { scene: "hold", hammock: "#8a7a5a", hammockDark: "#6a5a3e", sack: "#7a6a4a", sackDark: "#5a4a30", barrel: "#4a2e16", barrelBand: "#24242a",
  crateBack: "#33210f", crate: "#b07a40", crateDark: "#6b4420", crateTop: "#d8a868", hatch: "#3a2410", lanterns: [[44, 42], [120, 34], [196, 42]] });
const CAVE_LAYOUTS = {
  shipsHold: {
    title: "The Ship's Hold", hint: "GET ALL THE GOLD! DIG TO TRAP", winLine: "UP TO THE CROW'S NEST!", capLine: "HEY! THAT BE ME GOLD!",
    skin: CAVE_SKIN_HOLD,
    map: [
      "......S.......",
      "......S.......",
      ".$....S..G..$.",
      "#H####=####H##",
      ".H---------H..",
      ".H.........H..",
      ".H..$......H.$",
      "###H######H###",
      "...H......H...",
      "...H------H...",
      ".$.H......H.$.",
      "#####H##==##H#",
      ".....H......H.",
      ".....H......H.",
      ".R...H..$.G.H."
    ],
    knobs: { guardFrames: 14 }
  }
};
// ---- The Treasure Hold (landmark 3): four holds below deck, sleepy deckhands, rats on the first two. Pete is never seen here.
Object.assign(CAVE_LAYOUTS, {
  // L1 The Lower Hold: 2 floors, 1 deckhand and a rat. Learn to dig: trap the rat, and dig down to the buried gold.
  lowerHold: { title: "The Lower Hold", hint: "SPACEBAR TO DIG.", intro: "", trapText: "HEY!", skin: CAVE_SKIN_TREASURE,
    map: [
      "...........S..",
      "...........S..",
      "...........S..",
      "...........S..",
      "...........S..",
      "...........S..",
      "...........S..",
      ".$......G..S.$",
      "####H######H##",
      "....H......H..",
      "....H......H..",
      ".R..H....Q.H..",
      "####H###C##H##",
      "........$..H..",
      "=============="
    ],
    knobs: { guardFrames: 17, wakeFrames: 170, napEvery: 420, napFrames: 260, ratFrames: 14, holeFrames: 380, introFrames: 230 } },
  // L2 Crate Stacks: the gold is buried under two layers of crates. Dig, drop, dig again.
  crateStacks: { title: "Crate Stacks", hint: "", trapText: "WHAT?", skin: CAVE_SKIN_TREASURE,
    map: [
      ".S............",
      ".S............",
      ".S............",
      ".S.$..G.....$.",
      "#H###########H",
      ".H...........H",
      ".H...........H",
      ".H##CCCCCC...H",
      ".H..C.$......H",
      ".H..CCCCCC...H",
      ".H..C..$.....H",
      "#H##CCCCCC###H",
      ".HR....Q.....H",
      "##############",
      "=============="
    ],
    knobs: { guardFrames: 15, wakeFrames: 140, napEvery: 480, napFrames: 220, ratFrames: 12, holeFrames: 360 } },
  // L3 Hammock Ropes: hand over hand above the ballast floor, drop down to the gold. 2 deckhands.
  hammockRopes: { title: "Hammock Ropes", hint: "HAND OVER HAND! PRESS DOWN TO DROP", trapText: "YIKES!", skin: CAVE_SKIN_TREASURE,
    map: [
      "......S.......",
      "......S.......",
      "......S.......",
      "......S.......",
      ".$....S....G.$",
      "##H###=####H##",
      "..H........H..",
      "..H--------H..",
      "..H........H..",
      "..H.$....$.H..",
      "..H.=....=.H..",
      ".RH........H.G",
      "####CCCCCC##H#",
      "=..$..$.....H=",
      "=============="
    ],
    knobs: { guardFrames: 14, wakeFrames: 120, napEvery: 520, napFrames: 200, holeFrames: 340 } },
  // L4 Cargo Maze: dead ends, a hidden trapdoor into the gold vault, 3 deckhands. Then Pete's footsteps go up the ladder.
  cargoMaze: { title: "Cargo Maze", hint: "FIND THE TRAPDOOR!", trapText: "UH OH!", footsteps: true, footLine: "FOOTSTEPS ABOVE!\nSOUNDS LIKE PIRATE PETE!",
    winLine: "", skin: CAVE_SKIN_TREASURE,
    map: [
      "............S.",
      "............S.",
      "............S.",
      ".$..........S$",   // Joe 2026-12-02 pm (t185u: "almost impossible"): the top-row deckhand is gone (2 deckhands now, not 3)
      "#H####=#####H#",
      ".H......=...H.",
      ".H.$..G.=.$.H.",
      "#H###T######H#",
      "=H=...$..=..H.",
      "#H########..H.",   // Joe 2026-12-02 (t182u): was "#H####.###..H.": the gold above sat over a one-block pit Rex could not climb out of
      ".H....#.....H.",
      ".H.......C..H.",
      ".HR....GCC.$H.",   // the deckhand by Rex's start moved 3 tiles away
      "##############",
      "=============="
    ],
    // Joe 2026-12-02 (a huge jump from L3), then pm "almost impossible": 2 deckhands (was 3), slower (guardFrames 15 -> 16), 3.3 s asleep at the start (wake 150 -> 200), naps more often and longer, holes last longer
    knobs: { guardFrames: 16, wakeFrames: 200, napEvery: 380, napFrames: 270, holeFrames: 400, winFrames: 430 } }
});
const CAVE_BY_LEVEL = ["lowerHold", "crateStacks", "hammockRopes", "cargoMaze"];
// ---- Crystal Caves (landmark 8): deep inside Skull Rock / Danger Mountain. Gorilla Guardians, cave bats, hard stone, the ruby chest.
const CAVE_SKIN_CRYSTAL = { scene: "crystal", clear: "#0c0818", wall: "#1a1030", wall2: "#0e0a1e", wallLine: "#0a0614", wallSpeck: "#2a1c46",
  plank: "#5a3e5e", plankTop: "#7a5a86", plankDark: "#3e2a44", nail: "#7fe8ff", mossy: "#4a8a6a",
  beam: "#4a4e66", beamLight: "#7a80a0", beamDark: "#2c2e40", rivet: "#9aa0c0", ladder: "#c9a46a", rung: "#e6c88e", rope: "#c9a46a", ropeDark: "#7a5a32",
  crysA: "#b27cff", crysB: "#4fe0d8", crysHi: "#f2e6ff", glowA: "rgba(178,124,255,.32)", glowB: "rgba(79,224,216,.28)", glowM: "rgba(140,255,170,.30)",
  stem: "#d8e8c8", cap: "#5af0a0", capHi: "#c8ffe0", pool: "#2a6a9a", poolHi: "#8fe0ff" };
Object.assign(CAVE_LAYOUTS, {
  // L1 Glowing Tunnels: dirt and hard-stone shelves, 1 Gorilla Guardian. Dig down through the dirt for the buried gold.
  glowTunnels: { title: "Glowing Tunnels", hint: "STONE CAN'T BE DUG! DIG THE DIRT", intro: "WATCH OUT FOR THE\nGORILLA GUARDIANS!", trapText: "HOO HOO, BOO HOO!", guardKind: "gorilla", skin: CAVE_SKIN_CRYSTAL,
    map: [
      "..........S...",
      "..........S...",
      ".$........S.$.",
      "##H#######=#H#",
      "..H.........H.",
      "..H...$..G..H.",
      "##H####=######",
      "..H...........",
      "..H...$....$..",
      "======#=#==H==",
      "...........H..",
      ".R.....$...H..",
      "#####=#####H##",
      "..$........H..",
      "=============="
    ],
    knobs: { guardFrames: 15, wakeFrames: 140, napEvery: 540, napFrames: 200, holeFrames: 360, introFrames: 230 } },   // Joe 2026-12-02 pm (t185u): LM8 L1-3 too easy; the old L4 difficulty is now L2, L1 a bit easier than that, L3 a bit harder, L4 harder still
  // L2 Crisscross Tunnels: ladders that switch sides, ropes over the bat runs, 1 gorilla and 2 bats
  crissCross: { title: "Crisscross Tunnels", hint: "STEER CLEAR OF BATS!", trapText: "BOO HOO HOO!", guardKind: "gorilla", skin: CAVE_SKIN_CRYSTAL,
    map: [
      ".S............",
      ".S............",
      ".S..$....$....",
      "#H####=####H##",
      ".H.........H..",
      ".H--------.H..",
      ".H....B....H.$",
      "##H###=##H####",
      "..H......H....",
      ".$H..$...H.B.$",
      "##H#####=H####",
      "..H.---------.",
      ".RH......G..$.",
      "###########=##",
      "=============="
    ],
    knobs: { guardFrames: 14, wakeFrames: 120, napEvery: 600, napFrames: 180, holeFrames: 340, batFrames: 20 } },
  // L3 The Crystal Room: a sealed room of gold. Dig in from above, dig down through its floor, climb out. 2 gorillas.
  crystalRoom: { title: "The Crystal Room", hint: "", trapText: "BOO HOO HOO!", guardKind: "gorilla", skin: CAVE_SKIN_CRYSTAL,
    map: [
      "............S.",
      "............S.",
      ".$..........S$",
      "#H##########H#",
      ".H..........H.",
      ".H..$...G...H.",
      "=H==######==H=",
      ".H=........=H.",
      ".H=.$....$.=H.",
      ".H===##=====H.",
      ".H...$.B$...H.",
      "#H#########=H#",
      ".H..........H.",
      ".H.R.$...G..H.",
      "=============="
    ],
    // Joe 2026-12-02 (L3 easier than L2): + a bat on the lower gold row, guardFrames 15 -> 14, wakeFrames 130 -> 115, napEvery 520 -> 560, batFrames 20
    knobs: { guardFrames: 13, wakeFrames: 100, napEvery: 700, napFrames: 160, holeFrames: 330, batFrames: 18 } },
  // L4 The Ruby Chamber: dig down two floors to the ruby treasure chest; crystal steps light up to climb out. 2 gorillas and a bat.
  rubyChamber: { title: "The Ruby Chamber", hint: "DIG DOWN TO THE RUBY TREASURE!", trapText: "BOO HOO HOO!", guardKind: "gorilla", skin: CAVE_SKIN_CRYSTAL, rubyEnding: true,
    winLine: "CATCH THAT PIRATE PETE!",
    map: [
      "......S.......",
      "......S.......",
      ".$....S.....$.",
      "#H####=#####H#",
      ".H.....B....H.",
      ".H..$..G....H.",
      "#H#######=##H#",
      ".H..........H.",
      ".HR..$.....GH.",
      "=H===##==U==H=",
      ".H.=.....U=.H.",
      ".H$===##=U=$H.",
      "=H==.....U==H=",
      ".H.=..K..U=.H.",
      "=============="
    ],
    knobs: { guardFrames: 12, wakeFrames: 85, napEvery: 800, napFrames: 140, holeFrames: 320, batFrames: 16, winFrames: 640 } }
});
const CRYSTAL_BY_LEVEL = ["glowTunnels", "crissCross", "crystalRoom", "rubyChamber"];
/*CAVE-END*/
