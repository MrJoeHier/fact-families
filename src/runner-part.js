/*RUNNER-START*/
/* Runner arcade engine (Pitfall style). A short run across several screens: jump rolling barrels (they hop crates and holes),
   jump small holes, swing on ropes over big gaps (Rex grabs the rope by jumping into it; JUMP lets go), beat the timer.
   Trapdoor hatches (holes with trap: { period, open, phase }) shut and open on a timer; they rattle before they drop open.
   Rope rules: a JUMP press counts for 8 frames only (a press right as Rex grabs still lets go, an old one can't linger);
   after letting go Rex can't re-grab that same rope until he lands, so a rope swinging back can never catch him again.
   Falling through a hole = "OOPS!" and a life. Screens, coins, skin and knobs are data (RUNNER_LAYOUTS).
   Skull Island (skin.jungle) adds: a jungle path instead of a deck (scenes jungle / river / bridge / ruins), vines instead of ropes,
     quick[] quicksand patches (Rex wades slowly and jumps lower; never a life), floats[] logs drifting back and forth over a river hole,
     bridges[] swaying rope bridges over a gap (gaps[] = missing planks), monkeys[] that drop coconuts (barrels.kind "coconut"),
     barrels.kind "log" (rolling logs) and "boar" (a wild boar charges in from the right after a "!" warning),
     goal { x } = the end of the trail on the last screen (no Pete), capExit "climbUp" = Pete climbs Skull Rock at the end. */
