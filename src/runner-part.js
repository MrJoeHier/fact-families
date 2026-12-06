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
     goal { x } = the end of the trail on the last screen (no Pete), capExit "climbUp" = Pete climbs Skull Rock at the end.
   Danger Mountain (skin.mountain; scenes trail / rocky / canyon / mud) adds: vipers[] { x, period, phase } coiled in the grass that hiss,
     then lunge (a cartoon bite: "OUCH!" and a life; jump them while they're coiled), falls[] { x, period, phase } falling rocks (a shadow
     grows on the trail first), barrels.kind "boulder" (rolling boulders), mud: true screens (Rex slides downhill and can't stop:
     right = faster, left = brake a little, JUMP still jumps), and boat { x } on the last screen: Pete's rowboat at the lagoon shore
     (layout.boatExit: he rows away with the ruby chest when Rex reaches the goal). */
const RunnerEngine = (() => {
  const { W, H, spr, seeded, clamp, makeGame } = ArcadeKit;
  const DECK = 200, BR = 4.5, CHEST_PAL = Object.assign({}, ArcadeKit.PAL, { h: "#ff4d6d", D: "#5a3214", d: "#8a5426", o: "#f3c65a" });
  const DEFAULT_KNOBS = { runSpeed: 1.1, jumpV: -2.6, gravity: 0.16, grabR: 11, releaseVX: 1.55, releaseVY: -2.0, regrabFrames: 18,
    speedMul: 1, barrelGap: 150, barrelJitter: 60, barrelHopV: -2.5, timeLimit: 120, hitR: 3.4, winFrames: 260, slideSpeed: 1.7, viperLunge: 36, viperHiss: 40, coconutSpeed: 1.5, coconutFric: 0.9975 };
  const SP = {
    barrel: ["..dddd..", ".dDddDd.", "dcDddDcd", "dcddddcd", "dcddddcd", "dcDddDcd", ".dDddDd.", "..dddd.."],
    barrel2: ["..dddd..", ".dcccdd.", "dDddddDd", "dDddddDd", "dDddddDd", "dDddddDd", ".dcccdd.", "..dddd.."],
    chest: ["..h.hh.h..", "DDDDDDDDDD", "Ddddoddddd", "oooooooooo", "DddddodddD", "DDDDDDDDDD"],
    sign: ["YYYYYYYYYY", "Y........Y", "Y..WW....Y", "Y..WWWW..Y", "Y..WW....Y", "Y........Y", "YYYYYYYYYY", "....dd....", "....dd...."]
  };
  // Skull Island backdrop: jungle trees, ferns and vines (or a river with a waterfall, a canopy of rope bridges, or old stone ruins), a dirt path
  function junglePrerender(layout, scr, idx) {
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const c = cv.getContext("2d"), sk = layout.skin, r = seeded(53 + idx * 11);
    const fr = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); }, scene = sk.scene, lastScr = idx === layout.screens.length - 1;
    const bands = sk.sky; for (let i = 0; i < bands.length; i++) fr(0, 13 + Math.floor(i * 100 / bands.length), W, Math.ceil(100 / bands.length) + 1, bands[i]);
    if (sk.mountain) mountainBack(c, fr, sk, scr, idx, r, lastScr);
    // far jungle: rounded tree crowns in two shades
    if (!sk.mountain) for (let x = -8; x < W + 8; x += 14) { const h = 30 + Math.floor(r() * 24); fr(x, DECK - 60 - h, 16, h + 60, sk.far); fr(x + 3, DECK - 64 - h, 10, 4, sk.far); }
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
    const trunks = (sk.mountain ? (scene === "trail" ? [[26, 186], [70, 200], [16, 150]][idx % 3] : scene === "canyon" ? [8] : []) : scene === "bridge" ? [12, 206] : [[30, 170], [60, 196], [20, 120]][idx % 3]).concat((scr.monkeys || []).map(m => m.x + 16));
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
    if (scene === "mud") {   // a slick muddy chute down the mountain: wet streaks slanting downhill
      fr(0, DECK, W, 10, sk.mud); fr(0, DECK, W, 2, sk.mudHi); c.fillStyle = sk.mudDark; for (let k = 0; k < 30; k++) { const x = Math.floor(r() * W), y = DECK + 3 + Math.floor(r() * 6); c.fillRect(x, y, 6, 1); }
      fr(0, DECK + 10, W, H - DECK - 10, sk.earth); c.fillStyle = sk.earthDark; for (let y = DECK + 16; y < H; y += 8) for (let x = (y % 16); x < W; x += 22) c.fillRect(x, y, 7, 2);
      if (lastScr && scr.boat) { fr(150, DECK, W - 150, 10, sk.sand); fr(150, DECK, W - 150, 1, sk.sandHi); fr(184, DECK + 2, W - 184, H - DECK - 2, sk.lagoon); fr(184, DECK + 2, W - 184, 1, sk.lagoonHi); }
    }
    else if (scene === "bridge") { fr(0, DECK, W, 10, sk.plank); fr(0, DECK, W, 1, sk.plankTop); c.fillStyle = sk.plankDark; for (let x = 0; x < W; x += 8) c.fillRect(x, DECK + 1, 1, 9); fr(0, DECK + 10, W, H - DECK - 10, sk.mist); fr(0, DECK + 10, W, 2, sk.plankDark); }
    else { fr(0, DECK, W, 10, sk.path); fr(0, DECK, W, 2, sk.grass); c.fillStyle = sk.pathDark; for (let k = 0; k < 40; k++) c.fillRect(Math.floor(r() * W), DECK + 3 + Math.floor(r() * 6), 2, 1);
      fr(0, DECK + 10, W, H - DECK - 10, sk.earth); c.fillStyle = sk.earthDark; for (let y = DECK + 16; y < H; y += 8) for (let x = (y % 16); x < W; x += 22) c.fillRect(x, y, 7, 2); }
    // pirate boot prints along the trail
    if (sk.prints) { c.fillStyle = sk.pathDark; for (let x = 10 + (idx * 5) % 9; x < W - 6; x += 15) { const y = DECK + 3 + ((x >> 3) & 1) * 3; c.fillRect(x, y, 4, 2); c.fillRect(x + 1, y + 2, 2, 1); } }
    // holes: a pit with leaves, the river (water), or a deep gap in the canopy
    (scr.holes || []).forEach(h => {
      if (scene === "river") { fr(h.x1, DECK + 2, h.x2 - h.x1, H - DECK - 2, sk.water); fr(h.x1, DECK + 2, h.x2 - h.x1, 1, sk.waterHi); for (let x = h.x1 + 3; x < h.x2 - 3; x += 11) fr(x, DECK + 8 + (x % 5), 5, 1, sk.waterHi); }
      else if (scene === "canyon") { fr(h.x1, DECK, h.x2 - h.x1, H - DECK, sk.canyon); for (let y = DECK; y < H; y += 6) { fr(h.x1, y, 4 + (y % 5), 6, sk.rockDark); fr(h.x2 - 4 - (y % 4), y, 4 + (y % 4), 6, sk.rockDark); }
        fr(h.x1 + 6, H - 8, h.x2 - h.x1 - 12, 4, sk.water); fr(h.x1 + 10, H - 8, 6, 1, sk.waterHi); }
      else if (scene === "bridge") { fr(h.x1, DECK, h.x2 - h.x1, H - DECK, sk.mist); fr(h.x1, DECK + 20, h.x2 - h.x1, H - DECK - 20, sk.far); fr(h.x1, DECK + 34, h.x2 - h.x1, 3, sk.water); }
      else { fr(h.x1, DECK, h.x2 - h.x1, H - DECK, sk.pit); for (let x = h.x1 + 2; x < h.x2 - 2; x += 6) fr(x, H - 10 - (x % 4), 4, 3, sk.leafDark); }
      fr(h.x1, DECK, 1, 12, sk.earthDark); fr(h.x2 - 1, DECK, 1, 12, sk.earthDark);
    });
    // obstacles: stepping stones in the river, fallen logs on the trail, stone blocks in the ruins
    (scr.crates || []).forEach(k => { const y = DECK - k.h;
      if (scene === "river") { fr(k.x, y, k.w, k.h + 4, sk.stone); fr(k.x + 1, y, k.w - 2, 1, sk.rockLight); fr(k.x, y + k.h + 3, k.w, 1, sk.stoneDark); }
      else if (sk.mountain) { fr(k.x, y + 1, k.w, k.h, sk.stone); fr(k.x + 2, y, k.w - 4, 2, sk.rockLight); fr(k.x, y + k.h - 1, k.w, 2, sk.stoneDark); fr(k.x + k.w - 4, y + 2, 2, k.h - 3, sk.stoneDark); }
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
  // Danger Mountain backdrop: a steep slope going down to the right, misty treetops, Shark Lagoon shining far below
  // (Skull Rock out in it), rocky outcrops on the rocky slope, canyon walls, or the mud chute
  function mountainBack(c, fr, sk, scr, idx, r, lastScr) {
    fr(0, 113, W, DECK - 113, sk.sky[sk.sky.length - 1]);
    fr(0, 118, W, 30, sk.lagoon); c.fillStyle = sk.lagoonHi; for (let i = 0; i < 22; i++) c.fillRect(Math.floor(r() * W), 120 + Math.floor(r() * 26), 4 + Math.floor(r() * 4), 1);
    if (idx % 2 === 0) { const sx = 30 + (idx * 47) % 120; fr(sx, 110, 22, 12, sk.rockDark); fr(sx + 3, 106, 16, 4, sk.rockDark); fr(sx + 5, 112, 4, 3, sk.lagoon); fr(sx + 13, 112, 4, 3, sk.lagoon); }   // Skull Rock, far out in the lagoon
    // the mountainside slopes down to the right, misty treetops below it
    c.fillStyle = sk.slope; for (let x = 0; x < W; x++) { const top = 40 + Math.round(x * 0.42) + Math.round(Math.sin((x + idx * 60) / 17) * 4); c.fillRect(x, top, 1, Math.max(0, 118 - top)); }
    c.fillStyle = sk.slopeDark; for (let x = 0; x < W; x += 3) { const top = 40 + Math.round(x * 0.42) + Math.round(Math.sin((x + idx * 60) / 17) * 4); c.fillRect(x, top, 2, 2); }
    for (let x = -6; x < W + 6; x += 12) { const h = 14 + Math.floor(r() * 16); fr(x, DECK - 30 - h, 14, h + 30, sk.far); fr(x + 2, DECK - 33 - h, 10, 3, sk.far); }
    c.fillStyle = sk.mistA; c.fillRect(0, 138, W, 14); c.fillStyle = sk.mistB; c.fillRect(0, 146, W, 10);
    if (sk.scene === "rocky") [[20, 30], [96, 24], [170, 34]].forEach(([x, h], k) => { const xx = (x + idx * 31) % 200; fr(xx, DECK - h, 26, h, sk.stone); fr(xx + 4, DECK - h - 6, 16, 6, sk.stone); fr(xx + 2, DECK - h, 6, h, sk.rockLight); fr(xx + 20, DECK - h, 6, h, sk.stoneDark); fr(xx + 6, DECK - h - 6, 6, 2, sk.moss); });
    if (sk.scene === "canyon") { fr(0, 60, 18, DECK - 60, sk.stone); fr(206, 70, 18, DECK - 70, sk.stone); for (let y = 66; y < DECK; y += 9) { fr(2, y, 12, 1, sk.stoneDark); fr(208, y + 4, 12, 1, sk.stoneDark); } }
    if (sk.scene === "mud") { c.fillStyle = sk.mudDark; for (let k = 0; k < 6; k++) { const x = (k * 41 + idx * 13) % W; for (let i = 0; i < 18; i++) c.fillRect(x + i * 2, DECK - 30 + Math.round(i * 0.9), 2, 1); } }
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
      fr(mx - 60, 22, 126, 4, sk.mast); ArcadeKit.pirateSail(c, mx - 56, 26, 118, 50, 5, null, true);
      fr(mx - 50, 84, 106, 4, sk.mast); ArcadeKit.pirateSail(c, mx - 46, 88, 98, 38, 4);
      fr(mx - 8, 14, 22, 6, sk.mastDark || "#3d2714");   // fighting top up high
      ArcadeKit.jollyRoger(c, mx + 7, 14, 1, null, true);   // the Jolly Roger flying from the main mast
      c.fillStyle = sk.rope; for (let k = -3; k <= 3; k++) { if (!k) continue; const fx = mx + 2 + k * 26; for (let i = 0; i <= 40; i++) { const t = i / 40; c.fillRect(Math.round(mx + 2 + (fx - mx - 2) * t), Math.round(20 + (174 - 20) * t), 1, 1); } }
      for (let y = 60; y < 176; y += 12) { const t = (y - 20) / 154; c.fillRect(Math.round(mx + 2 - 78 * t), y, Math.round(156 * t), 1); }   // ratlines across the shrouds
    } else masts.forEach(([mx, s]) => {
      c.fillStyle = sk.mast; c.fillRect(mx, 13, 4, DECK - 13);
      // big dark pirate sails: a topsail and a huge main sail with the faded skull, the Jolly Roger at the top
      fr(mx - 34 * s, 30, 72 * s, 3, sk.mast); ArcadeKit.pirateSail(c, mx - 32 * s, 33, 68 * s, 26 * s, 3);
      fr(mx - 44 * s, 36 + 28 * s, 92 * s, 3, sk.mast); ArcadeKit.pirateSail(c, mx - 42 * s, 39 + 28 * s, 88 * s, 48 * s, 5, null, true);
      ArcadeKit.jollyRoger(c, mx + 4, 15, 1, null, true);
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
        fr(170, 150, 54, 4, sk.mast); c.fillStyle = sk.sail; for (let i = 0; i < 40; i++) c.fillRect(190 - Math.floor(i * 0.9), 60 + i * 2, Math.floor(i * 0.9) + 2, 2); c.fillStyle = sk.sailShade; for (let i = 0; i < 40; i += 6) c.fillRect(190 - Math.floor(i * 0.9), 60 + i * 2, Math.floor(i * 0.9) + 2, 1);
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
    // vipers: "rest" (coiled, still bites if you walk into it) -> "hiss" (head up, SSS!) -> "lunge" (strikes forward, to the left)
    function viperState(v, f) { if (!hazards) return "rest"; const p = (((f == null ? G.S.frame : f) + (v.phase || 0)) % v.period + v.period) % v.period, K = G.K;
      return p >= v.period - K.viperLunge ? "lunge" : p >= v.period - K.viperLunge - K.viperHiss ? "hiss" : "rest"; }
    // falling rocks: a shadow grows on the trail for 60 frames, then the rock drops (it reaches the trail in 9 frames and sits there 3 more), then crumbles to dust
    function fallState(fl, f) { if (!hazards) return { st: "none" }; const p = (((f == null ? G.S.frame : f) + (fl.phase || 0)) % fl.period + fl.period) % fl.period;
      return p < 60 ? { st: "shadow", k: p / 60 } : p < 72 ? { st: "fall", y: 26 + (DECK - 26) * Math.min(1, (p - 60) / 9) } : p < 90 ? { st: "dust", k: (p - 72) / 18 } : { st: "none" }; }
    // a viper strikes toward whichever side Rex is on; it picks the side while coiled, so it never turns in the middle of a strike
    const vDirs = new Map();   // per run (the layout data stays untouched)
    function viperDir(v) { if (viperState(v) === "rest" || !vDirs.has(v)) vDirs.set(v, rex.x < v.x ? -1 : 1); return vDirs.get(v); }
    function hitHazards() {
      if (rex.inv > 0 || !hazards) return null; const x1 = rex.x - 3, x2 = rex.x + 3, y1 = rex.y - 13, y2 = rex.y - 1;
      for (const v of scr().vipers || []) { const st = viperState(v), d = viperDir(v), reach = st === "lunge" ? 17 : 7, bx1 = d < 0 ? v.x - reach : v.x - 5, bx2 = d < 0 ? v.x + 5 : v.x + reach, by1 = DECK - (st === "lunge" ? 14 : st === "hiss" ? 9 : 5);
        if (x2 > bx1 && x1 < bx2 && y2 > by1 && y1 < DECK) return { x: v.x, text: "OUCH!" }; }
      for (const fl of scr().falls || []) { const s2 = fallState(fl); if (s2.st === "fall" && Math.abs(rex.x - fl.x) < 8 && s2.y > y1 && s2.y - 10 < y2) return { x: fl.x, text: "BONK!" }; }
      return null;
    }
    const inQuick = x => (scr().quick || []).some(q => x > q.x1 + 2 && x < q.x2 - 2);
    const inHole = x => (scr().holes || []).some(h => x > h.x1 + 2 && x < h.x2 - 2 && trapState(h) === "open");
    // Joe t397u: the walls of the pit (or bridge gap) a roller just dropped into; it stays between them as it falls out of sight, so it can never pop back up beside the pit
    const pitAt = x => { for (const bg of scr().bridges || []) for (const g of bg.gaps || []) if (x > g[0] && x < g[1]) return [g[0] + 5, Math.max(g[0] + 5, g[1] - 5)];
      const hs = scr().holes || [], h = hs.find(q => x > q.x1 && x < q.x2) || hs.slice().sort((p, q) => Math.min(Math.abs(x - p.x1), Math.abs(x - p.x2)) - Math.min(Math.abs(x - q.x1), Math.abs(x - q.x2)))[0];   // (just past the lip: the nearest pit)
      return h ? [h.x1 + 5, Math.max(h.x1 + 5, h.x2 - 5)] : [x, x]; };
    const crateAt = x => (scr().crates || []).find(k => x > k.x - 3 && x < k.x + k.w + 3);
    function supportY(x) { const k = crateAt(x); if (k) return DECK - k.h; const by = bridgeY(x); if (by !== undefined) return by; if (floatAt(x)) return DECK - 1; return inHole(x) ? null : DECK; }
    function ropeEnd(rp, f) { const a = rp.amp * Math.sin((f + (rp.phase || 0)) * 2 * Math.PI / rp.period); return { x: rp.px + rp.len * Math.sin(a), y: rp.py + rp.len * Math.cos(a), a }; }
    function resetBarrels() {
      barrels = []; const bs = scr().barrels; if (!bs || !bs.count) return;
      for (let i = 0; i < bs.count; i++) barrels.push({ x: W + 10, y: DECK - BR, vy: 0, rot: 0, dir: -1, delay: 60 + i * (bs.stagger != null ? bs.stagger : G.K.barrelGap), live: false, id: Math.random(), mk: i });   // mk: which monkey throws this one   // (barrels.stagger: the gap between the first throws, Joe t340u)
      if (bs.opening && barrels.length) Object.assign(barrels[0], { live: true, x: bs.opening, delay: 0, turned: false });   // Joe t236u (LM6.1 screen 1 only: barrels.opening = x): the first roller is already out and rolling at the start, no waiting for it to cross the screen
    }
    function respawn() { rex.x = 16; rex.y = DECK; rex.vx = 0; rex.vy = 0; rex.state = "ground"; rex.ropeFly = false; rex.rope = null; rex.noGrab = null; rex.over = []; rex.face = 1; rex.needJumpUp = false; time = G.K.timeLimit * 60; resetBarrels(); }
    function takeJump() { const i = G.input; if (!(i.jumpTap || i.jumpQ > 0)) return false; i.jumpTap = false; i.jumpQ = 0; return true; }
    function letGo() {
      const K = G.K, i = G.input, e = ropeEnd(rex.rope, G.S.frame), nxt = ropeEnd(rex.rope, G.S.frame + 1);
      const dx = (i.right ? 1 : 0) - (i.left ? 1 : 0), dir = dx || Math.sign(nxt.x - e.x) || rex.face;
      rex.state = "air"; rex.vx = dir * K.releaseVX; rex.vy = K.releaseVY; rex.face = dir;
      rex.noGrab = rex.rope; rex.rope = null; rex.regrab = K.regrabFrames; rex.needJumpUp = !!i.jump; i.jumpTap = false; i.jumpQ = 0; G.sfx("jump");
      rex.ropeFly = true;   // Joe t407u: flying off a rope; the left edge is a wall until he lands (see the screen flips)
    }
    function goScreen(i, x) { scrI = i; rex.x = x; rex.noGrab = null; resetBarrels(); G.sfx("step"); }
    function blockCrates(nx, yRef) {
      // crates are solid from the side unless Rex is above them (yRef: where his feet were before this frame's fall, so a thin stepping stone still catches a landing)
      const fy = yRef == null ? rex.y : yRef;
      for (const k of scr().crates || []) { const top = DECK - k.h;
        if (fy > top + 1 && nx + 3 > k.x && nx - 3 < k.x + k.w) return rex.x <= k.x ? k.x - 3 : k.x + k.w + 3; }
      return nx;
    }
    // Joe t402u: a monkey's coconut is aimed at roughly where Rex is when it's thrown. Same upward kick as before (vy0); this finds the sideways speed that brings
    // the arc down at x tx (on the bridge there, else the deck; a spot over a pit still counts the deck so it falls in). null = out of reach: keep the default toss
    const COCO_SPREAD = 3, COCO_VMAX = 3.2;   // spread: +-3 px (half Rex's 6 px width), random each throw; VMAX: the fastest sideways throw (the old long lobs went up to ~3.4)
    function aimCoconut(x0, y0, vy0, tx) {
      const by = bridgeY(tx), ly = (by != null ? by : DECK) - BR, g = G.K.gravity; let y = y0, vy = vy0, t = 0;
      while (t < 400 && !(vy > 0 && y >= ly)) { vy += g; y += vy; t++; }
      const vx = (tx - x0) / Math.max(t, 1); return Math.abs(vx) > COCO_VMAX ? null : vx;
    }
    function updateBarrels() {
      const bs0 = scr().barrels; if (!(bs0 || barrels.length) || !hazards) return; const sp = ((bs0 && bs0.speed) || 0) * G.K.speedMul;
      barrels.forEach(bl => { const bs = bl.coco ? { kind: "coconut" } : bs0; if (!bs) return;   // (bl.coco: a QA coconut let go on any screen)
        if (!bl.live) { if (bs.kind === "boar" && barrels.some(o => o !== bl && o.live)) return;   // one boar at a time: the next one only counts down once the last is gone (also while it is off-screen turning)
          // Joe t340u (LM6.3 last screen only: screen.safe = { x2, off }): while Rex is on the start ledge (x < x2), or his state is one of off (hanging on a rope / in the air), the monkeys hold their coconuts and the wait stops counting down; the next throw is 30+ frames after he is back on his feet away from the ledge
          if (bs.kind === "coconut" && scr().safe && (rex.x < scr().safe.x2 || (scr().safe.off || []).includes(rex.state))) { bl.delay = Math.max(bl.delay, 30); return; }
          if (--bl.delay <= 0) { bl.live = true; bl.x = scr().captain && bs.kind !== "boar" && bs.kind !== "bird" ? scr().captain.x - 10 : W + 8; bl.y = DECK - BR; bl.vy = 0; bl.dir = -1; bl.turned = false; bl.sunk = null; bl.hopSp = 1; bl.bounce = false;
          const ms = scr().monkeys; if (bs.kind === "coconut" && ms && ms.length) { const m = ms[(bl.mk || 0) % ms.length]; bl.x = m.x; bl.y = m.y + 8; bl.vy = -0.9; bl.from = m.x; bl.rest = 0; bl.bounced = false;
            bl.dir = rex.x < m.x ? -1 : 1; bl.vx = bl.dir * G.K.coconutSpeed * (G.K.speedMul || 1); G.sfx("throw");
            const ca = G.K.coconutArc; if (ca) { const n = ((bl.mk || 0) + 3 * (bl.thr = (bl.thr || 0) + 1) - 3) % ca.mult.length, mu = ca.mult[n] * (0.92 + G.rng() * 0.16);   /* (per-barrel counter, so snapshots and replays throw the same) */ bl.vy = ca.vy; bl.vx *= mu; }   // Joe t235u (LM6.1 only: knob coconutArc): the monkey lobs it up in a little arc   // Joe 2026-12-02 pm: the monkey THROWS it toward whichever side Rex is on at that moment
            const av = aimCoconut(bl.x, bl.y, bl.vy, rex.x + (G.rng() * 2 - 1) * COCO_SPREAD); if (av != null) { bl.vx = av; bl.dir = av < 0 ? -1 : 1; } }   // Joe t402u: the monkey aims: the arc lands about where Rex stands at the moment of the throw (no leading him), give or take COCO_SPREAD px, so a kid who keeps moving or steps aside dodges it; out of reach = the old default toss
          if (bs.kind === "bird") bl.y = DECK - 9;
          if (bs.kind === "boar") G.sfx("hit"); } return; }
        if (bs.kind === "bird") {   // a jungle bird swooping low along the trail: it flies over pits and gaps (jump it)
          bl.x += bl.dir * sp; bl.rot++; const by = bridgeY(bl.x); if (by != null) bl.y = by - 9; else if (by === undefined) bl.y = DECK - 9;
          if (bl.x < -12) { bl.live = false; bl.delay = G.K.barrelGap + Math.floor(G.rng() * G.K.barrelJitter); }
          return;
        }
        if (bs.kind === "coconut") {   // Joe 2026-12-02 (LM6.3): a coconut just obeys gravity. It drops from the monkey, bounces a little where it lands,
          // rolls a short way and slows to a stop (no steering toward Rex, no hopping over pits: over a pit or a bridge gap it falls in), then it's gone
          const g = G.K.gravity, by = bridgeY(bl.x), solid = by === null ? false : by !== undefined ? true : (!inHole(bl.x) || !!floatAt(bl.x)), ground = (by != null ? by : DECK) - BR;
          bl.vx = bl.vx || 0;
          if (bl.sunk) { bl.vy += g; bl.y += bl.vy; bl.x = clamp(bl.x + bl.vx, bl.sunk[0], bl.sunk[1]); bl.rot++;   // Joe t397u: fell into a pit: it drops out of sight between the pit walls and is gone (it used to pop back up beside the pit)
            if (bl.y > H + 10) { bl.live = false; bl.sunk = null; bl.rest = 0; bl.bounced = false; bl.vx = 0; bl.delay = (bs0 && bs0.gap != null ? bs0.gap : G.K.barrelGap) + Math.floor(G.rng() * (bs0 && bs0.jitter != null ? bs0.jitter : G.K.barrelJitter)); } return; }
          if ((!solid && bl.y >= ground && bl.vy > 0) || bl.y > ground + 1) { bl.sunk = pitAt(bl.x); return; }   // dropped below the deck: it's in a pit
          bl.x += bl.vx;
          const sz = scr().safe; if (sz && bl.vx < 0 && bl.x < sz.x2) { G.fx("spark", bl.x, bl.y); bl.live = false; bl.vx = 0; bl.rest = 0; bl.bounced = false; bl.delay = (bs0 && bs0.gap != null ? bs0.gap : G.K.barrelGap) + Math.floor(G.rng() * (bs0 && bs0.jitter != null ? bs0.jitter : G.K.barrelJitter)); return; }   // Joe t340u: a coconut never rolls onto the start ledge (one that lands on its lip just pops)
          const k = (scr().crates || []).find(q => bl.x + 3 > q.x && bl.x - 3 < q.x + q.w && bl.y > DECK - q.h - 2);
          if (k) { bl.x = bl.vx > 0 ? k.x - 3 : k.x + k.w + 3; bl.vx = -bl.vx * 0.5; }   // a crate in the way: it bumps off it
          if (bl.y < ground - 0.01 || bl.vy < 0 || !solid) {   // in the air (or over a pit): fall
            bl.vy += g; bl.y += bl.vy;
            if (solid && bl.y >= ground && bl.vy > 0) {
              bl.y = ground;
              if (bl.vy > 1.1) { bl.vy = -bl.vy * 0.38; if (!bl.bounced) { bl.bounced = true; G.sfx("bump"); } }   // bonk: a small bounce, still heading the way it was thrown
              else bl.vy = 0;
            }
          } else { bl.y = ground; bl.vy = 0; bl.vx *= G.K.coconutFric; if (Math.abs(bl.vx) < 0.06) { bl.vx = 0; bl.rest = (bl.rest || 0) + 1; } }
          if (bl.vx) bl.rot += Math.abs(bl.vx) > 0.2 ? 1 : 0;
          if (bl.rest > 60 || bl.x < -12 || bl.x > W + 12 || bl.y > H + 10) { bl.live = false; bl.rest = 0; bl.bounced = false; bl.vx = 0; bl.delay = (bs0 && bs0.gap != null ? bs0.gap : G.K.barrelGap) + Math.floor(G.rng() * (bs0 && bs0.jitter != null ? bs0.jitter : G.K.barrelJitter)); }   // (barrels.gap / barrels.jitter: this screen's own wait between throws, Joe t340u)
          return;
        }
        // a boar that charged past Rex keeps going off the left side, turns around off-screen and charges back (once), then runs off the right side
        if (bs.kind === "boar" && !bl.turned && bl.dir < 0 && bl.x < (G.K.boarTurnX != null ? G.K.boarTurnX : -80)) { bl.turned = true; bl.dir = 1; G.sfx("hit"); }   // Joe t242u/t243u (every boar): its momentum carries it far past Rex, off the left of the screen, before it stops, turns and charges back (was: turned 34 px past Rex, still on screen)
        if (bl.sunk) { bl.x = clamp(bl.x + bl.dir * sp * 0.5, bl.sunk[0], bl.sunk[1]); bl.rot++; bl.vy += G.K.gravity; bl.y += bl.vy;   // Joe t397u: one that fell into a pit drops out of sight between its walls (never back up beside it)
          if (bl.y > H + 10) { bl.live = false; bl.sunk = null; bl.delay = (bs.gap || G.K.barrelGap) + Math.floor(G.rng() * G.K.barrelJitter); } return; }
        bl.x += bl.dir * sp * (bl.turned ? (G.K.boarBack || 0.8) : 1) * (bl.hopSp || 1); bl.rot++;
        const by = bridgeY(bl.x), ground = (by != null ? by : DECK) - BR;
        if (bl.y >= ground - 0.01) {   // rolling: hop when a crate or hole is just ahead (in the way it's rolling)
          const d = bl.dir || -1, ahead = bl.x + d * 10, k = (scr().crates || []).find(q => ahead < q.x + q.w + (d > 0 ? 4 : 0) && ahead > q.x - (d < 0 ? 4 : 0)),
            h = (scr().holes || []).find(q => d < 0 ? (ahead < q.x2 && ahead > q.x2 - 4) : (ahead > q.x1 && ahead < q.x1 + 4));
          if (k || h) bl.vy = G.K.barrelHopV;
          // boulders bounce clear over a narrow pit (a hop high and long enough to land on the far side) instead of dropping in
          // Joe t397u: every roller (barrels, logs, boulders, boars) bounds clear over a pit up to 48 px wide: a hop sized to land past the far edge.
          // (The old fixed hop came down inside the pit, so a barrel or log dropped in, then popped back up beside it and kept rolling.) A hop that would
          // need to go higher than hopTop stays at hopTop and covers the gap with a slightly quicker bound instead, so it never sails up past the trees.
          if (h && h.x2 - h.x1 <= 48) { const vx = Math.max(0.2, sp * (bl.turned ? (G.K.boarBack || 0.8) : 1)), dist = (d < 0 ? bl.x - h.x1 : h.x2 - bl.x) + 8, top = G.K.hopTop || 3.2;
            let T = dist / vx, vy = G.K.gravity * T / 2; if (vy > top) { vy = top; T = 2 * top / G.K.gravity; bl.hopSp = dist / T / vx; } else bl.hopSp = 1;
            bl.vy = -Math.max(-G.K.barrelHopV, vy); bl.bounce = true; }
        }
        if (by != null && bl.y >= ground - 3 && bl.vy >= 0) { bl.y = ground; bl.vy = 0; }   // rolling along a swaying bridge
        else if (bl.vy !== 0 || bl.y < ground) { bl.vy += G.K.gravity; bl.y += bl.vy; if (bl.y >= ground) { if (by === null || (by === undefined && inHole(bl.x)) || bl.y - bl.vy > ground + 1) { bl.sunk = pitAt(bl.x); bl.hopSp = 1; } else { bl.y = ground; bl.vy = 0; bl.bounce = false; bl.hopSp = 1; } } }   // Joe t397u: over a pit it drops in for good (bl.sunk)
        if (bs.kind === "boar" ? (bl.turned && bl.x > W + 12) || bl.y > H + 10 : (bl.x < -12 || bl.x > W + 12 || bl.y > H + 10)) { bl.live = false; bl.delay = (bs.gap || G.K.barrelGap) + Math.floor(G.rng() * G.K.barrelJitter);   // (a boar that has not turned yet is NOT removed at the left edge; it despawns only after it came back and left on the right)
          if (bs.kind === "boar") barrels.forEach(o => { if (o !== bl && !o.live) o.delay = bl.delay; }); }   // the next boar waits a full gap after this one is completely gone   // (barrels.gap: a longer wait before the next one, Joe t241u)
      });
    }
    function hitBarrel() {
      if (rex.inv > 0) return null; const x1 = rex.x - 3, x2 = rex.x + 3, y1 = rex.y - 13, y2 = rex.y - 1, r = G.K.hitR;
      const kd = (scr().barrels || {}).kind, rr = kd === "boar" ? 5.5 : kd === "boulder" ? 4.6 : kd === "bird" ? 4 : r;
      return barrels.find(bl => bl.live && !bl.sunk && !(bl.rest > 0) && (() => { const r = rr, nx = clamp(bl.x, x1, x2), ny = clamp(bl.y, y1, y2), dx = bl.x - nx, dy = bl.y - ny; return dx * dx + dy * dy < r * r; })());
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
        const mud = !!scr().mud, qs = rex.y >= DECK - 0.5 && inQuick(rex.x), spd = mud ? K.slideSpeed * (dx > 0 ? 1.2 : dx < 0 ? 0.65 : 1) : K.runSpeed * (qs ? (K.quickSlow || 0.4) : 1);
        rex.quick = qs; rex.mud = mud; const dxe = mud ? 1 : dx;   // on the mud slide Rex can't stop: always sliding downhill (to the right)
        if (qs && takeJump()) { /* Joe 2026-12-02 pm: no jumping while stuck in quicksand (the press is simply used up, so it can't fire the moment he wades out) */ }
        else if (takeJump()) { rex.state = "air"; rex.vy = K.jumpV; rex.vx = dxe * spd; rex.over = []; if (dxe) rex.face = dxe; G.sfx("jump"); }
        else {
          if (dxe) { rex.face = dxe; rex.x = blockCrates(rex.x + dxe * spd); rex.anim += qs ? ((G.S.frame & 1) ? 1 : 0) : 1; } else rex.anim = 0;
          const sy = supportY(rex.x); if (sy == null || sy > rex.y + 1) { rex.state = "air"; rex.vy = 0; rex.vx = dx * K.runSpeed * 0.7; rex.over = []; } else rex.y = sy;
        }
      } else {
        const py = rex.y; rex.vy = Math.min(rex.vy + K.gravity, 4); rex.y += rex.vy; rex.x = blockCrates(rex.x + rex.vx, py);
        if (rex.vy > 0) { const sy = supportY(rex.x); if (sy != null && py <= sy + 0.01 && rex.y >= sy) { rex.y = sy; rex.state = "ground"; rex.vx = 0; rex.landedT = 6; rex.noGrab = null; } }
        if (rex.needJumpUp && !inp.jump) rex.needJumpUp = false;   // after a release, don't grab again until JUMP is let up (avoids getting stuck with the key still held)
        if (rex.regrab <= 0 && !rex.needJumpUp) for (const rp of scr().ropes || []) { if (rp === rex.noGrab) continue; const e = ropeEnd(rp, G.S.frame); if (Math.hypot(e.x - rex.x, e.y - (rex.y - 14)) < K.grabR) { rex.state = "hang"; rex.rope = rp; rex.vx = 0; rex.vy = 0; G.sfx("grab"); if (takeJump()) letGo(); break; } }
        barrels.forEach(bl => { if (bl.live && !bl.sunk && !rex.over.includes(bl.id) && Math.abs(bl.x - rex.x) < 6 && bl.y > rex.y) rex.over.push(bl.id); });
        if (rex.y > DECK + (scr().bridges ? 18 : 8)) return G.die("fall", null, layout.skin.scene === "river" ? "SPLASH!" : null);
      }
      // screen flips (Pitfall style). Joe t324u: while Rex is hanging, the rope can swing him past an edge
      // (LM6.3 last screen, first rope reaches x about -5). goScreen does not drop the rope, so the next frames
      // kept flipping backward until the first screen. Stay on this screen until he lets go.
      // Joe t407u (Level 6, and every rope level): letting go while the rope swings back throws Rex backward, and near the left side
      // he flew past the edge in the air and landed on the previous screen. Rope swings only ever carry him forward now: from the
      // moment he lets go until his feet touch down again, the left edge is a wall (he drops straight down there instead).
      if (rex.state !== "hang" && rex.ropeFly) {
        if (rex.x < 3) { rex.x = 3; if (rex.vx < 0) rex.vx = 0; }
        if (rex.state === "ground") rex.ropeFly = false;   // landed (this frame's landing is still held at the edge); from here walking back works as always
      }
      if (rex.state !== "hang") {
        if (rex.x > W - 3) { if (scrI < last) goScreen(scrI + 1, 6); else rex.x = W - 3; }
        if (rex.x < 3) { if (scrI > 0) goScreen(scrI - 1, W - 6); else rex.x = 3; }
      }
      const hb = hitBarrel(); if (hb) { rex.over = []; return G.die("hit", hb.x); }
      const hz = hitHazards(); if (hz) { rex.over = []; return G.die("hit", hz.x, hz.text); }
      if (rex.landedT > 0 && --rex.landedT === 0 && rex.over.length) { const n = rex.over.length; rex.over = []; G.S.jumps += n; G.bonus(K.jumpPoints * n, rex.x, rex.y - 18); }
      coins.forEach((c, i) => { if (!c.got && c.scr === scrI && Math.abs(c.x - rex.x) < 8 && Math.abs(c.y - (rex.y - 8)) < 11) { c.got = true; G.coin(c.x, c.y, i); } });
      const cap = scr().captain; if (cap && rex.state === "ground" && rex.x >= cap.x - 16) { barrels = []; G.win(); }
      const gl = scrI === last && scr().goal; if (gl && rex.state === "ground" && rex.x >= gl.x - 8) { barrels = []; G.win(); }
    }
    // Pete in his rowboat at the lagoon shore, the ruby chest on board; when rowing, the oars dip and the boat pulls away
    function drawBoat(b, x, f, rowing) {
      const sk = layout.skin, y = DECK + 6 + Math.round(Math.sin(f / 14) * 1), oar = rowing ? Math.sin(f / 6) : 0;
      b.save(); b.beginPath(); b.rect(0, 0, W, y - 1); b.clip(); spr(b, ArcadeKit.SPR.cap, x - 7, y - 21, rowing ? false : true); b.restore();
      spr(b, ArcadeKit.SPR.parrot, x + 3, y - 18, rowing ? false : true);
      spr(b, SP.chest, x + 6, y - 9, false, CHEST_PAL);
      b.fillStyle = sk.boat; b.fillRect(x - 14, y - 2, 30, 6); b.fillRect(x - 11, y + 4, 24, 2); b.fillStyle = sk.boatDark; b.fillRect(x - 14, y - 2, 30, 1); b.fillRect(x - 11, y + 5, 24, 1);
      b.fillStyle = sk.boatDark; for (let i = 0; i < 8; i++) b.fillRect(Math.round(x - 2 - i * (1.6 + oar * 0.6)), Math.round(y - 6 + i * 1.2), 1, 1);
      b.fillStyle = sk.lagoonHi; b.fillRect(x - 18, y + 3, 4, 1); b.fillRect(x + 16, y + 2, 4, 1); if (rowing) { b.fillRect(x - 26, y + 4, 6, 1); b.fillRect(x - 34, y + 3, 4, 1); }
    }
    const hooks = {
      knobs: DEFAULT_KNOBS, rex,
      coinTotal: () => coins.length,
      tilt: () => (scr().mud ? (layout.mudTilt != null ? layout.mudTilt : 0.07) : 0),   // the mud slide is drawn tipped downhill (to the right)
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
            const bs = scr().barrels, ms0 = scr().monkeys.length, soon = hazards && barrels.some(bl => !bl.live && bl.delay < 24 && (bl.mk || 0) % ms0 === i), arm = soon ? ((f >> 2) & 1) : 0, x = m.x - 6, y = m.y;
            b.fillStyle = "#7a4a22"; b.fillRect(x + 2, y + 2, 8, 8); b.fillRect(x + 3, y - 3, 6, 6); b.fillStyle = "#e0b48a"; b.fillRect(x + 4, y - 1, 4, 3); b.fillRect(x + 4, y + 4, 4, 4);
            b.fillStyle = "#1a1a1a"; b.fillRect(x + 4, y - 2, 1, 1); b.fillRect(x + 7, y - 2, 1, 1); b.fillStyle = "#7a4a22"; b.fillRect(x + 10, y - 4 - arm * 2, 2, 7); b.fillRect(x, y + 6, 2, 6); b.fillRect(x - 3, y + 11, 4, 1);
            if (soon) { b.fillStyle = "#6b4220"; b.fillRect(x + 9, y - 8 - arm * 2, 5, 5); b.fillStyle = "#3a2412"; b.fillRect(x + 10, y - 7 - arm * 2, 1, 1); } });
          const bs = scr().barrels; if (bs && bs.kind === "boar" && hazards && barrels.some(bl => !bl.live && bl.delay < 45) && (f >> 3) & 1) {   // the boar is coming!
            b.fillStyle = "#ffd23f"; b.fillRect(W - 10, DECK - 30, 3, 10); b.fillRect(W - 10, DECK - 17, 3, 3); b.fillStyle = "#c8a46a"; b.fillRect(W - 14, DECK - 5, 6, 3); b.fillRect(W - 8, DECK - 8, 5, 4); }
          if (bs && bs.kind === "boar" && hazards && barrels.some(bl => bl.live && bl.turned && bl.x < 10) && (f >> 3) & 1) {   // the boar is coming back from the left!
            b.fillStyle = "#ffd23f"; b.fillRect(7, DECK - 30, 3, 10); b.fillRect(7, DECK - 17, 3, 3); }
        }
        if (sk.mountain) {
          (scr().falls || []).forEach(fl => { const s2 = fallState(fl);   // shadow first, then the rock, then a puff of dust
            b.fillStyle = sk.stoneDark; b.fillRect(fl.x - 10, 25, 20, 3); b.fillStyle = sk.stone; b.fillRect(fl.x - 9, 25, 18, 1);   // a rocky ledge up the slope
            if (s2.st === "shadow" || s2.st === "fall") { const k = s2.st === "fall" ? 1 : s2.k, w = Math.round(3 + 9 * k); b.fillStyle = "rgba(0,0,0," + (0.25 + 0.35 * k).toFixed(2) + ")"; b.fillRect(fl.x - w, DECK - 1, w * 2, 3); b.fillRect(fl.x - w + 2, DECK - 2, w * 2 - 4, 5); }
            if (s2.st === "shadow") { const jig = s2.k > 0.4 ? ((f >> 1) & 1) : 0; b.fillStyle = sk.stoneDark; b.fillRect(fl.x - 5 + jig, 18, 10, 8); b.fillStyle = sk.stone; b.fillRect(fl.x - 4 + jig, 17, 8, 7); }   // the rock teeters at the top of the screen
            if (s2.st === "shadow" && s2.k > 0.5 && (f >> 3) & 1) { b.fillStyle = "#ffd23f"; b.fillRect(fl.x - 1, 30, 2, 6); b.fillRect(fl.x - 1, 38, 2, 2); }
            if (s2.st === "fall") { const y = Math.round(s2.y); b.fillStyle = sk.stoneDark; b.fillRect(fl.x - 5, y - 9, 10, 9); b.fillStyle = sk.stone; b.fillRect(fl.x - 4, y - 10, 8, 8); b.fillStyle = sk.rockLight; b.fillRect(fl.x - 3, y - 9, 3, 2); }
            if (s2.st === "dust") { b.fillStyle = "rgba(220,200,160," + (0.8 - 0.7 * s2.k).toFixed(2) + ")"; for (let i = 0; i < 6; i++) b.fillRect(Math.round(fl.x - 8 + i * 3 + (i & 1 ? s2.k * 6 : -s2.k * 6)), Math.round(DECK - 3 - s2.k * 8 - (i % 3) * 2), 3, 2);
              b.fillStyle = sk.stoneDark; [-6, -1, 4].forEach(dx2 => b.fillRect(fl.x + dx2 + Math.round(dx2 * s2.k), DECK - 2, 2, 2)); }
          });
          (scr().vipers || []).forEach(v => { const st = viperState(v), x = v.x, wig = (f >> 3) & 1;   // a green snake coiled in the grass (no fangs, no blood: a cartoon "chomp")
            b.fillStyle = sk.viper; b.fillRect(x - 6, DECK - 3, 12, 3); b.fillRect(x - 4, DECK - 5, 9, 2); b.fillStyle = sk.viperDark; for (let i = -5; i < 6; i += 3) b.fillRect(x + i, DECK - 3, 1, 1); b.fillRect(x - 6, DECK - 1, 12, 1);
            b.fillStyle = sk.viperBelly; b.fillRect(x + 4, DECK - 2, 3, 1);
            const vd = viperDir(v), hx = x + vd * (st === "lunge" ? 15 : 6) + (vd > 0 ? -2 : 0), hy = st === "lunge" ? DECK - 13 : st === "hiss" ? DECK - 10 : DECK - 6;
            if (st !== "rest") { b.fillStyle = sk.viper; for (let i = 0; i <= 6; i++) b.fillRect(Math.round(x - 3 + (hx - x + 3) * i / 6), Math.round(DECK - 4 + (hy - DECK + 4) * i / 6), 3, 3); }
            b.fillStyle = sk.viper; b.fillRect(hx - 2, hy - 1, 6, 4); b.fillStyle = "#1a1a1a"; b.fillRect(hx - 1, hy, 1, 1); b.fillRect(hx + 2, hy, 1, 1);
            if (st === "lunge" || (st === "hiss" && wig)) { b.fillStyle = "#e74c3c"; const tx = vd < 0 ? hx - 4 : hx + 6; b.fillRect(tx, hy + 2, 2, 1); b.fillRect(vd < 0 ? tx - 1 : tx + 2, hy + 1 + wig, 1, 1); }
            if (st === "hiss") { b.font = G.fontS; b.fillStyle = "#000"; b.fillText("SSS!", x - 9, DECK - 17); b.fillStyle = "#c8f08a"; b.fillText("SSS!", x - 10, DECK - 18); }
          });
          if (rex.mud && rex.state === "ground" && G.S.mode === "play") { b.fillStyle = sk.mudHi; for (let i = 0; i < 4; i++) b.fillRect(Math.round(rex.x) - 6 - i * 3, DECK - 2 - ((f + i * 3) % 6 < 3 ? 2 : 0) - i, 2, 2); }
          if (scr().mud) { b.fillStyle = sk.mudHi; for (let k = 0; k < 5; k++) { const x = W - ((f * 3 + k * 53) % (W + 20)); b.fillRect(x, DECK + 4 + (k % 3) * 2, 8, 1); } }
          const bt = scr().boat; if (bt && !(G.S.mode === "win" && layout.boatExit)) drawBoat(b, bt.x, f, false);
        }
        (scr().ropes || []).forEach(rp => { const e = rex.state === "hang" && rex.rope === rp ? ropeEnd(rp, f) : ropeEnd(rp, f);
          if (sk.jungle) {   // a jungle vine hanging from a branch, with leaves along it
            const n = 40; for (let i = 0; i <= n; i++) { const vx = Math.round(rp.px + (e.x - rp.px) * i / n), vy = Math.round(rp.py + (e.y - rp.py) * i / n); b.fillStyle = sk.vine; b.fillRect(vx, vy, 2, 2); if (i % 6 === 3) { b.fillStyle = sk.leaf; b.fillRect(vx + ((i >> 1) & 1 ? 2 : -3), vy, 3, 2); } }
            b.fillStyle = sk.trunk; b.fillRect(rp.px - 16, rp.py - 4, 32, 4); b.fillStyle = sk.leaf; b.fillRect(rp.px - 20, rp.py - 8, 12, 5); b.fillRect(rp.px + 8, rp.py - 8, 12, 5); b.fillStyle = sk.leafDark; b.fillRect(Math.round(e.x) - 2, Math.round(e.y), 4, 3); return;
          }
          b.fillStyle = layout.skin.ropeLine; const n = 40; for (let i = 0; i <= n; i++) b.fillRect(Math.round(rp.px + (e.x - rp.px) * i / n), Math.round(rp.py + (e.y - rp.py) * i / n), 1, 2);
          b.fillStyle = layout.skin.mast; b.fillRect(rp.px - 6, rp.py - 3, 12, 3); b.fillStyle = layout.skin.ropeKnot; b.fillRect(Math.round(e.x) - 1, Math.round(e.y), 3, 3); });
        coins.forEach(c => { if (!c.got && c.scr === scrI) G.drawCoin(c.x, c.y); });
        const kind0 = (scr().barrels || {}).kind;
        barrels.forEach(bl => { if (!bl.live || (bl.rest > 30 && (bl.rest >> 2) & 1)) return; const x = Math.round(bl.x), y = Math.round(bl.y), rt = (bl.rot >> 3) & 3, kind = bl.coco ? "coconut" : kind0;
          if (kind === "log") {   // a rolling log, end-on: bark ring, rings inside, turning
            b.fillStyle = sk.trunkDark; b.fillRect(x - 4, y - 3, 9, 7); b.fillRect(x - 3, y - 4, 7, 9); b.fillStyle = sk.trunkLight; b.fillRect(x - 2, y - 2, 5, 5); b.fillStyle = sk.trunk; b.fillRect(x - 1, y - 1, 3, 3);
            b.fillStyle = sk.trunkDark; b.fillRect(x + [0, 1, 0, -1][rt], y + [-1, 0, 1, 0][rt], 1, 1);
          } else if (kind === "coconut") { b.fillStyle = "#6b4220"; b.fillRect(x - 3, y - 3, 7, 7); b.fillRect(x - 4, y - 2, 9, 5); b.fillStyle = "#8a5a2b"; b.fillRect(x - 2, y - 3, 3, 1); b.fillStyle = "#2a1a0a"; b.fillRect(x - 1 + (rt & 1), y - 1, 1, 1); b.fillRect(x + 1, y - 1 + (rt >> 1), 1, 1); }
          else if (kind === "bird") {   // a red jungle bird flapping low along the trail
            const up = (bl.rot >> 3) & 1, fx = bl.dir > 0 ? -1 : 1; b.fillStyle = "#d8342c"; b.fillRect(x - 4, y - 2, 9, 4); b.fillStyle = "#ffd23f"; b.fillRect(x - 5 * fx - (fx > 0 ? 1 : 0), y - 1, 2, 2);
            b.fillStyle = "#1a1a1a"; b.fillRect(x - 3 * fx, y - 2, 1, 1); b.fillStyle = "#2f7ad8"; b.fillRect(x + 4 * fx - (fx > 0 ? 1 : 0), y - 1, 3, 2);
            b.fillStyle = "#a82420"; if (up) { b.fillRect(x - 2, y - 6, 5, 4); b.fillRect(x - 1, y - 8, 3, 2); } else { b.fillRect(x - 2, y + 2, 5, 3); b.fillRect(x - 1, y + 5, 3, 1); }
          } else if (kind === "boar") {   // a wild boar charging: bristly back, tusks, little legs going fast (drawn facing the way it runs)
            if (bl.dir > 0) { b.save(); b.translate(2 * x, 0); b.scale(-1, 1); }
            const leg = (G.S.frame >> 2) & 1, by = y + BR; b.fillStyle = "#5a3b2a"; b.fillRect(x - 8, by - 11, 17, 8); b.fillRect(x - 6, by - 12, 13, 1); b.fillStyle = "#3a2418"; for (let k = -5; k < 7; k += 2) b.fillRect(x + k, by - 13, 1, 2);
            b.fillStyle = "#6b4a36"; b.fillRect(x - 12, by - 10, 6, 6); b.fillStyle = "#c8907a"; b.fillRect(x - 14, by - 8, 3, 3); b.fillStyle = "#1a1a1a"; b.fillRect(x - 13, by - 7, 1, 1); b.fillRect(x - 10, by - 9, 1, 1);
            b.fillStyle = "#fff6c8"; b.fillRect(x - 13, by - 6, 1, 2); b.fillStyle = "#3a2418"; b.fillRect(x - 6 + leg * 2, by - 3, 2, 3); b.fillRect(x - 1 - leg * 2, by - 3, 2, 3); b.fillRect(x + 3 + leg * 2, by - 3, 2, 3); b.fillRect(x + 7 - leg, by - 3, 2, 3);
            b.fillRect(x + 9, by - 10, 2, 1); b.fillStyle = "#c8a46a"; if ((G.S.frame >> 1) & 1) { b.fillRect(x + 12, by - 2, 3, 2); b.fillRect(x + 16, by - 4, 2, 2); }
            if (bl.dir > 0) b.restore();
          } else if (kind === "boulder") {   // a round grey boulder bouncing down the slope
            b.fillStyle = sk.stoneDark; b.fillRect(x - 4, y - 4, 9, 9); b.fillRect(x - 5, y - 2, 11, 5); b.fillStyle = sk.stone; b.fillRect(x - 3, y - 4, 7, 7); b.fillRect(x - 4, y - 2, 9, 3);
            b.fillStyle = sk.rockLight; b.fillRect(x - 2 + [0, 2, 2, 0][rt], y - 3 + [0, 0, 2, 2][rt], 2, 2); b.fillStyle = sk.stoneDark; b.fillRect(x + [1, -1, -2, 1][rt], y + [1, 1, -1, -2][rt], 2, 1);
          } else spr(b, (bl.rot >> 3) & 1 ? SP.barrel2 : SP.barrel, bl.x - 4, bl.y - 4, false); });
        const cap = scr().captain; if (cap && G.S.mode !== "win") G.drawCaptain(cap.x, DECK, (f >> 4) & 1 ? "run" : "stand", true);
        if (scrI < last && (f >> 4) & 1) spr(b, SP.sign, W - 14, sk.jungle ? 150 : 158, false);
      },
      drawRex(b) {
        if (rex.state === "slide") {   // following Pete down the rope: hidden below the deck line
          return;   // drawn by drawWin, on top of the hatch slot, so the dark opening can fade him out
        }
        const st = rex.state === "hang" ? "hang" : rex.state === "air" ? "jump" : rex.mud && rex.state === "ground" ? ((G.S.frame >> 3) & 1 ? "walk" : "stand") : rex.anim ? "walk" : "stand";
        if (rex.quick && rex.state === "ground") {   // wading through quicksand: Rex sinks to his ankles
          b.save(); b.beginPath(); b.rect(0, 0, W, DECK); b.clip(); G.drawRex(st, rex.x, rex.y + 3, rex.face < 0, rex.anim); b.restore();
          b.fillStyle = layout.skin.quickDark; b.fillRect(Math.round(rex.x) - 6, DECK - 1, 12, 2); return; }
        G.drawRex(st, rex.x, rex.y, rex.face < 0, rex.anim);
      },
      drawFront(b) {
        // level intro (first READY only): Pete runs off to the right with the map, Rex calls after him
        if (layout.intro == null || G.S.mode !== "ready" || G.S.deaths || scrI !== 0) return;
        if (layout.introKind === "prints") { if (G.S.t > 15) G.bubble(Math.max(60, rex.x + 40), rex.y - 30, layout.intro); return; }
        const t = G.S.t, px = 60 + Math.max(0, t - 12) * 1.9;
        if (px < W + 16) { G.drawCaptain(px, DECK, (t >> 3) & 1 ? "run" : "stand", false); b.fillStyle = "#f6e7c4"; b.fillRect(Math.round(px) + 5, DECK - 12, 5, 4); b.fillStyle = "#a8703a"; b.fillRect(Math.round(px) + 5, DECK - 12, 5, 1); }
        if (t < 40) G.bubble(px, DECK - 34, layout.peteIntro != null ? layout.peteIntro : "HA HA! THE MAP BE MINE!");
        else if (t > 55) G.bubble(rex.x + 60, rex.y - 30, layout.intro);
      },
      winStep(t) {
        if (!layout.ropeExit) return;
        const cap = scr().captain || { x: 200 }, hatchX = cap.x - 2;
        if (t > 112 && rex.state !== "slide") { if (rex.x < hatchX - 1) { rex.x = Math.min(hatchX, rex.x + 1.2); rex.anim++; rex.face = 1; rex.state = "ground"; } else { rex.state = "slide"; rex.x = hatchX; rex.slideT = 0; } }
        else if (rex.state === "slide") { rex.slideT++; if (rex.slideT <= 8) rex.y -= 1.75; else rex.y += 1.3; rex.anim++; }   // hops up to the rope, then slides
      },
      drawWin(b, t) {
        if (scr().goal && !scr().captain && scr().boat && layout.boatExit) {   // Danger Mountain's end: Pete rows off across Shark Lagoon with the rubies
          const bx = scr().boat.x + Math.max(0, t - 40) * 0.3; drawBoat(b, bx, G.S.frame, t > 40);
          if (t > 6 && t < 130) G.bubble(Math.min(170, bx - 40), DECK - 36, (layout.capLine != null ? layout.capLine : "SO LONG, LAD!"));
          if (t > 130 && t < G.K.winFrames - 112) G.bubble(Math.min(170, rex.x), rex.y - 30, (layout.rexWinLine != null ? layout.rexWinLine : "HE'S GETTING AWAY!"));
          return;
        }
        if (scr().goal && !scr().captain) { if (layout.rexWinLine && t > 10 && t < 200) G.bubble(Math.min(170, rex.x), rex.y - 30, layout.rexWinLine); return; }
        if (layout.capExit === "climbUp") {   // Pete scrambles up the vines on Skull Rock and out of sight; Rex looks up at the rock
          const cap = scr().captain, vx = 214, y = t < 40 ? DECK : DECK - Math.min(220, (t - 40) * 1.4);
          if (t < 40) G.drawCaptain(cap.x, DECK, (t >> 3) & 1 ? "run" : "stand", true);
          else if (y > -10) G.drawCaptain(vx - (t < 50 ? (vx - cap.x) * (50 - t) / 10 : 0), y, (t >> 3) & 1 ? "run" : "stand", true);
          if (t > 4 && t < 90) G.bubble(Math.min(160, cap.x - 30), Math.max(40, Math.min(DECK - 38, y - 38)), (layout.capLine != null ? layout.capLine : "CATCH ME AT THE TOP!"));
          if (layout.rexWinLine && t > 120 && t < 250) G.bubble(Math.max(50, rex.x - 10), rex.y - 30, layout.rexWinLine);
          return;
        }
        const cap = scr().captain || { x: 200 }, hatchX = cap.x - 2;
        if (layout.ropeExit) {   // Pete taunts, hops onto the rope and slides down it into the open hatch (a dark slot in the deck planks); Rex follows him below
          const hw = Math.min(9, 1 + (t >> 1)), SLOT = 12;   // the hatch swings open over the first few frames instead of popping in
          b.fillStyle = "#1a0f06"; b.fillRect(hatchX - hw, DECK, hw * 2, SLOT);
          b.fillStyle = "#6b4423"; b.fillRect(hatchX - hw - 1, DECK - 1, hw * 2 + 2, 1); b.fillRect(hatchX - hw - 1, DECK, 1, SLOT); b.fillRect(hatchX + hw, DECK, 1, SLOT);   // wooden hatch rim
          b.fillStyle = layout.skin.ropeLine; for (let y = 13; y < DECK + SLOT; y += 2) b.fillRect(hatchX, y, 1, 2); b.fillStyle = layout.skin.mast; b.fillRect(hatchX - 8, 13, 16, 3);
          const HOLD = DECK - 12;   // Pete hangs on the rope with his feet just off the deck
          let py = null, grip = false;
          if (t < 45) G.drawCaptain(cap.x, DECK, (t >> 3) & 1 ? "run" : "stand", true);
          else if (t < 60) { const u = (t - 45) / 15; py = DECK - 24 * Math.sin(u * Math.PI) - 12 * u; G.drawCaptain(cap.x + (hatchX - cap.x) * u, py, "stand", true); }   // hops up and catches the rope
          else if (t < 66) { py = HOLD; grip = true; G.drawCaptain(hatchX, py, "stand", true); }
          else if (t < 125) {   // slides down into the hatch: only the dark slot shows him, fading to black as he drops
            py = HOLD + (t - 66) * 0.9; grip = py < DECK;
            b.save(); b.beginPath(); b.rect(0, 0, W, DECK); b.rect(hatchX - hw, DECK, hw * 2, SLOT); b.clip(); G.drawCaptain(hatchX, py, "stand", true); b.restore();
          }
          if (rex.state === "slide" && rex.y - 18 < DECK + SLOT) { b.save(); b.beginPath(); b.rect(0, 0, W, DECK); b.rect(hatchX - hw, DECK, hw * 2, SLOT); b.clip(); G.drawRex("hang", rex.x, rex.y, false, rex.anim); b.restore(); }   // Rex follows down the same rope
          if (grip) { b.fillStyle = "#e8b88a"; b.fillRect(hatchX - 1, py - 11, 3, 2); }   // hands on the rope
          for (let r = 0; r < SLOT; r++) { b.fillStyle = "rgba(14,8,3," + (0.15 + 0.8 * (r + 1) / SLOT).toFixed(2) + ")"; b.fillRect(hatchX - hw, DECK + r, hw * 2, 1); }
          if (t > 4 && t < 75) G.bubble(cap.x - 40, t < 45 ? DECK - 38 : DECK - 60, (layout.capLine != null ? layout.capLine : "YOU CAN'T CATCH ME!"));   // lifts clear of Pete's head when he hops
          return;
        }
        // Joe t377u: on Levels 5-7 Pete no longer drops down a hatch; he taunts Rex, then turns and runs off the right edge (only Level 8's rope exit goes below)
        const cx = cap.x + Math.max(0, t - 70) * 1.6;
        if (cx < W + 20) G.drawCaptain(cx, DECK, (t >> 3) & 1 ? "run" : "stand", t < 70);
        if (t > 8 && t < 90 && cx < W) G.bubble(Math.min(cap.x - 30, cx - 30), DECK - 34, (layout.capLine != null ? layout.capLine : "YE'LL NEVER FIND ME GOLD!"));
      },
      hud(b) {   // timer + screen dots
        const f = G.S.frame, secs = Math.max(0, Math.ceil(time / 60)); b.font = G.font; spr(b, ArcadeKit.SPR.clock, ArcadeKit.CLOCK_X, ArcadeKit.CLOCK_Y, false);
        b.fillStyle = secs <= 15 && (f >> 3) & 1 ? "#ff6b5a" : "#fff"; b.fillText(String(secs), 106, 10);
        for (let i = 0; i <= last; i++) { b.fillStyle = i === scrI ? "#ffd23f" : i < scrI ? "#7ee081" : "#555"; b.fillRect(140 + i * 6, 5, 4, 4); }
      },
      api: g => ({
        applyCollected(idxs) { (idxs || []).forEach(i => { if (coins[i] && !coins[i].got) { coins[i].got = true; g.S.coins++; } }); },
        teleport(i, x) { scrI = i; rex.x = x; rex.y = DECK; rex.vx = 0; rex.vy = 0; rex.state = "ground"; rex.ropeFly = false; rex.rope = null; rex.noGrab = null; rex.needJumpUp = false; resetBarrels(); },
        hangOn(i) { const rp = (scr().ropes || [])[i || 0]; if (!rp) return false; rex.state = "hang"; rex.rope = rp; rex.noGrab = null; rex.vx = 0; rex.vy = 0; rex.regrab = 0; rex.needJumpUp = false; const e = ropeEnd(rp, G.S.frame); rex.x = e.x; rex.y = e.y + 15; return true; },
        goScreen, ropeCount: () => (scr().ropes || []).length,
        holdHazards(v) { hazards = !v; if (v) barrels.forEach(bl => { bl.live = false; bl.delay = 1e9; }); },
        spawnBarrelAt(x) { barrels.push({ x, y: DECK - BR, vy: 0, rot: 0, delay: 0, live: true, id: Math.random() }); },
        clearBarrels() { barrels = []; },
        dropCoconutAt(x, y, vx) { barrels.push({ coco: true, x, y: y == null ? 112 : y, vy: 0.2, vx: vx || 0, rot: 0, dir: 0, delay: 0, live: true, rest: 0, bounced: vx != null, id: Math.random() }); },   // QA: a coconut let go at (x, y)
        barrelList: () => barrels,
        ropeEnd: (i) => ropeEnd(scr().ropes[i], G.S.frame), screen: () => scrI, viperState: (i, f) => viperState(scr().vipers[i], f), fallState: (i, f) => fallState(scr().falls[i], f), trapState: (i, f) => trapState(scr().holes[i], f),
        // test helpers for a search bot: rewindable snapshots of the whole game state
        tick(n) { for (let i = 0; i < n; i++) g.stepOnly(); },
        snapshot() {
          return JSON.parse(JSON.stringify({ rex: Object.assign({}, rex, { rope: null, noGrab: null }), rope: rex.rope, noGrab: rex.noGrab, barrels, scrI, time, hazards,
            S: Object.assign({}, g.S, { fx: [] }), coins: coins.map(c => c.got), input: g.input, vDirs: scrs.flatMap(s2 => s2.vipers || []).map(v => vDirs.has(v) ? vDirs.get(v) : 0) }, (k, v) => (k === "rope" || k === "noGrab") && v && typeof v === "object" ? scrs.flatMap(s2 => s2.ropes || []).indexOf(v) : v)); },
        restore(sn) { const all = scrs.flatMap(s2 => s2.ropes || []); Object.assign(rex, sn.rex, { rope: sn.rope == null || sn.rope < 0 ? null : all[sn.rope], noGrab: sn.noGrab == null || sn.noGrab < 0 ? null : all[sn.noGrab] });
          barrels = sn.barrels.map(x => Object.assign({}, x)); scrI = sn.scrI; time = sn.time; hazards = sn.hazards; Object.assign(g.S, sn.S, { fx: [] }); sn.coins.forEach((v, i) => { coins[i].got = v; }); Object.assign(g.input, sn.input);
          if (sn.vDirs) { vDirs.clear(); scrs.flatMap(s2 => s2.vipers || []).forEach((v, i) => { if (sn.vDirs[i]) vDirs.set(v, sn.vDirs[i]); }); } /* (the vipers' strike sides too, so a replay matches) */ }, coinList: coins, setTime(s) { time = s * 60; }, timeLeft: () => time / 60, DECK
      })
    };
    G = makeGame(canvas, layout, opts, hooks);
    time = G.K.timeLimit * 60; resetBarrels();
    return G.api;
  }
  return { W, H, DEFAULT_KNOBS, create, DECK };
})();

