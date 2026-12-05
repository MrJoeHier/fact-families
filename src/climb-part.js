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
     then "Who's steering the ship?", the mast sways, and the ship hits a reef). Default: Pete grabs the map and swings off.
   Cliffs of Insanity extras (Skull Rock, landmark 7):
   - skin.scene "cliff": sunset, the mossy grey face of Skull Rock, a waterfall (skin.fallX), rocky ledges and vine ladders; skin.boulders draws the
     rolling balls as boulders. layout.caveMouth = { x }: the skull's mouth on the goal ledge; capExit "cave": Pete runs into it at the end.
   - knobs.goatEvery / goatFirst / goatSpeed: a mountain goat walks in from the far screen edge along Rex's ledge row (hopping gaps) ("MEH!"); jump it or it bumps him; the mop shoos it (LM7).
  - knobs.edgeDrop = px: a ball that rolls off a ledge's end drops straight down and lands on the next ledge below (within px of its end) instead of flying off the edge; Joe t332u: no aiming. A ball takes a ladder only by that level's ladderChance, which starts at 25% on Level 13 and rises through the climb levels.
   - floor.crumble: a cracked ledge; standing on it for knobs.crumbleFrames shakes it, then it drops away (Rex and boulders fall to the ledge
     below) and grows back after knobs.crumbleBack frames. Never a life on its own.
   - knobs.cocoEvery = n: every n-th throw is a coconut that bounces at random heights and speeds (seeded rng).
   - layout.spray = [{ x, period, on, phase }]: the waterfall's spray blasts a vine ladder at x every period frames for `on` frames and pushes a
     climbing Rex back down (drops fly first as the warning).
   - layout.intro + knobs.introFrames: a story line over Rex on the first READY (a JUMP tap skips it). */
