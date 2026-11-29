/*CAVE-START*/
/* Treasure Cave arcade engine (Lode Runner style). A 14x15 tile grid of planks (#, diggable), beams (=), ladders (H) and
   hand-over-hand ropes (-). Collect all the gold ($) while deckhand guards (G) chase Rex (bump = a life). Rex digs a
   hole left or right in a plank to trap a guard for a moment; holes fill back in. When all gold is taken, the exit
   ladder (S) appears; climb to the top row to win. Map, skin and knobs are data (CAVE_LAYOUTS). */
const CaveEngine = (() => {
  const { W, H, spr, seeded, clamp, makeGame } = ArcadeKit;
  const T = 16, COLS = 14, ROWS = 15, Y0 = 16;
  const DEFAULT_KNOBS = { rexFrames: 8, climbFrames: 9, fallFrames: 6, guardFrames: 14, guardFall: 8, digFrames: 14, holeFrames: 330, refillFrames: 50,
    trapFrames: 140, wakeFrames: 100, trapPoints: 75, winFrames: 250 };
  const SP = {
    guard: ["..eeeeee..", ".eeeeeeee.", ".eSSSSSSe.", "..SESSES..", "..SSSSSS..", "...SSSS...", "..WbWbWbW.", ".SWbWbWbWS",
      ".SbWbWbWb.", "..WbWbWbW.", "..bWbWbWb.", "..NNNNNN..", "..NN..NN..", "..NN..NN..", "..NN..NN..", "..OO..OO.."],
    guardW: ["..eeeeee..", ".eeeeeeee.", ".eSSSSSSe.", "..SESSES..", "..SSSSSS..", "...SSSS...", "..WbWbWbW.", ".SWbWbWbW.",
      ".SbWbWbWbS", "..WbWbWbW.", "..bWbWbWb.", "..NNNNNN..", ".NN....NN.", "NN......NN", "NN......NN", "OO......OO"],
    guardSleep: ["..eeeeee..", ".eeeeeeee.", ".eSSSSSSe.", "..SlSSlS..", "..SSSSSS..", "...SSSS...", "..WbWbWbW.", ".SWbWbWbWS",
      ".SbWbWbWb.", "..WbWbWbW.", "..bWbWbWb.", "..NNNNNN..", "..NN..NN..", "..NN..NN..", "..NN..NN..", "..OO..OO.."],
    z: ["WWW", "..W", ".W.", "WWW"]
  };
  function parse(layout) {
    const g = layout.map.map(row => row.split("")), out = { grid: g, gold: [], guards: [], rex: null, exit: [] };
    g.forEach((row, r) => row.forEach((ch, c) => {
      if (ch === "$") { out.gold.push({ c, r, got: false }); row[c] = "."; }
      else if (ch === "G") { out.guards.push({ c, r }); row[c] = "."; }
      else if (ch === "R") { out.rex = { c, r }; row[c] = "."; }
      else if (ch === "S") { out.exit.push({ c, r }); row[c] = "."; }
    }));
    return out;
  }
  function prerender(layout) {
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const c = cv.getContext("2d"), sk = layout.skin, r = seeded(53);
    c.fillStyle = sk.wall; c.fillRect(0, 0, W, H);
    for (let x = 0; x < W; x += 12) { c.fillStyle = (x / 12) & 1 ? sk.wall2 : sk.wall; c.fillRect(x, 13, 12, H); c.fillStyle = sk.wallLine; c.fillRect(x, 13, 1, H); }
    for (let i = 0; i < 40; i++) { c.fillStyle = sk.wallLine; c.fillRect(Math.floor(r() * W), 13 + Math.floor(r() * H), 2, 1); }
    // ribs of the hull + lanterns
    c.fillStyle = sk.rib; [30, 110, 190].forEach(x => c.fillRect(x, 13, 6, H));
    [[70, 40], [150, 104], [40, 168], [180, 216]].forEach(([x, y]) => { const gr = c.createRadialGradient(x, y, 1, x, y, 26); gr.addColorStop(0, "rgba(255,200,90,.35)"); gr.addColorStop(1, "rgba(255,200,90,0)"); c.fillStyle = gr; c.fillRect(x - 26, y - 26, 52, 52); c.fillStyle = "#ffcc55"; c.fillRect(x - 2, y - 3, 4, 5); c.fillStyle = "#3a2410"; c.fillRect(x - 1, y - 6, 2, 3); });
    return cv;
  }
  function create(canvas, layout, opts) {
    const P = parse(layout), grid = P.grid, gold = P.gold, exitCells = P.exit;
    const rex = { c: 0, r: 0, tc: 0, tr: 0, p: 1, frames: 8, mv: null, face: 1, anim: 0, inv: 0, digT: 0, x: 0, y: 0, kind: "rex" };
    let G, holes = new Map(), exitOpen = false, guards = [], guardsOn = true, playT = 0, peteWin = null;
    const key = (c, r) => c + "," + r;
    const tile = (c, r) => (c < 0 || c >= COLS || r >= ROWS) ? "=" : r < 0 ? "." : grid[r][c];
    const hole = (c, r) => holes.get(key(c, r));
    const holeOpen = (c, r) => { const h = hole(c, r); return !!h && h.t >= G.K.digFrames; };
    const isSolid = (c, r) => { const ch = tile(c, r); return ch === "=" || (ch === "#" && !holeOpen(c, r)); };
    const isExit = (c, r) => exitOpen && exitCells.some(e => e.c === c && e.r === r);
    const isLadder = (c, r) => tile(c, r) === "H" || isExit(c, r);
    const isRope = (c, r) => tile(c, r) === "-";
    const trappedAt = (c, r, not) => guards.find(g => g !== not && g.trap > 0 && g.c === c && g.r === r && g.p >= 1);
    const guardAt = (c, r, not) => guards.find(g => g !== not && ((g.c === c && g.r === r) || (g.p < 1 && g.tc === c && g.tr === r)));
    const supported = (e, c, r) => isLadder(c, r) || isRope(c, r) || isSolid(c, r + 1) || isLadder(c, r + 1) || !!trappedAt(c, r + 1, e) || r + 1 >= ROWS;
    function px(e) { const c = e.c + (e.tc - e.c) * e.p, r = e.r + (e.tr - e.r) * e.p; e.x = c * T + 8; e.y = Y0 + r * T + T; }
    function begin(e, c, r, frames, mv) { e.tc = c; e.tr = r; e.p = 0; e.frames = frames; e.mv = mv; if (c !== e.c) e.face = c > e.c ? 1 : -1; }
    function advance(e) { if (e.p >= 1) return false; e.p = Math.min(1, e.p + 1 / e.frames); e.anim++; if (e.p >= 1) { e.c = e.tc; e.r = e.tr; return true; } return false; }
    function resetEntities() {
      Object.assign(rex, { c: P.rex.c, r: P.rex.r, tc: P.rex.c, tr: P.rex.r, p: 1, mv: null, face: 1, digT: 0 }); px(rex);
      guards = P.guards.map((s, i) => ({ c: s.c, r: s.r, tc: s.c, tr: s.r, p: 1, frames: 14, mv: null, face: -1, anim: 0, trap: 0, home: s, id: i, x: 0, y: 0, poof: 0 }));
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
      if (tile(c, r) !== "#" || hole(c, r) || isSolid(c, rex.r) || isLadder(c, rex.r) || isRope(c, rex.r) || guardAt(c, rex.r) || gold.some(g => !g.got && g.c === c && g.r === rex.r)) { G.sfx("bump"); return false; }
      holes.set(key(c, r), { c, r, t: 0 }); rex.digT = G.K.digFrames; G.sfx("dig"); return true;
    }
    function collect() {
      gold.forEach((g, i) => { if (!g.got && g.c === rex.c && g.r === rex.r) { g.got = true; px(rex); G.coin(rex.x, rex.y - 12, i);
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
      if (g.p < 1) { if (advance(g)) { if (holeOpen(g.c, g.r) && g.mv !== "out") { g.trap = K.trapFrames; G.S.score += K.trapPoints; G.fx("text", g.c * T + 8, Y0 + g.r * T, "TRAPPED!"); G.sfx("trap"); } } return; }
      if (g.trap > 0) { if (--g.trap === 0) { if (!isSolid(g.c, g.r - 1) && !guardAt(g.c, g.r - 1, g)) begin(g, g.c, g.r - 1, K.guardFrames + 6, "out"); else g.trap = 30; } return; }
      if (!supported(g, g.c, g.r) && !isSolid(g.c, g.r + 1)) return begin(g, g.c, g.r + 1, K.guardFall, "fall");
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
      if (inp.jumpQ > 0) { inp.jumpQ = 0; dig(rex.face); }
      if (rex.digT > 0) rex.digT--;
      else if (rex.p < 1) { if (advance(rex)) collect(); }
      if (exitOpen && rex.p >= 1 && rex.r <= 0) { px(rex); return G.win(); }   // out the top of the hold
      if (rex.p >= 1 && rex.digT <= 0) {
        if (!supported(rex, rex.c, rex.r) && !isSolid(rex.c, rex.r + 1)) begin(rex, rex.c, rex.r + 1, K.fallFrames, "fall");
        else {
          const order = (isLadder(rex.c, rex.r) || isRope(rex.c, rex.r) || isLadder(rex.c, rex.r + 1)) ? ["up", "down", "left", "right"] : ["left", "right", "up", "down"];
          for (const d of order) if (inp[d]) { const m = rexMoveFor(d); if (m) { begin(rex, m[0], m[1], m[2], m[3]); if (d === "left" || d === "right") rex.face = d === "left" ? -1 : 1; break; } }
        }
      }
      px(rex);
      if (guardsOn && playT > K.wakeFrames) guards.forEach(updateGuard);
      guards.forEach(px);
      if (rex.inv <= 0) { const hit = guards.find(g => g.poof <= 0 && g.trap <= 0 && Math.abs(g.x - rex.x) < 10 && Math.abs(g.y - rex.y) < 10); if (hit) return G.die("hit", hit.x); }
    }
    function drawTiles(b) {
      const sk = layout.skin, K = G.K, f = G.S.frame;
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
        const ch = grid[r][c], x = c * T, y = Y0 + r * T;
        if (ch === "#") {
          const h = hole(c, r); let top = 0, hgt = T;
          if (h) { if (h.t < K.digFrames) { top = Math.round(T * h.t / K.digFrames); } else if (h.t > K.holeFrames - K.refillFrames) { const q = (h.t - (K.holeFrames - K.refillFrames)) / K.refillFrames; top = Math.round(T * (1 - q)); } else top = T; hgt = T - top; }
          if (hgt > 0) { b.fillStyle = sk.plank; b.fillRect(x, y + top, T, hgt); b.fillStyle = sk.plankDark; b.fillRect(x, y + top + hgt - 1, T, 1); b.fillRect(x + 7, y + top, 1, hgt);
            if (top === 0) { b.fillStyle = sk.plankTop; b.fillRect(x, y, T, 2); b.fillStyle = sk.nail; b.fillRect(x + 3, y + 4, 1, 1); b.fillRect(x + 12, y + 4, 1, 1); } b.fillStyle = sk.plankDark; if (hgt > 9) b.fillRect(x, y + top + Math.floor(hgt / 2), T, 1); }
          if (h && h.t < K.digFrames) { b.fillStyle = "#e8d2a0"; for (let i = 0; i < 4; i++) b.fillRect(x + 2 + ((h.t * 3 + i * 5) % 12), y + top - 2 - (i & 1), 1, 1); }
        } else if (ch === "=") { b.fillStyle = sk.beam; b.fillRect(x, y, T, T); b.fillStyle = sk.beamLight; b.fillRect(x, y, T, 2); b.fillStyle = sk.rivet; b.fillRect(x + 3, y + 5, 2, 2); b.fillRect(x + 11, y + 5, 2, 2); b.fillRect(x + 3, y + 11, 2, 2); b.fillRect(x + 11, y + 11, 2, 2); b.fillStyle = sk.beamDark; b.fillRect(x, y + T - 1, T, 1); }
        else if (ch === "H") drawLadder(b, x, y, sk.ladder, sk.rung);
        else if (ch === "-") { b.fillStyle = sk.rope; b.fillRect(x, y + 3, T, 1); b.fillStyle = sk.ropeDark; for (let i = 0; i < T; i += 3) b.fillRect(x + i, y + 4, 1, 1); }
      }
      if (exitOpen) exitCells.forEach(e => drawLadder(b, e.c * T, Y0 + e.r * T, (f >> 3) & 1 ? "#ffe27a" : sk.ladder, "#fff1b0"));
    }
    function drawLadder(b, x, y, side, rung) { b.fillStyle = side; b.fillRect(x + 3, y, 1, T); b.fillRect(x + 12, y, 1, T); b.fillStyle = rung; for (let i = 2; i < T; i += 4) b.fillRect(x + 4, y + i, 8, 1); }
    let bg;
    const hooks = {
      knobs: DEFAULT_KNOBS, rex,
      coinTotal: () => gold.length,
      respawn: resetEntities,
      update,
      drawWorld(b) {
        if (!bg) bg = prerender(layout); b.drawImage(bg, 0, 0); drawTiles(b);
        const f = G.S.frame;
        gold.forEach(g => { if (!g.got) G.drawCoin(g.c * T + 8, Y0 + g.r * T + 11); });
        guards.forEach(g => {
          if (g.poof > 0 && (f >> 2) & 1) return;
          const asleep = (G.S.mode === "ready" || playT <= G.K.wakeFrames) && G.S.mode !== "win";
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
      drawWin(b, t) {
        // Levels 1-3: no Pete (he used to climb the right-hand wall through empty air).
        // Level 4 only: a short escape up the real exit ladder, then off the top.
        peteWin = null;
        const last = layout.level === 4 || / 4\/4$/.test(layout.title || "");
        if (!last) return;
        let cells = exitCells.length ? exitCells : [];
        if (!cells.length) {
          for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (tile(c, r) === "H") cells.push({ c, r });
        }
        if (!cells.length) return;
        const top = cells.reduce((a, e) => (e.r < a.r ? e : a), cells[0]);
        const col = top.c;
        const onCol = cells.filter(e => e.c === col);
        const topR = Math.min.apply(null, onCol.map(e => e.r)), botR = Math.max.apply(null, onCol.map(e => e.r));
        const x = col * T + 8, y0 = Y0 + (botR + 1) * T, y = y0 - Math.max(0, t - 12) * 0.85;
        if (y < -22) return;
        peteWin = { x, y, col, topR, botR };
        G.drawCaptain(x, y, (t >> 2) & 1 ? "run" : "stand", false);
        if (t > 8 && t < 88) G.bubble(Math.max(28, Math.min(W - 40, x)), Math.max(26, Math.min(80, y - 26)), layout.capLine || "HEY! THAT BE ME GOLD!");
      },
      api: g2 => ({
        applyCollected(idxs) { (idxs || []).forEach(i => { if (gold[i] && !gold[i].got) { gold[i].got = true; g2.S.coins++; } }); if (gold.length && gold.every(q => q.got)) exitOpen = true; },
        teleport(c, r) { Object.assign(rex, { c, r, tc: c, tr: r, p: 1, mv: null, digT: 0 }); px(rex); collect(); },
        holdGuards(v) { guardsOn = !v; },
        guards: () => guards, holes: () => [...holes.values()], gold, exitOpen: () => exitOpen, grid,
        collectAllBut(n) { let left = n; gold.forEach(g => { if (!g.got) { if (left > 0) { left--; } else { g.got = true; G.S.coins++; } } }); },
        peteWin: () => peteWin,
        placeGuard(i, c, r) { const g = guards[i]; Object.assign(g, { c, r, tc: c, tr: r, p: 1, trap: 0, poof: 0 }); px(g); },
        pressDig(d) { return dig(d); }, T, Y0
      })
    };
    G = makeGame(canvas, layout, opts, hooks);
    G.api.pressDig = d => dig(d);
    return G.api;
  }
  return { W, H, DEFAULT_KNOBS, create, parse };
})();

const CAVE_SKIN_HOLD = { wall: "#2a1a0e", wall2: "#2f1f12", wallLine: "#1c1008", rib: "#3d2614", plank: "#a8703a", plankTop: "#d29a5a", plankDark: "#6b3e1f", nail: "#e0c080",
  beam: "#4b4f5a", beamLight: "#7a808c", beamDark: "#2f323a", rivet: "#9aa0ac", ladder: "#d8b27a", rung: "#e9cc94", rope: "#d8b27a", ropeDark: "#8a6a3a" };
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
/*CAVE-END*/
