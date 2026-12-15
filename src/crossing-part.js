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
   Shipwreck Reef adds (all clock-driven, so the planner can look ahead):
     sand         - a sandbar: safe ground; with a kind (crab) it is a road where crabs scuttle sideways (BONK)
     tide         - tide flats: sandbar spans[] that the tide covers and uncovers (tide { period, warn, wet, phase });
                    standing on a span when the water is in = SPLASH; outside the spans = SPLASH
     water kinds  - crates, plank, seaturtle (ride them); wreck = hull pieces that tilt, then sink (uses dive like turtles: GLUG)
     fins.kind    - "jelly": drifting jellyfish instead of shark fins (soft BOOP and a splash); "crab": a crab crawling over the rocks (SNAP, a bump)
     wave         - any lane: { period, warn, dur, phase }: a big wave foams in (warning), then sweeps the whole lane (WHOOSH)
     goal "beach" - palm-tree beach (whole row safe); layout.startDeck "wreck" draws the tilted wreck you start on
   Shark Lagoon adds: kind "rock" (still rocks, speed 0), "lily" (drifting lily pads), "dolphin" (leap { period, dur, stagger }:
     dolphins leap out of the water in arcs, carrying Rex up with them), fins.kind "shark" (a splash, never a bite),
     whirl: [{ x, core, phase? }] whirlpools: a dark eye that comes and goes (in 2.5 s = deadly, fade 0.7 s, gone 2 s, fade-in warning 0.9 s), ground/lane type "roots" (mangrove bank: safe),
     goal "mangrove" (the whole far bank is safe) and goal "rowboat" (boat { len, x1, x2, period }: Pete's rowboat rocks back and
     forth along row 0; landing in it wins, missing it = SPLASH).
   Goal row 0: goal.type "street" | "dock" (the whole row is safe) or "ship" (curved hull: only the flat deck holds you, the
   curved bow and stern ends = SLIP into the water). 24 seconds per life. Lanes, coins and skin are data; speedMul scales the level. */