const RUNNER_SKIN_SHIP = { sky: ["#3a2f6b", "#5a3f7a", "#8a4f78", "#c26a6a", "#e8955a"], sea: "#2a4f7a", seaLight: "#7fb0d8", mast: "#5a3b20", sail: "#3f3732",
  sailShade: "#24201c", rope: "#d8b27a", ropeLine: "#d8b27a", ropeKnot: "#8a5a2b", rail: "#8a5a2b", railDark: "#4a2a10", plank: "#a8703a", plankTop: "#d29a5a",
  plankDark: "#6b3e1f", hull: "#5a3216", hullDark: "#43240f", port: "#20140a", portRim: "#c8904f", hold: "#120a04", holdCrate: "#3a2410", crate: "#b07a3c", crateDark: "#6b4220" };
// Aboard the Black Factor: each level is one section of Pete's ship, stern (back) to bow (front), with its own sky and backdrop
const RUNNER_SKIN_STERN = Object.assign({}, RUNNER_SKIN_SHIP, { scene: "stern", gulls: true, sky: ["#4f86c6", "#6f9fd6", "#97badf", "#c9d6d2", "#efdcae"], sea: "#2d6a9f", seaLight: "#9fd0ee", cabin: "#7a4a22", cabinWin: "#ffd56a", wheel: "#d29a5a" });
const RUNNER_SKIN_MAST = Object.assign({}, RUNNER_SKIN_SHIP, { scene: "mast", gulls: true, sky: ["#45679f", "#6f84b4", "#b39aa4", "#e2aa7c", "#f4c47c"], sea: "#2a5d8f", seaLight: "#8fc0e0", mastDark: "#3d2714" });
const RUNNER_SKIN_CARGO = Object.assign({}, RUNNER_SKIN_SHIP, { scene: "cargo", cargoBack: "#7a5530" });
const RUNNER_SKIN_BOW = Object.assign({}, RUNNER_SKIN_SHIP, { scene: "bow", sky: ["#1d2148", "#2c2c60", "#4a3470", "#7a4470", "#b8586a"], sea: "#22416a", seaLight: "#6f98c8", sail: "#4a4038", sailShade: "#2a241f" });
const RUNNER_LAYOUTS = {
  // L1 The Stern (easy): the captain's cabin and the big wheel. Pete runs off with the map. One slow barrel at a time, one small hole.
  sternDeck: {
    title: "The Stern", hint: "", winLine: "", capLine: "YE SHOULDN'T HAVE COME,\nYE SCURVY DOG!", intro: "", peteIntro: "",
    skin: RUNNER_SKIN_STERN,
    screens: [
      { crates: [{ x: 176, w: 14, h: 8 }], coins: [{ x: 100, y: 164 }, { x: 150, y: 164 }] },
      { holes: [{ x1: 112, x2: 128 }], barrels: { count: 1, speed: 0.55 }, coins: [{ x: 120, y: 164 }, { x: 196, y: 164 }] },
      { crates: [{ x: 90, w: 16, h: 10 }], barrels: { count: 1, speed: 0.6 }, coins: [{ x: 40, y: 164 }, { x: 150, y: 164 }], captain: { x: 206 } }
    ],
    knobs: { speedMul: 1, timeLimit: 50 /* was 130 */, barrelGap: 230, barrelJitter: 40, introFrames: 200 }
  },
  // L2 The Main Mast: rope swings. One rope over an open cargo hatch, then TWO ropes in a row (let go of one, catch the next).
  mainMast: {
    title: "The Main Mast", hint: "", winLine: "", capLine: "YE'LL BE SORRY!",
    skin: RUNNER_SKIN_MAST,
    screens: [
      { crates: [{ x: 96, w: 16, h: 12 }], barrels: { count: 1, speed: 0.8 }, coins: [{ x: 80, y: 164 }, { x: 180, y: 164 }] },
      { holes: [{ x1: 64, x2: 168 }], ropes: [{ px: 116, py: 46, len: 128, amp: 0.62, period: 170 }], coins: [{ x: 40, y: 164 }, { x: 196, y: 164 }] },
      { holes: [{ x1: 40, x2: 190 }], ropes: [{ px: 78, py: 40, len: 128, amp: 0.5, period: 150 }, { px: 154, py: 40, len: 128, amp: 0.5, period: 150, phase: 75 }], coins: [{ x: 18, y: 164 }, { x: 206, y: 164 }] },
      { crates: [{ x: 120, w: 16, h: 12 }], barrels: { count: 2, speed: 0.85 }, coins: [{ x: 60, y: 164 }, { x: 160, y: 164 }], captain: { x: 206 } }
    ],
    knobs: { speedMul: 1, timeLimit: 60 /* was 120 */, barrelGap: 170 }   // Joe 2026-12-02 too hard: timeLimit 110 -> 120
  },
  // L3 The Cargo Deck: crate stairs to hop up and over, holes between the crates, two faster barrels hopping the cargo, one rope.
  cargoDeck: {
    title: "The Cargo Deck", hint: "", winLine: "", capLine: "MIND ME CARGO!",
    skin: RUNNER_SKIN_CARGO,
    screens: [
      { crates: [{ x: 70, w: 16, h: 9 }, { x: 93, w: 16, h: 17 }, { x: 116, w: 16, h: 9 }], barrels: { count: 1, speed: 0.95 }, coins: [{ x: 146, y: 164 }, { x: 190, y: 164 }] },
      { crates: [{ x: 30, w: 16, h: 12 }], holes: [{ x1: 54, x2: 76 }, { x1: 132, x2: 154 }], barrels: { count: 2, speed: 0.9 }, coins: [{ x: 65, y: 164 }, { x: 143, y: 164 }] },
      { crates: [{ x: 26, w: 16, h: 14 }], holes: [{ x1: 60, x2: 168 }], ropes: [{ px: 114, py: 46, len: 128, amp: 0.6, period: 160 }], coins: [{ x: 50, y: 164 }, { x: 200, y: 164 }] },
      { crates: [{ x: 60, w: 16, h: 10 }, { x: 84, w: 16, h: 18 }, { x: 150, w: 16, h: 12 }], barrels: { count: 2, speed: 0.95 }, coins: [{ x: 190, y: 164 }, { x: 120, y: 164 }], captain: { x: 206 } }
    ],
    knobs: { speedMul: 1, timeLimit: 70 /* was 110 */, barrelGap: 160 }   // Joe 2026-12-02 too hard: timeLimit 100 -> 110, barrelGap 140 -> 160, barrel speeds 0.95/1.0 -> 0.9/0.95
  },
  // L4 The Bow: rattling trapdoor hatches that drop open on a timer, a rope, three barrels and a tighter clock.
  // At the very front Pete taunts, slides down a rope through the hatch, and Rex follows him below (into The Treasure Hold).
  bowDeck: {
    title: "The Bow", hint: "RATTLING HATCHES DROP OPEN!", winLine: "", capLine: "STOP HIM, MATES!", ropeExit: true,
    skin: RUNNER_SKIN_BOW,
    screens: [
      // Joe 2026-12-02 too hard: hatches stay open less (55/50/45/50 -> 42/40/36/40 frames), barrels slower (1.0/1.05 -> 0.9/0.95), last screen 3 -> 2 barrels
      { holes: [{ x1: 70, x2: 98, trap: { period: 150, open: 42 } }, { x1: 140, x2: 168, trap: { period: 150, open: 42, phase: 75 } }], barrels: { count: 1, speed: 0.9 }, coins: [{ x: 84, y: 164 }, { x: 154, y: 164 }] },
      { holes: [{ x1: 56, x2: 160 }, { x1: 180, x2: 204, trap: { period: 140, open: 40, phase: 30 } }], ropes: [{ px: 108, py: 46, len: 128, amp: 0.62, period: 165 }], coins: [{ x: 30, y: 164 }, { x: 170, y: 164 }] },
      { holes: [{ x1: 40, x2: 64, trap: { period: 120, open: 36 } }, { x1: 96, x2: 120, trap: { period: 120, open: 36, phase: 40 } }, { x1: 152, x2: 176, trap: { period: 120, open: 36, phase: 80 } }], barrels: { count: 1, speed: 0.95 }, coins: [{ x: 108, y: 164 }, { x: 200, y: 164 }] },
      { crates: [{ x: 50, w: 16, h: 12 }], holes: [{ x1: 120, x2: 146, trap: { period: 130, open: 40, phase: 20 } }], barrels: { count: 2, speed: 0.95 }, coins: [{ x: 92, y: 164 }, { x: 133, y: 164 }], captain: { x: 196 } }
    ],
    knobs: { speedMul: 1, timeLimit: 75 /* was 110 */, barrelGap: 150, winFrames: 320 }   // timeLimit 90 -> 110, barrelGap 120 -> 150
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
const RUNNER_SKIN_RIVER = Object.assign({}, RUNNER_SKIN_JUNGLE, { scene: "river", prints: true, sky: ["#86cde6", "#9fd8ea", "#b7e2e8", "#cdebdc", "#dcefcc"] });
const RUNNER_SKIN_CANOPY = Object.assign({}, RUNNER_SKIN_JUNGLE, { scene: "bridge", prints: false, sky: ["#9ad8f0", "#b0e0f0", "#c6e8ee", "#d8efe6", "#e6f2da"], far: "#6aa86a" });
const RUNNER_SKIN_RUINS = Object.assign({}, RUNNER_SKIN_JUNGLE, { scene: "ruins", sky: ["#f2b27a", "#f4c286", "#f2d294", "#e8dca4", "#d8e0b0"], far: "#4f8a50" });
Object.assign(RUNNER_LAYOUTS, {
  // Joe 2026-12-02 pm (t185u): "LM6 first level too easy, skip that one". The old Jungle Path is gone as a level. River Crossing (with the boot-print opening) is now L1,
  // Rope Bridges L2, this Jungle Gauntlet (the old path made much harder: quicksand, coconut monkeys, a boar, long pits) is L3, and Boar Charge stays the finale (L4).
  jungleGauntlet: {
    title: "Jungle Gauntlet", hint: "", winLine: "KEEP GOING! YOU'RE ALMOST\nTO THE CLIFFS OF INSANITY!", rexWinLine: "", skin: RUNNER_SKIN_JUNGLE,
    screens: [
      { quick: [{ x1: 70, x2: 112 }], crates: [{ x: 150, w: 16, h: 8 }], barrels: { kind: "boar", count: 1, speed: 1.5, gap: 120 }, coins: [{ x: 90, y: 172 }, { x: 190, y: 164 }] },   // Joe t240u: one warthog (was two) on the quicksand+boar screens (this and the screen-3 one lengthenRun copies); t242u: the boar still turns around but only after it runs far off the left of the screen (see boarTurnX), and the next one waits (gap 120)
      { monkeys: [{ x: 40, y: 104 }, { x: 112, y: 104 }, { x: 190, y: 104 }], holes: [{ x1: 80, x2: 112 }, { x1: 150, x2: 176 }], barrels: { kind: "coconut", count: 6, speed: 0 }, coins: [{ x: 113, y: 162 }, { x: 200, y: 164 }] },
      { crates: [{ x: 96, w: 16, h: 9 }], quick: [{ x1: 140, x2: 178 }], barrels: { kind: "boar", count: 1, speed: 1.6, gap: 120 }, coins: [{ x: 60, y: 164 }, { x: 160, y: 172 }] },
      { holes: [{ x1: 36, x2: 98 }, { x1: 128, x2: 186 }], ropes: [{ px: 67, py: 46, len: 128, amp: 0.6, period: 150 }, { px: 157, py: 46, len: 128, amp: 0.6, period: 150, phase: 40 }], monkeys: [{ x: 30, y: 100 }, { x: 112, y: 100 }, { x: 196, y: 100 }], barrels: { kind: "coconut", count: 5, speed: 0, gap: 200, jitter: 80, stagger: 120 }, safe: { x2: 40, off: ["hang", "air"] }, coins: [{ x: 20, y: 164 }, { x: 110, y: 164 }], goal: { x: 206 } }   // Joe t340u (level 23 last screen was too hard): half as many coconuts (the wait between throws 60+0..40 -> 200+0..80 frames, the first ones 120 apart: 1.8 -> 0.93 throws a second), none while Rex is on the start ledge (x < 40) and none while he swings on a rope or flies (safe.off)
    ],
    knobs: { speedMul: 1.25, timeLimit: 75 /* was 120 */, barrelGap: 60, barrelJitter: 40 }
  },
  // L2 River Crossing: hop the stepping stones, ride a drifting log across, wade through sticky quicksand (it slows Rex down)
  riverCrossing: {
    title: "River Crossing", hint: "WATCH THE MUD HOLES!", winLine: "", rexWinLine: "", skin: RUNNER_SKIN_RIVER,
    intro: "PIRATE BOOT PRINTS...\nLET'S GO!", introKind: "prints",
    screens: [
      { quick: [{ x1: 80, x2: 140 }], barrels: { kind: "log", count: 2, speed: 0.8, opening: 168 }, coins: [{ x: 110, y: 172 }, { x: 190, y: 164 }] },   // y 172: a quicksand hop reaches it (was 164: out of reach)
      { monkeys: [{ x: 204, y: 104 }], barrels: { kind: "coconut", count: 3, speed: 0 }, holes: [{ x1: 50, x2: 174 }], crates: [{ x: 66, w: 18, h: 3 }, { x: 102, w: 18, h: 3 }, { x: 138, w: 18, h: 3 }], coins: [{ x: 93, y: 166 }, { x: 165, y: 166 }] },
      { holes: [{ x1: 40, x2: 190 }], floats: [{ x1: 40, x2: 124, w: 32, period: 220 }, { x1: 106, x2: 190, w: 32, period: 220, phase: 110 }], coins: [{ x: 115, y: 164 }, { x: 206, y: 164 }] },
      { quick: [{ x1: 40, x2: 84 }], crates: [{ x: 120, w: 14, h: 6 }], barrels: { kind: "log", count: 3, speed: 0.85 }, coins: [{ x: 62, y: 172 }, { x: 170, y: 164 }], goal: { x: 206 } }
    ],
    knobs: { speedMul: 1.15, timeLimit: 95 /* was 120 */, barrelGap: 120, introFrames: 190, coconutArc: { vy: -2.4, mult: [0.25, 1.9, 1.0, 0.45, 1.5, 2.0] } }   // coconutArc (Joe t235u): lobbed throws of mixed length
  },
  // L3 Rope Bridges: swaying rope bridges high in the treetops (watch for missing planks) and monkeys dropping coconuts
  ropeBridges: {
    title: "Rope Bridges", hint: "MISSING PLANKS! AVOID THE BIRDS!", winLine: "", rexWinLine: "", skin: RUNNER_SKIN_CANOPY,
    screens: [
      { monkeys: [{ x: 70, y: 104 }, { x: 170, y: 104 }], barrels: { kind: "coconut", count: 5, speed: 0 }, coins: [{ x: 70, y: 164 }, { x: 196, y: 164 }] },
      { holes: [{ x1: 28, x2: 196 }], bridges: [{ x1: 28, x2: 196, sag: 9, period: 150, gaps: [[98, 116], [140, 154]] }], coins: [{ x: 60, y: 168 }, { x: 107, y: 166 }] },
      { holes: [{ x1: 40, x2: 184 }], bridges: [{ x1: 40, x2: 184, sag: 10, period: 140, phase: 40, gaps: [[78, 94], [132, 148]] }], barrels: { kind: "bird", count: 2, speed: 0.8 }, coins: [{ x: 112, y: 170 }, { x: 200, y: 164 }] },
      { holes: [{ x1: 60, x2: 170 }], ropes: [{ px: 115, py: 44, len: 128, amp: 0.6, period: 165 }], barrels: { kind: "bird", count: 2, speed: 0.9 }, coins: [{ x: 30, y: 164 }, { x: 115, y: 172 }], goal: { x: 206 } }
    ],
    knobs: { speedMul: 1.2, timeLimit: 80 /* was 110 */, barrelGap: 100, barrelJitter: 40 }
  },
  // L4 Boar Charge: a wild boar charges down the trail (watch for the "!"): jump it or swing over it on a vine, all the way to giant Skull Rock
  boarCharge: {
    title: "Boar Charge", hint: "A BOAR IS COMING! JUMP IT!", winLine: "", capLine: "YE'RE STILL HERE???!", capExit: "climbUp", rexWinLine: "",
    skin: RUNNER_SKIN_RUINS, skullRock: true,
    screens: [
      { holes: [{ x1: 120, x2: 150 }], crates: [{ x: 70, w: 16, h: 9 }], barrels: { kind: "boar", count: 2, speed: 1.45 }, coins: [{ x: 120, y: 164 }, { x: 180, y: 164 }] },
      { holes: [{ x1: 64, x2: 168 }], ropes: [{ px: 116, py: 46, len: 128, amp: 0.62, period: 165 }], coins: [{ x: 36, y: 164 }, { x: 196, y: 164 }] },
      { quick: [{ x1: 30, x2: 70 }], crates: [{ x: 140, w: 16, h: 10 }], barrels: { kind: "boar", count: 2, speed: 1.55 }, coins: [{ x: 100, y: 164 }, { x: 190, y: 164 }] },
      { ropes: [{ px: 80, py: 50, len: 124, amp: 0.55, period: 150 }], barrels: { kind: "boar", count: 2, speed: 1.55 }, coins: [{ x: 40, y: 164 }, { x: 80, y: 172 }], captain: { x: 196 } }
    ],
    knobs: { speedMul: 1.3, timeLimit: 80 /* was 100 */, barrelGap: 100, barrelJitter: 50, winFrames: 300 }
  }
});
const SKULL_BY_LEVEL = ["riverCrossing", "ropeBridges", "jungleGauntlet", "boarCharge"];
// ---- Landmark 9: Danger Mountain. "Got to catch that Pirate Pete!" Down the mountain through the jungle to Shark Lagoon ----
const RUNNER_SKIN_MOUNT = Object.assign({}, RUNNER_SKIN_JUNGLE, { mountain: true, scene: "trail", prints: true, sky: ["#7ec4ea", "#94cfee", "#acdaf0", "#c4e4ef", "#d8ecec"],
  far: "#3f7f48", slope: "#6f7f62", slopeDark: "#59684e", lagoon: "#2fa6c8", lagoonHi: "#bff0ff", mistA: "rgba(235,245,240,.45)", mistB: "rgba(235,245,240,.35)",
  stone: "#9a9488", stoneDark: "#66604f", rockLight: "#c9c3b4", viper: "#5cbf4a", viperDark: "#2e7a2a", viperBelly: "#d8f0a0",
  mud: "#7a5232", mudHi: "#a87a4e", mudDark: "#5a3a20", sand: "#e8d49a", sandHi: "#fff0c0", canyon: "#3a2c22", boat: "#8a5426", boatDark: "#4a2a10" });
const RUNNER_SKIN_ROCKY = Object.assign({}, RUNNER_SKIN_MOUNT, { scene: "rocky", prints: false, sky: ["#8fbfe0", "#a4c9e2", "#b9d3e2", "#cddbe0", "#dde2dc"], path: "#9a8060", pathDark: "#6e5a40", grass: "#8aa860" });
const RUNNER_SKIN_CANYON = Object.assign({}, RUNNER_SKIN_MOUNT, { scene: "canyon", prints: false, sky: ["#f0b070", "#f2c080", "#f0cf92", "#e6d8a4", "#d8dcb0"], far: "#4a7a44" });
const RUNNER_SKIN_MUD = Object.assign({}, RUNNER_SKIN_MOUNT, { scene: "mud", prints: false, sky: ["#6fb8e6", "#88c6ec", "#a2d3ef", "#bcdfee", "#d2e8ea"] });
Object.assign(RUNNER_LAYOUTS, {
  // L1 Jungle Trail (gentle): heading downhill; vipers coiled in the grass hiss, then lunge. Jump them while they're coiled up.
  mountainTrail: {
    title: "Jungle Trail", hint: "", winLine: "", intro: "", introKind: "prints",
    rexWinLine: "", skin: RUNNER_SKIN_MOUNT,
    screens: [
      { vipers: [{ x: 50, period: 150 }, { x: 120, period: 170, phase: 60 }], crates: [{ x: 172, w: 18, h: 8 }], coins: [{ x: 80, y: 164 }, { x: 181, y: 158 }] },
      { holes: [{ x1: 96, x2: 116 }], vipers: [{ x: 56, period: 150 }, { x: 166, period: 150, phase: 60 }], coins: [{ x: 106, y: 164 }, { x: 200, y: 164 }] },
      { vipers: [{ x: 70, period: 150 }, { x: 156, period: 150, phase: 75 }], barrels: { kind: "boulder", count: 2, speed: 0.7 }, coins: [{ x: 40, y: 164 }, { x: 112, y: 164 }] },
      { holes: [{ x1: 64, x2: 168 }], ropes: [{ px: 116, py: 46, len: 128, amp: 0.6, period: 175 }], coins: [{ x: 40, y: 164 }, { x: 196, y: 164 }], goal: { x: 206 } }
    ],
    knobs: { speedMul: 1.15, timeLimit: 85 /* was 120 */, barrelGap: 150, barrelJitter: 40, introFrames: 190 }
  },
  // L2 Rocky Slope: boulders rolling down, and falling rocks (watch for the shadow, then the rock drops)
  rockySlope: {
    title: "Rocky Canyon", hint: "SHADOW = FALLING ROCK!", winLine: "", rexWinLine: "", skin: RUNNER_SKIN_ROCKY,
    screens: [
      { barrels: { kind: "boulder", count: 1, speed: 0.7 }, falls: [{ x: 90, period: 170 }, { x: 170, period: 170, phase: 85 }], coins: [{ x: 70, y: 164 }, { x: 150, y: 164 }] },
      { crates: [{ x: 60, w: 16, h: 10 }], falls: [{ x: 110, period: 180, phase: 40 }, { x: 166, period: 180, phase: 130 }], coins: [{ x: 110, y: 164 }, { x: 200, y: 164 }] },
      { holes: [{ x1: 90, x2: 112 }], falls: [{ x: 60, period: 160 }, { x: 150, period: 160, phase: 80 }], barrels: { kind: "boulder", count: 3, speed: 0.9 }, coins: [{ x: 101, y: 164 }, { x: 180, y: 164 }] },
      { crates: [{ x: 150, w: 16, h: 12 }], falls: [{ x: 70, period: 170 }, { x: 120, period: 170, phase: 85 }], barrels: { kind: "boulder", count: 1, speed: 0.75 }, coins: [{ x: 40, y: 164 }, { x: 95, y: 164 }], goal: { x: 206 } }
    ],
    knobs: { speedMul: 1.2, timeLimit: 75 /* was 115 */, barrelGap: 120 }
  },
  // L3 Canyon Crossing: swaying rope bridges over deep gaps (missing planks), vipers waiting on the far side
  canyonCrossing: {
    title: "Canyon Crossing", hint: "", winLine: "", rexWinLine: "", skin: RUNNER_SKIN_CANYON,
    screens: [
      // Joe 2026-12-02 (L3 easier than L2): + a boulder and a falling rock on screen 1, the bridge gap 100-116 -> 98-118, + a falling rock on screen 4, timeLimit 110 -> 105
      { vipers: [{ x: 150, period: 150 }], falls: [{ x: 96, period: 170, phase: 30 }], barrels: { kind: "boulder", count: 2, speed: 0.9 }, coins: [{ x: 80, y: 164 }, { x: 196, y: 164 }] },
      { holes: [{ x1: 28, x2: 196 }], bridges: [{ x1: 28, x2: 196, sag: 9, period: 150, gaps: [[98, 118]] }], falls: [{ x: 60, period: 170 }, { x: 170, period: 170, phase: 85 }], coins: [{ x: 60, y: 168 }, { x: 108, y: 166 }] },
      { holes: [{ x1: 90, x2: 200 }], bridges: [{ x1: 90, x2: 200, sag: 10, period: 140, phase: 40, gaps: [[124, 140], [164, 178]] }], vipers: [{ x: 50, period: 140, phase: 40 }], falls: [{ x: 70, period: 160, phase: 50 }], coins: [{ x: 50, y: 164 }, { x: 152, y: 168 }] },
      { holes: [{ x1: 30, x2: 120 }], bridges: [{ x1: 30, x2: 120, sag: 8, period: 130, gaps: [[70, 84]] }], vipers: [{ x: 160, period: 140, phase: 20 }], falls: [{ x: 136, period: 160, phase: 90 }, { x: 60, period: 160, phase: 10 }], coins: [{ x: 77, y: 168 }, { x: 190, y: 164 }], goal: { x: 206 } }
    ],
    knobs: { speedMul: 1.25, timeLimit: 80 /* was 105 */, barrelGap: 120 }
  },
  // L4 The Mud Slide: Rex slides down the muddy slope and can't stop (right = faster, left = brake); jump the rocks and logs,
  // all the way to the lagoon shore, just as Pete rows away with the rubies
  mudSlide: {
    title: "The Mud Slide", hint: "MUD SLIDE! NO STOPPING!", winLine: "", capLine: "SO LONG, LAD!\nTHE RUBIES BE MINE!", rexWinLine: "HE'S GETTING AWAY ACROSS\nSHARK LAGOON!", boatExit: true,
    skin: RUNNER_SKIN_MUD,
    screens: [
      { mud: true, crates: [{ x: 110, w: 14, h: 7 }], falls: [{ x: 60, period: 170 }], coins: [{ x: 70, y: 164 }, { x: 170, y: 164 }] },
      { mud: true, crates: [{ x: 150, w: 14, h: 8 }], falls: [{ x: 80, period: 160, phase: 40 }], barrels: { kind: "log", count: 2, speed: 0.6 }, coins: [{ x: 90, y: 164 }, { x: 196, y: 164 }] },
      { mud: true, holes: [{ x1: 100, x2: 124 }], crates: [{ x: 50, w: 14, h: 7 }], falls: [{ x: 160, period: 160, phase: 80 }], barrels: { kind: "log", count: 2, speed: 0.6 }, coins: [{ x: 112, y: 164 }, { x: 180, y: 164 }] },
      { mud: true, crates: [{ x: 70, w: 14, h: 7 }], falls: [{ x: 120, period: 150 }], coins: [{ x: 40, y: 164 }, { x: 120, y: 164 }], goal: { x: 170 }, boat: { x: 204 } }
    ],
    knobs: { speedMul: 1.3, timeLimit: 45 /* was 100 */, barrelGap: 120, slideSpeed: 1.7, winFrames: 340 }
  }
});
const MOUNTAIN_BY_LEVEL = ["mountainTrail", "rockySlope", "canyonCrossing", "mudSlide"];
// Joe 2026-12-02 pm (t185u, LM6 and LM9): "lengthen each run by some". Every level of both landmarks gets 2 more screens (4 -> 6, +50%): copies of its middle screens
// (the 2nd and 3rd) slipped in just before the finish, with the moving hazards' phases shifted so they don't repeat exactly. The time limit grows 40% with the run.
function lengthenRun(keys) {
  keys.forEach(k => { const L = RUNNER_LAYOUTS[k], last = L.screens.pop();
    [1, 2].forEach(i => { const c = JSON.parse(JSON.stringify(L.screens[i]));
      ["vipers", "falls", "ropes", "bridges", "floats"].forEach(h => (c[h] || []).forEach(o => { o.phase = (o.phase || 0) + 60; })); delete c.goal; L.screens.push(c); });
    L.screens.push(last); L.knobs.timeLimit = Math.round(L.knobs.timeLimit * 1.4); });
}
lengthenRun(SKULL_BY_LEVEL); lengthenRun(MOUNTAIN_BY_LEVEL);
delete RUNNER_LAYOUTS.ropeBridges.screens[4].barrels;   // Joe t238u/t239u (LM6.2 only): lengthenRun copies the bird bridge; the copy has no birds, so 2 bird screens (2 birds each, wider gap) instead of 3 screens of 3 birds
/*RUNNER-END*/
