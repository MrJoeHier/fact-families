/*CLIMB-START*/
/* Climb arcade engine (Donkey Kong style). Engine + data: a layout object holds floors, ladders, coins, skin and
   difficulty knobs, so later Climb stops (5, 10, other episodes) are new data only. Draws pixel art into a 224x256 buffer.
   Floors can be split into segments with gaps to jump (cannonballs drop through the gaps). A ladder with broken: true is
   missing its middle rungs: Rex can't climb it, but cannonballs still roll down it. knobs.bounceEvery = n makes every n-th
   cannonball a red bouncer that hops as it rolls (run under it when it's high, or jump it when it's low).
   Crow's Nest extras (all data, off unless set):
   - skin.scene "mast": stormy sky, the big main mast with shrouds and sails behind yardarm girders, rope ladders.
     skin.rain = raindrops, skin.lightning = flash every n frames.
   - knobs.barrelEvery = n: every n-th throw is a rolling barrel instead of a cannonball (same rules).
   - layout.mop = { floor, x }: grab the mop to swish away barrels, cannonballs and gulls for knobs.mopFrames (a kid-safe hammer).
   - knobs.gullEvery: a seagull swoops along Rex's yardarm, dipping low and high (jump it low, walk under it high).
   - layout.sails = [{ floor, x1, x2, dir, period, phase }]: a loose sail flaps and its gusts push Rex sideways.
   - knobs.sway = px: the storm sways the mast, so every yardarm tilts back and forth (period knobs.swayPeriod).
   - layout.capExit: "climb" (Pete climbs a rope out the top) or "crowsNest" (Pete swings away from the crow's nest,
     then "Who's steering the ship?", the mast sways, and the ship hits a reef). Default: Pete grabs the map and swings off. */