const RunnerEngine = (() => {
  const { W, H, spr, seeded, clamp, makeGame } = ArcadeKit;
  const DECK = 200, BR = 4.5;
  const DEFAULT_KNOBS = { runSpeed: 1.1, jumpV: -2.6, gravity: 0.16, grabR: 11, releaseVX: 1.55, releaseVY: -2.0, regrabFrames: 18,
    speedMul: 1, barrelGap: 150, barrelJitter: 60, barrelHopV: -2.5, timeLimit: 120, hitR: 3.4, winFrames: 260 };
  const SP = {
    barrel: ["..dddd..", ".dDddDd.", "dcDddDcd", "dcddddcd", "dcddddcd", "dcDddDcd", ".dDddDd.", "..dddd.."],
    barrel2: ["..dddd..", ".dcccdd.", "dDddddDd", "dDddddDd", "dDddddDd", "dDddddDd", ".dcccdd.", "..dddd.."],
    sign: ["YYYYYYYYYY", "Y........Y", "Y..WW....Y", "Y..WWWW..Y", "Y..WW....Y", "Y........Y", "YYYYYYYYYY", "....dd....", "....dd...."]
  };
  // Skull Island backdrop: jungle trees, ferns and vines (or a river with a waterfall, a canopy of rope bridges, or old stone ruins), a dirt path
  function junglePrerender(layout, scr, idx) {
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const c = cv.getContext("2d"), sk = layout.skin, r = seeded(53 + idx * 11);
    const fr = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); }, scene = sk.scene, lastScr = idx === layout.screens.length - 1;
    const bands = sk.sky; for (let i = 0; i < bands.length; i++) fr(0, 13 + Math.floor(i * 100 / bands.length), W, Math.ceil(100 / bands.length) + 1, bands[i]);
    // far jungle: rounded tree crowns in two shades
    for (let x = -8; x < W + 8; x += 14) { const h = 30 + Math.floor(r() * 24); fr(x, DECK - 60 - h, 16, h + 60, sk.far); fr(x + 3, DECK - 64 - h, 10, 4, sk.far); }
    if (scene === "river") {   // a waterfall pouring off a rocky cliff into the river (animated stripes are drawn every frame)
      const wx = 150 - (idx * 37) % 70; fr(wx - 14, 40, 54, DECK - 40, sk.cliff); fr(wx - 14, 40, 54, 3, sk.cliffDark); for (let y = 52; y < DECK; y += 14) fr(wx - 14 + (y % 9), y, 10, 2, sk.cliffDark);
      fr(wx, 44, 26, DECK - 44, sk.fall); fr(wx + 4, 44, 2, DECK - 44, sk.fallHi);
    }
    if (scene === "bridge") {   // high in the treetops: tall trunks and a misty valley far below
      fr(0, 150, W, DECK - 150, sk.mist); for (let x = 0; x < W; x += 9) fr(x, 160 + (x * 7) % 12, 7, 6, sk.far);
    }
    if (scene === "ruins") {   // old mossy stone walls and steps
      for (let x = 0; x < W; x += 30) { const h = 30 + ((x * 13 + idx * 7) % 40); fr(x + 2, DECK - h, 26, h, sk.stone); for (let y = DECK - h; y < DECK; y += 8) fr(x + 2, y, 26, 1, sk.stoneDark); fr(x + 2 + ((x >> 1) % 13), DECK - h, 8, 3, sk.moss); }
    }
    // big trunks with hanging vines + leafy crowns
    const trunks = (scene === "bridge" ? [12, 206] : [[30, 170], [60, 196], [20, 120]][idx % 3]).concat((scr.monkeys || []).map(m => m.x + 16));
    trunks.forEach(tx => { fr(tx, 13, 12, DECK - 13, sk.trunk); fr(tx, 13, 3, DECK - 13, sk.trunkDark); for (let y = 30; y < DECK; y += 23) fr(tx + 4, y, 5, 2, sk.trunkDark);
      for (let k = 0; k < 7; k++) fr(tx - 18 + k * 7, 13 + (k & 1) * 4, 12, 14, k & 1 ? sk.leaf : sk.leafDark);
      for (let v = 0; v < 3; v++) { const vx = tx - 10 + v * 13, len = 30 + ((vx * 7) % 40); for (let y = 24; y < 24 + len; y += 2) fr(vx + Math.round(Math.sin(y / 9) * 1.5), y, 1, 2, sk.vine); fr(vx - 1, 24 + len, 3, 2, sk.leaf); } });
    if (lastScr && layout.skullRock) {   // giant Skull Rock at the end of the trail: grey stone skull with dark eye caves, vines up its side
      const sx = 120; fr(sx, 40, 104, DECK - 40, sk.rock); fr(sx + 8, 30, 88, 12, sk.rock); fr(sx + 20, 24, 64, 8, sk.rock);
      fr(sx + 22, 60, 22, 20, sk.rockDark); fr(sx + 60, 60, 22, 20, sk.rockDark); fr(sx + 46, 88, 12, 12, sk.rockDark);
      for (let k = 0; k < 6; k++) fr(sx + 26 + k * 9, 116, 6, 10, sk.rockLight); fr(sx + 24, 114, 56, 2, sk.rockDark);
      for (let y = 40; y < DECK; y += 2) fr(sx + 92 + Math.round(Math.sin(y / 11) * 2), y, 2, 2, sk.vine);
      fr(sx, 40, 2, DECK - 40, sk.rockDark);
    }
    // ferns along the trail
    for (let x = 4; x < W; x += 19 + Math.floor(r() * 10)) { const col = r() < 0.5 ? sk.leaf : sk.leafDark; for (let k = 0; k < 5; k++) fr(x + k * 2 - 4, DECK - 3 - Math.abs(k - 2) * 3 - 3, 2, 6, col); }
    // the dirt trail (or a plank walkway between the treetops)
    if (scene === "bridge") { fr(0, DECK, W, 10, sk.plank); fr(0, DECK, W, 1, sk.plankTop); c.fillStyle = sk.plankDark; for (let x = 0; x < W; x += 8) c.fillRect(x, DECK + 1, 1, 9); fr(0, DECK + 10, W, H - DECK - 10, sk.mist); fr(0, DECK + 10, W, 2, sk.plankDark); }
    else { fr(0, DECK, W, 10, sk.path); fr(0, DECK, W, 2, sk.grass); c.fillStyle = sk.pathDark; for (let k = 0; k < 40; k++) c.fillRect(Math.floor(r() * W), DECK + 3 + Math.floor(r() * 6), 2, 1);
      fr(0, DECK + 10, W, H - DECK - 10, sk.earth); c.fillStyle = sk.earthDark; for (let y = DECK + 16; y < H; y += 8) for (let x = (y % 16); x < W; x += 22) c.fillRect(x, y, 7, 2); }
    // pirate boot prints along the trail
    if (sk.prints) { c.fillStyle = sk.pathDark; for (let x = 10 + (idx * 5) % 9; x < W - 6; x += 15) { const y = DECK + 3 + ((x >> 3) & 1) * 3; c.fillRect(x, y, 4, 2); c.fillRect(x + 1, y + 2, 2, 1); } }
    // holes: a pit with leaves, the river (water), or a deep gap in the canopy
    (scr.holes || []).forEach(h => {
      if (scene === "river") { fr(h.x1, DECK + 2, h.x2 - h.x1, H - DECK - 2, sk.water); fr(h.x1, DECK + 2, h.x2 - h.x1, 1, sk.waterHi); for (let x = h.x1 + 3; x < h.x2 - 3; x += 11) fr(x, DECK + 8 + (x % 5), 5, 1, sk.waterHi); }
      else if (scene === "bridge") { fr(h.x1, DECK, h.x2 - h.x1, H - DECK, sk.mist); fr(h.x1, DECK + 20, h.x2 - h.x1, H - DECK - 20, sk.far); fr(h.x1, DECK + 34, h.x2 - h.x1, 3, sk.water); }
      else { fr(h.x1, DECK, h.x2 - h.x1, H - DECK, sk.pit); for (let x = h.x1 + 2; x < h.x2 - 2; x += 6) fr(x, H - 10 - (x % 4), 4, 3, sk.leafDark); }
      fr(h.x1, DECK, 1, 12, sk.earthDark); fr(h.x2 - 1, DECK, 1, 12, sk.earthDark);
    });
    // obstacles: stepping stones in the river, fallen logs on the trail, stone blocks in the ruins
    (scr.crates || []).forEach(k => { const y = DECK - k.h;
      if (scene === "river") { fr(k.x, y, k.w, k.h + 4, sk.stone); fr(k.x + 1, y, k.w - 2, 1, sk.rockLight); fr(k.x, y + k.h + 3, k.w, 1, sk.stoneDark); }
      else if (scene === "ruins") { fr(k.x, y, k.w, k.h, sk.stone); fr(k.x, y, k.w, 1, sk.rockLight); fr(k.x, y + Math.floor(k.h / 2), k.w, 1, sk.stoneDark); fr(k.x, y, 3, 2, sk.moss); }
      else { fr(k.x, y + 1, k.w, k.h - 1, sk.trunk); fr(k.x, y, k.w, 2, sk.trunkLight); fr(k.x, y + k.h - 1, k.w, 1, sk.trunkDark); fr(k.x + k.w - 3, y + 1, 3, k.h - 1, sk.trunkLight); fr(k.x + k.w - 2, y + 3, 1, k.h - 5, sk.trunkDark); }
    });
    // quicksand: a soft, bubbly, darker patch of the trail
    (scr.quick || []).forEach(q => { fr(q.x1, DECK, q.x2 - q.x1, 8, sk.quick); fr(q.x1, DECK, q.x2 - q.x1, 1, sk.quickDark); for (let x = q.x1 + 3; x < q.x2 - 3; x += 7) fr(x, DECK + 3 + (x % 3), 3, 1, sk.quickDark); });
    // monkeys' branches
    (scr.monkeys || []).forEach(m => { fr(m.x - 22, m.y + 10, 40, 3, sk.trunk); fr(m.x - 22, m.y + 12, 40, 1, sk.trunkDark); });
    if (lastScr && scr.goal) { fr(scr.goal.x + 4, DECK - 24, 2, 24, sk.trunkDark); fr(scr.goal.x - 6, DECK - 26, 20, 9, sk.sign); fr(scr.goal.x - 5, DECK - 25, 18, 7, sk.signFace); fr(scr.goal.x + 7, DECK - 23, 4, 3, sk.trunkDark); fr(scr.goal.x - 1, DECK - 22, 8, 1, sk.trunkDark); }
    return cv;
  }
  function prerender(layout, scr, idx) {
    if (layout.skin.jungle) return junglePrerender(layout, scr, idx);
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const c = cv.getContext("2d"), sk = layout.skin, r = seeded(31 + idx * 7);
    const bands = sk.sky; for (let i = 0; i < bands.length; i++) { c.fillStyle = bands[i]; c.fillRect(0, 13 + Math.floor(i * 120 / bands.length), W, Math.ceil(120 / bands.length) + 1); }
    c.fillStyle = sk.sea; c.fillRect(0, 133, W, DECK - 133); c.fillStyle = sk.seaLight; for (let i = 0; i < 26; i++) c.fillRect(Math.floor(r() * W), 136 + Math.floor(r() * 34), 5, 1);
    const scene = sk.scene || "", lastScr = idx === layout.screens.length - 1, fr = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
    if (sk.gulls) { c.fillStyle = "#fff"; for (let i = 0; i < 3; i++) { const gx = 30 + Math.floor(r() * 170), gy = 24 + Math.floor(r() * 40); c.fillRect(gx, gy, 3, 1); c.fillRect(gx + 4, gy, 3, 1); c.fillRect(gx + 3, gy + 1, 1, 1); } }
    // masts, sails and rigging (positions vary by screen); each ship section has its own backdrop (stern, main mast, cargo, bow)
    const masts = scene === "mast" ? [[100 + (idx % 2) * 24, 1.5]] : scene === "stern" ? (idx === 0 ? [[190, 0.7]] : [[60 + idx * 50, 0.8]]) : scene === "bow" ? [[50 + idx * 30, 0.9]] : [[40 + idx * 37 % 60, 1], [150 + idx * 23 % 50, 0.8]];
    if (scene === "mast") {   // the big main mast: a thick trunk, two huge sails, a yard, and rope shrouds fanning down to the rail
      const mx = masts[0][0]; fr(mx - 3, 13, 10, DECK - 13, sk.mast); fr(mx - 3, 13, 2, DECK - 13, sk.mastDark || "#3d2714");
      fr(mx - 56, 22, 118, 4, sk.mast); fr(mx - 50, 26, 106, 46, sk.sail); fr(mx - 50, 70, 106, 3, sk.sailShade);
      fr(mx - 44, 82, 94, 4, sk.mast); fr(mx - 40, 86, 86, 38, sk.sail); fr(mx - 40, 122, 86, 3, sk.sailShade);
      fr(mx - 8, 14, 22, 6, sk.mastDark || "#3d2714");   // fighting top up high
      c.fillStyle = sk.rope; for (let k = -3; k <= 3; k++) { if (!k) continue; const fx = mx + 2 + k * 26; for (let i = 0; i <= 40; i++) { const t = i / 40; c.fillRect(Math.round(mx + 2 + (fx - mx - 2) * t), Math.round(20 + (174 - 20) * t), 1, 1); } }
      for (let y = 60; y < 176; y += 12) { const t = (y - 20) / 154; c.fillRect(Math.round(mx + 2 - 78 * t), y, Math.round(156 * t), 1); }   // ratlines across the shrouds
    } else masts.forEach(([mx, s]) => {
      c.fillStyle = sk.mast; c.fillRect(mx, 13, 4, DECK - 13);
      c.fillStyle = sk.sail; c.fillRect(mx - 30 * s, 30, 64 * s, 36 * s); c.fillStyle = sk.sailShade; c.fillRect(mx - 30 * s, 30 + 34 * s, 64 * s, 3);
      c.fillStyle = sk.rope; for (let i = 0; i < 9; i++) { c.fillRect(mx - 18 + i * 2, 60 + i * 15, 1, 1); c.fillRect(mx + 22 - i * 2, 60 + i * 15, 1, 1); }
    });
    if (scene === "stern" && idx === 0) {   // the captain's cabin (windows + door + lantern) and the big ship's wheel
      fr(0, 104, 96, DECK - 104, sk.cabin || "#7a4a22"); fr(0, 100, 100, 5, sk.rail); fr(0, 104, 96, 2, sk.railDark);
      for (let x = 8; x < 70; x += 28) { fr(x, 118, 16, 14, sk.cabinWin || "#ffd56a"); fr(x + 7, 118, 2, 14, sk.railDark); fr(x, 124, 16, 2, sk.railDark); fr(x - 1, 117, 18, 1, sk.railDark); }
      fr(72, 150, 16, 26, sk.railDark); fr(74, 152, 12, 24, sk.cabinDoor || "#5a3216"); fr(83, 163, 2, 2, "#f3c65a");
      fr(92, 110, 2, 10, sk.railDark); fr(89, 120, 8, 8, "#ffcf5a"); fr(90, 121, 6, 6, "#fff2b0");   // lantern
      const wx = 150, wy = 150; c.fillStyle = sk.mastDark || "#3d2714"; fr(wx - 2, wy, 4, DECK - wy, sk.mastDark || "#3d2714");
      c.fillStyle = sk.wheel || "#c8904f"; for (let a = 0; a < 64; a++) { const t = a / 64 * Math.PI * 2; c.fillRect(Math.round(wx + Math.cos(t) * 11), Math.round(wy + Math.sin(t) * 11), 2, 2); }
      for (let k = 0; k < 8; k++) { const t = k / 8 * Math.PI * 2; for (let d = 0; d <= 15; d++) c.fillRect(Math.round(wx + Math.cos(t) * d), Math.round(wy + Math.sin(t) * d), 1, 1); }
      fr(wx - 2, wy - 2, 5, 5, sk.mastDark || "#3d2714");
    }
    if (scene === "stern" && idx > 0) { fr(4, 150, 3, 26, sk.railDark); fr(0, 148, 12, 3, sk.rail); }   // stair post down from the quarterdeck
    if (scene === "cargo") {   // stacked cargo behind the rail and a cargo net hanging from a crane boom
      const shade = sk.cargoBack || "#6b4a2a", dark = sk.crateDark;
      [[10, 150, 26, 26], [36, 160, 20, 16], [150, 140, 30, 36], [180, 156, 22, 20], [100 + (idx * 13) % 30, 158, 18, 18]].forEach(([x, y, w, h], k) => {
        if ((k + idx) % 4 === 3) return; fr(x, y, w, h, shade); fr(x, y, w, 1, dark); fr(x, y + h - 1, w, 1, dark); fr(x, y, 1, h, dark); fr(x + w - 1, y, 1, h, dark); fr(x + 2, y + Math.floor(h / 2), w - 4, 1, dark); });
      const bx = 60 + (idx * 41) % 90; fr(bx, 40, 3, 136, sk.mast); fr(bx, 40, 60, 3, sk.mast); fr(bx + 56, 43, 1, 50, sk.rope);
      c.fillStyle = sk.rope; for (let i = 0; i < 6; i++) { fr(bx + 46, 93 + i * 3, 21, 1, sk.rope); fr(bx + 46 + i * 4, 93, 1, 16, sk.rope); }
      fr(bx + 49, 100, 6, 6, "#c0392b"); fr(bx + 57, 98, 6, 8, "#e6c25a");
    }
    if (scene === "bow") {
      if (lastScr) {   // the very front: bowsprit poking out over the sea, a jib sail and a figurehead
        fr(170, 150, 54, 4, sk.mast); c.fillStyle = sk.sail; for (let i = 0; i < 40; i++) c.fillRect(190 - Math.floor(i * 0.9), 60 + i * 2, Math.floor(i * 0.9) + 2, 2);
        c.fillStyle = sk.rope; for (let i = 0; i <= 30; i++) c.fillRect(Math.round(222 - i * 1.1), Math.round(150 - i * 3), 1, 1);
        fr(214, 172, 8, 6, "#f3c65a"); fr(216, 166, 5, 6, "#f3c65a"); fr(217, 167, 2, 2, "#3a2412");   // little golden figurehead
      } else { fr(30 + idx * 40, 166, 18, 10, sk.railDark); fr(33 + idx * 40, 160, 12, 6, sk.mast); fr(37 + idx * 40, 156, 4, 4, sk.railDark); }   // capstan
    }
    // railing
    c.fillStyle = sk.rail; c.fillRect(0, 176, W, 3); for (let x = 4; x < W; x += 16) c.fillRect(x, 176, 3, DECK - 176);
    c.fillStyle = sk.railDark; c.fillRect(0, 179, W, 1);
    // deck planks + hull
    c.fillStyle = sk.plank; c.fillRect(0, DECK, W, 10); c.fillStyle = sk.plankTop; c.fillRect(0, DECK, W, 1); c.fillStyle = sk.plankDark;
    for (let x = (idx * 5) % 12; x < W; x += 12) c.fillRect(x, DECK + 1, 1, 9); c.fillRect(0, DECK + 9, W, 1);
    c.fillStyle = sk.hull; c.fillRect(0, DECK + 10, W, H - DECK - 10); c.fillStyle = sk.hullDark; for (let y = DECK + 18; y < H; y += 9) c.fillRect(0, y, W, 1);
    for (let x = 18; x < W; x += 46) { c.fillStyle = sk.port; c.beginPath(); c.arc(x, DECK + 32, 4, 0, 7); c.fill(); c.fillStyle = sk.portRim; c.fillRect(x - 4, DECK + 32, 8, 1); }
    // holes down into the hold
    (scr.holes || []).forEach(h => {
      if (h.trap) return;   // trapdoors are drawn every frame
      c.fillStyle = sk.hold; c.fillRect(h.x1, DECK, h.x2 - h.x1, H - DECK);
      c.fillStyle = sk.holdCrate; c.fillRect(h.x1 + 3, H - 14, 10, 10); c.fillStyle = sk.plankDark; c.fillRect(h.x1, DECK, 1, H - DECK); c.fillRect(h.x2 - 1, DECK, 1, H - DECK);
    });
    (scr.crates || []).forEach(k => {
      const y = DECK - k.h; c.fillStyle = sk.crate; c.fillRect(k.x, y, k.w, k.h); c.fillStyle = sk.crateDark;
      c.fillRect(k.x, y, k.w, 1); c.fillRect(k.x, y + k.h - 1, k.w, 1); c.fillRect(k.x, y, 1, k.h); c.fillRect(k.x + k.w - 1, y, 1, k.h);
      for (let i = 0; i < k.w; i++) c.fillRect(k.x + i, y + Math.round(i * (k.h - 1) / (k.w - 1)), 1, 1);
    });
    return cv;
  }
  function create(canvas, layout, opts) {
    const rex = { x: 16, y: DECK, vx: 0, vy: 0, state: "ground", face: 1, anim: 0, inv: 0, rope: null, noGrab: null, needJumpUp: false, regrab: 0, over: [], landedT: 0 };
    let G, scrI = 0, barrels = [], hazards = true, time = 0, bgs = [];
    const scrs = layout.screens, last = scrs.length - 1;
    const coins = []; scrs.forEach((s, i) => (s.coins || []).forEach(c => coins.push(Object.assign({ scr: i, got: false }, c))));
    const scr = () => scrs[scrI];
    // trapdoor timing: "shut" | "warn" (rattling, about to drop) | "open"
    function trapState(h, f) { if (!h.trap) return "open"; if (!hazards) return "shut"; const t = h.trap, p = (((f == null ? G.S.frame : f) + (t.phase || 0)) % t.period + t.period) % t.period;
      return p >= t.period - t.open ? "open" : p >= t.period - t.open - (t.warn || 40) ? "warn" : "shut"; }
    // swaying rope bridge: the deck sags in the middle and the sag breathes in and out; gaps[] are missing planks
    function bridgeY(x, f) { for (const bg of scr().bridges || []) { if (x < bg.x1 || x > bg.x2) continue; if ((bg.gaps || []).some(g => x > g[0] && x < g[1])) return null;
      const u = (x - bg.x1) / (bg.x2 - bg.x1), k = 0.55 + 0.45 * Math.sin(2 * Math.PI * ((f == null ? G.S.frame : f) + (bg.phase || 0)) / bg.period); return DECK + bg.sag * Math.sin(Math.PI * u) * k; } return undefined; }
    // drifting logs: each glides back and forth between x1 and x2 (left edge = fx)
    function floatX(fl, f) { const span = fl.x2 - fl.w - fl.x1; return fl.x1 + span * (0.5 - 0.5 * Math.cos(2 * Math.PI * ((f == null ? G.S.frame : f) + (fl.phase || 0)) / fl.period)); }
    const floatAt = x => (scr().floats || []).find(fl => { const fx = floatX(fl); return x > fx - 2 && x < fx + fl.w + 2; });
    const inQuick = x => (scr().quick || []).some(q => x > q.x1 + 2 && x < q.x2 - 2);
    const inHole = x => (scr().holes || []).some(h => x > h.x1 + 2 && x < h.x2 - 2 && trapState(h) === "open");
    const crateAt = x => (scr().crates || []).find(k => x > k.x - 3 && x < k.x + k.w + 3);
    function supportY(x) { const k = crateAt(x); if (k) return DECK - k.h; const by = bridgeY(x); if (by !== undefined) return by; if (floatAt(x)) return DECK - 1; return inHole(x) ? null : DECK; }
    function ropeEnd(rp, f) { const a = rp.amp * Math.sin((f + (rp.phase || 0)) * 2 * Math.PI / rp.period); return { x: rp.px + rp.len * Math.sin(a), y: rp.py + rp.len * Math.cos(a), a }; }
    function resetBarrels() {
      barrels = []; const bs = scr().barrels; if (!bs || !bs.count) return;
      for (let i = 0; i < bs.count; i++) barrels.push({ x: W + 10, y: DECK - BR, vy: 0, rot: 0, delay: 60 + i * G.K.barrelGap, live: false, id: Math.random() });
    }
    function respawn() { rex.x = 16; rex.y = DECK; rex.vx = 0; rex.vy = 0; rex.state = "ground"; rex.rope = null; rex.noGrab = null; rex.over = []; rex.face = 1; rex.needJumpUp = false; time = G.K.timeLimit * 60; resetBarrels(); }
    function takeJump() { const i = G.input; if (!(i.jumpTap || i.jumpQ > 0)) return false; i.jumpTap = false; i.jumpQ = 0; return true; }
    function letGo() {
      const K = G.K, i = G.input, e = ropeEnd(rex.rope, G.S.frame), nxt = ropeEnd(rex.rope, G.S.frame + 1);
      const dx = (i.right ? 1 : 0) - (i.left ? 1 : 0), dir = dx || Math.sign(nxt.x - e.x) || rex.face;
      rex.state = "air"; rex.vx = dir * K.releaseVX; rex.vy = K.releaseVY; rex.face = dir;
      rex.noGrab = rex.rope; rex.rope = null; rex.regrab = K.regrabFrames; rex.needJumpUp = !!i.jump; i.jumpTap = false; i.jumpQ = 0; G.sfx("jump");
    }
    function goScreen(i, x) { scrI = i; rex.x = x; rex.noGrab = null; resetBarrels(); G.sfx("step"); }
    function blockCrates(nx, yRef) {
      // crates are solid from the side unless Rex is above them (yRef: where his feet were before this frame's fall, so a thin stepping stone still catches a landing)
      const fy = yRef == null ? rex.y : yRef;
      for (const k of scr().crates || []) { const top = DECK - k.h;
        if (fy > top + 1 && nx + 3 > k.x && nx - 3 < k.x + k.w) return rex.x <= k.x ? k.x - 3 : k.x + k.w + 3; }
      return nx;
    }
    function updateBarrels() {
      const bs = scr().barrels; if (!bs || !hazards) return; const sp = bs.speed * G.K.speedMul;
      barrels.forEach(bl => {
        if (!bl.live) { if (--bl.delay <= 0) { bl.live = true; bl.x = scr().captain && bs.kind !== "boar" ? scr().captain.x - 10 : W + 8; bl.y = DECK - BR; bl.vy = 0;
          const ms = scr().monkeys; if (bs.kind === "coconut" && ms && ms.length) { const m = ms[Math.floor(G.rng() * ms.length)]; bl.x = m.x; bl.y = m.y + 8; bl.vy = 0.2; bl.from = m.x; }
          if (bs.kind === "boar") G.sfx("hit"); } return; }
        bl.x -= sp; bl.rot++;
        const by = bridgeY(bl.x), ground = (by != null ? by : DECK) - BR;
        if (bl.y >= ground - 0.01) {   // rolling: hop when a crate or hole is just ahead
          const ahead = bl.x - 10, k = (scr().crates || []).find(q => ahead < q.x + q.w && ahead > q.x - 4), h = (scr().holes || []).find(q => ahead < q.x2 && ahead > q.x2 - 4);
          if (k || h) bl.vy = G.K.barrelHopV;
        }
        if (by != null && bl.y >= ground - 3 && bl.vy >= 0) { bl.y = ground; bl.vy = 0; }   // rolling along a swaying bridge
        else if (bl.vy !== 0 || bl.y < ground) { bl.vy += G.K.gravity; bl.y += bl.vy; if (bl.y >= ground) { if (by === null || (by === undefined && inHole(bl.x))) { if (bl.y > H + 10) bl.live = false; } else { bl.y = ground; bl.vy = 0; } } }
        if (bl.x < -12 || bl.y > H + 10) { bl.live = false; bl.delay = G.K.barrelGap + Math.floor(G.rng() * G.K.barrelJitter); }
      });
    }
    function hitBarrel() {
      if (rex.inv > 0) return null; const x1 = rex.x - 3, x2 = rex.x + 3, y1 = rex.y - 13, y2 = rex.y - 1, r = G.K.hitR;
      const rr = (scr().barrels || {}).kind === "boar" ? 5.5 : r;
      return barrels.find(bl => bl.live && (() => { const r = rr, nx = clamp(bl.x, x1, x2), ny = clamp(bl.y, y1, y2), dx = bl.x - nx, dy = bl.y - ny; return dx * dx + dy * dy < r * r; })());
    }
    function update() {
      const K = G.K, inp = G.input, dx = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
      if (!(inp.jumpQ > 0)) inp.jumpTap = false;   // a press only counts for 8 frames (pressJump sets jumpQ = 8)
      if (hazards && --time <= 0) return G.die("time", null);
      updateBarrels();
      if (rex.regrab > 0) rex.regrab--;
      if (rex.state === "hang") {
        const e = ropeEnd(rex.rope, G.S.frame); rex.x = e.x; rex.y = e.y + 15; rex.anim++;
        if (takeJump()) letGo();
      } else if (rex.state === "ground") {
        rex.noGrab = null;
        const fl = rex.y >= DECK - 2 && (scr().holes || []).some(h => rex.x > h.x1 && rex.x < h.x2) ? floatAt(rex.x) : null; if (fl) rex.x += floatX(fl) - floatX(fl, G.S.frame - 1);   // ride a drifting log
        const qs = rex.y >= DECK - 0.5 && inQuick(rex.x), spd = K.runSpeed * (qs ? (K.quickSlow || 0.4) : 1);
        rex.quick = qs;
        if (takeJump()) { rex.state = "air"; rex.vy = K.jumpV * (qs ? (K.quickJump || 0.78) : 1); rex.vx = dx * spd; rex.over = []; if (dx) rex.face = dx; G.sfx("jump"); }
        else {
          if (dx) { rex.face = dx; rex.x = blockCrates(rex.x + dx * spd); rex.anim += qs ? ((G.S.frame & 1) ? 1 : 0) : 1; } else rex.anim = 0;
          const sy = supportY(rex.x); if (sy == null || sy > rex.y + 1) { rex.state = "air"; rex.vy = 0; rex.vx = dx * K.runSpeed * 0.7; rex.over = []; } else rex.y = sy;
        }
      } else {
        const py = rex.y; rex.vy = Math.min(rex.vy + K.gravity, 4); rex.y += rex.vy; rex.x = blockCrates(rex.x + rex.vx, py);
        if (rex.vy > 0) { const sy = supportY(rex.x); if (sy != null && py <= sy + 0.01 && rex.y >= sy) { rex.y = sy; rex.state = "ground"; rex.vx = 0; rex.landedT = 6; rex.noGrab = null; } }
        if (rex.needJumpUp && !inp.jump) rex.needJumpUp = false;   // after a release, don't grab again until JUMP is let up (avoids getting stuck with the key still held)
        if (rex.regrab <= 0 && !rex.needJumpUp) for (const rp of scr().ropes || []) { if (rp === rex.noGrab) continue; const e = ropeEnd(rp, G.S.frame); if (Math.hypot(e.x - rex.x, e.y - (rex.y - 14)) < K.grabR) { rex.state = "hang"; rex.rope = rp; rex.vx = 0; rex.vy = 0; G.sfx("grab"); if (takeJump()) letGo(); break; } }
        barrels.forEach(bl => { if (bl.live && !rex.over.includes(bl.id) && Math.abs(bl.x - rex.x) < 6 && bl.y > rex.y) rex.over.push(bl.id); });
        if (rex.y > DECK + (scr().bridges ? 18 : 8)) return G.die("fall", null, layout.skin.scene === "river" ? "SPLASH!" : null);
      }
      // screen flips (Pitfall style)
      if (rex.x > W - 3) { if (scrI < last) goScreen(scrI + 1, 6); else rex.x = W - 3; }
      if (rex.x < 3) { if (scrI > 0) goScreen(scrI - 1, W - 6); else rex.x = 3; }
      const hb = hitBarrel(); if (hb) { rex.over = []; return G.die("hit", hb.x); }
      if (rex.landedT > 0 && --rex.landedT === 0 && rex.over.length) { const n = rex.over.length; rex.over = []; G.S.jumps += n; G.bonus(K.jumpPoints * n, rex.x, rex.y - 18); }
      coins.forEach((c, i) => { if (!c.got && c.scr === scrI && Math.abs(c.x - rex.x) < 8 && Math.abs(c.y - (rex.y - 8)) < 11) { c.got = true; G.coin(c.x, c.y, i); } });
      const cap = scr().captain; if (cap && rex.state === "ground" && rex.x >= cap.x - 16) { barrels = []; G.win(); }
      const gl = scrI === last && scr().goal; if (gl && rex.state === "ground" && rex.x >= gl.x - 8) { barrels = []; G.win(); }
    }
    const hooks = {
      knobs: DEFAULT_KNOBS, rex,
      coinTotal: () => coins.length,
      respawn,
      update,
      drawWorld(b) {
        if (!bgs[scrI]) bgs[scrI] = prerender(layout, scr(), scrI);
        b.drawImage(bgs[scrI], 0, 0); const f = G.S.frame, sk = layout.skin;
        (scr().holes || []).forEach(h => { if (!h.trap) return; const st = trapState(h), w = h.x2 - h.x1, half = Math.floor(w / 2);
          if (st === "open") {   // dark drop into the hold, doors hanging down at the sides
            b.fillStyle = sk.hold; b.fillRect(h.x1, DECK, w, H - DECK); b.fillStyle = sk.plank; b.fillRect(h.x1, DECK, 3, 14); b.fillRect(h.x2 - 3, DECK, 3, 14);
            b.fillStyle = sk.plankDark; b.fillRect(h.x1 + 2, DECK, 1, 14); b.fillRect(h.x2 - 3, DECK, 1, 14);
          } else {               // two shut hatch doors with iron rings; they rattle before opening
            const j = st === "warn" ? ((f >> 2) & 1) : 0;
            b.fillStyle = sk.hatch || "#7a4a22"; b.fillRect(h.x1, DECK + j, half - 1, 6); b.fillRect(h.x1 + half + 1, DECK + 1 - j, w - half - 1, 6);
            b.fillStyle = sk.plankDark; b.fillRect(h.x1, DECK + j, half - 1, 1); b.fillRect(h.x1 + half + 1, DECK + 1 - j, w - half - 1, 1); b.fillRect(h.x1 + half - 1, DECK, 2, 7);
            b.fillStyle = "#c8b273"; b.fillRect(h.x1 + half - 4, DECK + 2 + j, 2, 2); b.fillRect(h.x1 + half + 3, DECK + 3 - j, 2, 2);
            if (st === "warn" && (f >> 3) & 1) { b.fillStyle = "#ffd23f"; b.fillRect(h.x1 + half - 1, DECK - 12, 2, 6); b.fillRect(h.x1 + half - 1, DECK - 4, 2, 2); }
          } });
        if (sk.jungle) {
          if (sk.scene === "river") { const wx = 150 - (scrI * 37) % 70; b.fillStyle = sk.fallHi; for (let k = 0; k < 6; k++) { const yy = 44 + ((f * 2 + k * 29) % (DECK - 50)); b.fillRect(wx + 3 + k * 4, yy, 1, 8); }
            b.fillStyle = "#fff"; for (let k = 0; k < 5; k++) b.fillRect(wx - 4 + k * 8 + ((f >> 3) & 1) * 2, DECK - 3 - ((f + k * 5) >> 3) % 3, 4, 2); }
          (scr().holes || []).forEach(h => { if (sk.scene === "river") { b.fillStyle = sk.waterHi; for (let x = h.x1 + 4 + ((f >> 3) % 6); x < h.x2 - 4; x += 12) b.fillRect(x, DECK + 5, 4, 1); } });
          (scr().quick || []).forEach(q => { b.fillStyle = sk.quickDark; for (let x = q.x1 + 5; x < q.x2 - 4; x += 9) { const ph = ((f >> 4) + x) % 4; if (ph < 2) b.fillRect(x, DECK + 1 + ph, 2, 1); } });
          (scr().floats || []).forEach(fl => { const fx = Math.round(floatX(fl)); b.fillStyle = sk.trunk; b.fillRect(fx, DECK - 1, fl.w, 6); b.fillStyle = sk.trunkLight; b.fillRect(fx, DECK - 1, fl.w, 1); b.fillRect(fx, DECK, 3, 4); b.fillRect(fx + fl.w - 3, DECK, 3, 4);
            b.fillStyle = sk.trunkDark; b.fillRect(fx + 1, DECK + 1, 1, 2); b.fillRect(fx + fl.w - 2, DECK + 1, 1, 2); b.fillRect(fx + 6, DECK + 4, fl.w - 12, 1); b.fillStyle = "#e8fbff"; b.fillRect(fx - 2, DECK + 5, 3, 1); b.fillRect(fx + fl.w - 1, DECK + 5, 3, 1); });
          (scr().bridges || []).forEach(bg => {   // ropes + planks, sagging with the sway
            for (let x = bg.x1; x <= bg.x2; x++) { const y = bridgeY(x); const u = (x - bg.x1) / (bg.x2 - bg.x1), k = 0.55 + 0.45 * Math.sin(2 * Math.PI * (f + (bg.phase || 0)) / bg.period), yy = DECK + bg.sag * Math.sin(Math.PI * u) * k;
              b.fillStyle = sk.rope; b.fillRect(x, Math.round(yy) - 14 + 2, 1, 1); if (y == null) continue;
              b.fillStyle = (x % 6) < 5 ? sk.plank : sk.plankDark; b.fillRect(x, Math.round(y), 1, 3); if (x % 12 === 0) { b.fillStyle = sk.rope; b.fillRect(x, Math.round(y) - 12, 1, 12); } }
            b.fillStyle = sk.trunkDark; b.fillRect(bg.x1 - 2, DECK - 16, 3, 18); b.fillRect(bg.x2 - 1, DECK - 16, 3, 18); });
          (scr().monkeys || []).forEach((m, i) => {   // a cheeky monkey on a branch; it winds up before a coconut drops
            const bs = scr().barrels, soon = hazards && barrels.some(bl => !bl.live && bl.delay < 24), arm = soon ? ((f >> 2) & 1) : 0, x = m.x - 6, y = m.y;
            b.fillStyle = "#7a4a22"; b.fillRect(x + 2, y + 2, 8, 8); b.fillRect(x + 3, y - 3, 6, 6); b.fillStyle = "#e0b48a"; b.fillRect(x + 4, y - 1, 4, 3); b.fillRect(x + 4, y + 4, 4, 4);
            b.fillStyle = "#1a1a1a"; b.fillRect(x + 4, y - 2, 1, 1); b.fillRect(x + 7, y - 2, 1, 1); b.fillStyle = "#7a4a22"; b.fillRect(x + 10, y - 4 - arm * 2, 2, 7); b.fillRect(x, y + 6, 2, 6); b.fillRect(x - 3, y + 11, 4, 1);
            if (soon) { b.fillStyle = "#6b4220"; b.fillRect(x + 9, y - 8 - arm * 2, 5, 5); b.fillStyle = "#3a2412"; b.fillRect(x + 10, y - 7 - arm * 2, 1, 1); } });
          const bs = scr().barrels; if (bs && bs.kind === "boar" && hazards && barrels.some(bl => !bl.live && bl.delay < 45) && (f >> 3) & 1) {   // the boar is coming!
            b.fillStyle = "#ffd23f"; b.fillRect(W - 10, DECK - 30, 3, 10); b.fillRect(W - 10, DECK - 17, 3, 3); b.fillStyle = "#c8a46a"; b.fillRect(W - 14, DECK - 5, 6, 3); b.fillRect(W - 8, DECK - 8, 5, 4); }
        }
        (scr().ropes || []).forEach(rp => { const e = rex.state === "hang" && rex.rope === rp ? ropeEnd(rp, f) : ropeEnd(rp, f);
          if (sk.jungle) {   // a jungle vine hanging from a branch, with leaves along it
            const n = 40; for (let i = 0; i <= n; i++) { const vx = Math.round(rp.px + (e.x - rp.px) * i / n), vy = Math.round(rp.py + (e.y - rp.py) * i / n); b.fillStyle = sk.vine; b.fillRect(vx, vy, 2, 2); if (i % 6 === 3) { b.fillStyle = sk.leaf; b.fillRect(vx + ((i >> 1) & 1 ? 2 : -3), vy, 3, 2); } }
            b.fillStyle = sk.trunk; b.fillRect(rp.px - 16, rp.py - 4, 32, 4); b.fillStyle = sk.leaf; b.fillRect(rp.px - 20, rp.py - 8, 12, 5); b.fillRect(rp.px + 8, rp.py - 8, 12, 5); b.fillStyle = sk.leafDark; b.fillRect(Math.round(e.x) - 2, Math.round(e.y), 4, 3); return;
          }
          b.fillStyle = layout.skin.ropeLine; const n = 40; for (let i = 0; i <= n; i++) b.fillRect(Math.round(rp.px + (e.x - rp.px) * i / n), Math.round(rp.py + (e.y - rp.py) * i / n), 1, 2);
          b.fillStyle = layout.skin.mast; b.fillRect(rp.px - 6, rp.py - 3, 12, 3); b.fillStyle = layout.skin.ropeKnot; b.fillRect(Math.round(e.x) - 1, Math.round(e.y), 3, 3); });
        coins.forEach(c => { if (!c.got && c.scr === scrI) G.drawCoin(c.x, c.y); });
        const kind = (scr().barrels || {}).kind;
        barrels.forEach(bl => { if (!bl.live) return; const x = Math.round(bl.x), y = Math.round(bl.y), rt = (bl.rot >> 3) & 3;
          if (kind === "log") {   // a rolling log, end-on: bark ring, rings inside, turning
            b.fillStyle = sk.trunkDark; b.fillRect(x - 4, y - 3, 9, 7); b.fillRect(x - 3, y - 4, 7, 9); b.fillStyle = sk.trunkLight; b.fillRect(x - 2, y - 2, 5, 5); b.fillStyle = sk.trunk; b.fillRect(x - 1, y - 1, 3, 3);
            b.fillStyle = sk.trunkDark; b.fillRect(x + [0, 1, 0, -1][rt], y + [-1, 0, 1, 0][rt], 1, 1);
          } else if (kind === "coconut") { b.fillStyle = "#6b4220"; b.fillRect(x - 3, y - 3, 7, 7); b.fillRect(x - 4, y - 2, 9, 5); b.fillStyle = "#8a5a2b"; b.fillRect(x - 2, y - 3, 3, 1); b.fillStyle = "#2a1a0a"; b.fillRect(x - 1 + (rt & 1), y - 1, 1, 1); b.fillRect(x + 1, y - 1 + (rt >> 1), 1, 1); }
          else if (kind === "boar") {   // a wild boar charging left: bristly back, tusks, little legs going fast
            const leg = (G.S.frame >> 2) & 1, by = y + BR; b.fillStyle = "#5a3b2a"; b.fillRect(x - 8, by - 11, 17, 8); b.fillRect(x - 6, by - 12, 13, 1); b.fillStyle = "#3a2418"; for (let k = -5; k < 7; k += 2) b.fillRect(x + k, by - 13, 1, 2);
            b.fillStyle = "#6b4a36"; b.fillRect(x - 12, by - 10, 6, 6); b.fillStyle = "#c8907a"; b.fillRect(x - 14, by - 8, 3, 3); b.fillStyle = "#1a1a1a"; b.fillRect(x - 13, by - 7, 1, 1); b.fillRect(x - 10, by - 9, 1, 1);
            b.fillStyle = "#fff6c8"; b.fillRect(x - 13, by - 6, 1, 2); b.fillStyle = "#3a2418"; b.fillRect(x - 6 + leg * 2, by - 3, 2, 3); b.fillRect(x - 1 - leg * 2, by - 3, 2, 3); b.fillRect(x + 3 + leg * 2, by - 3, 2, 3); b.fillRect(x + 7 - leg, by - 3, 2, 3);
            b.fillRect(x + 9, by - 10, 2, 1); b.fillStyle = "#c8a46a"; if ((G.S.frame >> 1) & 1) { b.fillRect(x + 12, by - 2, 3, 2); b.fillRect(x + 16, by - 4, 2, 2); }
          } else spr(b, (bl.rot >> 3) & 1 ? SP.barrel2 : SP.barrel, bl.x - 4, bl.y - 4, false); });
        const cap = scr().captain; if (cap && G.S.mode !== "win") G.drawCaptain(cap.x, DECK, (f >> 4) & 1 ? "run" : "stand", true);
        if (scrI < last && (f >> 4) & 1) spr(b, SP.sign, W - 14, sk.jungle ? 150 : 158, false);
      },
      drawRex(b) {
        if (rex.state === "slide") {   // following Pete down the rope: hidden below the deck line
          if (rex.y - 18 > DECK) return; b.save(); b.beginPath(); b.rect(0, 0, W, DECK); b.clip(); G.drawRex("hang", rex.x, rex.y, false, rex.anim); b.restore(); return;
        }
        const st = rex.state === "hang" ? "hang" : rex.state === "air" ? "jump" : rex.anim ? "walk" : "stand";
        if (rex.quick && rex.state === "ground") {   // wading through quicksand: Rex sinks to his ankles
          b.save(); b.beginPath(); b.rect(0, 0, W, DECK); b.clip(); G.drawRex(st, rex.x, rex.y + 3, rex.face < 0, rex.anim); b.restore();
          b.fillStyle = layout.skin.quickDark; b.fillRect(Math.round(rex.x) - 6, DECK - 1, 12, 2); return; }
        G.drawRex(st, rex.x, rex.y, rex.face < 0, rex.anim);
      },
      drawFront(b) {
        // level intro (first READY only): Pete runs off to the right with the map, Rex calls after him
        if (!layout.intro || G.S.mode !== "ready" || G.S.deaths || scrI !== 0) return;
        if (layout.introKind === "prints") { if (G.S.t > 15) G.bubble(Math.max(60, rex.x + 40), rex.y - 30, layout.intro); return; }
        const t = G.S.t, px = 60 + Math.max(0, t - 12) * 1.9;
        if (px < W + 16) { G.drawCaptain(px, DECK, (t >> 3) & 1 ? "run" : "stand", false); b.fillStyle = "#f6e7c4"; b.fillRect(Math.round(px) + 5, DECK - 12, 5, 4); b.fillStyle = "#a8703a"; b.fillRect(Math.round(px) + 5, DECK - 12, 5, 1); }
        if (t < 40) G.bubble(px, DECK - 34, "HA HA! THE MAP BE MINE!");
        else if (t > 55) G.bubble(rex.x + 60, rex.y - 30, layout.intro);
      },
      winStep(t) {
        if (!layout.ropeExit) return;
        const cap = scr().captain || { x: 200 }, hatchX = cap.x - 2;
        if (t > 112 && rex.state !== "slide") { if (rex.x < hatchX - 1) { rex.x = Math.min(hatchX, rex.x + 1.2); rex.anim++; rex.face = 1; rex.state = "ground"; } else { rex.state = "slide"; rex.x = hatchX; rex.y -= 14; rex.slideT = 0; } }
        else if (rex.state === "slide") { rex.slideT++; if (rex.slideT > 8) rex.y += 1.3; rex.anim++; }
      },
      drawWin(b, t) {
        if (scr().goal && !scr().captain) { if (layout.rexWinLine && t > 10 && t < 200) G.bubble(Math.min(170, rex.x), rex.y - 30, layout.rexWinLine); return; }
        if (layout.capExit === "climbUp") {   // Pete scrambles up the vines on Skull Rock and out of sight; Rex looks up at the rock
          const cap = scr().captain, vx = 214, y = t < 40 ? DECK : DECK - Math.min(220, (t - 40) * 1.4);
          if (t < 40) G.drawCaptain(cap.x, DECK, (t >> 3) & 1 ? "run" : "stand", true);
          else if (y > -10) G.drawCaptain(vx - (t < 50 ? (vx - cap.x) * (50 - t) / 10 : 0), y, (t >> 3) & 1 ? "run" : "stand", true);
          if (t > 4 && t < 90) G.bubble(Math.min(160, cap.x - 30), Math.max(40, Math.min(DECK - 38, y - 38)), layout.capLine || "CATCH ME AT THE TOP!");
          if (layout.rexWinLine && t > 120 && t < 250) G.bubble(Math.max(50, rex.x - 10), rex.y - 30, layout.rexWinLine);
          return;
        }
        const cap = scr().captain || { x: 200 }, hatchX = cap.x - 2;
        if (layout.ropeExit) {   // Pete taunts, grabs a rope and slides down it through the open hatch; Rex follows him below
          b.fillStyle = "#1a0f06"; b.fillRect(hatchX - 9, DECK, 18, 4);
          b.fillStyle = layout.skin.ropeLine; for (let y = 13; y < DECK + 3; y += 2) b.fillRect(hatchX, y, 1, 2); b.fillStyle = layout.skin.mast; b.fillRect(hatchX - 8, 13, 16, 3);
          if (t < 45) G.drawCaptain(cap.x, DECK, (t >> 3) & 1 ? "run" : "stand", true);
          else if (t < 60) G.drawCaptain(cap.x + (hatchX - cap.x) * (t - 45) / 15, DECK - 26 * Math.sin((t - 45) / 15 * Math.PI / 2), "stand", true);   // leaps up onto the rope
          else if (t < 66) G.drawCaptain(hatchX, DECK - 26, "stand", true);
          else if (t < 125) { b.save(); b.beginPath(); b.rect(0, 0, W, DECK); b.clip(); G.drawCaptain(hatchX, DECK - 26 + (t - 66) * 0.85, "stand", true); b.restore(); }   // slides down through the hatch
          if (t > 4 && t < 75) G.bubble(cap.x - 40, DECK - 38, layout.capLine || "YOU CAN'T CATCH ME!");
          return;
        }
        b.fillStyle = "#1a0f06"; b.fillRect(hatchX - 9, DECK, 18, 4);
        if (t < 70) G.drawCaptain(cap.x, DECK - (t > 40 ? Math.sin((t - 40) / 30 * Math.PI) * 10 : 0), (t >> 3) & 1 ? "run" : "stand", true);
        else if (t < 100) { b.save(); b.beginPath(); b.rect(0, 0, W, DECK); b.clip(); G.drawCaptain(cap.x, DECK + (t - 70) * 1.2, "stand", true); b.restore(); }
        if (t > 8 && t < 90) G.bubble(cap.x - 30, DECK - 34, layout.capLine || "YE'LL NEVER FIND ME GOLD!");
      },
      hud(b) {   // timer + screen dots
        const f = G.S.frame, secs = Math.max(0, Math.ceil(time / 60)); b.font = G.font; spr(b, ArcadeKit.SPR.clock, 98, 4, false);
        b.fillStyle = secs <= 15 && (f >> 3) & 1 ? "#ff6b5a" : "#fff"; b.fillText(String(secs), 106, 10);
        for (let i = 0; i <= last; i++) { b.fillStyle = i === scrI ? "#ffd23f" : i < scrI ? "#7ee081" : "#555"; b.fillRect(140 + i * 6, 5, 4, 4); }
      },
      api: g => ({
        applyCollected(idxs) { (idxs || []).forEach(i => { if (coins[i] && !coins[i].got) { coins[i].got = true; g.S.coins++; } }); },
        teleport(i, x) { scrI = i; rex.x = x; rex.y = DECK; rex.vx = 0; rex.vy = 0; rex.state = "ground"; rex.rope = null; rex.noGrab = null; rex.needJumpUp = false; resetBarrels(); },
        hangOn(i) { const rp = (scr().ropes || [])[i || 0]; if (!rp) return false; rex.state = "hang"; rex.rope = rp; rex.noGrab = null; rex.vx = 0; rex.vy = 0; rex.regrab = 0; rex.needJumpUp = false; const e = ropeEnd(rp, G.S.frame); rex.x = e.x; rex.y = e.y + 15; return true; },
        goScreen, ropeCount: () => (scr().ropes || []).length,
        holdHazards(v) { hazards = !v; if (v) barrels.forEach(bl => { bl.live = false; bl.delay = 1e9; }); },
        spawnBarrelAt(x) { barrels.push({ x, y: DECK - BR, vy: 0, rot: 0, delay: 0, live: true, id: Math.random() }); },
        clearBarrels() { barrels = []; },
        ropeEnd: (i) => ropeEnd(scr().ropes[i], G.S.frame), screen: () => scrI, trapState: (i, f) => trapState(scr().holes[i], f),
        // test helpers for a search bot: rewindable snapshots of the whole game state
        tick(n) { for (let i = 0; i < n; i++) g.stepOnly(); },
        snapshot() {
          return JSON.parse(JSON.stringify({ rex: Object.assign({}, rex, { rope: null, noGrab: null }), rope: rex.rope, noGrab: rex.noGrab, barrels, scrI, time, hazards,
            S: Object.assign({}, g.S, { fx: [] }), coins: coins.map(c => c.got), input: g.input }, (k, v) => (k === "rope" || k === "noGrab") && v && typeof v === "object" ? scrs.flatMap(s2 => s2.ropes || []).indexOf(v) : v)); },
        restore(sn) { const all = scrs.flatMap(s2 => s2.ropes || []); Object.assign(rex, sn.rex, { rope: sn.rope == null || sn.rope < 0 ? null : all[sn.rope], noGrab: sn.noGrab == null || sn.noGrab < 0 ? null : all[sn.noGrab] });
          barrels = sn.barrels.map(x => Object.assign({}, x)); scrI = sn.scrI; time = sn.time; hazards = sn.hazards; Object.assign(g.S, sn.S, { fx: [] }); sn.coins.forEach((v, i) => { coins[i].got = v; }); Object.assign(g.input, sn.input); }, coinList: coins, setTime(s) { time = s * 60; }, timeLeft: () => time / 60, DECK
      })
    };
    G = makeGame(canvas, layout, opts, hooks);
    time = G.K.timeLimit * 60; resetBarrels();
    return G.api;
  }
  return { W, H, DEFAULT_KNOBS, create, DECK };
})();

