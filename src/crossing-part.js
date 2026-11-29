/*CROSSING-START*/
/* Crossing arcade engine (Frogger style). Rex hops one tile per press across dock lanes (rolling carts and barrels to dodge)
   and water lanes (ride boats, barrels and logs; sharks bump you; missing a platform = splash). Reach the top row to win.
   24 seconds per life (HUD countdown; last 5 seconds tick and flash). Time out is a splash + parrot squawk, then the timer resets.
   Lanes, coins and skin are data (CROSSING_LAYOUTS); speedMul scales the whole level. */
const CrossingEngine = (() => {
  const { W, H, spr, seeded, clamp, makeGame } = ArcadeKit;
  const T = 16, COLS = 14;
  const DEFAULT_KNOBS = { hopFrames: 8, holdRepeat: 14, speedMul: 1, edgeKill: 3, platformPad: 3, hazardPad: 4, hopPoints: 10, winFrames: 260, timeLimit: 24 };
  const SP = {
    barrel: [".dddddd.", "dDdddDdd", "dcccccDd", "dDdddDdd", "dDdddDdd", "dcccccDd", "dDdddDdd", ".dddddd."],
    rbarrel: ["..dddd..", ".dDddDd.", "dcDddDcd", "dcddddcd", "dcDddDcd", ".dDddDd.", "..dddd.."],
    fin: ["....ss", "...sss", "..ssss", ".sssss", "ssssss"],
    cart: ["..YYYYYYYYYYYYYYYYYY..", ".dDdddDdddDddddDdddDd.", ".dcccccccccccccccccDd.", ".dDdddDdddDddddDdddDd.", ".dcccccccccccccccccDd.",
      "DDDDDDDDDDDDDDDDDDDDDD", "..LLL..........LLL....", "..LlL..........LlL....", "...L............L....."]
  };
  function prerender(layout, top) {
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const c = cv.getContext("2d"), sk = layout.skin, r = seeded(11);
    const rowTop = rr => top + rr * T;
    // sky + harbor town far away
    c.fillStyle = sk.sky; c.fillRect(0, 0, W, top + T); c.fillStyle = sk.skyLow; c.fillRect(0, 22, W, top + T - 22);
    c.fillStyle = sk.far; for (let x = 0; x < W; x += 18) { const h = 6 + Math.floor(r() * 10); c.fillRect(x, top - h, 14, h + T); }
    // the ship (goal) across the top: hull, masts, sails
    c.fillStyle = sk.hullDark; c.fillRect(0, rowTop(0) + 10, W, 6);
    c.fillStyle = sk.hull; c.fillRect(0, rowTop(0) - 2, W, 12);
    c.fillStyle = sk.trim; c.fillRect(0, rowTop(0) - 2, W, 2); for (let x = 10; x < W; x += 28) { c.fillStyle = sk.port; c.fillRect(x, rowTop(0) + 4, 5, 4); }
    c.fillStyle = sk.mast; c.fillRect(56, 14, 3, rowTop(0) - 14); c.fillRect(150, 14, 3, rowTop(0) - 14);
    c.fillStyle = sk.sail; c.fillRect(40, 18, 36, 14); c.fillRect(134, 18, 36, 14); c.fillStyle = sk.sailShade; c.fillRect(40, 30, 36, 2); c.fillRect(134, 30, 36, 2);
    c.fillStyle = "#1a1a1a"; c.fillRect(58, 14, 12, 6); c.fillStyle = "#f2f2f2"; c.fillRect(62, 16, 3, 2); // little flag
    // lanes
    for (let rr = 1; rr < layout.rows; rr++) {
      const lane = layout.lanes.find(l => l.row === rr), y = rowTop(rr);
      if (lane && lane.type === "water") { c.fillStyle = (rr & 1) ? sk.water : sk.water2; c.fillRect(0, y, W, T); }
      else if (lane && lane.type === "dock") {
        c.fillStyle = sk.stone; c.fillRect(0, y, W, T); c.fillStyle = sk.stoneDark;
        for (let x = (rr * 7) % 16; x < W; x += 16) c.fillRect(x, y, 1, T); c.fillRect(0, y, W, 1);
        c.fillStyle = sk.rail; c.fillRect(0, y + 7, W, 1); c.fillRect(0, y + 10, W, 1);
      } else {
        c.fillStyle = sk.plank; c.fillRect(0, y, W, T); c.fillStyle = sk.plankDark;
        for (let x = 0; x < W; x += 8) c.fillRect(x, y, 1, T); c.fillRect(0, y + T - 1, W, 1); c.fillStyle = sk.plankTop; c.fillRect(0, y, W, 1);
        if (rr === layout.rows - 1 || (lane && lane.type === "pier")) for (let x = 6; x < W; x += 40) { c.fillStyle = sk.post; c.fillRect(x, y + 2, 4, 5); }
      }
    }
    c.fillStyle = sk.wall; c.fillRect(0, rowTop(layout.rows), W, H - rowTop(layout.rows));
    return cv;
  }
  function create(canvas, layout, opts) {
    const top = layout.top || 40, rows = layout.rows, rowTop = rr => top + rr * T, feet = rr => rowTop(rr) + 14;
    const rex = { x: 0, y: 0, row: 0, hop: null, face: "up", anim: 0, inv: 0 };
    let G, held = { left: 0, right: 0, up: 0, down: 0 }, clock = 0, traffic = true, bestRow = rows, time = 0;
    const coins = layout.coins.map(c => Object.assign({ got: false }, c));
    const laneAt = rr => layout.lanes.find(l => l.row === rr);
    const period = l => l.count * l.spacing;
    const itemsOf = (l, set) => { const out = [], P = period(set || l), sp = (set || l); for (let i = 0; i < sp.count; i++) {
      const v = ((sp.offset || 0) + i * sp.spacing + sp.dir * sp.speed * G.K.speedMul * clock) % P; out.push(((v + P) % P) - sp.len); } return out; };
    function platformAt(rr, x) {
      const l = laneAt(rr); if (!l || l.type !== "water") return null;
      const pad = G.K.platformPad, xs = itemsOf(l); for (let i = 0; i < xs.length; i++) if (x >= xs[i] + pad && x <= xs[i] + l.len - pad) return { lane: l, i, x: xs[i] };
      return null;
    }
    function hazardAt(rr, x) {
      const l = laneAt(rr); if (!l) return null; const pad = G.K.hazardPad;
      if (l.type === "dock") { const xs = itemsOf(l); for (const ix of xs) if (x + 5 - pad > ix && x - 5 + pad < ix + l.len) return ix + l.len / 2; }
      if (l.fins) { const xs = itemsOf(l, l.fins); for (const ix of xs) if (Math.abs(ix + l.fins.len / 2 - x) < 7) return ix + l.fins.len / 2; }
      return null;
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
      if (rex.hop) {
        const h = rex.hop; h.t++; const p = h.t / K.hopFrames;
        // a platform keeps carrying the hop target so Rex lands where he aimed
        const lt = laneAt(h.tr); if (lt && lt.type === "water") h.tx += lt.dir * lt.speed * K.speedMul;
        rex.x = h.fx + (h.tx - h.fx) * p; rex.y = feet(h.fr) + (feet(h.tr) - feet(h.fr)) * p - Math.sin(Math.PI * p) * 5; rex.anim++;
        if (h.t >= K.hopFrames) {
          rex.row = h.tr; rex.x = h.tx; rex.y = feet(rex.row); rex.hop = null;
          if (rex.row < bestRow) { bestRow = rex.row; if (rex.row < rows - 1) { G.S.score += K.hopPoints; } }
          if (rex.row === 0) { G.sfx("bonus"); return G.win(); }
        }
      }
      if (!rex.hop) {
        const l = laneAt(rex.row);
        if (l && l.type === "water") {
          rex.x += l.dir * l.speed * K.speedMul;
          if (!platformAt(rex.row, rex.x)) return G.die("splash", null);
          if (rex.x < K.edgeKill || rex.x > W - K.edgeKill) return G.die("splash", null);
        }
      }
      const hz = hazardAt(rex.hop ? Math.round(rex.hop.fr + (rex.hop.tr - rex.hop.fr) * rex.hop.t / K.hopFrames) : rex.row, rex.x);
      if (hz != null && rex.inv <= 0) return G.die("hit", hz, laneAt(rex.row) && laneAt(rex.row).fins ? "BUMP!" : "BONK!");
      if (!rex.hop) coins.forEach((c, i) => { if (!c.got && c.row === rex.row && Math.abs(coinPos(c) - rex.x) < 9) { c.got = true; G.coin(rex.x, rex.y - 12, i); } });
    }
    function drawItem(b, l, kind, x, y, len) {
      const f = G.S.frame;
      if (kind === "boat") {
        b.fillStyle = "#6b3e1f"; b.fillRect(x + 2, y + 5, len - 4, 7); b.fillRect(x, y + 4, len, 3); b.fillStyle = "#a8703a"; b.fillRect(x + 1, y + 4, len - 2, 1);
        b.fillStyle = "#4a2a10"; b.fillRect(x + 4, y + 11, len - 8, 1); b.fillStyle = "#c8904f"; for (let i = 8; i < len - 4; i += 12) b.fillRect(x + i, y + 6, 3, 1);
        b.fillStyle = "#d8b27a"; const o = (f >> 4) & 1; b.fillRect(x + len / 2 - 6 + o * 2, y + 2, 1, 10); b.fillRect(x + len / 2 + 6 - o * 2, y + 2, 1, 10);
      } else if (kind === "barrels") { for (let i = 0; i + 8 <= len; i += 16) spr(b, SP.barrel, x + i + 4, y + 4, false); }
      else if (kind === "log") {
        b.fillStyle = "#7a4a22"; b.fillRect(x, y + 4, len, 9); b.fillStyle = "#a8703a"; b.fillRect(x, y + 4, len, 2); b.fillStyle = "#4a2a10"; b.fillRect(x, y + 12, len, 1);
        for (let i = 10; i < len; i += 14) b.fillRect(x + i, y + 7, 4, 1); b.fillStyle = "#c8904f"; b.fillRect(x, y + 5, 3, 7); b.fillRect(x + len - 3, y + 5, 3, 7);
      } else if (kind === "fin") { spr(b, SP.fin, x + 2, y + 6, l.fins.dir < 0); b.fillStyle = "#e8f6ff"; b.fillRect(l.fins.dir < 0 ? x + 9 : x - 2, y + 11, 4, 1); }
      else if (kind === "cart") spr(b, SP.cart, x + 1, y + 5, l.dir < 0);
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
          itemsOf(l).forEach(x => drawItem(b, l, l.kind, Math.round(x), y, l.len));
          if (l.fins) itemsOf(l, l.fins).forEach(x => drawItem(b, l, "fin", Math.round(x), y, l.fins.len));
        });
        coins.forEach(c => { if (!c.got) G.drawCoin(coinPos(c), rowTop(c.row) + 7); });
        // Pete on deck, taunting (runs off in the win scene)
        if (G.S.mode !== "win") G.drawCaptain(layout.captain.x, rowTop(0) - 2, (f >> 5) & 1 ? "run" : "stand", true);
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
        const cx = layout.captain.x + Math.max(0, t - 70) * 1.6;
        if (cx < W + 20) G.drawCaptain(cx, rowTop(0) - 2, (t >> 3) & 1 ? "run" : "stand", t < 70);
        if (t > 10 && t < 110) G.bubble(Math.min(170, cx), rowTop(0) - 26, layout.capLine || "BLAST! A STOWAWAY!");
      },
      api: g => ({
        applyCollected(idxs) { (idxs || []).forEach(i => { if (coins[i] && !coins[i].got) { coins[i].got = true; g.S.coins++; } }); },
        // test helpers
        teleport(col, row) { rex.hop = null; rex.row = row; rex.x = col * T + 8; rex.y = feet(row); },
        holdTraffic(v) { traffic = !v; },
        setTime(s) { time = s * 60; }, timeLeft: () => time / 60, clock: () => clock,
        platformAt, hazardAt, coinPos: i => coinPos(coins[i]), coinList: coins, laneAt, items: rr => { const l = laneAt(rr); return l ? itemsOf(l) : []; },
        rowOfFeet: () => rex.row, T, rowTop
      })
    };
    G = makeGame(canvas, layout, opts, hooks);
    time = timeLimit() * 60;
    return G.api;
  }
  return { W, H, DEFAULT_KNOBS, create };
})();

