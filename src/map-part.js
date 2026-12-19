/* ================= journey map: 8-bit pixel art =================
   The whole map is painted once on a low-res canvas (1 art pixel = 4 map units) with a small retro palette, dithered water,
   hill-shaded topography, torn-free pixel frame, sprites for the town, the Black Factor, Skull Rock, the
   crystal cave and a real lagoon (an inlet closed off by a sandbar and a coral reef). It is scaled up 4x with nearest-neighbour and
   shown as an SVG <image> with image-rendering: pixelated. The numbered stops, trail and Rex marker are crisp SVG on a 4-unit grid.
   Joe 2026-12-01: numbers only (no name plaques), 5 out in open water (no raft), a crystal cave instead of pointy mountains with 8
   on it, 9 on the downslope of Danger Mountain, a checkered flag across the lagoon ends the trail (later: no ? badges; Skull Rock fronts a mountain range, 7 on its crown, 8 in the ruby cave, 9 on the peak, 10 at the lagoon edge), and one landscape map (portrait gets "turn sideways"). */
const MAP_U = 4;
const mpE = FFEngine, mpEsc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const MAP_RULES = ["Get the same fact three times quickly.", "Mastered facts will eventually explode."];
// one story, one voyage: the direction line for each leg of the trip (shown in the map's info bar, not on the map itself)
// Joe's doc (t287u): the map banner uses each landmark's official name
const MAP_LEG = ["Port Town Chase", "Aboard the Black Factor", "The Treasure Hold", "Crow's Nest Climb", "Shipwreck Reef",
  "Skull Island", "Cliffs of Insanity", "Crystal Caves", "Danger Mountain", "Shark Lagoon"];
const MC = { ink: "#14101c", gold: "#f8c83a", cream: "#f8ecc8", navy: "#1d2b53",
  deep: "#1c4fa0", sea: "#2160b8", sea2: "#2f8fd8", shal: "#59c5ec", foam: "#d8f8f8", wave: "#3f7fd8",
  lag0: "#2fb8aa", lag1: "#62e0cc", lag2: "#c4fbe8" };
const MAP_RAMP = [   // [shadow, base, light] for sand, beach grass, grass, forest, hill, rock, snow
  ["#c08a46", "#f0d890", "#fff0b8"], ["#3a9a3c", "#62c04c", "#92e064"], ["#2f8a3c", "#4aae48", "#76d058"], ["#17582c", "#25803a", "#3a9e48"],
  ["#7a6a2c", "#a8943c", "#d0bc5a"], ["#585872", "#8a8aa4", "#b8b8d0"], ["#a8b8d8", "#eef2ff", "#ffffff"]];