const ClimbEngine = (() => {
  const W = 224, H = 256, BR = 4.5, CRASH_T = 300; // field size, cannonball radius, Crow's Nest ending: the crash frame (2 s after the mast starts to sway)
  const DEFAULT_KNOBS = {
    rexSpeed: 1.0, climbSpeed: 0.75, jumpV: -2.45, gravity: 0.14, ladderGrab: 5, hitR: 3.3,
    ballSpeed: 0.8, ballFallVX: 0.5, ballLadderSpeed: 1.0, ladderChance: 0.25, maxBalls: 5,
    throwEvery: 165, throwJitter: 45, firstThrow: 100, windup: 24,
    readyFrames: 75, dieFrames: 110, invulnFrames: 60, winFrames: 270, overFrames: 100,
    jumpPoints: 100, coinPoints: 500, bounceEvery: 0, bounceH: 20, bouncePeriod: 46,
    barrelEvery: 0, mopFrames: 420, mopReach: 13, mopPoints: 300, gullEvery: 0, gullFirst: 150, gullSpeed: 0.85, sailPush: 0.5, sway: 0, swayPeriod: 300
  };
  const PAL = { d: "#7a4a22", D: "#4a2a10", c: "#a8703a", H: "#6b3e1f", S: "#f1c27d", B: "#3b2412", E: "#1a1a1a", K: "#c8b273", k: "#9c8a52", G: "#5d7a3a", P: "#6b5232", O: "#3a2a1a",
    T: "#1d1d24", W: "#f2f2f2", R: "#c0392b", r: "#a8321f", Y: "#f3c65a", N: "#2c3e6b", L: "#151519", l: "#8a8fa0", g: "#3fae49", y: "#ffd23f", e: "#e74c3c", o: "#c98a12", h: "#ff4d6d" };
  const TOP = ["...HHHH...", "..HHHHHHH.", "..HHSSSSH.", "..HSSSESS.", "..HSSSSSS.", "..HBSSSSB.", "...BBBBB..", "...GGGGG..",
    "..KKKKKKK.", ".KKKkKKKKS", ".SKKkKKKK.", "..KKkKKK.."];
  const SPR = {
    stand: TOP.concat(["..PPPPPP..", "..PP..PP..", "..PP..PP..", "..OOO.OOO."]),
    walk: TOP.concat(["..PPPPPP..", ".PP...PP..", "PP.....PP.", "OO.....OOO"]),
    jump: TOP.concat(["..PPPPPP..", ".PPP..PPP.", "OO......OO", ".........."]),
    climb: ["S..HHHH...", "S.HHHHHH..", "K.HHHHHH..", "K.HHHHHH..", "KKHHHHHH.S", ".KKHHHH..S", "..KGGGGKKK", "..KKKKKK.K",
      "..KKKKKK..", "..KKKKKK..", "..KKKKKK..", "..KKKKKK..", "..PPPPPP..", "..PP..PP..", "..PP..PP..", "..OO..OO.."],
    cap: ["....TTTTTT....", "..TTTTTTTTTT..", "TTTTTTWWTTTTTT", "....SSSSSS....", "....SESSES....", "....SSSSSS....", "...BBBBBBBB...",
      "....BBBBBB....", "..RRRRRRRRRR..", ".RRRYRRRRYRRR.", ".RRRRRRRRRRRR.", "SRRRRRRRRRRRRS", ".RRRRYRRYRRRR.", "..RRRRRRRRRR..",
      "..LLLLYYLLLL..", "...NNN..NNN...", "...NNN..NNN...", "...NNN..NNN...", "..OOOO..OOOO.."],
    capUp: ["S...TTTTTT...S", "S.TTTTTTTTTT.S", "RTTTTTWWTTTTTR", "R...SSSSSS...R", "R...SESSES...R", "RR..SSSSSS..RR", ".RRBBBBBBBBRR.",
      "..RRBBBBBBRR..", "..RRRRRRRRRR..", "..RRYRRRRYRR..", "..RRRRRRRRRR..", "..RRRRRRRRRR..", "..RRRYRRYRRR..", "..RRRRRRRRRR..",
      "..LLLLYYLLLL..", "...NNN..NNN...", "...NNN..NNN...", "...NNN..NNN...", "..OOOO..OOOO.."],
    parrot: [".ee...", "eeey..", ".ggg..", ".gggg.", "..g.g."], parrot2: [".ee...", "eeey..", "gggggg", ".ggg..", "..g.g."],
    bball: ["..rrrrr..", ".rrrrrrr.", "rrRRrrrrr", "rrRrrrrrr", "rrrrrrrrr", "rrrrrrrrr", "rrrrrrrrr", ".rrrrrrr.", "..rrrrr.."],
    ball: ["..LLLLL..", ".LLLLLLL.", "LLllLLLLL", "LLlLLLLLL", "LLLLLLLLL", "LLLLLLLLL", "LLLLLLLLL", ".LLLLLLL.", "..LLLLL.."],
    coin: [".yyyyy.", "yyYyyyy", "yYyyyyy", "yYyyyyy", "yyyyyyy", "yyyyyoy", ".yyyyy."], coinThin: ["..yyy..", "..yYy..", "..yYy..", "..yYy..", "..yyy..", "..yoy..", "..yyy.."],
    heart: [".hh.hh.", "hhhhhhh", "hhhhhhh", ".hhhhh.", "..hhh..", "...h..."],
    map: ["WWWWWWWWWW", "WYYYYYYYYW", "WY.e..Y.YW", "WYY..YY.YW", "WY..YY.eYW", "WYYYYYYYYW", "WWWWWWWWWW"],
    star: ["..y..", ".yyy.", "yyyyy", ".yyy.", ".y.y."],
    barrel: ["..ddddd..", ".dDdddDd.", "dcDccDcd.", "dDDDDDDDd", "dcDccDccd", "dDDDDDDDd", "dcDccDccd", ".dDdddDd.", "..ddddd.."],
    mop: ["...P.", "...P.", "...P.", "...P.", "...P.", "...P.", "...P.", "..PPP", ".WWWW", "WWWWW", "W.W.W"],
    gullUp: ["W.......W", ".WW...WW.", "...WWWWy.", "....W...."], gullDn: [".........", "...WWWWy.", ".WWW.WWW.", "W.......W"]
  };
  function spr(c, s, x, y, flip) {
    const w = s[0].length;
    for (let r = 0; r < s.length; r++) for (let i = 0; i < w; i++) {
      const ch = s[r][flip ? w - 1 - i : i]; if (ch === ".") continue;
      c.fillStyle = PAL[ch] || ch; c.fillRect(Math.round(x) + i, Math.round(y) + r, 1, 1);
    }
  }
  function mkFloors(layout) { return layout.floors.map(f => Object.assign({}, f, { y: x => f.yl + (f.yr - f.yl) * (x - f.x1) / (f.x2 - f.x1) })); }
  function flowDir(f, cur) { const d = f.y(f.x2) - f.y(f.x1); return d < -0.5 ? -1 : d > 0.5 ? 1 : (f.flow || cur || 1); }
  function seeded(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

  // Static background: sky, harbor silhouettes, floors, ladders (skin colors come from the layout).
  function prerender(layout, floors, dynamic) {
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const c = cv.getContext("2d"), sk = layout.skin, r = seeded(7);
    const bands = sk.sky; for (let i = 0; i < bands.length; i++) { c.fillStyle = bands[i]; c.fillRect(0, Math.floor(i * H / bands.length), W, Math.ceil(H / bands.length) + 1); }
    if (sk.scene === "mast") { mastScene(c, layout, floors, r); if (!dynamic) drawRig(c, layout, floors); return cv; }
    for (let i = 0; i < 60; i++) { c.fillStyle = r() < .3 ? "#fff6c8" : "#9fb4d8"; c.fillRect(Math.floor(r() * W), 14 + Math.floor(r() * 150), 1, 1); }
    c.fillStyle = sk.moon; c.beginPath(); c.arc(196, 34, 10, 0, 7); c.fill(); c.fillStyle = sk.sky[0]; c.beginPath(); c.arc(192, 31, 9, 0, 7); c.fill();
    c.fillStyle = sk.silhouette; // ship hull + masts (left, far)
    c.fillRect(6, 226, 62, 8); c.fillRect(12, 222, 50, 4); c.fillRect(30, 182, 2, 40); c.fillRect(48, 192, 2, 30);
    c.fillRect(22, 186, 18, 12); c.fillRect(42, 196, 14, 10);
    c.fillRect(214, 20, 4, 226); c.fillRect(150, 20, 70, 3); c.fillRect(150, 23, 1, 26); // crane tower + arm
    for (let y = 26; y < 240; y += 10) { c.fillRect(212, y, 8, 1); }
    drawRig(c, layout, floors);
    return cv;
  }
  // the ship's main mast in a storm: clouds, shrouds, sails hanging under each yardarm (drawn behind the girders)
  function mastScene(c, layout, floors, r) {
    const sk = layout.skin, mx = layout.mastX || 112;
    for (let i = 0; i < 14; i++) { const x = Math.floor(r() * W), y = 14 + Math.floor(r() * 70), w = 30 + Math.floor(r() * 40); c.fillStyle = i & 1 ? sk.cloud : sk.cloud2; c.fillRect(x - w / 2, y, w, 6); c.fillRect(x - w / 3, y - 4, w * 0.6, 5); }
    c.fillStyle = sk.shroud; for (const [x0, x1] of [[2, mx - 6], [222, mx + 6], [40, mx - 6], [184, mx + 6]]) for (let k = 0; k <= 60; k++) c.fillRect(Math.round(x0 + (x1 - x0) * k / 60), Math.round(246 - 216 * k / 60), 1, 1);
    floors.forEach((f, i) => {   // a sail under every middle yardarm, billowing toward the viewer
      if (i === 0 || i === layout.goalFloor || f.x2 - f.x1 < 50) return;
      const x1 = f.x1 + 6, x2 = f.x2 - 6, y1 = Math.min(f.yl, f.yr) + 6, below = floors.filter(g => g.yl > f.yl + 10 && g.x1 < x2 && g.x2 > x1).map(g => Math.min(g.yl, g.yr));
      const y2 = Math.min(y1 + 26, below.length ? Math.min(...below) - 12 : y1 + 26); if (y2 - y1 < 8) return;
      for (let x = x1; x < x2; x++) { const q = (x - x1) / (x2 - x1), bot = y2 + Math.sin(q * Math.PI) * 4, top = f.y(Math.min(f.x2, Math.max(f.x1, x))) + 6;
        c.fillStyle = sk.sail; c.fillRect(x, top, 1, bot - top); c.fillStyle = sk.sailShade; c.fillRect(x, bot - 2, 1, 2); if ((x - x1) % 22 === 0) c.fillRect(x, top, 1, bot - top); }
    });
    c.fillStyle = sk.mast; c.fillRect(mx - 6, 0, 12, 246); c.fillStyle = sk.mastLight; c.fillRect(mx - 4, 0, 2, 246); c.fillStyle = sk.mastDark; c.fillRect(mx + 4, 0, 2, 246);
    for (let y = 30; y < 240; y += 44) { c.fillStyle = sk.mastDark; c.fillRect(mx - 7, y, 14, 3); c.fillStyle = sk.mastLight; c.fillRect(mx - 7, y, 14, 1); }
  }
  // girders (yardarms or harbor beams) and ladders (rope ladders on the mast). Used once for the static background, or every frame when the mast sways.
  function drawRig(c, layout, floors) {
    const sk = layout.skin;
    floors.forEach((f, idx) => {
      if (sk.scene === "mast" && idx > 0) {   // a round yardarm spar with iron bands
        for (let x = f.x1; x < f.x2; x += 4) { const w = Math.min(4, f.x2 - x), y = Math.round(f.y(x + w / 2));
          c.fillStyle = sk.yard; c.fillRect(x, y, w, 5); c.fillStyle = sk.yardTop; c.fillRect(x, y, w, 1); c.fillStyle = sk.yardDark; c.fillRect(x, y + 4, w, 1);
          if ((x - f.x1) % 32 === 16) { c.fillStyle = sk.band; c.fillRect(x, y, 2, 5); } }
        c.fillStyle = sk.yardDark; c.fillRect(f.x1, Math.round(f.y(f.x1)) + 1, 1, 3); c.fillRect(f.x2 - 1, Math.round(f.y(f.x2)) + 1, 1, 3);
        return;
      }
      for (let x = f.x1; x < f.x2; x += 8) {
        const w = Math.min(8, f.x2 - x), y = Math.round(f.y(x + w / 2));
        c.fillStyle = sk.plank; c.fillRect(x, y, w, 6); c.fillStyle = sk.plankTop; c.fillRect(x, y, w, 1);
        c.fillStyle = sk.plankDark; c.fillRect(x, y + 5, w, 1); c.fillRect(x, y + 1, 1, 4); c.fillStyle = sk.nail; c.fillRect(x + 4, y + 2, 1, 1);
      }
      if (idx === 0) for (let x = 8; x < W; x += 32) { c.fillStyle = sk.plankDark; c.fillRect(x, Math.round(f.y(x)) + 6, 3, 12); }
    });
    layout.ladders.forEach(L => {
      const top = Math.round(floors[L.b].y(L.x)), bot = Math.round(floors[L.a].y(L.x));
      if (sk.ropeLadders) {   // rope ladder: two wavy side ropes and knotted rungs; a broken one has snapped, dangling ends
        const g1 = L.broken ? top + Math.round((bot - top) * 0.3) : bot, g2 = L.broken ? top + Math.round((bot - top) * 0.72) : bot;
        const side = (y0, y1, dx) => { for (let y = y0; y < y1; y++) c.fillRect(L.x + dx + (((y >> 2) & 1) && dx < 0 ? 0 : 0), y, 1, 1); };
        c.fillStyle = sk.ladder; side(top, g1, -4); side(top, g1 - (L.broken ? 3 : 0), 3);
        c.fillStyle = sk.rung; for (let y = top + 3; y < g1 - 2; y += 4) { c.fillRect(L.x - 3, y, 6, 1); c.fillRect(L.x - 4, y, 1, 1); c.fillRect(L.x + 3, y, 1, 1); }
        if (L.broken) { c.fillStyle = sk.ladder; side(g2 + 3, bot, -4); side(g2, bot, 3); c.fillStyle = sk.rung; for (let y = g2 + 4; y < bot; y += 4) c.fillRect(L.x - 3, y, 6, 1);
          c.fillStyle = sk.ladder; c.fillRect(L.x - 4, g1, 1, 4); c.fillRect(L.x - 3, g1 + 3, 1, 2); c.fillRect(L.x + 3, g2 - 4, 1, 4); }
        return;
      }
      if (L.broken) {   // missing middle: two stubs with snapped rails and a dangling rung
        const g1 = top + Math.round((bot - top) * 0.3), g2 = top + Math.round((bot - top) * 0.7);
        c.fillStyle = sk.ladder; c.fillRect(L.x - 4, top, 1, g1 - top); c.fillRect(L.x + 3, top, 1, g1 - top - 3); c.fillRect(L.x - 4, g2 + 3, 1, bot - g2 - 3); c.fillRect(L.x + 3, g2, 1, bot - g2);
        c.fillStyle = sk.rung; for (let y = top + 3; y < g1 - 2; y += 4) c.fillRect(L.x - 3, y, 6, 1); for (let y = g2 + 4; y < bot; y += 4) c.fillRect(L.x - 3, y, 6, 1);
        c.fillRect(L.x - 3, g1 + 2, 1, 4); c.fillRect(L.x + 2, g2 - 3, 1, 3);
        return;
      }
      c.fillStyle = sk.ladder; c.fillRect(L.x - 4, top, 1, bot - top); c.fillRect(L.x + 3, top, 1, bot - top);
      c.fillStyle = sk.rung; for (let y = top + 3; y < bot; y += 4) c.fillRect(L.x - 3, y, 6, 1);
    });
  }

  function create(canvas, layout, opts) {
    const K = Object.assign({}, DEFAULT_KNOBS, layout.knobs), rng = opts.rng || Math.random, sfx = opts.sfx || (() => {});
    const floors = mkFloors(layout), buf = document.createElement("canvas"); buf.width = W; buf.height = H;
    let swayV = 0;   // -1..1: the storm leans the mast; every yardarm tilts around the mast (only with knobs.sway)
    if (K.sway) floors.forEach((f, i) => { if (i === 0) return; const base = f.y, mx = layout.mastX || 112; f.y = x => base(x) + swayV * K.sway * (x - mx) / 112; });
    const b = buf.getContext("2d"), bg = prerender(layout, floors, !!K.sway), ctx = canvas.getContext("2d");
    const rot = document.createElement("canvas"); rot.width = W; rot.height = H;
    const font = '8px "Arcade MVM", monospace', fontS = '6px "Arcade MVM", monospace';
    const capFloor = floors[layout.captain.floor], capY = () => capFloor.y(layout.captain.x);
    const S = { mode: "ready", t: 0, frame: 0, lives: opts.lives, coins: 0, score: 0, jumps: 0, deaths: 0, balls: [], fx: [], paused: false,
      throwT: K.firstThrow, capHold: false, nextId: 1, thrown: 0, coinList: layout.coins.map(c => ({ floor: c.floor, x: c.x, h: c.h || 7, got: false })), ended: false,
      mopT: 0, mopGot: false, gulls: [], gullT: K.gullFirst, gullN: 0 };
    const rex = {}, input = { left: false, right: false, up: false, down: false, jumpQ: 0 };
    function sailOn(sl) { return Math.sin(2 * Math.PI * (S.frame + (sl.phase || 0)) / (sl.period || 200)) > 0.25; }
    function resetRex() { S.mopT = 0; S.mopGot = false; S.gulls = []; S.gullT = K.gullFirst; Object.assign(rex, { x: layout.start.x, y: floors[layout.start.floor].y(layout.start.x), floor: layout.start.floor, state: "ground", vx: 0, vy: 0, face: 1, anim: 0, ladder: null, inv: K.invulnFrames, jumped: null, cleared: [], landedT: 0 }); }
    resetRex();
    function setMode(m) { S.mode = m; S.t = 0; }
    const clamp = (v, a, z) => Math.max(a, Math.min(z, v));
    function ladderAt(x, floor, end) { return layout.ladders.find(L => !L.broken && (end === "bottom" ? L.a === floor : L.b === floor) && Math.abs(L.x - x) <= K.ladderGrab); }
    function fx(type, x, y, text) { S.fx.push({ type, x, y, text, t: 0 }); }
    function stats() { return { lives: S.lives, coins: S.coins, coinsTotal: S.coinList.length, score: S.score, jumps: S.jumps, deaths: S.deaths }; }

    function updateRex() {
      const sp = K.rexSpeed, dx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      if (input.jumpQ > 0) input.jumpQ--;
      if (rex.inv > 0) rex.inv--;
      if (rex.state === "ground") {
        if (input.up) { const L = ladderAt(rex.x, rex.floor, "bottom"); if (L) { rex.state = "climb"; rex.ladder = L; rex.x = L.x; return; } }
        if (input.down) { const L = ladderAt(rex.x, rex.floor, "top"); if (L) { rex.state = "climb"; rex.ladder = L; rex.x = L.x; rex.y += 1; return; } }
        if (input.jumpQ > 0) { input.jumpQ = 0; rex.state = "air"; rex.vy = K.jumpV; rex.vx = dx * sp; rex.jumped = new Set(); if (dx) rex.face = dx; sfx("jump"); return; }
        if (dx) { rex.face = dx; rex.x = clamp(rex.x + dx * sp, 4, W - 4); rex.anim++; } else rex.anim = 0;
        (layout.sails || []).forEach(sl => { if (sl.floor === rex.floor && rex.x >= sl.x1 && rex.x <= sl.x2 && sailOn(sl)) rex.x = clamp(rex.x + sl.dir * K.sailPush, 4, W - 4); });   // a gust from the loose sail
        const f = floors[rex.floor];
        if (rex.x < f.x1 - 1 || rex.x > f.x2 + 1) { rex.state = "air"; rex.vy = 0; rex.vx = dx * sp * 0.6; rex.jumped = new Set(); }
        else rex.y = f.y(clamp(rex.x, f.x1, f.x2));
      } else if (rex.state === "air") {
        const py = rex.y; rex.vy = Math.min(rex.vy + K.gravity, 4); rex.y += rex.vy; rex.x = clamp(rex.x + rex.vx, 4, W - 4);
        if (rex.vy > 0) {
          let best = -1, by = 1e9;
          floors.forEach((f, i) => { if (rex.x >= f.x1 - 1 && rex.x <= f.x2 + 1) { const fy = f.y(clamp(rex.x, f.x1, f.x2)); if (py <= fy + 0.01 && rex.y >= fy && fy < by) { by = fy; best = i; } } });
          if (best >= 0) { rex.y = by; rex.floor = best; rex.state = "ground"; rex.vx = 0; rex.landedT = 6; }
        }
        S.balls.forEach(bl => { // jumped over a cannonball?
          if (rex.jumped && !rex.jumped.has(bl.id) && Math.abs(bl.x - rex.x) < 5 && bl.y > rex.y && bl.y - rex.y < 24) {
            rex.jumped.add(bl.id); (rex.cleared = rex.cleared || []).push(bl.id);   // paid out after a safe landing
          }
        });
      } else if (rex.state === "climb") {
        const L = rex.ladder, top = floors[L.b].y(L.x), bot = floors[L.a].y(L.x);
        if (input.up) { rex.y -= K.climbSpeed; rex.anim++; if (rex.y <= top) { rex.y = top; rex.floor = L.b; rex.state = "ground"; rex.ladder = null; } }
        else if (input.down) { rex.y += K.climbSpeed; rex.anim++; if (rex.y >= bot) { rex.y = bot; rex.floor = L.a; rex.state = "ground"; rex.ladder = null; } }
      }
    }
    function spawnBall() {
      const dir = layout.captain.dir || 1, x = layout.captain.x + 12 * dir; S.thrown++;
      const bounce = !!(K.bounceEvery && S.thrown % K.bounceEvery === 0);
      S.balls.push({ id: S.nextId++, x, y: capY() - BR, floor: layout.captain.floor, state: "roll", dir, vy: 0, rot: 0, seen: new Set(), bounce, bt: 0, barrel: !bounce && !!(K.barrelEvery && S.thrown % K.barrelEvery === 0) });
      sfx("throw");
    }
    function updateCaptain() {
      S.throwT--;
      S.capHold = S.throwT <= K.windup;
      if (S.throwT <= 0) { if (S.balls.length < K.maxBalls) spawnBall(); S.throwT = K.throwEvery + Math.round((rng() * 2 - 1) * K.throwJitter); }
    }
    function landBall(bl, i) { bl.floor = i; bl.state = "roll"; bl.dir = flowDir(floors[i], bl.dir); bl.y = floors[i].y(clamp(bl.x, floors[i].x1, floors[i].x2)) - BR; }
    function updateBalls() {
      S.balls.forEach(bl => {
        if (bl.state === "roll") {
          const f = floors[bl.floor], px = bl.x; bl.x += bl.dir * K.ballSpeed; bl.rot += bl.dir;
          for (const L of layout.ladders) {
            if (L.b !== bl.floor || bl.seen.has(L)) continue;
            if ((px - L.x) * (bl.x - L.x) <= 0) { bl.seen.add(L); if (rng() < K.ladderChance) { bl.state = "ladder"; bl.x = L.x; bl.ladder = L; break; } }
          }
          if (bl.state === "roll") { if (bl.x < f.x1 || bl.x > f.x2) { bl.state = "fall"; bl.vy = 0.3; } else { bl.y = f.y(bl.x) - BR; if (bl.bounce) { bl.bt++; bl.y -= Math.abs(Math.sin(bl.bt * Math.PI / K.bouncePeriod)) * K.bounceH; } } }
        } else if (bl.state === "fall") {
          const py = bl.y; bl.vy += 0.15; bl.y += bl.vy; bl.x += bl.dir * K.ballFallVX;
          let best = -1, by = 1e9;
          floors.forEach((f, i) => { if (i !== bl.floor && bl.x >= f.x1 && bl.x <= f.x2) { const fy = f.y(bl.x) - BR; if (py <= fy && bl.y >= fy && fy < by) { by = fy; best = i; } } });
          if (best >= 0) landBall(bl, best);
        } else if (bl.state === "ladder") {
          bl.y += K.ballLadderSpeed; const fy = floors[bl.ladder.a].y(bl.ladder.x) - BR;
          if (bl.y >= fy) { bl.seen = new Set(); landBall(bl, bl.ladder.a); }
        }
      });
      S.balls = S.balls.filter(bl => bl.x > -10 && bl.x < W + 10 && bl.y < H + 10);
    }
    function updateGulls() {
      if (!K.gullEvery) return;
      if (--S.gullT <= 0) {
        S.gullT = K.gullEvery; const fl = rex.state === "climb" ? rex.ladder.a : rex.floor;
        if (fl !== layout.goalFloor && S.gulls.length < 2) { const dir = (S.gullN++ % 2) ? -1 : 1; S.gulls.push({ x: dir > 0 ? -10 : W + 10, dir, floor: fl, ph: (S.gullN * 1.3) % 6.28, y: 0 }); sfx("squawk"); }
      }
      S.gulls.forEach(g => { g.x += g.dir * K.gullSpeed; const f = floors[g.floor]; g.y = f.y(clamp(g.x, f.x1, f.x2)) - (14 + 10 * Math.sin(g.x / 15 + g.ph)); });
      S.gulls = S.gulls.filter(g => g.x > -14 && g.x < W + 14);
    }
    function updateMop() {
      const m = layout.mop;
      if (m && !S.mopGot && rex.state !== "climb" && rex.floor === m.floor && Math.abs(rex.x - m.x) < 7) { S.mopGot = true; S.mopT = K.mopFrames; fx("text", m.x, floors[m.floor].y(m.x) - 22, "MOP!"); sfx("bonus"); }
      if (S.mopT <= 0) return; S.mopT--;
      const near = (x, y) => Math.abs(x - (rex.x + rex.face * 4)) < K.mopReach && y > rex.y - 20 && y < rex.y + 4;
      S.balls = S.balls.filter(bl => { if (!near(bl.x, bl.y)) return true; S.score += K.mopPoints; fx("text", bl.x, bl.y - 8, "SWISH! +" + K.mopPoints); fx("spark", bl.x, bl.y); sfx("whack"); return false; });
      S.gulls = S.gulls.filter(g => { if (!near(g.x, g.y)) return true; fx("text", g.x, g.y - 8, "SHOO!"); sfx("squawk"); return false; });
    }
    function hitTest() {
      if (rex.inv > 0 || S.mopT > 0) return null;
      const x1 = rex.x - 3, x2 = rex.x + 3, y1 = rex.y - 13, y2 = rex.y - 1;
      const touch = (px, py, rr) => { const nx = clamp(px, x1, x2), ny = clamp(py, y1, y2), dx = px - nx, dy = py - ny; return dx * dx + dy * dy < rr * rr; };
      return S.balls.find(bl => touch(bl.x, bl.y, K.hitR)) || S.gulls.find(g => touch(g.x, g.y, 3)) || null;
    }
    function coins() {
      S.coinList.forEach((c, i) => {
        if (c.got) return; const cy = floors[c.floor].y(c.x) - c.h;
        if (Math.abs(c.x - rex.x) < 6 && cy > rex.y - 18 && cy < rex.y + 3) {
          c.got = true; S.coins++; S.score += K.coinPoints; fx("text", c.x, cy - 8, "+" + K.coinPoints); fx("spark", c.x, cy); sfx("coin"); opts.onCoin && opts.onCoin(stats(), i);
        }
      });
    }
    function die(bl) {
      S.lives = Math.max(0, S.lives - 1); S.deaths++; sfx("hit");
      rex.state = "hurt"; rex.baseY = rex.y; rex.hop = 0; rex.hvx = bl && bl.x > rex.x ? -0.6 : 0.6; rex.hvy = -2.2;
      setMode("dying"); opts.onLifeLost && opts.onLifeLost(S.lives, stats());
    }
    function step() {
      if (S.ended) return;
      S.frame++; S.t++;
      if (K.sway) swayV = Math.sin(2 * Math.PI * S.frame / K.swayPeriod);
      S.fx.forEach(f => f.t++); S.fx = S.fx.filter(f => f.t < 45);
      if (S.mode === "ready") { if (S.t >= K.readyFrames) setMode("play"); return; }
      if (S.mode === "dying") {
        if (S.t < 40) { rex.hvy += 0.15; rex.hop = Math.min(0, rex.hop + rex.hvy); rex.x = clamp(rex.x + rex.hvx, 4, W - 4); }
        if (S.t >= K.dieFrames) {
          if (S.lives > 0) { S.balls = []; S.throwT = K.firstThrow; resetRex(); setMode("ready"); }
          else setMode("over");
        }
        return;
      }
      if (S.mode === "over") { if (S.t === K.overFrames) { S.ended = true; opts.onOutOfLives && opts.onOutOfLives(stats()); } return; }
      if (S.mode === "win") { if (S.t === 1) sfx("win"); if (layout.capExit === "crowsNest" && S.t === CRASH_T) sfx("crash"); if (S.t === K.winFrames) { S.ended = true; opts.onWin && opts.onWin(stats()); } return; }
      updateRex(); updateCaptain(); updateBalls(); updateGulls(); updateMop(); coins();
      const hit = hitTest(); if (hit) { rex.cleared = []; return die(hit); }
      if (rex.landedT > 0 && --rex.landedT === 0 && rex.cleared && rex.cleared.length) {   // landed safely: jump bonus
        const n = rex.cleared.length, pts = K.jumpPoints * n; rex.cleared = [];
        S.score += pts; S.jumps += n; fx("text", rex.x, rex.y - 18, "+" + pts); sfx("bonus");
      }
      if (rex.state === "ground" && rex.floor === layout.goalFloor) { S.balls = []; S.gulls = []; S.mopT = 0; setMode("win"); }
    }

    function drawCaptain(t) {
      const c = layout.captain; let x = c.x - 7, y = capY() - 19, up = S.capHold, rope = null, hasMap = !!layout.capHasMap;
      const nest = layout.capExit === "crowsNest";
      if (S.mode === "win" && layout.capExit === "climb") {   // Pete scrambles up a rope, higher up the mast
        up = true; if (t > 24) y -= (t - 24) * 0.9; rope = [x + 7, 0, x + 7, y + 1];
      } else if (S.mode === "win" && nest) {   // Pete grabs a rope and swings away off the crow's nest
        if (t >= 24 && t < 40) { up = true; rope = [c.x + 70, 0, x + 10, y + 1]; }
        else if (t >= 40) { const p = Math.min(1, (t - 40) / 110); up = true; x = c.x - 7 + p * 160; y = y + Math.sin(p * Math.PI) * 30 - p * 50; rope = [c.x + 70, 0, x + 10, y + 1]; }
      } else if (S.mode === "win") {
        const m = layout.mapItem;
        if (t < 26) { const p = t / 26; x = c.x - 7 + (m.x - c.x) * p; y -= Math.sin(Math.PI * p) * 16; up = true; hasMap = t > 13; }
        else if (t < 44) { x = m.x - 7; up = true; hasMap = true; rope = [x + 10, 0, x + 10, y + 1]; }
        else { const p = Math.min(1, (t - 44) / 120); x = m.x - 7 - p * 120; y = y - Math.sin(p * Math.PI * .9) * 26 - p * 30; up = true; hasMap = true; rope = [m.x + 3 - p * 70, 0, x + 10, y + 1]; }
      }
      if (S.mode === "win" && (nest ? t > 4 && t < 70 : layout.capExit === "climb" ? t > 4 && t < 110 : t > 30 && t < 150)) bubble(Math.max(40, x + 8), Math.max(36, y - 14), layout.capLine || "ARRR! THE MAP BE MINE!");
      if (rope) { b.fillStyle = "#d8b27a"; const n = 24; for (let i = 0; i <= n; i++) b.fillRect(Math.round(rope[0] + (rope[2] - rope[0]) * i / n), Math.round(rope[1] + (rope[3] - rope[1]) * i / n), 1, 2); }
      spr(b, up ? SPR.capUp : SPR.cap, x, y, false);
      spr(b, (S.frame >> 3) & 1 ? SPR.parrot : SPR.parrot2, x + 11, y + 4, false);
      if (S.capHold && S.mode === "play") spr(b, SPR.ball, x + 2, y - 9, false);
      if (hasMap) spr(b, SPR.map, x + 2, y - 8, false);
      if (nest) {   // the crow's nest basket, in front of Pete's legs
        const nx = c.x, ny = capY(); b.fillStyle = "#5a3418"; b.fillRect(nx - 15, ny - 9, 30, 10); b.fillStyle = "#8a5a2b"; b.fillRect(nx - 15, ny - 9, 30, 2); b.fillRect(nx - 15, ny - 4, 30, 1);
        b.fillStyle = "#3a2410"; for (let i = -12; i <= 12; i += 6) b.fillRect(nx + i, ny - 7, 1, 7); b.fillStyle = "#c8904f"; b.fillRect(nx - 16, ny - 10, 32, 1);
      }
      return { x, y };
    }
    function bubble(x, y, text) {
      b.font = fontS; const w = Math.ceil(b.measureText(text).width) + 8, bx = clamp(Math.round(x - w / 2), 2, W - w - 2), by = Math.round(y - 12);
      b.fillStyle = "#fff"; b.fillRect(bx, by, w, 12); b.fillStyle = "#000"; b.fillRect(bx, by, w, 1); b.fillRect(bx, by + 11, w, 1); b.fillRect(bx, by, 1, 12); b.fillRect(bx + w - 1, by, 1, 12);
      b.fillText(text, bx + 4, by + 9);
    }
    function centerText(text, y, color, size) {
      b.font = size === "s" ? fontS : font; const w = b.measureText(text).width, x = Math.round((W - w) / 2);
      b.fillStyle = "#000"; b.fillText(text, x + 1, y + 1); b.fillStyle = color; b.fillText(text, x, y);
    }
    function bubbleRex(text) { bubble(rex.x, Math.max(28, rex.y - 24), text); }
    function draw() {
      b.drawImage(bg, 0, 0);
      const sk = layout.skin, f0 = S.frame;
      if (K.sway) drawRig(b, layout, floors);
      (layout.sails || []).forEach(sl => {   // loose sail: tied to the yardarm above Rex, flaps out in gusts
        const fl = floors[sl.floor], on = sailOn(sl), y0 = Math.round(Math.min(fl.y(sl.x1), fl.y(sl.x2))) - 34, bil = on ? 7 : 2 + Math.sin(f0 / 9);
        for (let x = sl.x1; x <= sl.x2; x++) { const q = (x - sl.x1) / (sl.x2 - sl.x1), h = 12 + Math.sin(q * Math.PI) * 3, dx = sl.dir * bil * q;
          b.fillStyle = sk.loose || "#e8e0c8"; b.fillRect(Math.round(x + dx), y0, 1, Math.round(h)); b.fillStyle = sk.sailShade || "#b8ae94"; b.fillRect(Math.round(x + dx), y0 + Math.round(h) - 1, 1, 1); }
        b.fillStyle = "#d8b27a"; b.fillRect(sl.x1, y0 - 8, 1, 8); b.fillRect(sl.x2, y0 - 8, 1, 8);
        if (on) { b.fillStyle = "rgba(230,240,255,.75)"; for (let i = 0; i < 4; i++) { const wx = sl.x1 + ((f0 * 3 * sl.dir + i * 23) % (sl.x2 - sl.x1) + (sl.x2 - sl.x1)) % (sl.x2 - sl.x1), wy = Math.round(fl.y(clamp(wx, fl.x1, fl.x2))) - 6 - (i % 3) * 4; b.fillRect(wx, wy, 7, 1); } }
      });
      if (layout.mop && !S.mopGot) { const mf = floors[layout.mop.floor], my = mf.y(layout.mop.x); spr(b, SPR.mop, layout.mop.x - 3, my - 11, false); if ((f0 >> 4) & 1) { b.fillStyle = "#fff6c8"; b.fillRect(layout.mop.x + 3, my - 13, 1, 1); } }
      b.fillStyle = layout.skin.sea; b.fillRect(0, 250, W, 6); b.fillStyle = layout.skin.foam;
      for (let x = (S.frame >> 2) % 16 - 16; x < W; x += 16) b.fillRect(x, 251, 6, 1);
      // treasure map on the crane hook (until the captain grabs it)
      const m = layout.mapItem; if (m && !(S.mode === "win" && S.t > 13)) { b.fillStyle = "#d8b27a"; b.fillRect(m.x + 4, 23, 1, m.y - 23); spr(b, SPR.map, m.x, m.y, false); }
      S.coinList.forEach(c => { if (c.got) return; const cy = floors[c.floor].y(c.x) - c.h; spr(b, (S.frame >> 4) % 4 === 3 ? SPR.coinThin : SPR.coin, c.x - 3, cy - 3 + (((S.frame >> 4) & 1) ? 0 : -1), false); });
      drawCaptain(S.t);
      S.gulls.forEach(g => spr(b, (f0 >> 3) & 1 ? SPR.gullUp : SPR.gullDn, g.x - 4, g.y - 2, g.dir < 0));
      S.balls.forEach(bl => { spr(b, bl.barrel ? SPR.barrel : bl.bounce ? SPR.bball : SPR.ball, bl.x - 4, bl.y - 4, ((bl.rot >> 3) & 1) === 1); if (bl.bounce && bl.state === "roll") { b.fillStyle = "rgba(0,0,0,.35)"; b.fillRect(Math.round(bl.x) - 3, Math.round(floors[bl.floor].y(clamp(bl.x, floors[bl.floor].x1, floors[bl.floor].x2))) - 1, 6, 1); } });
      // Rex
      const blink = rex.inv > 0 && S.mode === "play" && (S.frame >> 2) & 1;
      if (!blink) {
        let s = SPR.stand, flip = rex.face < 0, ry = rex.y - 16;
        if (rex.state === "climb") { s = SPR.climb; flip = ((rex.anim >> 3) & 1) === 1; }
        else if (rex.state === "air") s = SPR.jump;
        else if (rex.state === "hurt") { s = SPR.jump; ry = rex.baseY + rex.hop - 16; }
        else if (rex.anim && ((rex.anim >> 3) & 1)) s = SPR.walk;
        if (S.mode === "win" && layout.capExit === "crowsNest") { s = S.t > 150 && S.t < 175 ? SPR.walk : SPR.stand; flip = S.t > 300 ? ((S.t >> 4) & 1) === 1 : false; if (S.t >= CRASH_T && S.t < CRASH_T + 30) { s = SPR.jump; ry -= 4; } }
        else if (S.mode === "win") { s = SPR.jump; ry -= Math.abs(Math.sin(S.t / 9)) * 6; flip = false; }
        ArcadeKit.paintRex(b, s, rex.x - 5, ry, flip);
        if (S.mopT > 0 && S.mode === "play" && !(S.mopT < 90 && (S.frame >> 2) & 1)) {   // swishing the mop
          const a = ((S.frame >> 3) & 1 ? -0.9 : 0.2), hx = rex.x + rex.face * 3, hy = rex.y - 9, ex = hx + rex.face * Math.cos(a) * 11, ey = hy + Math.sin(a) * 11;
          b.fillStyle = "#6b5232"; for (let i = 0; i <= 8; i++) b.fillRect(Math.round(hx + (ex - hx) * i / 8), Math.round(hy + (ey - hy) * i / 8), 1, 1);
          b.fillStyle = "#f2f2f2"; b.fillRect(Math.round(ex) - 2, Math.round(ey) - 1, 5, 3); b.fillStyle = "#c8c0a8"; b.fillRect(Math.round(ex) - 2, Math.round(ey) + 2, 1, 1); b.fillRect(Math.round(ex) + 2, Math.round(ey) + 2, 1, 1);
        }
        if (rex.state === "hurt") for (let i = 0; i < 3; i++) { const a = S.t / 8 + i * 2.1; spr(b, SPR.star, rex.x - 2 + Math.cos(a) * 7, ry - 6 + Math.sin(a) * 2, false); }
      }
      if (sk.rain) { b.fillStyle = "rgba(190,210,240,.55)"; for (let i = 0; i < sk.rain; i++) { const x = (i * 37 + f0 * 2) % (W + 40) - 20, y = (i * 53 + f0 * 6) % H; b.fillRect(x, y, 1, 3); b.fillRect(x - 1, y + 3, 1, 2); } }
      if (sk.lightning && (f0 % sk.lightning < 4 || (f0 % sk.lightning > 8 && f0 % sk.lightning < 11))) { b.fillStyle = "rgba(255,255,255,.28)"; b.fillRect(0, 13, W, H - 13); }
      // Crow's Nest ending: Rex alone up top, the mast sways, and then CRASH! The ship hits a reef.
      if (S.mode === "win" && layout.capExit === "crowsNest") {
        const t = S.t, ramp = Math.min(1, Math.max(0, (t - 170) / 40)), fade = t > CRASH_T + 40 ? Math.max(0, 1 - (t - CRASH_T - 40) / 60) : 1;
        const ang = Math.sin((t - 170) / 13) * 0.05 * ramp * fade + (t >= CRASH_T ? 0.04 * Math.min(1, (t - CRASH_T) / 8) * fade : 0);
        const shake = t >= CRASH_T && t < CRASH_T + 36 ? ((t * 7) % 5 - 2) * 2 : 0;
        if (ang || shake) { const rc = rot.getContext("2d"); rc.clearRect(0, 0, W, H); rc.drawImage(buf, 0, 0); b.fillStyle = sk.sky[0]; b.fillRect(0, 0, W, H);
          b.save(); b.translate(112 + shake, 250 + (shake ? shake / 2 : 0)); b.rotate(ang); b.drawImage(rot, -112, -250); b.restore(); }
        if (t >= CRASH_T && t < CRASH_T + 5) { b.fillStyle = "rgba(255,255,255,.7)"; b.fillRect(0, 0, W, H); }
        if (t > 150 && t < CRASH_T - 10) bubbleRex(layout.rexLine || "WHO'S STEERING THE SHIP?");
        if (t >= CRASH_T && t < CRASH_T + 60) { b.font = font; const sc = 1 + Math.min(1, (t - CRASH_T) / 10); b.save(); b.translate(112, 104); b.scale(sc, sc); b.fillStyle = "#000"; b.fillText("CRASH!", -22, 1); b.fillStyle = "#ff8a3d"; b.fillText("CRASH!", -23, 0); b.restore(); }
        if (t >= CRASH_T + 40 && t < K.winFrames - 115) bubbleRex(layout.crashLine || "WE'VE HIT A REEF!");
      }
      S.fx.forEach(f => {
        if (f.type === "text") { b.font = fontS; b.fillStyle = "#000"; b.fillText(f.text, f.x - 9, f.y - f.t / 3 + 1); b.fillStyle = "#ffd23f"; b.fillText(f.text, f.x - 10, f.y - f.t / 3); }
        else { b.fillStyle = "#fff6c8"; for (let i = 0; i < 6; i++) { const a = i * 1.05, d = f.t / 2; b.fillRect(Math.round(f.x + Math.cos(a) * d), Math.round(f.y + Math.sin(a) * d), 1, 1); } }
      });
      // HUD
      b.fillStyle = "rgba(0,0,0,.72)"; b.fillRect(0, 0, W, 13); b.font = font;
      spr(b, SPR.heart, 3, 3, false); b.fillStyle = "#fff"; b.fillText("x" + S.lives, 12, 10);
      spr(b, SPR.coin, 52, 3, false); b.fillText(S.coins + "/" + S.coinList.length, 62, 10);
      const sc = String(S.score).padStart(6, "0"); b.fillStyle = "#ffd23f"; b.fillText(sc, W - 4 - b.measureText(sc).width, 10);
      if (S.mode === "ready") { centerText(layout.title.toUpperCase(), 120, "#ffd23f"); centerText(S.deaths ? "TRY AGAIN!" : "READY!", 134, "#fff"); if (layout.hint && !S.deaths) centerText(layout.hint, 148, "#9fd3ff", "s"); }
      if (S.mode === "over") centerText("PETE GOT AWAY!", 128, "#ffd23f");
      if (S.mode === "win" && S.t > K.winFrames - 110) { centerText("STAGE CLEAR!", 128, "#ffd23f"); centerText(layout.winLine || "AFTER HIM, REX!", 142, "#fff", "s"); }
      if (S.paused) { b.fillStyle = "rgba(0,0,0,.55)"; b.fillRect(0, 13, W, H - 13); centerText("PAUSED", 128, "#fff"); }
      ctx.imageSmoothingEnabled = false; ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(buf, 0, 0, canvas.width, canvas.height);
    }
    // fixed-timestep loop (60 updates per second)
    let raf = 0, last = 0, acc = 0, alive = true;
    function loop(ts) {
      if (!alive) return; raf = requestAnimationFrame(loop);
      if (!last) last = ts; const dt = Math.min(0.25, (ts - last) / 1000); last = ts;
      if (!S.paused && !S.ended) { acc += dt; let n = 0; while (acc >= 1 / 60 && n < 5) { step(); acc -= 1 / 60; n++; } if (n === 5) acc = 0; }
      draw();
    }
    return {
      W, H, S, rex, input, floors, layout, K, pressDig() {},
      start() { draw(); raf = requestAnimationFrame(loop); },
      destroy() { alive = false; cancelAnimationFrame(raf); },
      pause() { S.paused = true; draw(); }, resume() { S.paused = false; last = 0; acc = 0; },
      pressJump() { input.jumpQ = 8; },              // buffered for 8 frames
      steps(n) { for (let i = 0; i < n; i++) step(); draw(); },
      draw, stats,
      applyCollected(idxs) { (idxs || []).forEach(i => { const c = S.coinList[i]; if (c && !c.got) { c.got = true; S.coins++; } }); },
      // test helpers
      teleport(x, floor) { rex.x = x; rex.floor = floor; rex.y = floors[floor].y(x); rex.state = "ground"; rex.ladder = null; rex.cleared = []; rex.landedT = 0; },
      spawnBallAt(x, floor, dir) { const f = floors[floor]; S.balls.push({ id: S.nextId++, x, y: f.y(x) - BR, floor, state: "roll", dir, vy: 0, rot: 0, seen: new Set() }); },
      clearBalls() { S.balls = []; }, holdThrows(v) { S.throwT = v ? 1e9 : K.firstThrow; },
      // search-bot helpers: step without drawing, and rewindable snapshots
      tick(n) { for (let i = 0; i < n; i++) step(); },
      snapshot() { return { S: Object.assign({}, S, { fx: [], balls: S.balls.map(bl => Object.assign({}, bl, { seen: new Set(bl.seen) })), coinList: S.coinList.map(c => Object.assign({}, c)), gulls: S.gulls.map(g => Object.assign({}, g)) }), swayV,
        rex: Object.assign({}, rex, { jumped: rex.jumped ? new Set(rex.jumped) : rex.jumped, cleared: (rex.cleared || []).slice() }), input: Object.assign({}, input) }; },
      restore(sn) { Object.assign(S, sn.S, { fx: [], balls: sn.S.balls.map(bl => Object.assign({}, bl, { seen: new Set(bl.seen) })), coinList: sn.S.coinList.map(c => Object.assign({}, c)), gulls: (sn.S.gulls || []).map(g => Object.assign({}, g)) }); swayV = sn.swayV || 0;
        Object.assign(rex, sn.rex, { jumped: sn.rex.jumped ? new Set(sn.rex.jumped) : sn.rex.jumped, cleared: (sn.rex.cleared || []).slice() }); Object.assign(input, sn.input); }
    };
  }
  return { W, H, DEFAULT_KNOBS, create, mkFloors };
})();

/* ---- Climb layouts (data). Floor = sloped beam from (x1,yl) to (x2,yr); y grows downward; feet stand on y.
   Four levels, each its own layout and challenge (CLIMB_BY_LEVEL): L1 gentle, L2 broken ladders, L3 gaps to jump, L4 bouncing cannonballs. ---- */
const CLIMB_SKIN_HARBOR = { sky: ["#07112a", "#0b1a3a", "#10244c", "#17305e", "#1f3d6e"], moon: "#fff3c4", silhouette: "#0a1426", sea: "#1d4f7a", foam: "#8fd0f0",
  plank: "#8a5a2b", plankTop: "#c8904f", plankDark: "#4a2e14", nail: "#e0c080", ladder: "#d8b27a", rung: "#e9cc94" };
// sloped level helper: a beam from (x1, y at x1) to (x2, y at x2), optionally split into segments with gaps
const climbBeam = (x1, x2, yl, yr, segs, extra) => (segs || [[x1, x2]]).map(([a, b]) => Object.assign({ x1: a, x2: b, yl: yl + (yr - yl) * (a - x1) / (x2 - x1), yr: yl + (yr - yl) * (b - x1) / (x2 - x1) }, extra || {}));
const CLIMB_LAYOUTS = {
  // L1 Harbor Heist (gentle): many ladders, slow cannonballs, few at a time
  harborHeist: {
    title: "Harbor Heist", episode: "Pirate Island", hint: "CLIMB! JUMP THE CANNONBALLS",
    skin: CLIMB_SKIN_HARBOR,
    floors: [
      { x1: 0, x2: 224, yl: 244, yr: 244, flow: -1 },   // 0 dock
      { x1: 16, x2: 224, yl: 214, yr: 206 },            // 1 rolls left
      { x1: 0, x2: 208, yl: 174, yr: 182 },             // 2 rolls right
      { x1: 16, x2: 224, yl: 150, yr: 142 },            // 3 rolls left
      { x1: 0, x2: 208, yl: 110, yr: 118 },             // 4 rolls right
      { x1: 0, x2: 152, yl: 78, yr: 78, flow: 1 }       // 5 Pirate Pete (goal)
    ],
    ladders: [{ x: 196, a: 0, b: 1 }, { x: 30, a: 1, b: 2 }, { x: 112, a: 1, b: 2 }, { x: 72, a: 2, b: 3 }, { x: 188, a: 2, b: 3 },
      { x: 36, a: 3, b: 4 }, { x: 150, a: 3, b: 4 }, { x: 132, a: 4, b: 5 }],
    coins: [{ floor: 1, x: 216 }, { floor: 2, x: 8 }, { floor: 3, x: 214 }, { floor: 4, x: 190, h: 17 }],
    start: { x: 14, floor: 0 }, captain: { x: 18, floor: 5, dir: 1 }, goalFloor: 5, mapItem: { x: 96, y: 50 },
    knobs: { ballSpeed: 0.62, throwEvery: 215, throwJitter: 40, ladderChance: 0.12, maxBalls: 3, firstThrow: 150 }
  },
  // L2 Broken Ladders: Pete on the right; two ladders look climbable but are snapped in the middle (cannonballs still use them)
  brokenLadders: {
    title: "Broken Ladders", hint: "BROKEN LADDERS CAN'T BE CLIMBED!",
    skin: CLIMB_SKIN_HARBOR,
    floors: [
      { x1: 0, x2: 224, yl: 244, yr: 244, flow: 1 },    // 0 dock
      { x1: 0, x2: 208, yl: 206, yr: 214 },             // 1 rolls right
      { x1: 16, x2: 224, yl: 182, yr: 174 },            // 2 rolls left
      { x1: 0, x2: 208, yl: 142, yr: 150 },             // 3 rolls right
      { x1: 16, x2: 224, yl: 118, yr: 110 },            // 4 rolls left
      { x1: 72, x2: 224, yl: 78, yr: 78, flow: -1 }     // 5 Pete (goal)
    ],
    ladders: [{ x: 24, a: 0, b: 1 }, { x: 100, a: 1, b: 2 }, { x: 190, a: 1, b: 2, broken: true }, { x: 150, a: 2, b: 3 }, { x: 40, a: 2, b: 3, broken: true },
      { x: 180, a: 3, b: 4 }, { x: 60, a: 3, b: 4 }, { x: 96, a: 4, b: 5 }],
    coins: [{ floor: 1, x: 200 }, { floor: 2, x: 24 }, { floor: 3, x: 200 }, { floor: 4, x: 212 }],
    start: { x: 10, floor: 0 }, captain: { x: 206, floor: 5, dir: -1 }, goalFloor: 5, mapItem: { x: 150, y: 50 },
    knobs: { ballSpeed: 0.82, throwEvery: 165, throwJitter: 40, ladderChance: 0.26, maxBalls: 4, firstThrow: 110 }
  },
  // L3 Gap Beams: every level has a gap to jump, only one way up each level, cannonballs drop through the gaps
  gapBeams: {
    title: "Gap Beams", hint: "JUMP THE GAPS IN THE BEAMS!",
    skin: CLIMB_SKIN_HARBOR,
    floors: [{ x1: 0, x2: 224, yl: 244, yr: 244, flow: -1 }]                 // 0 dock
      .concat(climbBeam(16, 224, 214, 206, [[16, 104], [122, 224]]))          // 1, 2 rolls left
      .concat(climbBeam(0, 208, 174, 182, [[0, 84], [102, 208]]))             // 3, 4 rolls right
      .concat(climbBeam(16, 224, 150, 142, [[16, 130], [148, 224]]))          // 5, 6 rolls left
      .concat(climbBeam(0, 208, 110, 118, [[0, 60], [78, 208]]))              // 7, 8 rolls right
      .concat([{ x1: 0, x2: 152, yl: 78, yr: 78, flow: 1 }]),                 // 9 Pete (goal)
    ladders: [{ x: 200, a: 0, b: 2 }, { x: 40, a: 1, b: 3 }, { x: 150, a: 2, b: 4, broken: true }, { x: 180, a: 4, b: 6 }, { x: 40, a: 5, b: 7 }, { x: 120, a: 8, b: 9 }],
    coins: [{ floor: 1, x: 24 }, { floor: 4, x: 200 }, { floor: 5, x: 24 }, { floor: 8, x: 196, h: 17 }],
    start: { x: 14, floor: 0 }, captain: { x: 18, floor: 9, dir: 1 }, goalFloor: 9, mapItem: { x: 96, y: 50 },
    knobs: { ballSpeed: 0.95, throwEvery: 140, throwJitter: 35, ladderChance: 0.32, maxBalls: 5, firstThrow: 95 }
  },
  // L4 Bouncing Cannonballs: every 2nd cannonball is a red bouncer, plus gaps and broken ladders, and Pete throws fast
  bounceDeck: {
    title: "Bouncing Cannonballs", hint: "RED CANNONBALLS BOUNCE!",
    skin: CLIMB_SKIN_HARBOR,
    floors: [{ x1: 0, x2: 224, yl: 244, yr: 244, flow: 1 }]                  // 0 dock
      .concat(climbBeam(0, 208, 206, 214, [[0, 120], [138, 208]]))            // 1, 2 rolls right
      .concat(climbBeam(16, 224, 182, 174))                                   // 3 rolls left
      .concat(climbBeam(0, 208, 142, 150, [[0, 70], [88, 208]]))              // 4, 5 rolls right
      .concat(climbBeam(16, 224, 118, 110))                                   // 6 rolls left
      .concat([{ x1: 72, x2: 224, yl: 78, yr: 78, flow: -1 }]),               // 7 Pete (goal)
    ladders: [{ x: 20, a: 0, b: 1 }, { x: 60, a: 1, b: 3, broken: true }, { x: 190, a: 2, b: 3 }, { x: 40, a: 3, b: 4 }, { x: 150, a: 3, b: 5, broken: true },
      { x: 180, a: 5, b: 6 }, { x: 100, a: 6, b: 7 }, { x: 200, a: 6, b: 7, broken: true }],
    coins: [{ floor: 1, x: 100 }, { floor: 3, x: 212 }, { floor: 4, x: 10 }, { floor: 6, x: 30 }],
    start: { x: 10, floor: 0 }, captain: { x: 206, floor: 7, dir: -1 }, goalFloor: 7, mapItem: { x: 150, y: 50 },
    knobs: { ballSpeed: 1.08, throwEvery: 118, throwJitter: 30, ladderChance: 0.38, maxBalls: 6, firstThrow: 80, bounceEvery: 2 }
  }
};
const CLIMB_BY_LEVEL = ["harborHeist", "brokenLadders", "gapBeams", "bounceDeck"];
/* ---- Crow's Nest Climb (landmark 4): the Black Factor's main mast as a Donkey Kong tower in a building storm.
   Yardarms are the girders, rope ladders join them, Pete rolls barrels and cannonballs down from above. ---- */
const CLIMB_SKIN_MAST = { scene: "mast", ropeLadders: true, sky: ["#4a5868", "#56657a", "#64748a", "#7a8898", "#8e9aa6"], cloud: "#3a4452", cloud2: "#46505e",
  shroud: "rgba(30,20,12,.6)", sail: "rgba(236,230,210,.42)", sailShade: "rgba(150,140,118,.55)", loose: "#efe8d2", mast: "#6b4422", mastLight: "#916433", mastDark: "#3f2610",
  yard: "#7a4a22", yardTop: "#b8824a", yardDark: "#3a2410", band: "#2c2c34", plank: "#8a5a2b", plankTop: "#c8904f", plankDark: "#4a2e14", nail: "#e0c080",
  ladder: "#cdb48a", rung: "#ead7ae", sea: "#2a5470", foam: "#a8d0e6", rain: 0, lightning: 0 };
const mastSkin = (o) => Object.assign({}, CLIMB_SKIN_MAST, o);
const climbCopy = k => JSON.parse(JSON.stringify(CLIMB_LAYOUTS[k]));
Object.assign(CLIMB_LAYOUTS, {
  // L1 Lower Rigging (calm): slow barrels on gentle yardarms, lots of rope ladders, a mop to grab
  lowerRigging: Object.assign(climbCopy("harborHeist"), {
    title: "Lower Rigging", hint: "CLIMB! GRAB THE MOP TO SWISH BARRELS", skin: mastSkin({}), mapItem: null, capHasMap: true, capExit: "climb",
    capLine: "COME AND GET ME, LANDLUBBER!", mop: { floor: 2, x: 168 },
    knobs: { ballSpeed: 0.6, throwEvery: 220, throwJitter: 40, ladderChance: 0.1, maxBalls: 3, firstThrow: 150, barrelEvery: 2, mopFrames: 480 } }),
  // L2 Broken Ratlines: snapped rope ladders, and barrels start dropping down the ladders
  brokenRatlines: Object.assign(climbCopy("brokenLadders"), {
    title: "Broken Ratlines", hint: "SNAPPED LADDERS CAN'T BE CLIMBED!", skin: mastSkin({ sky: ["#3f4b5c", "#4b586b", "#59677a", "#6d7a8a", "#808c98"], rain: 18 }),
    mapItem: null, capHasMap: true, capExit: "climb", capLine: "HIGHER AND HIGHER!", mop: { floor: 2, x: 120 },
    knobs: { ballSpeed: 0.8, throwEvery: 170, throwJitter: 40, ladderChance: 0.4, maxBalls: 4, firstThrow: 110, barrelEvery: 2 } }),
  // L3 Yardarm Gaps: jump the gaps while seagulls swoop and loose sails push Rex sideways
  yardarmGaps: Object.assign(climbCopy("gapBeams"), {
    title: "Yardarm Gaps", hint: "JUMP THE GAPS! WATCH THE GULLS", skin: mastSkin({ sky: ["#343e4c", "#3e4858", "#4a5566", "#5a6676", "#6c7886"], rain: 40, lightning: 520 }),
    mapItem: null, capHasMap: true, capExit: "climb", capLine: "THE CROW'S NEST BE MINE!", mop: { floor: 4, x: 186 },
    sails: [{ floor: 3, x1: 6, x2: 78, dir: 1, period: 230 }, { floor: 6, x1: 154, x2: 220, dir: -1, period: 260, phase: 100 }],
    knobs: { ballSpeed: 0.9, throwEvery: 150, throwJitter: 35, ladderChance: 0.3, maxBalls: 5, firstThrow: 100, barrelEvery: 2, gullEvery: 380, gullFirst: 220 } }),
  // L4 The Crow's Nest: full storm, the mast sways so the yardarms tilt back and forth; Pete waits in the crow's nest
  crowsNestTop: Object.assign(climbCopy("bounceDeck"), {
    title: "The Crow's Nest", hint: "THE MAST IS SWAYING! HOLD ON!", skin: mastSkin({ sky: ["#22283a", "#2c3346", "#363e52", "#424b60", "#50596e"], cloud: "#1c2230", cloud2: "#2a3142", rain: 70, lightning: 300 }),
    mapItem: null, capHasMap: true, capExit: "crowsNest", capLine: "YE'LL NEVER CATCH ME!", winLine: "TO SHIPWRECK REEF!", rexLine: "WHO'S STEERING THE SHIP?", crashLine: "WE'VE HIT A REEF!",
    mop: { floor: 3, x: 112 }, captain: { x: 112, floor: 7, dir: -1 }, mastX: 112,
    knobs: { ballSpeed: 0.95, throwEvery: 140, throwJitter: 30, ladderChance: 0.32, maxBalls: 5, firstThrow: 90, barrelEvery: 2, bounceEvery: 0, gullEvery: 480, gullFirst: 260, sway: 5, swayPeriod: 280, winFrames: 600 } })
});
CLIMB_LAYOUTS.crowsNestTop.floors[7] = { x1: 56, x2: 168, yl: 78, yr: 78, flow: -1 };
CLIMB_LAYOUTS.crowsNestTop.ladders = CLIMB_LAYOUTS.crowsNestTop.ladders.map(L => L.b === 7 ? (L.broken ? Object.assign(L, { x: 152 }) : Object.assign(L, { x: 66 })) : L);
const CROWS_BY_LEVEL = ["lowerRigging", "brokenRatlines", "yardarmGaps", "crowsNestTop"];
/*CLIMB-END*/