const RUNNER_SKIN_SHIP = { sky: ["#3a2f6b", "#5a3f7a", "#8a4f78", "#c26a6a", "#e8955a"], sea: "#2a4f7a", seaLight: "#7fb0d8", mast: "#5a3b20", sail: "#efe6d0",
  sailShade: "#cfc2a4", rope: "#d8b27a", ropeLine: "#d8b27a", ropeKnot: "#8a5a2b", rail: "#8a5a2b", railDark: "#4a2a10", plank: "#a8703a", plankTop: "#d29a5a",
  plankDark: "#6b3e1f", hull: "#5a3216", hullDark: "#43240f", port: "#20140a", portRim: "#c8904f", hold: "#120a04", holdCrate: "#3a2410", crate: "#b07a3c", crateDark: "#6b4220" };
// Aboard the Black Factor: each level is one section of Pete's ship, stern (back) to bow (front), with its own sky and backdrop
const RUNNER_SKIN_STERN = Object.assign({}, RUNNER_SKIN_SHIP, { scene: "stern", gulls: true, sky: ["#4f86c6", "#6f9fd6", "#97badf", "#c9d6d2", "#efdcae"], sea: "#2d6a9f", seaLight: "#9fd0ee", cabin: "#7a4a22", cabinWin: "#ffd56a", wheel: "#d29a5a" });
const RUNNER_SKIN_MAST = Object.assign({}, RUNNER_SKIN_SHIP, { scene: "mast", gulls: true, sky: ["#45679f", "#6f84b4", "#b39aa4", "#e2aa7c", "#f4c47c"], sea: "#2a5d8f", seaLight: "#8fc0e0", mastDark: "#3d2714" });
const RUNNER_SKIN_CARGO = Object.assign({}, RUNNER_SKIN_SHIP, { scene: "cargo", cargoBack: "#7a5530" });
const RUNNER_SKIN_BOW = Object.assign({}, RUNNER_SKIN_SHIP, { scene: "bow", sky: ["#1d2148", "#2c2c60", "#4a3470", "#7a4470", "#b8586a"], sea: "#22416a", seaLight: "#6f98c8", sail: "#e2d8c0", sailShade: "#b9ad92" });
const RUNNER_LAYOUTS = {
  // L1 The Stern (easy): the captain's cabin and the big wheel. Pete runs off with the map. One slow barrel at a time, one small hole.
  sternDeck: {
    title: "The Stern", hint: "RUN RIGHT! JUMP THE BARRELS", winLine: "ON TO THE MAIN DECK!", capLine: "TOO SLOW, LAD!", intro: "HE'S GETTING AWAY WITH THE MAP!",
    skin: RUNNER_SKIN_STERN,
    screens: [
      { crates: [{ x: 176, w: 14, h: 8 }], coins: [{ x: 100, y: 164 }, { x: 150, y: 164 }] },
      { holes: [{ x1: 112, x2: 128 }], barrels: { count: 1, speed: 0.55 }, coins: [{ x: 120, y: 164 }, { x: 196, y: 164 }] },
      { crates: [{ x: 90, w: 16, h: 10 }], barrels: { count: 1, speed: 0.6 }, coins: [{ x: 40, y: 164 }, { x: 150, y: 164 }], captain: { x: 206 } }
    ],
    knobs: { speedMul: 1, timeLimit: 130, barrelGap: 230, barrelJitter: 40, introFrames: 200 }
  },
  // L2 The Main Mast: rope swings. One rope over an open cargo hatch, then TWO ropes in a row (let go of one, catch the next).
  mainMast: {
    title: "The Main Mast", hint: "JUMP INTO THE ROPE, SPACE LETS GO", winLine: "PAST THE MAIN MAST!", capLine: "SWING ALL YE LIKE!",
    skin: RUNNER_SKIN_MAST,
    screens: [
      { crates: [{ x: 96, w: 16, h: 12 }], barrels: { count: 1, speed: 0.8 }, coins: [{ x: 80, y: 164 }, { x: 180, y: 164 }] },
      { holes: [{ x1: 64, x2: 168 }], ropes: [{ px: 116, py: 46, len: 128, amp: 0.62, period: 170 }], coins: [{ x: 40, y: 164 }, { x: 196, y: 164 }] },
      { holes: [{ x1: 40, x2: 190 }], ropes: [{ px: 78, py: 40, len: 128, amp: 0.5, period: 150 }, { px: 154, py: 40, len: 128, amp: 0.5, period: 150, phase: 75 }], coins: [{ x: 18, y: 164 }, { x: 206, y: 164 }] },
      { crates: [{ x: 120, w: 16, h: 12 }], barrels: { count: 2, speed: 0.85 }, coins: [{ x: 60, y: 164 }, { x: 160, y: 164 }], captain: { x: 206 } }
    ],
    knobs: { speedMul: 1, timeLimit: 110, barrelGap: 170 }
  },
  // L3 The Cargo Deck: crate stairs to hop up and over, holes between the crates, two faster barrels hopping the cargo, one rope.
  cargoDeck: {
    title: "The Cargo Deck", hint: "HOP UP THE CRATES!", winLine: "OVER THE CARGO!", capLine: "MIND ME CARGO!",
    skin: RUNNER_SKIN_CARGO,
    screens: [
      { crates: [{ x: 70, w: 16, h: 9 }, { x: 93, w: 16, h: 17 }, { x: 116, w: 16, h: 9 }], barrels: { count: 1, speed: 0.95 }, coins: [{ x: 146, y: 164 }, { x: 190, y: 164 }] },
      { crates: [{ x: 30, w: 16, h: 12 }], holes: [{ x1: 54, x2: 76 }, { x1: 132, x2: 154 }], barrels: { count: 2, speed: 0.95 }, coins: [{ x: 65, y: 164 }, { x: 143, y: 164 }] },
      { crates: [{ x: 26, w: 16, h: 14 }], holes: [{ x1: 60, x2: 168 }], ropes: [{ px: 114, py: 46, len: 128, amp: 0.6, period: 160 }], coins: [{ x: 50, y: 164 }, { x: 200, y: 164 }] },
      { crates: [{ x: 60, w: 16, h: 10 }, { x: 84, w: 16, h: 18 }, { x: 150, w: 16, h: 12 }], barrels: { count: 2, speed: 1.0 }, coins: [{ x: 190, y: 164 }, { x: 120, y: 164 }], captain: { x: 206 } }
    ],
    knobs: { speedMul: 1, timeLimit: 100, barrelGap: 140 }
  },
  // L4 The Bow: rattling trapdoor hatches that drop open on a timer, a rope, three barrels and a tighter clock.
  // At the very front Pete taunts, slides down a rope through the hatch, and Rex follows him below (into The Treasure Hold).
  bowDeck: {
    title: "The Bow", hint: "RATTLING HATCHES DROP OPEN!", winLine: "DOWN THE ROPE AFTER HIM!", capLine: "YOU CAN'T CATCH ME!", ropeExit: true,
    skin: RUNNER_SKIN_BOW,
    screens: [
      { holes: [{ x1: 70, x2: 98, trap: { period: 150, open: 55 } }, { x1: 140, x2: 168, trap: { period: 150, open: 55, phase: 75 } }], barrels: { count: 1, speed: 1.0 }, coins: [{ x: 84, y: 164 }, { x: 154, y: 164 }] },
      { holes: [{ x1: 56, x2: 160 }, { x1: 180, x2: 204, trap: { period: 140, open: 50, phase: 30 } }], ropes: [{ px: 108, py: 46, len: 128, amp: 0.62, period: 165 }], coins: [{ x: 30, y: 164 }, { x: 170, y: 164 }] },
      { holes: [{ x1: 40, x2: 64, trap: { period: 120, open: 45 } }, { x1: 96, x2: 120, trap: { period: 120, open: 45, phase: 40 } }, { x1: 152, x2: 176, trap: { period: 120, open: 45, phase: 80 } }], barrels: { count: 1, speed: 1.05 }, coins: [{ x: 108, y: 164 }, { x: 200, y: 164 }] },
      { crates: [{ x: 50, w: 16, h: 12 }], holes: [{ x1: 120, x2: 146, trap: { period: 130, open: 50, phase: 20 } }], barrels: { count: 3, speed: 1.05 }, coins: [{ x: 92, y: 164 }, { x: 133, y: 164 }], captain: { x: 196 } }
    ],
    knobs: { speedMul: 1, timeLimit: 90, barrelGap: 120, winFrames: 320 }
  }
};
// the four runner levels in order (stern -> bow); older keys stay as aliases (Arcade Test card, older tests)
const RUNNER_BY_LEVEL = ["sternDeck", "mainMast", "cargoDeck", "bowDeck"];
RUNNER_LAYOUTS.mainDeck = RUNNER_LAYOUTS.sternDeck; RUNNER_LAYOUTS.rigging = RUNNER_LAYOUTS.mainMast; RUNNER_LAYOUTS.trapDeck = RUNNER_LAYOUTS.bowDeck;
RUNNER_LAYOUTS.deckChase = Object.assign({}, RUNNER_LAYOUTS.mainMast, { title: "Deck Chase" });
// ---- Landmark 6: Skull Island. Pirate boot prints lead into the jungle, past the river and over the treetops to giant Skull Rock ----
const RUNNER_SKIN_JUNGLE = { jungle: true, scene: "jungle", prints: true, sky: ["#8fd3e8", "#a6dcea", "#bfe5e6", "#d4ecd8", "#e2efc8"],
  far: "#5a9a5a", trunk: "#7a5230", trunkDark: "#4e331c", trunkLight: "#a8784a", leaf: "#3fae49", leafDark: "#2a7d34", vine: "#4c9a3a",
  path: "#a8784a", pathDark: "#7a5230", grass: "#5cbf4a", earth: "#6b4a2a", earthDark: "#4e331c", pit: "#2a1a0a",
  stone: "#8f9a8a", stoneDark: "#5f685a", rockLight: "#c3cbb8", moss: "#5cbf4a", rock: "#a9a99c", rockDark: "#3f3f38",
  cliff: "#7f8a7a", cliffDark: "#5f685a", fall: "#bfe9ff", fallHi: "#ffffff", mist: "#cfe7dc", water: "#2f8fc0", waterHi: "#a6e0ff",
  quick: "#c9a45a", quickDark: "#9a7a3a", sign: "#4e331c", signFace: "#e6c25a", plank: "#a8703a", plankTop: "#d29a5a", plankDark: "#6b3e1f",
  rope: "#d8b27a", ropeLine: "#4c9a3a", ropeKnot: "#2a7d34", mast: "#7a5230", hold: "#2a1a0a" };