const MAP_BANDS = [0.075, 0.2, 0.34, 0.48, 0.62, 0.8];
// the layout as fractions of the art grid: 400x225 (a 1600x900 map). The game is landscape only, so there is one map.
const MAP_LAYOUT = {
  wide: { w: 400, h: 225,
    // the route: harbor, ship (stern, hold, crow's nest), open water, beach, then it zigzags up Skull Rock (7), down into the ruby crystal cave (8), up to the mountain top (9), down to the lagoon edge (10) and across the lagoon to the checkered flag
    stops: [[.12, .80], [.22, .68], [.29, .735], [.36, .51], [.48, .55], [.555, .66], [.635, .32], [.80, .471], [.875, .195], [.88, .547], [.90, .911]],
    island: [[.53, .72], [.525, .66], [.545, .60], [.575, .565], [.55, .53], [.52, .49], [.53, .43], [.56, .37], [.60, .30], [.63, .22], [.69, .15], [.76, .115], [.82, .16], [.88, .12], [.95, .15], [.985, .24], [.975, .34], [.99, .44], [.985, .56], [.99, .68], [.975, .78], [.93, .85], [.88, .865], [.80, .85], [.75, .885], [.69, .84], [.65, .89], [.60, .83], [.565, .79]],
    mainland: [[-.03, .60], [.05, .585], [.09, .60], [.115, .64], [.135, .70], [.115, .75], [.075, .775], [.06, .80], [.085, .84], [.12, .87], [.15, .92], [.17, 1.02], [-.03, 1.02]],
    lagoon: [[.835, .90], [.835, .84], [.79, .80], [.76, .73], [.765, .63], [.80, .56], [.86, .52], [.92, .55], [.955, .62], [.96, .71], [.93, .79], [.895, .84], [.895, .90]],
    bars: [[[.70, .925], [.76, .905], [.815, .915], [.83, .945], [.77, .95], [.71, .95]], [[.90, .92], [.95, .905], [.995, .87], [1.02, .93], [.95, .955], [.905, .95]]],
    // Danger Mountain is a long range painted by hand (mpRange): Skull Rock is its front face at the left, the ruby cave is down at its foot, and stop 9 is on the highest snowy peak
    pier: [.075, .80, .205], hills: [[.80, .30, 34, .3], [.60, .55, 16, .26], [.93, .55, 12, .26]],
    rock: [.635, .409], crystal: [.775, .445], compass: [.075, .17], serpent: [.45, .24],
    houses: [[.012, .66], [.043, .68], [.075, .66], [.02, .73], [.05, .75], [.03, .82], [.07, .72]], shop: [6, 192], boat: [.82, .745] }   // Joe t412u: shop nudged 1 right, 5 down (was [5, 187]) so the bigger 115% swell clears the frame and landmark 1
};
const MAP_ART = {};
function mpHash(x, y, s) { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 982451653) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function mpNoise(x, y, s) { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = mpHash(xi, yi, s), b = mpHash(xi + 1, yi, s), c = mpHash(xi, yi + 1, s), d = mpHash(xi + 1, yi + 1, s); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
const mpFbm = (x, y, s) => mpNoise(x, y, s) * 0.55 + mpNoise(x * 2.1, y * 2.1, s + 7) * 0.3 + mpNoise(x * 4.3, y * 4.3, s + 13) * 0.15;
const MP_BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const mpRgbC = {}; function mpRgb(h) { return mpRgbC[h] || (mpRgbC[h] = [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]); }
// a closed Catmull-Rom outline through fractional points, wobbled with noise so every coast is irregular
function mpOutline(fr, w, h, seed, amp) {
  const n = fr.length, pts = fr.map(p => [p[0] * w, p[1] * h]), out = [];
  for (let i = 0; i < n; i++) { const p0 = pts[(i + n - 1) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    for (let t = 0; t < 1; t += 0.1) { const t2 = t * t, t3 = t2 * t, f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      const x = f(p0[0], p1[0], p2[0], p3[0]), y = f(p0[1], p1[1], p2[1], p3[1]);
      out.push([x + (mpFbm(x * 0.13, y * 0.13, seed) - 0.5) * 2 * amp, y + (mpFbm(x * 0.13 + 50, y * 0.13 + 50, seed + 3) - 0.5) * 2 * amp]); } }
  return out;
}
function mpMask(w, h, draw) { const cv = document.createElement("canvas"); cv.width = w; cv.height = h; const c = cv.getContext("2d"); draw(c); const d = c.getImageData(0, 0, w, h).data, m = new Uint8Array(w * h); for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3] > 127 ? 1 : 0; return m; }
function mpPoly(c, pts) { c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.fill(); }
function mpDist(src, w, h) {
  const d = new Float32Array(w * h).fill(1e9), D = 1.414; for (let i = 0; i < d.length; i++) if (src[i]) d[i] = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; let v = d[i]; if (!v) continue;
    if (x > 0) v = Math.min(v, d[i - 1] + 1); if (y > 0) { v = Math.min(v, d[i - w] + 1); if (x > 0) v = Math.min(v, d[i - w - 1] + D); if (x < w - 1) v = Math.min(v, d[i - w + 1] + D); } d[i] = v; }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; let v = d[i]; if (!v) continue;
    if (x < w - 1) v = Math.min(v, d[i + 1] + 1); if (y < h - 1) { v = Math.min(v, d[i + w] + 1); if (x < w - 1) v = Math.min(v, d[i + w + 1] + D); if (x > 0) v = Math.min(v, d[i + w - 1] + D); } d[i] = v; }
  return d;
}
// stop centers in art pixels (the Black Factor is built around stops 2-4, so those are nudged onto its deck, hold and crow's nest)
function mapLayout() {
  const L = MAP_LAYOUT.wide, w = L.w, h = L.h, px = L.stops.map(p => [Math.round(p[0] * w), Math.round(p[1] * h)]);
  const nestX = px[3][0], deckY = px[1][1] + 4, ship = { left: nestX - 62, len: 88, deckY, m1: nestX - 30, m2: nestX, nestY: deckY - 42 };
  // Joe t356u: 5-8 sits up on the stern deck so its round marker never covers the BLACK FACTOR name on the hull
  px[1] = [px[1][0], deckY - 14]; px[2] = [ship.left + 72, deckY + 9]; px[3] = [nestX, ship.nestY];   // stop 3 sits up in the bow (the pointed right-hand end by the bowsprit), not midship
  return { L, w, h, px, ship };
}
const MP_SPR = {
  palm: ["...GGGGG...", ".GGGGGGGGG.", "GGG.GGG.GGG", "G...GBG...G", ".....B.....", ".....B.....", "....BB.....", "....B......"],
  tree: [".GGG.", "GgGGG", "GGGGG", "GGGGg", ".GBG.", "..B.."],
  house: ["....R....", "...RRR...", "..RRRRR..", ".RRRRRRR.", "rrrrrrrrr", ".WWWWWWW.", ".WYWWWYW.", ".WWWDWWW.", ".WWWDWWW."]
};
const MP_PAL = { G: "#25803a", g: "#4aae48", B: "#8a5a2b", R: "#d8483a", r: "#8a2a24", W: "#f8ecc8", Y: "#f8c83a", D: "#6a3e1e" };
function mpText5(c, str, x, y, col) { const G5 = ArcadeKit.GLYPH5; c.fillStyle = col; for (let i = 0; i < str.length; i++) { const g = G5[str[i]]; if (g === undefined) continue; for (let k = 0; k < 25; k++) if (g & (1 << k)) c.fillRect(x + i * 6 + (k % 5), y + Math.floor(k / 5), 1, 1); } }
function mpLine(c, x0, y0, x1, y1, col, t) { c.fillStyle = col; const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1; for (let i = 0; i <= n; i++) c.fillRect(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), t || 1, t || 1); }
// the crystal cave (landmark 8): a rounded rock mound crusted with glowing crystals, a dark cave mouth at the front
function mpCrystalCave(c, cx, cy, seed) {
  const RX = 30, RY = 21, inside = (x, y) => (x * x) / (RX * RX) + (y * y) / (RY * RY) <= 1 && y <= 12;
  for (let y = -RY - 1; y <= 13; y++) for (let x = -RX - 1; x <= RX + 1; x++) { if (!inside(x, y)) continue;
    const edge = !inside(x + 1, y) || !inside(x - 1, y) || !inside(x, y + 1) || !inside(x, y - 1), sh = x * 0.6 + y;
    c.fillStyle = edge ? MC.ink : sh < -14 ? "#9a8ac8" : sh < 2 ? "#6e5ea8" : "#4a3c80"; if (!edge && mpHash(x, y, seed) < 0.06) c.fillStyle = "#3a2e66"; c.fillRect(cx + x, cy + y, 1, 1); }
  // the cave mouth: a dark arch with a soft glow at the floor
  for (let y = -2; y <= 12; y++) for (let x = -15; x <= 15; x++) { const inArch = y < 4 ? (x * x) / 225 + ((y - 4) * (y - 4)) / 36 <= 1 : Math.abs(x) <= 15; if (!inArch) continue;
    const rim = Math.abs(x) >= 14 || (y < 4 && (x * x) / 196 + ((y - 4) * (y - 4)) / 25 > 1); c.fillStyle = rim ? MC.ink : (y > 8 ? "#2a1a50" : "#140a28"); c.fillRect(cx + x, cy + y, 1, 1); }
  // the ruby treasure glowing in the depths of the cave: a pink halo, a stone slab, and a big faceted ruby
  for (let y = 0; y <= 12; y++) for (let x = -14; x <= 0; x++) { const d = Math.hypot((x + 8) * 0.8, y - 7); if (d < 7.5 && c.getImageData(cx + x, cy + y, 1, 1).data[0] < 60) { c.fillStyle = d < 5 ? "#5a1a58" : "#341446"; c.fillRect(cx + x, cy + y, 1, 1); } }
  c.fillStyle = "#6e5ea8"; c.fillRect(cx - 14, cy + 11, 13, 2); c.fillStyle = "#9a8ac8"; c.fillRect(cx - 14, cy + 11, 13, 1);
  { const RUBY = ["....XXXXX....", "..XXLLWRRXX..", ".XLLWLRRRRDX.", "XLLLLRRRRRRDX", "XLLRRRRRRRDDX", ".XLRRRRRRDDX.", "..XRRRRRDDX..", "...XRRRDDX...", "....XRRDX....", ".....XDX....."], RC = { X: "#6a0828", L: "#ff9ab8", W: "#ffffff", R: "#e0245e", D: "#a01040" };
    RUBY.forEach((row, ry) => { for (let rx = 0; rx < row.length; rx++) { const ch = row[rx]; if (ch === ".") continue; c.fillStyle = RC[ch]; c.fillRect(cx - 15 + rx, cy + 1 + ry, 1, 1); } });
    c.fillStyle = "#ffffff"; c.fillRect(cx - 15, cy + 1, 1, 3); c.fillRect(cx - 16, cy + 2, 3, 1); c.fillRect(cx - 3, cy + 5, 1, 1); c.fillRect(cx - 2, cy + 4, 1, 1); }
  // crystal clusters: pointed shards in cyan, pink, purple and white, each with a light face and a dark face
  const shards = [[-22, -2, 9, "#58f0f0", "#20a8c8"], [-17, -9, 13, "#c8a0ff", "#8a5ad8"], [-11, -14, 10, "#f06ac8", "#b03a90"], [-4, -17, 15, "#58f0f0", "#20a8c8"],
    [3, -15, 11, "#f8f0ff", "#b8a8e8"], [9, -14, 14, "#c8a0ff", "#8a5ad8"], [16, -9, 11, "#58f0f0", "#20a8c8"], [22, -3, 8, "#f06ac8", "#b03a90"], [-26, 6, 6, "#c8a0ff", "#8a5ad8"], [26, 6, 6, "#58f0f0", "#20a8c8"]];
  shards.forEach(([dx, dy, hh, lt, dk]) => { for (let k = 0; k < hh; k++) { const half = Math.round((k / hh) * 2.4); for (let t = -half - 1; t <= half + 1; t++) {
      c.fillStyle = Math.abs(t) === half + 1 ? MC.ink : t <= 0 ? lt : dk; c.fillRect(cx + dx + t, cy + dy - hh + k, 1, 1); } }
    c.fillStyle = "#ffffff"; c.fillRect(cx + dx, cy + dy - hh + 1, 1, 2); });
  [[-28, -14], [24, -18], [0, -25], [-14, -22], [30, -8]].forEach(([dx, dy], i) => { c.fillStyle = i % 2 ? "#ffffff" : "#bff8ff"; c.fillRect(cx + dx, cy + dy - 1, 1, 3); c.fillRect(cx + dx - 1, cy + dy, 3, 1); });
}
// Danger Mountain: a long hand-painted range running across the island, with snowy peaks (stop 9 sits on the tallest)
const MP_PEAKS = [[262, 56, 1.05, 0], [291, 46, 1.0, 0.45], [322, 40, 1.0, 0.8], [350, 36, 0.95, 1], [381, 50, 1.05, 0.5]];   // x, top y, slope, snow
const MP_RANGE = { x0: 236, x1: 392, base: 112 };
function mpRangeBase(x) { const R = MP_RANGE; return R.base - Math.round(Math.max(0, 24 - (x - R.x0)) * 1.1) - Math.round(Math.max(0, 28 - (R.x1 - x)) * 1.25) + Math.round((mpHash(x >> 2, 9, 7) - 0.5) * 4); }
function mpRangeAt(x) { let t = 1e9, k = 0; for (let j = 0; j < MP_PEAKS.length; j++) { const q = MP_PEAKS[j], y = q[1] + Math.abs(x - q[0]) * q[2] + (mpHash(x >> 1, j, 5) - 0.5) * 2.4; if (y < t) { t = y; k = j; } } return [Math.round(t), k]; }
function mpRange(c) {
  const R = MP_RANGE, top = x => (x < R.x0 || x > R.x1) ? 1e9 : mpRangeAt(x)[0], inside = (x, y) => x >= R.x0 && x <= R.x1 && y >= top(x) && y <= mpRangeBase(x);
  for (let x = R.x0; x <= R.x1; x++) { const [yt, k] = mpRangeAt(x), q = MP_PEAKS[k], lit = x < q[0];
    const yb = mpRangeBase(x); for (let y = yt; y <= yb; y++) { if (!inside(x, y)) continue; const d = y - yt, edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
      let col;
      if (edge) col = MC.ink;
      else if (q[3] && d < 3 + q[3] * 10 + ((x * 7) % 5 < 2 ? 3 : 0)) col = lit ? "#ffffff" : "#c4d0f0";
      else { const strata = (y + (x >> 3)) % 9 === 0; col = lit ? (strata ? "#9a9ab4" : (y > yb - 7 ? "#8a8aa4" : "#b8b8d0")) : (strata ? "#4a4a64" : (y > yb - 7 ? "#585874" : "#6c6c8c")); if (mpHash(x, y, 41) < 0.05) col = lit ? "#a0a0bc" : "#5a5a78"; }
      c.fillStyle = col; c.fillRect(x, y, 1, 1); } } }
