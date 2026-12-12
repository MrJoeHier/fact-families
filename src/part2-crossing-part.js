/* ===== PART 2 Crossing (Frogger style), Part 2 only. New: rowboat mode (Reginald rows a rowboat between drifting hazards instead of
   hopping on foot), sideways currents that push him, slippery ice floes that slide him on landing, a lever tile that has to be hit
   before the far dock opens, and a sweeping lighthouse beam that lights only a band of lanes at a time. Field 224 x 256. ===== */
const P2Crossing = (() => {
  const W = 224, H = 256, T = 16, TOP = 24;
  const DEF = { hopFrames: 8, holdRepeat: 13, timeLimit: 80, speedMul: 1, pad: 3, readyInput: true };
  function create(canvas, layout, opts) {
    const L = layout, sk = L.skin || {}, rows = L.rows || 14, boat = !!L.rowboat;
    const rowY = r => TOP + r * T, feet = r => rowY(r) + T - 3;
    const rex = { x: L.start.col * T + 8, row: L.start.row, y: feet(L.start.row), hop: 0, from: null, to: null, face: 0, anim: 0, inv: 0, slide: 0, slideDir: 0, lastDx: 0, holdT: 0 };
    let G, clock = 0, switchOn = !L.switch, got = new Set(), msgT = 0, msg = "";
    const coinList = (L.coins || []).map((c, i) => ({ row: c.row, col: c.col, i }));
    const lane = r => (L.lanes || []).find(l => l.row === r);
    function itemsOf(l, clk) {
      const out = []; if (!l || !l.items) return out;
      for (const it of l.items) {
        const len = it.len * T, P = Math.max(it.gap * it.count, W + len + 8), sp = it.speed * G.K.speedMul * (it.dir || 1);
        for (let k = 0; k < it.count; k++) { const x = (((it.offset || 0) + k * it.gap + sp * clk) % P + P) % P - len; out.push({ x, len, type: it.type, vx: sp, it }); }
      }
      return out;
    }
    const isWater = l => boat ? (!l || l.kind !== "goal") : !!(l && l.kind === "water");
    function startHop(dc, dr) {
      const nr = rex.row + dr, nx = rex.x + dc * T;
      if (nr < 0 || nr >= rows || nx < 4 || nx > W - 4) { G.sfx("bump"); return; }
      if (nr === 0) {   // the far side: only the open dock slots (and only once the lever is pulled)
        const col = Math.round((nx - 8) / T);
        if (!switchOn) { msg = L.switchMsg || "PULL THE LEVER FIRST!"; msgT = 90; G.sfx("bump"); return; }
        if (L.goal.cols.indexOf(col) < 0) { G.sfx("bump"); return; }
      }
      if (dc) rex.lastDx = dc;
      rex.from = { x: rex.x, row: rex.row }; rex.to = { x: dc ? Math.round((nx - 8) / T) * T + 8 : nx, row: nr }; rex.hop = 1; rex.face = dc || (dr < 0 ? 0 : 2); G.sfx("hop"); rex.slide = 0;
    }
    function respawn() { Object.assign(rex, { x: L.start.col * T + 8, row: L.start.row, y: feet(L.start.row), hop: 0, slide: 0, holdT: 0 }); clock = 0; }
    function die(kind, text) { G.die(kind, rex.x, text); }
    function update() {
      const K = G.K, inp = G.input; clock++;
      if (msgT > 0) msgT--;
      if (clock / 60 >= K.timeLimit) return die("time");
      if (rex.hop) {
        rex.hop++; const u = Math.min(1, rex.hop / K.hopFrames);
        rex.x = rex.from.x + (rex.to.x - rex.from.x) * u; rex.y = feet(rex.from.row) + (feet(rex.to.row) - feet(rex.from.row)) * u - (boat ? 0 : Math.sin(Math.PI * u) * 5);
        if (rex.hop >= K.hopFrames) { rex.hop = 0; rex.row = rex.to.row; rex.y = feet(rex.row); rex.anim++;
          if (rex.row === 0) { G.win(); return; }
          const l = lane(rex.row); if (l && l.slip) { rex.slide = 16; rex.slideDir = rex.lastDx || (l.items && l.items[0] ? l.items[0].dir || 1 : 1); }
          if (L.switch && !switchOn && rex.row === L.switch.row && Math.abs(rex.x - (L.switch.col * T + 8)) < 9) { switchOn = true; G.sfx("exit"); G.fx("text", rex.x, rex.y - 18, "CLUNK!"); msg = L.switchDone || "THE GATE IS OPEN!"; msgT = 120; }
        }
        return;
      }
      // input: a fresh tap hops at once; holding repeats; JUMP hops forward
      let dc = 0, dr = 0;
      if (inp.tap) { const t = inp.tap; inp.tap = null; dc = t === "left" ? -1 : t === "right" ? 1 : 0; dr = t === "up" ? -1 : t === "down" ? 1 : 0; rex.holdT = 0; }
      else if (inp.jumpQ > 0) { inp.jumpQ = 0; inp.jumpTap = false; dr = -1; }
      else if (inp.left || inp.right || inp.up || inp.down) { if (++rex.holdT >= K.holdRepeat) { rex.holdT = 0; dc = inp.left ? -1 : inp.right ? 1 : 0; dr = inp.up ? -1 : inp.down ? 1 : 0; if (dc) dr = 0; } }
      else rex.holdT = 0;
      if (dc || dr) { startHop(dc, dr); if (rex.hop) return; }
      const l = lane(rex.row), items = itemsOf(l, clock), pad = K.pad;
      if (l && l.current) rex.x += l.current * K.speedMul;
      if (rex.slide > 0) { rex.slide--; rex.x += rex.slideDir * 0.7; }
      if (isWater(l) && !boat) {   // on foot: ride a platform or splash
        const on = items.find(it => rex.x >= it.x + pad && rex.x <= it.x + it.len - pad);
        if (!on) return die("splash", "SPLASH!");
        rex.x += on.vx;
        if (on.type === "lily" && on.it.sink && ((clock + (on.it.offset | 0)) % on.it.sink) > on.it.sink - 60) return die("splash", "GLUB!");
      } else if (l && l.items) {   // the rowboat (all water) or a land lane: everything moving is a hazard
        if (items.some(it => rex.x + 5 > it.x + pad && rex.x - 5 < it.x + it.len - pad)) return die("hit", boat ? "CRASH!" : "BONK!");
      }
      if (rex.x < 3 || rex.x > W - 3) { if (boat) rex.x = Math.max(4, Math.min(W - 4, rex.x)); else return die("splash", "SPLASH!"); }
      coinList.forEach(c => { if (!got.has(c.i) && c.row === rex.row && Math.abs(rex.x - (c.col * T + 8)) < 9) { got.add(c.i); G.coin(c.col * T + 8, feet(c.row) - 6, c.i); } });
    }
    // ---- drawing ----
    const R = (b, x, y, w, h, c) => { b.fillStyle = c; b.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
    const PALS = {
      harbor: { sky: ["#f0a060", "#d87850", "#9a5060"], water: "#1f5f6a", water2: "#1a5560", hi: "#5fb0b0", safe: "#3a2a1a", land: "#6a5a4a" },
      frost: { sky: ["#bfe0f4", "#d8eefa", "#eef8ff"], water: "#1f4f8a", water2: "#1a4680", hi: "#9fd3ff", safe: "#eef6ff", land: "#d8e8f4" },
      marsh: { sky: ["#141a2a", "#1c2438", "#242e44"], water: "#24402e", water2: "#203a2a", hi: "#4a7a4a", safe: "#3a4a2a", land: "#4a5a30" }
    };
    const P = PALS[sk.scene] || PALS.harbor;
    function drawBack(b, f) {
      P.sky.forEach((c, i) => R(b, 0, i * 8, W, 8, c));
      if (sk.scene === "harbor") {   // the raided village on the shore, still smoking (kid-safe: smoke, no flames on anyone)
        for (const [x, w, h] of [[8, 22, 10], [36, 18, 14], [62, 26, 9], [150, 20, 12], [176, 30, 10]]) { R(b, x, 24 - h, w, h, "#3a2a2a"); R(b, x + 2, 22 - h, w - 4, 2, "#5a3a2a"); }
        for (let k = 0; k < 6; k++) { const x = 20 + k * 36 + Math.sin((f + k * 40) / 50) * 3; R(b, x, 2 + ((f / 3 + k * 9) % 20) * -0.4 + 8, 6, 4, "rgba(80,80,90,.55)"); }
      } else if (sk.scene === "frost") { b.fillStyle = "#fff"; for (let k = 0; k < 20; k++) b.fillRect((k * 53 + f * 0.3) % W, (k * 29 + f * 0.6) % 24, 1, 1); }
      else { b.fillStyle = "#e8f0ff"; for (let k = 0; k < 14; k++) b.fillRect((k * 61) % W, (k * 17) % 20 + 2, 1, 1); R(b, 190, 3, 8, 8, "#e8e8c8"); }
    }
    function drawLaneBg(b, r, l, f) {
      const y = rowY(r), water = isWater(l) || (l && l.kind === "water");
      if (r === 0) return drawGoal(b, y, f);
      if (water && !(l && l.kind === "safe" && !boat)) { R(b, 0, y, W, T, r & 1 ? P.water : P.water2); b.fillStyle = P.hi; for (let x = ((f >> 2) + r * 13) % 24 - 24; x < W; x += 24) b.fillRect(x + (l && l.current ? (f * l.current) % 24 : 0), y + 5 + (r & 1) * 4, 5, 1);
        if (l && l.current) { b.fillStyle = "rgba(255,255,255,.35)"; for (let x = 0; x < W; x += 32) { const xx = ((x + f * l.current * 2) % W + W) % W; b.fillRect(xx, y + 8, 6, 1); b.fillRect(xx + (l.current > 0 ? 6 : -1), y + 7, 1, 3); } } }
      else if (l && l.kind === "land") { R(b, 0, y, W, T, P.land); b.fillStyle = "rgba(0,0,0,.12)"; for (let x = (r * 7) % 12; x < W; x += 12) b.fillRect(x, y + 4 + (x % 3) * 3, 2, 1); }
      else { R(b, 0, y, W, T, P.safe); R(b, 0, y, W, 1, "rgba(255,255,255,.18)"); if (sk.scene === "marsh") { b.fillStyle = "#5a7a3a"; for (let x = 3; x < W; x += 9) b.fillRect(x, y + 2 + (x % 4), 1, 6); } }
    }
    function drawGoal(b, y, f) {
      const open = switchOn;
      if (sk.scene === "harbor") {   // the hull of Bart's ship, with rope ladders where the rowboat can tie up
        R(b, 0, y - 8, W, T + 8, "#4f321b"); for (let yy = y - 8; yy < y + T; yy += 5) R(b, 0, yy, W, 1, "#2a1a0e"); for (let x = 6; x < W; x += 22) R(b, x, y - 4, 2, 2, "#c8c8bc");
        L.goal.cols.forEach(c => { const x = c * T + 8; R(b, x - 5, y - 8, 1, T + 6, "#d8b27a"); R(b, x + 4, y - 8, 1, T + 6, "#d8b27a"); for (let yy = y - 6; yy < y + T; yy += 4) R(b, x - 5, yy, 10, 1, "#d8b27a"); });
      } else if (sk.scene === "frost") {
        R(b, 0, y, W, T, "#f4faff"); R(b, 0, y + T - 2, W, 2, "#bcd4e8"); L.goal.cols.forEach(c => { R(b, c * T + 2, y + 2, 12, 12, "#d8ecff"); }); P2Art.helper(b, (L.goal.cols[0] * T + 8) + 22, y + 15, true, "#3a6a9a");
      } else {   // the marsh dock behind a sluice gate (open once the lever is pulled), the hermit waiting by his skiff
        R(b, 0, y, W, T, "#3a2a1a"); for (let x = 0; x < W; x += 8) R(b, x, y, 7, T - 2, "#6b4a2a");
        L.goal.cols.forEach(c => { const x = c * T; if (!open) { R(b, x, y, T, T, "#4a4a52"); for (let k = 2; k < T; k += 4) R(b, x + k, y, 2, T, "#2a2a30"); } else R(b, x + 1, y + 1, T - 2, T - 2, "#8a6a3a"); });
        P2Art.helper(b, L.goal.cols[L.goal.cols.length - 1] * T + 30, y + 15, true, "#6a5a3a");
      }
    }
    function drawItem(b, it, y, f) {
      const x = it.x, w = it.len, t = it.type;
      if (t === "debris") { R(b, x + 1, y + 3, w - 2, 10, "#3a2a1e"); R(b, x + 1, y + 3, w - 2, 2, "#5a4030"); for (let k = 4; k < w - 3; k += 7) { R(b, x + k, y + 1 - ((f >> 3) + k) % 2, 2, 2, "#ff9a2a"); R(b, x + k, y, 1, 1, "#ffd23f"); } R(b, x + 2, y + 13, w - 4, 1, "#9fd3ff"); }
      else if (t === "barrel") { for (let k = 0; k < w; k += 16) { R(b, x + k + 2, y + 2, 12, 12, "#8a5426"); R(b, x + k + 2, y + 5, 12, 1, "#3a2a1a"); R(b, x + k + 2, y + 10, 12, 1, "#3a2a1a"); R(b, x + k + 3, y + 2, 2, 12, "#a8703a"); } }
      else if (t === "skiff") { R(b, x + 2, y + 6, w - 4, 7, "#6b4422"); R(b, x, y + 5, w, 2, "#8a5a2a"); R(b, x + 4, y + 13, w - 8, 1, "#2a1a0e"); P2Art.crew(b, x + w / 2, y + 8, it.vx < 0); }
      else if (t === "floe") { R(b, x + 1, y + 3, w - 2, 11, "#e8f4ff"); R(b, x + 1, y + 3, w - 2, 2, "#ffffff"); R(b, x + 2, y + 13, w - 4, 1, "#9fc8e8"); for (let k = 6; k < w - 4; k += 11) R(b, x + k, y + 7, 3, 1, "#bcd8ee"); }
      else if (t === "seal") { R(b, x + 2, y + 6, w - 4, 8, "#7a7f8e"); R(b, x + (it.vx > 0 ? w - 7 : 2), y + 4, 5, 6, "#8a8f9e"); R(b, x + (it.vx > 0 ? w - 5 : 3), y + 5, 1, 1, "#000"); R(b, x + (it.vx > 0 ? 2 : w - 6), y + 12, 4, 2, "#5a5f6e"); }
      else if (t === "log") { R(b, x + 1, y + 3, w - 2, 10, "#6b4a2a"); R(b, x + 1, y + 3, w - 2, 2, "#8a6a3a"); R(b, x, y + 4, 2, 8, "#c8a06a"); R(b, x + w - 2, y + 4, 2, 8, "#c8a06a"); }
      else if (t === "lily") { const sinking = it.it.sink && ((clock + (it.it.offset | 0)) % it.it.sink) > it.it.sink - 60; for (let k = 0; k < w; k += 16) { R(b, x + k + 2, y + 4, 12, 9, sinking && (f >> 2) & 1 ? "#2a5a3a" : "#4aae48"); R(b, x + k + 7, y + 4, 2, 4, "#24402e"); } }
      else if (t === "gator") { R(b, x + 1, y + 6, w - 2, 7, "#3a6a2a"); for (let k = 3; k < w - 6; k += 5) R(b, x + k, y + 5, 2, 1, "#5a8a3a"); const hx = it.vx > 0 ? x + w - 8 : x; R(b, hx, y + 7, 8, 5, "#4a7a3a"); R(b, hx + (it.vx > 0 ? 5 : 2), y + 6, 1, 1, "#ffd23f"); }
      else if (t === "wisp") { const k = (f >> 3) & 1; R(b, x + w / 2 - 3, y + 4 - k, 6, 6, "#b8ffd8"); R(b, x + w / 2 - 2, y + 5 - k, 4, 4, "#ffffff"); b.fillStyle = "rgba(184,255,216,.25)"; b.fillRect(x + w / 2 - 7, y, 14, 14); }
      else R(b, x, y + 3, w, 10, "#888");
    }
    function drawWorld(b) {
      const f = G.S.frame; drawBack(b, f);
      for (let r = 0; r < rows; r++) drawLaneBg(b, r, lane(r), f);
      if (L.switch) { const x = L.switch.col * T, y = rowY(L.switch.row); R(b, x + 2, y + 10, 12, 4, "#5a5a62"); R(b, x + 7, y + 2, 2, 9, switchOn ? "#8a8a8a" : "#c8c8c8"); R(b, x + (switchOn ? 10 : 3), y + 1, 4, 4, switchOn ? "#3fb04c" : "#e74c3c"); }
      coinList.forEach(c => { if (!got.has(c.i)) G.drawCoin(c.col * T + 8, feet(c.row) - 6); });
      (L.lanes || []).forEach(l => itemsOf(l, clock).forEach(it => drawItem(b, it, rowY(l.row), f)));
      if (L.beam) {   // the lighthouse beam sweeps a lit band up and down the marsh; everywhere else is dark (a small lantern glow around Reginald)
        const band = L.beam.band || 3, c = (rows - 1) / 2 + (rows / 2) * Math.sin(2 * Math.PI * clock / (L.beam.period || 300)), cy = rex.y - 6;
        for (let r = 1; r < rows; r++) { const d = Math.abs(r - c); if (d < band / 2) continue; const a = Math.min(0.82, 0.45 + (d - band / 2) * 0.25); b.fillStyle = "rgba(4,8,16," + a.toFixed(2) + ")"; b.fillRect(0, rowY(r), W, T); }
        const g = b.createRadialGradient(rex.x, cy, 2, rex.x, cy, 26); g.addColorStop(0, "rgba(255,240,180,.28)"); g.addColorStop(1, "rgba(255,240,180,0)"); b.fillStyle = g; b.fillRect(rex.x - 26, cy - 26, 52, 52);
        const by = TOP + c * T + 8; b.fillStyle = "rgba(255,246,190,.10)"; b.fillRect(0, by - band * T / 2, W, band * T);
      }
      if (msgT > 0 && msg) P2Art.bubble(b, rex.x, rex.y - 20, msg);
    }
    function drawRex(b) {
      if (boat) {   // the rowboat with Reginald's top half; the oars dip with each stroke
        const x = Math.round(rex.x), y = Math.round(rex.y), st = rex.hop ? Math.sin(Math.PI * rex.hop / G.K.hopFrames) : 0;
        R(b, x - 8, y - 6, 16, 6, "#8a5426"); R(b, x - 9, y - 7, 18, 2, "#a8703a"); R(b, x - 6, y, 12, 1, "#4a2a10");
        R(b, x - 13, y - 5 - Math.round(st * 2), 5, 1, "#d9b27a"); R(b, x + 8, y - 5 - Math.round(st * 2), 5, 1, "#d9b27a");
        b.save(); b.beginPath(); b.rect(x - 8, y - 22, 16, 15); b.clip(); P2Art.hero(b, "stand", x - 5, y - 21, rex.lastDx < 0); b.restore();
        return;
      }
      P2Art.heroAt(b, rex.hop ? "jump" : "stand", rex.x, rex.y, rex.lastDx < 0, rex.anim);
    }
    G = ArcadeKit.makeGame(canvas, layout, opts, {
      knobs: Object.assign({}, DEF), rex, respawn, update, drawWorld, drawRex,
      hud: b => P2Art.hudClock(b, G.K.timeLimit - clock / 60),
      drawWin: (b, t) => { if (L.winBubble && t < 200) P2Art.bubble(b, 112, 80, L.winBubble); },
      coinTotal: () => coinList.length,
      api: GG => (P2Art.useHero(GG), { applyCollected(list) { (list || []).forEach(i => got.add(i)); GG.S.coins = got.size; }, get switchOn() { return switchOn; }, get clock() { return clock; }, get rexRow() { return rex.row; },
        place(col, row) { rex.x = col * T + 8; rex.row = row; rex.y = feet(row); rex.hop = 0; }, laneItems(r) { return itemsOf(lane(r), clock); }, hopTo(dc, dr) { startHop(dc, dr); } })
    });
    return G.api;
  }
  return { create, DEF };
})();
// ---- 12 Part 2 crossing levels: Smoldering Docks (1, rowboat), Frostbite Strait (3), Lantern Marsh (7) ----
const P2_CROSSING_LAYOUTS = {};
(function () {
  const it = (type, len, count, gap, speed, dir, offset, extra) => Object.assign({ type, len, count, gap, speed, dir, offset: offset || 0 }, extra || {});
  const add = (stop, level, lay) => { P2_CROSSING_LAYOUTS["p2s" + stop + "l" + level] = Object.assign({ rows: 14, start: { col: 7, row: 13 }, stop, level, p2: true }, lay); };
  const sk = { harbor: { scene: "harbor" }, frost: { scene: "frost" }, marsh: { scene: "marsh", clear: "#0a0f18" } };
  // Smoldering Docks: Reginald ROWS through the burning harbor's floating debris, barrels and Bart's skiffs to the side of the Barnacle Barge
  const docks = (lv, title, sp, cur, extraLanes) => add(1, lv, { title, skin: sk.harbor, rowboat: true, goal: { cols: lv >= 3 ? [3, 10] : [2, 7, 11] },
    lanes: [
      { row: 12, items: [it("barrel", 1, 3, 90, 0.45 * sp, 1, 10)] },
      { row: 11, items: [it("debris", 2, 2, 140, 0.55 * sp, -1, 40)], current: cur ? -0.12 : 0 },
      { row: 10, items: [it("skiff", 2, 2, 150, 0.7 * sp, 1, 0)] },
      { row: 9, items: [] },
      { row: 8, items: [it("barrel", 2, 3, 100, 0.6 * sp, -1, 30)], current: cur ? 0.18 : 0 },
      { row: 7, items: [it("debris", 3, 2, 170, 0.5 * sp, 1, 80)] },
      { row: 6, items: [it("skiff", 2, 2, 130, 0.85 * sp, -1, 10)] },
      { row: 5, items: [] },
      { row: 4, items: [it("debris", 2, 3, 110, 0.65 * sp, 1, 0)], current: cur ? -0.2 : 0 },
      { row: 3, items: [it("barrel", 1, 4, 70, 0.8 * sp, -1, 20)] },
      { row: 2, items: [it("skiff", 3, 2, 160, 0.6 * sp, 1, 60)], current: cur ? 0.15 : 0 },
      { row: 1, items: lv >= 2 ? [it("debris", 2, 2, 150, 0.9 * sp, -1, 100)] : [] }
    ].concat(extraLanes || []), coins: [{ row: 9, col: 2 }, { row: 5, col: 11 }, { row: 1, col: 5 }].slice(0, 2 + (lv > 1 ? 1 : 0)),
    hint: lv === 1 ? "ROW BETWEEN THE DRIFTING JUNK!" : lv === 2 ? "CURRENTS PUSH YOUR BOAT!" : "", knobs: { timeLimit: 75 - lv * 3 }, winBubble: lv === 4 ? "BART'S SHIP! TIME TO CLIMB ABOARD!" : "" });
  docks(1, "Burning Harbor", 0.9, false); docks(2, "Harbor Currents", 1.0, true); docks(3, "Skiff Patrol", 1.12, true); docks(4, "The Barnacle Barge", 1.25, true);
  // Frostbite Strait: hop drifting ice floes (slippery), fight sideways arctic currents, dodge sliding seals on the snow banks
  const frost = (lv, title, sp) => add(3, lv, { title, skin: sk.frost, goal: { cols: [4, 9] },
    lanes: [
      { row: 13, kind: "safe" }, { row: 12, kind: "land", items: [it("seal", 2, 2, 140, 0.55 * sp, 1, 0)] },
      { row: 11, kind: "water", items: [it("floe", 3, 3, 90, 0.4 * sp, -1, 0)], slip: lv >= 2 },
      { row: 10, kind: "water", items: [it("floe", 2, 3, 85, 0.55 * sp, 1, 20)], current: lv >= 2 ? 0.15 : 0 },
      { row: 9, kind: "water", items: [it("floe", 4, 2, 130, 0.35 * sp, -1, 40)], slip: true },
      { row: 8, kind: "safe" }, { row: 7, kind: "land", items: [it("seal", 2, 2, 120, 0.7 * sp, -1, 30)] },
      { row: 6, kind: "water", items: [it("floe", 3, 3, 95, 0.5 * sp, 1, 0)], current: -0.18 * (lv >= 3 ? 1.4 : 1) },
      { row: 5, kind: "water", items: [it("floe", 2, 3, 80, 0.62 * sp, -1, 10)], slip: true },
      { row: 4, kind: "water", items: [it("floe", 3, 2, 120, 0.45 * sp, 1, 70)], current: lv >= 2 ? 0.2 : 0 },
      { row: 3, kind: "safe" }, { row: 2, kind: "land", items: [it("seal", 2, lv >= 3 ? 3 : 2, 100, 0.8 * sp, 1, 50)] },
      { row: 1, kind: "water", items: [it("floe", 3, 3, 90, 0.55 * sp, -1, 30)], slip: lv >= 3 }
    ], coins: [{ row: 8, col: 2 }, { row: 3, col: 12 }, { row: 13, col: 1 }], hint: lv === 1 ? "RIDE THE ICE FLOES!" : lv === 2 ? "ICE IS SLIPPERY!" : "",
    knobs: { timeLimit: 80 - lv * 4 }, winBubble: lv === 4 ? "THE PILOT SAYS: BART WENT\nUP GLACIER RIDGE!" : "" });
  frost(1, "Drifting Floes", 0.9); frost(2, "Slippery Ice", 1.0); frost(3, "Arctic Currents", 1.15); frost(4, "The Far Bank", 1.3);
  // Lantern Marsh: dark! only the sweeping beam (and Reginald's lantern) lights the lanes; logs, lily pads that sink, gators, will-o'-wisps;
  // pull the sluice lever halfway across to open the dock
  const marsh = (lv, title, sp) => add(7, lv, { title, skin: sk.marsh, goal: { cols: [6, 7] }, switch: { row: 7, col: lv % 2 ? 2 : 11 }, beam: { band: 4 - (lv >= 3 ? 1 : 0), period: 320 - lv * 20 },
    switchMsg: "FIND THE SLUICE LEVER!", switchDone: "CLUNK! THE SLUICE IS OPEN!",
    lanes: [
      { row: 13, kind: "safe" }, { row: 12, kind: "water", items: [it("log", 3, 3, 100, 0.45 * sp, 1, 0)] },
      { row: 11, kind: "water", items: [it("lily", 2, 4, 70, 0.3 * sp, -1, 10, { sink: lv >= 2 ? 360 : 0 })] },
      { row: 10, kind: "land", items: [it("wisp", 1, 2, 150, 0.6 * sp, 1, 40)] },
      { row: 9, kind: "water", items: [it("log", 4, 2, 140, 0.5 * sp, -1, 30)] },
      { row: 8, kind: "water", items: [it("lily", 2, 4, 75, 0.35 * sp, 1, 0, { sink: 300 })] },
      { row: 7, kind: "safe" },
      { row: 6, kind: "water", items: [it("gator", 3, 2, 150, 0.5 * sp, -1, 0), it("log", 2, 2, 150, 0.5 * sp, -1, 75)] },
      { row: 5, kind: "water", items: [it("log", 3, 3, 95, 0.6 * sp, 1, 20)] },
      { row: 4, kind: "land", items: [it("wisp", 1, 3, 110, 0.7 * sp, -1, 0)] },
      { row: 3, kind: "water", items: [it("lily", 2, 4, 72, 0.4 * sp, -1, 30, { sink: lv >= 3 ? 280 : 0 })] },
      { row: 2, kind: "water", items: [it("log", 3, 3, 100, 0.55 * sp, 1, 50)] },
      { row: 1, kind: "safe" }
    ], coins: [{ row: 7, col: 7 }, { row: 1, col: 1 }, { row: 10, col: 12 }], hint: lv === 1 ? "PULL THE LEVER, THEN CROSS!" : "",
    knobs: { timeLimit: 95 - lv * 5 }, winBubble: lv === 4 ? "THE HERMIT: TAKE MY SKIFF!\nSNEAK UNDER CINDER KEEP!" : "" });
  marsh(1, "Dark Water", 0.85); marsh(2, "Sinking Lilies", 0.95); marsh(3, "Gator Channel", 1.08); marsh(4, "The Hermit's Dock", 1.2);
})();
