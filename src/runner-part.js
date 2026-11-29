/*RUNNER-START*/
/* Runner arcade engine (Pitfall style). A short run across several screens: jump rolling barrels (they hop crates and holes),
   jump small holes, swing on ropes over big gaps (Rex grabs the rope by jumping into it; JUMP lets go), beat the timer.
   Trapdoor hatches (holes with trap: { period, open, phase }) shut and open on a timer; they rattle before they drop open.
   Rope rules: a JUMP press counts for 8 frames only (a press right as Rex grabs still lets go, an old one can't linger);
   after letting go Rex can't re-grab that same rope until he lands, so a rope swinging back can never catch him again.
   Falling through a hole = "OOPS!" and a life. Screens, coins, skin and knobs are data (RUNNER_LAYOUTS). */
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
  function prerender(layout, scr, idx) {
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const c = cv.getContext("2d"), sk = layout.skin, r = seeded(31 + idx * 7);
    const bands = sk.sky; for (let i = 0; i < bands.length; i++) { c.fillStyle = bands[i]; c.fillRect(0, 13 + Math.floor(i * 120 / bands.length), W, Math.ceil(120 / bands.length) + 1); }
    c.fillStyle = sk.sea; c.fillRect(0, 133, W, DECK - 133); c.fillStyle = sk.seaLight; for (let i = 0; i < 26; i++) c.fillRect(Math.floor(r() * W), 136 + Math.floor(r() * 34), 5, 1);
    // masts, sails and rigging (positions vary by screen)
    const masts = [[40 + idx * 37 % 60, 1], [150 + idx * 23 % 50, 0.8]];
    masts.forEach(([mx, s]) => {
      c.fillStyle = sk.mast; c.fillRect(mx, 13, 4, DECK - 13);
      c.fillStyle = sk.sail; c.fillRect(mx - 30 * s, 30, 64 * s, 36 * s); c.fillStyle = sk.sailShade; c.fillRect(mx - 30 * s, 30 + 34 * s, 64 * s, 3);
      c.fillStyle = sk.rope; for (let i = 0; i < 9; i++) { c.fillRect(mx - 18 + i * 2, 60 + i * 15, 1, 1); c.fillRect(mx + 22 - i * 2, 60 + i * 15, 1, 1); }
    });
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
    const inHole = x => (scr().holes || []).some(h => x > h.x1 + 2 && x < h.x2 - 2 && trapState(h) === "open");
    const crateAt = x => (scr().crates || []).find(k => x > k.x - 3 && x < k.x + k.w + 3);
    function supportY(x) { const k = crateAt(x); if (k) return DECK - k.h; return inHole(x) ? null : DECK; }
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
    function blockCrates(nx) {
      // crates are solid from the side unless Rex is above them
      for (const k of scr().crates || []) { const top = DECK - k.h;
        if (rex.y > top + 1 && nx + 3 > k.x && nx - 3 < k.x + k.w) return rex.x <= k.x ? k.x - 3 : k.x + k.w + 3; }
      return nx;
    }
    function updateBarrels() {
      const bs = scr().barrels; if (!bs || !hazards) return; const sp = bs.speed * G.K.speedMul;
      barrels.forEach(bl => {
        if (!bl.live) { if (--bl.delay <= 0) { bl.live = true; bl.x = scr().captain ? scr().captain.x - 10 : W + 8; bl.y = DECK - BR; bl.vy = 0; } return; }
        bl.x -= sp; bl.rot++;
        const ground = DECK - BR;
        if (bl.y >= ground - 0.01) {   // rolling: hop when a crate or hole is just ahead
          const ahead = bl.x - 10, k = (scr().crates || []).find(q => ahead < q.x + q.w && ahead > q.x - 4), h = (scr().holes || []).find(q => ahead < q.x2 && ahead > q.x2 - 4);
          if (k || h) bl.vy = G.K.barrelHopV;
        }
        if (bl.vy !== 0 || bl.y < ground) { bl.vy += G.K.gravity; bl.y += bl.vy; if (bl.y >= ground) { if (inHole(bl.x)) { if (bl.y > H + 10) bl.live = false; } else { bl.y = ground; bl.vy = 0; } } }
        if (bl.x < -12 || bl.y > H + 10) { bl.live = false; bl.delay = G.K.barrelGap + Math.floor(G.rng() * G.K.barrelJitter); }
      });
    }
    function hitBarrel() {
      if (rex.inv > 0) return null; const x1 = rex.x - 3, x2 = rex.x + 3, y1 = rex.y - 13, y2 = rex.y - 1, r = G.K.hitR;
      return barrels.find(bl => bl.live && (() => { const nx = clamp(bl.x, x1, x2), ny = clamp(bl.y, y1, y2), dx = bl.x - nx, dy = bl.y - ny; return dx * dx + dy * dy < r * r; })());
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
        if (takeJump()) { rex.state = "air"; rex.vy = K.jumpV; rex.vx = dx * K.runSpeed; rex.over = []; if (dx) rex.face = dx; G.sfx("jump"); }
        else {
          if (dx) { rex.face = dx; rex.x = blockCrates(rex.x + dx * K.runSpeed); rex.anim++; } else rex.anim = 0;
          const sy = supportY(rex.x); if (sy == null || sy > rex.y + 1) { rex.state = "air"; rex.vy = 0; rex.vx = dx * K.runSpeed * 0.7; rex.over = []; } else rex.y = sy;
        }
      } else {
        const py = rex.y; rex.vy = Math.min(rex.vy + K.gravity, 4); rex.y += rex.vy; rex.x = blockCrates(rex.x + rex.vx);
        if (rex.vy > 0) { const sy = supportY(rex.x); if (sy != null && py <= sy + 0.01 && rex.y >= sy) { rex.y = sy; rex.state = "ground"; rex.vx = 0; rex.landedT = 6; rex.noGrab = null; } }
        if (rex.needJumpUp && !inp.jump) rex.needJumpUp = false;   // after a release, don't grab again until JUMP is let up (avoids getting stuck with the key still held)
        if (rex.regrab <= 0 && !rex.needJumpUp) for (const rp of scr().ropes || []) { if (rp === rex.noGrab) continue; const e = ropeEnd(rp, G.S.frame); if (Math.hypot(e.x - rex.x, e.y - (rex.y - 14)) < K.grabR) { rex.state = "hang"; rex.rope = rp; rex.vx = 0; rex.vy = 0; G.sfx("grab"); if (takeJump()) letGo(); break; } }
        barrels.forEach(bl => { if (bl.live && !rex.over.includes(bl.id) && Math.abs(bl.x - rex.x) < 6 && bl.y > rex.y) rex.over.push(bl.id); });
        if (rex.y > DECK + 8) return G.die("fall", null);
      }
      // screen flips (Pitfall style)
      if (rex.x > W - 3) { if (scrI < last) goScreen(scrI + 1, 6); else rex.x = W - 3; }
      if (rex.x < 3) { if (scrI > 0) goScreen(scrI - 1, W - 6); else rex.x = 3; }
      const hb = hitBarrel(); if (hb) { rex.over = []; return G.die("hit", hb.x); }
      if (rex.landedT > 0 && --rex.landedT === 0 && rex.over.length) { const n = rex.over.length; rex.over = []; G.S.jumps += n; G.bonus(K.jumpPoints * n, rex.x, rex.y - 18); }
      coins.forEach((c, i) => { if (!c.got && c.scr === scrI && Math.abs(c.x - rex.x) < 8 && Math.abs(c.y - (rex.y - 8)) < 11) { c.got = true; G.coin(c.x, c.y, i); } });
      const cap = scr().captain; if (cap && rex.state === "ground" && rex.x >= cap.x - 16) { barrels = []; G.win(); }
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
        (scr().ropes || []).forEach(rp => { const e = rex.state === "hang" && rex.rope === rp ? ropeEnd(rp, f) : ropeEnd(rp, f);
          b.fillStyle = layout.skin.ropeLine; const n = 40; for (let i = 0; i <= n; i++) b.fillRect(Math.round(rp.px + (e.x - rp.px) * i / n), Math.round(rp.py + (e.y - rp.py) * i / n), 1, 2);
          b.fillStyle = layout.skin.mast; b.fillRect(rp.px - 6, rp.py - 3, 12, 3); b.fillStyle = layout.skin.ropeKnot; b.fillRect(Math.round(e.x) - 1, Math.round(e.y), 3, 3); });
        coins.forEach(c => { if (!c.got && c.scr === scrI) G.drawCoin(c.x, c.y); });
        barrels.forEach(bl => { if (bl.live) spr(b, (bl.rot >> 3) & 1 ? SP.barrel2 : SP.barrel, bl.x - 4, bl.y - 4, false); });
        const cap = scr().captain; if (cap && G.S.mode !== "win") G.drawCaptain(cap.x, DECK, (f >> 4) & 1 ? "run" : "stand", true);
        if (scrI < last && (f >> 4) & 1) spr(b, SP.sign, W - 14, 158, false);
      },
      drawRex(b) {
        const st = rex.state === "hang" ? "hang" : rex.state === "air" ? "jump" : rex.anim ? "walk" : "stand";
        G.drawRex(st, rex.x, rex.y, rex.face < 0, rex.anim);
      },
      drawWin(b, t) {
        const cap = scr().captain || { x: 200 }, hatchX = cap.x - 2;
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
const RUNNER_LAYOUTS = {
  // L1 Main Deck (gentle): 3 screens, one slow barrel at a time, a low crate and one small hole. No ropes yet.
  mainDeck: {
    title: "Main Deck", hint: "RUN RIGHT! JUMP THE BARRELS", winLine: "ON TO THE RIGGING!", capLine: "TOO SLOW, LAD!",
    skin: RUNNER_SKIN_SHIP,
    screens: [
      { crates: [{ x: 120, w: 16, h: 10 }], coins: [{ x: 60, y: 164 }, { x: 150, y: 164 }] },
      { holes: [{ x1: 112, x2: 130 }], barrels: { count: 1, speed: 0.65 }, coins: [{ x: 121, y: 164 }, { x: 196, y: 164 }] },
      { crates: [{ x: 80, w: 16, h: 12 }], barrels: { count: 1, speed: 0.7 }, coins: [{ x: 40, y: 164 }, { x: 150, y: 164 }], captain: { x: 206 } }
    ],
    knobs: { speedMul: 1, timeLimit: 120, barrelGap: 190, barrelJitter: 50 }
  },
  // L2 The Rigging: ropes. One rope over the open hold, then TWO ropes in a row (let go of one, catch the next).
  rigging: {
    title: "The Rigging", hint: "JUMP INTO THE ROPE, SPACE LETS GO", winLine: "ACROSS THE RIGGING!", capLine: "SWING ALL YE LIKE!",
    skin: RUNNER_SKIN_SHIP,
    screens: [
      { crates: [{ x: 96, w: 16, h: 12 }], barrels: { count: 1, speed: 0.8 }, coins: [{ x: 80, y: 164 }, { x: 180, y: 164 }] },
      { holes: [{ x1: 64, x2: 168 }], ropes: [{ px: 116, py: 46, len: 128, amp: 0.62, period: 170 }], coins: [{ x: 40, y: 164 }, { x: 196, y: 164 }] },
      { holes: [{ x1: 40, x2: 190 }], ropes: [{ px: 78, py: 40, len: 128, amp: 0.5, period: 150 }, { px: 154, py: 40, len: 128, amp: 0.5, period: 150, phase: 75 }], coins: [{ x: 18, y: 164 }, { x: 206, y: 164 }] },
      { crates: [{ x: 120, w: 16, h: 12 }], barrels: { count: 2, speed: 0.85 }, coins: [{ x: 60, y: 164 }, { x: 160, y: 164 }], captain: { x: 206 } }
    ],
    knobs: { speedMul: 1, timeLimit: 110, barrelGap: 170 }
  },
  // L3 Cargo Deck: crate stairs to jump up and over, holes between the crates, two faster barrels hopping the cargo.
  cargoDeck: {
    title: "Cargo Deck", hint: "HOP UP THE CRATES!", winLine: "OVER THE CARGO!", capLine: "MIND ME CARGO!",
    skin: RUNNER_SKIN_SHIP,
    screens: [
      { crates: [{ x: 70, w: 16, h: 9 }, { x: 93, w: 16, h: 17 }, { x: 116, w: 16, h: 9 }], barrels: { count: 1, speed: 0.95 }, coins: [{ x: 146, y: 164 }, { x: 190, y: 164 }] },
      { crates: [{ x: 30, w: 16, h: 12 }], holes: [{ x1: 54, x2: 76 }, { x1: 132, x2: 154 }], barrels: { count: 2, speed: 0.95 }, coins: [{ x: 65, y: 164 }, { x: 143, y: 164 }] },
      { crates: [{ x: 26, w: 16, h: 14 }], holes: [{ x1: 60, x2: 168 }], ropes: [{ px: 114, py: 46, len: 128, amp: 0.6, period: 160 }], coins: [{ x: 50, y: 164 }, { x: 200, y: 164 }] },
      { crates: [{ x: 60, w: 16, h: 10 }, { x: 84, w: 16, h: 18 }, { x: 150, w: 16, h: 12 }], barrels: { count: 2, speed: 1.0 }, coins: [{ x: 190, y: 164 }, { x: 120, y: 164 }], captain: { x: 206 } }
    ],
    knobs: { speedMul: 1, timeLimit: 100, barrelGap: 140 }
  },
  // L4 Trapdoor Deck: hatches that rattle, then drop open on a timer; plus a rope, three barrels and a tighter clock.
  trapDeck: {
    title: "Trapdoor Deck", hint: "RATTLING HATCHES DROP OPEN!", winLine: "DOWN TO THE HOLD!", capLine: "YE'LL NEVER FIND ME GOLD!",
    skin: RUNNER_SKIN_SHIP,
    screens: [
      { holes: [{ x1: 70, x2: 98, trap: { period: 150, open: 55 } }, { x1: 140, x2: 168, trap: { period: 150, open: 55, phase: 75 } }], barrels: { count: 1, speed: 1.0 }, coins: [{ x: 84, y: 164 }, { x: 154, y: 164 }] },
      { holes: [{ x1: 56, x2: 160 }, { x1: 180, x2: 204, trap: { period: 140, open: 50, phase: 30 } }], ropes: [{ px: 108, py: 46, len: 128, amp: 0.62, period: 165 }], coins: [{ x: 30, y: 164 }, { x: 170, y: 164 }] },
      { holes: [{ x1: 40, x2: 64, trap: { period: 120, open: 45 } }, { x1: 96, x2: 120, trap: { period: 120, open: 45, phase: 40 } }, { x1: 152, x2: 176, trap: { period: 120, open: 45, phase: 80 } }], barrels: { count: 1, speed: 1.05 }, coins: [{ x: 108, y: 164 }, { x: 200, y: 164 }] },
      { crates: [{ x: 50, w: 16, h: 12 }], holes: [{ x1: 120, x2: 146, trap: { period: 130, open: 50, phase: 20 } }], barrels: { count: 3, speed: 1.05 }, coins: [{ x: 92, y: 164 }, { x: 133, y: 164 }], captain: { x: 206 } }
    ],
    knobs: { speedMul: 1, timeLimit: 90, barrelGap: 120 }
  }
};
// the four Deck Chase levels in order; deckChase stays as an alias (Arcade Test card, older tests)
const RUNNER_BY_LEVEL = ["mainDeck", "rigging", "cargoDeck", "trapDeck"];
RUNNER_LAYOUTS.deckChase = Object.assign({}, RUNNER_LAYOUTS.rigging, { title: "Deck Chase" });
/*RUNNER-END*/