function mpBand(v) { let b = 0; for (let k = 0; k < MAP_BANDS.length; k++) if (v > MAP_BANDS[k]) b = k + 1; return b; }
function mapPixelArt() {
  const key = "w"; if (MAP_ART[key]) return MAP_ART[key];
  const Ly = mapLayout(), L = Ly.L, w = Ly.w, h = Ly.h, K = ArcadeKit, rnd = K.seeded(1234), sd = 3;
  const cvs = document.createElement("canvas"); cvs.width = w; cvs.height = h; const c = cvs.getContext("2d");
  // ---- masks: land, sandbars, lagoon, then distances to coast and to land ----
  const landOut = mpOutline(L.island, w, h, sd, 2.2), mainOut = mpOutline(L.mainland, w, h, sd + 1, 1.6), lagOut = mpOutline(L.lagoon, w, h, sd + 2, 1.4);
  const land = mpMask(w, h, g => { g.fillStyle = "#fff"; mpPoly(g, landOut); mpPoly(g, mainOut); g.globalCompositeOperation = "destination-out"; mpPoly(g, lagOut); });
  const bar = mpMask(w, h, g => { g.fillStyle = "#fff"; L.bars.forEach((b, i) => mpPoly(g, mpOutline(b, w, h, sd + 9 + i, 0.7))); });
  const lagM = mpMask(w, h, g => { g.fillStyle = "#fff"; mpPoly(g, lagOut); });
  const any = new Uint8Array(w * h), isWater = new Uint8Array(w * h); for (let i = 0; i < any.length; i++) { any[i] = land[i] | bar[i]; isWater[i] = any[i] ? 0 : 1; }
  const dLand = mpDist(any, w, h), dWater = mpDist(isWater, w, h), dBar = mpDist(bar, w, h);
  // ---- elevation: distance from the coast plus hills, with noise ----
  const hills = L.hills.map(q => [q[0] * w, q[1] * h, q[2], q[3]]), e = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (!land[i]) continue;
    let v = Math.min(dWater[i] / 14, 1) * 0.3 + (mpFbm(x * 0.09, y * 0.09, sd + 20) - 0.5) * 0.16;
    for (const q of hills) { const dx = x - q[0], dy = y - q[1]; v += q[3] * Math.exp(-(dx * dx + dy * dy) / (q[2] * q[2])); }
    if (L.mainland && x < w * 0.2 && y > h * 0.55) v = Math.min(v, 0.3);   // the mainland stays flat for the town
    e[i] = v; }
  const bandOf = new Uint8Array(w * h); for (let i = 0; i < bandOf.length; i++) bandOf[i] = land[i] ? mpBand(e[i]) : 0;
  // ---- paint every pixel ----
  const img = c.createImageData(w, h), px = img.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, bay = MP_BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.5; let col;
    if (bar[i]) { col = dBar[i] === 0 && dLand[i] < 1.5 ? MAP_RAMP[0][1] : MAP_RAMP[0][1]; if (dWater[i] <= 1.5) col = MAP_RAMP[0][0]; else if (mpHash(x, y, 4) < 0.08) col = MAP_RAMP[0][0]; else if (bay > 0.3) col = MAP_RAMP[0][2]; }
    else if (land[i]) {
      let b = bandOf[i], v = e[i] + bay * 0.03; b = mpBand(v); const nw = (x > 0 && y > 0) ? e[i - w - 1] : e[i], s = nw - e[i];
      let tone = s < -0.03 ? 2 : s > 0.03 ? 0 : 1; if (b === 0) tone = dWater[i] <= 1.5 ? 0 : 1;
      col = MAP_RAMP[b][tone];
      const up = bandOf[i], r = x < w - 1 ? bandOf[i + 1] : up, dn = y < h - 1 ? bandOf[i + w] : up; if (up > r || up > dn) col = MAP_RAMP[Math.min(6, up)][0];   // contour lines between the elevation bands
    } else if (lagM[i]) { const v = dLand[i] + bay * 1.6; col = v < 1.6 ? MC.lag2 : v < 4.5 ? MC.lag1 : MC.lag0; if (v >= 4.5 && mpHash(x, y, 11) < 0.04) col = MC.lag1; }
    else { const v = dLand[i] + bay * 1.6; col = v < 1.4 ? MC.foam : v < 3.8 ? MC.shal : v < 8.5 ? MC.sea2 : (dLand[i] > 14 && mpFbm(x * 0.06, y * 0.06, sd + 40) > 0.6 ? MC.deep : MC.sea); }
    const r = mpRgb(col); px[i * 4] = r[0]; px[i * 4 + 1] = r[1]; px[i * 4 + 2] = r[2]; px[i * 4 + 3] = 255; }
  c.putImageData(img, 0, 0);
  const S = (name, x, y, flip) => K.spr(c, MP_SPR[name], Math.round(x), Math.round(y), flip, MP_PAL);
  const Pp = Ly.px, nearStop = (x, y, r) => Pp.some(p => Math.hypot(p[0] - x, p[1] - y) < r);
  // waves in the open sea
  for (let n = 0; n < 90; n++) { const x = Math.floor(rnd() * (w - 8)), y = Math.floor(rnd() * (h - 4)), i = y * w + x; if (!isWater[i] || lagM[i] || dLand[i] < 12 || nearStop(x, y, 14)) continue;
    c.fillStyle = MC.wave; c.fillRect(x + 2, y, 2, 1); c.fillRect(x, y + 1, 2, 1); c.fillRect(x + 4, y + 1, 2, 1); }
  // coral reef: pink and orange coral along the sandbars (ringing the lagoon mouth)
  const coral = ["#f06ac8", "#ff8a3a", "#e8505a", "#ffd23f"];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (isWater[i] && dBar[i] > 0 && dBar[i] < 3.4 && mpHash(x, y, 21) < 0.34) { c.fillStyle = coral[Math.floor(mpHash(x, y, 22) * 4)]; c.fillRect(x, y, 1, 1); if (mpHash(x, y, 23) < 0.4) c.fillRect(x, y - 1, 1, 1); } }
  mpRange(c);
  // Skull Rock (front face of the range) with its waterfall, and the ruby crystal cave (landmark 8) at the mountain's foot
  { const rx = Math.round(L.rock[0] * w), ry = Math.round(L.rock[1] * h), sc = 1.5;
    const inside = (X, Y) => { const a = X / sc, b = Y / sc; return ((a * a) / 144 + ((b + 2) * (b + 2)) / 100 <= 1 && b <= 4) || (b > 3 && b <= 11 && Math.abs(a) <= 7); };
    for (let y = -19; y <= 18; y++) for (let x = -19; x <= 19; x++) { if (!inside(x, y)) continue; const edge = !inside(x + 1, y) || !inside(x - 1, y) || !inside(x, y + 1) || !inside(x, y - 1);
      c.fillStyle = edge ? MC.ink : (x + y < -7 ? "#c4c4d8" : x + y > 9 ? "#7a7a94" : "#a0a0b8"); c.fillRect(rx + x, ry + y, 1, 1); if (!edge && mpHash(x, y, 31) < 0.07) { c.fillStyle = "#8a8aa4"; c.fillRect(rx + x, ry + y, 1, 1); } }
    c.fillStyle = MC.ink; [[-10, -6], [9, -6]].forEach(([ex, ey]) => { c.fillRect(rx + ex - 3, ry + ey - 3, 7, 8); c.fillRect(rx + ex - 2, ry + ey - 4, 5, 10); });
    c.fillStyle = "#f8c83a"; c.fillRect(rx - 9, ry - 6, 1, 1); c.fillRect(rx + 10, ry - 6, 1, 1);   // a friendly gleam in each eye
    c.fillStyle = MC.ink; c.fillRect(rx - 2, ry + 3, 5, 4); c.fillRect(rx - 1, ry + 2, 3, 1);   // nose
    // the mouth is a dark cave opening
    for (let y = 8; y <= 17; y++) { const hw = Math.min(10, 5 + Math.round((y - 8) * 0.9)); for (let x = -hw; x <= hw; x++) { const rim = y === 8 || y === 17 || Math.abs(x) === hw; c.fillStyle = rim ? MC.ink : (y > 14 ? "#241640" : "#0a0612"); c.fillRect(rx + x, ry + y, 1, 1); } }
    c.fillStyle = "#f8f0dc"; [-5, 0, 5].forEach(t => { c.fillRect(rx + t, ry + 9, 2, 2); });   // a few bone teeth at the top edge
    // the waterfall pouring from the skull's brow down the hillside
    for (let y = 0; y < 30; y++) { const x = rx - 23 + Math.round(Math.sin(y * 0.4)); c.fillStyle = y % 4 === 0 ? "#ffffff" : "#59c5ec"; c.fillRect(x, ry - 8 + y, 3, 1); c.fillStyle = "#2f8fd8"; c.fillRect(x + 3, ry - 8 + y, 1, 1); }
    c.fillStyle = "#d8f8f8"; c.fillRect(rx - 27, ry + 22, 11, 1); c.fillRect(rx - 25, ry + 23, 7, 1); }
  mpCrystalCave(c, Math.round(L.crystal[0] * w), Math.round(L.crystal[1] * h), 37);
  // trees and palms (kept clear of the stops and the sprites)
  const clear = (x, y, r) => !nearStop(x, y, r) && !(x > MP_RANGE.x0 - 6 && x < MP_RANGE.x1 + 8 && y < MP_RANGE.base + 12) && Math.hypot(x - L.rock[0] * w, y - L.rock[1] * h) > 22 && Math.hypot(x - L.crystal[0] * w, (y - L.crystal[1] * h) * 1.3) > 36;
  for (let n = 0, put = 0; n < 4000 && put < 90; n++) { const x = 3 + Math.floor(rnd() * (w - 12)), y = 8 + Math.floor(rnd() * (h - 20)), i = y * w + x; if (!land[i]) continue;
    const b = bandOf[i], d = dWater[i];
    if (b === 0 && d > 2 && d < 6 && !nearStop(x, y, 18) && clear(x, y, 18) && x > w * 0.2 && rnd() < 0.5) { S("palm", x - 5, y - 7); put++; }
    else if ((b === 2 || b === 3) && d > 5 && clear(x, y, 17) && rnd() < 0.8) { S("tree", x - 2, y - 5); put++; } }
  // Port Town on the mainland
  L.houses.forEach(([fx, fy]) => { const x = Math.round(fx * w), y = Math.round(fy * h); if (land[Math.min(w - 1, x + 4) + y * w]) { S("house", x - 4, y - 8); } });
  // the dock across the harbor: wooden planks on posts
  { const x0 = Math.round(L.pier[0] * w), x1 = Math.round(L.pier[2] * w), py = Math.round(L.pier[1] * h);
    for (let x = x0; x <= x1; x++) { c.fillStyle = MC.ink; c.fillRect(x, py - 4, 1, 1); c.fillRect(x, py + 3, 1, 1); for (let r = -3; r <= 2; r++) { c.fillStyle = r === -3 ? "#c08850" : (x % 5 === 0 ? "#6a3e1e" : (r % 2 ? "#a86a32" : "#8a5a2b")); c.fillRect(x, py + r, 1, 1); } }
    for (let x = x0 + 4; x <= x1; x += 12) { c.fillStyle = "#4a2c14"; c.fillRect(x, py + 3, 2, 4); c.fillRect(x, py - 6, 2, 2); } }
  // the Black Factor: dark hull with BLACK FACTOR on it, two masts with big dark sails and Jolly Rogers
  { const sh = Ly.ship, lx = sh.left, dy = sh.deckY;
    [sh.m1, sh.m2].forEach((m, i) => { c.fillStyle = "#4a2c14"; c.fillRect(m - 1, sh.nestY - 12, 3, dy - sh.nestY + 14); c.fillStyle = "#7a4a24"; c.fillRect(m - 1, sh.nestY - 12, 1, dy - sh.nestY + 14);
      c.fillStyle = "#4a2c14"; c.fillRect(m - 17, sh.nestY - 5, 35, 2); K.pirateSail(c, m - 16, sh.nestY - 3, 33, 14, 2, null, false);
      c.fillStyle = "#4a2c14"; c.fillRect(m - 23, sh.nestY + 12, 47, 2); K.pirateSail(c, m - 22, sh.nestY + 14, 45, 21, 3, null, i === 1);
      c.fillStyle = "#6a3e1e"; c.fillRect(m - 5, sh.nestY - 9, 11, 3); c.fillStyle = MC.ink; c.fillRect(m - 5, sh.nestY - 9, 11, 1);
      K.jollyRoger(c, m + 2, sh.nestY - 22, 1, null, true); });
    const H = 19;
    for (let r = 0; r < H; r++) { const xl = lx + Math.round(Math.pow(r / (H - 1), 2) * 9), xr = lx + sh.len - Math.round(Math.pow(r / (H - 1), 1.7) * 16);
      for (let x = xl; x <= xr; x++) { let col = r === 2 ? MC.gold : (r >= 4 && r <= 16 ? "#2a1a0e" : (r % 4 === 3 ? "#6a3e1e" : "#8a5a2b")); if (x === xl || x === xr || r === H - 1 || r === 0) col = MC.ink; c.fillStyle = col; c.fillRect(x, dy + r, 1, 1); } }
    c.fillStyle = "#8a5a2b"; c.fillRect(lx, dy - 7, 20, 7); c.fillStyle = MC.ink; c.fillRect(lx - 1, dy - 8, 22, 1); c.fillRect(lx - 1, dy - 7, 1, 7); c.fillRect(lx + 20, dy - 7, 1, 7);
    c.fillStyle = "#f8c83a"; c.fillRect(lx + 4, dy - 5, 3, 3); c.fillRect(lx + 12, dy - 5, 3, 3); c.fillStyle = MC.ink; c.fillRect(lx + 5, dy - 4, 1, 1); c.fillRect(lx + 13, dy - 4, 1, 1);
    mpText5(c, "BLACK", lx + 5, dy + 5, MC.gold); mpText5(c, "FACTOR", lx + 5, dy + 11, MC.gold);
    mpLine(c, lx + sh.len - 2, dy - 1, lx + sh.len + 12, dy - 9, MC.ink, 2);   // bowsprit
    mpLine(c, lx + 18, dy - 8, sh.m1 - 8, sh.nestY + 20, "#2a1a0e", 1); mpLine(c, sh.m2 + 18, sh.nestY + 34, lx + sh.len + 10, dy - 9, "#2a1a0e", 1);
    for (let x = lx - 2; x < lx + sh.len + 6; x += 4) { c.fillStyle = MC.foam; c.fillRect(x, dy + H, 3, 1); c.fillStyle = MC.shal; c.fillRect(x + 2, dy + H + 1, 2, 1); } }
  // Pete's rowboat waiting in the lagoon, with the ruby chest
  { const bx = Math.round(L.boat[0] * w), by = Math.round(L.boat[1] * h);
    for (let x = -8; x <= 8; x++) { const d = Math.round(Math.abs(x) * 0.2); for (let r = d; r < 4; r++) { c.fillStyle = (r === d || r === 3 || Math.abs(x) === 8) ? MC.ink : "#a86a32"; c.fillRect(bx + x, by + r, 1, 1); } }
    c.fillStyle = MC.gold; c.fillRect(bx + 3, by - 3, 4, 3); c.fillStyle = "#e0245e"; c.fillRect(bx + 4, by - 2, 2, 1); c.fillStyle = MC.ink; c.fillRect(bx + 3, by - 4, 4, 1);
    mpLine(c, bx - 4, by + 1, bx - 9, by - 5, MC.ink, 1); mpLine(c, bx + 1, by + 1, bx - 3, by - 6, MC.ink, 1); }
  // a friendly sea serpent (big smile) and the compass rose
  { const sx = Math.round(L.serpent[0] * w), sy = Math.round(L.serpent[1] * h);
    for (let k = 0; k < 3; k++) for (let a = 0; a <= 12; a++) { const x = sx + k * 12 + a - 6, yy = Math.round(Math.sin(a / 12 * Math.PI) * 6); for (let t = 0; t < 3; t++) { c.fillStyle = t === 0 ? MC.ink : t === 1 ? "#3fb08a" : "#7ae0a8"; c.fillRect(x, sy - yy + t, 1, 1); } }
    c.fillStyle = MC.ink; c.fillRect(sx + 34, sy - 10, 9, 8); c.fillStyle = "#3fb08a"; c.fillRect(sx + 35, sy - 9, 7, 6); c.fillStyle = MC.ink; c.fillRect(sx + 39, sy - 8, 1, 2); c.fillRect(sx + 36, sy - 5, 5, 1); c.fillRect(sx + 41, sy - 6, 1, 1);
    c.fillStyle = MC.ink; c.fillRect(sx + 30, sy - 6, 5, 2); c.fillStyle = "#3fb08a"; c.fillRect(sx + 31, sy - 6, 4, 1);
    for (let x = -6; x < 46; x += 4) { c.fillStyle = MC.foam; c.fillRect(sx + x, sy + 4, 2, 1); } }
  { const cx = Math.round(L.compass[0] * w), cy = Math.round(L.compass[1] * h), R = 11;
    for (let y = -R - 1; y <= R + 1; y++) for (let x = -R - 1; x <= R + 1; x++) { const d = Math.hypot(x, y); if (d <= R + 0.5) { c.fillStyle = d > R - 1 ? MC.ink : d > R - 2 ? MC.gold : MC.cream; c.fillRect(cx + x, cy + y, 1, 1); } }
    for (let i = 1; i <= R - 3; i++) { const wd = Math.round((R - 3 - i) * 0.42); for (let t = -wd; t <= wd; t++) { c.fillStyle = "#d8483a"; c.fillRect(cx + t, cy - i, 1, 1); c.fillStyle = MC.ink; c.fillRect(cx + t, cy + i, 1, 1); c.fillRect(cx - i, cy + t, 1, 1); c.fillRect(cx + i, cy + t, 1, 1); } }
    c.fillStyle = MC.gold; c.fillRect(cx - 1, cy - 1, 3, 3);
    mpText5(c, "N", cx - 2, cy - R - 8, MC.cream); mpText5(c, "S", cx - 2, cy + R + 3, MC.cream); mpText5(c, "W", cx - R - 8, cy - 2, MC.cream); mpText5(c, "E", cx + R + 4, cy - 2, MC.cream); }
  // the arcade bezel
  c.fillStyle = MC.ink; c.fillRect(0, 0, w, 2); c.fillRect(0, h - 2, w, 2); c.fillRect(0, 0, 2, h); c.fillRect(w - 2, 0, 2, h);
  c.fillStyle = MC.gold; c.fillRect(2, 2, w - 4, 1); c.fillRect(2, h - 3, w - 4, 1); c.fillRect(2, 2, 1, h - 4); c.fillRect(w - 3, 2, 1, h - 4);
  c.fillStyle = MC.ink; c.fillRect(3, 3, w - 6, 1); c.fillRect(3, h - 4, w - 6, 1); c.fillRect(3, 3, 1, h - 6); c.fillRect(w - 4, 3, 1, h - 6);
  [[0, 0], [w - 3, 0], [0, h - 3], [w - 3, h - 3]].forEach(([x, y]) => { c.clearRect(x, y, 1, 1); });
  // nearest-neighbour upscale, so the map is crisp wherever it is shown
  const big = document.createElement("canvas"); big.width = w * MAP_U; big.height = h * MAP_U; const bc = big.getContext("2d"); bc.imageSmoothingEnabled = false; bc.drawImage(cvs, 0, 0, w * MAP_U, h * MAP_U);
  return (MAP_ART[key] = big.toDataURL("image/png"));
}
const MAP_REX = {};
function mapRexSprite() {   // a small 8-bit pixel Rex, the player marker, in the outfit he is wearing (capes and props too)
  const k = Wardrobe.current || "classic"; if (MAP_REX[k]) return MAP_REX[k];
  const K = ArcadeKit, CW = 28, CH = 32, cv = document.createElement("canvas"); cv.width = CW; cv.height = CH; const c = cv.getContext("2d");
  K.paintRex(c, K.SPR.stand, 9, 10, false); const d = c.getImageData(0, 0, CW, CH).data; let x0 = CW, x1 = 0, y0 = CH, y1 = 0;
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) if (d[(y * CW + x) * 4 + 3]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1, big = document.createElement("canvas"); big.width = bw * 5; big.height = bh * 5; const b = big.getContext("2d"); b.imageSmoothingEnabled = false; b.drawImage(cv, x0, y0, bw, bh, 0, 0, bw * 5, bh * 5);
  // dx: where his body's middle sits in the image, so a cape or a prop doesn't push him off his stop
  return (MAP_REX[k] = { url: big.toDataURL("image/png"), w: bw * 5, h: bh * 5, dx: (14 - x0) * 5 });
}
// Rex's Outfit Shop in Port Town (Joe 2026-12-03): a little pixel shop with a gold SHOP sign, a striped awning, a window with a shirt
// on show and a door. It is its own SVG button (data-act="shop") drawn over the map art; landmark stops and the route don't move.
const MAP_SHOP = { w: 32, h: 28 };
let MAP_SHOP_ART = null;
let mapShopNew = () => false;   // set by the app (shopHasNew): is there a newly affordable collection? (Joe t394u)
function mapShopArt() {
  if (MAP_SHOP_ART) return MAP_SHOP_ART;
  const W = MAP_SHOP.w, H = MAP_SHOP.h, cv = document.createElement("canvas"); cv.width = W; cv.height = H; const c = cv.getContext("2d");
  const R = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
  // wall and roof line
  R(2, 12, 28, 16, MC.ink); R(3, 13, 26, 14, "#e8c890"); for (let y = 15; y < 27; y += 3) R(3, y, 26, 1, "#d0a868");
  // window with a gold shirt on show
  R(4, 15, 11, 9, MC.ink); R(5, 16, 9, 7, "#59c5ec"); R(5, 16, 9, 1, "#d8f8f8");
  R(7, 17, 5, 1, MC.gold); R(6, 18, 7, 1, MC.gold); R(6, 19, 1, 1, MC.gold); R(12, 19, 1, 1, MC.gold); R(8, 18, 3, 5, MC.gold); R(9, 17, 1, 1, MC.ink);
  // door with a gold knob
  R(18, 15, 9, 12, MC.ink); R(19, 16, 7, 11, "#8a5a2b"); R(22, 16, 1, 11, "#6a3e1e"); R(24, 21, 1, 1, MC.gold);
  // striped awning with a scalloped edge
  R(0, 7, 32, 6, MC.ink); for (let x = 1; x < 31; x++) { const col = Math.floor((x - 1) / 3) % 2 ? MC.cream : "#2f6fb0"; R(x, 8, 1, 4, col); if ((x - 1) % 3 !== 2) R(x, 12, 1, 1, col); }
  // gold SHOP sign board
  R(2, 0, 28, 8, MC.ink); R(3, 1, 26, 6, MC.gold); R(3, 6, 26, 1, "#c98a12");
  mpText5(c, "SHOP", 5, 1, MC.ink);
  const big = document.createElement("canvas"); big.width = W * MAP_U; big.height = H * MAP_U; const b = big.getContext("2d"); b.imageSmoothingEnabled = false; b.drawImage(cv, 0, 0, W * MAP_U, H * MAP_U);
  return (MAP_SHOP_ART = big.toDataURL("image/png"));
}
function mapShopSvg(Ly) {
  const u = MAP_U, at = (Ly.L.shop || [6, 192]), x = at[0] * u, y = at[1] * u, w = MAP_SHOP.w * u, h = MAP_SHOP.h * u;
  const glow = !!mapShopNew();
  // Joe t394u: something new to buy -> a soft pixel-gold halo behind the shop and four twinkling sparkles (steady glow with reduced motion)
  // the halo is held inside the map frame on the left and bottom (the shop sits near that corner), so it never spills over the border
  const GC = MC.gold, lmax = Math.max(0, x - u * 4), bmax = Math.max(0, Ly.h * u - u * 4 - (y + h)), halo = (p, op) => { const l = Math.min(p, lmax), d = Math.max(0, p - bmax), r = (x0, y0, x1, y1) => '<rect x="' + x0 + '" y="' + y0 + '" width="' + (x1 - x0) + '" height="' + (y1 - y0) + '"/>';
    return '<g fill="' + GC + '" opacity="' + op + '">' + r(-l, -p + u * 3, w + p, h + p - u * 3 - Math.max(0, d - u * 3)) + r(-Math.max(0, l - u * 3), -p, w + p - u * 3, h + p - d) + r(-Math.max(0, l - u), -p + u, w + p - u, h + p - u - Math.max(0, d - u)) + "</g>"; };
  const spark = (sx, sy, k) => '<g class="mshopspk k' + k + '" transform="translate(' + sx + " " + sy + ')" fill="#fff6b0"><rect x="' + (-u / 2) + '" y="' + (-u * 2.5) + '" width="' + u + '" height="' + (u * 5) + '"/><rect x="' + (-u * 2.5) + '" y="' + (-u / 2) + '" width="' + (u * 5) + '" height="' + u + '"/></g>';
  return '<g class="mshop' + (glow ? " canbuy" : "") + '" data-act="shop" role="button" tabindex="0" aria-label="Outfit Shop' + (glow ? ": something new to buy" : "") + '" transform="translate(' + x + " " + y + ')">' +
    '<rect class="hit" x="-12" y="-44" width="' + (w + 24) + '" height="' + (h + 52) + '" fill="#000" fill-opacity="0"/>' +
    (glow ? '<g class="mshopglow">' + halo(u * 6, .3) + halo(u * 3, .5) + "</g>" : "") +
    // Joe t398u / t412u: with the glow the building itself swells in and out (to 115%), scaled from its bottom middle so it stays planted (mshopPulse)
    '<g transform="translate(' + (w / 2) + " " + h + ')"><g class="mshoppulse"><g transform="translate(' + (-w / 2) + " " + (-h) + ')">' +
    '<image href="' + mapShopArt() + '" width="' + w + '" height="' + h + '" style="image-rendering:pixelated"/>' +
    // a gold coin bobbing over the sign
    '<g class="mshopcoin" transform="translate(' + (w / 2) + ' -24)"><path d="' + mpDisc(4) + '" fill="' + MC.ink + '"/><path d="' + mpDisc(3) + '" fill="' + MC.gold + '"/><rect x="-4" y="-8" width="4" height="12" fill="#fff6b0"/><rect x="4" y="-4" width="4" height="8" fill="#c98a12"/></g></g></g></g>' +
    (glow ? spark(u * 2, -u * 4, 1) + spark(w + u * 5, u * 8, 2) + spark(w - u * 3, -u * 5, 3) + spark(w + u * 4, h - u, 4) : "") + "</g>";
}
// Joe t351u: the scoreboard trophy sits on the map art itself, not in the header; Joe t360u: under the compass, in the open water above the town. Same HIGH SCORES board (data-act="board").
const MAP_TROPHY = ["...GGGGGGGGGG...", ".GGLLGGGGGGDDGG.", ".G.LLGGGGGGDD.G.", ".G.LLGGGGGGDD.G.", "..GGLGGGGGGDGG..", "....LGGGGGGD....",
  ".....GGGGGD.....", "......GGGD......", ".......GD.......", ".......GD.......", ".....GGGGDD.....", "....DDDDDDDD...."];
