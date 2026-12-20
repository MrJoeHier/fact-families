/* ===== PART 2 Cave (Lode Runner style), Part 2 only. 14 x 15 grid like Part 1's, plus:
   F false brick (looks like a brick; anyone walking onto it drops through), v one-way trapdoor (a floor you can stand on; press Down
   to drop through it, it never lets anyone back up), K vault key (counts like gold), g a guard CARRYING gold (he drops it when he
   falls into a hole, or by himself after a while somewhere Reginald can reach), head-walking (stand and walk on any guard's head,
   trapped or not), stair-step digging (dig, drop in, dig the next one down) and X = the top hatch: it opens (with the S ladders) once
   all the gold and keys are taken. P2Cave.solve(layout) checks every map can be finished without any help from the guards. ===== */
const P2Cave = (() => {
  const W = 224, H = 256, T = 16, COLS = 14, ROWS = 15, Y0 = 16;
  const DEF = { rexFrames: 8, climbFrames: 9, fallFrames: 6, guardFrames: 11, guardFall: 8, digFrames: 12, holeFrames: 300, refillFrames: 50, trapFrames: 150, carryDrop: 1500, timeLimit: 140, turnHold: 8 };
  const parse = L => L.map.map(r => r.split(""));
  // ---- the shared move rules (engine and solver) ----
  function rules(grid, st) {
    const at = (c, r) => (c < 0 || c >= COLS || r < 0 || r >= ROWS) ? "=" : grid[r][c];
    const hole = (c, r) => st.holes.has(c + "," + r);
    const vOpen = (c, r) => st.vopen && st.vopen.has(c + "," + r);
    const solid = (c, r) => { const t = at(c, r); if (t === "#") return !hole(c, r); if (t === "=" ) return true; if (t === "v") return !vOpen(c, r); if (t === "X") return !st.open; if (t === "S") return false; return false; };
    const ladder = (c, r) => { const t = at(c, r); return t === "H" || (t === "S" && st.open); };
    const bar = (c, r) => at(c, r) === "-";
    const pass = (c, r) => c >= 0 && c < COLS && r >= 0 && r < ROWS && !solid(c, r);
    return { at, hole, solid, ladder, bar, pass };
  }
  function supportedBy(R, c, r, guardBelow) { if (r >= ROWS - 1) return true; if (R.ladder(c, r) || R.bar(c, r) || R.ladder(c, r + 1)) return true; if (R.solid(c, r + 1)) return true; return !!guardBelow; }
  // ---- solver: BFS over (cell, collected items, last 2 holes, plus a stair-step move); guards ignored (never needed), digs refill ----
  function solve(L) {
    const grid = parse(L), items = [], start = { c: 0, r: 0 };
    grid.forEach((row, r) => row.forEach((t, c) => { if (t === "$" || t === "K") items.push(c + "," + r); if (t === "P") { start.c = c; start.r = r; } }));
    const need = items.length, full = (1 << need) - 1, idx = new Map(items.map((k, i) => [k, i]));
    const key = (c, r, m, hs) => c + "," + r + "|" + m + "|" + hs.join(";");
    const seen = new Set(), q = [[start.c, start.r, 0, []]]; seen.add(key(start.c, start.r, 0, []));
    let n = 0;
    while (q.length) {
      const [c, r, m0, hs] = q.shift(); if (++n > 1500000) return { ok: false, reason: "too big" };
      let m = m0; const ii = idx.get(c + "," + r); if (ii != null) m |= 1 << ii;
      const open = m === full, st = { holes: new Set(hs), open }, R = rules(grid, st);
      if (open && R.at(c, r) === "X") return { ok: true, states: n };
      if (R.solid(c, r) && R.at(c, r) !== "v") continue;   // a hole refilled on him
      const push = (nc, nr, nh) => { const k = key(nc, nr, m, nh || hs); if (!seen.has(k)) { seen.add(k); q.push([nc, nr, m, nh || hs]); } };
      if (!supportedBy(R, c, r, false)) { if (R.pass(c, r + 1)) push(c, r + 1); continue; }
      if (hs.length && !R.hole(c, r)) push(c, r, []);   // wait: every open hole fills back in
      for (const d of [-1, 1]) {
        if (R.pass(c + d, r)) push(c + d, r);
        if (R.at(c + d, r + 1) === "#" && !R.hole(c + d, r + 1) && R.pass(c + d, r) && !R.ladder(c + d, r) && R.at(c + d, r) !== "-") { const nh = hs.concat([(c + d) + "," + (r + 1)]).slice(-2); push(c, r, nh); }
        // stair-step (two side-by-side holes, drop into the near one, dig the next layer down from inside it) as one move
        const x1 = c + d, x2 = c + 2 * d, ok1 = (x, y) => R.pass(x, y) && !R.ladder(x, y) && R.at(x, y) !== "-";
        if (ok1(x1, r) && ok1(x2, r) && R.at(x1, r + 1) === "#" && R.at(x2, r + 1) === "#" && R.solid(x1, r + 2) && R.at(x2, r + 2) === "#") push(x2, r + 2, [x1 + "," + (r + 1), x2 + "," + (r + 1), x2 + "," + (r + 2)].slice(-2).concat([]));
      }
      if (R.ladder(c, r) && R.pass(c, r - 1)) push(c, r - 1);
      if (R.pass(c, r + 1) && !R.solid(c, r + 1)) push(c, r + 1);
      if (R.at(c, r + 1) === "v" && R.pass(c, r + 2)) push(c, r + 2);
    }
    return { ok: false, reason: "no path", states: n };
  }
  function create(canvas, layout, opts) {
    const L = layout, sk = L.skin || {};
    let grid = parse(L), G, clock = 0;
    const items = [], guards = [], holes = new Map(), vopen = new Map(); let open = false, startC = 0, startR = 0;
    grid.forEach((row, r) => row.forEach((t, c) => {
      if (t === "$" || t === "K") { items.push({ c, r, kind: t, i: items.length, got: false }); row[c] = "."; }
      else if (t === "P") { startC = c; startR = r; row[c] = "."; }
      else if (t === "G" || t === "g") { guards.push({ c, r, sc: c, sr: r, carry: t === "g" ? items.length : -1, moveT: 0, trap: 0, held: 0 }); if (t === "g") items.push({ c, r, kind: "$", i: items.length, got: false, carried: true }); row[c] = "."; }
    }));
    const rex = { c: startC, r: startR, x: startC * T + 8, y: Y0 + startR * T + T, from: null, t: 0, dur: 0, face: 1, anim: 0, inv: 0, dig: 0, holdT: 0, state: "stand" };
    const st = { holes: { has: k => holes.has(k) }, vopen: { has: k => vopen.has(k) }, get open() { return open; } };
    const R = rules(grid, st);
    const guardAt = (c, r, except) => guards.find(g => g !== except && g.c === c && g.r === r && !g.gone);
    const itemAt = (c, r) => items.find(it => !it.got && !it.carried && it.c === c && it.r === r);
    const reach = (() => {   // cells Reginald can ever reach (with digging) - a guard's own drop spot is always one of them
      const s = new Set(), gr = parse(L).map(r => r.map(t => t === "$" || t === "K" || t === "P" || t === "G" || t === "g" ? "." : t)), Rr = rules(gr, { holes: new Set(), open: false });
      const q = [[startC, startR]]; s.add(startC + "," + startR);
      while (q.length) { const [c, r] = q.shift(); const nb = [];
        if (!supportedBy(Rr, c, r, false)) nb.push([c, r + 1]); else { nb.push([c - 1, r], [c + 1, r], [c, r + 1]); if (Rr.ladder(c, r)) nb.push([c, r - 1]); for (const d of [-1, 1]) if (Rr.at(c + d, r + 1) === "#") nb.push([c + d, r + 1]); }
        nb.forEach(([a, b]) => { if (a >= 0 && a < COLS && b >= 0 && b < ROWS && (Rr.pass(a, b) || Rr.at(a, b) === "#") && !s.has(a + "," + b)) { s.add(a + "," + b); q.push([a, b]); } }); }
      return s;
    })();
    function startMove(o, c, r, dur) { o.from = { x: o.x, y: o.y }; o.c = c; o.r = r; o.t = 0; o.dur = dur; }
    function tween(o) { if (!o.from) return false; o.t++; const u = Math.min(1, o.t / o.dur); o.x = o.from.x + (o.c * T + 8 - o.from.x) * u; o.y = o.from.y + (Y0 + o.r * T + T - o.from.y) * u; if (u >= 1) o.from = null; return !!o.from; }
    function collect() { const it = itemAt(rex.c, rex.r); if (it) { it.got = true; G.coin(rex.c * T + 8, Y0 + rex.r * T + 6, it.i); checkOpen(); } }
    function checkOpen() { if (!open && items.every(it => it.got)) { open = true; G.sfx("exit"); G.fx("text", 112, 30, L.openText || "THE HATCH IS OPEN!"); } }
    function dig(d) {
      if (G.S.mode !== "play" || rex.from || rex.dig) return false; d = d || rex.face; rex.face = d;
      const c = rex.c + d, r = rex.r + 1;
      if (R.at(c, r) !== "#" || holes.has(c + "," + r) || !R.pass(c, rex.r) || R.ladder(c, rex.r) || R.at(c, rex.r) === "-" || guardAt(c, rex.r)) { G.sfx("bump"); return false; }
      if (!supportedBy(R, rex.c, rex.r, guardAt(rex.c, rex.r + 1))) return false;
      holes.set(c + "," + r, { t: 0 }); rex.dig = G.K.digFrames; G.sfx("dig"); return true;
    }
    function respawn() { Object.assign(rex, { c: startC, r: startR, x: startC * T + 8, y: Y0 + startR * T + T, from: null, dig: 0, holdT: 0 }); holes.clear(); vopen.clear();
      guards.forEach(g => { Object.assign(g, { c: g.sc, r: g.sr, x: g.sc * T + 8, y: Y0 + g.sr * T + T, from: null, trap: 0, moveT: 30 }); }); clock = 0; }
    function die(kind, text) { G.die(kind, rex.x, text); }
    // ---- guards: shortest path toward Reginald over the same moves (no digging); a hole traps them ----
    function guardStep(g) {
      const sup = supportedBy(R, g.c, g.r, guardAt(g.c, g.r + 1, g));
      if (R.hole(g.c, g.r)) {   // in a hole: trapped
        if (!g.trap) { g.trap = G.K.trapFrames; G.sfx("trap"); if (g.carry >= 0) { const it = items[g.carry]; const dc = g.c, dr = g.r - 1; it.c = dc; it.r = dr; it.carried = false; g.carry = -1; G.fx("text", dc * T + 8, Y0 + dr * T, "DROP!"); } }
        if (--g.trap > 0) return; if (R.pass(g.c, g.r - 1) && !guardAt(g.c, g.r - 1, g) && !(rex.c === g.c && rex.r === g.r - 1)) { startMove(g, g.c, g.r - 1, G.K.guardFrames * 2); g.trap = 0; g.out = true; } else g.trap = 30; return;
      }
      if (!sup && !g.out) { if (R.pass(g.c, g.r + 1) && !guardAt(g.c, g.r + 1, g)) startMove(g, g.c, g.r + 1, G.K.guardFall); return; }
      if (g.out) { g.out = false; const d = rex.c >= g.c ? 1 : -1; for (const dd of [d, -d]) if (R.pass(g.c + dd, g.r) && !R.hole(g.c + dd, g.r) && !guardAt(g.c + dd, g.r, g)) { startMove(g, g.c + dd, g.r, G.K.guardFrames); return; } return; }
      // carrying gold too long: put it down somewhere Reginald can reach
      if (g.carry >= 0 && ++g.held > G.K.carryDrop / G.K.guardFrames && reach.has(g.c + "," + g.r) && !itemAt(g.c, g.r) && R.at(g.c, g.r) !== "-") { const it = items[g.carry]; it.c = g.c; it.r = g.r; it.carried = false; g.carry = -1; G.fx("text", g.x, g.y - 18, "DROP!"); }
      const prev = new Map(), q = [[g.c, g.r]], k0 = g.c + "," + g.r; prev.set(k0, null); let found = null;
      while (q.length && !found) { const [c, r] = q.shift(); const nb = [];
        if (!supportedBy(R, c, r, false) && !(c === g.c && r === g.r)) nb.push([c, r + 1]); else { nb.push([c - 1, r], [c + 1, r]); if (R.ladder(c, r)) nb.push([c, r - 1]); if (R.ladder(c, r + 1) || R.bar(c, r) || R.ladder(c, r) || !R.solid(c, r + 1)) nb.push([c, r + 1]); }
        for (const [a, b] of nb) { const k = a + "," + b; if (prev.has(k) || !R.pass(a, b)) continue; prev.set(k, c + "," + r); if (a === rex.c && b === rex.r) { found = k; break; } q.push([a, b]); } }
      let next = null; if (found) { let k = found; while (prev.get(k) !== k0 && prev.get(k)) k = prev.get(k); next = k.split(",").map(Number); }
      else { const d = rex.c > g.c ? 1 : rex.c < g.c ? -1 : 0; if (d && R.pass(g.c + d, g.r)) next = [g.c + d, g.r]; }
      if (!next || guardAt(next[0], next[1], g)) return;
      startMove(g, next[0], next[1], next[1] > g.r && !R.ladder(next[0], next[1]) ? G.K.guardFall : next[1] !== g.r ? G.K.climbFrames + 4 : G.K.guardFrames);
    }
    function update() {
      const K = G.K, inp = G.input; clock++;
      if (clock / 60 >= K.timeLimit) return die("time");
      // holes and trapdoors tick
      for (const [k, h] of holes) { h.t++; if (h.t >= K.holeFrames + K.refillFrames) { holes.delete(k); const [c, r] = k.split(",").map(Number);
        if (rex.c === c && rex.r === r) return die("hit", "STUCK!");
        guards.forEach(g => { if (g.c === c && g.r === r) { Object.assign(g, { c: g.sc, r: g.sr, x: g.sc * T + 8, y: Y0 + g.sr * T + T, from: null, trap: 0, out: false }); G.fx("text", g.x, g.y - 18, "POP!"); } }); } }
      for (const [k, t] of vopen) { if (t <= 1) vopen.delete(k); else vopen.set(k, t - 1); }
      // guards
      guards.forEach(g => { if (g.x == null) { g.x = g.c * T + 8; g.y = Y0 + g.r * T + T; } if (g.moveT > 0) { g.moveT--; return; } if (!tween(g)) guardStep(g); });
      // contact (standing on a guard's head is safe)
      for (const g of guards) if (Math.abs(g.x - rex.x) < 10 && Math.abs(g.y - rex.y) < 10 && !(g.trap > 0 && rex.y < g.y - 4)) return die("hit", "CAUGHT!");
      if (rex.dig > 0) { rex.dig--; return; }
      if (tween(rex)) return;
      collect();
      if (open && R.at(rex.c, rex.r) === "X") { G.win(); return; }
      const gb = guardAt(rex.c, rex.r + 1);
      if (!supportedBy(R, rex.c, rex.r, gb)) { rex.state = "fall"; if (R.pass(rex.c, rex.r + 1)) startMove(rex, rex.c, rex.r + 1, K.fallFrames); return; }
      rex.state = R.ladder(rex.c, rex.r) ? "climb" : R.bar(rex.c, rex.r) ? "hang" : "stand";
      if (inp.jumpQ > 0) { inp.jumpQ = 0; inp.jumpTap = false; dig(rex.face); return; }
      let dc = 0, dr = 0;
      if (inp.left || inp.right) { const d = inp.left ? -1 : 1; if (d !== rex.face && inp.tap) { rex.face = d; rex.holdT = 0; inp.tap = null; return; } rex.face = d; dc = d; }
      else if (inp.up) dr = -1; else if (inp.down) dr = 1;
      if (inp.tap) inp.tap = null;
      if (dc) { if (R.pass(rex.c + dc, rex.r) && !(R.at(rex.c + dc, rex.r) === "X")) { startMove(rex, rex.c + dc, rex.r, K.rexFrames); rex.anim++; } }
      else if (dr < 0) { if (R.ladder(rex.c, rex.r) && R.pass(rex.c, rex.r - 1)) { startMove(rex, rex.c, rex.r - 1, K.climbFrames); rex.anim++; } }
      else if (dr > 0) {
        if (R.at(rex.c, rex.r + 1) === "v" && R.pass(rex.c, rex.r + 2)) { vopen.set(rex.c + "," + (rex.r + 1), 30); G.sfx("clomp"); startMove(rex, rex.c, rex.r + 1, K.fallFrames); }
        else if (R.pass(rex.c, rex.r + 1) && !guardAt(rex.c, rex.r + 1)) { startMove(rex, rex.c, rex.r + 1, R.ladder(rex.c, rex.r + 1) ? K.climbFrames : K.fallFrames); rex.anim++; }
      }
    }
    // ---- drawing ----
    const Rr = (b, x, y, w, h, c) => { b.fillStyle = c; b.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
    const PAL = { ice: { bg: "#0e1a2c", bg2: "#13223a", brick: "#9fd3f0", brickD: "#5f9fc8", brickL: "#d8f0ff", stone: "#4a5a72", stoneL: "#6a7a92", lad: "#c8a06a", bar: "#d8ecff" },
      keep: { bg: "#160c0c", bg2: "#1e1010", brick: "#7a4a3a", brickD: "#4a2a20", brickL: "#9a6a52", stone: "#3a3236", stoneL: "#5a5056", lad: "#a8803a", bar: "#8a8a8a" } };
    const P = PAL[sk.scene] || PAL.ice;
    function drawWorld(b) {
      const f = G.S.frame; Rr(b, 0, 0, W, H, P.bg); for (let r = 0; r < ROWS; r += 2) Rr(b, 0, Y0 + r * T, W, T, P.bg2);
      if (sk.scene === "keep") for (const [x, y] of [[20, 40], [200, 40], [20, 150], [200, 150]]) { Rr(b, x, y, 3, 8, "#5a3a1a"); P2Art.flame(b, x + 1, y, f); }
      else { b.fillStyle = "rgba(200,235,255,.25)"; for (let k = 0; k < 18; k++) b.fillRect((k * 47) % W, (k * 31 + (f >> 2)) % H, 1, 2); }
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
        const t = grid[r][c], x = c * T, y = Y0 + r * T, hk = c + "," + r;
        if (t === "#" || t === "F") { const h = holes.get(hk); if (h && h.t < G.K.holeFrames) continue; const fill = h ? (h.t - G.K.holeFrames) / G.K.refillFrames : 1;
          const yy = y + T * (1 - fill); Rr(b, x, yy, T, T * fill, P.brick); Rr(b, x, yy, T, 1, P.brickL); Rr(b, x, y + 7, T, 1, P.brickD); Rr(b, x + 7, yy, 1, Math.max(0, y + 7 - yy), P.brickD); Rr(b, x + 3, y + 8, 1, 8, P.brickD); Rr(b, x + 11, y + 8, 1, 8, P.brickD);
          if (t === "F") { Rr(b, x + 9, y + 2, 1, 3, P.brickD); } }
        else if (t === "=") { Rr(b, x, y, T, T, P.stone); Rr(b, x, y, T, 2, P.stoneL); Rr(b, x + 2, y + 6, 4, 2, P.stoneL); Rr(b, x + 9, y + 11, 5, 2, P.stoneL); }
        else if (t === "v") { const o = vopen.has(hk); Rr(b, x, y, T, 4, o ? "#2a1a10" : "#7a5a2a"); if (!o) { Rr(b, x + 2, y + 1, 12, 1, "#a8803a"); Rr(b, x + 7, y, 2, 4, "#3a2a1a"); } }
        if (t === "H" || (t === "S" && open)) { Rr(b, x + 3, y, 2, T, P.lad); Rr(b, x + 11, y, 2, T, P.lad); for (let k = 2; k < T; k += 5) Rr(b, x + 3, y + k, 10, 2, P.lad); }
        else if (t === "-") Rr(b, x, y + 2, T, 1, P.bar);
        else if (t === "X") { if (open) { Rr(b, x, y, T, T, "#ffe9a8"); Rr(b, x + 2, y + 2, 12, 12, "#fff6d0"); } else { Rr(b, x, y, T, T, "#5a5a62"); Rr(b, x + 2, y + 6, 12, 2, "#8a8a92"); Rr(b, x + 7, y + 4, 2, 6, "#3a3a42"); } }
      }
      items.forEach(it => { if (it.got || it.carried) return; const x = it.c * T + 8, y = Y0 + it.r * T + 9;
        if (it.kind === "K") { Rr(b, x - 4, y - 3, 4, 4, "#ffd23f"); Rr(b, x - 3, y - 2, 2, 2, P.bg); Rr(b, x, y - 2, 6, 2, "#ffd23f"); Rr(b, x + 3, y, 1, 2, "#ffd23f"); Rr(b, x + 5, y, 1, 2, "#ffd23f"); }
        else G.drawCoin(x, y); });
      guards.forEach(g => { if (g.x == null) { g.x = g.c * T + 8; g.y = Y0 + g.r * T + T; } const flip = rex.x < g.x;
        if (g.trap > 0) { b.save(); b.beginPath(); b.rect(0, 0, W, g.y - 2); b.clip(); P2Art.crew(b, g.x, g.y + 3, flip); b.restore(); if ((f >> 4) & 1) P2Art.bubble(b, g.x, g.y - 14, "HEY!"); }
        else P2Art.crew(b, g.x, g.y, flip);
        if (g.carry >= 0) G.drawCoin(g.x + (flip ? -6 : 6), g.y - 10); });
      if (L.hatchHint && !open && G.S.mode === "play" && clock < 200) P2Art.bubble(b, 112, 40, L.hatchHint);
    }
    function drawRex(b) {
      if (rex.inv > 0 && (G.S.frame >> 2) & 1) return;
      const s = rex.state === "fall" ? "jump" : rex.state === "climb" ? "climb" : rex.state === "hang" ? "hang" : rex.from ? "walk" : "stand";
      P2Art.heroAt(b, s, rex.x, rex.y, rex.face < 0, rex.anim * 8);
    }
    G = ArcadeKit.makeGame(canvas, layout, opts, {
      knobs: Object.assign({}, DEF), rex, respawn, update, drawWorld, drawRex,
      hud: b => P2Art.hudClock(b, G.K.timeLimit - clock / 60),
      drawWin: (b, t) => { if (L.winBubble && t < 200) P2Art.bubble(b, 112, 60, L.winBubble); },
      coinTotal: () => items.length,
      api: GG => (P2Art.useHero(GG), { applyCollected(list) { (list || []).forEach(i => { if (items[i]) { items[i].got = true; items[i].carried = false; guards.forEach(g => { if (g.carry === i) g.carry = -1; }); } }); GG.S.coins = items.filter(i => i.got).length; checkOpen(); },
        pressDig(d) { return dig(d); }, get open() { return open; }, get items() { return items; }, get guards() { return guards; }, get rexCell() { return { c: rex.c, r: rex.r }; }, holes,
        place(c, r) { rex.c = c; rex.r = r; rex.x = c * T + 8; rex.y = Y0 + r * T + T; rex.from = null; }, takeAll() { items.forEach(it => { it.got = true; it.carried = false; }); guards.forEach(g => { g.carry = -1; }); checkOpen(); } })
    });
    G.api.pressDig = d => dig(d);
    return G.api;
  }
  return { create, solve, DEF, COLS, ROWS };
})();
// ---- 8 Part 2 cave levels: Frozen Vaults (5, climbing UP through 4 vault screens) and Cinder Keep Dungeons (9) ----
const P2_CAVE_LAYOUTS = {};
(function () {
  const add = (stop, level, lay) => { P2_CAVE_LAYOUTS["p2s" + stop + "l" + level] = Object.assign({ stop, level, p2: true, skin: { scene: stop === 5 ? "ice" : "keep" } }, lay); };

  // FROZEN VAULTS: Reginald climbs UP through four frozen vault screens (each level starts at the bottom, the hatch is at the top)
  add(5, 1, { title: "The Ice Cellar", hint: "GET THE GOLD! THE HATCH OPENS!", map: [
    "......X.......",
    "......S.......",
    ".$....S.....$.",
    "==H========H==",
    "..H........H..",
    "..H...$..G.H..",
    "==H==####==H==",
    "..H........H..",
    "..H..G.....H..",
    "######H#######",
    "......H.......",
    "......H.......",
    "......H.......",
    ".P$...H....$..",
    "######=#######"] });   // Joe 2026-12-19 (t620u/t621u, "Level 62 have some diggable bricks on bottom floor" / "Make it diggable"): the bottom floor is diggable ice bricks (stone only under the ladder) so guards can be trapped down here; below the grid counts as solid
  add(5, 2, { title: "False Floors", hint: "SOME ICE BRICKS ARE FAKE!", map: [
    "...........X..",
    ".----H.....S..",
    ".K...H.....S..",
    "==FF=H========",
    ".....H........",
    "..$..H....$...",
    "##F##H###F###H",
    ".....H.......H",
    "..G..H...G...H",
    "=====H====H==H",
    "..........H..H",
    ".-------..H..H",
    "..........H..H",
    "..P.$.....H.$H",
    "=============="] });
  add(5, 3, { title: "Dig Down Deep", hint: "DIG TWO HOLES, DROP IN, DIG AGAIN!", map: [
    "X.............",
    "S.............",
    "S...K.........",
    "=========H====",
    ".........H....",
    "..$......H..G.",
    "====H=========",
    "....H.........",
    "....H..G....$.",
    "=======##=H===",
    "=======#==H===",
    ".......$..H...",
    "..........H...",
    "P.........H..$",
    "=============="] });
  add(5, 4, { title: "The Top Hatch", hint: "TRAP A GUARD, THEN WALK ON HIS HEAD!", openText: "THE TOP HATCH IS OPEN!", winBubble: "THE TOP HATCH! UP WE GO...", map: [
    "............X.",
    "............S.",
    "..$....g....S.",
    "=======##==H==",
    "...........H..",
    "......K....H..",
    "=====FF==H====",
    ".........H....",
    "....$....H....",
    "######H#######",
    "......H.......",
    "$-----H.......",
    "......H.......",
    "P.$...H..G...$",
    "=============="] });
  // CINDER KEEP DUNGEONS: guards carry the keys and gold; trap one to make him drop it. One-way trapdoors (v) drop you to the floor below.
  add(9, 1, { title: "The Dungeon Cells", hint: "TRAP A GUARD: HE DROPS HIS GOLD!", map: [
    "X.............",
    "S.............",
    "S..g......$...",
    "####======H===",
    "..........H...",
    ".$..G.....H...",
    "===H======v===",
    "...H..........",
    "...H.....$....",
    "===========H==",
    "...........H..",
    "...........H..",
    "...........H..",
    "..P$....$..H..",
    "=============="] });
  add(9, 2, { title: "Trapdoor Vaults", hint: "PRESS DOWN ON A TRAPDOOR!", map: [
    ".............X",
    ".............S",
    "..K......g...S",
    "=H====v=######",
    ".H............",
    ".H.$..G.......",
    "=====v=====H==",
    "...........H..",
    "..$........H..",
    "====H==v======",
    "....H.........",
    "....H.........",
    "....H.........",
    "P$..H...G..$..",
    "=============="] });
  add(9, 3, { title: "Guard Room", hint: "WATCH FOR FAKE BRICKS!", map: [
    "...X..........",
    "...S..........",
    ".$.S.......K..",
    "==H===FFF=H===",
    "..H.......H...",
    "..H..g....H...",
    "#######v####H#",
    "............H.",
    ".G....$.....H.",
    "======H=======",
    "......H.......",
    ".$----H.......",
    "......H.......",
    "P.....H....$..",
    "=============="] });
  add(9, 4, { title: "The Spire Trapdoor", hint: "GET EVERY KEY AND COIN!", openText: "A TRAPDOOR TO THE SPIRE!", winBubble: "A TRAPDOOR UP INTO\nTHE CINDER SPIRE!", map: [
    ".......X......",
    ".......S......",
    "..K....S..g...",
    "=H==v======##=",
    ".H............",
    ".H.$......G...",
    "=H==FF========",
    ".H............",
    ".H..g.....$...",
    "#####v=====H##",
    "...........H..",
    "...........H..",
    "...........H..",
    "P.....$.G..H.$",
    "=============="] });
})();