const CrossingEngine = (() => {
  const { W, H, spr, seeded, clamp, makeGame } = ArcadeKit;
  const T = 16, COLS = 14;
  const DEFAULT_KNOBS = { hopFrames: 8, holdRepeat: 14, speedMul: 1, edgeKill: 3, platformPad: 3, hazardPad: 4, hopPoints: 10, winFrames: 260, timeLimit: 24, gatorHead: 18, readyInput: true };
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
    function water(y, rr) { fr(0, y, W, T, (rr & 1) ? sk.water : sk.water2); c.fillStyle = sk.waterHi; for (let x = (rr * 13) % 32; x < W; x += 32) c.fillRect(x, y + 4 + (rr % 3) * 3, 5, 1);
      if (sk.coral) { const q = seeded(rr * 17 + 3); for (let x = Math.floor(q() * 30); x < W; x += 34 + Math.floor(q() * 30)) { const col = sk.coral[Math.floor(q() * sk.coral.length)]; c.fillStyle = col; c.fillRect(x, y + 12, 5, 3); c.fillRect(x + 1, y + 10, 1, 2); c.fillRect(x + 3, y + 9, 1, 3); } } }
    function sandbar(y, rr) { fr(0, y, W, T, sk.sand); const q = seeded(rr * 29 + 5); c.fillStyle = sk.sandDark; for (let k = 0; k < 26; k++) c.fillRect(Math.floor(q() * W), y + 2 + Math.floor(q() * 12), 2, 1);
      fr(0, y, W, 1, sk.foam); fr(0, y + T - 1, W, 1, sk.sandDark); c.fillStyle = sk.shell; for (let k = 0; k < 4; k++) c.fillRect(Math.floor(q() * W), y + 4 + Math.floor(q() * 8), 2, 2); }
    function wreckDeck(y) {   // the tilted deck of the wrecked Black Factor: slanted planks, a snapped mast, water lapping at the low side
      water(y, 0);
      for (let x = 0; x < W; x++) { const lift = Math.round((W - x) / 40); fr(x, y + 2 - lift + 2, 1, T - 2 + lift - 2, (x >> 3) & 1 ? sk.plank : sk.plankTop); if (!(x % 8)) fr(x, y + 2 - lift + 2, 1, T - 4, sk.plankDark); }
      fr(0, y + T - 2, W, 2, sk.plankDark); fr(170, y - 10, 4, 14, sk.mast); fr(168, y - 12, 8, 3, sk.mast); fr(200, y + 4, 24, T - 4, sk.water);
      fr(196, y + 6, 4, 1, sk.foam); fr(204, y + 9, 6, 1, sk.foam); }
    function roots(y, rr) {   // a muddy mangrove bank: arching roots, little leaves, safe to stand on
      fr(0, y, W, T, sk.mud); const q = seeded(rr * 37 + 9); fr(0, y, W, 1, sk.mudHi); fr(0, y + T - 1, W, 1, sk.mudDark);
      for (let x = Math.floor(q() * 10); x < W; x += 14 + Math.floor(q() * 8)) { c.fillStyle = sk.root; for (let k = 0; k < 9; k++) c.fillRect(x + k, y + 3 + Math.round(Math.abs(k - 4) * 1.2), 1, 2); c.fillRect(x + 4, y + 1, 1, 3); c.fillStyle = sk.leaf; c.fillRect(x + 3, y, 3, 1); }
      c.fillStyle = sk.mudDark; for (let k = 0; k < 18; k++) c.fillRect(Math.floor(q() * W), y + 8 + Math.floor(q() * 6), 2, 1); }
    function lagoonBack() {   // bright lagoon: Skull Rock looming behind, mangrove trees along the far bank
      fr(0, 22, W, y0 - 22, sk.skyLow); c.fillStyle = sk.hill; for (let x = 0; x < W; x += 2) { const h = 8 + Math.round(4 * Math.sin(x / 19) + 3 * Math.sin(x / 7)); c.fillRect(x, y0 - h, 2, h); }
      const rx = 128, ry = y0 - 30; fr(rx, ry + 4, 44, 26, sk.rock); fr(rx + 4, ry, 36, 6, sk.rock); fr(rx + 8, ry - 3, 28, 4, sk.rock); fr(rx + 2, ry + 4, 3, 26, sk.rockLight);
      fr(rx + 9, ry + 7, 9, 8, sk.rockDark); fr(rx + 26, ry + 7, 9, 8, sk.rockDark); fr(rx + 19, ry + 16, 6, 4, sk.rockDark); for (let k = 0; k < 5; k++) fr(rx + 12 + k * 4, ry + 23, 2, 3, sk.rockDark);
      for (const tx of [10, 46, 84, 186, 212]) { fr(tx - 9, y0 - 22, 20, 9, sk.leafDark); fr(tx - 6, y0 - 26, 14, 5, sk.leaf); fr(tx - 11, y0 - 17, 24, 5, sk.leaf);
        c.fillStyle = sk.root; for (let k = -6; k <= 6; k += 3) { c.fillRect(tx + k, y0 - 13, 1, 13); c.fillRect(tx + k - (k < 0 ? 1 : -1), y0 - 4, 2, 1); } } }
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
    } else if (goal.type === "beach" && goal.far) {
      // Joe 2026-12-02 t264: Skull Island comes closer level by level. goal.far: "sea" = open sea to the horizon (L1), "skull" = Skull Rock small
      // on the horizon, rising out of the water (L2), "bars" = a bigger Skull Rock with sandbars on the horizon (L3). The far row Rex lands on is
      // still the whole-row safe goal: an exposed reef ledge. L4 (no goal.far) keeps the full beach below.
      const hz = 29;   // the horizon line
      fr(0, 13, W, hz - 13, sk.sky); fr(0, 21, W, hz - 21, sk.skyLow);
      c.fillStyle = "#ffffff"; for (const [cx, cy, cw] of [[30, 17, 18], [120, 20, 12], [182, 16, 22]]) { c.fillRect(cx, cy, cw, 2); c.fillRect(cx + 3, cy - 1, cw - 6, 1); }
      if (goal.far !== "sea") {   // Skull Rock out on the sea, its base in the water
        const big = goal.far === "bars", rx = big ? 148 : 160, rw = big ? 24 : 14, rh = big ? 15 : 9, ry = hz - rh + 2;
        fr(rx, ry, rw, rh, sk.rock); fr(rx + 2, ry - 2, rw - 4, 2, sk.rock); fr(rx, ry, 2, rh, "#d6d1c6");
        const e = big ? 5 : 3; fr(rx + Math.round(rw * 0.22), ry + Math.round(rh * 0.25), e, e, sk.rockDark); fr(rx + Math.round(rw * 0.78) - e, ry + Math.round(rh * 0.25), e, e, sk.rockDark);
        fr(rx + Math.round(rw / 2) - 1, ry + Math.round(rh * 0.6), 2, big ? 3 : 2, sk.rockDark);
      }
      fr(0, hz, W, y0 - hz, sk.sea); fr(0, hz, W, 1, sk.seaHi); c.fillStyle = sk.waterHi; for (let y = hz + 3; y < y0; y += 3) for (let x = (y * 11) % 26; x < W; x += 26) c.fillRect(x, y, 4 + ((y - hz) >> 2), 1);
      if (goal.far !== "sea") fr(goal.far === "bars" ? 146 : 158, hz + 1, goal.far === "bars" ? 28 : 18, 1, sk.foam);   // foam where the rock meets the water
      if (goal.far === "bars") for (const [bx, bw] of [[18, 30], [86, 22], [196, 20]]) { fr(bx, hz + 4, bw, 2, sk.sand); fr(bx + 2, hz + 3, bw - 4, 1, sk.sand); fr(bx - 1, hz + 6, bw + 2, 1, sk.foam); }   // low sandbars far off
      {   // an exposed reef ledge (all three far-off levels; L3's sandbars stay out on the horizon): grey-pink rock with coral and tide pools, foam along its edges
        fr(0, y0, W, T, "#b7a89a"); const q = seeded(77); c.fillStyle = "#9a8b7e"; for (let k = 0; k < 30; k++) c.fillRect(Math.floor(q() * W), y0 + 3 + Math.floor(q() * 10), 3, 1);
        for (let x = 6; x < W; x += 26 + Math.floor(q() * 14)) { fr(x, y0 + 5 + Math.floor(q() * 4), 7 + Math.floor(q() * 5), 3, sk.water); }
        if (sk.coral) for (let x = 3; x < W; x += 17 + Math.floor(q() * 12)) { c.fillStyle = sk.coral[Math.floor(q() * sk.coral.length)]; c.fillRect(x, y0 + 2 + Math.floor(q() * 9), 3, 2); }
        fr(0, y0, W, 1, sk.foam); fr(0, y0 + T - 2, W, 2, sk.foam);
      }
    } else if (goal.type === "beach") {
      // Skull Island: green jungle hills, the grey skull rock far off, palm trees and a sandy beach
      fr(0, 22, W, y0 - 22, sk.skyLow);
      c.fillStyle = sk.hill; for (let x = -10; x < W + 10; x += 2) { const h = 10 + Math.round(6 * Math.sin(x / 23) + 4 * Math.sin(x / 9 + 1)); c.fillRect(x, y0 - h, 2, h); }
      fr(150, y0 - 26, 26, 16, sk.rock); fr(154, y0 - 30, 18, 4, sk.rock); fr(156, y0 - 22, 5, 5, sk.rockDark); fr(165, y0 - 22, 5, 5, sk.rockDark); fr(161, y0 - 16, 4, 3, sk.rockDark);
      c.fillStyle = sk.hillDark; for (let x = 0; x < W; x += 6) c.fillRect(x, y0 - 6 - ((x * 7) % 5), 5, 6);
      fr(0, y0, W, T, sk.sand); c.fillStyle = sk.sandDark; for (let k = 0; k < 40; k++) c.fillRect(Math.floor(r() * W), y0 + 2 + Math.floor(r() * 12), 2, 1);
      fr(0, y0 + T - 2, W, 2, sk.foam);
      for (const px of [14, 62, 118, 204]) {   // palm trees: curved trunk + fronds
        for (let k = 0; k < 22; k++) fr(px + Math.round(Math.sin(k / 8) * 3), y0 + 6 - k, 3, 1, k & 2 ? sk.trunk : sk.trunkDark);
        const tx = px + Math.round(Math.sin(21 / 8) * 3) + 1, ty = y0 - 16;
        [[-9, 2], [-6, -2], [0, -4], [6, -2], [9, 2]].forEach(([dx, dy]) => { for (let k = 0; k <= 6; k++) fr(tx + Math.round(dx * k / 6), ty + Math.round(dy * k / 6 + (k * k) / 14), 3, 2, sk.leaf); });
        fr(tx - 1, ty, 3, 3, sk.coconut);
      }
    } else if (goal.type === "mangrove") {
      lagoonBack(); roots(y0, 0);
    } else if (goal.type === "rowboat") {
      lagoonBack(); water(y0, 0);
    } else {
      // open sea behind the ship, then water under it
      fr(0, 26, W, y0 - 26, sk.sea); fr(0, 26, W, 1, sk.seaHi); water(y0, 0);
    }
    // lanes
    for (let rr = 1; rr < layout.rows; rr++) {
      const lane = layout.lanes.find(l => l.row === rr), y = rowTop(rr), type = lane ? lane.type : (layout.ground || "pier");
      if (rr === layout.rows - 1 && layout.startDeck === "wreck") wreckDeck(y);
      else if (type === "water" || type === "tide") water(y, rr);
      else if (type === "sand") sandbar(y, rr);
      else if (type === "road") cobbles(y, rr);
      else if (type === "dock") { if (lane && lane.ground === "plank") { planks(y, 0, W); fr(0, y + 7, W, 1, sk.plankDark); } else stoneQuay(y, rr); }
      else if (type === "walk") flagstones(y);
      else if (type === "roots") roots(y, rr);
      else if (lane && lane.spans) {
        water(y, rr);
        lane.spans.forEach(s => { planks(y, s[0], s[1]); fr(s[0], y + T - 2, s[1] - s[0], 2, sk.plankDark); for (let x = s[0] + 2; x < s[1] - 3; x += 20) fr(x, y + 2, 3, 4, sk.post); fr(s[0], y, 1, T, sk.post); fr(s[1] - 1, y, 1, T, sk.post); });
      } else { planks(y, 0, W); if (rr === layout.rows - 1 || type === "pier") for (let x = 6; x < W; x += 40) fr(x, y + 2, 4, 5, sk.post); }
    }
    fr(0, rowTop(layout.rows), W, H - rowTop(layout.rows), sk.wall);
    // the ship sits on row 0 (drawn last so its hull dips over the top of row 1's water)
    if (goal.type === "ship") {
      const sh = goal.ship, feet = y0 + 14;
      // a real pirate ship: tall masts, big dark sails (the main one with a faded skull) and a Jolly Roger flying from each mast top
      [sh.mast1, sh.mast2].forEach((mx, i) => { fr(mx, 14, 3, feet - 6 - 14, sk.mast);
        fr(mx - 22, 23, 47, 2, sk.mast); ArcadeKit.pirateSail(c, mx - 21, 25, 45, feet - 33, 3, null, i === 1);
        ArcadeKit.jollyRoger(c, mx + 3, 14, 1, null, true); });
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
      if (sh.hatch != null) { const hx = sh.hatch; fr(hx - 7, feet - 3, 14, 3, "#1b1208"); fr(hx - 6, feet - 3, 12, 2, sk.hullDark); fr(hx - 6, feet - 3, 12, 1, sk.deck); for (let k = 0; k < 4; k++) fr(hx - 5 + k * 3, feet - 2, 1, 1, sk.port); }   // the closed hatch down to the hold
    }
    return cv;
  }
  function create(canvas, layout, opts) {
    const top = layout.top || 40, rows = layout.rows, rowTop = rr => top + rr * T, feet = rr => rowTop(rr) + 14;
    const goal = layout.goal || { type: "dock" };
    const rex = { x: 0, y: 0, row: 0, hop: null, face: "up", anim: 0, inv: 0 };
    let G, held = { left: 0, right: 0, up: 0, down: 0 }, clock = 0, traffic = true, bestRow = rows, time = 0, lastBeat = null, ticks = 0;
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
      const l = laneAt(rr); if (!l || l.type !== "water") return 0; if (!l.swing) return l.dir * l.speed * spd() + whirlPull(l, x);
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
    // tide flats: "dry" | "warn" (water creeping in) | "wet" (covered: SPLASH)
    function tideState(l, clk) {
      const d = l && l.tide; if (!d) return "dry";
      const p = (((clk == null ? clock : clk) * spd() + (d.phase || 0)) % d.period + d.period) % d.period;
      return p < d.period - d.warn - d.wet ? "dry" : p < d.period - d.wet ? "warn" : "wet";
    }
    // big waves: "calm" | "warn" (foam builds) | "sweep" (the whole lane is swept: WHOOSH)
    function waveState(l, clk) {
      const d = l && l.wave; if (!d) return "calm";
      const p = (((clk == null ? clock : clk) * spd() + (d.phase || 0)) % d.period + d.period) % d.period;
      return p < d.period - d.warn - d.dur ? "calm" : p < d.period - d.dur ? "warn" : "sweep";
    }
    // Pete's rowboat (goal "rowboat"): its left edge rocks back and forth between x1 and x2
    function boatX(clk) { const bt = goal.boat; if (!bt) return null; const k = (clk == null ? clock : clk) * spd(); return bt.x1 + (bt.x2 - bt.x1) * (0.5 - 0.5 * Math.cos(2 * Math.PI * k / bt.period)); }
    // dolphins: height of the leap (0 while swimming)
    function leapH(l, i, clk) { const d = l && l.leap; if (!d) return 0; const p = (((clk == null ? clock : clk) * spd() + i * (d.stagger || 0)) % d.period + d.period) % d.period; return p < d.dur ? Math.sin(Math.PI * p / d.dur) * 12 : 0; }
    // whirlpools come and go (Joe 2026-12-04 t344u): "in" (deadly) -> "fadeout" -> "out" (calm water: safe, ride through) -> "fadein" (a faint
    // swirl grows: the warning) -> "in". Only deadly while fully in. Each whirlpool in a level starts at a different point of the cycle
    // (spread evenly), or w.phase sets it. u = how far in (1 = fully in, 0 = gone).
    const WHIRL = { inF: 150, outF: 42, goneF: 120, warnF: 54 }, WHIRL_P = WHIRL.inF + WHIRL.outF + WHIRL.goneF + WHIRL.warnF, whirlPh = new Map();
    { const all = []; layout.lanes.forEach(l => (l.whirl || []).forEach(w => { if (w.core) all.push(w); }));
      all.forEach((w, k) => whirlPh.set(w, w.phase != null ? w.phase : Math.round(30 + k * WHIRL_P / all.length + (k & 1) * 23))); }
    function whirlState(l, w, clk) {
      if (!w) return { st: "in", u: 1 };
      let p = ((((clk == null ? clock : clk) * spd() + (whirlPh.get(w) || 0)) % WHIRL_P) + WHIRL_P) % WHIRL_P;
      if (p < WHIRL.inF) return { st: "in", u: 1 }; p -= WHIRL.inF;
      if (p < WHIRL.outF) return { st: "fadeout", u: 1 - p / WHIRL.outF }; p -= WHIRL.outF;
      if (p < WHIRL.goneF) return { st: "out", u: 0 }; p -= WHIRL.goneF;
      return { st: "fadein", u: p / WHIRL.warnF };
    }
    // the whirlpool whose dark eye is at x and is fully in right now (touch it = WHIRLPOOL!), or null
    function whirlHit(l, x, clk) { if (!l || !l.whirl) return null; for (const w of l.whirl) if (w.core && Math.abs(x - w.x) < w.core && whirlState(l, w, clk).st === "in") return w; return null; }
    // whirlpools pull a rider toward their middle
    function whirlPull(l, x) { if (!l.whirl) return 0; for (const w of l.whirl) { if (!w.pull || whirlState(l, w).st !== "in") continue; const d = w.x - x; if (Math.abs(d) < w.w) return Math.sign(d) * Math.min(Math.abs(d), w.pull); } return 0; }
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
      if (l.wave && waveState(l, clk) === "sweep") return x;
      if (l.type === "dock" || l.type === "road" || (l.type === "sand" && l.kind)) { const xs = itemsOf(l, null, clk); for (const ix of xs) if (x + 5 - pad > ix && x - 5 + pad < ix + l.len) return ix + l.len / 2; }
      { const w = whirlHit(l, x, clk); if (w) return w.x; }   // Joe 2026-12-02 t254: a whirlpool is a fixed spot in the lane; touch its dark eye while it is in = sucked under (t344u: they fade in and out)
      if (l.fins) { const xs = itemsOf(l, l.fins, clk); for (const ix of xs) if (Math.abs(ix + l.fins.len / 2 - x) < 7) return ix + l.fins.len / 2; }
      return null;
    }
    // is this spot solid ground that does not move? (safe rows, full piers, pier spans, the street/dock goal, the ship's flat deck)
    function groundOk(rr, x, clk) {
      if (rr === 0 && goal.type === "rowboat") { const bx = boatX(clk); return x >= bx + 6 && x <= bx + goal.boat.len - 6 ? "ok" : "water"; }
      if (rr === 0) { if (goal.type !== "ship") return "ok"; const rise = shipRise(goal.ship, x); return rise == null ? "water" : rise > 0 ? "slip" : "ok"; }
      const l = laneAt(rr);
      if (l && l.type === "tide") return tideState(l, clk) !== "wet" && l.spans.some(s => x >= s[0] + 2 && x <= s[1] - 2) ? "ok" : "water";
      if (!l || l.type !== "pier" || !l.spans) return "ok";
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
        if (--time <= 0) { G.sfx("squawk"); return G.die("splash", null, "TIME!"); }
        const left = time / 60, beat = ArcadeKit.countdownBeat(left);   // ticks follow the real remaining time: 1/s from 10 s to 6 s, 2/s from 5 s to 0.5 s
        if (beat != null && beat !== lastBeat) { lastBeat = beat; ticks++; G.sfx(left <= 5 ? "tock2" : "tock"); }
        if (left > 10) lastBeat = null;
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
        if (g === "water" && laneAt(rex.row) && laneAt(rex.row).type === "tide") return G.die("splash", null, "TIDE'S IN!");
        if (g === "slip") return G.die("splash", null, "SLIP!");
        if (g === "water") return G.die("splash", null);
        if (rex.row === 0) { if (landed) { if (goal.type === "rowboat") { rex.x = Math.round(boatX()) + 10; rex.face = "right"; } G.sfx("bonus"); return G.win(); } }   // in Pete's rowboat: Rex at the front, Pete at the back
        const l = laneAt(rex.row);
        if (l && l.type === "water") {
          rex.x += carry(rex.row, rex.x);
          const pl = platformAt(rex.row, rex.x);
          if (!pl) return G.die("splash", null, l.dive ? "GLUG!" : null);
          if (pl.head) return G.die("splash", null, "CHOMP!");
          if (landed && l.leap && leapH(l, pl.i) > 3) return G.die("splash", null);   // Joe 2026-12-02 pm: landing on a dolphin that is up in the air = into the water (once aboard, its leaps are fine)
          if (rex.x < K.edgeKill || rex.x > W - K.edgeKill) return G.die("splash", null);
        }
      }
      const hz = hazardAt(rex.hop ? Math.round(rex.hop.fr + (rex.hop.tr - rex.hop.fr) * rex.hop.t / K.hopFrames) : rex.row, rex.x);
      if (hz != null && rex.inv <= 0) {
        const hl = laneAt(rex.hop ? Math.round(rex.hop.fr + (rex.hop.tr - rex.hop.fr) * rex.hop.t / K.hopFrames) : rex.row) || laneAt(rex.row);
        if (hl && hl.wave && waveState(hl) === "sweep") return G.die("splash", null, "WHOOSH!");
        if (hl && whirlHit(hl, rex.x)) return G.die("splash", null, "WHIRLPOOL!");
        if (hl && hl.fins && hl.fins.kind === "jelly") return G.die("splash", null, "BOOP!");
        if (hl && hl.fins && hl.fins.kind === "shark") return G.die("splash", null, "SPLASH!");
        if (hl && hl.fins && hl.fins.kind === "crab") return G.die("hit", hz, "SNAP!");   // Joe 2026-12-02 pm: crabs crawl across the lagoon rocks   // a shark fin swims by: splash, never a bite
        return G.die("hit", hz, laneAt(rex.row) && laneAt(rex.row).fins ? "BUMP!" : "BONK!");
      }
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
      else if (kind === "net") {   // a cargo net on a rope from the boom: a light rope mesh (diamonds) over dark gaps, sacks and a crate peeking out the top
        const cx = x + len / 2, pv = l.swing.pivot || 30, py = y - pv, n = 28;
        const ax = (l.offset || 0) + i * l.spacing + len / 2;   // pivot right above the net's resting spot
        for (let k = 0; k <= n; k++) { const rx = Math.round(ax + (cx - ax) * k / n), ry = Math.round(py + (y + 2 - py) * k / n); b.fillStyle = "#1b1208"; b.fillRect(rx + 2, ry, 1, 1); b.fillStyle = "#f6e2a8"; b.fillRect(rx, ry, 2, 1); }   // the rope: 2 px, light, with a dark edge
        b.fillStyle = "#1b1208"; b.fillRect(Math.round(ax) - 6, py - 3, 13, 4); b.fillStyle = "#8a5a2b"; b.fillRect(Math.round(ax) - 5, py - 2, 11, 2); b.fillStyle = "#d8a868"; b.fillRect(Math.round(ax) - 5, py - 2, 11, 1); b.fillStyle = "#f6e2a8"; b.fillRect(Math.round(ax) - 1, py + 1, 3, 2);   // the boom and its pulley
        R(len / 2 - 2, y, 4, 4, "#1b1208"); R(len / 2 - 1, y + 1, 2, 2, "#f3c65a");   // the iron ring
        R(2, y + 1, 7, 3, "#1b1208"); R(3, y + 1, 5, 3, "#e6c27a"); R(4, y + 1, 3, 1, "#fff0c0");   // a sack top
        R(11, y, 9, 4, "#1b1208"); R(12, y, 7, 4, "#e0702a"); R(12, y, 7, 1, "#ffb060"); R(15, y, 1, 4, "#7a3410");   // the crate
        R(21, y + 1, 7, 3, "#1b1208"); R(22, y + 1, 5, 3, "#e6c27a"); R(23, y + 1, 3, 1, "#fff0c0");   // another sack
        R(0, y + 3, len, 12, "#1b1208");   // dark outline and gaps
        for (let dy = 0; dy < 10; dy++) for (let dx = 0; dx < len - 2; dx++) {
          const rope = dy === 0 || dy === 9 || dx === 0 || dx === len - 3 || (dx + dy) % 6 === 0 || (dx - dy + 60) % 6 === 0;
          const knot = rope && (dx + dy) % 6 === 0 && (dx - dy + 60) % 6 === 0;
          R(1 + dx, y + 4 + dy, 1, 1, knot ? "#ffffff" : rope ? "#f6e2a8" : "#4a2c14");
        }
        R(1, y + 14, len - 2, 1, "#12385a");
      }
      else if (kind === "rock") {   // a still, mossy rock sticking out of the lagoon
        R(1, y + 5, len - 2, 9, "#7d7a72"); R(3, y + 3, len - 6, 3, "#9c988e"); R(4, y + 3, 4, 1, "#c2beb2"); R(1, y + 12, len - 2, 2, "#5a5750");
        R(2, y + 4, len - 8, 1, "#5c9a3c"); R(len - 7, y + 6, 3, 1, "#5c9a3c"); R(0, y + 13, len, 1, "#e8fbff");
      } else if (kind === "lily") {   // a drifting lily pad with a notch and a pink flower
        R(1, y + 5, len - 2, 8, "#3f9b4a"); R(3, y + 4, len - 6, 1, "#3f9b4a"); R(3, y + 13, len - 6, 1, "#2c7a38"); R(2, y + 6, len - 4, 1, "#62bf5e");
        R(Math.floor(len / 2), y + 5, 3, 4, "#1fb0b8"); R(5, y + 7, 4, 3, "#ff9ec7"); R(6, y + 6, 2, 1, "#ffd0e4"); R(6, y + 8, 2, 1, "#ffe066");
      } else if (kind === "dolphin") {   // a friendly dolphin that swims along, then leaps in an arc (riders go up with it)
        const h = Math.round(leapH(l, i)), yy = y - h, tail = (f >> 3) & 1;
        if (h > 0) { b.fillStyle = "#e8fbff"; b.fillRect(x + 2, y + 12, len - 4, 1); }
        R(3, yy + 6, len - 9, 7, "#5b8fb8"); R(5, yy + 5, len - 13, 1, "#5b8fb8"); R(5, yy + 11, len - 12, 2, "#cfe4f2");
        R(len - 7, yy + 8, 5, 3, "#5b8fb8"); R(len - 3, yy + 9, 3, 2, "#5b8fb8"); R(len - 8, yy + 7, 1, 1, "#1a1a1a"); R(len - 5, yy + 10, 2, 1, "#2e5a80");   // head, smile
        R(Math.floor(len / 2) - 2, yy + 2, 3, 4, "#4a7aa0"); R(Math.floor(len / 2) - 1, yy + 1, 2, 1, "#4a7aa0");   // dorsal fin
        R(0, yy + 6 - tail, 3, 2, "#4a7aa0"); R(0, yy + 10 + tail, 3, 2, "#4a7aa0"); R(2, yy + 8, 2, 2, "#4a7aa0");   // tail flukes
        if (h === 0) R(1, y + 13, len - 2, 1, "#e8fbff");
      }
      else if (kind === "fin" || kind === "shark") {   // a big pale shark fin with a dark outline and a white wake (about twice the old sprite)
        const dir = l.fins.dir < 0 ? -1 : 1, PROF = [2, 2, 3, 3, 4, 5, 7, 8, 9, 6, 3, 1], yb = y + 12, left = x - 1, W12 = 12;
        const px = c => left + (dir > 0 ? c : W12 - 1 - c);
        b.fillStyle = "#0b1a2a"; for (let c = -1; c <= W12; c++) { const h = c < 0 || c >= W12 ? 0 : PROF[c], h2 = Math.max(h, c > 0 && c < W12 - 1 ? Math.max(PROF[c - 1], PROF[c + 1]) - 1 : 0); b.fillRect(px(c), yb - h2 - 1, 1, h2 + 2); }
        for (let c = 0; c < W12; c++) { const h = PROF[c]; b.fillStyle = "#a9c3d6"; b.fillRect(px(c), yb - h + 1, 1, h);
          b.fillStyle = "#e9f4fa"; b.fillRect(px(c), yb - h + 1, 1, Math.min(2, h)); b.fillStyle = "#6f8ea6"; b.fillRect(px(c), yb - Math.min(3, h - 1), 1, Math.min(3, h - 1)); }
        const wk = (f >> 3) & 1; b.fillStyle = "#ffffff";
        for (let k = 0; k < 3; k++) { const wx = dir > 0 ? left - 3 - k * 4 - wk : left + W12 + 2 + k * 4 + wk; b.fillRect(wx, yb + 1 + (k & 1), 3 - (k >> 1), 1); }
        b.fillRect(dir > 0 ? left + W12 - 1 : left, yb + 1, 2, 1); b.fillStyle = "#cfe8f6"; b.fillRect(left + 2, yb + 1, W12 - 4, 1);
      }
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
      else if (kind === "crates") {   // floating cargo crates from the wreck, bobbing
        for (let k = 0; k + 12 <= len; k += 16) { const bob = ((f >> 4) + k) & 1; R(k + 1, y + 3 + bob, 13, 10, "#b07a3c"); R(k + 1, y + 3 + bob, 13, 1, "#d9a35a"); R(k + 1, y + 12 + bob, 13, 1, "#5a3b20");
          R(k + 1, y + 7 + bob, 13, 1, "#7a4a22"); R(k + 1, y + 3 + bob, 1, 10, "#7a4a22"); R(k + 13, y + 3 + bob, 1, 10, "#7a4a22"); R(k + 4, y + 13, 8, 1, "#bfe6ff"); }
      } else if (kind === "plank") {   // loose deck planks with nail heads and a broken end
        R(0, y + 5, len, 7, "#9a7046"); R(0, y + 5, len, 1, "#c8a06a"); R(0, y + 8, len, 1, "#6b4a2a"); R(0, y + 11, len, 1, "#5a3b20");
        b.fillStyle = "#3a2a1a"; for (let k = 4; k < len - 2; k += 12) { R(k, y + 6, 1, 1, "#3a2a1a"); R(k, y + 9, 1, 1, "#3a2a1a"); }
        R(len - 2, y + 5, 2, 2, "#3b8fc4"); R(len - 1, y + 9, 1, 3, "#3b8fc4"); R(2, y + 12, len - 4, 1, "#bfe6ff");
      } else if (kind === "wreck") {   // a broken piece of hull: tilts and bubbles (warning), then sinks (GLUG)
        const st = diveState(l, i), tilt = st === "warn" ? 1 + ((f >> 3) & 1) : 0;
        if (st === "under") { R(4, y + 9, len - 8, 1, "#bfe6ff"); if ((f >> 3) & 1) { R(len / 2 - 2, y + 6, 1, 1, "#e8f6ff"); R(len / 2 + 3, y + 4, 1, 1, "#e8f6ff"); } }
        else {
          for (let k = 0; k < len; k++) { const dip = Math.round(((k - len / 2) * (k - len / 2)) / (len * len / 16)) ; const yy = y + 4 + dip + (k < len / 2 ? tilt : 0) + (st === "warn" ? 1 : 0);
            R(k, yy, 1, 9 - dip - (st === "warn" ? 1 : 0), (k >> 2) & 1 ? "#7a4a22" : "#8a5a2b"); R(k, yy, 1, 1, "#c8904f"); }
          for (let k = 6; k < len - 4; k += 10) R(k, y + 3, 2, 3, "#5a3b20");   // ribs sticking up
          if (st === "warn") { R(3, y + 2 - ((f >> 2) & 1), 1, 1, "#e8f6ff"); R(len - 5, y + 1 + ((f >> 2) & 1), 1, 1, "#e8f6ff"); R(len / 2, y, 1, 1, "#e8f6ff"); }
        }
      } else if (kind === "seaturtle") {   // a big friendly sea turtle Rex can ride, paddling
        const pad = (f >> 3) & 1;
        R(len - 7, y + 6, 6, 5, "#8fcf6a"); R(len - 3, y + 7, 1, 1, "#1a1a1a"); R(len - 5, y + 10, 3, 1, "#5a8f3a");     // head
        R(len - 13, y + 2 + pad, 5, 3, "#8fcf6a"); R(len - 13, y + 11 - pad, 5, 3, "#8fcf6a"); R(2, y + 3 + pad, 4, 2, "#8fcf6a"); R(2, y + 11 - pad, 4, 2, "#8fcf6a");   // flippers
        R(3, y + 4, len - 10, 9, "#2e7d32"); R(5, y + 3, len - 14, 1, "#2e7d32"); R(5, y + 4, len - 14, 1, "#66bb6a");
        for (let k = 6; k < len - 10; k += 6) { R(k, y + 6, 4, 2, "#a5d66a"); R(k + 2, y + 9, 3, 2, "#1b5e20"); }
        R(0, y + 8, 3, 2, "#8fcf6a"); R(3, y + 13, len - 8, 1, "#bfe6ff");
      } else if (kind === "crab") {   // a red crab scuttling sideways, claws up
        const leg = (f >> 2) & 1, clw = (f >> 4) & 1;
        R(2, y + 7, 9, 5, "#e2533a"); R(3, y + 6, 7, 1, "#f07a5a"); R(4, y + 4, 1, 2, "#e2533a"); R(8, y + 4, 1, 2, "#e2533a"); R(4, y + 3, 1, 1, "#1a1a1a"); R(8, y + 3, 1, 1, "#1a1a1a");
        R(0, y + 5 - clw, 2, 3, "#e2533a"); R(11, y + 5 - clw, 2, 3, "#e2533a"); R(0, y + 4 - clw, 1, 1, "#f07a5a"); R(12, y + 4 - clw, 1, 1, "#f07a5a");
        for (let k = 0; k < 3; k++) { R(2 + k * 2 + leg, y + 12, 1, 2, "#b03a24"); R(7 + k * 2 - leg, y + 12, 1, 2, "#b03a24"); }
      } else if (kind === "jelly") {   // a drifting pink jellyfish: Joe 2026-12-02 pm "make the octopus more visible": a bright solid dome with a dark outline, white eyes and a pulsing white ring
        const bob = (f >> 4) & 1, w = (f >> 2) & 1, pulse = (f >> 3) & 1;
        b.fillStyle = pulse ? "rgba(255,255,255,0.55)" : "rgba(255,255,255,0.3)"; b.fillRect(x - 3, y + 1 + bob, 16, 1); b.fillRect(x - 3, y + 14 + bob, 16, 1); b.fillRect(x - 4, y + 2 + bob, 1, 12); b.fillRect(x + 13, y + 2 + bob, 1, 12);
        b.fillStyle = "#fff0fa"; b.fillRect(x, y + 1 + bob, 10, 8); b.fillRect(x + 1, y + bob, 8, 1);
        b.fillStyle = "#ff4fa8"; b.fillRect(x + 1, y + 2 + bob, 8, 6); b.fillRect(x + 2, y + 1 + bob, 6, 1);
        b.fillStyle = "#ffd0ec"; b.fillRect(x + 2, y + 2 + bob, 3, 1); b.fillStyle = "#b0207a"; b.fillRect(x + 1, y + 7 + bob, 8, 1);
        b.fillStyle = "#fff0fa"; for (let k = 0; k < 4; k++) b.fillRect(x + 1 + k * 2 + ((k + w) & 1), y + 9 + bob, 2, 4 + (k & 1));
        b.fillStyle = "#ff7ac0"; for (let k = 0; k < 4; k++) b.fillRect(x + 1 + k * 2 + ((k + w) & 1), y + 9 + bob, 1, 3 + (k & 1));
        b.fillStyle = "#fff"; b.fillRect(x + 2, y + 4 + bob, 2, 2); b.fillRect(x + 6, y + 4 + bob, 2, 2); b.fillStyle = "#1a1a1a"; b.fillRect(x + 3, y + 5 + bob, 1, 1); b.fillRect(x + 7, y + 5 + bob, 1, 1);
      }
    }
    // Pete's rowboat: Pete at the back end with the ruby chest, rowing (f = frame) or standing, swords up (f = null, the win scene)
    function drawRowboat(b, x, y, f) {
      const len = goal.boat.len, R = (dx, yy, w, h, col) => { b.fillStyle = col; b.fillRect(x + dx, y + yy, w, h); };
      R(2, 7, len - 4, 7, "#8a5426"); R(0, 6, len, 2, "#a8703a"); R(4, 13, len - 8, 1, "#4a2a10"); R(1, 14, len - 2, 1, "#e8fbff");
      R(len - 16, 2, 8, 5, "#7a3b12"); R(len - 16, 2, 8, 1, "#f3c65a"); R(len - 13, 4, 2, 2, "#f3c65a"); R(len - 15, 1, 2, 1, "#ff4d6d"); R(len - 11, 1, 2, 1, "#ff4d6d");   // the ruby chest
      if (f != null) { const o = (f >> 4) & 1; R(len - 4 + o, 4, 1, 10, "#d8b27a"); R(4 - o, 4, 1, 10, "#d8b27a"); G.drawCaptain(x + len - 30, y + 8, "stand", true); }
    }
    let bg, winT = 0;
    const hooks = {
      readyY: 28,   // Joe 2026-12-02 t254: READY words just under the HUD, not over the lanes Rex is about to hop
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
          if (l.type === "tide") {   // sandbars that the tide covers: dry sand, wet sand with creeping foam (warning), then under water
            const st = tideState(l), sk = layout.skin;
            l.spans.forEach(s => { const w = s[1] - s[0];
              const lagoonTide = layout.skin === CROSSING_SKIN_LAGOON;
              if (lagoonTide) { b.save(); b.beginPath(); b.rect(s[0] + 2, y - 2, w - 4, T + 4); b.clip(); }
              if (st === "wet") { b.fillStyle = sk.sandWet; b.globalAlpha = 0.35; b.fillRect(s[0] + 3, y + 6, w - 6, 5); b.globalAlpha = 1; b.fillStyle = sk.foam; for (let x = s[0] + 4 + ((f >> 3) & 3); x < s[1] - 4; x += 9) b.fillRect(x, y + 8, 3, 1); if (lagoonTide) b.restore(); return; }
              b.fillStyle = st === "warn" ? sk.sandWet : sk.sand; b.fillRect(s[0], y + 1, w, T - 2); b.fillStyle = sk.sandDark; for (let x = s[0] + 3; x < s[1] - 2; x += 7) b.fillRect(x, y + 5 + (x % 3) * 2, 2, 1);
              b.fillStyle = sk.foam; b.fillRect(s[0], y + 1, w, 1); b.fillRect(s[0], y + T - 2, w, 1);
              if (st === "warn") { const k = (f >> 2) & 3; b.fillRect(s[0], y + 2, 2 + k, T - 4); b.fillRect(s[1] - 2 - k, y + 2, 2 + k, T - 4); for (let x = s[0] + 6; x < s[1] - 6; x += 11) b.fillRect(x + ((f >> 3) & 1), y + 7, 2, 1); }
              if (lagoonTide) b.restore(); });
          }
          if (l.type === "water") { b.fillStyle = layout.skin.foam; for (let x = ((f * l.dir * 0.3) % 24 + 24) % 24 - 24; x < W; x += 24) b.fillRect(Math.round(x), y + 13, 6, 1); }
          if (l.kind) itemsOf(l).forEach((x, i) => {
            const xx = Math.round(x);
            // Shark Lagoon: the picture of a platform is the part Rex can stand on (the collision inset),
            // so a rock or lily does not look wider than the space that holds him.
            const lagoonStand = layout.skin === CROSSING_SKIN_LAGOON && (l.kind === "rock" || l.kind === "lily" || l.kind === "dolphin" || l.kind === "turtles" || l.kind === "log");
            if (lagoonStand) {
              const pad = G.K.platformPad;
              b.save(); b.beginPath(); b.rect(xx + pad, y - 14, l.len - 2 * pad, T + 28); b.clip();
              drawItem(b, l, l.kind, xx, y, l.len, i);
              b.restore();
            } else drawItem(b, l, l.kind, xx, y, l.len, i);
          });
          if (l.fins) itemsOf(l, l.fins).forEach(x => drawItem(b, l, l.fins.kind || "fin", Math.round(x), y, l.fins.len));
        });
        // whirlpools (Joe 2026-12-02 t254): drawn over whatever floats by, so they never hide under a lily or log. A dark spinning eye
        // (touch it = WHIRLPOOL!) with white spiral arms and a pulsing ring that marks the deadly middle.
        layout.lanes.forEach(l => { if (!l.whirl) return; const y = rowTop(l.row) + 8;
          // t344u: fully in = the full dark eye; fading out = it shrinks and fades away; out = calm water; fading in (warning) = a faint white
          // swirl grows from a dot, the dark eye darkens and yellow marks blink fast, so there is time to get off before it is deadly.
          l.whirl.forEach(w => { if (!w.core) return; const r = w.core, cx = w.x, ws = whirlState(l, w), u = ws.u;
            if (ws.st === "out") return;
            const warn = ws.st === "fadein", sz = ws.st === "in" ? 1 : warn ? 0.35 + 0.65 * u : 0.5 + 0.5 * u, eye = ws.st === "in" ? 1 : warn ? u * u : u;
            if (eye > 0.02) { b.globalAlpha = 0.8 * eye; b.fillStyle = "#0b4f5a"; for (let dy = -4; dy <= 4; dy++) { const hw = Math.round((r + 3) * sz * Math.sqrt(1 - (dy * dy) / 25)); b.fillRect(cx - hw, y + dy, hw * 2, 1); }
              b.globalAlpha = eye; b.fillStyle = "#06343c"; for (let dy = -2; dy <= 2; dy++) { const hw = Math.round((r - 2) * sz * Math.sqrt(1 - (dy * dy) / 9)); b.fillRect(cx - hw, y + dy, hw * 2, 1); } }
            b.globalAlpha = ws.st === "in" ? 1 : warn ? 0.35 + 0.65 * u : u; b.fillStyle = "#e8fbff";
            const arms = ws.st === "in" ? 7 : Math.max(2, Math.round(7 * sz));
            for (let arm = 0; arm < 3; arm++) for (let k = 0; k < arms; k++) { const a = -f / (warn ? 6 : 9) + arm * 2.094 + k * 0.5, rad = (2 + k * 1.6) * (ws.st === "in" ? 1 : sz); b.fillRect(Math.round(cx + Math.cos(a) * rad * 1.5), Math.round(y + Math.sin(a) * rad * 0.5), k < 5 ? 2 : 1, 1); }
            b.globalAlpha = 1;
            if (ws.st === "in" && (f >> 4) & 1) { b.fillStyle = "#ffd23f"; b.fillRect(cx - r - 3, y - 1, 2, 3); b.fillRect(cx + r + 1, y - 1, 2, 3); }
            if (warn && (f >> 2) & 1) { b.fillStyle = "#ffd23f"; b.fillRect(cx - r - 4, y - 2, 2, 5); b.fillRect(cx + r + 2, y - 2, 2, 5); } }); });
        // big waves: foam builds along the lane (warning), then a white wall of surf sweeps the whole lane
        layout.lanes.forEach(l => { if (!l.wave) return; const st = waveState(l), y = rowTop(l.row);
          if (st === "warn") { b.fillStyle = "#e8f6ff"; const k = (f >> 2) & 1; for (let x = (f % 12) - 12; x < W; x += 12) b.fillRect(x, y - 1 + k, 7, 2); b.fillStyle = "#ffd23f"; if ((f >> 3) & 1) { b.fillRect(2, y + 3, 2, 6); b.fillRect(2, y + 11, 2, 2); b.fillRect(W - 4, y + 3, 2, 6); b.fillRect(W - 4, y + 11, 2, 2); } }
          else if (st === "sweep") { b.fillStyle = "rgba(232,246,255,0.88)"; b.fillRect(0, y, W, T); b.fillStyle = "#9fd3ff"; for (let x = ((f * 3) % 16) - 16; x < W; x += 16) { b.fillRect(x, y + 4, 9, 2); b.fillRect(x + 4, y + 10, 8, 2); } b.fillStyle = "#fff"; for (let x = ((f * 3) % 16) - 16; x < W; x += 16) b.fillRect(x + 6, y + 1, 5, 2); } });
        // boot prints in the sand (Pete went this way)
        if (layout.bootPrints && G.S.mode === "win") { b.fillStyle = layout.skin.sandDark; const t = winT; for (let k = 0; k < 9; k++) { if (t < 70 + k * 10) break; const px = layout.captain.x + 8 + k * 11, py = rowTop(0) + 6 + (k & 1) * 4; b.fillRect(px, py, 4, 2); b.fillRect(px + 1, py + 2, 2, 1); } }
        coins.forEach(c => { if (!c.got) G.drawCoin(coinPos(c), rowTop(c.row) + 7); });
        if (goal.type === "mangrove" && layout.farBoat) { const fx2 = 196 - ((clock * 0.04) % 60), fy = rowTop(0) - 4; b.fillStyle = "#6b3e1f"; b.fillRect(Math.round(fx2), fy, 12, 3); b.fillStyle = "#c0392b"; b.fillRect(Math.round(fx2) + 7, fy - 5, 3, 5); b.fillStyle = "#1a1a1a"; b.fillRect(Math.round(fx2) + 7, fy - 6, 3, 1); }   // Pete rowing away in the distance
        if (goal.type === "rowboat") drawRowboat(b, Math.round(boatX()), rowTop(0), G.S.mode === "win" ? null : f);
        // Pete at the goal, taunting (runs off in the win scene)
        if (G.S.mode !== "win" && !layout.noCaptain && goal.type !== "rowboat") G.drawCaptain(layout.captain.x, rowTop(0) + (layout.captain.dy || 0), (f >> 5) & 1 ? "run" : "stand", true);
      },
      hud(b) {
        if (!G.K.timeLimit) return;
        const secs = Math.max(0, Math.ceil(time / 60)), f = G.S.frame;
        spr(b, ArcadeKit.SPR.clock, ArcadeKit.CLOCK_X, ArcadeKit.CLOCK_Y, false);
        b.font = G.font;
        b.fillStyle = secs <= 5 && (f >> 3) & 1 ? "#ff6b5a" : secs <= 5 ? "#ffd23f" : "#fff";
        b.fillText(String(secs), 106, 10);
      },
      drawRex(b) {
        const st = rex.hop ? "jump" : rex.face === "up" ? "climb" : "stand", pl = !rex.hop && G.S.mode === "play" ? platformAt(rex.row, rex.x) : null;
        G.drawRex(st, rex.x, rex.y - (pl && pl.lane.leap ? Math.round(leapH(pl.lane, pl.i)) : 0), rex.face === "left", rex.anim);
      },
      drawFront(b) {
        const S = G.S, K = G.K;
        if (layout.intro && S.mode === "ready" && !S.deaths && K.introFrames && S.t > 15) G.bubble(Math.min(176, Math.max(48, rex.x)), 86, layout.intro);   // Joe 2026-12-02 t254: up high, off the lanes Rex hops first
      },
      drawWin(b, t) {
        winT = t;
        if (goal.type === "rowboat") {   // Rex jumped into Pete's rowboat: Pete turns, both raise wooden swords
          const bx = Math.round(boatX()), cy = rowTop(0) + 8, px = bx + goal.boat.len - 30, sw = (t >> 3) & 1;
          G.drawCaptain(px, cy, t > 30 ? "stand" : "run", true); b.fillStyle = "#c8904f"; b.fillRect(px - 9, cy - 20 - sw, 2, 10); b.fillStyle = "#5a3b20"; b.fillRect(px - 11, cy - 11 - sw, 6, 2);
          if (t > 30) { b.fillStyle = "#c8904f"; b.fillRect(Math.round(rex.x) + 5, rex.y - 21 + sw, 2, 10); b.fillStyle = "#5a3b20"; b.fillRect(Math.round(rex.x) + 3, rex.y - 12 + sw, 6, 2); }
          if (t > 8 && t < 120) G.bubble(Math.min(170, Math.max(56, px)), cy - 30, (layout.capLine != null ? layout.capLine : "AVAST! SWORDS UP!"));
          if (t > 120 && t < 230) G.bubble(Math.min(176, Math.max(48, rex.x)), rex.y - 26, (layout.rexWinLine != null ? layout.rexWinLine : "GIVE BACK THE RUBIES!"));
          return;
        }
        if (layout.noCaptain) { if (layout.rexWinLine && t > 20 && t < 200) G.bubble(Math.min(176, Math.max(48, rex.x)), rex.y - 22, layout.rexWinLine); return; }
        if (layout.rexWinLine && t > 120 && t < 230) G.bubble(Math.min(176, Math.max(48, rex.x)), rex.y - 22, layout.rexWinLine);
        const cy = rowTop(0) + (layout.captain.dy || 0);
        if (goal.type === "ship" && goal.ship.hatch != null) {   // Pete taunts, walks to the hatch on the deck, opens it and climbs down the ladder into the hold
          const hx = goal.ship.hatch, T0 = 62, T1 = 90, T2 = 100, T3 = 165, px = layout.captain.x + (hx - layout.captain.x) * Math.min(1, Math.max(0, (t - T0) / (T1 - T0))), deckY = rowTop(0) + 12;
          if (t >= T1 - 4 && t < T3 + 8) {   // the hatch is open: a dark hole and the lid propped up
            b.fillStyle = "#1b1208"; b.fillRect(hx - 7, deckY - 2, 14, 4); b.fillStyle = "#07040a"; b.fillRect(hx - 6, deckY - 1, 12, 3);
            b.fillStyle = "#c8904f"; for (let r = 0; r < 3; r++) b.fillRect(hx - 5, deckY + r, 1, 1);   // top ladder rungs
            b.fillStyle = "#1b1208"; b.fillRect(hx + 6, deckY - 9, 4, 9); b.fillStyle = "#a8703a"; b.fillRect(hx + 7, deckY - 8, 2, 8);
          }
          const sink = t < T2 ? 0 : Math.min(24, (t - T2) * 0.4);
          if (sink < 24) { b.save(); b.beginPath(); b.rect(0, 0, W, deckY); b.clip();
            const walking = t >= T0 && t < T1, stepping = t >= T2 && sink < 24;
            G.drawCaptain(px, cy + sink, walking || (stepping && ((t >> 3) & 1)) ? "run" : "stand", true); b.restore(); }
          if (t > T3 - 6 && t < T3 + 6) { b.fillStyle = "#e8f6ff"; for (let k = 0; k < 4; k++) b.fillRect(hx - 6 + k * 4, deckY - 4 - ((t - T3 + 6) >> 1), 2, 1); }   // a little puff of dust as the hatch shuts
          if (t > 10 && t < 70) G.bubble(Math.min(170, px), cy - 24, (layout.capLine != null ? layout.capLine : "BLAST! A STOWAWAY!"));
          if (t > 110 && t < 160) G.bubble(Math.min(170, hx), cy - 30, layout.sailLine != null ? layout.sailLine : "YE CAN'T CATCH ME!");
          return;
        }
        if (goal.type === "ship") {   // Joe t385u: on the ship (Level 4) Pete runs along the deck to the bow and stops there, still on the boat
          const sh = goal.ship, bowX = sh.x1 - 8, run = layout.captain.x + Math.max(0, t - 70) * 1.6, px = Math.min(bowX, run), stopped = run >= bowX;
          G.drawCaptain(px, cy - (shipRise(sh, px) || 0), !stopped && t >= 70 && (t >> 3) & 1 ? "run" : "stand", t < 70 || stopped);
          if (t > 10 && t < 110) G.bubble(Math.min(170, px), cy - 24 - (shipRise(sh, px) || 0), (layout.capLine != null ? layout.capLine : "BLAST! A STOWAWAY!"));
          return;
        }
        const cx = layout.captain.x + Math.max(0, t - 70) * 1.6;
        if (cx < W + 20) G.drawCaptain(cx, cy, (t >> 3) & 1 ? "run" : "stand", t < 70);
        if (t > 10 && t < 110) G.bubble(Math.min(170, cx), cy - 24, (layout.capLine != null ? layout.capLine : "BLAST! A STOWAWAY!"));
      },
      api: g => ({
        applyCollected(idxs) { (idxs || []).forEach(i => { if (coins[i] && !coins[i].got) { coins[i].got = true; g.S.coins++; } }); },
        // test helpers (clk = optional clock value, so a planner can look ahead)
        teleport(col, row) { rex.hop = null; rex.row = row; rex.x = col * T + 8; rex.y = feet(row); },
        teleportX(x, row) { rex.hop = null; rex.row = row; rex.x = x; rex.y = feet(row); },
        holdTraffic(v) { traffic = !v; },
        setTime(s) { time = s * 60; }, ticks: () => ticks, resetTicks() { ticks = 0; lastBeat = null; }, timeLeft: () => time / 60, clock: () => clock, setClock(v) { clock = v; },
        platformAt, hazardAt, groundOk, carry, boatX, leapH: (rr, i, clk) => leapH(laneAt(rr), i, clk), tideState: (rr, clk) => tideState(laneAt(rr), clk), waveState: (rr, clk) => waveState(laneAt(rr), clk), diveState: (rr, i, clk) => diveState(laneAt(rr), i, clk), whirlState: (rr, i, clk) => { const l = laneAt(rr); return l && l.whirl ? whirlState(l, l.whirl[i], clk).st : null; }, whirlPeriod: WHIRL_P, whirlTimes: WHIRL, shipRise: x => goal.ship ? shipRise(goal.ship, x) : null,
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
    title: "Look Both Ways", hint: "", winLine: "", capLine: "THE MAP BE MINE!",
    skin: CROSSING_SKIN_STREET, goal: { type: "street" }, ground: "walk", top: 40, rows: 13, start: { col: 7, row: 12 }, captain: { x: 186, dy: 12 }, seed: 5,
    lanes: [
      { row: 1, type: "road", kind: "carriage", dir: -1, speed: 0.42, len: 38, count: 3, spacing: 110, offset: 40 },
      { row: 2, type: "road", kind: "chicken", dir: 1, speed: 0.6, len: 8, count: 4, spacing: 72, offset: 10 },
      { row: 3, type: "road", kind: "wagon", dir: 1, speed: 0.34, len: 36, count: 3, spacing: 110, offset: 90 },
      { row: 4, type: "walk" },
      { row: 5, type: "road", kind: "handcart", dir: -1, speed: 0.48, len: 18, count: 4, spacing: 72, offset: 30 },
      { row: 6, type: "road", kind: "wagon", dir: 1, speed: 0.38, len: 36, count: 3, spacing: 110 },
      { row: 7, type: "road", kind: "rbarrel", dir: -1, speed: 0.6, len: 10, count: 4, spacing: 72, offset: 50 },
      { row: 8, type: "walk" },
      { row: 9, type: "road", kind: "handcart", dir: 1, speed: 0.4, len: 18, count: 4, spacing: 72, offset: 60 },
      { row: 10, type: "road", kind: "carriage", dir: -1, speed: 0.34, len: 38, count: 3, spacing: 110, offset: 100 },
      { row: 11, type: "road", kind: "chicken", dir: -1, speed: 0.5, len: 8, count: 4, spacing: 72, offset: 20 }
    ],
    coins: [{ row: 8, x: 40 }, { row: 4, x: 184 }, { row: 8, x: 168 }, { row: 4, x: 56 }],
    knobs: { speedMul: 1.2, timeLimit: 40 }   // clock 24 s (default) -> 40 s (Joe t381u)
  },
  // L2: the harbor. A stone quay with carts, then the first water: ride rowboats, logs and barrels, rest on the middle dock, then the far dock.
  harborDocks: {
    title: "Harbor Docks", hint: "", winLine: "", capLine: "YE'LL NOT CATCH ME!",
    skin: CROSSING_SKIN_HARBOR, goal: { type: "dock" }, top: 40, rows: 13, start: { col: 7, row: 12 }, captain: { x: 186, dy: 12 }, seed: 11,
    lanes: [
      { row: 1, type: "water", kind: "barrels", dir: 1, speed: 0.45, len: 32, count: 4, spacing: 80, offset: 20 },
      { row: 2, type: "water", kind: "log", dir: -1, speed: 0.32, len: 64, count: 3, spacing: 128, offset: 40 },
      { row: 3, type: "water", kind: "boat", dir: 1, speed: 0.4, len: 44, count: 3, spacing: 110, offset: 10 },
      { row: 4, type: "dock", ground: "plank" },   // Joe t405u: the second row of rolling barrels is gone (a breather): plain planks, nothing to dodge (t233u had barrels rolling here)
      { row: 5, type: "water", kind: "log", dir: 1, speed: 0.3, len: 64, count: 3, spacing: 128 },
      { row: 6, type: "water", kind: "boat", dir: -1, speed: 0.38, len: 44, count: 3, spacing: 110, offset: 30 },
      { row: 7, type: "water", kind: "barrels", dir: 1, speed: 0.48, len: 32, count: 4, spacing: 80, offset: 50 },
      { row: 8, type: "dock", ground: "plank", kind: "chicken", dir: -1, speed: 0.5, len: 8, count: 3, spacing: 80, offset: 50 },   // was an empty rest pier: chickens scurry across it
      { row: 9, type: "dock", kind: "handcart", dir: -1, speed: 0.5, len: 18, count: 4, spacing: 72, offset: 20 },
      { row: 10, type: "dock", kind: "rbarrel", dir: 1, speed: 0.65, len: 10, count: 4, spacing: 72, offset: 30 },
      { row: 11, type: "dock", kind: "wagon", dir: -1, speed: 0.42, len: 36, count: 3, spacing: 100, offset: 60 }
    ],
    coins: [{ row: 8, x: 40 }, { row: 8, x: 184 }, { row: 5, lane: true, item: 1 }, { row: 4, x: 120 }],
    knobs: { speedMul: 1.45, timeLimit: 40 }   // clock 24 s (default) -> 40 s (Joe t381u)
  },
  // L3: the fish wharf. Broken piers (only the planks hold you) between waterways, and NEW: turtles that bob, then dive.
  fishWharf: {
    title: "Fish Wharf", hint: "", winLine: "", capLine: "HA! I'LL BE SETTIN' SAIL!",
    skin: CROSSING_SKIN_WHARF, goal: { type: "dock" }, top: 40, rows: 13, start: { col: 7, row: 12 }, captain: { x: 186, dy: 12 }, seed: 23,
    lanes: [
      { row: 1, type: "water", kind: "turtles", dir: -1, speed: 0.36, len: 46, count: 3, spacing: 112, offset: 20, dive: { items: [0, 2], period: 330, warn: 60, under: 90, phase: [0, 165] } },
      { row: 2, type: "water", kind: "log", dir: 1, speed: 0.32, len: 64, count: 3, spacing: 112, offset: 60 },
      { row: 3, type: "pier", spans: [[0, 72], [120, 224]] },
      { row: 4, type: "water", kind: "turtles", dir: 1, speed: 0.34, len: 46, count: 3, spacing: 112, dive: { items: [0, 2], period: 360, warn: 70, under: 80, phase: [0, 180] } },
      { row: 5, type: "water", kind: "boat", dir: -1, speed: 0.42, len: 44, count: 3, spacing: 96, offset: 40 },
      { row: 6, type: "water", kind: "log", dir: 1, speed: 0.3, len: 72, count: 3, spacing: 120, offset: 30 },
      { row: 7, type: "pier", spans: [[24, 104], [152, 216]] },
      { row: 8, type: "water", kind: "turtles", dir: -1, speed: 0.34, len: 46, count: 3, spacing: 112, offset: 50, dive: { items: [0, 2], period: 300, warn: 60, under: 80, phase: [100, 250] } },
      { row: 9, type: "water", kind: "barrels", dir: 1, speed: 0.44, len: 32, count: 4, spacing: 72, offset: 10 },
      { row: 10, type: "dock", ground: "plank", kind: "handcart", dir: -1, speed: 0.55, len: 18, count: 4, spacing: 72, offset: 40 },   // Joe 2026-12-02 (t233u): count 3 -> 4, smaller gaps
      { row: 11, type: "dock", ground: "plank", kind: "rbarrel", dir: 1, speed: 0.65, len: 10, count: 4, spacing: 72, offset: 10 }   // was a blank pier: barrels roll along it
    ],
    coins: [{ row: 11, x: 40 }, { row: 7, x: 184 }, { row: 3, x: 40 }, { row: 6, lane: true, item: 0 }],
    knobs: { speedMul: 1.5, timeLimit: 40 }   // clock 24 s (default) -> 40 s (Joe t381u)
  },
  // L4: out to Pete's ship, the Black Factor. NEW: swinging cargo nets (they hang from booms and swing side to side) and shark fins.
  // The goal is a curved ship: land on the flat deck; the curved bow and stern ends are too steep and Rex slips into the water.
  pirateShip: {
    title: "Stowaway", hint: "", winLine: "", capLine: "HOIST THE SAILS! WE BE OFF!",
    skin: CROSSING_SKIN_SHIP, goal: { type: "ship", ship: { x0: 20, x1: 196, lip: 30, mast1: 78, mast2: 142, name: "BLACK FACTOR" } }, top: 40, rows: 13, start: { col: 7, row: 12 }, captain: { x: 156, dy: 12 }, seed: 31,
    lanes: [
      { row: 1, type: "water", kind: "net", dir: 1, len: 30, count: 3, spacing: 70, offset: 27, swing: { amp: 22, period: 230, stagger: 2.1, pivot: 26 } },
      { row: 2, type: "water", kind: "boat", dir: 1, speed: 0.5, len: 44, count: 3, spacing: 96, offset: 30, fins: { dir: -1, speed: 0.5, len: 10, count: 1, spacing: 300, offset: 150 } },
      { row: 3, type: "water", kind: "turtles", dir: -1, speed: 0.36, len: 46, count: 3, spacing: 112, offset: 60, dive: { items: [0, 2], period: 340, warn: 70, under: 80, phase: [0, 170] } },
      { row: 4, type: "pier", spans: [[8, 96], [136, 216]] },
      { row: 5, type: "water", kind: "net", dir: -1, len: 30, count: 3, spacing: 70, offset: 27, swing: { amp: 24, period: 200, stagger: 1.4, pivot: 18 } },
      { row: 6, type: "water", kind: "barrels", dir: -1, speed: 0.58, len: 32, count: 4, spacing: 72, offset: 40, fins: { dir: 1, speed: 0.55, len: 10, count: 1, spacing: 300, offset: 40 } },
      { row: 7, type: "water", kind: "turtles", dir: 1, speed: 0.34, len: 46, count: 3, spacing: 112, offset: 0, dive: { items: [1], period: 320, warn: 70, under: 70, phase: [60] } },
      { row: 8, type: "pier", spans: [[0, 80], [120, 188]] },
      { row: 9, type: "water", kind: "log", dir: -1, speed: 0.4, len: 64, count: 3, spacing: 112, offset: 50 },
      { row: 10, type: "water", kind: "boat", dir: 1, speed: 0.38, len: 44, count: 3, spacing: 96, offset: 0 },
      { row: 11, type: "water", kind: "barrels", dir: -1, speed: 0.54, len: 32, count: 4, spacing: 72, offset: 30 }   // Joe 2026-12-02 (t233u): rows 2, 6, 9, 11 sped up (boat 0.4 -> 0.5, barrels 0.46 -> 0.58, log 0.3 -> 0.4, barrels 0.42 -> 0.54); nets, turtles and the other rows unchanged
    ],
    coins: [{ row: 8, x: 40 }, { row: 8, x: 168 }, { row: 4, x: 168 }, { row: 10, lane: true, item: 1 }],
    knobs: { speedMul: 1.65, timeLimit: 40 }   // clock 24 s (default) -> 40 s (Joe t381u)
  }
};
// the four Crossing levels in order (level 1..4 of every Crossing landmark); older keys kept as aliases
const CROSSING_BY_LEVEL = ["portStreet", "harborDocks", "fishWharf", "pirateShip"];
CROSSING_LAYOUTS.harborCrossing = Object.assign({}, CROSSING_LAYOUTS.harborDocks, { title: "Harbor Crossing" });
// ---- Landmark 5: Shipwreck Reef. The Black Factor hit a reef: from the tilted wreck, hop across floating wreckage and waves to Skull Island's beach ----
const CROSSING_SKIN_REEF = Object.assign({}, CROSSING_SKIN_HARBOR, { sky: "#9fdcf2", skyLow: "#c6ecf6", water: "#1fa3b5", water2: "#1b97aa", waterHi: "#5fd0d8", foam: "#e8fbff",
  coral: ["#ff7f6b", "#ff9ec7", "#ffcf5a", "#b98cff"], sand: "#f1d79a", sandDark: "#c9a868", sandWet: "#cdb27a", shell: "#fff2e0",
  hill: "#3f9b4a", hillDark: "#2c7a38", rock: "#b9b4a8", rockDark: "#5f5a52", trunk: "#a07040", trunkDark: "#7a5230", leaf: "#2f9e44", coconut: "#6b4220",
  plank: "#8a6a4a", plankDark: "#5a4030", plankTop: "#a8865e", wall: "#2a6f7a", sea: "#1b8aa0", seaHi: "#bfeef5" });