function mapTrophySvg(W, pos) {
  const u = MAP_U, A = MAP_TROPHY, cols = A[0].length, rows = A.length, tw = cols * u, pw = 26 * u, ph = 7 * u;
  const cx = (pos ? pos[0] : 28) * u, y0 = (pos ? pos[1] : 60) * u, col = { G: MC.gold, L: "#fff6b0", D: "#c98a12" };
  const on = (r, c) => r >= 0 && r < rows && c >= 0 && c < cols && A[r][c] !== ".";
  let ink = "", fill = "";
  for (let r = -1; r <= rows; r++) for (let c = -1; c <= cols; c++) {
    const x = c * u, y = r * u;
    if (on(r, c)) fill += '<rect x="' + x + '" y="' + y + '" width="' + u + '" height="' + u + '" fill="' + col[A[r][c]] + '"/>';
    else if ([-1, 0, 1].some(dr => [-1, 0, 1].some(dc => on(r + dr, c + dc)))) ink += "M" + x + " " + y + "h" + u + "v" + u + "h" + (-u) + "z";
  }
  const ty = rows * u + 3 * u;   // the label plaque under the cup
  return '<g class="mtroph" data-act="board" role="button" tabindex="0" aria-label="Scoreboard" transform="translate(' + cx + " " + y0 + ')">' +
    '<rect class="hit" x="' + (-pw / 2 - 8) + '" y="-8" width="' + (pw + 16) + '" height="' + (ty + ph + 20) + '" fill="#000" fill-opacity="0"/>' +
    '<g transform="translate(' + (-tw / 2) + ' 0)"><path d="' + ink + '" fill="' + MC.ink + '"/>' + fill + "</g>" +
    '<rect x="' + (-pw / 2 - 4) + '" y="' + (ty - 4) + '" width="' + (pw + 8) + '" height="' + (ph + 8) + '" fill="' + MC.ink + '"/><rect x="' + (-pw / 2) + '" y="' + ty + '" width="' + pw + '" height="' + ph + '" fill="' + MC.gold + '"/>' +
    '<text y="' + (ty + ph / 2 + 6) + '" text-anchor="middle" class="snum" fill="' + MC.ink + '" style="font-size:16px">SCORES</text></g>';
}
const mpDiscC = {};
function mpDisc(r) {   // a pixel disc of radius r art pixels, as one path on the 4-unit grid
  if (mpDiscC[r]) return mpDiscC[r]; const u = MAP_U; let d = "";
  for (let dy = -r; dy < r; dy++) { const hw = Math.round(Math.sqrt(r * r - (dy + 0.5) * (dy + 0.5))); d += "M" + (-hw * u) + " " + (dy * u) + "h" + (2 * hw * u) + "v" + u + "h" + (-2 * hw * u) + "z"; }
  return (mpDiscC[r] = d);
}
function mpTrail(P) {   // points along the smooth route, snapped to the 4-unit grid, with the leg each belongs to
  const out = []; let acc = 1e9;
  for (let i = 0; i < P.length - 1; i++) { const p0 = P[i - 1] || P[i], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2] || p2;
    let prev = p1; for (let t = 0.02; t <= 1.0001; t += 0.02) { const t2 = t * t, t3 = t2 * t, f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      const q = [f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]; acc += Math.hypot(q[0] - prev[0], q[1] - prev[1]); prev = q;
      if (acc >= 44) { acc = 0; out.push([Math.round(q[0] / 4) * 4, Math.round(q[1] / 4) * 4, i + 1]); } } }
  return out;
}
// ---- Joe t352u: round landmarks (range + 4 level dots / check when done / lock when not reached yet) and a level picker bubble ----
// lvState(n, l, best): "done" (before the furthest spot reached), "next" (the furthest spot itself) or "locked" (beyond it)
function mapLvState(n, l, best) {
  if (best && best.done) return "done";
  const a = mpE.bestPos({ stop: n, level: l }), b = mpE.bestPos(best);
  return a < b ? "done" : a === b ? "next" : "locked";
}
const MAP_CHECK = [[0, 0], [8, 8], [16, 16], [24, 8], [32, 0], [40, -8], [48, -16], [56, -24]];   // 12x12 blocks stepped down then up
function mapStopCircle(n, st, fill, best) {   // st: "done" | "front" | "locked" (front = the furthest landmark: some or none of its dots are filled)
  const range = ((n - 1) * mpE.LEVELS + 1) + "-" + (n * mpE.LEVELS), ink = MC.ink;
  let s = '<g class="scirc"><path d="' + mpDisc(13) + '" fill="' + ink + '"/><path d="' + mpDisc(12) + '" fill="' + fill + '"/>';
  if (st === "done") {
    s += '<g transform="translate(-34 -2)">' + MAP_CHECK.map(([x, y]) => '<rect x="' + (x - 4) + '" y="' + (y - 4) + '" width="20" height="20" fill="' + ink + '"/>').join("") +
      MAP_CHECK.map(([x, y]) => '<rect x="' + x + '" y="' + y + '" width="12" height="12" fill="#fff"/>').join("") + "</g>";
    return s + "</g>";
  }
  s += '<text y="-5" text-anchor="middle" class="snum" fill="' + (st === "locked" ? "#4a4a62" : ink) + '" style="font-size:16px">' + range + "</text>";
  if (st === "locked") {   // a small padlock
    s += '<g transform="translate(0 10)" fill="#4a4a62"><rect x="-8" y="-4" width="4" height="12"/><rect x="4" y="-4" width="4" height="12"/><rect x="-8" y="-8" width="16" height="4"/><rect x="-12" y="4" width="24" height="16"/><rect x="-2" y="8" width="4" height="8" fill="#c8c8d8"/></g>';
  } else {
    for (let l = 1; l <= mpE.LEVELS; l++) { const x = (l - 2.5) * 20 - 6, on = mapLvState(n, l, best) === "done";
      s += '<rect x="' + x + '" y="9" width="12" height="12" fill="' + ink + '"/><rect x="' + (x + 2) + '" y="11" width="8" height="8" fill="' + (on ? "#3fb04c" : "#f8ecc8") + '"/>'; }
  }
  return s + "</g>";
}
function mapPickerClose(back) {
  const el = document.querySelector(".lvpick"); if (!el) return false;
  const st = el.dataset.stop; el.remove();
  if (back) { const g = document.querySelector('.mapsvg .stop[data-stop="' + st + '"]'); if (g && g.focus) g.focus({ preventScroll: true }); }
  return true;
}
function mapSvg(opIdx, stopNow, rexFrom, bestStop, bestAt) {
  bestStop = Math.max(stopNow, bestStop || 0);   // landmarks up to the furthest one ever reached are green; tapping any of them (except where Rex stands) moves him there
  const Ly = mapLayout(), W = Ly.w * MAP_U, H = Ly.h * MAP_U, P = Ly.px.map(p => [p[0] * MAP_U, p[1] * MAP_U]), u = MAP_U, R = 8 * u;
  let s = '<svg class="mapsvg" viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="xMidYMid meet" shape-rendering="crispEdges" aria-label="Journey map">' +
    '<image href="' + mapPixelArt() + '" width="' + W + '" height="' + H + '" style="image-rendering:pixelated"/>';
  // the route: pixel dots from stop to stop (gold once walked)
  mpTrail(P).forEach(([x, y, leg]) => { const done = leg < bestStop; s += '<rect x="' + (x - 8) + '" y="' + (y - 8) + '" width="16" height="16" fill="' + MC.ink + '"/><rect x="' + (x - 4) + '" y="' + (y - 4) + '" width="8" height="8" fill="' + (done ? MC.gold : "#fcfcfc") + '"/>'; });
  // stops
  P.forEach((p, i) => {
    // Joe t352u: round markers. done = all 4 levels completed (check), front = the furthest landmark (bright, pulsing, dots), locked = not reached yet (dim, padlock).
    const n = i + 1, end = n === mpE.END_STOP, cur = n === stopNow, ls = [1, 2, 3, 4].map(l => mapLvState(n, l, bestAt));
    const st = ls.every(x => x === "done") ? "done" : ls.every(x => x === "locked") ? "locked" : "front";
    const fill = st === "done" ? "#3fb04c" : st === "locked" ? "#9a9cb4" : MC.gold, passed = st === "done";
    s += '<g class="stop ' + st + (passed ? " passed" : "") + (cur ? " cur" : "") + (st === "front" ? " front" : "") + '" data-stop="' + n + '" role="button" ' + (st === "locked" ? 'aria-disabled="true" tabindex="-1"' : 'tabindex="0"') + ' aria-label="' + (st === "locked" ? "Locked: levels " : "Levels ") + ((n - 1) * mpE.LEVELS + 1) + "-" + (n * mpE.LEVELS) + (passed ? ", completed" : "") + '" transform="translate(' + p[0] + " " + p[1] + ')">';
    let ox = 0, oy = 0;
    if (end) {   // the last landmark: a checkered flag on a pole, planted on the spit of sand across the lagoon; its round marker sits by the pole
      const FX = 48, cell = 16, cols = 4, rows = 3, fy = -108, off = [0, 4, 4, 0];
      s += '<path d="' + mpDisc(4) + '" transform="translate(' + (FX + 2) + ' 4)" fill="' + MC.ink + '"/><path d="' + mpDisc(3) + '" transform="translate(' + (FX + 2) + ' 4)" fill="#f0d890"/>';   // the mound of sand the pole is planted in
      s += '<rect x="' + (FX - 4) + '" y="-120" width="12" height="124" fill="' + MC.ink + '"/><rect x="' + FX + '" y="-116" width="4" height="116" fill="' + MC.cream + '"/><rect x="' + FX + '" y="-120" width="4" height="4" fill="' + MC.gold + '"/>';
      let ink = "", sq = "";
      for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) { const x = FX + 8 + c * cell, y = fy + r * cell + off[c];
        ink += '<rect x="' + (x - 4) + '" y="' + (y - 4) + '" width="' + (cell + 8) + '" height="' + (cell + 8) + '"/>'; sq += '<rect x="' + x + '" y="' + y + '" width="' + cell + '" height="' + cell + '" fill="' + ((r + c) % 2 ? MC.ink : "#ffffff") + '"/>'; }
      s += '<g fill="' + MC.ink + '">' + ink + "</g>" + sq;
      ox = -6; oy = 0;
    }
    s += '<g transform="translate(' + ox + " " + oy + ')"><path class="hit" d="' + mpDisc(15) + '" fill="#000" fill-opacity="0"/>';
    // Joe t401u: the landmark Rex stands at gets no glow or pulse; its yellow and Rex himself are enough
    if (st === "front" && !cur) s += '<path class="ring" d="' + mpDisc(15) + '" fill="' + MC.gold + '" opacity=".4"/>';
    s += mapStopCircle(n, st, fill, bestAt) + "</g></g>";
  });
  s += mapShopSvg(Ly);
  s += mapTrophySvg(W);
  // Rex marker: a small pixel Rex hopping along the route (never a photo)
  const at = P[Math.min(stopNow, mpE.END_STOP) - 1], from = rexFrom ? P[rexFrom - 1] : at, rs = mapRexSprite();
  s += '<g id="rexm" style="transform:translate(' + from[0] + "px," + from[1] + 'px)" data-to="' + at[0] + "," + at[1] + '"><g class="rexbob" transform="translate(' + (-rs.dx) + " " + (-R - rs.h - 24) + ')">' +
    '<image href="' + rs.url + '" width="' + rs.w + '" height="' + rs.h + '" style="image-rendering:pixelated"/></g>' +
    '<g transform="translate(0 ' + (-R - 20) + ')" fill="' + MC.gold + '" stroke="' + MC.ink + '" stroke-width="4" paint-order="stroke"><rect x="-12" y="-4" width="24" height="4"/><rect x="-8" y="0" width="16" height="4"/><rect x="-4" y="4" width="8" height="4"/></g></g>';
  return s + "</svg>";
}
