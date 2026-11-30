/*CROSSING-START*/
/* Crossing arcade engine (Frogger style). Rex hops one tile per press from the bottom row to the goal row at the top.
   Lane types (all data, see CROSSING_LAYOUTS):
     road / dock  - ground with things to dodge (horse wagons, carriages, handcarts, chickens, rolling barrels): touching one = BONK
     water        - ride what floats (rowboats, barrels, logs, turtles, gators); missing a platform = SPLASH
                    turtles: groups listed in dive.items bob as a warning, then dive; standing on them under water = GLUG
                    gators:  logs listed in gators[] have a head at the front end; landing on the head = CHOMP (back is safe)
                    fins:    shark fins swim the lane; touching one = BUMP
                    nets:    kind "net" + swing { amp, period, stagger, pivot }: cargo nets hang in place and swing side to side; ride them like logs
     pier / walk  - safe ground; a pier with spans[] is a broken dock (only the plank spans hold you)
   Goal row 0: goal.type "street" | "dock" (the whole row is safe) or "ship" (curved hull: only the flat deck holds you, the
   curved bow and stern ends = SLIP into the water). 24 seconds per life. Lanes, coins and skin are data; speedMul scales the level. */
const CrossingEngine = (() => {
  const { W, H, spr, seeded, clamp, makeGame } = ArcadeKit;
  const T = 16, COLS = 14;
  const DEFAULT_KNOBS = { hopFrames: 8, holdRepeat: 14, speedMul: 1, edgeKill: 3, platformPad: 3, hazardPad: 4, hopPoints: 10, winFrames: 260, timeLimit: 24, gatorHead: 18 };
  const SP = {
    barrel: [".dddddd.", "dDdddDdd", "dcccccDd", "dDdddDdd", "dDdddDdd", "dcccccDd", "dDdddDdd", ".dddddd."],
    rbarrel: ["..dddd..", ".dDddDd.", "dcDddDcd", "dcddddcd", "dcDddDcd", ".dDddDd.", "..dddd.."],
    fin: ["....ss", "...sss", "..ssss", ".sssss", "ssssss"]
  };
  // ship hull shape: deck height above row-0 feet at column x (0 on the flat deck, rising toward the curved ends)
  function shipRise(sh, x) { const d = Math.min(x - sh.x0, sh.x1 - x); if (d < 0) return null; const u = Math.min(1, d / sh.lip); return Math.round((1 - u) * (1 - u) * 18); }
  function prerender(layout, top) {
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const c = cv.getContext("2d"), sk = layout.skin, r = seeded(layout.seed || 11);
    const rowTop = rr => top + rr * T, goal = layout.goal || { type: "dock" }, y0 = rowTop(0);
    const fr = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
    // sky
    fr(0, 0, W, y0, sk.sky); fr(0, 22, W, y0 - 22, sk.skyLow);
    function planks(y, x0, x1, ground) {
      const g = ground || sk;
      fr(x0, y, x1 - x0, T, g.plank); c.fillStyle = g.plankDark; for (let x = x0 - (x0 % 8); x < x1; x += 8) if (x >= x0) c.fillRect(x, y, 1, T);
      fr(x0, y + T - 1, x1 - x0, 1, g.plankDark); fr(x0, y, x1 - x0, 1, g.plankTop);
    }
    function water(y, rr) { fr(0, y, W, T, (rr & 1) ? sk.water : sk.water2); c.fillStyle = sk.waterHi; for (let x = (rr * 13) % 32; x < W; x += 32) c.fillRect(x, y + 4 + (rr % 3) * 3, 5, 1); }
    function flagstones(y) {
      fr(0, y, W, T, sk.walk); c.fillStyle = sk.walkDark; fr(0, y, W, 1, sk.walkDark); fr(0, y + 8, W, 1, sk.walkDark);
      for (let x = 0; x < W; x += 16) { c.fillRect(x, y, 1, 8); c.fillRect(x + 8, y + 8, 1, 8); }
      fr(0, y + T - 1, W, 1, sk.curb);
    }
    function cobbles(y, rr) {
      fr(0, y, W, T, sk.road); const q = seeded(rr * 31 + 7);
      for (let yy = 1; yy < T - 1; yy += 4) for (let x = ((yy >> 2) & 1) * 3; x < W; x += 6) { c.fillStyle = q() < 0.5 ? sk.cobble : sk.cobble2; c.fillRect(x, y + yy, 4, 3); }
      fr(0, y + 5, W, 1, sk.rut); fr(0, y + 11, W, 1, sk.rut);
    }
    function stoneQuay(y, rr) {
      fr(0, y, W, T, sk.stone); c.fillStyle = sk.stoneDark;
      for (let x = (rr * 7) % 16; x < W; x += 16) c.fillRect(x, y, 1, T); c.fillRect(0, y, W, 1);
      fr(0, y + 7, W, 1, sk.rail); fr(0, y + 10, W, 1, sk.rail);
    }
    // backdrop + goal row
    if (goal.type === "street") {
      // a row of port-town shops: walls, roofs, windows, doors, a tavern sign
      for (let x = 0, i = 0; x < W; i++) {
        const w = 28 + Math.floor(r() * 14), h = 16 + Math.floor(r() * 8), col = sk.houses[i % sk.houses.length];
        fr(x, y0 - h, w - 1, h, col); fr(x - 1, y0 - h - 4, w + 1, 4, sk.roof); fr(x + 1, y0 - h - 6, w - 3, 2, sk.roof);
        for (let wx = x + 4; wx + 4 < x + w - 2; wx += 9) { fr(wx, y0 - h + 4, 4, 4, sk.window); fr(wx, y0 - h + 6, 4, 1, sk.windowBar); }
        fr(x + Math.floor(w / 2) - 3, y0 - 8, 6, 8, sk.door); x += w;
      }
      fr(150, 18, 22, 8, sk.sign); fr(151, 19, 20, 6, sk.signFace); fr(160, 14, 1, 4, sk.roof);
      flagstones(y0);
    } else if (goal.type === "dock") {
      // warehouses and stacked crates behind the far dock
      c.fillStyle = sk.far; for (let x = 0; x < W; x += 18) { const h = 6 + Math.floor(r() * 10); c.fillRect(x, y0 - h - 6, 14, h + 6); }
      for (let x = 8; x < W; x += 52) { fr(x, y0 - 18, 34, 18, sk.shed); fr(x - 2, y0 - 22, 38, 4, sk.shedRoof); fr(x + 12, y0 - 10, 10, 10, sk.door); }
      for (let x = 44; x < W; x += 52) { fr(x, y0 - 8, 8, 8, sk.crate); fr(x + 1, y0 - 4, 6, 1, sk.crateDark); }
      planks(y0, 0, W); for (let x = 6; x < W; x += 40) fr(x, y0 + 2, 4, 5, sk.post);
    } else {
      // open sea behind the ship, then water under it
      fr(0, 26, W, y0 - 26, sk.sea); fr(0, 26, W, 1, sk.seaHi); water(y0, 0);
    }
    // lanes
    for (let rr = 1; rr < layout.rows; rr++) {
      const lane = layout.lanes.find(l => l.row === rr), y = rowTop(rr), type = lane ? lane.type : (layout.ground || "pier");
      if (type === "water") water(y, rr);
      else if (type === "road") cobbles(y, rr);
      else if (type === "dock") { if (lane && lane.ground === "plank") { planks(y, 0, W); fr(0, y + 7, W, 1, sk.plankDark); } else stoneQuay(y, rr); }
      else if (type === "walk") flagstones(y);
      else if (lane && lane.spans) {
        water(y, rr);
        lane.spans.forEach(s => { planks(y, s[0], s[1]); fr(s[0], y + T - 2, s[1] - s[0], 2, sk.plankDark); for (let x = s[0] + 2; x < s[1] - 3; x += 20) fr(x, y + 2, 3, 4, sk.post); fr(s[0], y, 1, T, sk.post); fr(s[1] - 1, y, 1, T, sk.post); });
      } else { planks(y, 0, W); if (rr === layout.rows - 1 || type === "pier") for (let x = 6; x < W; x += 40) fr(x, y + 2, 4, 5, sk.post); }
    }
    fr(0, rowTop(layout.rows), W, H - rowTop(layout.rows), sk.wall);
    // the ship sits on row 0 (drawn last so its hull dips over the top of row 1's water)
    if (goal.type === "ship") {
      const sh = goal.ship, feet = y0 + 14;
      [[sh.mast1, 16], [sh.mast2, 20]].forEach(([mx, st]) => { fr(mx, st, 3, feet - 6 - st, sk.mast); });
      [[sh.mast1, 18], [sh.mast2, 22]].forEach(([mx, st]) => { fr(mx - 16, st, 35, 13, sk.sail); fr(mx - 14, st + 13, 31, 2, sk.sail); fr(mx - 16, st + 11, 35, 2, sk.sailShade); fr(mx - 17, st - 1, 37, 1, sk.mast); });
      fr(sh.mast1, 10, 12, 5, "#1a1a1a"); fr(sh.mast1 + 4, 12, 3, 2, "#f2f2f2");   // little flag
      fr(sh.x1 - 2, feet - 20, 18, 2, sk.mast);   // bowsprit
      for (let x = sh.x0; x <= sh.x1; x++) {
        const rise = shipRise(sh, x), u = Math.min(1, Math.min(x - sh.x0, sh.x1 - x) / sh.lip);
        const topY = feet - 4 - rise, botY = feet + 7 - Math.round((1 - u) * 9);
        fr(x, topY, 1, botY - topY, sk.hull); fr(x, botY - 2, 1, 2, sk.hullDark); fr(x, topY, 1, 1, sk.trim);
        if (rise === 0) fr(x, feet - 1, 1, 2, sk.deck);      // flat deck line Rex stands on
        else if (rise > 2) fr(x, topY + 1, 1, 1, sk.hullDark);
      }
      let nameEnd = sh.x0 + sh.lip;
      if (sh.name) {   // the ship's name painted on the hull in tiny gold letters (3x5 pixel font)
        const F = { A: "010101111101101", B: "110101110101110", C: "011100100100011", F: "111100110100100", K: "101101110101101", L: "100100100100111", O: "010101101101010", R: "110101110101101", T: "111010010010010", " ": "000000000000000" };
        let nx = sh.x0 + sh.lip + 2; fr(nx - 2, feet + 1, sh.name.length * 4 + 3, 7, sk.hullDark);
        for (const ch of sh.name) { const g = F[ch] || F[" "]; for (let k = 0; k < 15; k++) if (g[k] === "1") fr(nx + (k % 3), feet + 2 + Math.floor(k / 3), 1, 1, sk.trim); nx += 4; }
        nameEnd = nx + 2;
      }
      for (let x = Math.max(sh.x0 + sh.lip + 4, nameEnd + 4); x < sh.x1 - sh.lip - 4; x += 20) fr(x, feet + 2, 4, 3, sk.port);
      fr(sh.x0 + sh.lip, feet - 4, sh.x1 - sh.x0 - 2 * sh.lip, 1, sk.trim);   // rail along the flat deck
    }
    return cv;
  }
  function create(canvas, layout, opts) {
    const top = layout.top || 40, rows = layout.rows, rowTop = rr => top + rr * T, feet = rr => rowTop(rr) + 14;
    const goal = layout.goal || { type: "dock" };
    const rex = { x: 0, y: 0, row: 0, hop: null, face: "up", anim: 0, inv: 0 };
    let G, held = { left: 0, right: 0, up: 0, down: 0 }, clock = 0, traffic = true, bestRow = rows, time = 0;
    const coins = layout.coins.map(c => Object.assign({ got: false }, c));
    const laneAt = rr => layout.lanes.find(l => l.row === rr);
    const period = l => l.count * l.spacing;
    const spd = () => (G ? G.K.speedMul : 1);
    const itemsOf = (l, set, clk) => { const out = [], sp = (set || l), P = period(sp), k = clk == null ? clock : clk;
      if (sp.swing && !set) {   // swinging cargo nets: each hangs in place and swings left and right (left edge = base + amp * sin)
        const w = sp.swing; for (let i = 0; i < sp.count; i++) out.push((sp.offset || 0) + i * sp.spacing + (sp.dir || 1) * w.amp * Math.sin(2 * Math.PI * k * spd() / w.period + (w.phase || 0) + i * (w.stagger || 0)));
        return out; }
      for (let i = 0; i < sp.count; i++) {
      const v = ((sp.offset || 0) + i * sp.spacing + sp.dir * sp.speed * spd() * k) % P; out.push(((v + P) % P) - sp.len); } return out; };
    // how far a water lane carries a rider at x this frame (logs/boats drift at a steady speed; a swinging net moves with its swing)
    function carry(rr, x, clk) {
      const l = laneAt(rr); if (!l || l.type !== "water") return 0; if (!l.swing) return l.dir * l.speed * spd();
      const k = clk == null ? clock : clk, a = itemsOf(l, null, k), b = itemsOf(l, null, k - 1); let best = 0, bd = 1e9;
      for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] + l.len / 2 - x); if (d < bd) { bd = d; best = a[i] - b[i]; } }
      return best;
    }
    // turtles: "up" | "warn" (bobbing, about to dive) | "under"
    function diveState(l, i, clk) {
      const d = l.dive; if (!d || d.items.indexOf(i) < 0) return "up";
      const p = (((clk == null ? clock : clk) * spd() + (d.phase ? d.phase[d.items.indexOf(i)] || 0 : 0)) % d.period + d.period) % d.period;
      return p < d.period - d.warn - d.under ? "up" : p < d.period - d.under ? "warn" : "under";
    }
    const isGator = (l, i) => !!(l.gators && l.gators.indexOf(i) >= 0);
    const inHead = (l, ix, x) => l.dir > 0 ? x >= ix + l.len - G.K.gatorHead : x <= ix + G.K.gatorHead;
    function platformAt(rr, x, clk) {
      const l = laneAt(rr); if (!l || l.type !== "water") return null;
      const pad = G.K.platformPad, xs = itemsOf(l, null, clk);
      for (let i = 0; i < xs.length; i++) if (x >= xs[i] + pad && x <= xs[i] + l.len - pad && diveState(l, i, clk) !== "under") return { lane: l, i, x: xs[i], gator: isGator(l, i), head: isGator(l, i) && inHead(l, xs[i], x) };
      return null;
    }
    function hazardAt(rr, x, clk) {
      const l = laneAt(rr); if (!l) return null; const pad = G.K.hazardPad;
      if (l.type === "dock" || l.type === "road") { const xs = itemsOf(l, null, clk); for (const ix of xs) if (x + 5 - pad > ix && x - 5 + pad < ix + l.len) return ix + l.len / 2; }
      if (l.fins) { const xs = itemsOf(l, l.fins, clk); for (const ix of xs) if (Math.abs(ix + l.fins.len / 2 - x) < 7) return ix + l.fins.len / 2; }
      return null;
    }
    // is this spot solid ground that does not move? (safe rows, full piers, pier spans, the street/dock goal, the ship's flat deck)
    function groundOk(rr, x) {
      if (rr === 0) { if (goal.type !== "ship") return "ok"; const rise = shipRise(goal.ship, x); return rise == null ? "water" : rise > 0 ? "slip" : "ok"; }
      const l = laneAt(rr); if (!l || l.type !== "pier" || !l.spans) return "ok";
      return l.spans.some(s => x >= s[0] + 2 && x <= s[1] - 2) ? "ok" : "water";
    }
    function timeLimit() { return (G && G.K.timeLimit != null) ? G.K.timeLimit : DEFAULT_KNOBS.timeLimit; }
    function respawn() { rex.x = layout.start.col * T + 8; rex.row = layout.start.row; rex.y = feet(rex.row); rex.hop = null; rex.face = "up"; held = { left: 0, right: 0, up: 0, down: 0 }; time = timeLimit() * 60; }
    respawn();
    function coinPos(c) { if (c.lane != null) { const l = laneAt(c.row), xs = itemsOf(l); return xs[c.item % xs.length] + l.len / 2; } return c.x; }
    function startHop(dx, dr, face) {
      const nr = rex.row + dr, nx = rex.x + dx * T; rex.face = face;
      if (nr < 0 || nr > rows - 1 || nx < 6 || nx > W - 6) return;
      rex.hop = { fx: rex.x, fr: rex.row, tx: nx, tr: nr, t: 0 }; G.sfx("hop");
    }
    function update() {
      const K = G.K, inp = G.input;
      if (K.timeLimit) {
        const prev = Math.ceil(time / 60);
        if (--time <= 0) { G.sfx("squawk"); return G.die("splash", null, "TIME!"); }
        if (Math.ceil(time / 60) <= 5 && Math.ceil(time / 60) < prev) G.sfx("tock");
      }
      // edge-detected hops (plus slow auto-repeat while held); JUMP = hop forward
      const dirs = [["up", 0, -1], ["down", 0, 1], ["left", -1, 0], ["right", 1, 0]];
      let want = null;
      if (inp.jumpQ > 0) { inp.jumpQ = 0; want = ["up", 0, -1]; }
      if (inp.tap && !rex.hop && !want) { want = dirs.find(d => d[0] === inp.tap); held[inp.tap] = 1; } if (!rex.hop) inp.tap = null;   // a quick key tap between frames still hops
      dirs.forEach(d => { if (inp[d[0]]) { held[d[0]]++; if (!want && (held[d[0]] === 1 || (held[d[0]] > K.holdRepeat && (held[d[0]] - K.holdRepeat) % K.holdRepeat === 0))) want = d; } else held[d[0]] = 0; });
      if (!rex.hop && want) startHop(want[1], want[2], want[0]);
      let landed = false;
      if (rex.hop) {
        const h = rex.hop; h.t++; const p = h.t / K.hopFrames;
        // a platform keeps carrying the hop target so Rex lands where he aimed
        h.tx += carry(h.tr, h.tx);
        rex.x = h.fx + (h.tx - h.fx) * p; rex.y = feet(h.fr) + (feet(h.tr) - feet(h.fr)) * p - Math.sin(Math.PI * p) * 5; rex.anim++;
        if (h.t >= K.hopFrames) {
          rex.row = h.tr; rex.x = h.tx; rex.y = feet(rex.row); rex.hop = null; landed = true;
          if (rex.row < bestRow) { bestRow = rex.row; if (rex.row < rows - 1) { G.S.score += K.hopPoints; } }
        }
      }
      if (!rex.hop) {
        const g = groundOk(rex.row, rex.x);
        if (g === "slip") return G.die("splash", null, "SLIP!");
        if (g === "water") return G.die("splash", null);
        if (rex.row === 0) { if (landed) { G.sfx("bonus"); return G.win(); } }
        const l = laneAt(rex.row);
        if (l && l.type === "water") {
          rex.x += carry(rex.row, rex.x);
          const pl = platformAt(rex.row, rex.x);
          if (!pl) return G.die("splash", null, l.dive ? "GLUG!" : null);
          if (pl.head) return G.die("splash", null, "CHOMP!");
          if (rex.x < K.edgeKill || rex.x > W - K.edgeKill) return G.die("splash", null);
        }
      }
      const hz = hazardAt(rex.hop ? Math.round(rex.hop.fr + (rex.hop.tr - rex.hop.fr) * rex.hop.t / K.hopFrames) : rex.row, rex.x);
      if (hz != null && rex.inv <= 0) return G.die("hit", hz, laneAt(rex.row) && laneAt(rex.row).fins ? "BUMP!" : "BONK!");
      if (!rex.hop) coins.forEach((c, i) => { if (!c.got && c.row === rex.row && Math.abs(coinPos(c) - rex.x) < 9) { c.got = true; G.coin(rex.x, rex.y - 12, i); } });
    }
    // little draw helper: fill a rect inside an item box, mirrored when the item faces left
    const box = (b, x, len, flip) => (dx, y, w, h, col) => { b.fillStyle = col; b.fillRect(flip ? x + len - dx - w : x + dx, y, w, h); };
    function horse(R, dx, y, f, col) {
      const leg = (f >> 3) & 1;
      R(dx, y + 5, 11, 5, col); R(dx + 9, y + 2, 4, 5, col); R(dx + 12, y + 3, 2, 3, col); R(dx + 9, y + 1, 2, 2, "#2a1a0a");   // body, neck, nose, mane
      R(dx + 11, y + 3, 1, 1, "#1a1a1a"); R(dx - 1, y + 5, 2, 4, "#2a1a0a");                                                     // eye, tail
      R(dx + 1 + leg, y + 10, 1, 4, col); R(dx + 4 - leg, y + 10, 1, 4, col); R(dx + 7 + leg, y + 10, 1, 4, col); R(dx + 10 - leg, y + 10, 1, 4, col);
      R(dx, y + 6, 11, 1, "#c8904f");                                                                                           // harness
    }
    function wheel(R, dx, y, f) { R(dx, y, 5, 5, "#3a2412"); R(dx + 1, y + 1, 3, 3, "#c8904f"); R(dx + 2, y + 2, 1, 1, "#3a2412"); if ((f >> 2) & 1) R(dx + 2, y + 1, 1, 3, "#3a2412"); else R(dx + 1, y + 2, 3, 1, "#3a2412"); }
    function drawItem(b, l, kind, x, y, len, i) {
      const f = G.S.frame, flip = (l.dir || 1) < 0, R = box(b, x, len, flip);
      if (kind === "boat") {
        b.fillStyle = "#6b3e1f"; b.fillRect(x + 2, y + 5, len - 4, 7); b.fillRect(x, y + 4, len, 3); b.fillStyle = "#a8703a"; b.fillRect(x + 1, y + 4, len - 2, 1);
        b.fillStyle = "#4a2a10"; b.fillRect(x + 4, y + 11, len - 8, 1); b.fillStyle = "#c8904f"; for (let k = 8; k < len - 4; k += 12) b.fillRect(x + k, y + 6, 3, 1);
        b.fillStyle = "#d8b27a"; const o = (f >> 4) & 1; b.fillRect(x + len / 2 - 6 + o * 2, y + 2, 1, 10); b.fillRect(x + len / 2 + 6 - o * 2, y + 2, 1, 10);
      } else if (kind === "barrels") { for (let k = 0; k + 8 <= len; k += 16) spr(b, SP.barrel, x + k + 4, y + 4, false); }
      else if (kind === "log" && isGator(l, i)) {
        // a gator floating like a log: green-brown back (safe to ride), tail behind, head + snapping jaws in front (CHOMP)
        const snap = ((f + i * 23) % 90) < 22;
        R(4, y + 5, len - 20, 7, "#56602a"); R(4, y + 5, len - 20, 1, "#7d8a3c"); R(4, y + 11, len - 20, 1, "#38401a");
        for (let k = 8; k < len - 20; k += 6) R(k, y + 4, 3, 1, "#3d4a1c");                                   // back ridges
        R(0, y + 7, 5, 3, "#4a5424"); R(-2, y + 8, 3, 1, "#4a5424");                                            // tail
        R(len - 17, y + 6, 6, 6, "#5e6a2e"); R(len - 16, y + 4, 3, 2, "#5e6a2e"); R(len - 16, y + 4, 2, 2, "#fff6c8"); R(len - 15, y + 5, 1, 1, "#1a1a1a");   // head + eye bump
        if (snap) { R(len - 11, y + 3, 11, 3, "#5e6a2e"); R(len - 11, y + 10, 11, 2, "#5e6a2e"); R(len - 10, y + 6, 9, 4, "#c0392b"); for (let k = len - 10; k < len - 1; k += 3) { R(k, y + 6, 1, 1, "#fff"); R(k + 1, y + 9, 1, 1, "#fff"); } }
        else { R(len - 11, y + 6, 11, 5, "#5e6a2e"); R(len - 11, y + 8, 11, 1, "#38401a"); for (let k = len - 9; k < len - 1; k += 3) R(k, y + 9, 1, 1, "#fff"); R(len - 2, y + 6, 1, 1, "#1a1a1a"); }
      } else if (kind === "log") {
        b.fillStyle = "#7a4a22"; b.fillRect(x, y + 4, len, 9); b.fillStyle = "#a8703a"; b.fillRect(x, y + 4, len, 2); b.fillStyle = "#4a2a10"; b.fillRect(x, y + 12, len, 1);
        for (let k = 10; k < len; k += 14) b.fillRect(x + k, y + 7, 4, 1); b.fillStyle = "#c8904f"; b.fillRect(x, y + 5, 3, 7); b.fillRect(x + len - 3, y + 5, 3, 7);
      } else if (kind === "turtles") {
        const st = diveState(l, i), bob = st === "warn" ? ((f >> 3) & 1) : 0;
        for (let k = 0; k + 14 <= len; k += 16) {
          const tx = k + 1, ty = y + 5 + bob;
          if (st === "under") { R(tx + 2, y + 9, 10, 1, "#bfe6ff"); if ((f >> 4) & 1) R(tx + 5, y + 6, 1, 1, "#e8f6ff"); continue; }
          const sink = st === "warn" && bob ? 2 : 0;
          R(tx + 12, ty + 2 + sink, 3, 3, "#7fbf4a"); R(tx + 13, ty + 2 + sink, 1, 1, "#1a1a1a");          // head
          R(tx + 1, ty + 1 + sink, 2, 2, "#7fbf4a"); R(tx + 10, ty + 6, 2, 2, "#7fbf4a"); R(tx + 1, ty + 6, 2, 2, "#7fbf4a");   // flippers
          R(tx + 2, ty + sink, 10, 7 - sink, "#2e7d32"); R(tx + 3, ty + sink, 8, 1, "#66bb6a"); R(tx + 4, ty + 2 + sink, 2, 2, "#1b5e20"); R(tx + 8, ty + 2 + sink, 2, 2, "#1b5e20");
          if (st === "warn") { R(tx + 4, y + 2 - bob, 1, 1, "#e8f6ff"); R(tx + 9, y + 1 + bob, 1, 1, "#e8f6ff"); }
        }
      }
      else if (kind === "net") {   // a cargo net full of sacks and a crate, hanging on a rope from a boom high above
        const cx = x + len / 2, pv = l.swing.pivot || 30, py = y - pv, n = 24;
        const ax = (l.offset || 0) + i * l.spacing + len / 2;   // pivot right above the net's resting spot
        b.fillStyle = "#d8b27a"; for (let k = 0; k <= n; k++) b.fillRect(Math.round(ax + (cx - ax) * k / n), Math.round(py + (y + 3 - py) * k / n), 1, 1);
        b.fillStyle = "#5a3b20"; b.fillRect(Math.round(ax) - 4, py - 2, 9, 2);
        R(1, y + 3, len - 2, 10, "#8a6a3a"); R(3, y + 4, 8, 6, "#c8a46a"); R(12, y + 3, 9, 8, "#b07a3c"); R(12, y + 3, 9, 1, "#6b4220"); R(len - 11, y + 4, 8, 7, "#d9c08a");
        b.fillStyle = "#4a2a10"; for (let k = 2; k < len - 1; k += 4) b.fillRect(x + k, y + 3, 1, 10); for (let k = 0; k < 10; k += 3) b.fillRect(x + 1, y + 3 + k, len - 2, 1);
        R(len / 2 - 1, y + 1, 2, 3, "#3a2412");
      }
      else if (kind === "fin") { spr(b, SP.fin, x + 2, y + 6, l.fins.dir < 0); b.fillStyle = "#e8f6ff"; b.fillRect(l.fins.dir < 0 ? x + 9 : x - 2, y + 11, 4, 1); }
      else if (kind === "wagon") {   // horse pulling a hay wagon
        horse(R, len - 14, y, f, "#8a5a2b"); R(len - 17, y + 7, 4, 1, "#4a2a10");
        R(0, y + 4, 20, 7, "#a8703a"); R(0, y + 4, 20, 1, "#c8904f"); R(0, y + 10, 20, 1, "#4a2a10"); R(1, y + 1, 18, 3, "#e6c25a"); R(3, y, 12, 1, "#f3d77a");
        wheel(R, 1, y + 10, f); wheel(R, 13, y + 10, f);
      } else if (kind === "carriage") {   // horse pulling a closed coach
        horse(R, len - 14, y, f, "#efe6d8"); R(len - 17, y + 7, 4, 1, "#4a2a10");
        R(0, y + 1, 22, 10, "#7a1f2b"); R(0, y + 1, 22, 1, "#f3c65a"); R(0, y + 10, 22, 1, "#f3c65a"); R(4, y + 3, 5, 4, "#bfe6ff"); R(13, y + 3, 5, 4, "#bfe6ff"); R(10, y, 2, 1, "#f3c65a");
        wheel(R, 1, y + 10, f); wheel(R, 16, y + 10, f);
      } else if (kind === "handcart") {   // two-wheel fruit cart rolling on its own (watch out!)
        R(1, y + 5, 14, 6, "#a8703a"); R(1, y + 5, 14, 1, "#c8904f"); R(15, y + 6, 4, 1, "#4a2a10");
        R(2, y + 3, 3, 2, "#c0392b"); R(5, y + 2, 3, 3, "#e67e22"); R(8, y + 3, 3, 2, "#3fae49"); R(11, y + 3, 3, 2, "#c0392b");
        wheel(R, 5, y + 10, f);
      } else if (kind === "chicken") {
        const leg = (f >> 2) & 1, flap = (f >> 3) & 1;
        R(1, y + 7, 6, 4, "#f7f3ea"); R(5, y + 4, 3, 4, "#f7f3ea"); R(6, y + 3, 2, 1, "#e74c3c"); R(8, y + 5, 1, 1, "#f39c12"); R(6, y + 5, 1, 1, "#1a1a1a");
        R(0, y + 6, 2, 2, "#d9d2c3"); R(2, y + 7 - flap, 3, 2, "#d9d2c3"); R(3 + leg, y + 11, 1, 3, "#f39c12"); R(5 - leg, y + 11, 1, 3, "#f39c12");
      }
      else if (kind === "rbarrel") spr(b, SP.rbarrel, x + 1, y + 7, ((f >> 3) & 1) === 1);
    }
    let bg;
    const hooks = {
      knobs: DEFAULT_KNOBS, rex,
      coinTotal: () => coins.length,
      always: () => { if (traffic && G.S.mode !== "win" && G.S.mode !== "over") clock++; },
      respawn,
      update,
      drawWorld(b) {
        if (!bg) bg = prerender(layout, top);
        b.drawImage(bg, 0, 0);
        const f = G.S.frame;
        layout.lanes.forEach(l => {
          const y = rowTop(l.row);
          if (l.type === "water") { b.fillStyle = layout.skin.foam; for (let x = ((f * l.dir * 0.3) % 24 + 24) % 24 - 24; x < W; x += 24) b.fillRect(Math.round(x), y + 13, 6, 1); }
          if (l.kind) itemsOf(l).forEach((x, i) => drawItem(b, l, l.kind, Math.round(x), y, l.len, i));
          if (l.fins) itemsOf(l, l.fins).forEach(x => drawItem(b, l, "fin", Math.round(x), y, l.fins.len));
        });
        coins.forEach(c => { if (!c.got) G.drawCoin(coinPos(c), rowTop(c.row) + 7); });
        // Pete at the goal, taunting (runs off in the win scene)
        if (G.S.mode !== "win") G.drawCaptain(layout.captain.x, rowTop(0) + (layout.captain.dy || 0), (f >> 5) & 1 ? "run" : "stand", true);
      },
      hud(b) {
        if (!G.K.timeLimit) return;
        const secs = Math.max(0, Math.ceil(time / 60)), f = G.S.frame;
        spr(b, ArcadeKit.SPR.clock, 98, 4, false);
        b.font = G.font;
        b.fillStyle = secs <= 5 && (f >> 3) & 1 ? "#ff6b5a" : secs <= 5 ? "#ffd23f" : "#fff";
        b.fillText(String(secs), 106, 10);
      },
      drawRex(b) {
        const st = rex.hop ? "jump" : rex.face === "up" ? "climb" : "stand";
        G.drawRex(st, rex.x, rex.y, rex.face === "left", rex.anim);
      },
      drawWin(b, t) {
        const cx = layout.captain.x + Math.max(0, t - 70) * 1.6, cy = rowTop(0) + (layout.captain.dy || 0);
        if (cx < W + 20) G.drawCaptain(cx, cy, (t >> 3) & 1 ? "run" : "stand", t < 70);
        if (t > 10 && t < 110) G.bubble(Math.min(170, cx), cy - 24, layout.capLine || "BLAST! A STOWAWAY!");
      },
      api: g => ({
        applyCollected(idxs) { (idxs || []).forEach(i => { if (coins[i] && !coins[i].got) { coins[i].got = true; g.S.coins++; } }); },
        // test helpers (clk = optional clock value, so a planner can look ahead)
        teleport(col, row) { rex.hop = null; rex.row = row; rex.x = col * T + 8; rex.y = feet(row); },
        teleportX(x, row) { rex.hop = null; rex.row = row; rex.x = x; rex.y = feet(row); },
        holdTraffic(v) { traffic = !v; },
        setTime(s) { time = s * 60; }, timeLeft: () => time / 60, clock: () => clock, setClock(v) { clock = v; },
        platformAt, hazardAt, groundOk, carry, diveState: (rr, i, clk) => diveState(laneAt(rr), i, clk), shipRise: x => goal.ship ? shipRise(goal.ship, x) : null,
        coinPos: i => coinPos(coins[i]), coinList: coins, laneAt, items: (rr, clk) => { const l = laneAt(rr); return l ? itemsOf(l, null, clk) : []; },
        rowOfFeet: () => rex.row, T, rowTop, goal
      })
    };
    G = makeGame(canvas, layout, opts, hooks);
    time = timeLimit() * 60;
    return G.api;
  }
  return { W, H, DEFAULT_KNOBS, create };
})();