const RUNNER_SKIN_RIVER = Object.assign({}, RUNNER_SKIN_JUNGLE, { scene: "river", sky: ["#86cde6", "#9fd8ea", "#b7e2e8", "#cdebdc", "#dcefcc"] });
const RUNNER_SKIN_CANOPY = Object.assign({}, RUNNER_SKIN_JUNGLE, { scene: "bridge", prints: false, sky: ["#9ad8f0", "#b0e0f0", "#c6e8ee", "#d8efe6", "#e6f2da"], far: "#6aa86a" });
const RUNNER_SKIN_RUINS = Object.assign({}, RUNNER_SKIN_JUNGLE, { scene: "ruins", sky: ["#f2b27a", "#f4c286", "#f2d294", "#e8dca4", "#d8e0b0"], far: "#4f8a50" });
Object.assign(RUNNER_LAYOUTS, {
  // L1 Jungle Path (easy): follow the boot prints; jump fallen logs and a small pit, one easy vine swing, a rolling log or two
  junglePath: {
    title: "Jungle Path", hint: "JUMP THE LOGS! SWING ON THE VINE", winLine: "DEEPER INTO THE JUNGLE!", intro: "PIRATE BOOT PRINTS...\nLET'S GO!", introKind: "prints",
    rexWinLine: "THE PRINTS GO TO THE RIVER!", skin: RUNNER_SKIN_JUNGLE,
    screens: [
      { crates: [{ x: 130, w: 18, h: 8 }], coins: [{ x: 90, y: 164 }, { x: 139, y: 158 }] },
      { holes: [{ x1: 100, x2: 120 }], barrels: { kind: "log", count: 1, speed: 0.55 }, coins: [{ x: 110, y: 164 }, { x: 190, y: 164 }] },
      { holes: [{ x1: 64, x2: 168 }], ropes: [{ px: 116, py: 46, len: 128, amp: 0.6, period: 175 }], coins: [{ x: 40, y: 164 }, { x: 196, y: 164 }] },
      { crates: [{ x: 80, w: 18, h: 9 }], barrels: { kind: "log", count: 1, speed: 0.6 }, coins: [{ x: 60, y: 164 }, { x: 150, y: 164 }], goal: { x: 206 } }
    ],
    knobs: { speedMul: 1, timeLimit: 120, barrelGap: 220, barrelJitter: 40, introFrames: 190 }
  },
  // L2 River Crossing: hop the stepping stones, ride a drifting log across, wade through sticky quicksand (it slows Rex down)
  riverCrossing: {
    title: "River Crossing", hint: "QUICKSAND SLOWS YOU! RIDE THE LOGS", winLine: "ACROSS THE RIVER!", rexWinLine: "UP INTO THE TREES!", skin: RUNNER_SKIN_RIVER,
    screens: [
      { quick: [{ x1: 80, x2: 140 }], barrels: { kind: "log", count: 1, speed: 0.6 }, coins: [{ x: 110, y: 164 }, { x: 190, y: 164 }] },
      { holes: [{ x1: 50, x2: 174 }], crates: [{ x: 66, w: 18, h: 3 }, { x: 102, w: 18, h: 3 }, { x: 138, w: 18, h: 3 }], coins: [{ x: 93, y: 166 }, { x: 165, y: 166 }] },
      { holes: [{ x1: 40, x2: 190 }], floats: [{ x1: 40, x2: 124, w: 32, period: 220 }, { x1: 106, x2: 190, w: 32, period: 220, phase: 110 }], coins: [{ x: 115, y: 164 }, { x: 206, y: 164 }] },
      { quick: [{ x1: 40, x2: 84 }], crates: [{ x: 120, w: 14, h: 6 }], barrels: { kind: "log", count: 2, speed: 0.65 }, coins: [{ x: 62, y: 164 }, { x: 170, y: 164 }], goal: { x: 206 } }
    ],
    knobs: { speedMul: 1, timeLimit: 120, barrelGap: 200 }
  },
  // L3 Rope Bridges: swaying rope bridges high in the treetops (watch for missing planks) and monkeys dropping coconuts
  ropeBridges: {
    title: "Rope Bridges", hint: "MIND THE MISSING PLANKS! MONKEYS DROP COCONUTS!", winLine: "OVER THE TREETOPS!", rexWinLine: "I CAN SEE SKULL ROCK!", skin: RUNNER_SKIN_CANOPY,
    screens: [
      { monkeys: [{ x: 160, y: 104 }], barrels: { kind: "coconut", count: 1, speed: 0.7 }, coins: [{ x: 70, y: 164 }, { x: 196, y: 164 }] },
      { holes: [{ x1: 28, x2: 196 }], bridges: [{ x1: 28, x2: 196, sag: 9, period: 150, gaps: [[98, 116]] }], coins: [{ x: 60, y: 168 }, { x: 107, y: 166 }] },
      { holes: [{ x1: 40, x2: 184 }], bridges: [{ x1: 40, x2: 184, sag: 10, period: 140, phase: 40, gaps: [[78, 94], [132, 148]] }], monkeys: [{ x: 112, y: 100 }], barrels: { kind: "coconut", count: 1, speed: 0.6 }, coins: [{ x: 112, y: 170 }, { x: 200, y: 164 }] },
      { holes: [{ x1: 60, x2: 170 }], ropes: [{ px: 115, py: 44, len: 128, amp: 0.6, period: 165 }], monkeys: [{ x: 196, y: 110 }], barrels: { kind: "coconut", count: 1, speed: 0.7 }, coins: [{ x: 30, y: 164 }, { x: 115, y: 172 }], goal: { x: 206 } }
    ],
    knobs: { speedMul: 1, timeLimit: 110, barrelGap: 170 }
  },
  // L4 Boar Charge: a wild boar charges down the trail (watch for the "!"): jump it or swing over it on a vine, all the way to giant Skull Rock
  boarCharge: {
    title: "Boar Charge", hint: "! = A BOAR IS COMING! JUMP IT", winLine: "SKULL ROCK!", capLine: "CATCH ME AT THE TOP!", capExit: "climbUp", rexWinLine: "HE'S CLIMBING THE CLIFFS!",
    skin: RUNNER_SKIN_RUINS, skullRock: true,
    screens: [
      { crates: [{ x: 70, w: 16, h: 9 }], barrels: { kind: "boar", count: 1, speed: 1.3 }, coins: [{ x: 120, y: 164 }, { x: 180, y: 164 }] },
      { holes: [{ x1: 64, x2: 168 }], ropes: [{ px: 116, py: 46, len: 128, amp: 0.62, period: 165 }], coins: [{ x: 36, y: 164 }, { x: 196, y: 164 }] },
      { quick: [{ x1: 30, x2: 70 }], crates: [{ x: 140, w: 16, h: 10 }], barrels: { kind: "boar", count: 1, speed: 1.4 }, coins: [{ x: 100, y: 164 }, { x: 190, y: 164 }] },
      { ropes: [{ px: 80, py: 50, len: 124, amp: 0.55, period: 150 }], barrels: { kind: "boar", count: 1, speed: 1.4 }, coins: [{ x: 40, y: 164 }, { x: 80, y: 172 }], captain: { x: 196 } }
    ],
    knobs: { speedMul: 1, timeLimit: 100, barrelGap: 190, barrelJitter: 50, winFrames: 300 }
  }
});
const SKULL_BY_LEVEL = ["junglePath", "riverCrossing", "ropeBridges", "boarCharge"];
/*RUNNER-END*/