const ClimbEngine = (() => {
  const W = 224, H = 256, BR = 4.5, CRASH_T = 300; // field size, cannonball radius, Crow's Nest ending: the crash frame (2 s after the mast starts to sway)
  const DEFAULT_KNOBS = {
    rexSpeed: 1.0, climbSpeed: 0.75, jumpV: -2.45, gravity: 0.14, ladderGrab: 5, hitR: 3.3,
    ballSpeed: 0.8, ballFallVX: 0.5, ballLadderSpeed: 1.0, ladderChance: 0.25, maxBalls: 5,
    throwEvery: 165, throwJitter: 45, firstThrow: 100, windup: 24,
    readyFrames: 75, dieFrames: 110, invulnFrames: 60, winFrames: 270, overFrames: 84,
    jumpPoints: 100, coinPoints: 500, bounceEvery: 0, bounceH: 20, bouncePeriod: 46,
    barrelEvery: 0, mopFrames: 420, mopReach: 13, mopPoints: 300, gullEvery: 0, gullFirst: 150, gullSpeed: 0.85, goatEvery: 0, goatFirst: 240, goatSpeed: 0.9, sailPush: 0.5, sway: 0, swayPeriod: 300,
    crumbleFrames: 120, crumbleBack: 300, cocoEvery: 0, sprayPush: 0.9, sprayWarn: 40, introFrames: 0
  };
  const PAL = { q: "#9a958a", Q: "#6a655b", u: "#c9c4b6", d: "#7a4a22", D: "#4a2a10", c: "#a8703a", H: "#6b3e1f", S: "#f1c27d", B: "#3b2412", E: "#1a1a1a", K: "#c8b273", k: "#9c8a52", G: "#5d7a3a", P: "#6b5232", O: "#3a2a1a",
    T: "#1d1d24", W: "#f2f2f2", v: "#2f6f96", z: "#4e96bc", R: "#c0392b", r: "#a8321f", Y: "#f3c65a", N: "#2c3e6b", L: "#151519", l: "#8a8fa0", g: "#3fae49", y: "#ffd23f", e: "#e74c3c", o: "#c98a12", h: "#ff4d6d" };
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
    boulder: ["..QQQQQ..", ".QuuqqqQ.", "QuqqqqqqQ", "QuqqQqqqQ", "QqqqqqQqQ", "QqqQqqqqQ", "QqqqqqqqQ", ".QqqqqqQ.", "..QQQQQ.."],
    coco: ["..DDD..", ".DdddD.", "DdddddD", "DdEdEdD", "DdddddD", ".DdddD.", "..DDD.."],
    bball: ["..rrrrr..", ".rrrrrrr.", "rrRRrrrrr", "rrRrrrrrr", "rrrrrrrrr", "rrrrrrrrr", "rrrrrrrrr", ".rrrrrrr.", "..rrrrr.."],
    ball: ["..LLLLL..", ".LLLLLLL.", "LLllLLLLL", "LLlLLLLLL", "LLLLLLLLL", "LLLLLLLLL", "LLLLLLLLL", ".LLLLLLL.", "..LLLLL.."],
    coin: [".yyyyy.", "yyYyyyy", "yYyyyyy", "yYyyyyy", "yyyyyyy", "yyyyyoy", ".yyyyy."], coinThin: ["..yyy..", "..yYy..", "..yYy..", "..yYy..", "..yyy..", "..yoy..", "..yyy.."],
    heart: [".hh.hh.", "hhhhhhh", "hhhhhhh", ".hhhhh.", "..hhh..", "...h..."],
    map: ["WWWWWWWWWW", "WYYYYYYYYW", "WY.e..Y.YW", "WYY..YY.YW", "WY..YY.eYW", "WYYYYYYYYW", "WWWWWWWWWW"],
    star: ["..y..", ".yyy.", "yyyyy", ".yyy.", ".y.y."],
    barrel: ["..ddddd..", ".dDdddDd.", "dcDccDcd.", "dDDDDDDDd", "dcDccDccd", "dDDDDDDDd", "dcDccDccd", ".dDdddDd.", "..ddddd.."],
    mop: ["...P.", "...P.", "...P.", "...P.", "...P.", "...P.", "...P.", "..PPP", ".WWWW", "WWWWW", "W.W.W"],
    frond: ["g...g...g", ".gg.g.gg.", "..ggGgg..", ".gggGggg.", "..gGGGg..", "...gPg...", "....P....", "....P....", "....P....", "....P....", "....P...."],   // Joe t246u: a palm frond (LM7.3) instead of a mop
    goatA: ["......D.D..", ".......D.D.", ".......D.D.", "..kKKKKKKK.", "KKKKKKKKKKE", "kkKKKKKKKKW", "..P.P..P.P.", "..P.P..P.P."], goatB: ["......D.D..", ".......D.D.", ".......D.D.", "..kKKKKKKK.", "KKKKKKKKKKE", "kkKKKKKKKKW", ".P.P....P.P", ".P.P....P.P"],   // Joe t250u: longer horns (3 rows tall, tips curving back); the body stays small
    gullUp: ["W.......W", ".WW...WW.", "...WWWWy.", "....W...."], gullDn: [".........", "...WWWWy.", ".WWW.WWW.", "W.......W"],
    gullUpCliff: ["W.........W", "WW.......WW", ".WWz...zWW.", "..zWWvvWzy.", "...zvvvz..."], gullDnCliff: ["...........", "..WWWWWWWWy", ".WWWzvvzWWW", "WWz.....zWW", ".W.......W."]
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
    if (sk.scene === "cliff") { cliffScene(c, layout, floors, r); drawRig(c, layout, floors, true); return cv; }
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
    const mh = layout.mastFoot ? H : 246;   // levels 2-4: the mast shaft runs right down to the bottom of the screen
    c.fillStyle = sk.mast; c.fillRect(mx - 6, 0, 12, mh); c.fillStyle = sk.mastLight; c.fillRect(mx - 4, 0, 2, mh); c.fillStyle = sk.mastDark; c.fillRect(mx + 4, 0, 2, mh);
    if (sk.flag !== false) ArcadeKit.jollyRoger(c, mx + 6, 15, 1, null, true);   // the Black Factor's Jolly Roger at the very top
    for (let y = 30; y < 240; y += 44) { c.fillStyle = sk.mastDark; c.fillRect(mx - 7, y, 14, 3); c.fillStyle = sk.mastLight; c.fillRect(mx - 7, y, 14, 1); }
  }
  // Skull Rock at sunset: the mossy grey skull face, a waterfall pouring down one side into a pool, jungle far below
  function cliffFallTop(sk) { return (sk.height == null ? 3 : sk.height) === 3 ? 58 : 13; }   // where the waterfall starts: the spring cave on level 4, behind the HUD lower down
  function cliffScene(c, layout, floors, r) {
    // skin.height 0..3 = how far up Skull Rock this level is (Joe 2026-12-02: each level its own backdrop, a sense of going higher):
    // 0 the foot of the cliff in the jungle, 1 above the treetops, 2 up in the clouds, 3 (or unset) the top: the skull's face itself
    const sk = layout.skin, fr = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); }, fx = sk.fallX == null ? 200 : sk.fallX, ht = sk.height == null ? 3 : sk.height;
    c.fillStyle = sk.sun || "#ffe6a8"; c.beginPath(); c.arc(40, [22, 30, 36, 40][ht], 11, 0, 7); c.fill();   // the sun sinks lower as Rex climbs into the evening
    for (let i = 0; i < 8; i++) { const x = Math.floor(r() * W), y = 20 + Math.floor(r() * 40), w = 26 + Math.floor(r() * 30); fr(x - w / 2, y, w, 3, sk.cloud); fr(x - w / 3, y - 2, w * 0.6, 2, sk.cloud); }
    // the rock: at the top a tall rounded skull, wider at the top, with a jaw at the bottom; lower down a rough wall of rock
    // Joe 2026-12-02: on levels 1-3 Rex is partway up, so the rock fills right up to the top of the screen (no sky strip above it)
    for (let y = ht === 3 ? 18 : 0; y < 250; y++) { const u = Math.max(0, (y - 18) / 232), cx = 102,
        half = ht === 3 ? 96 - Math.max(0, (u - 0.62) * 70) + Math.sin(y / 9) * 2 - (u < 0.08 ? (0.08 - u) * 400 : 0) : 70 + Math.sin(y / 7 + ht) * 3 + Math.sin(y / 23) * 3;
      const x0 = ht === 3 ? Math.round(cx - half) : Math.round(130 - half);   // lower down the rock is a wall on the right, with the view out to the left
      fr(x0, y, Math.round(half * 2) + (ht === 3 ? 0 : 30), 1, (y >> 3) & 1 ? sk.rock : sk.rock2); }
    if (ht < 3) {   // the view out to the left: the horizon drops away as Rex climbs (jungle -> treetops below -> sea and clouds far below)
      const hz = [150, 172, 196][ht];
      if (ht === 0) { fr(0, 120, 62, 130, "#3f7a38"); for (let x = -4; x < 62; x += 11) { fr(x, 110 + ((x * 7) % 14), 14, 20, "#356b30"); fr(x + 4, 130, 4, 120, "#5a3b20"); } }
      else { fr(0, hz, 62, 250 - hz, sk.sea); fr(0, hz, 62, 2, sk.foam); fr(0, hz + 6, 50, 1, sk.foam);
        for (let x = 0; x < 62; x += 9) fr(x, hz - 4 - ((x * 3) % 5), 9, 5 + ((x * 3) % 5), ht === 1 ? "#3f7a38" : "#5f7f70");   // the island's jungle, far below
        if (ht === 2) for (let x = -6; x < 62; x += 16) { fr(x, hz + 18 + ((x * 5) % 9), 20, 6, "#f4eef0"); fr(x + 4, hz + 16 + ((x * 5) % 9), 12, 2, "#fff"); } }
    }
    for (let k = 0; k < 70; k++) { const x = 10 + Math.floor(r() * 184), y = 24 + Math.floor(r() * 220); fr(x, y, 3 + Math.floor(r() * 6), 2, r() < 0.5 ? sk.rockDark : sk.rockLight); }
    for (let k = 0; k < [34, 26, 16, 22][ht]; k++) { const x = 12 + Math.floor(r() * 180), y = 30 + Math.floor(r() * 210); fr(x, y, 6 + Math.floor(r() * 8), 3, sk.moss); fr(x + 2, y + 3, 1, 3 + Math.floor(r() * 6), sk.mossDark); }
    if (ht === 3) {   // eye caves and nose (faint: the ledges are in front of them)
      [[58, 34], [124, 34]].forEach(([ex, ey]) => { fr(ex, ey, 26, 14, sk.eye); fr(ex + 3, ey - 3, 20, 3, sk.eye); fr(ex + 2, ey + 14, 22, 2, sk.rockDark); });
      fr(96, 56, 8, 8, sk.eye); fr(98, 64, 4, 2, sk.eye);
    }
    // hanging vines on the rock face
    for (let v = 0; v < 7; v++) { const vx = 16 + v * 27 + Math.floor(r() * 8), len = 30 + Math.floor(r() * 50), vy = 20 + Math.floor(r() * 120); for (let y = vy; y < vy + len; y += 2) fr(vx + Math.round(Math.sin(y / 8) * 1.5), y, 1, 2, sk.mossDark); }
    // the waterfall (at the top it pours over the lip of the rock; at the foot it crashes into a misty pool)
    // Joe 2026-12-02: on level 4 (the top) you see where the waterfall starts: it gushes out of a spring cave in a rocky shoulder beside the skull,
    // with rock and sky above it, so it never runs up past the top of the screen. Lower down (levels 1-3) it pours from above, behind the HUD.
    const fTop = cliffFallTop(sk);
    if (ht === 3) {
      const cxs = fx + 10;   // the shoulder of rock the spring comes out of
      for (let y = 30; y < 250; y++) { const hw = Math.round(30 * Math.sqrt(Math.min(1, (y - 30) / 16)) + Math.sin(y / 6) * 1.5); fr(cxs - hw, y, hw * 2 + 8, 1, (y >> 3) & 1 ? sk.rock : sk.rock2); }
      for (let k = 0; k < 9; k++) fr(cxs - 18 + k * 5, 31 + Math.round(Math.abs(k - 4) * 1.6), 5, 2, sk.moss);   // moss along the top of the shoulder
      fr(fx - 3, fTop - 10, 26, 10, sk.eye); fr(fx - 1, fTop - 12, 22, 2, sk.eye); fr(fx - 5, fTop - 4, 30, 2, sk.rockDark);   // the dark spring cave
      fr(fx - 4, fTop, 28, 3, sk.fallHi);   // water spilling over the lip
    }
    fr(fx, fTop, 20, 250 - fTop, sk.fall); fr(fx + 3, fTop, 2, 250 - fTop, sk.fallHi); fr(fx + 12, fTop, 1, 250 - fTop, sk.fallHi); fr(fx - 4, fTop, 4, 250 - fTop, sk.rockDark); fr(fx + 20, fTop, 4, 250 - fTop, sk.rockDark);
    if (ht === 3) { fr(fx - 4, fTop, 28, 3, sk.fallHi); fr(fx + 1, fTop + 3, 18, 1, "rgba(255,255,255,.7)"); }
    if (ht === 0) {   // the foot of the cliff: jungle trees, ferns and the waterfall's pool
      fr(0, 230, W, 20, sk.jungle); for (let x = 0; x < W; x += 7) fr(x, 226 + (x % 3), 6, 4, sk.jungle);
      [6, 60, 150].forEach(tx => { fr(tx, 196, 7, 40, "#5a3b20"); fr(tx - 9, 186, 25, 12, "#2f6a2c"); fr(tx - 5, 180, 17, 7, "#3f8a34"); });
      fr(fx - 8, 236, 36, 8, sk.sea); for (let k = 0; k < 6; k++) fr(fx - 6 + k * 6, 230 + (k & 1) * 2, 4, 3, sk.foam);
    } else if (ht === 1) {   // above the treetops: the jungle canopy is below Rex now
      for (let x = -6; x < W; x += 13) { const hh = 6 + ((x * 7) % 9); fr(x, 250 - hh, 14, hh, (x >> 3) & 1 ? "#3f7a38" : "#356b30"); fr(x + 3, 248 - hh, 8, 2, "#4f9444"); }
    } else {          // up in the clouds: cloud tops below the ledges, and far off the sea
      fr(0, 244, W, 6, sk.sea); for (let x = -10; x < W; x += 18) { const hh = 8 + ((x * 5 + ht * 7) % 10); fr(x, 250 - hh, 22, hh, "#f4eef0"); fr(x + 4, 248 - hh, 14, 3, "#ffffff"); }
      if (ht === 3) for (let x = -4; x < W; x += 15) fr(x, 236 + ((x * 3) % 5), 17, 6, "rgba(255,240,240,.85)");
    }
    if (ht >= 1) [[30, 70], [150, 96], [176, 62]].slice(0, ht + 0).forEach(([bx, by]) => { fr(bx, by, 2, 1, "#2a2620"); fr(bx + 2, by + 1, 2, 1, "#2a2620"); fr(bx + 4, by, 2, 1, "#2a2620"); });   // seabirds gliding below the peak
    if (layout.caveMouth) {   // the skull's mouth: a dark cave on the goal ledge, with rocky teeth
      const g = floors[layout.goalFloor], mx = layout.caveMouth.x, gy = Math.round(g.y(Math.max(g.x1, Math.min(g.x2, mx))));
      for (let y = gy - 26; y < gy; y++) { const w = Math.round(14 * Math.sqrt(Math.max(0, 1 - ((gy - y) / 26 - 1) ** 2 * 0)) * Math.min(1, (y - gy + 27) / 8)); fr(mx - w, y, w * 2, 1, sk.eye); }
      for (let k = -12; k <= 9; k += 5) { fr(mx + k, gy - 27, 3, 4, sk.rockLight); fr(mx + k + 1, gy - 23, 1, 2, sk.rockLight); }
    }
  }
  // girders (yardarms or harbor beams) and ladders (rope ladders on the mast). Used once for the static background, or every frame when the mast sways.
  // one rocky ledge of Skull Rock (moss on top, drips under); a crumbly one shows cracks
  function drawLedge(c, sk, f, idx, dy) {
    dy = dy || 0;
    for (let x = f.x1; x < f.x2; x += 4) { const w = Math.min(4, f.x2 - x), y = Math.round(f.y(x + w / 2)) + dy;
      c.fillStyle = f.crumble ? sk.crack : sk.ledge; c.fillRect(x, y, w, 6); c.fillStyle = sk.ledgeDark; c.fillRect(x, y + 5, w, 1);
      if (!f.crumble) { c.fillStyle = sk.mossTop; c.fillRect(x, y, w, 1 + ((x >> 2) & 1)); c.fillStyle = sk.ledgeDark; if ((x - f.x1) % 16 === 8) c.fillRect(x + 1, y + 6, 2, 2); }
      else { c.fillStyle = sk.ledgeDark; const k = ((x - f.x1) >> 2) & 1; c.fillRect(x + 1, y + 1 + k, 1, 2); c.fillRect(x + 2, y + 3 - k, 1, 2); if (((x - f.x1) >> 2) % 3 === 1) c.fillRect(x + 1, y + 6, 2, 1 + k); } }
    if (idx === 0) { c.fillStyle = sk.ledgeDark; for (let x = 8; x < W; x += 32) c.fillRect(x, Math.round(f.y(x)) + 6, 3, 6); }
  }
  function drawRig(c, layout, floors, skipCrumble) {
    const sk = layout.skin;
    floors.forEach((f, idx) => {
      if (sk.scene === "cliff") { if (!(skipCrumble && f.crumble)) drawLedge(c, sk, f, idx); return; }
      if (sk.scene === "mast" && (idx > 0 || layout.mastFoot)) {   // a round yardarm spar with iron bands (levels 2-4: the bottom floor is one too, no ship's deck or posts under it)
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
    const b = ArcadeKit.pixelFont(buf.getContext("2d")), bg = prerender(layout, floors, !!K.sway), ctx = canvas.getContext("2d");
    const rot = document.createElement("canvas"); rot.width = W; rot.height = H;
    const font = '8px "Arcade MVM", monospace', fontS = '6px "Arcade MVM", monospace';
    const capFloor = floors[layout.captain.floor], capY = () => capFloor.y(layout.captain.x);
    const S = { mode: "ready", t: 0, frame: 0, lives: opts.lives, coins: 0, score: 0, jumps: 0, deaths: 0, balls: [], fx: [], paused: false,
      throwT: K.firstThrow, capHold: false, nextId: 1, thrown: 0, coinList: layout.coins.map(c => ({ floor: c.floor, x: c.x, h: c.h || 7, got: false })), ended: false,
      mopT: 0, mopGot: false, gulls: [], gullT: K.gullFirst, goats: [], goatT: K.goatFirst, goatN: 0, gullN: 0, crT: floors.map(() => 0), goneT: floors.map(() => 0) };
    const gone = i => S.goneT[i] > 0;
    function sprayState(sp) { const p = ((S.frame + (sp.phase || 0)) % sp.period + sp.period) % sp.period; return p >= sp.period - sp.on ? "on" : p >= sp.period - sp.on - K.sprayWarn ? "warn" : "off"; }
    const sprayAt = (x, fl) => (layout.spray || []).find(sp => Math.abs(sp.x - x) < 6 && (sp.a == null || sp.a === fl));   // sp.a: only the ladder whose bottom is this floor index (as built by cliffLayout; two ladders can share an x)
    const rex = {}, input = { left: false, right: false, up: false, down: false, jumpQ: 0 };
    function sailOn(sl) { return Math.sin(2 * Math.PI * (S.frame + (sl.phase || 0)) / (sl.period || 200)) > 0.25; }
    function resetRex() { S.mopT = 0; S.mopGot = false; S.gulls = []; S.gullT = K.gullFirst; S.goats = []; S.goatT = K.goatFirst; Object.assign(rex, { x: layout.start.x, y: floors[layout.start.floor].y(layout.start.x), floor: layout.start.floor, state: "ground", vx: 0, vy: 0, face: 1, anim: 0, ladder: null, inv: K.invulnFrames, jumped: null, cleared: [], landedT: 0 }); }
    resetRex();
    function setMode(m) { S.mode = m; S.t = 0; }
    const clamp = (v, a, z) => Math.max(a, Math.min(z, v));
    function ladderAt(x, floor, end) { return layout.ladders.find(L => !L.broken && !gone(L.a) && !gone(L.b) && (end === "bottom" ? L.a === floor : L.b === floor) && Math.abs(L.x - x) <= K.ladderGrab); }
    function fx(type, x, y, text) { S.fx.push({ type, x, y, text, t: 0 }); }
    const RP = typeof opts.hudScore === "function";   // journey play: HUD shows real Points (see ArcadeKit)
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
        if (rex.x < f.x1 - 1 || rex.x > f.x2 + 1 || gone(rex.floor)) { rex.state = "air"; rex.vy = 0; rex.vx = dx * sp * 0.6; rex.jumped = new Set(); }
        else rex.y = f.y(clamp(rex.x, f.x1, f.x2));
      } else if (rex.state === "air") {
        const py = rex.y; rex.vy = Math.min(rex.vy + K.gravity, 4); rex.y += rex.vy; rex.x = clamp(rex.x + rex.vx, 4, W - 4);
        if (rex.vy > 0) {
          let best = -1, by = 1e9;
          floors.forEach((f, i) => { if (rex.x >= f.x1 - 1 && rex.x <= f.x2 + 1 && !gone(i)) { const fy = f.y(clamp(rex.x, f.x1, f.x2)); if (py <= fy + 0.01 && rex.y >= fy && fy < by) { by = fy; best = i; } } });
          if (best >= 0) { rex.y = by; rex.floor = best; rex.state = "ground"; rex.vx = 0; rex.landedT = 6; }
        }
        S.balls.forEach(bl => { // jumped over a cannonball?
          if (rex.jumped && !rex.jumped.has(bl.id) && Math.abs(bl.x - rex.x) < 5 && bl.y > rex.y && bl.y - rex.y < 24) {
            rex.jumped.add(bl.id); (rex.cleared = rex.cleared || []).push(bl.id);   // paid out after a safe landing
          }
        });
      } else if (rex.state === "climb") {
        const L = rex.ladder, top = floors[L.b].y(L.x), bot = floors[L.a].y(L.x), sp = sprayAt(L.x, L.a);
        if (sp && sprayState(sp) === "on") { rex.y += K.sprayPush; rex.anim++; if (rex.y >= bot) { rex.y = bot; rex.floor = L.a; rex.state = "ground"; rex.ladder = null; } }   // the waterfall spray pushes Rex back down the vine
        else if (input.up) { rex.y -= K.climbSpeed; rex.anim++; if (rex.y <= top) { rex.y = top; rex.floor = L.b; rex.state = "ground"; rex.ladder = null; } }
        else if (input.down) { rex.y += K.climbSpeed; rex.anim++; if (rex.y >= bot) { rex.y = bot; rex.floor = L.a; rex.state = "ground"; rex.ladder = null; } }
      }
    }
    function spawnBall() {
      const dir = layout.captain.dir || 1, x = layout.captain.x + 12 * dir; S.thrown++;
      const coco = !!(K.cocoEvery && S.thrown % K.cocoEvery === 0), bounce = coco || !!(K.bounceEvery && S.thrown % K.bounceEvery === 0);
      S.balls.push({ id: S.nextId++, x, y: capY() - BR, floor: layout.captain.floor, state: "roll", dir, vy: 0, rot: 0, seen: new Set(), bounce, bt: 0, barrel: !bounce && !!(K.barrelEvery && S.thrown % K.barrelEvery === 0),
        coco, bh: coco ? K.bounceH * (0.45 + 0.9 * rng()) : 0, bp: coco ? Math.round(K.bouncePeriod * (0.7 + 0.6 * rng())) : 0 });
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
          if (bl.state === "roll") { if (bl.x < f.x1 || bl.x > f.x2 || gone(bl.floor)) { bl.state = "fall"; bl.vy = 0.3; if (K.edgeDrop && !gone(bl.floor)) bl.x = clamp(bl.x, f.x1, f.x2); } else { bl.y = f.y(bl.x) - BR; if (bl.bounce) { bl.bt++;
            if (bl.coco && bl.bt >= bl.bp) { bl.bt = 0; bl.bh = K.bounceH * (0.45 + 0.9 * rng()); bl.bp = Math.round(K.bouncePeriod * (0.7 + 0.6 * rng())); }   // a coconut: every hop a new height and length
            bl.y -= Math.abs(Math.sin(bl.bt * Math.PI / (bl.bp || K.bouncePeriod))) * (bl.bh || K.bounceH); } } }
        } else if (bl.state === "fall") {
          const py = bl.y; bl.vy += 0.15; bl.y += bl.vy; bl.x += bl.dir * K.ballFallVX;
          let best = -1, by = 1e9;
          const pad = K.edgeDrop || 0; floors.forEach((f, i) => { if ((i !== bl.floor || gone(bl.floor)) && !gone(i) && bl.x >= f.x1 - pad && bl.x <= f.x2 + pad) { const fy = f.y(bl.x) - BR; if (py <= fy && bl.y >= fy && fy < by) { by = fy; best = i; } } });
          if (best >= 0) { if (K.edgeDrop) bl.x = clamp(bl.x, floors[best].x1, floors[best].x2); landBall(bl, best); }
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
      S.gulls.forEach(g => { g.x += g.dir * K.gullSpeed;  const f = floors[g.floor]; g.y = f.y(clamp(g.x, f.x1, f.x2)) - (14 + 10 * Math.sin(g.x / 15 + g.ph)); });
      S.gulls = S.gulls.filter(g => g.x > -14 && g.x < W + 14);
    }
    // Joe t341u: goats walk in from off the screen edge (they used to pop up at the end of Rex's ledge piece, mid-screen beside a gap or a crumbly patch)
    // and walk the whole ledge row: over a gap, past a ledge end or a fallen crumbly patch they bound across in a hop, then they leave off the far edge.
    const goatRow = i => floors[i].row ?? "f" + i, rowPieces = r => floors.map((f, i) => i).filter(i => goatRow(i) === r);
    function goatY(g) {
      const ps = rowPieces(g.row), line = floors[ps[0]].y(g.x), on = ps.find(i => g.x >= floors[i].x1 && g.x <= floors[i].x2 && !gone(i));
      if (on != null) { g.floor = on; return floors[on].y(g.x); }
      let a = -14, z = W + 14; ps.forEach(i => { if (gone(i)) return; const f = floors[i]; if (f.x2 <= g.x) a = Math.max(a, f.x2); if (f.x1 >= g.x) z = Math.min(z, f.x1); });
      const t = (g.x - a) / (z - a), h = clamp((z - a) * 0.35, 6, 16); return line - 4 * h * t * (1 - t);
    }
    function updateGoats() {   // Joe 2026-12-02 pm (LM7): a mountain goat trots along Rex's ledge from the far end: jump it (a bump like any other hazard)
      if (!K.goatEvery) return;
      if (--S.goatT <= 0) {
        S.goatT = K.goatEvery; const fl = rex.floor;
        if (rex.state === "ground" && fl !== layout.goalFloor && !gone(fl) && S.goats.length < 2) {
          const dir = rex.x < W / 2 ? -1 : 1, g = { x: dir > 0 ? -8 : W + 8, y: 0, dir, floor: fl, row: goatRow(fl) }; g.y = goatY(g); S.goatN++; S.goats.push(g); sfx("squawk");
          fx("text", dir > 0 ? 18 : W - 18, floors[fl].y(dir > 0 ? 18 : W - 18) - 16, "MEH!");
        }
      }
      S.goats.forEach(g => { if (g.row == null) g.row = goatRow(g.floor); g.x += g.dir * K.goatSpeed; g.y += clamp(goatY(g) - g.y, -3, 3); });
      S.goats = S.goats.filter(g => g.x > -12 && g.x < W + 12);
    }
    function updateMop() {
      const m = layout.mop;
      if (m && !S.mopGot && rex.state !== "climb" && rex.floor === m.floor && Math.abs(rex.x - m.x) < 7) { S.mopGot = true; S.mopT = K.mopFrames; fx("text", m.x, floors[m.floor].y(m.x) - 22, m.frond ? "FROND!" : "MOP!"); sfx("bonus"); }
      if (S.mopT <= 0) return; S.mopT--;
      const near = (x, y) => Math.abs(x - (rex.x + rex.face * 4)) < K.mopReach && y > rex.y - 20 && y < rex.y + 4;
      S.balls = S.balls.filter(bl => { if (!near(bl.x, bl.y)) return true; S.score += K.mopPoints; fx("text", bl.x, bl.y - 8, RP ? "SWISH!" : "SWISH! +" + K.mopPoints); fx("spark", bl.x, bl.y); sfx("whack"); return false; });
      S.goats = S.goats.filter(g => { if (!near(g.x, g.y - 4)) return true; fx("text", g.x, g.y - 12, "SHOO!"); sfx("squawk"); return false; });
      S.gulls = S.gulls.filter(g => { if (!near(g.x, g.y)) return true; fx("text", g.x, g.y - 8, "SHOO!"); sfx("squawk"); return false; });
    }
    function updateCrumble() {
      floors.forEach((f, i) => { if (!f.crumble) return;
        if (S.goneT[i] > 0) { if (--S.goneT[i] === 0) S.crT[i] = 0; return; }
        if (rex.state === "ground" && rex.floor === i) S.crT[i]++; else S.crT[i] = Math.max(0, S.crT[i] - 2);
        if (S.crT[i] >= K.crumbleFrames) { S.crT[i] = 0; S.goneT[i] = K.crumbleBack; fx("text", (f.x1 + f.x2) / 2, f.y((f.x1 + f.x2) / 2) - 6, "CRUMBLE!"); sfx("crash"); } });
    }
    function hitTest() {
      if (rex.inv > 0 || S.mopT > 0) return null;
      const x1 = rex.x - 3, x2 = rex.x + 3, y1 = rex.y - 13, y2 = rex.y - 1;
      const touch = (px, py, rr) => { const nx = clamp(px, x1, x2), ny = clamp(py, y1, y2), dx = px - nx, dy = py - ny; return dx * dx + dy * dy < rr * rr; };
      return S.balls.find(bl => touch(bl.x, bl.y, K.hitR)) || S.gulls.find(g => touch(g.x, g.y, 3)) || S.goats.find(g => touch(g.x - g.dir * 3, g.y - 4, 4) || touch(g.x + g.dir * 3, g.y - 4, 4)) || null;
    }
    function coins() {
      S.coinList.forEach((c, i) => {
        if (c.got) return; const cy = floors[c.floor].y(c.x) - c.h;
        if (Math.abs(c.x - rex.x) < 6 && cy > rex.y - 18 && cy < rex.y + 3) {
          c.got = true; S.coins++; S.score += K.coinPoints; fx("text", c.x, cy - 8, "+" + (RP && opts.coinPts != null ? opts.coinPts : K.coinPoints)); fx("spark", c.x, cy); sfx("coin"); opts.onCoin && opts.onCoin(stats(), i);
        }
      });
    }
    function die(bl) {
      S.lives = Math.max(0, S.lives - 1); S.deaths++;
      if (S.lives === 0) {   // last life: freeze, sting + big yellow letters this frame (no dying anim, no hit cue)
        sfx("finalLose"); setMode("over"); opts.onLifeLost && opts.onLifeLost(S.lives, stats()); return;
      }
      sfx("hit");
      rex.state = "hurt"; rex.baseY = rex.y; rex.hop = 0; rex.hvx = bl && bl.x > rex.x ? -0.6 : 0.6; rex.hvy = -2.2;
      setMode("dying"); opts.onLifeLost && opts.onLifeLost(S.lives, stats());
    }
    function step() {
      if (S.ended) return;
      S.frame++; S.t++;
      if (K.sway) swayV = Math.sin(2 * Math.PI * S.frame / K.swayPeriod);
      S.fx.forEach(f => f.t++); S.fx = S.fx.filter(f => f.t < 45);
      if (S.mode === "ready") {   // the first READY of a level can run a story line (layout.intro); a JUMP tap skips it
        const intro = layout.intro && K.introFrames && !S.deaths;
        if (intro && S.t > 20 && input.jumpQ > 0) { input.jumpQ = 0; setMode("play"); return; }
        if (S.t >= (intro ? K.introFrames : K.readyFrames)) { input.jumpQ = 0; setMode("play"); } return; }
      if (S.mode === "dying") {
        if (S.t < 40) { rex.hvy += 0.15; rex.hop = Math.min(0, rex.hop + rex.hvy); rex.x = clamp(rex.x + rex.hvx, 4, W - 4); }
        if (S.t >= K.dieFrames) {
          if (S.lives > 0) { S.balls = []; S.throwT = K.firstThrow; S.crT = floors.map(() => 0); S.goneT = floors.map(() => 0); resetRex(); setMode("ready"); }
          else setMode("over");
        }
        return;
      }
      if (S.mode === "over") { if (S.t === K.overFrames) { S.ended = true; opts.onOutOfLives && opts.onOutOfLives(stats()); } return; }
      if (S.mode === "win") { if (S.t === 1) sfx("win"); if (layout.capExit === "crowsNest" && S.t === CRASH_T) sfx("crash"); if (S.t === K.winFrames) { S.ended = true; opts.onWin && opts.onWin(stats()); } return; }
      updateRex(); updateCrumble(); updateCaptain(); updateBalls(); updateGulls(); updateGoats(); updateMop(); coins();
      const hit = hitTest(); if (hit) { rex.cleared = []; return die(hit); }
      if (rex.landedT > 0 && --rex.landedT === 0 && rex.cleared && rex.cleared.length) {   // landed safely: jump bonus
        const n = rex.cleared.length, pts = K.jumpPoints * n; rex.cleared = [];
        S.score += pts; S.jumps += n; if (!RP) fx("text", rex.x, rex.y - 18, "+" + pts); sfx("bonus");
      }
      if (rex.state === "ground" && rex.floor === layout.goalFloor) { S.balls = []; S.gulls = []; S.goats = []; S.mopT = 0; setMode("win"); }
    }

    function drawCaptain(t) {
      const c = layout.captain; let x = c.x - 7, y = capY() - 19, up = S.capHold, rope = null, hasMap = !!layout.capHasMap;
      const nest = layout.capExit === "crowsNest";
      if (S.mode === "win" && layout.capExit === "cave") {   // Pete runs into the cave in the skull's mouth and is gone
        const mx = layout.caveMouth.x, p = Math.min(1, Math.max(0, (t - 30) / 40)); x = c.x - 7 + (mx - c.x) * p; y = capFloor.y(Math.max(capFloor.x1, Math.min(capFloor.x2, x + 7))) - 19;
        if (t > 4 && t < 75) bubble(Math.max(40, x + 8), Math.max(36, y - 14), (layout.capLine != null ? layout.capLine : "YE'LL NEVER FIND ME IN HERE!"));
        if (t >= 72) return { x, y };
        spr(b, (t >> 3) & 1 && t > 30 ? SPR.capUp : SPR.cap, x, y, mx < c.x); if (layout.capHasMap) spr(b, SPR.map, x + 2, y - 8, false); return { x, y };
      }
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
      if (S.mode === "win" && (nest ? t > 4 && t < 70 : layout.capExit === "climb" ? t > 4 && t < 110 : t > 30 && t < 150)) bubble(Math.max(40, x + 8), Math.max(36, y - 14), (layout.capLine != null ? layout.capLine : "ARRR! THE MAP BE MINE!"));
      if (rope) { b.fillStyle = layout.skin.vineRope || "#d8b27a"; const n = 24; for (let i = 0; i <= n; i++) b.fillRect(Math.round(rope[0] + (rope[2] - rope[0]) * i / n), Math.round(rope[1] + (rope[3] - rope[1]) * i / n), 1, 2); }
      spr(b, up ? SPR.capUp : SPR.cap, x, y, false);
      spr(b, (S.frame >> 3) & 1 ? SPR.parrot : SPR.parrot2, x + 11, y + 4, false);
      if (S.capHold && S.mode === "play") spr(b, layout.skin.boulders ? SPR.boulder : SPR.ball, x + 2, y - 9, false);
      if (hasMap) spr(b, SPR.map, x + 2, y - 8, false);
      if (nest) {   // the crow's nest basket, in front of Pete's legs
        const nx = c.x, ny = capY(); b.fillStyle = "#5a3418"; b.fillRect(nx - 15, ny - 9, 30, 10); b.fillStyle = "#8a5a2b"; b.fillRect(nx - 15, ny - 9, 30, 2); b.fillRect(nx - 15, ny - 4, 30, 1);
        b.fillStyle = "#3a2410"; for (let i = -12; i <= 12; i += 6) b.fillRect(nx + i, ny - 7, 1, 7); b.fillStyle = "#c8904f"; b.fillRect(nx - 16, ny - 10, 32, 1);
      }
      return { x, y };
    }
    function bubble(x, y, text) {   // "" (a line Joe cleared) draws nothing; a very long line wraps
      if (!text) return;
      b.font = fontS; const lines = ArcadeKit.wrapText(b, text, W - 16), w = Math.ceil(Math.max(...lines.map(l => b.measureText(l).width))) + 8, h = 4 + 8 * lines.length;
      const bx = clamp(Math.round(x - w / 2), 2, W - w - 2), by = Math.round(y - h);
      b.fillStyle = "#fff"; b.fillRect(bx, by, w, h); b.fillStyle = "#000"; b.fillRect(bx, by, w, 1); b.fillRect(bx, by + h - 1, w, 1); b.fillRect(bx, by, 1, h); b.fillRect(bx + w - 1, by, 1, h);
      lines.forEach((l, i) => b.fillText(l, bx + 4, by + 9 + i * 8));
    }
    function centerText(text, y, color, size, up, maxW) {   // same as ArcadeKit's: "" draws nothing, too-wide text wraps (up: extra lines above y)
      if (!text) return;
      b.font = size === "s" ? fontS : font; const lines = ArcadeKit.wrapText(b, text, maxW || W - 6), lh = size === "s" ? 8 : 10;
      lines.forEach((l, i) => { const yy = up ? y - (lines.length - 1 - i) * lh : y + i * lh, w = b.measureText(l).width, x = Math.round((W - w) / 2);
        b.fillStyle = "#000"; b.fillText(l, x + 1, yy + 1); b.fillStyle = color; b.fillText(l, x, yy); });
    }
    function bubbleRex(text) { bubble(rex.x, Math.max(28, rex.y - 24), text); }
    function draw() {
      b.drawImage(bg, 0, 0);
      const sk = layout.skin, f0 = S.frame;
      if (K.sway) drawRig(b, layout, floors);
      if (sk.scene === "cliff") {
        const fxx = sk.fallX == null ? 200 : sk.fallX, ft = cliffFallTop(sk); b.fillStyle = sk.fallHi; for (let k = 0; k < 7; k++) b.fillRect(fxx + 2 + k * 3, ft + ((f0 * 3 + k * 37) % (244 - ft)), 1, 9);
        b.fillStyle = "#fff"; for (let k = 0; k < 6; k++) b.fillRect(fxx - 4 + k * 5, 244 - ((f0 + k * 7) >> 2) % 5, 3, 2);
        floors.forEach((f, i) => { if (!f.crumble) return;
          if (gone(i)) { const age = K.crumbleBack - S.goneT[i]; if (age < 40) { b.fillStyle = sk.crack; for (let x = f.x1; x < f.x2; x += 6) b.fillRect(x + (x % 4), Math.round(f.y(x)) + age * 2 + (x % 7), 3, 3); }
            else { b.fillStyle = "rgba(255,255,255,.18)"; for (let x = f.x1; x < f.x2; x += 6) b.fillRect(x, Math.round(f.y(x)) + 2, 3, 1); } return; }
          const shaking = S.crT[i] > K.crumbleFrames * 0.45; drawLedge(b, sk, f, i, shaking ? ((f0 >> 1) & 1) : 0);
          if (shaking) { b.fillStyle = sk.rockLight; for (let k = 0; k < 3; k++) b.fillRect(f.x1 + ((f0 * 5 + k * 17) % Math.max(1, f.x2 - f.x1)), Math.round(f.y(f.x1)) + 7 + ((f0 + k * 3) % 8), 1, 1); } });
        (layout.spray || []).forEach(sp => { const st = sprayState(sp); if (st === "off") return; const L = layout.ladders.find(q => Math.abs(q.x - sp.x) < 6 && (sp.a == null || q.a === sp.a)), top = L ? floors[L.b].y(L.x) : 100, bot = L ? floors[L.a].y(L.x) : 200;
          if (st === "warn") { b.fillStyle = "#e8f6ff"; for (let k = 0; k < 5; k++) b.fillRect(sp.x + 8 - ((f0 * 2 + k * 11) % 16), top + ((k * 23 + f0) % Math.max(1, bot - top)), 2, 1); }
          else { b.fillStyle = "rgba(232,246,255,.8)"; for (let y = top; y < bot; y += 3) b.fillRect(sp.x - 6 + ((y + f0) % 3), y, 14 - ((y + f0) % 4), 2); b.fillStyle = "#fff"; for (let k = 0; k < 6; k++) b.fillRect(sp.x - 8 + k * 3, top + ((f0 * 3 + k * 19) % Math.max(1, bot - top)), 2, 2); } });
      }
      (layout.sails || []).forEach(sl => {   // loose sail: tied to the yardarm above Rex, flaps out in gusts
        const fl = floors[sl.floor], on = sailOn(sl), y0 = Math.round(Math.min(fl.y(sl.x1), fl.y(sl.x2))) - 34, bil = on ? 7 : 2 + Math.sin(f0 / 9);
        for (let x = sl.x1; x <= sl.x2; x++) { const q = (x - sl.x1) / (sl.x2 - sl.x1), h = 12 + Math.sin(q * Math.PI) * 3, dx = sl.dir * bil * q;
          b.fillStyle = sk.loose || "#e8e0c8"; b.fillRect(Math.round(x + dx), y0, 1, Math.round(h)); b.fillStyle = sk.looseShade || sk.sailShade || "#b8ae94"; b.fillRect(Math.round(x + dx), y0 + Math.round(h) - 1, 1, 1); }
        b.fillStyle = "#d8b27a"; b.fillRect(sl.x1, y0 - 8, 1, 8); b.fillRect(sl.x2, y0 - 8, 1, 8);
        if (on) { b.fillStyle = "rgba(230,240,255,.75)"; for (let i = 0; i < 4; i++) { const wx = sl.x1 + ((f0 * 3 * sl.dir + i * 23) % (sl.x2 - sl.x1) + (sl.x2 - sl.x1)) % (sl.x2 - sl.x1), wy = Math.round(fl.y(clamp(wx, fl.x1, fl.x2))) - 6 - (i % 3) * 4; b.fillRect(wx, wy, 7, 1); } }
      });
      if (layout.mop && !S.mopGot) { const mf = floors[layout.mop.floor], my = mf.y(layout.mop.x); spr(b, layout.mop.frond ? SPR.frond : SPR.mop, layout.mop.x - (layout.mop.frond ? 4 : 3), my - 11, false); if ((f0 >> 4) & 1) { b.fillStyle = "#fff6c8"; b.fillRect(layout.mop.x + 3, my - 13, 1, 1); } }
      if (!layout.mastFoot) { b.fillStyle = layout.skin.sea; b.fillRect(0, 250, W, 6); b.fillStyle = layout.skin.foam;
        for (let x = (S.frame >> 2) % 16 - 16; x < W; x += 16) b.fillRect(x, 251, 6, 1); }   // levels 2-4 have no sea strip: the mast carries on down
      // treasure map on the crane hook (until the captain grabs it)
      const m = layout.mapItem; if (m && !(S.mode === "win" && S.t > 13)) { b.fillStyle = "#d8b27a"; b.fillRect(m.x + 4, 23, 1, m.y - 23); spr(b, SPR.map, m.x, m.y, false); }
      S.coinList.forEach(c => { if (c.got) return; const cy = floors[c.floor].y(c.x) - c.h; spr(b, (S.frame >> 4) % 4 === 3 ? SPR.coinThin : SPR.coin, c.x - 3, cy - 3 + (((S.frame >> 4) & 1) ? 0 : -1), false); });
      drawCaptain(S.t);
      S.goats.forEach(g => spr(b, (f0 >> 3) & 1 ? SPR.goatA : SPR.goatB, g.x - 5, g.y - 8, g.dir < 0));
      S.gulls.forEach(g => { let gs = (f0 >> 3) & 1 ? SPR.gullUp : SPR.gullDn;
        const cliff = sk.scene === "cliff";
        if (cliff) gs = (f0 >> 3) & 1 ? SPR.gullUpCliff : SPR.gullDnCliff;   // Joe t325u: white gull, no black outline. Blue underside keeps it visible on the pale waterfall.
        spr(b, gs, g.x - (cliff ? 5 : 4), g.y - (cliff ? 2 : 2), g.dir < 0); });
      S.balls.forEach(bl => { spr(b, bl.coco ? SPR.coco : bl.barrel ? SPR.barrel : bl.bounce ? SPR.bball : sk.boulders ? SPR.boulder : SPR.ball, bl.x - (bl.coco ? 3 : 4), bl.y - (bl.coco ? 3 : 4), ((bl.rot >> 3) & 1) === 1); if (bl.bounce && bl.state === "roll") { b.fillStyle = "rgba(0,0,0,.35)"; b.fillRect(Math.round(bl.x) - 3, Math.round(floors[bl.floor].y(clamp(bl.x, floors[bl.floor].x1, floors[bl.floor].x2))) - 1, 6, 1); } });
      // Rex
      const blink = rex.inv > 0 && S.mode === "play" && (S.frame >> 2) & 1;
      const tipRex = S.mode === "win" && layout.capExit === "crowsNest" && S.t >= CRASH_T;   // from the crash on, Rex is painted after the ship rolls (runs along the mast, below)
      if (!blink && !tipRex) {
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
          if (layout.mop && layout.mop.frond) { const X = Math.round(ex), Y = Math.round(ey); b.fillStyle = "#3fae49"; b.fillRect(X - 4, Y - 1, 9, 3); b.fillRect(X - 3, Y - 3, 2, 2); b.fillRect(X + 2, Y - 3, 2, 2); b.fillRect(X - 3, Y + 2, 2, 2); b.fillRect(X + 2, Y + 2, 2, 2); b.fillStyle = "#5d7a3a"; b.fillRect(X - 1, Y, 3, 1); b.fillRect(X - 4, Y + 1, 1, 1); b.fillRect(X + 4, Y + 1, 1, 1); }   // (a palm frond swishing)
          else {
          b.fillStyle = "#f2f2f2"; b.fillRect(Math.round(ex) - 2, Math.round(ey) - 1, 5, 3); b.fillStyle = "#c8c0a8"; b.fillRect(Math.round(ex) - 2, Math.round(ey) + 2, 1, 1); b.fillRect(Math.round(ex) + 2, Math.round(ey) + 2, 1, 1);
          }
        }
        if (rex.state === "hurt") for (let i = 0; i < 3; i++) { const a = S.t / 8 + i * 2.1; spr(b, SPR.star, rex.x - 2 + Math.cos(a) * 7, ry - 6 + Math.sin(a) * 2, false); }
      }
      if (sk.rain) { b.fillStyle = "rgba(190,210,240,.55)"; for (let i = 0; i < sk.rain; i++) { const x = (i * 37 + f0 * 2) % (W + 40) - 20, y = (i * 53 + f0 * 6) % H; b.fillRect(x, y, 1, 3); b.fillRect(x - 1, y + 3, 1, 2); } }
      if (sk.lightning && (f0 % sk.lightning < 4 || (f0 % sk.lightning > 8 && f0 % sk.lightning < 11))) { b.fillStyle = "rgba(255,255,255,.28)"; b.fillRect(0, 13, W, H - 13); }
      // Crow's Nest ending: Rex alone up top, the mast sways, and then CRASH! The ship hits a reef.
      if (S.mode === "win" && layout.capExit === "crowsNest") {
        // CRASH! the ship jolts, then tips all the way over onto its side and the sea rushes in (sets up Shipwreck Reef)
        const t = S.t, ramp = Math.min(1, Math.max(0, (t - 170) / 40)), TIP0 = CRASH_T + 24, TIP1 = CRASH_T + 120, TIP = K.tipAngle || 1.45;
        const u = Math.min(1, Math.max(0, (t - TIP0) / (TIP1 - TIP0))), ease = u * u * (3 - 2 * u);
        const sway = t < TIP0 ? Math.sin((t - 170) / 13) * 0.05 * ramp : 0;
        const ang = sway + (t >= CRASH_T ? 0.04 * Math.min(1, (t - CRASH_T) / 8) + (TIP - 0.04) * ease : 0);
        const shake = t >= CRASH_T && t < CRASH_T + 36 ? ((t * 7) % 5 - 2) * 2 : 0;
        if (ang || shake) { const rc = rot.getContext("2d"); rc.clearRect(0, 0, W, H); rc.drawImage(buf, 0, 0);
          for (let i = 0; i < sk.sky.length; i++) { b.fillStyle = sk.sky[i]; b.fillRect(0, Math.floor(i * H / sk.sky.length), W, Math.ceil(H / sk.sky.length) + 1); }
          const py = 250 - 110 * ease, sc = 1 - 0.2 * ease;   // the pivot climbs to mid-screen as she rolls, so the whole capsized ship stays in view
          b.save(); b.translate(112 + shake, py + (shake ? shake / 2 : 0)); b.rotate(ang); b.scale(sc, sc); b.drawImage(rot, -112, -py); b.restore(); }
        if (t >= CRASH_T) {   // the sea and the reef: the water rises as the ship rolls over
          const sea = Math.round(H - 8 - 52 * ease), f2 = S.frame;
          b.fillStyle = sk.sea || "#2a5d8f"; b.fillRect(0, sea, W, H - sea); b.fillStyle = "rgba(255,255,255,.75)";
          for (let x = -8; x < W; x += 16) b.fillRect(x + ((f2 >> 2) % 16), sea + ((x >> 4) & 1), 9, 2);
          b.fillStyle = "#3a3a44"; [[30, 9], [74, 6], [176, 11], [206, 7]].forEach(([rx, rh]) => { b.fillRect(rx - 6, sea - rh + 4, 12, rh); b.fillRect(rx - 3, sea - rh, 6, 4); });
          if (t < CRASH_T + 60 || ease > 0) { b.fillStyle = "rgba(255,255,255,.8)"; for (let i = 0; i < 6; i++) b.fillRect(120 + i * 11 - Math.round(ease * 40), sea - 4 - ((f2 + i * 5) % 8), 3, 3); }   // spray where the hull hits the water
        }
        if (t >= CRASH_T) {   // Joe 2026-12-02: as she tips, Rex RUNS along the mast to stay on top of it (like a log rolling), instead of tipping over with the picture
          const mx = layout.mastX || 112, py = 250 - 110 * ease, sc = 1 - 0.2 * ease, sh = shake, ca = Math.cos(ang), sa = Math.sin(ang);
          const toScr = (lx, ly) => [112 + sh + sc * ((lx - 112) * ca - (ly - py) * sa), py + (sh ? sh / 2 : 0) + sc * ((lx - 112) * sa + (ly - py) * ca)];
          const ny = rex.y, edge = mx - 6;   // the mast's left side becomes its top as she rolls to the right
          // three beats: a dash along the crow's nest to the mast (u 0-0.3), hang on there while she leans (to ~40 degrees), then hop onto the mast and RUN
          // out along it toward its far end (the top of the mast), leaning into the slope and standing up straight as it goes horizontal
          const RUN_D = 48, x0 = rex.x, A = 0.3, HOLD = 0.46, uA = Math.min(1, u / A), uB = Math.max(0, (u - HOLD) / (1 - HOLD)), lean = 0.5 * (ang - Math.PI / 2);
          let lx, ly, rotR, flip, run;
          if (u < HOLD) { lx = x0 + (edge - 2 - x0) * uA; ly = ny; rotR = ang; flip = edge < x0; run = u > 0 && u < A; }
          else { const bl = Math.min(1, uB / 0.2); lx = edge - 2 * (1 - bl); ly = ny - RUN_D * (uB * (2 - uB)); rotR = ang + (lean - ang) * bl; flip = false; run = u < 1; }   // Joe 2026-12-02 (t183u): out along the mast to its far end (up the mast = to the RIGHT once she is on her side), a third slower than before (72 px -> 48 px in the same time)
          const [fx2, fy2] = toScr(lx, ly), jolt = t < CRASH_T + 30 ? -4 : 0;
          const spr2 = t < CRASH_T + 30 ? SPR.jump : run ? (((t >> 2) & 1) ? SPR.walk : SPR.stand) : SPR.stand;
          if (u >= 1) flip = ((t >> 5) & 1) === 1;   // she's down: Rex looks this way and that
          S.tipRex = { x: fx2, y: fy2, rot: rotR, u, onMast: u >= HOLD, run, lx, ly, flip };   // QA: where Rex is drawn as she tips
          b.save(); b.translate(Math.round(fx2), Math.round(fy2) + jolt); b.rotate(rotR); b.scale(sc, sc); ArcadeKit.paintRex(b, spr2, -5, u >= HOLD ? -13 : -16, flip); b.restore();   // on the mast his boots sit on its top line
          if (run && uB > 0 && ((t >> 2) & 1)) { b.fillStyle = "rgba(255,255,255,.6)"; b.fillRect(Math.round(fx2) - 5, Math.round(fy2) - 1, 2, 1); }   // a little scuff of spray from his boots, behind him
        }
        if (t >= CRASH_T && t < CRASH_T + 5) { b.fillStyle = "rgba(255,255,255,.7)"; b.fillRect(0, 0, W, H); }
        if (t > 150 && t < CRASH_T - 10) bubbleRex((layout.rexLine != null ? layout.rexLine : "WHO'S STEERING THE SHIP?"));
        if (t >= CRASH_T && t < CRASH_T + 60) { b.font = font; const sc = 1 + Math.min(1, (t - CRASH_T) / 10); b.save(); b.translate(112, 104); b.scale(sc, sc); b.fillStyle = "#000"; b.fillText("CRASH!", -22, 1); b.fillStyle = "#ff8a3d"; b.fillText("CRASH!", -23, 0); b.restore(); }
        if (t >= CRASH_T + 40 && t < K.winFrames - 115) {   // Rex has tipped away with the ship, so his line is a banner at the top
          const line = (layout.crashLine != null ? layout.crashLine : "WE'VE HIT A REEF!"); b.font = font; const w = Math.ceil(b.measureText(line).width) + 12, x0 = Math.round((W - w) / 2);
          b.fillStyle = "#fff"; b.fillRect(x0, 30, w, 15); b.fillStyle = "#000"; b.fillRect(x0, 30, w, 1); b.fillRect(x0, 44, w, 1); b.fillRect(x0, 30, 1, 15); b.fillRect(x0 + w - 1, 30, 1, 15); b.fillText(line, x0 + 6, 41);
        }
      }
      S.fx.forEach(f => {
        if (f.type === "text") { b.font = fontS; b.fillStyle = "#000"; b.fillText(f.text, f.x - 9, f.y - f.t / 3 + 1); b.fillStyle = "#ffd23f"; b.fillText(f.text, f.x - 10, f.y - f.t / 3); }
        else { b.fillStyle = "#fff6c8"; for (let i = 0; i < 6; i++) { const a = i * 1.05, d = f.t / 2; b.fillRect(Math.round(f.x + Math.cos(a) * d), Math.round(f.y + Math.sin(a) * d), 1, 1); } }
      });
      // HUD
      b.fillStyle = "rgba(0,0,0,.72)"; b.fillRect(0, 0, W, 13); b.font = font;
      spr(b, SPR.heart, 3, 3, false); b.fillStyle = "#fff"; b.fillText("x" + S.lives, 12, 10);
      spr(b, SPR.coin, 52, 3, false); b.fillText(S.coins + "/" + S.coinList.length, 62, 10);
      const sc = String(RP ? opts.hudScore() : S.score).padStart(6, "0"); b.fillStyle = "#ffd23f"; b.fillText(sc, W - 4 - b.measureText(sc).width, 10);
      const introOn = S.mode === "ready" && layout.intro && K.introFrames && !S.deaths;
      if (introOn && S.t > 15) bubbleRex(layout.intro);
      if (S.mode === "win" && layout.rexLine && layout.capExit !== "crowsNest" && S.t > 100 && S.t < K.winFrames - 112) bubbleRex(layout.rexLine);
      if (S.mode === "ready" && !(introOn && S.t < K.introFrames - 75)) { centerText(layout.title.toUpperCase(), 120, "#ffd23f", null, true, ArcadeKit.TITLE_W); centerText(S.deaths ? "TRY AGAIN!" : "READY!", 134, "#fff"); if (layout.hint && !S.deaths) centerText(layout.hint, 148, "#9fd3ff", "s"); }
      if (S.mode === "over") ArcadeKit.drawAwayTitle(b, W, S.t, H);
      if (S.mode === "win" && S.t > K.winFrames - 110) { centerText("STAGE CLEAR!", 128, "#ffd23f"); centerText(layout.winLine != null ? layout.winLine : "AFTER HIM, REX!", 142, "#fff", "s"); }
      if (S.paused) { b.fillStyle = "rgba(0,0,0,.55)"; b.fillRect(0, 13, W, H - 13); centerText("PAUSED", 128, "#fff"); }
      // Joe t323u: keep "Level N: Name" at the top of arcade screens during play. The 13 px HUD is full, so a slim strip sits just under it.
      if (layout.title && S.mode !== "ready" && S.mode !== "over") {
        const TT = String(layout.title).toUpperCase();
        b.font = fontS;
        const tw = b.measureText(TT).width;
        b.fillStyle = "rgba(0,0,0,.62)";
        b.fillRect(0, 13, W, 8);
        b.fillStyle = "#ffd23f";
        b.fillText(TT, Math.round((W - tw) / 2), 19);
      }
      ArcadeKit.blitShake(ctx, buf, canvas, S.t, S.mode === "over");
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
      W, H, S, rex, input, floors, layout, K, pressDig() {}, sprayState: i => sprayState(layout.spray[i]), gone,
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
      spawnGoatAt(x, floor, dir) { const g = { x, y: 0, dir, floor, row: goatRow(floor) }; g.y = goatY(g); S.goats.push(g); },
      clearBalls() { S.balls = []; }, holdThrows(v) { S.throwT = v ? 1e9 : K.firstThrow; },
      // search-bot helpers: step without drawing, and rewindable snapshots
      tick(n) { for (let i = 0; i < n; i++) step(); },
      snapshot() { return { S: Object.assign({}, S, { fx: [], crT: S.crT.slice(), goneT: S.goneT.slice(), balls: S.balls.map(bl => Object.assign({}, bl, { seen: new Set(bl.seen) })), coinList: S.coinList.map(c => Object.assign({}, c)), gulls: S.gulls.map(g => Object.assign({}, g)), goats: S.goats.map(g => Object.assign({}, g)) }), swayV,
        rex: Object.assign({}, rex, { jumped: rex.jumped ? new Set(rex.jumped) : rex.jumped, cleared: (rex.cleared || []).slice() }), input: Object.assign({}, input) }; },
      restore(sn) { Object.assign(S, sn.S, { fx: [], crT: (sn.S.crT || S.crT).slice(), goneT: (sn.S.goneT || S.goneT).slice(), balls: sn.S.balls.map(bl => Object.assign({}, bl, { seen: new Set(bl.seen) })), coinList: sn.S.coinList.map(c => Object.assign({}, c)), gulls: (sn.S.gulls || []).map(g => Object.assign({}, g)), goats: (sn.S.goats || []).map(g => Object.assign({}, g)) }); swayV = sn.swayV || 0;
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
  shroud: "rgba(30,20,12,.6)", sail: "rgba(48,40,34,.62)", sailShade: "rgba(24,20,16,.7)", loose: "#a08866", looseShade: "#6e5a40", mast: "#6b4422", mastLight: "#916433", mastDark: "#3f2610",
  yard: "#7a4a22", yardTop: "#b8824a", yardDark: "#3a2410", band: "#2c2c34", plank: "#8a5a2b", plankTop: "#c8904f", plankDark: "#4a2e14", nail: "#e0c080",
  ladder: "#cdb48a", rung: "#ead7ae", sea: "#2a5470", foam: "#a8d0e6", rain: 0, lightning: 0 };
const mastSkin = (o) => Object.assign({}, CLIMB_SKIN_MAST, o);
const climbCopy = k => JSON.parse(JSON.stringify(CLIMB_LAYOUTS[k]));
Object.assign(CLIMB_LAYOUTS, {
  // L1 Lower Rigging (calm): slow barrels on gentle yardarms, lots of rope ladders, a mop to grab
  lowerRigging: Object.assign(climbCopy("harborHeist"), {
    title: "Lower Rigging", hint: "CLIMB! GRAB THE MOP TO SWISH BARRELS", skin: mastSkin({}), mapItem: null, capHasMap: true, capExit: "climb",
    capLine: "COME AND GET ME, LANDLUBBER!", mop: { floor: 2, x: 168 },
    knobs: { ballSpeed: 0.8, throwEvery: 150, throwJitter: 40, ladderChance: 0.25, maxBalls: 5, firstThrow: 100, barrelEvery: 2, mopFrames: 480 } }),
  // L2 Broken Ratlines: snapped rope ladders, and barrels start dropping down the ladders
  brokenRatlines: Object.assign(climbCopy("brokenLadders"), {
    title: "Broken Ratlines", hint: "", skin: mastSkin({ sky: ["#3f4b5c", "#4b586b", "#59677a", "#6d7a8a", "#808c98"], rain: 18 }),
    mapItem: null, capHasMap: true, capExit: "climb", capLine: "YE'LL NEVER MAKE IT!", mop: { floor: 2, x: 120 },
    knobs: { ballSpeed: 0.95, throwEvery: 125, throwJitter: 40, ladderChance: 0.35, maxBalls: 6, firstThrow: 80, barrelEvery: 2 } }),
  // L3 Yardarm Gaps: jump the gaps while seagulls swoop and loose sails push Rex sideways
  yardarmGaps: Object.assign(climbCopy("gapBeams"), {
    title: "Yardarm Gaps", hint: "JUMP THE GAPS! WATCH THE GULLS", skin: mastSkin({ sky: ["#343e4c", "#3e4858", "#4a5566", "#5a6676", "#6c7886"], rain: 40, lightning: 520 }),
    mapItem: null, capHasMap: true, capExit: "climb", capLine: "THE CROW'S NEST BE MINE!", mop: { floor: 4, x: 186 },
    sails: [{ floor: 3, x1: 6, x2: 78, dir: 1, period: 230 }, { floor: 6, x1: 154, x2: 220, dir: -1, period: 260, phase: 100 }],
    knobs: { ballSpeed: 1.05, throwEvery: 110, throwJitter: 35, ladderChance: 0.45, maxBalls: 6, firstThrow: 75, barrelEvery: 2, gullEvery: 280, gullFirst: 150 } }),
  // L4 The Crow's Nest: full storm, the mast sways so the yardarms tilt back and forth; Pete waits in the crow's nest
  crowsNestTop: Object.assign(climbCopy("bounceDeck"), {
    title: "The Crow's Nest", hint: "THE MAST IS SWAYING! HOLD ON!", skin: mastSkin({ sky: ["#22283a", "#2c3346", "#363e52", "#424b60", "#50596e"], cloud: "#1c2230", cloud2: "#2a3142", rain: 70, lightning: 300 }),
    mapItem: null, capHasMap: true, capExit: "crowsNest", capLine: "SAY YE'R PRAYERS!", winLine: "", rexLine: "WHO'S STEERING THE SHIP?", crashLine: "WE'VE HIT A REEF!",
    mop: { floor: 3, x: 112 }, captain: { x: 112, floor: 7, dir: -1 }, mastX: 112,
    knobs: { ballSpeed: 1.1, throwEvery: 100, throwJitter: 30, ladderChance: 0.50, maxBalls: 7, firstThrow: 70, barrelEvery: 2, bounceEvery: 0, gullEvery: 320, gullFirst: 160, sway: 5, swayPeriod: 280, winFrames: 600 } })
});
// Joe 2026-12-02 (t232u): on levels 2, 3 and 4 the bottom of the screen is the mast itself, not a ship's deck: the bottom floor (same collision) is drawn as a spar, with no planks or posts under it. Level 1 keeps its deck.
["brokenRatlines", "yardarmGaps", "crowsNestTop"].forEach(k => { CLIMB_LAYOUTS[k].mastFoot = true; });
CLIMB_LAYOUTS.crowsNestTop.floors[7] = { x1: 56, x2: 168, yl: 78, yr: 78, flow: -1 };
CLIMB_LAYOUTS.crowsNestTop.ladders = CLIMB_LAYOUTS.crowsNestTop.ladders.map(L => L.b === 7 ? (L.broken ? Object.assign(L, { x: 152 }) : Object.assign(L, { x: 66 })) : L);
const CROWS_BY_LEVEL = ["lowerRigging", "brokenRatlines", "yardarmGaps", "crowsNestTop"];
/* ---- Cliffs of Insanity (landmark 7): up the face of Skull Rock beside the waterfall. Ledges are the girders, vines are the ladders,
   Pete rolls boulders down (and later bouncing coconuts). Layouts are written per ledge row: levels[] = { x1, x2, yl, yr, flow, segs (gaps), crumble }
   and cliffLayout() cuts them into floor segments (crumbly pieces are their own segments) and maps ladders/coins/Pete onto them. ---- */
const CLIMB_SKIN_CLIFF = { scene: "cliff", ropeLadders: true, boulders: true, fallX: 200, sky: ["#3b2a5a", "#6a3d6e", "#a85a6a", "#e08a5e", "#f6b86a"], cloud: "rgba(255,214,170,.55)",
  rock: "#8f8b80", rock2: "#88847a", rockDark: "#6a665d", rockLight: "#aaa598", moss: "#5f8a3c", mossDark: "#466b2a", eye: "#2a2620", fall: "#bfe6f6", fallHi: "#d7eef8",
  jungle: "#2f5a2c", ledge: "#6e5a42", ledgeDark: "#352a1e", mossTop: "#78b844", crack: "#a8875a", ladder: "#3f8a2e", rung: "#7cc04a", vineRope: "#3f8a2e", sea: "#3a8ab0", foam: "#e8f6ff" };
function cliffLayout(o) {
  const floors = [], rows = [];
  o.levels.forEach((lv, li) => {
    const yAt = x => lv.yl + (lv.yr - lv.yl) * (x - lv.x1) / (lv.x2 - lv.x1), ids = [];
    (lv.segs || [[lv.x1, lv.x2]]).forEach(([a, b]) => {
      const cuts = (lv.crumble || []).filter(c => c[0] >= a && c[1] <= b).sort((p, q) => p[0] - q[0]); let x = a; const pieces = [];
      cuts.forEach(c => { if (c[0] > x) pieces.push([x, c[0], false]); pieces.push([c[0], c[1], true]); x = c[1]; }); if (x < b) pieces.push([x, b, false]);
      pieces.forEach(([p, q, cr]) => { const f = { x1: p, x2: q, yl: yAt(p), yr: yAt(q), row: li }; if (lv.flow) f.flow = lv.flow; if (cr) f.crumble = true; ids.push(floors.length); floors.push(f); });
    });
    rows.push(ids);
  });
  const at = (li, x) => { const ids = rows[li]; return ids.find(i => x >= floors[i].x1 && x <= floors[i].x2 && !floors[i].crumble) ?? ids.find(i => x >= floors[i].x1 && x <= floors[i].x2) ?? ids[0]; };
  const goal = o.levels.length - 1;
  return Object.assign({}, o, { floors, levels: undefined,
    ladders: o.ladders.map(L => Object.assign({}, L, { a: at(L.a, L.x), b: at(L.b, L.x) })),
    coins: o.coins.map(c => ({ floor: at(c.level, c.x), x: c.x, h: c.h })),
    mop: o.mop ? { floor: at(o.mop.level, o.mop.x), x: o.mop.x, frond: o.mop.frond } : undefined,   // (mop: { level, x } is mapped to the built floor id like the coins)
    start: { x: o.start.x, floor: at(0, o.start.x) }, captain: Object.assign({}, o.captain, { floor: at(goal, o.captain.x) }), goalFloor: at(goal, o.captain.x),
    skin: o.skin || CLIMB_SKIN_CLIFF, mapItem: null, capHasMap: true });
}
const cliffSkin = o => Object.assign({}, CLIMB_SKIN_CLIFF, o);
Object.assign(CLIMB_LAYOUTS, {
  // L1 Mossy Ledges (gentle): plenty of vines, slow boulders rolling down the sloped ledges
  mossyLedges: cliffLayout({
    title: "Mossy Ledges", hint: "", intro: "THE TRAIL ENDS AT THE\nCLIFFS OF INSANITY!\nUP THE VINES!", capExit: "climb", capLine: "GO HOME, BOY!",
    levels: [{ x1: 0, x2: 224, yl: 244, yr: 244, flow: -1 }, { x1: 16, x2: 224, yl: 214, yr: 206 }, { x1: 0, x2: 196, yl: 174, yr: 182 }, { x1: 16, x2: 196, yl: 150, yr: 142 },
      { x1: 0, x2: 196, yl: 110, yr: 118 }, { x1: 0, x2: 152, yl: 78, yr: 78, flow: 1 }],
    ladders: [{ x: 186, a: 0, b: 1 }, { x: 30, a: 1, b: 2 }, { x: 112, a: 1, b: 2 }, { x: 72, a: 2, b: 3 }, { x: 180, a: 2, b: 3 }, { x: 36, a: 3, b: 4 }, { x: 150, a: 3, b: 4 }, { x: 132, a: 4, b: 5 }],
    coins: [{ level: 1, x: 214 }, { level: 2, x: 8 }, { level: 3, x: 188 }, { level: 4, x: 184, h: 17 }],
    start: { x: 14 }, captain: { x: 18, dir: 1 }, skin: cliffSkin({ height: 0, sky: ["#4f8fd0", "#6fa6d8", "#93bedf", "#bcd6de", "#e2e2c8"], cloud: "rgba(255,255,255,.7)" }),
    // Joe 2026-12-02 even out the levels: ballSpeed 0.58 -> 0.66, throwEvery 220 -> 195, ladderChance 0.12 -> 0.16
    knobs: { edgeDrop: 14, ballFallVX: 0.1, goatEvery: 520, goatFirst: 300, ballSpeed: 0.85, throwEvery: 120, throwJitter: 40, ladderChance: 0.55, maxBalls: 6, firstThrow: 100, introFrames: 220, gullEvery: 420, gullFirst: 260 } }),
  // L2 Broken Cliff Face: cracked ledges crumble if Rex stands on them for 2 seconds (they grow back), snapped vines
  brokenCliff: cliffLayout({
    title: "Broken Cliff Face", hint: "CRACKED LEDGES CRUMBLE!", capExit: "climb", capLine: "COCONUTS FOR YE!",
    levels: [{ x1: 0, x2: 224, yl: 244, yr: 244, flow: 1 }, { x1: 0, x2: 196, yl: 206, yr: 214, crumble: [[52, 84]] }, { x1: 16, x2: 196, yl: 182, yr: 174, crumble: [[112, 136]] },
      { x1: 0, x2: 196, yl: 142, yr: 150, crumble: [[84, 116]] }, { x1: 16, x2: 196, yl: 118, yr: 110, crumble: [[120, 156]] }, { x1: 72, x2: 196, yl: 78, yr: 78, flow: -1 }],
    ladders: [{ x: 24, a: 0, b: 1 }, { x: 100, a: 1, b: 2 }, { x: 180, a: 1, b: 2, broken: true }, { x: 150, a: 2, b: 3 }, { x: 40, a: 2, b: 3, broken: true },
      { x: 180, a: 3, b: 4 }, { x: 60, a: 3, b: 4 }, { x: 96, a: 4, b: 5 }],
    coins: [{ level: 1, x: 188 }, { level: 2, x: 24 }, { level: 3, x: 188 }, { level: 4, x: 188 }],
    start: { x: 10 }, captain: { x: 180, dir: -1 }, skin: cliffSkin({ height: 1, sky: ["#5a6fb0", "#7f88c0", "#b0a0b8", "#e0b890", "#f4d29a"] }),
    knobs: { edgeDrop: 14, ballFallVX: 0.1, goatEvery: 440, goatFirst: 260, ballSpeed: 1.0, throwEvery: 100, throwJitter: 40, ladderChance: 0.60, maxBalls: 7, firstThrow: 80, gullEvery: 340, gullFirst: 200 } }),   // ballSpeed 0.78 -> 0.8, throwEvery 175 -> 168
  // L3 Beside the Waterfall: gaps to jump, coconuts that bounce unpredictably, and spray that pushes Rex back down the vines by the falls
  besideFalls: cliffLayout({
    title: "Beside the Waterfall", hint: "PALM FRONDS SWISH YOUR ENEMIES!", capExit: "climb", capLine: "LEAVE OFF FOLLOWING\nME AT ONCE!",
    levels: [{ x1: 0, x2: 224, yl: 244, yr: 244, flow: -1 }, { x1: 16, x2: 196, yl: 214, yr: 206, segs: [[16, 104], [122, 196]] }, { x1: 0, x2: 196, yl: 174, yr: 182, segs: [[0, 84], [102, 196]] },
      { x1: 16, x2: 196, yl: 150, yr: 142, segs: [[16, 130], [148, 196]] }, { x1: 0, x2: 196, yl: 110, yr: 118, segs: [[0, 60], [78, 196]] }, { x1: 0, x2: 152, yl: 78, yr: 78, flow: 1 }],
    ladders: [{ x: 186, a: 0, b: 1 }, { x: 40, a: 1, b: 2 }, { x: 150, a: 1, b: 2, broken: true }, { x: 184, a: 2, b: 3 }, { x: 40, a: 3, b: 4 }, { x: 120, a: 4, b: 5 }],
    mop: { level: 2, x: 10, frond: true },   // Joe t246u: a palm frond (was a mop; same pickup) at the far left end of the 3rd ledge (off Rex's usual path): swish away boulders, coconuts, gulls and goats on the way to the spray vine on the right
    spray: [{ x: 186, a: 0, period: 260, on: 70 }, { x: 184, a: 4, period: 240, on: 60, phase: 120 }, { x: 40, a: 5, period: 420, on: 40, phase: 100 }, { x: 120, a: 8, period: 380, on: 36, phase: 260 }],   // Joe t249u: a:0 / a:4 tie each right-hand spray to its own ladder (before, the x-186 entry shadowed the x-184 one, so the art on the lower vine never pushed and the upper vine pushed without art). Joe t244u: the two upper ladders spray now and then (longer period, shorter burst, different phases)
    coins: [{ level: 1, x: 24 }, { level: 2, x: 190 }, { level: 3, x: 24 }, { level: 4, x: 190, h: 17 }],
    start: { x: 14 }, captain: { x: 18, dir: 1 }, skin: cliffSkin({ height: 2, sky: ["#4a3a72", "#7a4c7e", "#b8687a", "#e8946a", "#f6c27a"] }),
    knobs: { edgeDrop: 14, ballFallVX: 0.1, goatEvery: 380, goatFirst: 220, ballSpeed: 1.08, throwEvery: 88, throwJitter: 35, ladderChance: 0.62, maxBalls: 8, firstThrow: 70, gullEvery: 300, gullFirst: 160, cocoEvery: 2, bounceH: 18, bouncePeriod: 44 } }),
  // L4 Up to the Skull: boulders, bouncing coconuts, a crumbly ledge and the spray, all together. Pete runs into the cave in the skull's mouth.
  upToSkull: cliffLayout({
    title: "Up to the Skull", hint: "", capExit: "cave", capLine: "YE'LL NEVER FIND ME IN HERE!", rexLine: "", winLine: "INTO THE CRYSTAL CAVES!",
    caveMouth: { x: 112 },
    levels: [{ x1: 0, x2: 224, yl: 244, yr: 244, flow: 1 }, { x1: 0, x2: 196, yl: 206, yr: 214, segs: [[0, 120], [138, 196]] }, { x1: 16, x2: 196, yl: 182, yr: 174, crumble: [[96, 124]] },
      { x1: 0, x2: 196, yl: 142, yr: 150, segs: [[0, 70], [88, 196]] }, { x1: 16, x2: 196, yl: 118, yr: 110, crumble: [[120, 148]] }, { x1: 56, x2: 168, yl: 78, yr: 78, flow: -1 }],
    ladders: [{ x: 20, a: 0, b: 1 }, { x: 60, a: 1, b: 2, broken: true }, { x: 184, a: 1, b: 2 }, { x: 40, a: 2, b: 3 }, { x: 150, a: 2, b: 3, broken: true },
      { x: 184, a: 3, b: 4 }, { x: 66, a: 4, b: 5 }, { x: 160, a: 4, b: 5, broken: true }],
    spray: [{ x: 184, period: 250, on: 60, phase: 60 }],
    coins: [{ level: 1, x: 100 }, { level: 2, x: 190 }, { level: 3, x: 160 }, { level: 4, x: 30 }],   // (the level-3 coin moved from x 10 to x 160 on the right segment: the palm frond sits at the left tip now)
    mop: { level: 3, x: 8, frond: true },   // Joe t251u: a palm frond at the far left tip of the 4th ledge: Rex arrives by the x-40 vine, has to walk back left to take it, then jump the gap to the spray vine (x 184) with it
    start: { x: 10 }, captain: { x: 140, dir: -1 }, skin: cliffSkin({ height: 3 }),
    // Joe 2026-12-02 (most of the landmark's time was this level): ballSpeed 0.92 -> 0.86, throwEvery 140 -> 152, maxBalls 5 -> 4, cocoEvery 3 -> 4
    // Joe t252u (too many birds, goats, boulders and coconuts at once): maxBalls 9 -> 5, throwEvery 80 -> 120, firstThrow 60 -> 90, cocoEvery 3 -> 4, gullEvery 260 -> 400, gullFirst 140 -> 240, goatEvery 340 -> 520, goatFirst 200 -> 380 (ballSpeed stays 1.12); mopFrames 600 for the palm frond
    knobs: { edgeDrop: 14, ballFallVX: 0.1, goatEvery: 520, goatFirst: 380, ballSpeed: 1.12, throwEvery: 120, throwJitter: 30, ladderChance: 0.65, maxBalls: 5, firstThrow: 90, gullEvery: 400, gullFirst: 240, cocoEvery: 4, bounceH: 18, bouncePeriod: 44, winFrames: 330, mopFrames: 600 } })
});
const CLIFF_BY_LEVEL = ["mossyLedges", "brokenCliff", "besideFalls", "upToSkull"];
/*CLIMB-END*/