const CROSSING_SKIN_HARBOR = { sky: "#f6c58f", skyLow: "#f3d9a8", far: "#c79a73", hull: "#7a4a22", hullDark: "#4a2a10", trim: "#f3c65a", port: "#2a1a0a", deck: "#c8904f",
  mast: "#5a3b20", sail: "#f6efe0", sailShade: "#d9cdb4", water: "#2f7fb5", water2: "#2a74a8", waterHi: "#4a98cc", foam: "#bfe6ff", stone: "#8a8f99", stoneDark: "#6f7480",
  rail: "#5c606b", plank: "#a8703a", plankDark: "#7a4a22", plankTop: "#c8904f", post: "#5a3b20", wall: "#4b4f5a",
  shed: "#9a5b3a", shedRoof: "#5a3b20", door: "#3a2412", crate: "#c8904f", crateDark: "#7a4a22", sea: "#3b8fc4", seaHi: "#bfe6ff",
  walk: "#b9ad97", walkDark: "#978a73", curb: "#6f6553", road: "#6f6252", cobble: "#8d7d69", cobble2: "#80705e", rut: "#5a4e40",
  houses: ["#e8d6b0", "#d9a066", "#c9b8d8", "#e6c3a0", "#b8d0c0"], roof: "#8a3b2a", window: "#3a5a7a", windowBar: "#f6efe0", sign: "#5a3b20", signFace: "#f3c65a" };