const REEF_BASE = { skin: CROSSING_SKIN_REEF, goal: { type: "beach" }, ground: "sand", startDeck: "wreck", top: 40, rows: 13, start: { col: 7, row: 12 }, captain: { x: 186, dy: 12 } };
Object.assign(CROSSING_LAYOUTS, {
  // L1: off the wreck, all sea (Joe 2026-12-02 pm, t234u: no land): hop floating wreckage, floating barrels and swimming sea turtles that dive now and then.
  reefWreckage: Object.assign({}, REEF_BASE, { goal: { type: "beach", far: "sea" },
    title: "Floating Wreckage", hint: "", winLine: "", noCaptain: true, seed: 41,
    intro: "",
    lanes: [
      { row: 1, type: "water", kind: "barrels", dir: -1, speed: 0.34, len: 32, count: 4, spacing: 72, offset: 10 },   // was a crab sandbar: now floating barrels
      { row: 2, type: "water", kind: "plank", dir: 1, speed: 0.3, len: 60, count: 3, spacing: 120, offset: 30 },
      { row: 3, type: "water", kind: "crates", dir: -1, speed: 0.36, len: 32, count: 4, spacing: 84, offset: 10 },
      { row: 4, type: "water", kind: "plank", dir: 1, speed: 0.28, len: 64, count: 3, spacing: 128, offset: 60 },
      { row: 5, type: "water", kind: "barrels", dir: -1, speed: 0.34, len: 32, count: 4, spacing: 72, offset: 40 },   // was a sandbar: now floating barrels
      { row: 6, type: "water", kind: "seaturtle", dir: 1, speed: 0.34, len: 34, count: 3, spacing: 92, offset: 20, dive: { items: [0, 2], period: 340, warn: 70, under: 80, phase: [0, 170] } },   // Joe 2026-12-02 pm: level 1 is all sea: wreckage, floating barrels and swimming turtles that dive now and then
      { row: 7, type: "water", kind: "plank", dir: -1, speed: 0.3, len: 64, count: 3, spacing: 112, offset: 20 },   // was a sandbar: now loose wreckage
      { row: 8, type: "water", kind: "seaturtle", dir: -1, speed: 0.32, len: 34, count: 3, spacing: 88, offset: 50, dive: { items: [1], period: 360, warn: 70, under: 70, phase: [90] } },   // was a sandbar: now a swimming turtle row (one of three dives)
      { row: 9, type: "water", kind: "crates", dir: 1, speed: 0.34, len: 32, count: 4, spacing: 84, offset: 20 },
      { row: 10, type: "water", kind: "plank", dir: -1, speed: 0.3, len: 60, count: 3, spacing: 120, offset: 50 },
      { row: 11, type: "water", kind: "barrels", dir: 1, speed: 0.36, len: 32, count: 4, spacing: 80, offset: 0 }
    ],
    coins: [{ row: 6, lane: true, item: 1 }, { row: 8, lane: true, item: 0 }, { row: 10, lane: true, item: 1 }, { row: 3, lane: true, item: 2 }],
    knobs: { speedMul: 1.25, timeLimit: 30, introFrames: 200 }   // speedMul 1.0 -> 1.05
  }),
  // L2: shark waters, all sea (Joe t234u: also in the ocean, with sharks, but it was impossible): no sandbars or crabs; fewer, slower fins and wide platforms.
  reefTideFlats: Object.assign({}, REEF_BASE, { goal: { type: "beach", far: "skull" },
    title: "Shark Waters", hint: "SHARK FINS! KEEP HOPPING!", winLine: "", noCaptain: true, seed: 43,
    lanes: [
      { row: 1, type: "water", kind: "plank", dir: -1, speed: 0.3, len: 64, count: 3, spacing: 108, offset: 20, fins: { dir: 1, speed: 0.32, len: 10, count: 1, spacing: 300, offset: 150 } },   // fins were 0.5 / 0.55 speed
      { row: 2, type: "water", kind: "barrels", dir: 1, speed: 0.34, len: 32, count: 4, spacing: 72, offset: 30 },   // was a tide sandbar
      { row: 3, type: "water", kind: "crates", dir: -1, speed: 0.34, len: 32, count: 4, spacing: 76, offset: 30, fins: { dir: 1, speed: 0.34, len: 10, count: 1, spacing: 300, offset: 40 } },
      { row: 4, type: "water", kind: "seaturtle", dir: 1, speed: 0.3, len: 34, count: 3, spacing: 88, offset: 10 },   // was a tide sandbar
      { row: 5, type: "water", kind: "plank", dir: -1, speed: 0.3, len: 64, count: 3, spacing: 108, offset: 50 },   // was the crab row (6 crabs)
      { row: 6, type: "water", kind: "barrels", dir: 1, speed: 0.34, len: 32, count: 4, spacing: 72, offset: 0 },   // was a tide sandbar
      { row: 7, type: "water", kind: "plank", dir: -1, speed: 0.3, len: 64, count: 3, spacing: 108, offset: 10, fins: { dir: 1, speed: 0.3, len: 10, count: 1, spacing: 300, offset: 220 } },
      { row: 8, type: "water", kind: "seaturtle", dir: 1, speed: 0.3, len: 34, count: 3, spacing: 88, offset: 40 },   // was a tide sandbar
      { row: 9, type: "water", kind: "crates", dir: -1, speed: 0.34, len: 32, count: 4, spacing: 76, offset: 40, fins: { dir: 1, speed: 0.34, len: 10, count: 1, spacing: 300, offset: 90 } },
      { row: 10, type: "water", kind: "plank", dir: 1, speed: 0.3, len: 64, count: 3, spacing: 108, offset: 60 },   // was the 2-crab row
      { row: 11, type: "water", kind: "plank", dir: -1, speed: 0.3, len: 64, count: 3, spacing: 112, offset: 40 }
    ],
    coins: [{ row: 2, lane: true, item: 1 }, { row: 5, lane: true, item: 1 }, { row: 8, lane: true, item: 0 }, { row: 10, lane: true, item: 1 }],
    knobs: { speedMul: 1.3, timeLimit: 30 }   // speedMul 1.35 -> 1.3
  }),
  // L3: the wreckage field. Broken hull pieces tilt and bubble, then sink; pink jellyfish drift through the water.
  reefWreckField: Object.assign({}, REEF_BASE, { goal: { type: "beach", far: "bars" },
    title: "Wreckage Field", hint: "BUBBLES = SINKING! MIND THE JELLIES!", winLine: "", noCaptain: true, seed: 47,
    lanes: [
      { row: 1, type: "sand", kind: "crab", dir: 1, speed: 0.5, len: 13, count: 6, spacing: 42, offset: 50 },   // Joe t234u: top-row crabs now go the opposite way (dir 1) from the crates below (row 2, dir -1); Joe 2026-12-02: the row before the beach had no hazard; later: last crab row doubled (3 -> 6)
      { row: 2, type: "water", kind: "crates", dir: -1, speed: 0.4, len: 32, count: 4, spacing: 72, offset: 10 },
      { row: 3, type: "water", kind: "wreck", dir: 1, speed: 0.34, len: 48, count: 3, spacing: 104, offset: 20, dive: { items: [0, 2], period: 340, warn: 70, under: 80, phase: [0, 170] } },
      { row: 4, type: "water", kind: "plank", dir: -1, speed: 0.32, len: 60, count: 3, spacing: 104, offset: 40, fins: { kind: "jelly", dir: 1, speed: 0.25, len: 10, count: 1, spacing: 260, offset: 60 } },
      { row: 5, type: "sand", kind: "crab", dir: 1, speed: 0.48, len: 13, count: 3, spacing: 84, offset: 30 },
      { row: 6, type: "water", kind: "wreck", dir: -1, speed: 0.34, len: 48, count: 3, spacing: 104, offset: 60, dive: { items: [1], period: 320, warn: 70, under: 80, phase: [100] } },
      { row: 7, type: "water", kind: "crates", dir: 1, speed: 0.42, len: 32, count: 4, spacing: 72, offset: 50, fins: { kind: "jelly", dir: -1, speed: 0.22, len: 10, count: 1, spacing: 280, offset: 150 } },
      { row: 8, type: "water", kind: "wreck", dir: 1, speed: 0.3, len: 48, count: 3, spacing: 104, offset: 0, dive: { items: [0, 2], period: 300, warn: 60, under: 80, phase: [80, 230] } },
      { row: 9, type: "sand" },
      { row: 10, type: "water", kind: "plank", dir: -1, speed: 0.34, len: 60, count: 3, spacing: 104, offset: 20, fins: { kind: "jelly", dir: 1, speed: 0.2, len: 10, count: 1, spacing: 260, offset: 10 } },
      { row: 11, type: "water", kind: "wreck", dir: 1, speed: 0.3, len: 48, count: 3, spacing: 104, offset: 30, dive: { items: [1], period: 360, warn: 70, under: 80, phase: [0] } }
    ],
    coins: [{ row: 9, x: 40 }, { row: 1, x: 184 }, { row: 5, x: 24 }, { row: 6, lane: true, item: 0 }],
    knobs: { speedMul: 1.4, timeLimit: 30 }   // speedMul 1.2 -> 1.25
  }),
  // L4: the surf zone. Big waves foam up, then sweep a whole lane; ride the sea turtles in to Skull Island's beach.
  reefSurf: Object.assign({}, REEF_BASE, {
    title: "The Surf Zone", hint: "FOAM = BIG WAVE!", winLine: "SKULL ISLAND!", capLine: "", rexWinLine: "", bootPrints: true, seed: 53, captain: { x: 112, dy: 12 },
    lanes: [
      { row: 1, type: "sand", kind: "crab", dir: 1, speed: 0.45, len: 13, count: 4, spacing: 56, offset: 30, wave: { period: 330, warn: 80, dur: 36, phase: 250 } },   // + crabs (the wave alone left the row empty most of the time); Joe 2026-12-02 last crab row doubled (2 -> 4)
      { row: 2, type: "water", kind: "seaturtle", dir: -1, speed: 0.34, len: 34, count: 3, spacing: 88, offset: 20 },
      { row: 3, type: "water", kind: "plank", dir: 1, speed: 0.36, len: 60, count: 3, spacing: 104, offset: 40, wave: { period: 360, warn: 80, dur: 36, phase: 60 } },
      { row: 4, type: "sand", kind: "crab", dir: -1, speed: 0.5, len: 13, count: 3, spacing: 84, offset: 10 },
      { row: 5, type: "water", kind: "seaturtle", dir: 1, speed: 0.32, len: 34, count: 3, spacing: 88, offset: 30 },
      { row: 6, type: "sand", wave: { period: 300, warn: 75, dur: 36, phase: 150 } },
      { row: 7, type: "water", kind: "crates", dir: -1, speed: 0.4, len: 32, count: 4, spacing: 72, offset: 20, wave: { period: 380, warn: 80, dur: 36, phase: 300 } },
      { row: 8, type: "water", kind: "seaturtle", dir: 1, speed: 0.34, len: 34, count: 3, spacing: 88, offset: 60 },
      { row: 9, type: "sand" },
      { row: 10, type: "water", kind: "plank", dir: -1, speed: 0.34, len: 60, count: 3, spacing: 104, offset: 30, wave: { period: 340, warn: 80, dur: 36, phase: 0 } },
      { row: 11, type: "water", kind: "seaturtle", dir: 1, speed: 0.3, len: 34, count: 3, spacing: 88, offset: 10 }
    ],
    coins: [{ row: 9, x: 184 }, { row: 6, x: 40 }, { row: 1, x: 120 }, { row: 8, lane: true, item: 1 }],
    knobs: { speedMul: 1.45, timeLimit: 30 }   // speedMul 1.25 -> 1.3
  })
});
const REEF_BY_LEVEL = ["reefWreckage", "reefTideFlats", "reefWreckField", "reefSurf"];
// ---- Landmark 10: Shark Lagoon. Pete rows off with the rubies: hop across the bright lagoon on rocks, lily pads, logs, dolphins and turtles ----
const CROSSING_SKIN_LAGOON = Object.assign({}, CROSSING_SKIN_HARBOR, { sky: "#8fdcf4", skyLow: "#bdeaf2", water: "#1cb5bf", water2: "#19a8b3", waterHi: "#6fe0e2", foam: "#e8fbff",
  hill: "#3f9b4a", rock: "#a9a598", rockDark: "#4f4b44", rockLight: "#c9c5b8", leaf: "#2f9e44", leafDark: "#1f7a34", root: "#6b4a2a",
  mud: "#7a5a36", mudHi: "#9c7a4e", mudDark: "#5a4026", wall: "#137a86", sand: "#ecd9a0", sandDark: "#c4a868", sandWet: "#b9a16f" });
