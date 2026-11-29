/*CLIMB-START*/
/* Climb arcade engine (Donkey Kong style). Engine + data: a layout object holds floors, ladders, coins, skin and
   difficulty knobs, so later Climb stops (5, 10, other episodes) are new data only. Draws pixel art into a 224x256 buffer.
   Floors can be split into segments with gaps to jump (cannonballs drop through the gaps). A ladder with broken: true is
   missing its middle rungs: Rex can't climb it, but cannonballs still roll down it. knobs.bounceEvery = n makes every n-th
   cannonball a red bouncer that hops as it rolls (run under it when it's high, or jump it when it's low). */
const ClimbEngine = (() => {
  const W = 224, H = 256, BR = 4.5; // field size, cannonball radius
  const DEFAULT_KNOBS = {
    rexSpeed: 1.0, climbSpeed: 0.75, jumpV: -2.45, gravity: 0.14, ladderGrab: 5, hitR: 3.3,
    ballSpeed: 0.8, ballFallVX: 0.5, ballLadderSpeed: 1.0, ladderChance: 0.25, maxBalls: 5,
    throwEvery: 165, throwJitter: 45, firstThrow: 100, windup: 24,
    readyFrames: 75, dieFrames: 110, invulnFrames: 60, winFrames: 270, overFrames: 100,
    jumpPoints: 100, coinPoints: 500, bounceEvery: 0, bounceH: 20, bouncePeriod: 46
  };
  const PAL = { H: "#6b3e1f", S: "#f1c27d", B: "#3b2412", E: "#1a1a1a", K: "#c8b273", k: "#9c8a52", G: "#5d7a3a", P: "#6b5232", O: "#3a2a1a",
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
    star: ["..y..", ".yyy.", "yyyyy", ".yyy.", ".y.y."]
  };
  function spr(c, s, x, y, flip) {
    const w = s[0].length;
    for (let r = 0; r < s.length; r++) for (let i = 0; i < w; i++) {
      const ch = s[r][flip ? w - 1 - i : i]; if (ch === ".") continue;
      c.fillStyle = PAL[ch] || ch; c.fillRect(Math.round(x) + i, Math.round(y) + r, 1, 1);
    }
  }
  function mkFloors(layout) { return layout.floors.map(f => Object.assign({}, f, { y: x => f.yl + (f.yr - f.yl) * (x - f.x1) / (f.x2 - f.x1) })); }
  function flowDir(f, cur) { return f.yl > f.yr ? -1 : f.yl < f.yr ? 1 : (f.flow || cur || 1); }
  function seeded(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

  // Static background: sky, harbor silhouettes, floors, ladders (skin colors come from the layout).
  function prerender(layout, floors) {
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const c = cv.getContext("2d"), sk = layout.skin, r = seeded(7);
    const bands = sk.sky; for (let i = 0; i < bands.length; i++) { c.fillStyle = bands[i]; c.fillRect(0, Math.floor(i * H / bands.length), W, Math.ceil(H / bands.length) + 1); }
    for (let i = 0; i < 60; i++) { c.fillStyle = r() < .3 ? "#fff6c8" : "#9fb4d8"; c.fillRect(Math.floor(r() * W), 14 + Math.floor(r() * 150), 1, 1); }
    c.fillStyle = sk.moon; c.beginPath(); c.arc(196, 34, 10, 0, 7); c.fill(); c.fillStyle = sk.sky[0]; c.beginPath(); c.arc(192, 31, 9, 0, 7); c.fill();
    c.fillStyle = sk.silhouette; // ship hull + masts (left, far)
    c.fillRect(6, 226, 62, 8); c.fillRect(12, 222, 50, 4); c.fillRect(30, 182, 2, 40); c.fillRect(48, 192, 2, 30);
    c.fillRect(22, 186, 18, 12); c.fillRect(42, 196, 14, 10);
    c.fillRect(214, 20, 4, 226); c.fillRect(150, 20, 70, 3); c.fillRect(150, 23, 1, 26); // crane tower + arm
    for (let y = 26; y < 240; y += 10) { c.fillRect(212, y, 8, 1); }
    floors.forEach((f, idx) => {
      for (let x = f.x1; x < f.x2; x += 8) {
        const w = Math.min(8, f.x2 - x), y = Math.round(f.y(x + w / 2));
        c.fillStyle = sk.plank; c.fillRect(x, y, w, 6); c.fillStyle = sk.plankTop; c.fillRect(x, y, w, 1);
        c.fillStyle = sk.plankDark; c.fillRect(x, y + 5, w, 1); c.fillRect(x, y + 1, 1, 4); c.fillStyle = sk.nail; c.fillRect(x + 4, y + 2, 1, 1);
      }
      if (idx === 0) for (let x = 8; x < W; x += 32) { c.fillStyle = sk.plankDark; c.fillRect(x, Math.round(f.y(x)) + 6, 3, 12); }
    });
    layout.ladders.forEach(L => {
      const top = Math.round(floors[L.b].y(L.x)), bot = Math.round(floors[L.a].y(L.x));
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
    return cv;
  }

  function create(canvas, layout, opts) {
    const K = Object.assign({}, DEFAULT_KNOBS, layout.knobs), rng = opts.rng || Math.random, sfx = opts.sfx || (() => {});
    const floors = mkFloors(layout), buf = document.createElement("canvas"); buf.width = W; buf.height = H;
    const b = buf.getContext("2d"), bg = prerender(layout, floors), ctx = canvas.getContext("2d");
    const font = '8px "Arcade MVM", monospace', fontS = '6px "Arcade MVM", monospace';
    const capFloor = floors[layout.captain.floor], capY = () => capFloor.y(layout.captain.x);
    const S = { mode: "ready", t: 0, frame: 0, lives: opts.lives, coins: 0, score: 0, jumps: 0, deaths: 0, balls: [], fx: [], paused: false,
      throwT: K.firstThrow, capHold: false, nextId: 1, thrown: 0, coinList: layout.coins.map(c => ({ floor: c.floor, x: c.x, h: c.h || 7, got: false })), ended: false };
    const rex = {}, input = { left: false, right: false, up: false, down: false, jumpQ: 0 };
    function resetRex() { Object.assign(rex, { x: layout.start.x, y: floors[layout.start.floor].y(layout.start.x), floor: layout.start.floor, state: "ground", vx: 0, vy: 0, face: 1, anim: 0, ladder: null, inv: K.invulnFrames, jumped: null, cleared: [], landedT: 0 }); }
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
      S.balls.push({ id: S.nextId++, x, y: capY() - BR, floor: layout.captain.floor, state: "roll", dir, vy: 0, rot: 0, seen: new Set(), bounce: !!(K.bounceEvery && S.thrown % K.bounceEvery === 0), bt: 0 });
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
    function hitTest() {
      if (rex.inv > 0) return null;
      const x1 = rex.x - 3, x2 = rex.x + 3, y1 = rex.y - 13, y2 = rex.y - 1;
      return S.balls.find(bl => { const nx = clamp(bl.x, x1, x2), ny = clamp(bl.y, y1, y2), dx = bl.x - nx, dy = bl.y - ny; return dx * dx + dy * dy < K.hitR * K.hitR; });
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
      if (S.mode === "win") { if (S.t === 1) sfx("win"); if (S.t === K.winFrames) { S.ended = true; opts.onWin && opts.onWin(stats()); } return; }
      updateRex(); updateCaptain(); updateBalls(); coins();
      const hit = hitTest(); if (hit) { rex.cleared = []; return die(hit); }
      if (rex.landedT > 0 && --rex.landedT === 0 && rex.cleared && rex.cleared.length) {   // landed safely: jump bonus
        const n = rex.cleared.length, pts = K.jumpPoints * n; rex.cleared = [];
        S.score += pts; S.jumps += n; fx("text", rex.x, rex.y - 18, "+" + pts); sfx("bonus");
      }
      if (rex.state === "ground" && rex.floor === layout.goalFloor) { S.balls = []; setMode("win"); }
    }

    function drawCaptain(t) {
      const c = layout.captain; let x = c.x - 7, y = capY() - 19, up = S.capHold, rope = null, hasMap = false;
      if (S.mode === "win") {
        const m = layout.mapItem;
        if (t < 26) { const p = t / 26; x = c.x - 7 + (m.x - c.x) * p; y -= Math.sin(Math.PI * p) * 16; up = true; hasMap = t > 13; }
        else if (t < 44) { x = m.x - 7; up = true; hasMap = true; rope = [x + 10, 0, x + 10, y + 1]; }
        else { const p = Math.min(1, (t - 44) / 120); x = m.x - 7 - p * 120; y = y - Math.sin(p * Math.PI * .9) * 26 - p * 30; up = true; hasMap = true; rope = [m.x + 3 - p * 70, 0, x + 10, y + 1]; }
      }
      if (rope) { b.fillStyle = "#d8b27a"; const n = 24; for (let i = 0; i <= n; i++) b.fillRect(Math.round(rope[0] + (rope[2] - rope[0]) * i / n), Math.round(rope[1] + (rope[3] - rope[1]) * i / n), 1, 2); }
      spr(b, up ? SPR.capUp : SPR.cap, x, y, false);
      spr(b, (S.frame >> 3) & 1 ? SPR.parrot : SPR.parrot2, x + 11, y + 4, false);
      if (S.capHold && S.mode === "play") spr(b, SPR.ball, x + 2, y - 9, false);
      if (hasMap) spr(b, SPR.map, x + 2, y - 8, false);
      if (S.mode === "win" && t > 30 && t < 150) bubble(Math.max(40, x + 8), Math.max(36, y - 14), layout.capLine || "ARRR! THE MAP BE MINE!");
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
    function draw() {
      b.drawImage(bg, 0, 0);
      b.fillStyle = layout.skin.sea; b.fillRect(0, 250, W, 6); b.fillStyle = layout.skin.foam;
      for (let x = (S.frame >> 2) % 16 - 16; x < W; x += 16) b.fillRect(x, 251, 6, 1);
      // treasure map on the crane hook (until the captain grabs it)
      const m = layout.mapItem; if (!(S.mode === "win" && S.t > 13)) { b.fillStyle = "#d8b27a"; b.fillRect(m.x + 4, 23, 1, m.y - 23); spr(b, SPR.map, m.x, m.y, false); }
      S.coinList.forEach(c => { if (c.got) return; const cy = floors[c.floor].y(c.x) - c.h; spr(b, (S.frame >> 4) % 4 === 3 ? SPR.coinThin : SPR.coin, c.x - 3, cy - 3 + (((S.frame >> 4) & 1) ? 0 : -1), false); });
      drawCaptain(S.t);
      S.balls.forEach(bl => { spr(b, bl.bounce ? SPR.bball : SPR.ball, bl.x - 4, bl.y - 4, ((bl.rot >> 3) & 1) === 1); if (bl.bounce && bl.state === "roll") { b.fillStyle = "rgba(0,0,0,.35)"; b.fillRect(Math.round(bl.x) - 3, Math.round(floors[bl.floor].y(clamp(bl.x, floors[bl.floor].x1, floors[bl.floor].x2))) - 1, 6, 1); } });
      // Rex
      const blink = rex.inv > 0 && S.mode === "play" && (S.frame >> 2) & 1;
      if (!blink) {
        let s = SPR.stand, flip = rex.face < 0, ry = rex.y - 16;
        if (rex.state === "climb") { s = SPR.climb; flip = ((rex.anim >> 3) & 1) === 1; }
        else if (rex.state === "air") s = SPR.jump;
        else if (rex.state === "hurt") { s = SPR.jump; ry = rex.baseY + rex.hop - 16; }
        else if (rex.anim && ((rex.anim >> 3) & 1)) s = SPR.walk;
        if (S.mode === "win") { s = SPR.jump; ry -= Math.abs(Math.sin(S.t / 9)) * 6; flip = false; }
        ArcadeKit.paintRex(b, s, rex.x - 5, ry, flip);
        if (rex.state === "hurt") for (let i = 0; i < 3; i++) { const a = S.t / 8 + i * 2.1; spr(b, SPR.star, rex.x - 2 + Math.cos(a) * 7, ry - 6 + Math.sin(a) * 2, false); }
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
      if (S.mode === "win" && S.t > 160) { centerText("STAGE CLEAR!", 128, "#ffd23f"); centerText(layout.winLine || "AFTER HIM, REX!", 142, "#fff", "s"); }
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
      snapshot() { return { S: Object.assign({}, S, { fx: [], balls: S.balls.map(bl => Object.assign({}, bl, { seen: new Set(bl.seen) })), coinList: S.coinList.map(c => Object.assign({}, c)) }),
        rex: Object.assign({}, rex, { jumped: rex.jumped ? new Set(rex.jumped) : rex.jumped, cleared: (rex.cleared || []).slice() }), input: Object.assign({}, input) }; },
      restore(sn) { Object.assign(S, sn.S, { fx: [], balls: sn.S.balls.map(bl => Object.assign({}, bl, { seen: new Set(bl.seen) })), coinList: sn.S.coinList.map(c => Object.assign({}, c)) });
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
/*CLIMB-END*/
