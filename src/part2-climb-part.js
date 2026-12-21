/* ===== PART 2 Climb (Donkey Kong style), opt-in for Part 2 only: moving pulley elevators (vertical) and ferry platforms (sideways),
   direction-switching conveyor floors, bouncy hammocks that launch Reginald up two floors, and lantern flames that roam the floors and
   CLIMB LADDERS after him. Floors are one-way girders (you can pass up through them, never fall through). Field 224 x 256. ===== */
const P2Climb = (() => {
  const W = 224, H = 256;
  const DEF = { walk: 0.95, climbSpd: 0.75, grav: 0.175, jumpV: -2.85, springV: -5.75, fallDie: 58, timeLimit: 120, flameSpeed: 0.6, flameClimb: 0.45, flameEvery: 240, maxFlames: 3, flameFirst: 60, convSpd: 0.55 };
  const ease = (a, b, f, per, ph) => a + (b - a) * (0.5 - 0.5 * Math.cos(2 * Math.PI * ((f + (ph || 0)) % per) / per));
  function create(canvas, layout, opts) {
    const L = layout, sk = L.skin || {}, rex = { x: L.start.x, y: L.start.y, vx: 0, vy: 0, state: "ground", face: 1, anim: 0, inv: 0, plat: null, apex: 0, lad: null, coyote: 0, buf: 0 };
    let G, clock = 0, flames = [], spawnT = 0, springsT = {}, got = new Set(), bartT = 0;   // bartT: frames since Bart last heaved a barrel (Barge)
    const barge = sk.scene === "barge";   // Barnacle Barge: rolling barrels + deck crabs (+ swaying cargo hooks) instead of lantern flames
    const coinList = (L.coins || []).map((c, i) => ({ x: c[0], y: c[1], i }));
    const statics = L.floors.map((f, i) => ({ id: "f" + i, y: f[0], x1: f[1], x2: f[2] }));
    function movers(f) {
      const out = [];
      (L.elevators || []).forEach((e, i) => { const y = ease(e.y2, e.y1, f, e.period, e.phase), y0 = ease(e.y2, e.y1, f - 1, e.period, e.phase); out.push({ id: "e" + i, y, x1: e.x, x2: e.x + e.w, dy: y - y0, dx: 0, mover: e }); });
      (L.hmovers || []).forEach((m, i) => { const x = ease(m.x1, m.x2 - m.w, f, m.period, m.phase), x0 = ease(m.x1, m.x2 - m.w, f - 1, m.period, m.phase); out.push({ id: "h" + i, y: m.y, x1: x, x2: x + m.w, dx: x - x0, dy: 0, mover: m }); });
      return out;
    }
    let mv = movers(0);
    const surfaces = () => statics.concat(mv);
    const byId = id => surfaces().find(s => s.id === id);
    const convDir = c => c.dir * (Math.floor(clock / (c.flip || 1e9)) % 2 ? -1 : 1);
    const convAt = (x, y) => (L.conveyors || []).find(c => Math.abs(c.y - y) < 0.6 && x >= c.x1 && x <= c.x2);
    const floorAt = (x, y) => statics.find(s => Math.abs(s.y - y) < 0.6 && x >= s.x1 - 1 && x <= s.x2 + 1);
    function respawn() {
      Object.assign(rex, { x: L.start.x, y: L.start.y, vx: 0, vy: 0, state: "ground", face: 1, plat: null, lad: null, apex: L.start.y, coyote: 0, buf: 0 });
      const f0 = surfaces().find(s => Math.abs(s.y - rex.y) < 0.6 && rex.x >= s.x1 && rex.x <= s.x2); rex.plat = f0 ? f0.id : null;
      flames = []; spawnT = G ? G.K.flameFirst : DEF.flameFirst; clock = 0; bartT = 999;
      (L.flames || []).forEach(f => flames.push({ x: f[0], y: f[1], dir: f[2] || 1, st: "walk", cool: 0, kind: "flame" }));
      if (barge) (L.crabs || []).forEach(c => flames.push({ x: c[0], y: c[1], dir: c[2] || 1, st: "walk", cool: 60, kind: "crab" }));
    }
    function die(kind, text) { G.die(kind, rex.x, text); }
    function updateFlames() {
      const K = G.K;
      const nb = flames.filter(f => f.kind === "barrel").length;
      // anti-clumping: a new patroller waits a moment if its spawn deck already has 2
      // Barge: Bart holds the next barrel while the top two rows already have 2 hazards (barrels now zig-zag down, so they stay up top longer)
      const spawnFull = L.flameSpawn && (barge ? flames.filter(o => o.y <= 72.5).length >= 2 : flames.filter(o => o.kind !== "barrel" && o.st === "walk" && Math.abs(o.y - L.flameSpawn[1]) < 0.6).length >= 2);
      if (spawnT > 0) spawnT--;
      if (spawnT <= 0 && spawnFull) spawnT = 30;
      else if (spawnT <= 0 && (barge ? nb < Math.max(2, K.maxFlames - 1) : flames.length < K.maxFlames) && L.flameSpawn) { spawnT = K.flameEvery; const sp = L.flameSpawn; flames.push({ x: sp[0], y: sp[1], dir: sp[2] || -1, st: "walk", cool: 30, kind: barge ? "barrel" : "flame" }); if (barge) bartT = 0; G.sfx("throw"); }
      // anti-clumping: how many patrollers (crabs / flames) stand on the floor at height y
      const onFloor = y => flames.filter(o => o.kind !== "barrel" && o.st === "walk" && Math.abs(o.y - y) < 0.6).length;
      const crowdCap = y => y <= 72 ? 2 : 2;
      flames.forEach(fl => {
        if (fl.cool > 0) fl.cool--;
        if (fl.kind === "barrel") { updateBarrel(fl, K); return; }
        if (fl.st === "climb") {
          fl.y += fl.vy * K.flameClimb;
          if ((fl.vy < 0 && fl.y <= fl.lad.y1) || (fl.vy > 0 && fl.y >= fl.lad.y2)) { fl.y = fl.vy < 0 ? fl.lad.y1 : fl.lad.y2; fl.st = "walk"; fl.cool = 50; fl.dir = G.rng() < 0.5 ? -1 : 1;
            if (flames.filter(o => o !== fl && o.kind !== "barrel" && o.st === "walk" && Math.abs(o.y - fl.y) < 0.6).length >= 2) { fl.st = "climb"; fl.vy = -fl.vy; } }   // deck already has 2: climb back
          return;
        }
        const f = floorAt(fl.x, fl.y); if (!f) { fl.y += 2; if (fl.y > H + 20) fl.dead = true; return; }
        const c = convAt(fl.x, fl.y); fl.x += fl.dir * K.flameSpeed + (c ? convDir(c) * K.convSpd * 0.6 : 0);
        if (fl.x < f.x1 + 3) { fl.x = f.x1 + 3; fl.dir = 1; } if (fl.x > f.x2 - 3) { fl.x = f.x2 - 3; fl.dir = -1; }
        const crowd = flames.filter(o => o.kind !== "barrel" && o.st === "walk" && Math.abs(o.y - fl.y) < 0.6).length >= 2;
        if (crowd) {   // this deck is crowded: head for a ladder that leads to a deck with room
          let best = null;
          for (const ld of (L.ladders || [])) {
            const up = Math.abs(fl.y - ld.y2) < 0.6, down = Math.abs(fl.y - ld.y1) < 0.6; if (!up && !down) continue;
            const destY = up ? ld.y1 : ld.y2;
            if (flames.filter(o => o.kind !== "barrel" && o.st === "walk" && Math.abs(o.y - destY) < 0.6).length >= 2) continue;
            const d = Math.abs(ld.x - fl.x); if (!best || d < best.d) best = { ld, d, up };
          }
          if (best) { if (best.d <= 0.8 && !fl.cool) { fl.st = "climb"; fl.lad = best.ld; fl.vy = best.up ? -1 : 1; fl.x = best.ld.x; fl.cool = 40; } else fl.dir = best.ld.x > fl.x ? 1 : -1; }
        }
        if (fl.cool) return;
        for (const ld of (L.ladders || [])) {
          if (Math.abs(fl.x - ld.x) > 0.8) continue;
          const up = Math.abs(fl.y - ld.y2) < 0.6, down = Math.abs(fl.y - ld.y1) < 0.6; if (!up && !down) continue;
          const toward = (up && rex.y < fl.y - 4) || (down && rex.y > fl.y + 4);
          const destY = up ? ld.y1 : ld.y2, crowded = onFloor(fl.y) >= crowdCap(fl.y), destFull = onFloor(destY) >= crowdCap(destY);
          let p = toward ? 0.75 : 0.25; if (crowded && !destFull) p = Math.max(p, 0.7);
          if (!destFull && G.rng() < p) { fl.st = "climb"; fl.lad = ld; fl.vy = up ? -1 : 1; fl.x = ld.x; }
          fl.cool = 40; break;
        }
      });
      flames = flames.filter(f => !f.dead);
    }
    // rolling wooden barrel: rolls along a deck, sometimes rolls down a ladder, drops off open deck edges onto the deck below,
    // and on the bottom deck rolls off the open end and away (so fresh barrels keep coming and nothing piles up on top)
    const belowAt = (x, y) => statics.filter(s => s.y > y + 4 && x >= s.x1 - 1 && x <= s.x2 + 1).sort((a, b) => a.y - b.y)[0];
    const belowAny = y => statics.filter(s => s.y > y + 4).sort((a, b) => a.y - b.y)[0];   // next deck down anywhere (a barrel that slid off sideways still lands on it)
    function updateBarrel(fl, K) {
      const spd = K.flameSpeed * 1.15;
      if (fl.st === "fall") {
        fl.y += 2.1; fl.spin = (fl.spin || 0) + 1;
        if (fl.landY != null && fl.y >= fl.landY) { fl.y = fl.landY; fl.st = "walk"; fl.cool = 20;
          if (fl.edgeDrop) {   // fell off a deck edge: turn around and roll back across this deck (zig-zag down, Donkey Kong style)
            fl.edgeDrop = false; fl.dir = fl.edgeDir ? -fl.edgeDir : -fl.dir;
            const lf = floorAt(fl.x, fl.y);
            if (lf) { if (fl.dir > 0 && fl.x < lf.x1 + 4) fl.x = lf.x1 + 4; if (fl.dir < 0 && fl.x > lf.x2 - 4) fl.x = lf.x2 - 4; }
          } }
        else if (fl.y > H + 12) fl.dead = true;
        return;
      }
      if (fl.st === "climb") {
        fl.y += K.flameClimb * 1.3; fl.spin = (fl.spin || 0) + 1;
        if (fl.y >= fl.lad.y2) { fl.y = fl.lad.y2; fl.st = "walk"; fl.cool = 30; fl.dir = G.rng() < 0.5 ? -1 : 1;
          const lf = floorAt(fl.x, fl.y);   // rolled down a ladder: head the way that lets it roll across this deck, not straight off a nearby edge
          if (lf) { const room = fl.dir > 0 ? lf.x2 - fl.x : fl.x - lf.x1; if (room < 48) fl.dir = -fl.dir; } }
        return;
      }
      const f = floorAt(fl.x, fl.y);
      if (!f) { fl.st = "fall"; fl.edgeDrop = true; fl.edgeDir = fl.dir; const b = belowAt(fl.x, fl.y) || belowAny(fl.y); fl.landY = b ? b.y : null; return; }
      const c = convAt(fl.x, fl.y); fl.x += fl.dir * spd + (c ? convDir(c) * K.convSpd * 0.6 : 0); fl.spin = (fl.spin || 0) + fl.dir;
      const bottom = fl.y >= 236;
      if (fl.x < f.x1 + 2 || fl.x > f.x2 - 2) {
        const edge = fl.x < f.x1 + 2 ? -1 : 1, open = edge < 0 ? f.x1 <= 1 : f.x2 >= W - 1;
        if (bottom && open) { fl.x += fl.dir * spd; if (fl.x < -10 || fl.x > W + 10) fl.dead = true; return; }   // rolls away off the ship at the bottom
        if (bottom) { fl.x = edge < 0 ? f.x1 + 2 : f.x2 - 2; fl.dir = -edge; return; }   // bottom deck inner end: turn around
        const b = belowAt(Math.max(2, Math.min(W - 2, fl.x)), fl.y);
        if (!b) { fl.x = edge < 0 ? f.x1 + 2 : f.x2 - 2; fl.dir = -edge; return; }
        fl.x = Math.max(3, Math.min(W - 3, fl.x)); fl.st = "fall"; fl.landY = b.y; fl.edgeDrop = true; fl.edgeDir = edge; return;   // drops off the deck edge (open side or over the deck below)
      }
      if (fl.cool) return;
      for (const ld of (L.ladders || [])) {
        if (Math.abs(fl.x - ld.x) > 0.9 || Math.abs(fl.y - ld.y1) > 0.6) continue;   // ladder going down from this deck
        if (G.rng() < 0.45) { fl.st = "climb"; fl.lad = ld; fl.x = ld.x; }
        fl.cool = 30; break;
      }
    }
    // swaying cargo hooks: pendulum from a pivot (px, py), length len, angle amp * sin
    function hookPos() {
      return (L.hooks || []).map(h => { const a = h.amp * Math.sin(2 * Math.PI * (clock + (h.phase || 0)) / h.period); return { x: h.px + Math.sin(a) * h.len, y: h.py + Math.cos(a) * h.len, a, h }; });
    }
    function update() {
      const K = G.K, inp = G.input; clock++; if (bartT < 999) bartT++; mv = movers(clock);
      if (clock / 60 >= K.timeLimit) return die("time");
      const dx = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
      if (dx) rex.face = dx;
      if (rex.state === "climb") {
        const ld = rex.lad; let moved = false;
        if (inp.up) { rex.y -= K.climbSpd; moved = true; } else if (inp.down) { rex.y += K.climbSpd; moved = true; }
        if (moved) rex.anim++;
        if (rex.y <= ld.y1) { rex.y = ld.y1; rex.state = "ground"; const f = floorAt(rex.x, rex.y); rex.plat = f ? f.id : null; }
        else if (rex.y >= ld.y2) { rex.y = ld.y2; rex.state = "ground"; const f = floorAt(rex.x, rex.y); rex.plat = f ? f.id : null; }
      } else if (rex.state === "ground") {
        let s = byId(rex.plat);
        if (s && s.mover) { rex.x += s.dx; rex.y = s.y; }
        const ladUp = (L.ladders || []).find(ld => Math.abs(rex.x - ld.x) < 8 && Math.abs(rex.y - ld.y2) < 1.5);
        const ladDn = (L.ladders || []).find(ld => Math.abs(rex.x - ld.x) < 8 && Math.abs(rex.y - ld.y1) < 1.5);
        if (inp.up && ladUp) { rex.state = "climb"; rex.lad = ladUp; rex.x = ladUp.x; return; }
        if (inp.down && ladDn) { rex.state = "climb"; rex.lad = ladDn; rex.x = ladDn.x; return; }
        rex.vx = dx * K.walk; rex.x += rex.vx; if (dx) rex.anim++;
        const c = s && !s.mover && convAt(rex.x, rex.y); if (c) rex.x += convDir(c) * K.convSpd;
        rex.x = Math.max(4, Math.min(W - 4, rex.x));
        rex.coyote = 0;
        if (rex.buf > 0) rex.buf--;
        if (inp.jumpQ > 0 || inp.jumpTap || rex.jumpNow) { rex.jumpNow = false; inp.jumpQ = 0; inp.jumpTap = false; rex.buf = 0; rex.vy = K.jumpV; rex.state = "air"; rex.apex = rex.y; rex.plat = null; rex.airFrom = "jump"; G.sfx("jump"); S.jumps++; return; }
        for (let i = 0; i < (L.springs || []).length; i++) { const sp = L.springs[i]; if (Math.abs(rex.y - sp.y) < 0.6 && Math.abs(rex.x - sp.x) < 6) { rex.vy = K.springV; rex.state = "air"; rex.apex = rex.y; rex.plat = null; springsT[i] = 24; G.sfx("bonus"); return; } }
        s = byId(rex.plat);
        if (!s || rex.x < s.x1 - 2 || rex.x > s.x2 + 2) { rex.state = "air"; rex.vy = 0.3; rex.apex = rex.y; rex.plat = null; rex.coyote = 6; rex.airFrom = "walk"; }   // walked off a ledge: 6 frames of coyote time
      } else {
        // midair steering: hold left / right to nudge, let go to keep momentum gently
        if (dx !== 0) { const tv = dx * K.walk * 0.95; rex.vx += (tv - rex.vx) * 0.22; } else rex.vx *= 0.97;
        // coyote time: a jump pressed just after walking off a ledge still jumps
        if (rex.coyote > 0) { rex.coyote--; if (inp.jumpQ > 0 || inp.jumpTap) { inp.jumpQ = 0; inp.jumpTap = false; rex.vy = K.jumpV; rex.coyote = 0; rex.apex = rex.y; G.sfx("jump"); S.jumps++; } }
        // jump buffering: a jump pressed shortly before landing fires on touchdown
        if ((inp.jumpQ > 0 || inp.jumpTap) && rex.vy > 0) { rex.buf = 6; inp.jumpTap = false; }
        else if (rex.buf > 0) rex.buf--;
        const y0 = rex.y; rex.vy = Math.min(4, rex.vy + K.grav); rex.y += rex.vy; rex.x = Math.max(4, Math.min(W - 4, rex.x + rex.vx * 0.9));
        if (rex.vy > 0) {
          const land = surfaces().filter(s => rex.x >= s.x1 - 2 && rex.x <= s.x2 + 2 && y0 <= s.y + 0.8 + Math.max(0, -(s.dy || 0)) && rex.y >= s.y - 0.01).sort((a, b) => a.y - b.y)[0];
          if (land) { rex.y = land.y; rex.state = "ground"; rex.plat = land.id; rex.vy = 0; rex.coyote = 0; if (rex.y - rex.apex > K.fallDie) return die("fall", "OOF!"); if (rex.buf > 0 || inp.jumpQ > 0) { rex.jumpNow = true; } }
        }
        if (rex.y > H + 8) return die("fall", "OOPS!");
      }
      coinList.forEach(c => { if (!got.has(c.i) && Math.abs(rex.x - c.x) < 7 && Math.abs(rex.y - 8 - c.y) < 10) { got.add(c.i); G.coin(c.x, c.y, c.i); } });
      updateFlames();
      // sprite-accurate hazard boxes: Reginald is 10 wide x 16 tall, feet at rex.y; hazards are ~8-9 px tall, so a jump clears them well before its peak
      if (rex.inv <= 0) for (const fl of flames) {
        if (Math.abs(fl.x - rex.x) < (fl.kind === "barrel" ? 9 : 8.5) - 4 && rex.y > fl.y - 8 && rex.y - 13 < fl.y) return die("hit", fl.kind === "barrel" ? "BONK!" : "OUCH!");
      }
      if (rex.inv <= 0) for (const hk of hookPos()) if (Math.abs(hk.x - rex.x) < 7 && rex.y > hk.y - 7 && rex.y - 14 < hk.y + 3) return die("hit", "BONK!");
      const g = L.goal; if (rex.state === "ground" && Math.abs(rex.y - g.y) < 1 && rex.x >= g.x1 && rex.x <= g.x2) { G.win(); }
      Object.keys(springsT).forEach(k => { if (springsT[k] > 0) springsT[k]--; });
    }
    // ---- drawing ----
    const R = (b, x, y, w, h, c) => { b.fillStyle = c; b.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
    let bg = null;
    function background() {
      const c = document.createElement("canvas"); c.width = W; c.height = H; const b = c.getContext("2d"), sky = sk.sky || ["#0b1a3a", "#17305e", "#2a4a7a"];
      sky.forEach((col, i) => R(b, 0, i * H / sky.length, W, H / sky.length + 1, col));
      const rnd = ArcadeKit.seeded(L.seed || 7);
      if (sk.scene === "barge") {   // inside Bart's barnacle-crusted ship: hull planks, portholes, barnacles, down to the dark keel timber (no water: we are inside the boat)
        for (let y = 20; y < H; y += 8) { R(b, 0, y, W, 7, (y >> 3) & 1 ? "#5a3a20" : "#4f321b"); R(b, 0, y + 7, W, 1, "#2a1a0e"); }
        for (let i = 0; i < 70; i++) R(b, rnd() * W, 20 + rnd() * 210, 2, 2, rnd() < 0.5 ? "#c8c8bc" : "#9a9a8e");
        for (const [x, y] of [[40, 50], [184, 92], [56, 176], [170, 210], [112, 134]]) { R(b, x - 6, y - 6, 12, 12, "#2a1a0e"); R(b, x - 4, y - 4, 8, 8, "#9fc8e8"); R(b, x - 3, y - 3, 3, 3, "#e8f6ff"); }
        R(b, 0, 248, W, H - 248, "rgba(26,14,6,0.35)");   // dark keel timber along the bottom of the hull
      } else if (sk.scene === "lighthouse") {   // inside Stormlight Lighthouse: round stone walls, a stormy window, big brass gears
        for (let y = 16; y < H; y += 10) for (let x = ((y / 10) & 1) * 10 - 10; x < W; x += 20) { R(b, x, y, 19, 9, (x + y) % 3 ? "#5a5e6a" : "#50545e"); }
        for (const [x, y] of [[36, 60], [176, 140]]) { R(b, x - 12, y - 18, 24, 32, "#2a2e38"); R(b, x - 10, y - 16, 20, 28, "#2c3e6b"); R(b, x - 10, y - 4, 20, 16, "#1f2e52"); R(b, x - 1, y - 16, 2, 28, "#2a2e38"); R(b, x - 10, y - 2, 20, 2, "#2a2e38"); }
        for (const [x, y, r] of [[112, 96, 16], [196, 40, 10], [20, 196, 12]]) { b.fillStyle = "#8a6a2a"; b.beginPath(); b.arc(x, y, r, 0, 7); b.fill(); b.fillStyle = "#c8a04a"; b.beginPath(); b.arc(x, y, r - 4, 0, 7); b.fill(); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; R(b, x + Math.cos(a) * r - 2, y + Math.sin(a) * r - 2, 4, 4, "#8a6a2a"); } R(b, x - 2, y - 2, 4, 4, "#4a3a1a"); }
      } else {   // Cinder Spire: castle stone, banners and torches
        for (let y = 16; y < H; y += 12) for (let x = ((y / 12) & 1) * 12 - 12; x < W; x += 24) R(b, x, y, 23, 11, (x * 3 + y) % 5 ? "#4a3e52" : "#433849");
        for (const x of [30, 194]) { R(b, x - 8, 40, 16, 40, "#8a1f2a"); R(b, x - 8, 80, 8, 6, "#8a1f2a"); R(b, x, 80, 8, 4, "#8a1f2a"); R(b, x - 3, 52, 6, 6, "#ffd23f"); }
        for (const [x, y] of [[100, 180], [140, 90]]) { R(b, x - 1, y, 3, 8, "#5a3a20"); R(b, x - 2, y - 5, 5, 5, "#ff9a2a"); R(b, x - 1, y - 7, 3, 3, "#ffd23f"); }
        R(b, 92, 20, 40, 14, "#1d2148"); for (let i = 0; i < 6; i++) R(b, 94 + rnd() * 36, 22 + rnd() * 10, 1, 1, "#fff");
      }
      return c;
    }
    function drawFloor(b, x1, x2, y) {
      const w = x2 - x1, sc = sk.scene;
      if (sc === "barge") { R(b, x1, y, w, 5, "#a8703a"); R(b, x1, y, w, 1, "#d9a066"); R(b, x1, y + 5, w, 1, "#4a2a10"); for (let x = x1 + 6; x < x2; x += 14) R(b, x, y + 2, 1, 1, "#4a2a10"); }
      else if (sc === "lighthouse") { R(b, x1, y, w, 5, "#7a7f8e"); R(b, x1, y, w, 1, "#b8bccb"); R(b, x1, y + 5, w, 1, "#2a2e38"); for (let x = x1 + 4; x < x2; x += 10) R(b, x, y + 2, 2, 1, "#3a3e48"); }
      else { R(b, x1, y, w, 6, "#8a7f8e"); R(b, x1, y, w, 1, "#c8bcc8"); R(b, x1, y + 6, w, 1, "#2a2230"); for (let x = x1 + 8; x < x2; x += 16) R(b, x, y + 1, 1, 5, "#5a5060"); }
    }
    function drawWorld(b) {
      if (!bg) bg = background(); b.drawImage(bg, 0, 0);
      const f = G.S.frame;
      // ladders
      (L.ladders || []).forEach(ld => { const rope = sk.scene === "barge", side = rope ? "#c8a46a" : "#b0b4c0"; R(b, ld.x - 5, ld.y1, 1, ld.y2 - ld.y1, side); R(b, ld.x + 4, ld.y1, 1, ld.y2 - ld.y1, side); for (let y = ld.y1 + 3; y < ld.y2; y += 5) R(b, ld.x - 5, y, 10, 1, side); });
      statics.forEach(s => drawFloor(b, s.x1, s.x2, s.y));
      // conveyors: a dark belt with chevrons running the way it moves right now (it switches every few seconds; a warning blink first)
      (L.conveyors || []).forEach(c => {
        const d = convDir(c), warn = c.flip && (clock % c.flip) > c.flip - 50 && ((f >> 3) & 1);
        R(b, c.x1, c.y, c.x2 - c.x1, 5, "#2a2a30"); R(b, c.x1, c.y, c.x2 - c.x1, 1, warn ? "#ff8a3a" : "#5a5a66");
        for (let x = c.x1 + ((f * (d > 0 ? 1 : -1) * 0.5) % 8 + 8) % 8; x < c.x2 - 3; x += 8) { const col = warn ? "#ff8a3a" : "#ffd23f"; if (d > 0) { R(b, x, c.y + 1, 1, 1, col); R(b, x + 1, c.y + 2, 1, 1, col); R(b, x, c.y + 3, 1, 1, col); } else { R(b, x + 1, c.y + 1, 1, 1, col); R(b, x, c.y + 2, 1, 1, col); R(b, x + 1, c.y + 3, 1, 1, col); } }
        R(b, c.x1 - 2, c.y - 1, 4, 7, "#8a6a2a"); R(b, c.x2 - 2, c.y - 1, 4, 7, "#8a6a2a");
      });
      // hammocks / spring nets
      (L.springs || []).forEach((sp, i) => { const dip = springsT[i] > 0 ? 3 : 1; b.fillStyle = "#e8d8a8"; for (let k = -8; k <= 8; k++) { const yy = sp.y - 4 + Math.round(dip * (1 - (k * k) / 64)); b.fillRect(sp.x + k, yy, 1, 1); if (k % 3 === 0) b.fillRect(sp.x + k, yy - 1, 1, 1); } R(b, sp.x - 10, sp.y - 8, 2, 8, "#6a4a2a"); R(b, sp.x + 8, sp.y - 8, 2, 8, "#6a4a2a"); });
      // elevators (a crate platform on pulley ropes) and ferry platforms
      mv.forEach(s => { if (s.id[0] === "e") { R(b, s.x1 + 3, 14, 1, s.y - 14, "#c8a46a"); R(b, s.x2 - 4, 14, 1, s.y - 14, "#c8a46a"); R(b, s.x1 + 1, 13, s.x2 - s.x1 - 2, 3, "#8a6a2a"); }
        R(b, s.x1, s.y, s.x2 - s.x1, 4, "#c8904f"); R(b, s.x1, s.y, s.x2 - s.x1, 1, "#f0c890"); R(b, s.x1, s.y + 4, s.x2 - s.x1, 1, "#4a2a10"); });
      coinList.forEach(c => { if (!got.has(c.i)) G.drawCoin(c.x, c.y); });
      // the goal at the top
      const g = L.goal, gx = (g.x1 + g.x2) / 2;
      if (g.kind === "princess" && !barge) { P2Art.bart(b, false, gx + 18, g.y, true); P2Art.princess(b, gx - 2, g.y, (f >> 4) & 1, false); if (((f / 120) | 0) % 2 === 0) P2Art.bubble(b, gx - 2, g.y - 26, "HELP! HELP!\nSAVE ME!"); }
      else if (barge && g.kind !== "princess") drawHatch(b, gx, g.y, G.S.mode === "win");
      else if (barge && g.kind === "princess") { /* +8: Bart and Rosabella are drawn by drawRailPrincess / drawBartThrower */ }
      else if (g.kind === "beacon") { R(b, gx - 10, g.y - 24, 20, 24, "#3a3e48"); R(b, gx - 8, g.y - 22, 16, 14, G.S.mode === "win" ? "#fff6a8" : "#8a8a6a"); R(b, gx - 12, g.y - 26, 24, 3, "#8a6a2a"); R(b, gx - 4, g.y - 32, 8, 6, "#8a6a2a"); }
      else if (g.kind === "door") { R(b, gx - 9, g.y - 22, 18, 22, "#2a1a0e"); R(b, gx - 7, g.y - 20, 14, 20, "#6b3e1f"); R(b, gx + 3, g.y - 11, 2, 2, "#ffd23f"); if (L.window) { R(b, gx + 18, g.y - 44, 16, 18, "#1d2148"); P2Art.princess(b, gx + 26, g.y - 26, (f >> 4) & 1, true); if (((f / 140) | 0) % 2 === 0) P2Art.bubble(b, gx + 10, g.y - 48, "HELP! HELP!\nSAVE ME!"); } }
      else { R(b, gx - 2, g.y - 20, 2, 20, "#c8c8c8"); R(b, gx, g.y - 20, 12, 8, "#ffd23f"); }
      hookPos().forEach(hk => drawHook(b, hk));
      flames.forEach(fl => fl.kind === "barrel" ? drawBarrel(b, fl) : fl.kind === "crab" ? drawCrab(b, fl, f) : P2Art.flame(b, fl.x, fl.y, f + (fl.x | 0)));
      if (barge && L.flameSpawn && G.S.mode !== "win") drawBartThrower(b, f);
      if (barge && L.goal.kind === "princess") { drawEscapeRope(b); if (G.S.mode !== "win") drawRailPrincess(b, f); }
    }
    // Barge +5..+7 goal: a wooden deck hatch with stairs going up to the next deck (Reginald is chasing Bart up through the ship)
    function drawHatch(b, gx, y, open) {
      const x = Math.round(gx);
      // dark stairwell opening
      R(b, x - 10, y - 15, 20, 15, "#2a1608");
      R(b, x - 9, y - 14, 18, 14, "#120a04");
      // wooden steps climbing up and back into the opening (each step narrower and higher)
      for (let i = 0; i < 4; i++) { const sw = 16 - i * 2, sy = y - 2 - i * 3; R(b, x - sw / 2, sy, sw, 2, "#a8703a"); R(b, x - sw / 2, sy, sw, 1, "#e0a866"); }
      // side posts
      R(b, x - 10, y - 15, 2, 15, "#6e4218"); R(b, x + 8, y - 15, 2, 15, "#6e4218");
      R(b, x - 10, y - 15, 1, 15, "#a8703a");
      // hatch lid propped open against the back, with iron hinge
      R(b, x - 11, y - 16, 22, 2, "#6e4218"); R(b, x - 11, y - 16, 22, 1, "#c4843f");
      const lh = open ? 12 : 9;
      for (let i = 0; i < lh; i++) { const lx = x + 9 + Math.round(i * 0.25); R(b, lx, y - 16 - i, 3, 1, "#7a4a22"); R(b, lx, y - 16 - i, 1, 1, "#c4843f"); }
      R(b, x - 11, y - 1, 22, 1, "#d9a066");
    }
    // +8 Bart's Rail: Rosabella stands at the rail; Bart (drawn by drawBartThrower) is right beside her
    function drawRailPrincess(b, f) {
      const g = L.goal, px = 199;
      P2Art.princess(b, px, g.y, (f >> 4) & 1, false);
      if (((f / 120) | 0) % 2 === 0) P2Art.bubble(b, px - 4, g.y - 26, "HELP! HELP!\nSAVE ME!");
    }
    // Barnacle Bart up on the Barge, heaving barrels down at Reginald (Joe, voice call Dec 20), classic Donkey Kong style.
    // He stands just behind L.flameSpawn beside a little stack of barrels, facing the way the barrels roll. Decorative only: no hitbox.
    const bartRail = () => barge && L.goal.kind === "princess";
    function bartSpot() {   // where Bart stands: just behind the barrel spawn, or on +8 just left of Rosabella
      const sp = L.flameSpawn, d = sp[2] || -1;
      if (bartRail()) return { x: 189, y: sp[1], d: -1 };
      if (L.bartX != null) return { x: L.bartX, y: sp[1], d: sp[2] || -1 };
      return { x: Math.max(9, Math.min(W - 9, sp[0] - d * 10)), y: sp[1], d };
    }
    function drawBartPose(b, bx, y, d, pose, t) {   // pose: idle | up | toss
      P2Art.bart(b, pose === "toss" && ((t >> 2) & 1) === 1, bx, y, d < 0);
      if (pose === "up") {   // wind-up: hefts the barrel up in front of him, arms raised
        drawBarrel(b, { x: bx + d * 3, y: y - 11 });
        R(b, bx + d * 3 - 6, y - 20, 2, 3, "#1f1f28"); R(b, bx + d * 3 + 5, y - 20, 2, 3, "#1f1f28");
      } else if (pose === "toss") {   // heaves it forward: out in front, then down onto the deck where it starts rolling
        const k = Math.min(1, t / 12), tx = bx + d * (4 + 12 * k), ty = y - 11 + 11 * k * k;
        drawBarrel(b, { x: tx, y: ty, spin: t * 2 });
        R(b, bx + d * 6 - 1, y - 13, 3, 2, "#1f1f28");
      }
    }
    function drawBartThrower(b, f) {
      const { x: bx, y, d } = bartSpot();
      if (bartRail()) {   // barrel stack at the right end of the top deck, behind Bart by the escape rope
        const sx = 197; drawBarrel(b, { x: sx, y }); drawBarrel(b, { x: sx + 1, y: y - 11 });
      } else {
        const sx = bx - d * 13;
        if (sx > 5 && sx < W - 5) { drawBarrel(b, { x: sx - 5, y }); drawBarrel(b, { x: sx + 6, y }); drawBarrel(b, { x: sx + 0.5, y: y - 11 }); }
      }
      const windup = spawnT > 0 && spawnT <= 18 && flames.filter(o => o.kind === "barrel").length < Math.max(2, G.K.maxFlames - 1);
      drawBartPose(b, bx, y, d, bartT < 12 ? "toss" : windup ? "up" : "idle", bartT);
    }
    // Barge win scenes (Joe, Dec 20): +5..+7 Bart scrambles straight up the deck hatch beside him (never past Reginald);
    // +8 Bart grabs Rosabella, runs to the escape rope over the rail on the right (away from Reginald) and slides down it to his lifeboat.
    const ROPE_X = 207;
    let bartDrawX = null;   // Bart's x as last drawn (for QA)
    function drawEscapeRope(b) {   // wooden pulley on a davit over the right rail, rope dropping down the side of the ship to the lifeboat
      const x = ROPE_X;
      R(b, x - 2, 8, 3, 8, "#6e4218"); R(b, x - 9, 8, 12, 2, "#6e4218"); R(b, x - 9, 8, 12, 1, "#a8703a");   // davit arm
      R(b, x - 3, 10, 5, 5, "#8a6a2a"); R(b, x - 2, 11, 3, 3, "#c8a04a"); R(b, x - 1, 12, 1, 1, "#4a3a1a");   // pulley wheel
      for (let y = 15; y < 214; y += 4) { R(b, x - 1, y, 2, 3, "#d8bc84"); R(b, x, y + 2, 1, 1, "#a8884e"); }
      R(b, x - 13, 34, 8, 2, "#6e4218"); R(b, x - 13, 33, 2, 4, "#6e4218");   // rail post at the deck end
      // lifeboat waiting below
      R(b, x - 14, 214, 26, 5, "#8a4a22"); R(b, x - 12, 219, 22, 2, "#6e3214"); R(b, x - 14, 214, 26, 1, "#d9a066"); R(b, x - 10, 216, 18, 1, "#3a1c0a");
    }
    function drawBargeWin(b, t) {
      const g = L.goal, gx = (g.x1 + g.x2) / 2, { x: bx, y } = bartSpot();
      if (bartRail()) {
        const px = 199;
        if (t < 26) {   // turns and grabs Rosabella
          const x = bx + Math.min(1, t / 22) * (px - 5 - bx); bartDrawX = x;
          P2Art.bart(b, false, x, y, false);
          P2Art.princess(b, px, y, true, true);
        } else if (t < 60) {   // carries her right, to the escape rope
          const x = Math.min(ROPE_X - 1, px - 5 + (t - 26) * 0.6); bartDrawX = x;
          P2Art.bart(b, (t >> 3) & 1, x, y, false);
          b.save(); b.translate(Math.round(x) - 2, Math.round(y) - 18); b.rotate(Math.PI / 2); P2Art.princess(b, 0, 6, ((t >> 4) & 1) === 1, true); b.restore();
        } else {   // slides down the rope over the side into the lifeboat
          const yy = y + (t - 60) * 1.3; bartDrawX = ROPE_X - 1;
          if (yy < 214) {
            P2Art.bart(b, (t >> 3) & 1, ROPE_X - 1, yy, false);
            b.save(); b.translate(ROPE_X - 3, Math.round(yy) - 18); b.rotate(Math.PI / 2); P2Art.princess(b, 0, 6, ((t >> 4) & 1) === 1, true); b.restore();
          }
        }
        return;
      }
      // +5..+7: Bart scrambles straight up into the hatch right beside him
      const hx = L.bartX != null ? bx + (gx > bx ? 6 : -6) : bx;   // steps into the hatch mouth right beside him (away from Reginald)
      const k = Math.min(1, t / 12), x = bx + (hx - bx) * k; bartDrawX = x;
      b.save(); b.beginPath(); b.rect(0, 0, W, y - 2); b.clip();   // inside the hatch he disappears up the stairwell
      const up = Math.max(0, t - 8) / 36;
      if (up < 1.2) P2Art.bart(b, (t >> 2) & 1, x, y - up * 22, false);
      b.restore();
    }
    function drawBarrel(b, fl) {
      const x = Math.round(fl.x), y = Math.round(fl.y), k = ((Math.floor((fl.spin || 0) / 2) % 4) + 4) % 4;
      const out = "#2a1608", wood = "#c4843f", lite = "#e8b066", mid = "#a86a30", dark = "#6e4218", iron = "#2e2e38", ironL = "#8a8a98";
      // outline
      R(b, x - 5, y - 11, 10, 1, out); R(b, x - 6, y - 10, 12, 9, out); R(b, x - 5, y - 1, 10, 1, out);
      // body (slightly bulging middle)
      R(b, x - 4, y - 10, 8, 9, wood); R(b, x - 5, y - 9, 10, 7, wood);
      R(b, x - 4, y - 10, 8, 1, lite); R(b, x - 5, y - 9, 1, 7, mid);
      R(b, x + 3, y - 9, 2, 7, dark); R(b, x - 4, y - 2, 8, 1, dark);
      // plank seams that turn as it rolls
      const seams = [[-3, 0, 3], [-2, 1, 3], [1, 2, -3], [2, -3, -1]][k];
      seams.forEach(sx => { if (sx > -5 && sx < 4) R(b, x + sx, y - 9, 1, 7, mid); });
      R(b, x + [-1, 0, 1, 0][k], y - 6, 1, 2, lite);
      // iron hoops with a highlight
      R(b, x - 5, y - 8, 10, 1, iron); R(b, x - 5, y - 4, 10, 1, iron); R(b, x - 4, y - 8, 1, 1, ironL); R(b, x - 4, y - 4, 1, 1, ironL);
      if (fl.st === "fall") { R(b, x - 3, y - 12, 6, 1, lite); }
    }
    function drawCrab(b, fl, f) {
      const x = Math.round(fl.x), y = Math.round(fl.y), k = (f >> 3) & 1, d = fl.dir || 1;
      const out = "#3a0c08", red = "#e8402a", lt = "#ff7a52", dk = "#a02418";
      // legs
      for (const lx of [-6, -4, 4, 6]) { const up = ((lx + k) & 2) ? 0 : 1; R(b, x + lx, y - 3 + up, 1, 3 - up, out); R(b, x + (lx > 0 ? lx - 1 : lx + 1), y - 3, 1, 1, dk); }
      // claws (front claw raised, snapping)
      const fx = d > 0 ? x + 5 : x - 8, bx = d > 0 ? x - 8 : x + 5;
      R(b, fx, y - 9 - k, 3, 4, out); R(b, fx + 1, y - 8 - k, 1, 2, red); R(b, d > 0 ? x + 4 : x - 5, y - 5, 1, 2, dk);
      R(b, bx, y - 7 + k, 3, 3, out); R(b, bx + 1, y - 6 + k, 1, 1, red);
      // shell
      R(b, x - 5, y - 6, 10, 5, out); R(b, x - 4, y - 7, 8, 1, out);
      R(b, x - 4, y - 5, 8, 3, red); R(b, x - 3, y - 6, 6, 1, red); R(b, x - 3, y - 5, 3, 1, lt); R(b, x - 4, y - 2, 8, 1, dk);
      // eye stalks
      R(b, x - 3, y - 9, 1, 2, out); R(b, x + 2, y - 9, 1, 2, out); R(b, x - 3, y - 9, 1, 1, "#fff"); R(b, x + 2, y - 9, 1, 1, "#fff");
    }
    function drawHook(b, hk) {
      const h = hk.h, x = Math.round(hk.x), y = Math.round(hk.y);
      const n = Math.max(2, Math.round(h.len / 3));
      for (let i = 0; i < n; i++) { const t = i / n; R(b, h.px + (hk.x - h.px) * t - 1, h.py + (hk.y - h.py) * t, 2, 3, i & 1 ? "#3a3a44" : "#2a2a32"); R(b, h.px + (hk.x - h.px) * t - 1, h.py + (hk.y - h.py) * t, 1, 2, i & 1 ? "#c8c8d4" : "#9a9aa8"); }
      R(b, h.px - 3, h.py - 2, 6, 3, "#3a2412"); R(b, h.px - 2, h.py - 2, 4, 1, "#8a5a2a");
      // iron hook: dark outline then bright steel
      R(b, x - 2, y - 2, 4, 4, "#2a2a32"); R(b, x - 3, y + 1, 3, 4, "#2a2a32"); R(b, x - 1, y + 4, 4, 2, "#2a2a32"); R(b, x + 2, y + 1, 2, 4, "#2a2a32");
      R(b, x - 1, y - 1, 2, 3, "#d8dce6"); R(b, x - 2, y + 2, 1, 2, "#b8bcc8"); R(b, x - 1, y + 4, 3, 1, "#b8bcc8"); R(b, x + 2, y + 2, 1, 2, "#e8ecf4");
    }
    function drawRex(b) { P2Art.heroAt(b, rex.state === "air" ? "jump" : rex.state === "climb" ? "climb" : (rex.vx ? "walk" : "stand"), rex.x, rex.y, rex.face < 0, rex.anim); }
    const S = { jumps: 0 };
    G = ArcadeKit.makeGame(canvas, layout, opts, {
      knobs: Object.assign({}, DEF), rex,
      respawn, update, drawWorld, drawRex,
      hud: b => P2Art.hudClock(b, G.K.timeLimit - clock / 60),
      drawWin: (b, t) => {
        if (barge && L.flameSpawn) drawBargeWin(b, t);
        if (L.winBubble && t < 200) P2Art.bubble(b, bartRail() ? 150 : 112, bartRail() ? 70 : 90, L.winBubble);
      },
      coinTotal: () => coinList.length,
      api: GG => (P2Art.useHero(GG), { applyCollected(list) { (list || []).forEach(i => got.add(i)); GG.S.coins = got.size; }, get flames() { return flames; }, getFlames() { return flames; }, get clock() { return clock; }, bartX() { return bartDrawX != null ? bartDrawX : (barge && L.flameSpawn ? bartSpot().x : null); }, teleport(x, y) { rex.x = x; rex.y = y; rex.state = "air"; rex.vy = 0; } })
    });
    respawn();
    return G.api;
  }
  return { create, DEF };
})();
// ---- the 12 Part 2 climb levels: Barnacle Barge (2), Stormlight Lighthouse (6), Cinder Spire (10) ----
const P2_CLIMB_T = {
  hull: { floors: [[240, 0, 224], [198, 0, 224], [156, 0, 224], [114, 0, 224], [72, 0, 224], [36, 64, 172]], ladders: [[196, 198, 240], [28, 156, 198], [120, 114, 156], [196, 72, 114], [100, 36, 72]],
    coins: [[60, 228], [150, 186], [80, 144], [170, 102], [40, 60], [140, 24]], start: [16, 240], goal: [150, 172, 36], flameSpawn: [80, 36, 1] },
  pulley: { floors: [[240, 0, 224], [198, 0, 96], [198, 136, 224], [156, 0, 96], [156, 136, 224], [114, 0, 96], [114, 136, 224], [72, 0, 96], [72, 136, 224], [36, 40, 184]],
    ladders: [[24, 198, 240], [60, 156, 198], [200, 114, 156], [160, 72, 114], [176, 36, 72]], elevators: [{ x: 96, w: 40, y1: 72, y2: 198, period: 360 }],
    coins: [[150, 228], [30, 186], [180, 144], [40, 102], [60, 60], [116, 24]], start: [200, 240], goal: [44, 70, 36], flameSpawn: [150, 36, -1] },
  bounce: { floors: [[240, 0, 224], [198, 0, 224], [156, 100, 224], [114, 0, 150], [72, 60, 224], [36, 110, 224]],
    ladders: [[200, 198, 240], [180, 156, 198], [130, 72, 114], [200, 36, 72]], springs: [{ x: 24, y: 198 }],
    conveyors: [{ y: 198, x1: 56, x2: 168, dir: 1, flip: 150 }, { y: 72, x1: 80, x2: 186, dir: -1, flip: 130 }],
    coins: [[110, 228], [130, 144], [200, 144], [40, 102], [100, 102], [150, 60], [140, 24]], start: [16, 240], goal: [190, 220, 36], flameSpawn: [150, 36, -1] },
  gauntlet: { floors: [[240, 0, 224], [198, 0, 80], [198, 150, 224], [156, 0, 140], [114, 120, 224], [72, 0, 140], [36, 176, 224]],
    ladders: [[40, 198, 240], [20, 156, 198], [130, 72, 114]], hmovers: [{ y: 198, x1: 80, x2: 150, w: 28, period: 300 }], springs: [{ x: 204, y: 198 }],
    conveyors: [{ y: 114, x1: 140, x2: 224, dir: -1, flip: 140 }], elevators: [{ x: 140, w: 36, y1: 36, y2: 72, period: 320 }],
    coins: [[120, 228], [100, 144], [40, 144], [180, 102], [30, 60], [100, 60], [200, 24]], start: [12, 240], goal: [196, 222, 36], flameSpawn: [60, 72, 1] }
};
function p2ClimbLayout(t, o) {
  const T = P2_CLIMB_T[t], m = !!o.mirror, X = x => m ? W2_CL - x : x, span = (a, b) => m ? [W2_CL - b, W2_CL - a] : [a, b];
  const lay = { title: o.title, skin: o.skin, seed: o.seed || 3, hint: o.hint || "",
    floors: T.floors.map(f => [f[0]].concat(span(f[1], f[2]))), ladders: T.ladders.map(l => ({ x: X(l[0]), y1: l[1], y2: l[2] })),
    elevators: (T.elevators || []).map(e => Object.assign({}, e, { x: m ? W2_CL - e.x - e.w : e.x, period: Math.round(e.period * (o.elev || 1)) })),
    hmovers: (T.hmovers || []).map(h => Object.assign({}, h, span(h.x1, h.x2).reduce((a, v, i) => (a[i ? "x2" : "x1"] = v, a), {}), { period: Math.round(h.period * (o.elev || 1)) })),
    springs: (T.springs || []).concat(o.springs || []).map(s => ({ x: X(s.x), y: s.y })),
    conveyors: (T.conveyors || []).concat(o.conveyors || []).map(c => Object.assign({}, c, span(c.x1, c.x2).reduce((a, v, i) => (a[i ? "x2" : "x1"] = v, a), {}), { dir: m ? -c.dir : c.dir })),
    coins: T.coins.map(c => [X(c[0]), c[1]]), start: { x: X(T.start[0]), y: T.start[1] },
    goal: Object.assign({ kind: o.goalKind || "flag" }, span(T.goal[0], T.goal[1]).reduce((a, v, i) => (a[i ? "x2" : "x1"] = v, a), {}), { y: T.goal[2] }),
    flameSpawn: [X(T.flameSpawn[0]), T.flameSpawn[1], m ? -T.flameSpawn[2] : T.flameSpawn[2]], window: !!o.window, winBubble: o.winBubble || "",
    crabs: (o.crabs || []).map(c => [X(c[0]), c[1], m ? -(c[2] || 1) : (c[2] || 1)]), hooks: (o.hooks || []).map(h => Object.assign({}, h, { px: X(h.px) })),
    knobs: Object.assign({}, o.knobs || {}), winLine: o.winLine || "" };
  return lay;
}
const W2_CL = 224;
// Barnacle Barge +5..+7 (Joe, Dec 20): the hatch and Bart sit on the far side of the top deck from the ladder Reginald climbs up,
// so when Reginald reaches the hatch Bart just scrambles straight up it, never running past Reginald.
// +5 ladder up at x=100, hatch right; +6 ladder up at x=176, hatch left; +7 ladder up at x=24, hatch moved to the right end.
const BART_SPOTS = { 0: { spawn: [128, 36, -1], bartX: 178, goal: [140, 162] }, 1: { spawn: [96, 36, 1], bartX: 46, goal: [58, 84] }, 2: { spawn: [56, 36, -1], bartX: 106, goal: [76, 100] } };
const P2_CLIMB_SKIN = { barge: { scene: "barge", sky: ["#0d1a33", "#14284a", "#1d3a60"] }, lighthouse: { scene: "lighthouse", sky: ["#1a1d28", "#22262f"] }, spire: { scene: "spire", sky: ["#1a1424", "#221a2e"], clear: "#1a1424" } };
const P2_CLIMB_LAYOUTS = {};
[["barge", 2, [["hull", "Barnacle Hull", { crabs: [[70, 198, 1], [150, 114, -1]] }], ["pulley", "Pulley Crates", { crabs: [[40, 198, 1], [180, 114, -1]], hooks: [{ px: 168, py: 116, len: 34, amp: 1.0, period: 170 }] }], ["bounce", "Rigging Nets", { mirror: true, crabs: [[60, 198, 1], [170, 72, -1]] }], ["gauntlet", "Bart's Rail", { goalKind: "princess", flameSpawn: [186, 36, -1], winBubble: "HAR HAR! TO THE\nLIFEBOAT!", crabs: [[60, 240, 1], [40, 156, -1]], hooks: [{ px: 176, py: 158, len: 34, amp: 1.0, period: 160 }] }]], { maxList: [3, 4, 4, 5], flameSpeed: 0.6, flameStep: 0.04, flameEvery: 240, flameFirst: 60 }],
 ["lighthouse", 6, [["hull", "Spiral Stairs", { mirror: true, conveyors: [{ y: 156, x1: 40, x2: 180, dir: 1, flip: 160 }] }], ["bounce", "Gear Room", {}], ["pulley", "Lamp Lifts", { mirror: true, conveyors: [{ y: 240, x1: 30, x2: 190, dir: -1, flip: 140 }] }], ["gauntlet", "The Great Beacon", { goalKind: "beacon", mirror: true, winBubble: "THE BEACON IS LIT!" }]], { maxList: [4, 4, 5, 5], flameSpeed: 0.68, flameStep: 0.04, flameEvery: 210, flameFirst: 60 }],
 ["spire", 10, [["pulley", "Castle Stairwell", { springs: [{ x: 200, y: 240 }] }], ["gauntlet", "The Armory", { mirror: true }], ["bounce", "Bell Ropes", { elev: 0.9 }], ["gauntlet", "The Tower Window", { goalKind: "door", window: true, elev: 0.85, winBubble: "I'M COMING,\nPRINCESS ROSABELLA!" }]], { maxList: [5, 5, 5, 5], flameSpeed: 0.76, flameStep: 0.04, flameEvery: 190, flameFirst: 60, flameClimb: 0.55 }]
].forEach(([skin, stop, lvls, kn]) => lvls.forEach(([t, name, o], i) => {
  const { maxList, flameStep, ...baseKn } = kn;
  const key = "p2s" + stop + "l" + (i + 1), knobs = Object.assign({}, baseKn, { timeLimit: [120, 113, 107, 100][i], maxFlames: maxList[i], flameSpeed: +(kn.flameSpeed + flameStep * i).toFixed(3) });
  const lay8 = p2ClimbLayout(t, Object.assign({ title: name, skin: P2_CLIMB_SKIN[skin], seed: stop * 10 + i, knobs }, o));
  if (o.flameSpawn) lay8.flameSpawn = o.flameSpawn.slice();
  if (skin === "barge" && BART_SPOTS[i]) { const bs = BART_SPOTS[i]; lay8.flameSpawn = bs.spawn.slice(); if (bs.goal) { lay8.goal.x1 = bs.goal[0]; lay8.goal.x2 = bs.goal[1]; } lay8.bartX = bs.bartX; }
  if (key === "p2s2l4") lay8.goal.x1 = 178;
  P2_CLIMB_LAYOUTS[key] = Object.assign(lay8, { stop, level: i + 1, p2: true });
}));