// L1 port-town street at morning, L3 fish wharf (greener water, grey planks), L4 sunset with the ship
const CROSSING_SKIN_STREET = Object.assign({}, CROSSING_SKIN_HARBOR, { sky: "#bfe3f7", skyLow: "#d8eefa", wall: "#5a4e40" });
const CROSSING_SKIN_WHARF = Object.assign({}, CROSSING_SKIN_HARBOR, { sky: "#cfe8e0", skyLow: "#e2f1ea", far: "#9ab0a8", water: "#2a8a8a", water2: "#257d80", waterHi: "#46a6a0",
  plank: "#9a8f7a", plankDark: "#6e6555", plankTop: "#b8ad96", post: "#4e463a", shed: "#5f7f8f", shedRoof: "#3a4a55" });
const CROSSING_SKIN_SHIP = Object.assign({}, CROSSING_SKIN_HARBOR, { sky: "#f4a77a", skyLow: "#f7c79a", sea: "#356f9e", water: "#2c6fa3", water2: "#28679a", waterHi: "#4688bb" });
const CROSSING_LAYOUTS = {
  // L1: a cobblestone street in the port town. Only dodging: horse wagons, carriages, runaway fruit carts, chickens, a rolling barrel.
  // Two flagstone sidewalks to rest on. Gentle speeds and wide gaps.
  portStreet: {
    title: "Port Town Street", hint: "DODGE THE WAGONS!", winLine: "ACROSS THE STREET!", capLine: "THE MAP BE MINE! TO ME SHIP!",
    skin: CROSSING_SKIN_STREET, goal: { type: "street" }, ground: "walk", top: 40, rows: 13, start: { col: 7, row: 12 }, captain: { x: 186, dy: 12 }, seed: 5,
    lanes: [
      { row: 1, type: "road", kind: "carriage", dir: -1, speed: 0.42, len: 38, count: 2, spacing: 150, offset: 40 },
      { row: 2, type: "road", kind: "chicken", dir: 1, speed: 0.6, len: 8, count: 3, spacing: 96, offset: 10 },
      { row: 3, type: "road", kind: "wagon", dir: 1, speed: 0.34, len: 36, count: 2, spacing: 150, offset: 90 },
      { row: 4, type: "walk" },
      { row: 5, type: "road", kind: "handcart", dir: -1, speed: 0.48, len: 18, count: 3, spacing: 96, offset: 30 },
      { row: 6, type: "road", kind: "wagon", dir: 1, speed: 0.38, len: 36, count: 2, spacing: 150 },
      { row: 7, type: "road", kind: "rbarrel", dir: -1, speed: 0.6, len: 10, count: 3, spacing: 96, offset: 50 },
      { row: 8, type: "walk" },
      { row: 9, type: "road", kind: "handcart", dir: 1, speed: 0.4, len: 18, count: 3, spacing: 96, offset: 60 },
      { row: 10, type: "road", kind: "carriage", dir: -1, speed: 0.34, len: 38, count: 2, spacing: 150, offset: 100 },
      { row: 11, type: "road", kind: "chicken", dir: -1, speed: 0.5, len: 8, count: 3, spacing: 96, offset: 20 }
    ],
    coins: [{ row: 8, x: 40 }, { row: 4, x: 184 }, { row: 8, x: 168 }, { row: 4, x: 56 }],
    knobs: { speedMul: 1 }
  },
  // L2: the harbor. A stone quay with carts, then the first water: ride rowboats, logs and barrels, rest on the middle dock, then the far dock.
  harborDocks: {
    title: "Harbor Docks", hint: "RIDE THE BOATS + LOGS!", winLine: "ONTO THE DOCK!", capLine: "CATCH ME AT THE WHARF!",
    skin: CROSSING_SKIN_HARBOR, goal: { type: "dock" }, top: 40, rows: 13, start: { col: 7, row: 12 }, captain: { x: 186, dy: 12 }, seed: 11,
    lanes: [
      { row: 1, type: "water", kind: "barrels", dir: 1, speed: 0.45, len: 32, count: 4, spacing: 72, offset: 20 },
      { row: 2, type: "water", kind: "log", dir: -1, speed: 0.32, len: 64, count: 3, spacing: 112, offset: 40 },
      { row: 3, type: "water", kind: "boat", dir: 1, speed: 0.4, len: 44, count: 3, spacing: 96, offset: 10 },
      { row: 4, type: "pier" },
      { row: 5, type: "water", kind: "log", dir: 1, speed: 0.3, len: 64, count: 3, spacing: 112 },
      { row: 6, type: "water", kind: "boat", dir: -1, speed: 0.38, len: 44, count: 3, spacing: 96, offset: 30 },
      { row: 7, type: "water", kind: "barrels", dir: 1, speed: 0.48, len: 32, count: 4, spacing: 72, offset: 50 },
      { row: 8, type: "pier" },
      { row: 9, type: "dock", kind: "handcart", dir: -1, speed: 0.5, len: 18, count: 3, spacing: 96, offset: 20 },
      { row: 10, type: "dock", kind: "rbarrel", dir: 1, speed: 0.65, len: 10, count: 3, spacing: 96, offset: 30 },
      { row: 11, type: "dock", kind: "wagon", dir: -1, speed: 0.42, len: 36, count: 2, spacing: 150, offset: 60 }
    ],
    coins: [{ row: 8, x: 40 }, { row: 8, x: 184 }, { row: 5, lane: true, item: 1 }, { row: 4, x: 120 }],
    knobs: { speedMul: 1.15 }
  },
  // L3: the fish wharf. Broken piers (only the planks hold you) between waterways, and NEW: turtles that bob, then dive.
  fishWharf: {
    title: "Fish Wharf", hint: "TURTLES BOB, THEN DIVE!", winLine: "ACROSS THE WHARF!", capLine: "ME SHIP BE WAITIN'!",
    skin: CROSSING_SKIN_WHARF, goal: { type: "dock" }, top: 40, rows: 13, start: { col: 7, row: 12 }, captain: { x: 186, dy: 12 }, seed: 23,
    lanes: [
      { row: 1, type: "water", kind: "turtles", dir: -1, speed: 0.36, len: 46, count: 3, spacing: 112, offset: 20, dive: { items: [0, 2], period: 330, warn: 60, under: 90, phase: [0, 165] } },
      { row: 2, type: "water", kind: "log", dir: 1, speed: 0.32, len: 64, count: 3, spacing: 112, offset: 60 },
      { row: 3, type: "pier", spans: [[0, 88], [128, 224]] },
      { row: 4, type: "water", kind: "turtles", dir: 1, speed: 0.34, len: 46, count: 3, spacing: 112, dive: { items: [0, 2], period: 360, warn: 70, under: 80, phase: [0, 180] } },
      { row: 5, type: "water", kind: "boat", dir: -1, speed: 0.42, len: 44, count: 3, spacing: 96, offset: 40 },
      { row: 6, type: "water", kind: "log", dir: 1, speed: 0.3, len: 72, count: 3, spacing: 120, offset: 30 },
      { row: 7, type: "pier", spans: [[24, 120], [160, 216]] },
      { row: 8, type: "water", kind: "turtles", dir: -1, speed: 0.34, len: 46, count: 3, spacing: 112, offset: 50, dive: { items: [0, 2], period: 300, warn: 60, under: 80, phase: [100, 250] } },
      { row: 9, type: "water", kind: "barrels", dir: 1, speed: 0.44, len: 32, count: 4, spacing: 72, offset: 10 },
      { row: 10, type: "dock", ground: "plank", kind: "handcart", dir: -1, speed: 0.55, len: 18, count: 3, spacing: 96, offset: 40 },
      { row: 11, type: "pier" }
    ],
    coins: [{ row: 11, x: 40 }, { row: 7, x: 184 }, { row: 3, x: 40 }, { row: 6, lane: true, item: 0 }],
    knobs: { speedMul: 1.3 }
  },
  // L4: out to Pete's ship, the Black Factor. NEW: swinging cargo nets (they hang from booms and swing side to side) and shark fins.
  // The goal is a curved ship: land on the flat deck; the curved bow and stern ends are too steep and Rex slips into the water.
  pirateShip: {
    title: "The Black Factor", hint: "RIDE THE SWINGING NETS! AIM MID-SHIP", winLine: "ABOARD THE BLACK FACTOR!", capLine: "BLAST! HOIST THE SAILS!",
    skin: CROSSING_SKIN_SHIP, goal: { type: "ship", ship: { x0: 20, x1: 196, lip: 30, mast1: 78, mast2: 142, name: "BLACK FACTOR" } }, top: 40, rows: 13, start: { col: 7, row: 12 }, captain: { x: 156, dy: 12 }, seed: 31,
    lanes: [
      { row: 1, type: "water", kind: "net", dir: 1, len: 30, count: 3, spacing: 70, offset: 27, swing: { amp: 22, period: 230, stagger: 2.1, pivot: 26 } },
      { row: 2, type: "water", kind: "boat", dir: 1, speed: 0.4, len: 44, count: 3, spacing: 96, offset: 30, fins: { dir: -1, speed: 0.5, len: 10, count: 1, spacing: 300, offset: 150 } },
      { row: 3, type: "water", kind: "turtles", dir: -1, speed: 0.36, len: 46, count: 3, spacing: 112, offset: 60, dive: { items: [0, 2], period: 340, warn: 70, under: 80, phase: [0, 170] } },
      { row: 4, type: "pier", spans: [[8, 96], [136, 216]] },
      { row: 5, type: "water", kind: "net", dir: -1, len: 30, count: 3, spacing: 70, offset: 27, swing: { amp: 24, period: 200, stagger: 1.4, pivot: 18 } },
      { row: 6, type: "water", kind: "barrels", dir: -1, speed: 0.46, len: 32, count: 4, spacing: 72, offset: 40, fins: { dir: 1, speed: 0.55, len: 10, count: 1, spacing: 300, offset: 40 } },
      { row: 7, type: "water", kind: "turtles", dir: 1, speed: 0.34, len: 46, count: 3, spacing: 112, offset: 0, dive: { items: [1], period: 320, warn: 70, under: 70, phase: [60] } },
      { row: 8, type: "pier", spans: [[0, 80], [120, 188]] },
      { row: 9, type: "water", kind: "log", dir: -1, speed: 0.3, len: 64, count: 3, spacing: 112, offset: 50 },
      { row: 10, type: "water", kind: "boat", dir: 1, speed: 0.38, len: 44, count: 3, spacing: 96, offset: 0 },
      { row: 11, type: "water", kind: "barrels", dir: -1, speed: 0.42, len: 32, count: 4, spacing: 72, offset: 30 }
    ],
    coins: [{ row: 8, x: 40 }, { row: 8, x: 168 }, { row: 4, x: 168 }, { row: 10, lane: true, item: 1 }],
    knobs: { speedMul: 1.45 }
  },
  // stand-in for Shark Lagoon level 4 until that landmark is rebuilt: the old gator logs (ride the back, the head end bites)
  gatorShip: {
    title: "Gator Run", hint: "GATOR HEADS BITE! AIM MID-SHIP", winLine: "ACROSS THE LAGOON!", capLine: "BLAST! A STOWAWAY!",
    skin: CROSSING_SKIN_SHIP, goal: { type: "ship", ship: { x0: 20, x1: 196, lip: 30, mast1: 78, mast2: 142 } }, top: 40, rows: 13, start: { col: 7, row: 12 }, captain: { x: 156, dy: 12 }, seed: 31,
    lanes: [
      { row: 1, type: "water", kind: "log", dir: -1, speed: 0.36, len: 64, count: 3, spacing: 112, offset: 10, gators: [0, 1] },
      { row: 2, type: "water", kind: "boat", dir: 1, speed: 0.4, len: 44, count: 3, spacing: 96, offset: 30, fins: { dir: -1, speed: 0.5, len: 10, count: 1, spacing: 300, offset: 150 } },
      { row: 3, type: "water", kind: "turtles", dir: -1, speed: 0.36, len: 46, count: 3, spacing: 112, offset: 60, dive: { items: [0, 2], period: 340, warn: 70, under: 80, phase: [0, 170] } },
      { row: 4, type: "pier", spans: [[8, 96], [136, 216]] },
      { row: 5, type: "water", kind: "log", dir: 1, speed: 0.32, len: 64, count: 3, spacing: 112, offset: 20, gators: [0, 2] },
      { row: 6, type: "water", kind: "barrels", dir: -1, speed: 0.46, len: 32, count: 4, spacing: 72, offset: 40, fins: { dir: 1, speed: 0.55, len: 10, count: 1, spacing: 300, offset: 40 } },
      { row: 7, type: "water", kind: "turtles", dir: 1, speed: 0.34, len: 46, count: 3, spacing: 112, offset: 0, dive: { items: [1], period: 320, warn: 70, under: 70, phase: [60] } },
      { row: 8, type: "pier", spans: [[0, 80], [120, 188]] },
      { row: 9, type: "water", kind: "log", dir: -1, speed: 0.3, len: 64, count: 3, spacing: 112, offset: 50, gators: [0, 2] },
      { row: 10, type: "water", kind: "boat", dir: 1, speed: 0.38, len: 44, count: 3, spacing: 96, offset: 0 },
      { row: 11, type: "water", kind: "barrels", dir: -1, speed: 0.42, len: 32, count: 4, spacing: 72, offset: 30 }
    ],
    coins: [{ row: 8, x: 40 }, { row: 8, x: 168 }, { row: 4, x: 168 }, { row: 10, lane: true, item: 1 }],
    knobs: { speedMul: 1.45 }
  }
};
// the four Crossing levels in order (level 1..4 of every Crossing landmark); older keys kept as aliases
const CROSSING_BY_LEVEL = ["portStreet", "harborDocks", "fishWharf", "pirateShip"];
CROSSING_LAYOUTS.harborCrossing = Object.assign({}, CROSSING_LAYOUTS.harborDocks, { title: "Harbor Crossing" });
/*CROSSING-END*/
