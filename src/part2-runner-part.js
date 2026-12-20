/* ===== PART 2 Runner, Part 2 only. Flip-screen run like Part 1's, but on NON-LEVEL ground: slopes, basalt steps (a tall step
   needs a jump, a small one he walks up), one-way upper ledges for two-tier trails, ice / lava-tube arches he must DUCK or SLIDE under
   (Down / S, or the DUCK button on touch), steam geysers on a timer, an optional chaser (a giant snowball or a rolling boulder) and
   special exits: an ice chute slide (Glacier Ridge 4) and a drop through a dungeon grate (Obsidian Canyon 4). Field 224 x 256. ===== */
const P2Runner = (() => {
  const W = 224, H = 256;
  const DEF = { walk: 1.1, crawl: 0.6, grav: 0.2, jumpV: -3.1, stepUp: 6, timeLimit: 85, chaserSpeed: 0.85, chaserWait: 60, chaserGap: 80, geyserH: 64 };
  function create(canvas, layout, opts) {
    const L = layout, sk = L.skin || {}, scr = L.screens;
    const rex = { x: 14, y: 0, vx: 0, vy: 0, state: "ground", face: 1, anim: 0, inv: 0, plat: null, duck: false, slide: 0, scr: 0 };
    let G, clock = 0, got = new Set(), chaser = L.chaser ? { wx: -80, moving: false, rot: 0, y: 0 } : null, entryX = 14, entryScr = 0, exitT = 0;
    let ci = 0; const coinList = []; scr.forEach((s, si) => (s.coins || []).forEach(c => coinList.push({ si, x: c[0], y: c[1], i: ci++ })));
    function groundY(si, x) { let best = null; for (const g of scr[si].ground || []) { if (x < g[0] || x > g[2]) continue; const y = g[0] === g[2] ? Math.min(g[1], g[3]) : g[1] + (g[3] - g[1]) * (x - g[0]) / (g[2] - g[0]); if (best == null || y < best) best = y; } return best; }
    function ledgeAt(si, x, y) { return (scr[si].ledges || []).find(l => x >= l[0] && x <= l[1] && Math.abs(l[2] - y) < 0.6); }
    function archBottom(a, t) { return a.swing ? a.bottom - 16 * (0.5 + 0.5 * Math.sin(2 * Math.PI * (t + (a.phase || 0)) / a.swing)) : a.bottom; }
    // a geyser's steam column stops under an upper ledge, so the high trail is safe from it
    function colTop(si, g, gy) { let t = gy - G.K.geyserH; for (const l of scr[si].ledges || []) if (g.x + g.w > l[0] && g.x < l[1] && l[2] < gy && l[2] > t) t = l[2]; return t; }
    const geyserOn = (g, t) => ((t + (g.phase || 0)) % g.period) < g.period * 0.35;
    const geyserWarn = (g, t) => { const p = (t + (g.phase || 0)) % g.period; return p > g.period - 50; };
    function respawn() { entryScr = 0; entryX = 14; rex.scr = 0; rex.x = 14; rex.y = groundY(0, 14) || 200; rex.vx = rex.vy = 0; rex.state = "ground"; rex.plat = null; rex.duck = false; rex.slide = 0; clock = 0;
      if (chaser) { chaser.wx = rex.x - G.K.chaserGap; chaser.moving = false; chaser.wait = G.K.chaserWait; } }
    function die(kind, text) { G.die(kind, rex.x, text); }
    const wxOf = () => rex.scr * W + rex.x;
    function update() {
      const K = G.K, inp = G.input; clock++;
      if (clock / 60 >= K.timeLimit) return die("time");
      const last = rex.scr === scr.length - 1, goal = L.goal || { x: 196 };
      // ducking / sliding (only on the ground)
      const wantDuck = !!inp.down && rex.state === "ground";
      if (wantDuck && !rex.duck && Math.abs(rex.vx) >= K.walk * 0.9) rex.slide = 20;
      rex.duck = wantDuck;
      let dx = (inp.left ? -1 : 0) + (inp.right ? 1 : 0);
      if (dx) rex.face = dx;
      let sp = rex.duck ? (rex.slide > 0 ? K.crawl + (K.walk * 1.4 - K.crawl) * rex.slide / 20 : K.crawl) : K.walk;
      if (rex.slide > 0) { rex.slide--; if (!dx) dx = rex.face; }
      rex.vx = dx * sp;
      // jump
      const jumpNow = inp.jumpQ > 0 || inp.tap === "up"; if (inp.tap === "up") inp.tap = null;
      if (jumpNow && rex.state === "ground" && !rex.duck) { inp.jumpQ = 0; inp.jumpTap = false; rex.vy = K.jumpV; rex.state = "air"; rex.plat = null; G.sfx("jump"); }
      else if (jumpNow && rex.state !== "ground") { /* keep the press for a few frames (handled by the kit's jumpQ countdown) */ }
      // horizontal move with walls (a step taller than stepUp blocks)
      let nx = rex.x + rex.vx;
      if (rex.state === "ground") {
        if (rex.plat) { if (!(nx >= rex.plat[0] && nx <= rex.plat[1])) { rex.state = "air"; rex.vy = 0; rex.plat = null; } }
        else { const ny = groundY(rex.scr, nx); if (ny != null && ny < rex.y - K.stepUp) nx = rex.x; else if (ny == null || ny > rex.y + K.stepUp) { rex.state = "air"; rex.vy = 0; } else rex.y = ny; }
      } else { const ny = groundY(rex.scr, nx); if (ny != null && ny < rex.y - 2) nx = rex.x; }
      rex.x = nx;
      // screen flips
      if (rex.x > W - 2) { if (!last) { rex.scr++; rex.x = 4; } else rex.x = W - 2; }
      if (rex.x < 2) { if (rex.scr > 0) { rex.scr--; rex.x = W - 4; } else rex.x = 2; }
      // vertical
      if (rex.state === "air") {
        const py = rex.y; rex.vy = Math.min(4, rex.vy + K.grav); rex.y += rex.vy;
        if (rex.vy > 0) {
          const g = groundY(rex.scr, rex.x), lg = (scr[rex.scr].ledges || []).find(l => rex.x >= l[0] && rex.x <= l[1] && py <= l[2] + 0.5 && rex.y >= l[2]);
          if (lg && (g == null || lg[2] <= g)) { rex.y = lg[2]; rex.state = "ground"; rex.plat = lg; rex.vy = 0; }
          else if (g != null && py <= g + 1 && rex.y >= g) { rex.y = g; rex.state = "ground"; rex.vy = 0; }
        }
        if (rex.y > H + 8) return die("fall", sk.scene === "canyon" ? "OOPS!" : "OOPS!");
      } else if (!rex.plat) { const g = groundY(rex.scr, rex.x); if (g != null) rex.y = g; }
      if (rex.vx) rex.anim++;
      const s = scr[rex.scr], top = rex.y - (rex.duck ? 8 : 15);
      // arches: bonk unless ducking under them
      for (const a of s.arches || []) { const bt = archBottom(a, clock); if (rex.x + 4 > a.x && rex.x - 4 < a.x + a.w && top < bt && rex.y > bt - (a.h || 34)) return die("hit", "BONK!"); }
      for (const g of s.geysers || []) { if (!geyserOn(g, clock)) continue; const gy = groundY(rex.scr, g.x + g.w / 2) || 216, ct = colTop(rex.scr, g, gy); if (rex.x + 4 > g.x && rex.x - 4 < g.x + g.w && rex.y > ct) return die("hit", "WHOOSH!"); }
      coinList.forEach(c => { if (c.si === rex.scr && !got.has(c.i) && Math.abs(rex.x - c.x) < 8 && Math.abs(rex.y - 7 - c.y) < 11) { got.add(c.i); G.coin(c.x, c.y, c.i); } });
      // the chaser rolls along the ground behind him
      if (chaser) {
        if (!chaser.moving) { if ((chaser.wait = (chaser.wait == null ? K.chaserWait : chaser.wait) - 1) <= 0) chaser.moving = true; }
        else { chaser.wx += K.chaserSpeed; chaser.rot += K.chaserSpeed / 9; }
        const csi = Math.floor(chaser.wx / W), cx = chaser.wx - csi * W; chaser.y = csi >= 0 && csi < scr.length ? (groundY(csi, Math.max(0, Math.min(W, cx))) || chaser.y || 216) : 216;
        const onTop = rex.state === "ground" ? rex.y < chaser.y - 14 : rex.y < chaser.y - 18;
        if (chaser.wx + 10 > wxOf() - 3 && chaser.wx - 10 < wxOf() + 3 && !onTop) return die("hit", L.chaser.text || "WHUMP!");
      }
      if (last && rex.state === "ground" && !rex.plat && rex.x >= goal.x) { rex.vx = 0; G.win(); }
    }
    function winStep(t) {
      const ex = L.exit;
      if (ex === "chute") { if (t < 90) { rex.x += 1.6; const g = groundY(rex.scr, Math.min(W, rex.x)); rex.y = g != null ? g : rex.y + 2; rex.duck = true; } }
      else if (ex === "grate") { if (t > 20 && t < 80) rex.y += 1.4; }
      exitT = t;
    }
    // ---- drawing ----
    const R = (b, x, y, w, h, c) => { b.fillStyle = c; b.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
    const PAL = {
      glacier: { sky: ["#9fd0f0", "#b8e0f8", "#d0ecff"], far: "#e8f4ff", far2: "#c8dcec", top: "#ffffff", body: "#a8d4f0", deep: "#6aa4d0", ledge: "#d8f0ff", arch: "#bfe8ff", arch2: "#7fc0e8" },
      canyon: { sky: ["#2a1418", "#3a1c1c", "#4a2420"], far: "#3a2a2a", far2: "#2a1e1e", top: "#5a5560", body: "#34303a", deep: "#1e1a22", ledge: "#4a4550", arch: "#2a2630", arch2: "#ff7a1a" }
    };
    const P = PAL[sk.scene] || PAL.glacier;
    function drawWorld(b) {
      const f = G.S.frame, si = rex.scr, s = scr[si];
      P.sky.forEach((c, i) => R(b, 0, 14 + i * 30, W, 30, c)); R(b, 0, 104, W, H - 104, P.sky[2]);
      b.fillStyle = P.far; for (let k = 0; k < 6; k++) { const x = ((k * 61 - si * 23) % 260 + 260) % 260 - 30; b.beginPath(); b.moveTo(x, 150); b.lineTo(x + 30, 96 + (k % 3) * 12); b.lineTo(x + 62, 150); b.fill(); }
      R(b, 0, 150, W, 106, P.far2);
      if (sk.scene === "canyon") { b.fillStyle = "rgba(255,120,40,.25)"; b.fillRect(0, 240, W, 16); for (let k = 0; k < 5; k++) R(b, (k * 47 + f / 4) % W, 242 + (k & 1) * 4, 10, 2, "#ff9a2a"); }
      else { b.fillStyle = "#fff"; for (let k = 0; k < 24; k++) b.fillRect((k * 37 + f * 0.2) % W, (k * 53 + f * 0.5) % 230 + 14, 1, 1); }
      for (const g of s.ground || []) {   // ground: a polygon from the surface line down to the bottom edge
        b.fillStyle = P.body; b.beginPath(); b.moveTo(g[0], g[1]); b.lineTo(g[2], g[3]); b.lineTo(g[2], H); b.lineTo(g[0], H); b.closePath(); b.fill();
        b.strokeStyle = P.top; b.lineWidth = 3; b.beginPath(); b.moveTo(g[0], g[1] + 1); b.lineTo(g[2], g[3] + 1); b.stroke();
        if (sk.scene === "canyon") { b.fillStyle = P.deep; for (let x = g[0] + 4; x < g[2] - 2; x += 10) { const y = g[1] + (g[3] - g[1]) * (x - g[0]) / Math.max(1, g[2] - g[0]); b.fillRect(x, y + 6, 1, H - y); } b.fillStyle = "#ff7a1a"; for (let x = g[0] + 8; x < g[2] - 4; x += 23) { const y = g[1] + (g[3] - g[1]) * (x - g[0]) / Math.max(1, g[2] - g[0]); b.fillRect(x, y + 14, 3, 1); } }
        else { b.fillStyle = P.deep; for (let x = g[0] + 6; x < g[2] - 4; x += 17) { const y = g[1] + (g[3] - g[1]) * (x - g[0]) / Math.max(1, g[2] - g[0]); b.fillRect(x, y + 12, 6, 1); } }
      }
      for (const l of s.ledges || []) { R(b, l[0], l[2], l[1] - l[0], 5, P.ledge); R(b, l[0], l[2], l[1] - l[0], 1, P.top); R(b, l[0] + 2, l[2] + 5, 2, 4, P.deep); R(b, l[1] - 4, l[2] + 5, 2, 4, P.deep); }
      for (const a of s.arches || []) { const bt = archBottom(a, clock), h = a.h || 34; R(b, a.x, bt - h, a.w, h, P.arch); R(b, a.x, bt - h, a.w, 2, P.top); R(b, a.x, bt - 2, a.w, 2, P.arch2); R(b, a.x - 2, bt - h + 2, 2, h - 4, P.deep); R(b, a.x + a.w, bt - h + 2, 2, h - 4, P.deep);
        if (sk.scene === "canyon") { b.fillStyle = "rgba(255,122,26,.35)"; b.fillRect(a.x, bt, a.w, 3); } else { b.fillStyle = "#e8f8ff"; for (let x = a.x + 2; x < a.x + a.w - 1; x += 5) b.fillRect(x, bt, 2, 2 + (x % 3)); } }
      for (const g of s.geysers || []) { const gy = groundY(si, g.x + g.w / 2) || 216; R(b, g.x, gy - 2, g.w, 3, "#1a1a1a");
        if (geyserOn(g, clock)) { const ct = colTop(si, g, gy); for (let k = 0; k < 8; k++) { const yy = gy - 8 - k * 8 - ((clock >> 1) % 8); if (yy < ct) break; R(b, g.x + 1 + ((k + (clock >> 2)) % 3) - 1, yy, g.w - 2, 7, k % 2 ? "rgba(255,255,255,.85)" : "rgba(220,230,240,.8)"); } }
        else if (geyserWarn(g, clock)) { for (let k = 0; k < 3; k++) R(b, g.x + 2 + k * 4, gy - 4 - ((clock + k * 5) % 10) / 2, 2, 2, "#e8e8e8"); } }
      coinList.forEach(c => { if (c.si === si && !got.has(c.i)) G.drawCoin(c.x, c.y); });
      const last = si === scr.length - 1, goal = L.goal || { x: 196 };
      if (last) { const gy = groundY(si, goal.x + 8) || 216;
        if (L.exit === "chute") { R(b, goal.x, gy - 2, 34, 4, "#7fc0e8"); R(b, goal.x + 4, gy - 30, 3, 28, "#8a6a3a"); R(b, goal.x - 4, gy - 34, 22, 8, "#c8a06a"); b.font = K_fontS(); b.fillStyle = "#3a2a1a"; b.fillText("CHUTE", goal.x - 2, gy - 28); }
        else if (L.exit === "grate") { R(b, goal.x, gy - 1, 20, 4, "#2a2a2a"); for (let k = 2; k < 20; k += 4) R(b, goal.x + k, gy - 1, 2, 4, "#7a7a7a"); }
        else { R(b, goal.x + 6, gy - 30, 2, 30, "#6b4a2a"); R(b, goal.x + 8, gy - 30, 14, 9, sk.scene === "canyon" ? "#ff9a2a" : "#3fb04c"); } }
      if (chaser) { const csi = Math.floor(chaser.wx / W), cx = chaser.wx - csi * W;
        if (csi === si) { const r = 10, cy = chaser.y - r; b.fillStyle = sk.scene === "canyon" ? "#4a4048" : "#f4faff"; b.beginPath(); b.arc(cx, cy, r, 0, Math.PI * 2); b.fill(); b.strokeStyle = sk.scene === "canyon" ? "#2a2228" : "#a8d4f0"; b.lineWidth = 1; b.beginPath(); b.arc(cx, cy, r - 3, chaser.rot, chaser.rot + 2); b.stroke(); }
        else if (csi === si - 1 || (csi < si && chaser.moving)) { R(b, 1, 120, 6, 10, "#ffd23f"); b.font = K_fontS(); b.fillStyle = "#ffd23f"; b.fillText("!", 9, 129); } }
    }
    const K_fontS = () => ArcadeKit.fontS;
    function drawRex(b) {
      if (G.S.mode === "win" && L.exit === "grate" && exitT > 20) { const gy = groundY(rex.scr, (L.goal || { x: 196 }).x + 8) || 216; b.save(); b.beginPath(); b.rect(0, 0, W, gy); b.clip(); P2Art.heroAt(b, "jump", rex.x, rex.y, rex.face < 0, rex.anim); b.restore(); return; }
      if (rex.inv > 0 && (G.S.frame >> 2) & 1) return;
      const st = rex.duck ? "duck" : rex.state === "air" ? "jump" : rex.vx ? "walk" : "stand";
      P2Art.heroAt(b, st, rex.x, rex.y, rex.face < 0, rex.anim);
    }
    G = ArcadeKit.makeGame(canvas, layout, opts, {
      knobs: Object.assign({}, DEF), rex, respawn, update, drawWorld, drawRex, winStep,
      hud: b => P2Art.hudClock(b, G.K.timeLimit - clock / 60),
      drawWin: (b, t) => { if (L.winBubble && t < 200) P2Art.bubble(b, 112, 70, L.winBubble); },
      coinTotal: () => coinList.length,
      api: GG => (P2Art.useHero(GG), { applyCollected(list) { (list || []).forEach(i => got.add(i)); GG.S.coins = got.size; }, get scr() { return rex.scr; }, get chaser() { return chaser; }, get clock() { return clock; },
        place(si, x) { rex.scr = si; rex.x = x; rex.y = groundY(si, x) || 200; rex.state = "ground"; rex.plat = null; entryScr = si; entryX = x; if (chaser) chaser.wx = si * W + x - GG.K.chaserGap; }, groundY })
    });
    rex.y = groundY(0, rex.x) || 200;
    return G.api;
  }
  return { create, DEF };
})();
// ---- 8 Part 2 runner levels: Glacier Ridge (4) and Obsidian Canyon (8) ----
const P2_RUNNER_LAYOUTS = {};
(function () {
  const g = pts => { const out = []; for (let i = 0; i < pts.length - 1; i++) out.push([pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]]); return out; };
  const SC = {
    // Glacier Ridge
    hills: { ground: g([[0, 216], [50, 216], [90, 204], [124, 204], [160, 218], [224, 216]]), coins: [[106, 188]] },
    pitArch: { ground: g([[0, 216], [80, 216]]).concat(g([[100, 216], [170, 216], [224, 212]])), arches: [{ x: 128, w: 28, bottom: 206 }], coins: [[90, 192]] },
    shelf: { ground: g([[0, 212], [50, 216], [224, 216]]), ledges: [[64, 132, 196]], arches: [{ x: 156, w: 30, bottom: 206 }], coins: [[98, 182], [171, 212]] },
    iceSteps: { ground: g([[0, 216], [40, 216]]).concat(g([[40, 206], [90, 206]]), g([[90, 196], [140, 196], [164, 210], [224, 212]])), arches: [{ x: 182, w: 24, bottom: 202 }], coins: [[115, 180]] },
    icicles: { ground: g([[0, 212], [224, 212]]), arches: [{ x: 56, w: 24, bottom: 202, swing: 150 }, { x: 140, w: 24, bottom: 202, swing: 150, phase: 75 }], coins: [[110, 196]] },
    gapRun: { ground: g([[0, 212], [60, 212]]).concat(g([[82, 206], [130, 206]]), g([[152, 212], [224, 214]])), coins: [[71, 186], [141, 186]] },
    finish: { ground: g([[0, 214], [224, 212]]) },
    chuteEnd: { ground: g([[0, 212], [160, 212], [224, 250]]) },
    // Obsidian Canyon
    basalt: { ground: g([[0, 216], [30, 216]]).concat(g([[30, 204], [60, 204]]), g([[60, 192], [96, 192]]), g([[116, 198], [150, 198]]), g([[150, 210], [224, 210]])), coins: [[106, 174]] },
    basalt2: { ground: g([[0, 210], [44, 210]]).concat(g([[44, 214], [70, 214]]), g([[70, 202], [100, 202]]), g([[100, 190], [130, 190]]), g([[150, 196], [190, 196]]), g([[190, 208], [224, 208]])), coins: [[140, 172]] },
    vents: { ground: g([[0, 210], [224, 210]]), geysers: [{ x: 70, w: 14, period: 170 }, { x: 150, w: 14, period: 170, phase: 85 }], coins: [[115, 194]] },
    vents2: { ground: g([[0, 208], [90, 214], [224, 214]]), geysers: [{ x: 50, w: 14, period: 150 }, { x: 110, w: 14, period: 150, phase: 50 }, { x: 170, w: 14, period: 150, phase: 100 }], coins: [[82, 196], [142, 198]] },
    tier: { ground: g([[0, 216], [224, 216]]), ledges: [[20, 44, 202], [44, 184, 188]], arches: [{ x: 96, w: 30, bottom: 206, h: 14 }], geysers: [{ x: 150, w: 14, period: 160 }], coins: [[114, 172], [200, 210]] },
    tubes: { ground: g([[0, 212], [70, 212]]).concat(g([[70, 212], [150, 212]]), g([[172, 212], [224, 212]])), arches: [{ x: 30, w: 30, bottom: 202 }, { x: 100, w: 32, bottom: 202 }], coins: [[161, 188]] },
    exitWalk: { ground: g([[0, 210], [224, 210]]) },
    grateEnd: { ground: g([[0, 210], [224, 210]]) }
  };
  const C = k => JSON.parse(JSON.stringify(SC[k]));
  const add = (stop, level, lay) => { P2_RUNNER_LAYOUTS["p2s" + stop + "l" + level] = Object.assign({ stop, level, p2: true, goal: { x: 190 } }, lay, { screens: lay.screens.map(C) }); };
  const gl = { scene: "glacier" }, cn = { scene: "canyon" };
  add(4, 1, { title: "Ridge Trail", skin: gl, screens: ["hills", "pitArch", "shelf", "pitArch", "finish"], hint: "HOLD DOWN TO DUCK!", knobs: { timeLimit: 65 } });
  add(4, 2, { title: "Ice Shelves", skin: gl, screens: ["hills", "shelf", "iceSteps", "gapRun", "finish"], hint: "RUN + DOWN = SLIDE!", knobs: { timeLimit: 72 } });
  add(4, 3, { title: "Snowball!", skin: gl, screens: ["pitArch", "gapRun", "icicles", "shelf", "finish"], chaser: { text: "WHUMP!" }, hint: "RUN! A GIANT SNOWBALL!", knobs: { timeLimit: 78, chaserSpeed: 0.8 } });
  add(4, 4, { title: "The Ice Chute", skin: gl, screens: ["iceSteps", "icicles", "gapRun", "shelf", "chuteEnd"], chaser: { text: "WHUMP!" }, exit: "chute", goal: { x: 150 }, knobs: { timeLimit: 85, chaserSpeed: 0.85 },
    winBubble: "WHEEE! DOWN THE ICE CHUTE!" });
  add(8, 1, { title: "Basalt Steps", skin: cn, screens: ["basalt", "vents", "tubes", "vents", "exitWalk"], hint: "JUMP THE TALL STEPS!", knobs: { timeLimit: 68 } });
  add(8, 2, { title: "Two Trails", skin: cn, screens: ["tier", "basalt2", "vents2", "tubes", "exitWalk"], hint: "TAKE THE HIGH TRAIL!", knobs: { timeLimit: 75 } });
  add(8, 3, { title: "Steam Vents", skin: cn, screens: ["basalt", "tier", "tubes", "vents2", "tubes", "exitWalk"], knobs: { timeLimit: 82 } });
  add(8, 4, { title: "The Dungeon Grate", skin: cn, screens: ["tier", "tubes", "vents2", "basalt2", "grateEnd"], chaser: { text: "THUD!" }, exit: "grate", goal: { x: 170 }, hint: "A BOULDER! KEEP MOVING!",
    knobs: { timeLimit: 85, chaserSpeed: 0.85 }, winBubble: "A GRATE! DOWN INTO\nTHE CINDER KEEP DUNGEONS!" });
})();