const LAGOON_BASE = { skin: CROSSING_SKIN_LAGOON, goal: { type: "mangrove" }, ground: "roots", top: 40, rows: 13, start: { col: 7, row: 12 }, captain: { x: 186, dy: 12 }, noCaptain: true, farBoat: true };
Object.assign(CROSSING_LAYOUTS, {
  // L1: mangrove roots and lily pads. Slow shark fins (a splash, never a bite) and still rocks to hop.
  lagoonRoots: Object.assign({}, LAGOON_BASE, {
    title: "Mangrove Roots", hint: "HOP THE ROCKS! MIND THE FINS!", winLine: "", seed: 61,
    intro: "",
    lanes: [
      { row: 1, type: "water", kind: "lily", dir: 1, speed: 0.3, len: 30, count: 4, spacing: 64, offset: 10, fins: { kind: "shark", dir: -1, speed: 0.3, len: 10, count: 1, spacing: 300, offset: 30 } },
      { row: 2, type: "water", kind: "rock", dir: 1, speed: 0, len: 22, count: 5, spacing: 48, offset: 30, fins: { kind: "crab", dir: 1, speed: 0.35, len: 13, count: 1, spacing: 300, offset: 80 } },
      { row: 3, type: "water", kind: "log", dir: -1, speed: 0.3, len: 60, count: 3, spacing: 104, offset: 20, fins: { kind: "shark", dir: 1, speed: 0.25, len: 10, count: 1, spacing: 300, offset: 100 } },
      { row: 4, type: "roots" },
      { row: 5, type: "water", kind: "rock", dir: 1, speed: 0, len: 22, count: 5, spacing: 48, offset: 14, fins: { kind: "crab", dir: -1, speed: 0.35, len: 13, count: 1, spacing: 300, offset: 200 } },
      { row: 6, type: "water", kind: "lily", dir: -1, speed: 0.32, len: 30, count: 4, spacing: 64, offset: 30, fins: { kind: "shark", dir: 1, speed: 0.32, len: 10, count: 1, spacing: 300, offset: 120 } },
      { row: 7, type: "water", kind: "rock", dir: 1, speed: 0, len: 22, count: 5, spacing: 48, offset: 38 },
      { row: 8, type: "roots" },
      { row: 9, type: "water", kind: "log", dir: 1, speed: 0.28, len: 64, count: 3, spacing: 112, offset: 40, fins: { kind: "shark", dir: -1, speed: 0.22, len: 10, count: 1, spacing: 300, offset: 200 } },
      { row: 10, type: "water", kind: "rock", dir: 1, speed: 0, len: 22, count: 5, spacing: 48, offset: 22, fins: { kind: "crab", dir: 1, speed: 0.35, len: 13, count: 1, spacing: 300, offset: 10 } },
      { row: 11, type: "water", kind: "lily", dir: 1, speed: 0.28, len: 30, count: 4, spacing: 64, offset: 0 }
    ],
    coins: [{ row: 8, x: 40 }, { row: 4, x: 184 }, { row: 6, lane: true, item: 1 }, { row: 2, lane: true, item: 3 }],
    knobs: { speedMul: 1.3, timeLimit: 30, introFrames: 200 }
  }),
  // L2: the mangrove channel. Log gators (ride the back, the head end snaps) and dolphins that leap in arcs, carrying Rex with them.
  lagoonChannel: Object.assign({}, LAGOON_BASE, {
    title: "Channel Crossing", hint: "", winLine: "", seed: 67,
    lanes: [
      { row: 1, type: "water", kind: "dolphin", dir: -1, speed: 0.5, len: 32, count: 3, spacing: 88, offset: 20, leap: { period: 210, dur: 50, stagger: 70 } },
      { row: 2, type: "water", kind: "log", dir: 1, speed: 0.32, len: 64, count: 3, spacing: 112, offset: 30, gators: [0, 1, 2] },
      { row: 3, type: "water", kind: "lily", dir: -1, speed: 0.32, len: 30, count: 4, spacing: 64, offset: 40, fins: { kind: "shark", dir: 1, speed: 0.3, len: 10, count: 1, spacing: 300, offset: 60 } },
      { row: 4, type: "roots" },
      { row: 5, type: "water", kind: "dolphin", dir: 1, speed: 0.55, len: 32, count: 3, spacing: 88, offset: 10, leap: { period: 190, dur: 46, stagger: 60 } },
      { row: 6, type: "water", kind: "log", dir: -1, speed: 0.34, len: 64, count: 3, spacing: 112, offset: 50, gators: [1, 2] },
      { row: 7, type: "water", kind: "rock", dir: 1, speed: 0, len: 22, count: 5, spacing: 48, offset: 26, fins: { kind: "crab", dir: -1, speed: 0.45, len: 13, count: 2, spacing: 150, offset: 40 } },
      { row: 8, type: "roots" },
      { row: 9, type: "water", kind: "log", dir: 1, speed: 0.3, len: 64, count: 3, spacing: 112, offset: 10, gators: [0, 1, 2] },
      { row: 10, type: "water", kind: "dolphin", dir: -1, speed: 0.48, len: 32, count: 3, spacing: 88, offset: 40, leap: { period: 220, dur: 50, stagger: 80 } },
      { row: 11, type: "water", kind: "lily", dir: 1, speed: 0.3, len: 30, count: 4, spacing: 64, offset: 20, fins: { kind: "shark", dir: -1, speed: 0.38, len: 10, count: 1, spacing: 300, offset: 60 } }
    ],
    coins: [{ row: 8, x: 184 }, { row: 4, x: 40 }, { row: 5, lane: true, item: 1 }, { row: 7, lane: true, item: 2 }],
    knobs: { speedMul: 1.4, timeLimit: 30 }
  }),
  // Joe 2026-12-02 t254: LM10 reordered. Play order is Open Lagoon, Gator Channel, Sandbar Shallows, Catch Pete (see LAGOON_BY_LEVEL);
  // Mangrove Roots and Mangrove Channel above are no longer played. Whirlpools are now a fixed dark eye in their lane (core = deadly
  // half-width, drawn over whatever floats by); the old sideways pull is gone because it slid Rex off his lily with no visible cause.
  // L1: the open lagoon. Whirlpools, diving turtles, a gator log and dolphins.
  lagoonOpen: Object.assign({}, LAGOON_BASE, {
    title: "Open Lagoon", hint: "DODGE THE WHIRLPOOLS!", winLine: "", seed: 71,
    intro: "",
    lanes: [
      { row: 1, type: "water", kind: "turtles", dir: 1, speed: 0.38, len: 54, count: 3, spacing: 112, offset: 3, dive: { items: [0, 2], period: 250, warn: 50, under: 70, phase: [0, 125] } },
      { row: 2, type: "water", kind: "lily", dir: -1, speed: 0.34, len: 38, count: 4, spacing: 64, offset: 19, whirl: [{ x: 112, core: 7 }] },
      { row: 3, type: "water", kind: "dolphin", dir: 1, speed: 0.5, len: 38, count: 3, spacing: 96, offset: 35, leap: { period: 200, dur: 48, stagger: 66 } },
      { row: 4, type: "water", kind: "log", dir: -1, speed: 0.34, len: 70, count: 3, spacing: 112, offset: 51, whirl: [{ x: 60, core: 7 }], fins: { kind: "shark", dir: 1, speed: 0.32, len: 10, count: 1, spacing: 300, offset: 160 } },
      { row: 5, type: "water", kind: "turtles", dir: 1, speed: 0.38, len: 54, count: 3, spacing: 112, offset: 35, dive: { items: [1], period: 240, warn: 50, under: 70, phase: [60] } },   // Joe 2026-12-04 t342u: was dir -1 (the second turtle row up from the start now drifts right)
      { row: 6, type: "roots" },
      { row: 7, type: "water", kind: "lily", dir: 1, speed: 0.34, len: 38, count: 4, spacing: 64, offset: 3, whirl: [{ x: 160, core: 7 }], fins: { kind: "shark", dir: -1, speed: 0.4, len: 10, count: 1, spacing: 300, offset: 100 } },
      { row: 8, type: "water", kind: "turtles", dir: 1, speed: 0.4, len: 54, count: 3, spacing: 112, offset: 67, dive: { items: [0, 2], period: 230, warn: 50, under: 66, phase: [40, 155] } },
      { row: 9, type: "water", kind: "log", dir: -1, speed: 0.32, len: 70, count: 3, spacing: 112, offset: 19, gators: [0, 1, 2] },
      { row: 10, type: "water", kind: "dolphin", dir: 1, speed: 0.5, len: 38, count: 3, spacing: 96, offset: 67, leap: { period: 210, dur: 50, stagger: 70 } },
      { row: 11, type: "water", kind: "rock", dir: 1, speed: 0, len: 22, count: 5, spacing: 48, offset: 35, fins: { kind: "crab", dir: 1, speed: 0.55, len: 13, count: 3, spacing: 100, offset: 15 } }
    ],
    coins: [{ row: 6, x: 40 }, { row: 6, x: 184 }, { row: 7, lane: true, item: 2 }, { row: 11, lane: true, item: 4 }],
    knobs: { speedMul: 1.5, timeLimit: 32, introFrames: 200 }
  }),
  // L2: the old Catch Pete lanes, but the far side is the mangrove bank (Pete is still the little boat in the distance).
  lagoonWake: Object.assign({}, LAGOON_BASE, {
    title: "Gator Channel", hint: "GATOR HEADS SNAP! DODGE WHIRLPOOLS!", winLine: "", seed: 79,
    lanes: [
      { row: 1, type: "water", kind: "rock", dir: 1, speed: 0, len: 22, count: 5, spacing: 48, offset: 35, fins: { kind: "shark", dir: -1, speed: 0.34, len: 10, count: 1, spacing: 300, offset: 41 } },
      { row: 2, type: "water", kind: "dolphin", dir: -1, speed: 0.52, len: 38, count: 3, spacing: 96, offset: 3, leap: { period: 200, dur: 48, stagger: 66 } },
      { row: 3, type: "water", kind: "log", dir: 1, speed: 0.34, len: 70, count: 3, spacing: 112, offset: 35, gators: [0, 1, 2] },
      { row: 4, type: "roots" },
      { row: 5, type: "water", kind: "turtles", dir: -1, speed: 0.4, len: 54, count: 3, spacing: 112, offset: 19, dive: { items: [0, 2], period: 240, warn: 50, under: 70, phase: [0, 120] } },
      { row: 6, type: "water", kind: "lily", dir: 1, speed: 0.36, len: 38, count: 4, spacing: 64, offset: 35, whirl: [{ x: 96, core: 7 }] },
      { row: 7, type: "water", kind: "log", dir: -1, speed: 0.34, len: 70, count: 3, spacing: 112, offset: 67, gators: [0, 1, 2], fins: { kind: "shark", dir: 1, speed: 0.34, len: 10, count: 1, spacing: 300, offset: 120 } },
      { row: 8, type: "roots" },
      { row: 9, type: "water", kind: "dolphin", dir: 1, speed: 0.5, len: 38, count: 3, spacing: 96, offset: 51, leap: { period: 220, dur: 50, stagger: 74 } },
      { row: 10, type: "water", kind: "lily", dir: -1, speed: 0.34, len: 38, count: 4, spacing: 64, offset: 3, whirl: [{ x: 150, core: 7 }], fins: { kind: "shark", dir: 1, speed: 0.45, len: 10, count: 1, spacing: 300, offset: 150 } },
      { row: 11, type: "water", kind: "rock", dir: 1, speed: 0, len: 22, count: 5, spacing: 48, offset: 19, fins: { kind: "crab", dir: -1, speed: 0.7, len: 13, count: 3, spacing: 100, offset: 61 } }
    ],
    coins: [{ row: 8, x: 40 }, { row: 4, x: 184 }, { row: 1, lane: true, item: 2 }, { row: 9, lane: true, item: 1 }],
    knobs: { speedMul: 1.6, timeLimit: 34 }
  }),
  // L3: sandbar shallows. LM5's disappearing sandbars come to the lagoon, dolphins leap far more often, whirlpools and sharks.
  lagoonShallows: Object.assign({}, LAGOON_BASE, {
    title: "Sandbar Shallows", hint: "SANDBARS SINK! DOLPHINS LEAP!", winLine: "", seed: 83,
    lanes: [
      { row: 1, type: "water", kind: "lily", dir: 1, speed: 0.36, len: 38, count: 4, spacing: 64, offset: 3, fins: { kind: "shark", dir: -1, speed: 0.4, len: 10, count: 1, spacing: 300, offset: 60 } },
      { row: 2, type: "tide", spans: [[-2, 50], [78, 146], [174, 226]], tide: { period: 300, warn: 70, wet: 80, phase: 0 } },
      { row: 3, type: "water", kind: "dolphin", dir: -1, speed: 0.55, len: 38, count: 3, spacing: 96, offset: 19, leap: { period: 140, dur: 48, stagger: 50 } },
      { row: 4, type: "water", kind: "log", dir: 1, speed: 0.36, len: 70, count: 3, spacing: 112, offset: 35, gators: [0, 2], whirl: [{ x: 150, core: 7 }] },
      { row: 5, type: "tide", spans: [[14, 98], [126, 210]], tide: { period: 320, warn: 70, wet: 90, phase: 160 } },
      { row: 6, type: "water", kind: "turtles", dir: -1, speed: 0.4, len: 54, count: 3, spacing: 112, offset: 19, dive: { items: [0, 2], period: 230, warn: 50, under: 70, phase: [0, 115] } },
      { row: 7, type: "water", kind: "dolphin", dir: 1, speed: 0.55, len: 38, count: 3, spacing: 96, offset: 35, leap: { period: 130, dur: 46, stagger: 44 } },
      { row: 8, type: "tide", spans: [[-2, 66], [110, 178]], tide: { period: 300, warn: 70, wet: 80, phase: 80 } },
      { row: 9, type: "water", kind: "lily", dir: -1, speed: 0.36, len: 38, count: 4, spacing: 64, offset: 35, whirl: [{ x: 70, core: 7 }], fins: { kind: "shark", dir: 1, speed: 0.42, len: 10, count: 1, spacing: 300, offset: 150 } },
      { row: 10, type: "water", kind: "log", dir: 1, speed: 0.34, len: 70, count: 3, spacing: 112, offset: 67, gators: [1] },
      { row: 11, type: "water", kind: "rock", dir: 1, speed: 0, len: 22, count: 5, spacing: 48, offset: 19, fins: { kind: "crab", dir: -1, speed: 0.6, len: 13, count: 3, spacing: 100, offset: 23 } }
    ],
    coins: [{ row: 2, x: 30 }, { row: 8, x: 140 }, { row: 3, lane: true, item: 1 }, { row: 6, lane: true, item: 1 }],
    knobs: { speedMul: 1.65, timeLimit: 36 }
  }),
  // L4: catch Pete. Surf crashes across lanes, sandbars sink, dolphins leap constantly, gators, whirlpools, sharks; the last lane is
  // Pete's rowboat rocking back and forth: land in it to start the Rowboat Duel.
  lagoonCatchPete: Object.assign({}, LAGOON_BASE, {
    title: "Catch Pete", hint: "JUMP INTO PETE'S ROWBOAT!", winLine: "", capLine: "AVAST! SWORDS UP!", rexWinLine: "GIVE BACK THE RUBIES!", seed: 89,
    noCaptain: false, farBoat: false, goal: { type: "rowboat", boat: { len: 56, x1: 12, x2: 152, period: 420 } },
    lanes: [
      { row: 1, type: "water", kind: "rock", dir: 1, speed: 0, len: 22, count: 5, spacing: 48, offset: 35, fins: { kind: "shark", dir: -1, speed: 0.4, len: 10, count: 1, spacing: 300, offset: 41 }, wave: { period: 340, warn: 80, dur: 36, phase: 200 } },
      { row: 2, type: "water", kind: "dolphin", dir: -1, speed: 0.55, len: 38, count: 3, spacing: 96, offset: 3, leap: { period: 120, dur: 46, stagger: 40 } },
      { row: 3, type: "water", kind: "log", dir: 1, speed: 0.36, len: 70, count: 3, spacing: 112, offset: 35, gators: [0, 1, 2] },   // Joe 2026-12-15 t551u: no surf on the gator rows (was wave period 360)
      { row: 4, type: "tide", spans: [[-2, 66], [94, 162], [190, 226]], tide: { period: 300, warn: 70, wet: 80, phase: 0 } },
      { row: 5, type: "water", kind: "turtles", dir: -1, speed: 0.42, len: 54, count: 3, spacing: 112, offset: 19, dive: { items: [0, 2], period: 220, warn: 50, under: 70, phase: [0, 110] } },
      { row: 6, type: "water", kind: "lily", dir: 1, speed: 0.38, len: 38, count: 4, spacing: 64, offset: 35, whirl: [{ x: 24, core: 7 }], fins: { kind: "shark", dir: -1, speed: 0.42, len: 10, count: 1, spacing: 300, offset: 200 } },   // Joe 2026-12-15 t552u: 2nd whirlpool moved out to the left edge (was x 96)
      { row: 7, type: "water", kind: "log", dir: -1, speed: 0.36, len: 70, count: 3, spacing: 112, offset: 67, gators: [0, 1, 2] },   // Joe 2026-12-15 t551u: no surf on the gator rows (was wave period 380)
      { row: 8, type: "tide", spans: [[14, 98], [126, 210]], tide: { period: 320, warn: 70, wet: 90, phase: 160 } },
      { row: 9, type: "water", kind: "dolphin", dir: 1, speed: 0.55, len: 38, count: 3, spacing: 96, offset: 51, leap: { period: 140, dur: 46, stagger: 40 } },   // Joe 2026-12-04 t349u: dolphins leap every 140 (was 120), like Level 39's
      { row: 10, type: "water", kind: "lily", dir: -1, speed: 0.36, len: 38, count: 4, spacing: 64, offset: 3, whirl: [{ x: 150, core: 7 }], fins: { kind: "shark", dir: 1, speed: 0.48, len: 10, count: 1, spacing: 300, offset: 150 }, wave: { period: 520, warn: 80, dur: 36, phase: 0 } },   // t349u: surf here every 520 (was 340) - with the dolphins above, it trapped Rex right at the start
      { row: 11, type: "water", kind: "rock", dir: 1, speed: 0, len: 22, count: 5, spacing: 48, offset: 19, fins: { kind: "crab", dir: -1, speed: 0.7, len: 13, count: 3, spacing: 100, offset: 61 } }
    ],
    coins: [{ row: 4, x: 120 }, { row: 8, x: 40 }, { row: 1, lane: true, item: 2 }, { row: 9, lane: true, item: 1 }],
    knobs: { speedMul: 1.7, timeLimit: 38, winFrames: 300 }
  })
});
const LAGOON_BY_LEVEL = ["lagoonOpen", "lagoonWake", "lagoonShallows", "lagoonCatchPete"];   // Joe 2026-12-02 t254 (was Roots, Channel, Open, Catch Pete)
/*CROSSING-END*/
