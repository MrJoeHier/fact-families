/* ================= PART 2: the West map art (Joe t529u, 2026-12-14: "part 2 map should look much better. Still 8 bit but do some good looking art") =================
   Painted once the same way as the East map (map-part.js) and with the same palette, so the slide between the maps feels like one world:
   a 400x225 art canvas (1 art pixel = 4 map units), Catmull-Rom coasts wobbled with noise, foam / shallows / dithered sea, hill-shaded land with
   contour lines, then hand-drawn landmarks for every stop. Scaled up 4x nearest-neighbour, cached as one PNG.
   Ambient life (waves, smoke, lantern flicker, the lighthouse beam, snow, lava glow) is a small SVG layer animated with CSS transform/opacity only;
   prefers-reduced-motion turns it all off. The route enters from Port Town on the east edge and ends at the castle in the north-west. */
const P2M = {
  // stops (fractions of 400x225): Smoldering Docks, Barnacle Barge, Frostbite Strait, Glacier Ridge, Frozen Vaults, Stormlight Lighthouse,
  // Lantern Marsh, Obsidian Canyon, Cinder Keep Dungeons, Cinder Spire, the Castle Duel
  stops: [[.80, .72], [.66, .80], [.60, .52], [.70, .30], [.56, .18], [.41, .34], [.40, .58], [.26, .70], [.17, .52], [.14, .29], [.19, .15]],
  enter: [396, 150],   // where the trail comes in from Port Town (art px, east edge)
  east: [[1.03, .20], [.96, .24], [.92, .32], [.90, .42], [.88, .52], [.86, .60], [.845, .68], [.84, .74], [.855, .80], [.88, .86], [.90, .93], [.91, 1.03], [1.03, 1.03]],
  north: [[.44, -.03], [1.03, -.03], [1.03, .10], [.96, .13], [.90, .17], [.86, .23], [.82, .29], [.78, .34], [.73, .37], [.67, .37], [.63, .33], [.59, .30], [.53, .29], [.48, .26], [.455, .18], [.445, .08]],
  west: [[-.03, -.03], [.36, -.03], [.38, .05], [.36, .12], [.33, .18], [.32, .25], [.29, .32], [.27, .38], [.29, .45], [.31, .52], [.30, .60], [.33, .66], [.35, .73], [.32, .80], [.25, .85], [.16, .87], [.10, .91], [.05, .96], [-.03, .97]],
  marsh: [[.33, .58], [.35, .50], [.40, .48], [.46, .50], [.48, .57], [.46, .66], [.40, .69], [.35, .66]],
  light: [[.40, .34], [.42, .30], [.46, .30], [.48, .34], [.47, .39], [.43, .40], [.40, .38]],
  rocks: [[[.52, .70], [.54, .68], [.555, .71], [.53, .73]], [[.76, .50], [.78, .48], [.79, .51], [.77, .53]], [[.62, .93], [.64, .91], [.66, .935], [.63, .955]]],
  lanterns: [[138, 124], [183, 126], [145, 149], [176, 149], [150, 111], [171, 112]],
  beam: [184, 61],
  keep: { x0: 14, x1: 50, y0: 104, y1: 131 }, spire: [30, 10, 88], castle: { x0: 88, x1: 136, y: 48 },
  clear: [[184, 8, 248, 50], [248, 18, 360, 80], [156, 52, 198, 94], [82, 0, 140, 54], [6, 96, 60, 140], [0, 4, 64, 92], [64, 134, 144, 184], [294, 124, 376, 194], [224, 160, 302, 202], [188, 180, 224, 218], [252, 122, 282, 138], [128, 104, 196, 160]]
};
const P2M_ART = {};
function p2mPx() { return P2M.stops.map(p => [Math.round(p[0] * 400), Math.round(p[1] * 225)]); }
function p2WestArt() {
  if (P2M_ART.url) return P2M_ART.url;
  const w = 400, h = 225, K = ArcadeKit, rnd = K.seeded(4511), sd = 11, L = P2M, N = w * h;
  const cvs = document.createElement("canvas"); cvs.width = w; cvs.height = h; const c = cvs.getContext("2d");
  const R = (x, y, ww, hh, col) => { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), ww, hh); };
  const ol = (fr, s, a) => mpOutline(fr, w, h, s, a), mk = polys => mpMask(w, h, g => { g.fillStyle = "#fff"; polys.forEach(p => mpPoly(g, p)); });
  const eastM = mk([ol(L.east, sd, 2)]), iceM = mk([ol(L.north, sd + 1, 2.4)]), westM = mk([ol(L.west, sd + 2, 2.2)]), marshM = mk([ol(L.marsh, sd + 3, 1.3)]);
  const rockM = mk([ol(L.light, sd + 4, 0.8)].concat(L.rocks.map((r, i) => ol(r, sd + 5 + i, 0.4))));
  const land = new Uint8Array(N), water = new Uint8Array(N);
  for (let i = 0; i < N; i++) { land[i] = eastM[i] | iceM[i] | westM[i] | marshM[i] | rockM[i]; water[i] = land[i] ? 0 : 1; }
  const dLand = mpDist(land, w, h), dWater = mpDist(water, w, h), dIce = mpDist(iceM, w, h);
  const iceBottom = new Int16Array(w); for (let x = 0; x < w; x++) { let y = 0; while (y < h && iceM[y * w + x]) y++; iceBottom[x] = y; }
  const Pp = p2mPx(), nearStop = (x, y, r) => Pp.some(p => Math.hypot(p[0] - x, p[1] - y) < r);
  const clear = (x, y, r) => !nearStop(x, y, r || 16) && !L.clear.some(b => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]);
  // ---- elevation (for hill shading and contours) ----
  const hills = [[372, 120, 26, .3], [30, 40, 30, .26], [112, 28, 22, .22], [290, 40, 40, .3], [60, 170, 24, .16]], e = new Float32Array(N);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (!land[i]) continue;
    let v = Math.min(dWater[i] / 12, 1) * 0.3 + (mpFbm(x * 0.09, y * 0.09, sd + 20) - 0.5) * 0.16;
    for (const q of hills) { const dx = x - q[0], dy = y - q[1]; v += q[3] * Math.exp(-(dx * dx + dy * dy) / (q[2] * q[2])); }
    e[i] = v; }
  const bandOf = new Uint8Array(N); for (let i = 0; i < N; i++) bandOf[i] = land[i] ? mpBand(e[i]) : 0;
  const ASH = [["#4a4048", "#5e5258", "#766a6e"], ["#2e2634", "#433848", "#5c4e5e"]], DRY = [MAP_RAMP[0], ["#5a6a2a", "#768a36", "#94a846"]];
  const OBS = ["#140c1c", "#261a34", "#3e2e54"], ICE = [["#7a94c4", "#b4cae8", "#d8e6f8"], ["#b0c4e4", "#e2ecfa", "#ffffff"]];
  const ICEW = { foam: "#ffffff", shal: "#b8ecf8", sea2: "#7cc4ec", sea: "#4a98d4", deep: "#3a80c4" };
  const icy = (x, y, i) => Math.max(Math.max(0, 1 - dIce[i] / 34), Math.max(0, 1 - Math.hypot(x - 240, (y - 117) * 1.25) / 52));
  const westBiome = (x, y) => {
    { const nz = (mpFbm(x * 0.11, y * 0.11, sd + 35) - 0.5) * 26; if (x > 70 + nz && y < 54 - nz * 0.6) return "grass"; }
    const ox = (x - 104) / 40, oy = (y - 158) / 20; if (ox * ox + oy * oy < 1 + (mpFbm(x * 0.2, y * 0.2, sd + 33) - 0.5) * 0.6) return "obs";
    const vd = Math.min(Math.hypot(x - 32, (y - 48) * 0.8), Math.hypot(x - 34, y - 118)) + (mpFbm(x * 0.08, y * 0.08, sd + 30) - 0.5) * 28;
    return vd < 54 ? "ash" : "dry";
  };
  const biome = new Uint8Array(N);   // 1 grass 2 ash 3 dry 4 obsidian 5 ice 6 marsh 7 rock
  // ---- paint every pixel ----
  const img = c.createImageData(w, h), px = img.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, bay = MP_BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.5; let col;
    if (land[i]) {
      const b = mpBand(e[i] + bay * 0.03), nw = (x > 0 && y > 0) ? e[i - w - 1] : e[i], s = nw - e[i], coast = dWater[i] <= 1.5;
      let tone = s < -0.03 ? 2 : s > 0.03 ? 0 : 1; if (b === 0) tone = coast ? 0 : 1;
      const kind = iceM[i] ? "ice" : marshM[i] ? "marsh" : rockM[i] ? "rock" : westM[i] ? westBiome(x, y) : "grass";
      biome[i] = { grass: 1, ash: 2, dry: 3, obs: 4, ice: 5, marsh: 6, rock: 7 }[kind];
      if (kind === "grass") { col = MAP_RAMP[b][tone]; const up = bandOf[i], r = x < w - 1 ? bandOf[i + 1] : up, dn = y < h - 1 ? bandOf[i + w] : up; if (up > r || up > dn) col = MAP_RAMP[Math.min(6, up)][0]; }
      else if (kind === "ash") { col = (b === 0 ? ASH[0] : ASH[1])[tone]; if (mpHash(x, y, 51) < 0.05) col = "#6e6070"; }
      else if (kind === "dry") { col = (b === 0 ? DRY[0] : DRY[1])[tone]; if (b > 0 && mpHash(x, y, 52) < 0.04) col = "#a8b858"; }
      else if (kind === "obs") { col = OBS[tone]; if (mpHash(x, y, 53) < 0.05) col = "#6a5a8a"; }
      else if (kind === "ice") { col = (b === 0 ? ICE[0] : ICE[1])[tone]; if (coast) col = "#6a84b8"; else if (b > 0 && mpHash(x, y, 54) < 0.03) col = "#c8d8f0"; }
      else if (kind === "marsh") { const v = mpFbm(x * 0.16, y * 0.16, sd + 40); col = coast ? "#2e4a2a" : v > 0.63 ? "#1e4a48" : v > 0.59 ? "#3a7a6a" : ["#3a5a30", "#4e7a3a", "#6a9646"][tone]; if (v > 0.66 && mpHash(x, y, 55) < 0.06) col = "#5aae48"; }
      else { col = coast ? "#585872" : mpHash(x, y, 56) < 0.3 ? "#b8b8d0" : "#8a8aa4"; }
    } else {
      const v = dLand[i] + bay * 1.6, ic = icy(x, y, i), P = ic + bay * 0.6 > 0.45 ? ICEW : MC;
      col = v < 1.4 ? (P === MC ? MC.foam : P.foam) : v < 3.8 ? P.shal : v < 8.5 ? P.sea2 : (dLand[i] > 14 && mpFbm(x * 0.06, y * 0.06, sd + 41) > 0.6 ? P.deep : P.sea);
    }
    const r = mpRgb(col); px[i * 4] = r[0]; px[i * 4 + 1] = r[1]; px[i * 4 + 2] = r[2]; px[i * 4 + 3] = 255; }
  c.putImageData(img, 0, 0);
  const amb = P2M_ART.amb = { waves: [], snow: [] };
  // ---- waves in the open sea, ice floes in the frozen water ----
  for (let n = 0; n < 160; n++) { const x = Math.floor(rnd() * (w - 10)) + 4, y = Math.floor(rnd() * (h - 8)) + 4, i = y * w + x; if (!water[i] || dLand[i] < 9 || icy(x, y, i) > 0.3 || nearStop(x, y, 15) || !clear(x, y, 15)) continue;
    R(x + 2, y, 2, 1, MC.wave); R(x, y + 1, 2, 1, MC.wave); R(x + 4, y + 1, 2, 1, MC.wave); if (amb.waves.length < 18) amb.waves.push([x, y]); }
  for (let n = 0, put = 0; n < 600 && put < 46; n++) { const x = Math.floor(rnd() * w), y = Math.floor(rnd() * h), i = y * w + x; if (!water[i] || dLand[i] < 3 || icy(x, y, i) < 0.4 || nearStop(x, y, 16)) continue;
    const rx = 2 + Math.floor(rnd() * 5), ry = 1 + Math.floor(rnd() * 2);
    for (let dy = -ry; dy <= ry + 1; dy++) for (let dx = -rx; dx <= rx; dx++) { const q = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry); if (dy <= ry ? q > 1 : (dx * dx) / (rx * rx) > 0.7) continue; R(x + dx, y + dy, 1, 1, dy > ry - 1 ? "#7ab0dc" : (dx + dy < -rx / 2 ? "#ffffff" : "#e4f2fc")); }
    put++; }
  // ---- the frozen north: Glacier Ridge (a range of icy peaks) and the Frozen Vaults (a vault door in an ice cliff) ----
  { const peaks = [[262, 40, 1.0, .6], [280, 26, 1.1, 1], [300, 34, 1.0, 1], [320, 24, 1.1, 1], [340, 36, 1.05, .7]], x0 = 250, x1 = 358;
    const at = x => { let t = 1e9, k = 0; for (let j = 0; j < peaks.length; j++) { const q = peaks[j], yy = q[1] + Math.abs(x - q[0]) * q[2] + (mpHash(x >> 1, j, 61) - 0.5) * 2.4; if (yy < t) { t = yy; k = j; } } return [Math.round(t), k]; };
    const base = x => Math.min(68 - Math.round(Math.max(0, 14 - (x - x0)) * 1.4) - Math.round(Math.max(0, 14 - (x1 - x)) * 1.4), iceBottom[x] - 9);
    const inside = (x, y) => x >= x0 && x <= x1 && y >= at(x)[0] && y <= base(x);
    for (let x = x0; x <= x1; x++) { const [yt, k] = at(x), q = peaks[k], lit = x < q[0], yb = base(x);
      for (let y = yt; y <= yb; y++) { if (!inside(x, y)) continue; const d = y - yt, edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1); let col;
        if (edge) col = MC.ink; else if (d < 3 + q[3] * 9 + ((x * 7) % 5 < 2 ? 3 : 0)) col = lit ? "#ffffff" : "#c4d0f0";
        else { const strata = (y + (x >> 3)) % 8 === 0; col = lit ? (strata ? "#a8c0e4" : "#d0e2f6") : (strata ? "#6e88b8" : "#8aa4d0"); if (mpHash(x, y, 62) < 0.05) col = lit ? "#bcd2ee" : "#7a94c4"; }
        R(x, y, 1, 1, col); } } }
  { const X0 = 190, X1 = 242, T = 16, F = 21, B = 46;   // the vault cliff
    for (let y = T; y <= B; y++) for (let x = X0; x <= X1; x++) { const edge = x === X0 || x === X1 || y === T || y === B, top = y < F;
      R(x, y, 1, 1, edge ? MC.ink : top ? (y === T + 1 ? "#ffffff" : "#e8f2fc") : ((x * 3 + (y >> 2)) % 11 === 0 ? "#8ab0e0" : x < X0 + 4 ? "#c8dcf4" : "#a8c8ec")); }
    R(X0 + 1, F, X1 - X0 - 1, 1, "#7a98c8");
    for (let x = X0 + 3; x < X1 - 2; x += 4) { const len = 2 + ((x * 5) % 3); for (let k = 0; k < len; k++) R(x + (k > len - 2 ? 0 : 0), F + 1 + k, k < len - 1 ? 2 : 1, 1, k === 0 ? "#ffffff" : "#d8ecfc"); }
    const cx = 202, cy = 34, r = 9;   // the round vault door: a steel ring, spokes, a gold wheel and bolts
    for (let y = -r - 1; y <= r + 1; y++) for (let x = -r - 1; x <= r + 1; x++) { const d = Math.hypot(x, y); if (d > r + 0.5) continue;
      R(cx + x, cy + y, 1, 1, d > r - 0.6 ? MC.ink : d > r - 2 ? (x + y < 0 ? "#c8d4e8" : "#6a7a98") : d < 2.6 ? MC.gold : ((Math.abs(x) < 1 || Math.abs(y) < 1) ? "#4a5a78" : (x + y < 0 ? "#a8b8d0" : "#8a9ab8"))); }
    R(cx - 1, cy - 1, 1, 1, "#fff6b0"); R(cx, cy, 1, 1, "#c98a12");
    [[0, -7], [5, -5], [7, 0], [5, 5], [0, 7], [-5, 5], [-7, 0], [-5, -5]].forEach(([dx, dy]) => R(cx + dx, cy + dy, 1, 1, MC.gold));
    for (let k = 0; k < 3; k++) { R(X0 + 30 + k * 4, B - 3, 3, 2, MC.ink); R(X0 + 30 + k * 4, B - 3, 2, 1, MC.gold); }   // a few gold bars peeking out
  }
  // snowy pines and crevasses on the ice
  for (let n = 0, put = 0; n < 900 && put < 22; n++) { const x = 4 + Math.floor(rnd() * (w - 8)), y = 5 + Math.floor(rnd() * 80), i = y * w + x; if (biome[i] !== 5 || dWater[i] < 3 || !clear(x, y, 15)) continue;
    K.spr(c, ["..W..", ".WGW.", ".GGG.", "WGWGW", "GGGGG", "..B.."], x - 2, y - 5, false, { W: "#ffffff", G: "#1f6a4a", B: "#6a3e1e" }); put++; }
  for (let n = 0; n < 8; n++) { const x = 360 + Math.floor(rnd() * 34), y = 6 + Math.floor(rnd() * 20); if (!iceM[y * w + x] || !clear(x, y, 12)) continue; mpLine(c, x, y, x + 5, y + 2, "#8aa4d0", 1); mpLine(c, x + 5, y + 2, x + 8, y + 1, "#8aa4d0", 1); }
  for (let n = 0; n < 18; n++) amb.snow.push([186 + Math.floor(rnd() * 208), 4 + Math.floor(rnd() * 56)]);
  // penguins on a floe in Frostbite Strait
  { const fx = 266, fy = 131; for (let dy = -3; dy <= 2; dy++) for (let dx = -12; dx <= 12; dx++) { if ((dx * dx) / 144 + (dy * dy) / 9 > 1) continue; R(fx + dx, fy + dy, 1, 1, dy >= 1 ? "#7ab0dc" : "#f4faff"); }
    [-6, 0, 6].forEach((dx, k) => K.spr(c, [".K.", "KWK", "KWK", "KWK", "O.O"], fx + dx - 1, fy - 6 + (k === 1 ? -1 : 0), false, { K: MC.ink, W: "#ffffff", O: "#ff9a2a" })); R(fx - 5, fy - 5, 1, 1, "#ff9a2a"); R(fx + 1, fy - 6, 1, 1, "#ff9a2a"); R(fx + 7, fy - 5, 1, 1, "#ff9a2a"); }
  // ---- Stormlight Lighthouse on its rocky islet ----
  { const lx = 184, ly = 84, top = 58;
    for (let y = top; y <= ly; y++) { const hw = 2 + Math.floor((y - top) / 9), band = Math.floor((y - top) / 5) % 2; for (let x = -hw - 1; x <= hw + 1; x++) R(lx + x, y, 1, 1, Math.abs(x) === hw + 1 ? MC.ink : band ? "#d8483a" : (x < 0 ? "#ffffff" : "#e0d8c8")); }
    R(lx - 4, top - 1, 9, 2, MC.ink); R(lx - 3, top - 5, 7, 4, MC.ink); R(lx - 2, top - 4, 5, 3, "#ffd23f"); R(lx - 1, top - 4, 1, 1, "#ffffff");
    R(lx - 3, top - 8, 7, 3, MC.ink); R(lx - 2, top - 7, 5, 2, "#d8483a"); R(lx, top - 9, 1, 1, MC.ink);
    R(lx - 1, ly - 6, 2, 4, "#4a2a1a");
    [[-7, 1], [6, 2], [-4, 3], [9, -1]].forEach(([dx, dy]) => { R(lx + dx - 1, ly + dy - 1, 4, 3, MC.ink); R(lx + dx, ly + dy - 1, 2, 2, "#8a8aa4"); R(lx + dx, ly + dy - 1, 1, 1, "#b8b8d0"); }); }
  // ---- Lantern Marsh: reeds, lily pads and lantern posts ----
  for (let n = 0; n < 200; n++) { const x = 130 + Math.floor(rnd() * 64), y = 106 + Math.floor(rnd() * 52), i = y * w + x; if (biome[i] !== 6 || dWater[i] < 2 || nearStop(x, y, 15) || mpFbm(x * 0.16, y * 0.16, sd + 40) > 0.58) continue;
    R(x, y - 3, 1, 3, "#8aa04a"); if (rnd() < 0.5) R(x, y - 4, 1, 2, "#6a3e1e"); if (rnd() < 0.4) R(x + 1, y - 2, 1, 2, "#a8b858"); }
  L.lanterns.forEach(([x, y]) => { for (let dy = -10; dy <= 0; dy++) for (let dx = -4; dx <= 4; dx++) { const d = Math.hypot(dx, dy + 7); if (d > 2.5 && d < 4.5 && ((dx + dy) & 1)) R(x + dx, y + dy, 1, 1, "#e8d878"); }
    R(x, y - 5, 1, 6, "#5a3a1a"); R(x - 2, y - 9, 5, 5, MC.ink); R(x - 1, y - 8, 3, 3, "#ffd23f"); R(x - 1, y - 8, 1, 1, "#fff6b0"); R(x - 1, y - 10, 3, 1, MC.ink); });
  // ---- Obsidian Canyon: a dark crack through glassy black rock, lined with obsidian shards ----
  { const ax = 72, ay = 142, bx = 136, by = 176, len = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / len, uy = (by - ay) / len;
    for (let y = ay - 12; y <= by + 12; y++) for (let x = ax - 10; x <= bx + 10; x++) { const t = ((x - ax) * ux + (y - ay) * uy) / len; if (t < 0 || t > 1) continue;
      const dd = Math.abs(-(x - ax) * uy + (y - ay) * ux), wd = 1.5 + Math.sin(t * Math.PI) * 4 + (mpHash(Math.round(t * 40), 3, 71) - 0.5) * 2;
      if (dd < wd + 1) R(x, y, 1, 1, dd > wd ? MC.ink : dd < 1.2 ? "#4a1a6a" : "#0a0612"); }
    const shards = [[70, 136, 7], [78, 134, 10], [86, 137, 6], [122, 182, 8], [130, 184, 11], [138, 180, 7], [144, 174, 6], [66, 150, 6], [124, 168, 5], [84, 152, 5]];
    shards.forEach(([sx, sy, hh]) => { if (nearStop(sx, sy, 14)) return; for (let k = 0; k < hh; k++) { const half = Math.round((k / hh) * 2.2); for (let t = -half - 1; t <= half + 1; t++) R(sx + t, sy - hh + k, 1, 1, Math.abs(t) === half + 1 ? MC.ink : t <= 0 ? "#6a5a8a" : "#2a1e3a"); } R(sx, sy - hh + 1, 1, 2, "#c8b8f0"); }); }
  // ---- lava: from the Cinder Spire down to the moat around the Cinder Keep ----
  { const lava = [[36, 86], [41, 92], [37, 98], [32, 103]]; for (let k = 0; k < lava.length - 1; k++) { mpLine(c, lava[k][0] - 1, lava[k][1], lava[k + 1][0] - 1, lava[k + 1][1], "#c0392b", 3); mpLine(c, lava[k][0], lava[k][1], lava[k + 1][0], lava[k + 1][1], "#ff7a1a", 1); }
    R(9, 132, 47, 5, MC.ink); R(10, 133, 45, 3, "#ff7a1a"); for (let x = 11; x < 54; x += 5) R(x, 133, 2, 1, "#ffd23f"); R(10, 135, 45, 1, "#c0392b"); }
  // the Cinder Spire: a tall volcanic needle with a glowing crater and lava streaks
  { const [sx, top, base] = L.spire;
    const hw = y => 1.5 + Math.pow(Math.max(0, y - top) / (base - top), 1.5) * 28, inside = (x, y) => y >= top && y <= base && Math.abs(x - sx) <= hw(y);
    for (let y = top; y <= base; y++) { const ww = Math.ceil(hw(y)); for (let x = sx - ww - 1; x <= sx + ww + 1; x++) { if (x < 4 || !inside(x, y)) continue;
      const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1), lit = x < sx - hw(y) * 0.25, strata = (y + (x >> 2)) % 7 === 0;
      R(x, y, 1, 1, edge ? MC.ink : lit ? (strata ? "#5a4a5e" : "#6e5e70") : (strata ? "#2a2030" : "#3e3044")); } }
    R(sx - 2, top, 5, 2, "#ff7a1a"); R(sx - 1, top, 3, 1, "#ffd23f"); R(sx - 3, top + 2, 7, 1, "#c0392b");
    let x = sx - 1; for (let y = top + 2; y < top + 34; y++) { x += (mpHash(y, 1, 73) < 0.3 ? -1 : mpHash(y, 2, 73) < 0.3 ? 1 : 0); x = Math.max(sx - Math.floor(hw(y) * 0.6), Math.min(sx, x)); R(x, y, 1, 1, y < top + 20 ? "#ff7a1a" : "#c0392b"); }
    for (let y = top + 6; y < top + 24; y++) if (mpHash(y, 5, 74) < 0.5) R(sx + 3 + Math.floor((y - top) / 6), y, 1, 1, "#c0392b"); }
  // the Cinder Keep: a dark fortress with a glowing dungeon gate
  { const k = L.keep, brick = (x0, y0, x1, y1) => { R(x0, y0, x1 - x0 + 1, y1 - y0 + 1, MC.ink); for (let y = y0 + 1; y < y1; y++) for (let x = x0 + 1; x < x1; x++) R(x, y, 1, 1, ((y - y0) % 4 === 0 || (x + ((y - y0) >> 2) * 3) % 6 === 0) ? "#2e2636" : (x < x0 + 3 ? "#5e5068" : "#4a3e52")); };
    const crenel = (x0, x1, y) => { for (let x = x0; x <= x1 - 1; x += 3) { R(x, y - 3, 2, 3, MC.ink); R(x, y - 2, 1, 2, "#5e5068"); } };
    brick(k.x0 + 4, k.y0 + 8, k.x1 - 4, k.y1); crenel(k.x0 + 6, k.x1 - 6, k.y0 + 8); brick(k.x0, k.y0, k.x0 + 8, k.y1); brick(k.x1 - 8, k.y0, k.x1, k.y1); crenel(k.x0, k.x0 + 8, k.y0); crenel(k.x1 - 8, k.x1, k.y0);
    const gx = (k.x0 + k.x1) >> 1; for (let y = k.y1 - 11; y <= k.y1; y++) for (let x = gx - 5; x <= gx + 5; x++) { const arch = y < k.y1 - 7 ? Math.hypot(x - gx, y - (k.y1 - 7)) <= 5 : true; if (!arch) continue; const rim = Math.abs(x - gx) === 5 || (y < k.y1 - 7 && Math.hypot(x - gx, y - (k.y1 - 7)) > 4); R(x, y, 1, 1, rim ? MC.ink : (x - gx) % 2 === 0 ? MC.ink : y > k.y1 - 4 ? "#ff9a2a" : "#c0392b"); }
    [[k.x0 + 3, k.y0 + 6], [k.x1 - 5, k.y0 + 6], [k.x0 + 3, k.y0 + 15], [k.x1 - 5, k.y0 + 15]].forEach(([x, y]) => { R(x, y, 2, 3, "#ff9a2a"); R(x, y, 2, 1, "#ffd23f"); });
    R(k.x0 + 3, k.y0 - 9, 1, 6, MC.ink); R(k.x0 + 4, k.y0 - 9, 4, 3, "#8a2a2a"); }
  // ---- the castle where Rosabella is held: curtain wall, two towers, the tall tower with her window ----
  { const C = L.castle, y1 = C.y, brick = (x0, y0, x1, yb, hi, lo, ln) => { R(x0, y0, x1 - x0 + 1, yb - y0 + 1, MC.ink); for (let y = y0 + 1; y < yb; y++) for (let x = x0 + 1; x < x1; x++) R(x, y, 1, 1, ((y - y0) % 4 === 0 || (x + ((y - y0) >> 2) * 3) % 6 === 0) ? ln : (x < x0 + 3 ? hi : lo)); };
    const crenel = (x0, x1, y) => { for (let x = x0; x <= x1 - 1; x += 3) { R(x, y - 3, 2, 3, MC.ink); R(x, y - 2, 1, 2, "#b8b8d0"); } };
    const roof = (cx, yb, hw, col, dk) => { for (let k = 0; k <= hw * 2; k++) { const y = yb - k, half = Math.round(hw - k / 2); if (half < 0) break; for (let x = -half - 1; x <= half + 1; x++) R(cx + x, y, 1, 1, Math.abs(x) === half + 1 ? MC.ink : x < 0 ? col : dk); } };
    brick(C.x0 + 6, y1 - 18, C.x1 - 6, y1, "#b8b8d0", "#9a9ab4", "#7a7a94"); crenel(C.x0 + 8, C.x1 - 8, y1 - 18);
    brick(C.x0, y1 - 26, C.x0 + 9, y1, "#b8b8d0", "#9a9ab4", "#7a7a94"); brick(C.x1 - 9, y1 - 26, C.x1, y1, "#b8b8d0", "#9a9ab4", "#7a7a94");
    roof(C.x0 + 4, y1 - 27, 6, "#3f7fd8", "#2f5fb0"); roof(C.x1 - 5, y1 - 27, 6, "#3f7fd8", "#2f5fb0");
    const tx0 = 114, tx1 = 124; brick(tx0, 14, tx1, y1 - 18, "#c8c8dc", "#a8a8c0", "#7a7a94"); roof((tx0 + tx1) >> 1, 13, 7, "#d8483a", "#a8323a");
    R(117, 18, 5, 7, MC.ink); R(118, 19, 3, 5, "#ffd88a"); R(118, 18, 3, 1, MC.ink); R(119, 21, 1, 2, "#f06ac8"); R(119, 20, 1, 1, "#f8d0b0");   // Rosabella at the window
    const gx = (C.x0 + C.x1) >> 1; R(gx - 5, y1 - 9, 10, 10, MC.ink); R(gx - 4, y1 - 8, 8, 9, "#4a2a1a"); for (let x = gx - 4; x < gx + 4; x += 2) R(x, y1 - 8, 1, 9, "#2a1a0e"); R(gx - 4, y1 - 9, 8, 1, MC.ink);
    [[C.x0 + 13, y1 - 15], [C.x1 - 15, y1 - 15]].forEach(([x, y]) => { R(x, y, 3, 6, "#f06ac8"); R(x, y, 3, 1, MC.gold); R(x + 1, y + 6, 1, 1, "#f06ac8"); });
    [[C.x0 + 3, y1 - 18], [C.x1 - 6, y1 - 18]].forEach(([x, y]) => { R(x, y, 2, 3, MC.ink); R(x, y + 1, 2, 1, "#ffd88a"); }); }
  // ---- Smoldering Docks: burnt-out sheds on the shore, a pier, crates and the rowboat ----
  { const shed = (x, y, ww) => { R(x, y, ww, 10, MC.ink); for (let yy = y + 1; yy < y + 9; yy++) for (let xx = x + 1; xx < x + ww - 1; xx++) R(xx, yy, 1, 1, (xx - x) % 3 === 0 ? "#4a321e" : "#6a4a30");
      for (let k = 0; k < 5; k++) { const half = ww / 2 + 1 - k; R(x + ww / 2 - half, y - 1 - k, half * 2, 1, k === 0 ? MC.ink : "#2a2226"); }
      R(x + 3, y - 3, 3, 2, "#4a1a10"); R(x + 4, y - 3, 1, 1, "#ff7a1a"); R(x + ww - 5, y - 2, 1, 1, "#ff9a2a"); R(x + ww - 4, y + 3, 3, 6, MC.ink); R(x + 3, y + 3, 2, 2, "#ff9a2a"); };
    shed(342, 140, 14); shed(357, 150, 12);
    for (let x = 300; x <= 343; x++) { R(x, 175, 1, 3, x % 4 === 0 ? "#8a5a2b" : "#a8784a"); R(x, 174, 1, 1, MC.ink); R(x, 178, 1, 1, MC.ink); if (x % 6 === 0) R(x, 179, 1, 3, "#4a321c"); }
    [[331, 170], [336, 171]].forEach(([x, y]) => { R(x, y, 5, 5, MC.ink); R(x + 1, y + 1, 3, 3, "#c8a060"); R(x + 1, y + 2, 3, 1, "#a8804a"); });
    const bx = 307, by = 186; for (let x = -8; x <= 8; x++) { const d = Math.round(Math.abs(x) * 0.2); for (let r = d; r < 4; r++) R(bx + x, by + r, 1, 1, (r === d || r === 3 || Math.abs(x) === 8) ? MC.ink : "#a86a32"); }
    mpLine(c, bx - 4, by + 1, bx - 9, by - 4, MC.ink, 1); mpLine(c, bx + 3, by + 1, bx + 8, by - 4, MC.ink, 1); mpLine(c, bx, by, bx - 2, by - 8, "#c8a060", 1);
    for (let x = bx - 10; x < bx + 12; x += 4) R(x, by + 5, 2, 1, MC.foam);
    // the road from Port Town (off the east edge) down to the docks
    const road = [[399, 150], [388, 152], [378, 158], [368, 160], [358, 166], [348, 170], [343, 175]]; for (let k = 0; k < road.length - 1; k++) mpLine(c, road[k][0], road[k][1], road[k + 1][0], road[k + 1][1], "#c8a060", 2);
    for (let k = 0; k < road.length - 1; k++) mpLine(c, road[k][0], road[k][1] + 2, road[k + 1][0], road[k + 1][1] + 2, "#a8804a", 1); }
  // ---- the Barnacle Barge ----
  { const x0 = 230, x1 = 298, y0 = 189, y1 = 197;
    for (let y = y0; y <= y1; y++) { const inset = Math.max(0, y - y1 + 3); for (let x = x0 + inset; x <= x1 - inset; x++) { const edge = y === y0 || y === y1 || x === x0 + inset || x === x1 - inset; R(x, y, 1, 1, edge ? MC.ink : y < y0 + 2 ? "#7a5230" : (mpHash(x, y, 81) < 0.13 ? "#d6d8cc" : "#5a3a1e")); } }
    R(x0 + 1, y0 - 2, x1 - x0 - 1, 2, "#a8784a"); R(x0, y0 - 3, x1 - x0 + 1, 1, MC.ink);
    R(234, 179, 14, 8, MC.ink); R(235, 180, 12, 7, "#c8a060"); R(237, 182, 3, 3, "#59c5ec"); R(242, 182, 3, 3, "#59c5ec"); R(233, 177, 16, 3, MC.ink); R(234, 178, 14, 1, "#2e7d6b");
    R(290, 166, 2, 20, "#4a321c"); mpLine(c, 291, 167, 278, 170, "#4a321c", 1); R(278, 171, 1, 6, MC.ink); R(277, 177, 3, 2, "#8a8aa4");
    R(292, 160, 1, 7, MC.ink); R(293, 160, 6, 4, "#2e7d6b"); R(294, 161, 2, 1, "#d6d8cc");
    for (let x = x0 - 2; x < x1 + 4; x += 4) R(x, y1 + 2, 2, 1, MC.foam); }
  // ---- trees, bushes and rocks; Port Town's outskirts on the east edge ----
  const S = (name, x, y, pal) => K.spr(c, MP_SPR[name], Math.round(x), Math.round(y), false, pal || MP_PAL);
  const DRY_PAL = Object.assign({}, MP_PAL, { G: "#4a5a22", g: "#768a36" });
  for (let n = 0, put = 0; n < 5000 && put < 110; n++) { const x = 3 + Math.floor(rnd() * (w - 10)), y = 8 + Math.floor(rnd() * (h - 18)), i = y * w + x; if (!land[i] || !clear(x, y, 17) || dWater[i] < 4) continue;
    const bm = biome[i], b = bandOf[i];
    if (bm === 1 && b >= 1 && rnd() < 0.85) { S("tree", x - 2, y - 5); put++; }
    else if (bm === 3 && rnd() < 0.35) { S("tree", x - 2, y - 5, DRY_PAL); put++; }
    else if (bm === 2 && rnd() < 0.3) { R(x, y, 3, 2, MC.ink); R(x, y, 2, 1, "#7a6a78"); put++; } }
  [[384, 178], [372, 190], [388, 196], [378, 206]].forEach(([x, y]) => { if (eastM[(y + 1) * w + x]) S("house", x - 4, y - 8); });
  amb.chim = [[384, 168], [388, 186]];
  // ---- the compass rose ----
  { const cx = 206, cy = 198, Rr = 11;
    for (let y = -Rr - 1; y <= Rr + 1; y++) for (let x = -Rr - 1; x <= Rr + 1; x++) { const d = Math.hypot(x, y); if (d <= Rr + 0.5) R(cx + x, cy + y, 1, 1, d > Rr - 1 ? MC.ink : d > Rr - 2 ? MC.gold : MC.cream); }
    for (let i = 1; i <= Rr - 3; i++) { const wd = Math.round((Rr - 3 - i) * 0.42); for (let t = -wd; t <= wd; t++) { R(cx + t, cy - i, 1, 1, "#d8483a"); R(cx + t, cy + i, 1, 1, MC.ink); R(cx - i, cy + t, 1, 1, MC.ink); R(cx + i, cy + t, 1, 1, MC.ink); } }
    R(cx - 1, cy - 1, 3, 3, MC.gold); mpText5(c, "N", cx - 2, cy - Rr - 7, MC.cream); mpText5(c, "W", cx - Rr - 8, cy - 2, MC.cream); mpText5(c, "E", cx + Rr + 4, cy - 2, MC.cream); }
  // ---- the arcade bezel (same as the East map) ----
  c.fillStyle = MC.ink; c.fillRect(0, 0, w, 2); c.fillRect(0, h - 2, w, 2); c.fillRect(0, 0, 2, h); c.fillRect(w - 2, 0, 2, h);
  c.fillStyle = MC.gold; c.fillRect(2, 2, w - 4, 1); c.fillRect(2, h - 3, w - 4, 1); c.fillRect(2, 2, 1, h - 4); c.fillRect(w - 3, 2, 1, h - 4);
  c.fillStyle = MC.ink; c.fillRect(3, 3, w - 6, 1); c.fillRect(3, h - 4, w - 6, 1); c.fillRect(3, 3, 1, h - 6); c.fillRect(w - 4, 3, 1, h - 6);
  [[0, 0], [w - 3, 0], [0, h - 3], [w - 3, h - 3]].forEach(([x, y]) => c.clearRect(x, y, 1, 1));
  const big = document.createElement("canvas"); big.width = w * MAP_U; big.height = h * MAP_U; const bc = big.getContext("2d"); bc.imageSmoothingEnabled = false; bc.drawImage(cvs, 0, 0, w * MAP_U, h * MAP_U);
  return (P2M_ART.url = big.toDataURL("image/png"));
}
// the ambient layer: drawn under the stops, never takes taps; CSS transform/opacity only (prefers-reduced-motion: none of it moves)
function p2WestAmbSvg() {
  if (P2M_ART.svg) return P2M_ART.svg; p2WestArt();
  const u = MAP_U, A = P2M_ART.amb, r = (x, y, ww, hh, col, cls, st) => '<rect' + (cls ? ' class="' + cls + '"' : "") + ' x="' + x * u + '" y="' + y * u + '" width="' + ww * u + '" height="' + hh * u + '" fill="' + col + '"' + (st ? ' style="' + st + '"' : "") + "/>";
  let s = '<defs><clipPath id="p2clip"><rect x="16" y="16" width="' + (400 * u - 32) + '" height="' + (225 * u - 32) + '"/></clipPath></defs><g class="p2amb" aria-hidden="true" clip-path="url(#p2clip)">';
  A.waves.forEach(([x, y], k) => { s += '<g class="wv" style="animation-delay:' + (-(k * 0.37) % 3).toFixed(2) + 's">' + r(x + 2, y, 2, 1, "#9ad8f8") + r(x, y + 1, 2, 1, "#9ad8f8") + r(x + 4, y + 1, 2, 1, "#9ad8f8") + "</g>"; });
  const smoke = (x, y, col, n, dur) => { for (let k = 0; k < n; k++) s += r(x - 1, y - 1, 3, 3, col, "smk", "animation-duration:" + dur + "s;animation-delay:" + (-(k * dur) / n).toFixed(2) + "s"); };
  smoke(348, 135, "#8a8a96", 3, 3.4); smoke(362, 145, "#9a9aa6", 3, 3.0); smoke(30, 6, "#5a5060", 3, 4.0); A.chim.forEach(([x, y]) => smoke(x + 2, y - 2, "#c8c8d4", 2, 3.6));
  P2M.lanterns.forEach(([x, y], k) => { s += r(x - 3, y - 10, 7, 7, "#ffe27a", "lan", "animation-delay:" + (-(k * 0.43)).toFixed(2) + "s"); });
  { const [bx, by] = P2M.beam; s += '<g transform="translate(' + (bx * u + 2) + " " + (by * u) + ')"><g class="beam"><polygon points="0,-6 300,-46 300,46 0,6" fill="#fff6b0"/><polygon points="0,-6 -300,-46 -300,46 0,6" fill="#fff6b0"/></g></g>' + r(bx - 2, by - 2, 5, 4, "#fff6b0", "lamp"); }
  A.snow.forEach(([x, y], k) => { s += r(x, y, 1, 1, "#ffffff", "snow", "animation-delay:" + (-(k * 0.61) % 6).toFixed(2) + "s"); });
  [[29, 10, 3, 2], [12, 133, 6, 2], [26, 133, 8, 2], [42, 133, 6, 2], [30, 127, 4, 3], [37, 92, 2, 2]].forEach(([x, y, ww, hh], k) => { s += r(x, y, ww, hh, "#ffd23f", "lava", "animation-delay:" + (-(k * 0.5)).toFixed(2) + "s"); });
  return (P2M_ART.svg = s + "</g>");
}
{ const st = document.createElement("style"); st.textContent =
  ".p2amb,.p2amb *{pointer-events:none}" +
  ".p2amb .wv{opacity:0;animation:p2wv 3s steps(1) infinite}@keyframes p2wv{0%{opacity:0}50%{opacity:1}}" +
  ".p2amb .smk{opacity:0;animation:p2smk 3.4s linear infinite}@keyframes p2smk{0%{opacity:0;transform:translate(0,0)}12%{opacity:.8}100%{opacity:0;transform:translate(14px,-64px) scale(1.6)}}" +
  ".p2amb .lan{opacity:.25;animation:p2lan 1.7s steps(1) infinite}@keyframes p2lan{0%{opacity:.18}30%{opacity:.4}55%{opacity:.26}80%{opacity:.45}}" +
  ".p2amb .beam{opacity:.22;animation:p2beam 9s linear infinite}@keyframes p2beam{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}" +
  ".p2amb .lamp{animation:p2lamp 1.5s steps(1) infinite}@keyframes p2lamp{0%{opacity:.4}50%{opacity:1}}" +
  ".p2amb .snow{opacity:0;animation:p2snow 6s linear infinite}@keyframes p2snow{0%{opacity:0;transform:translate(0,0)}10%{opacity:.95}90%{opacity:.8}100%{opacity:0;transform:translate(-14px,72px)}}" +
  ".p2amb .lava{opacity:.2;animation:p2lava 2.2s ease-in-out infinite alternate}@keyframes p2lava{from{opacity:.1}to{opacity:.85}}" +
  "@media (prefers-reduced-motion: reduce){.p2amb *{animation:none!important}.p2amb .beam{opacity:.14}}";
  document.head.appendChild(st); }