const CROSSING_SKIN_HARBOR = { sky: "#f6c58f", skyLow: "#f3d9a8", far: "#c79a73", hull: "#7a4a22", hullDark: "#4a2a10", trim: "#f3c65a", port: "#2a1a0a",
  mast: "#5a3b20", sail: "#f6efe0", sailShade: "#d9cdb4", water: "#2f7fb5", water2: "#2a74a8", foam: "#bfe6ff", stone: "#8a8f99", stoneDark: "#6f7480",
  rail: "#5c606b", plank: "#a8703a", plankDark: "#7a4a22", plankTop: "#c8904f", post: "#5a3b20", wall: "#4b4f5a" };
const CROSSING_LAYOUTS = {
  harborCrossing: {
    title: "Harbor Crossing", hint: "HOP! RIDE THE BOATS + BARRELS", winLine: "ABOARD THE SHIP!", capLine: "BLAST! A STOWAWAY!",
    skin: CROSSING_SKIN_HARBOR, top: 40, rows: 13, start: { col: 7, row: 12 }, captain: { x: 186 },
    lanes: [
      { row: 1, type: "water", kind: "boat", dir: -1, speed: 0.38, len: 44, count: 3, spacing: 96 },
      { row: 2, type: "water", kind: "barrels", dir: 1, speed: 0.5, len: 32, count: 4, spacing: 72, offset: 20 },
      { row: 3, type: "water", kind: "log", dir: -1, speed: 0.3, len: 64, count: 3, spacing: 112, offset: 40 },
      { row: 4, type: "water", kind: "boat", dir: 1, speed: 0.42, len: 44, count: 3, spacing: 96, offset: 10, fins: { dir: -1, speed: 0.55, len: 10, count: 1, spacing: 300, offset: 150 } },
      { row: 5, type: "water", kind: "barrels", dir: -1, speed: 0.48, len: 32, count: 4, spacing: 72, offset: 50 },
      { row: 6, type: "pier" },
      { row: 7, type: "dock", kind: "cart", dir: 1, speed: 0.5, len: 24, count: 3, spacing: 96 },
      { row: 8, type: "dock", kind: "rbarrel", dir: -1, speed: 0.75, len: 10, count: 3, spacing: 96, offset: 30 },
      { row: 9, type: "dock", kind: "cart", dir: -1, speed: 0.42, len: 24, count: 2, spacing: 144, offset: 60 },
      { row: 10, type: "dock", kind: "cart", dir: 1, speed: 0.7, len: 24, count: 2, spacing: 144, offset: 100 },
      { row: 11, type: "dock", kind: "rbarrel", dir: 1, speed: 0.55, len: 10, count: 4, spacing: 72, offset: 10 }
    ],
    coins: [{ row: 6, x: 40 }, { row: 6, x: 184 }, { row: 3, lane: true, item: 1 }, { row: 9, x: 120 }],
    knobs: { speedMul: 1 }
  }
};
/*CROSSING-END*/
