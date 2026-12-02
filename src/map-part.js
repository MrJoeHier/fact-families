/* ================= journey map: 8-bit pixel art =================
   The whole map is painted once on a low-res canvas (1 art pixel = 4 map units) with a small retro palette, dithered water,
   hill-shaded topography, torn-free pixel frame, sprites for the town, the Black Factor, the wreck, Skull Rock, the caves, the
   mountains and a real lagoon (an inlet closed off by a sandbar and a coral reef). It is scaled up 4x with nearest-neighbour and
   shown as an SVG <image> with image-rendering: pixelated. The stops, labels, trail and Rex marker are crisp SVG on a 4-unit grid. */
const MAP_U = 4;
const mpE = FFEngine, mpEsc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const MAP_RULES = ["Get the same fact three times quickly.", "Mastered facts will eventually explode."];
// one story, one voyage: the direction line for each leg of the trip (stop 11, the final showdown, has no label on the map)
const MAP_LEG = ["Sneak across the harbor", "Board the Black Factor", "Creep below deck", "Climb to the crow's nest", "Swim to the wreck",
  "Follow the island trail", "Scale Skull Rock", "Dig through the crystal caves", "Race down Danger Mountain", "Hop across the lagoon"];
const MC = { ink: "#14101c", gold: "#f8c83a", cream: "#f8ecc8", navy: "#1d2b53",
  deep: "#1c4fa0", sea: "#2160b8", sea2: "#2f8fd8", shal: "#59c5ec", foam: "#d8f8f8", wave: "#3f7fd8",
  lag0: "#2fb8aa", lag1: "#62e0cc", lag2: "#c4fbe8" };
const MAP_RAMP = [   // [shadow, base, light] for sand, beach grass, grass, forest, hill, rock, snow
  ["#c08a46", "#f0d890", "#fff0b8"], ["#3a9a3c", "#62c04c", "#92e064"], ["#2f8a3c", "#4aae48", "#76d058"], ["#17582c", "#25803a", "#3a9e48"],
  ["#7a6a2c", "#a8943c", "#d0bc5a"], ["#585872", "#8a8aa4", "#b8b8d0"], ["#a8b8d8", "#eef2ff", "#ffffff"]];
const MAP_BANDS = [0.075, 0.2, 0.34, 0.48, 0.62, 0.8];
// layouts as fractions of the art grid: wide = 400x225 (1600x900 map), tall = 225x350 (900x1400 map)
const MAP_LAYOUT = {
  wide: { w: 400, h: 225,
    // the route runs left to right: harbor, ship (stern, hold, crow's nest), wreck, beach, Skull Rock, caves, mountain, lagoon
    stops: [[.12, .80], [.22, .68], [.29, .735], [.36, .51], [.47, .69], [.555, .66], [.645, .50], [.72, .53], [.79, .31], [.86, .60], [.925, .745]],
    pref: ["bt", "tl", "bl", "tr", "bt", "bl", "bt", "bl", "rl", "tl"],
    island: [[.53, .72], [.525, .66], [.545, .60], [.575, .565], [.55, .53], [.52, .49], [.53, .43], [.56, .37], [.60, .30], [.63, .22], [.69, .15], [.76, .115], [.82, .16], [.88, .12], [.95, .15], [.985, .24], [.975, .34], [.99, .44], [.985, .56], [.99, .68], [.975, .78], [.93, .85], [.88, .865], [.80, .85], [.75, .885], [.69, .84], [.65, .89], [.60, .83], [.565, .79]],
    mainland: [[-.03, .60], [.05, .585], [.09, .60], [.115, .64], [.135, .70], [.115, .75], [.075, .775], [.06, .80], [.085, .84], [.12, .87], [.15, .92], [.17, 1.02], [-.03, 1.02]],
    lagoon: [[.835, .90], [.835, .84], [.79, .80], [.76, .73], [.765, .63], [.80, .56], [.86, .52], [.92, .55], [.955, .62], [.96, .71], [.93, .79], [.895, .84], [.895, .90]],
    bars: [[[.70, .925], [.76, .905], [.815, .915], [.83, .945], [.77, .95], [.71, .95]], [[.90, .92], [.95, .905], [.995, .87], [1.02, .93], [.95, .955], [.905, .95]]],
    pier: [.075, .80, .205], hills: [[.79, .28, 24, .72], [.89, .33, 14, .55], [.72, .34, 14, .6], [.645, .43, 14, .5], [.60, .55, 16, .26], [.93, .55, 12, .26]],
    mount: [[.79, .36, 44, 42], [.89, .40, 30, 28], [.715, .40, 30, 28]], rock: [.645, .385], cave: [.745, .625], wreck: [.475, .83], compass: [.075, .17], serpent: [.45, .24],
    houses: [[.012, .66], [.043, .68], [.075, .66], [.02, .73], [.05, .75], [.03, .82], [.045, .90], [.09, .92], [.07, .72]], boat: [.895, .76] },
  tall: { w: 225, h: 350,
    stops: [[.15, .92], [.33, .865], [.46, .85], [.58, .76], [.42, .68], [.28, .595], [.46, .515], [.62, .44], [.76, .345], [.64, .215], [.40, .13]],
    pref: ["tr", "tl", "br", "lt", "lt", "bt", "rl", "rb", "rb", "bl"],
    island: [[.18, .62], [.14, .55], [.075, .50], [.06, .42], [.09, .34], [.07, .27], [.10, .18], [.16, .11], [.22, .06], [.34, .045], [.46, .06], [.58, .04], [.72, .05], [.84, .09], [.89, .16], [.91, .30], [.88, .36], [.92, .44], [.87, .53], [.80, .60], [.72, .62], [.66, .66], [.60, .62], [.52, .65], [.46, .60], [.38, .64], [.30, .62], [.24, .65]],
    mainland: [[-.03, .86], [.05, .86], [.09, .875], [.10, .90], [.065, .92], [.07, .945], [.10, .975], [.13, 1.02], [-.03, 1.02]],
    lagoon: [[.86, .15], [.74, .11], [.60, .085], [.46, .09], [.34, .12], [.30, .17], [.36, .23], [.50, .27], [.64, .28], [.78, .27], [.88, .255], [.915, .235], [.93, .21], [.915, .18]],
    bars: [[[.90, .075], [.945, .10], [.97, .15], [.945, .165], [.92, .125]], [[.935, .27], [.97, .295], [.975, .36], [.94, .34]]],
    pier: [.065, .92, .30], hills: [[.76, .33, 22, .72], [.60, .50, 13, .5], [.38, .47, 13, .5], [.20, .30, 16, .36], [.80, .50, 12, .3]],
    mount: [[.77, .385, 44, 42], [.62, .41, 30, 26], [.86, .445, 28, 26]], rock: [.31, .445], cave: [.70, .52], wreck: [.27, .705], compass: [.86, .935], serpent: [.74, .79],
    houses: [[.012, .885], [.045, .90], [.02, .945], [.05, .975], [.095, .985]], boat: [.52, .125] }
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
function mapLayout(wide) {
  const L = MAP_LAYOUT[wide ? "wide" : "tall"], w = L.w, h = L.h, px = L.stops.map(p => [Math.round(p[0] * w), Math.round(p[1] * h)]);
  const nestX = px[3][0], deckY = px[1][1] + 4, ship = { left: nestX - 62, len: 88, deckY, m1: nestX - 30, m2: nestX, nestY: deckY - 42 };
  px[1] = [px[1][0], deckY - 4]; px[2] = [ship.left + 50, deckY + 10]; px[3] = [nestX, ship.nestY];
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
function mpMountain(c, cx, base, hgt, hw, seed) {
  for (let y = 0; y <= hgt; y++) { const q = y / hgt, half = Math.round(hw * q + (mpHash(y, seed, 5) - 0.5) * 2), top = base - hgt + y;
    for (let x = -half; x <= half; x++) { const edge = x === -half || x === half, lit = x < Math.round(hw * q * 0.12 - 1), snow = q < 0.3 + (mpHash(x, seed, 9) - 0.5) * 0.16 && !edge;
      c.fillStyle = edge ? MC.ink : snow ? (lit ? "#ffffff" : "#b8c8e8") : lit ? "#a8a8c4" : "#6a6a88"; if (!edge && !snow && mpHash(x + 40, y, seed) < 0.1) c.fillStyle = lit ? "#8a8aa8" : "#585872"; c.fillRect(cx + x, top, 1, 1); } }
  c.fillStyle = MC.ink; c.fillRect(cx - hw, base, hw * 2 + 1, 1);
}
function mpBand(v) { let b = 0; for (let k = 0; k < MAP_BANDS.length; k++) if (v > MAP_BANDS[k]) b = k + 1; return b; }
function mapPixelArt(wide) {
  const key = wide ? "w" : "t"; if (MAP_ART[key]) return MAP_ART[key];
  const Ly = mapLayout(wide), L = Ly.L, w = Ly.w, h = Ly.h, K = ArcadeKit, rnd = K.seeded(wide ? 1234 : 4321), sd = wide ? 3 : 8;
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
  // coral reef: pink and orange coral along the sandbars (ringing the lagoon mouth) and around the wreck
  const coral = ["#f06ac8", "#ff8a3a", "#e8505a", "#ffd23f"];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (isWater[i] && dBar[i] > 0 && dBar[i] < 3.4 && mpHash(x, y, 21) < 0.34) { c.fillStyle = coral[Math.floor(mpHash(x, y, 22) * 4)]; c.fillRect(x, y, 1, 1); if (mpHash(x, y, 23) < 0.4) c.fillRect(x, y - 1, 1, 1); } }
  const wk = [L.wreck[0] * w, L.wreck[1] * h]; for (let n = 0; n < 26; n++) { const a = rnd() * 6.283, r = 10 + rnd() * 22, x = Math.round(wk[0] + Math.cos(a) * r * 1.3), y = Math.round(wk[1] + Math.sin(a) * r * 0.8);
    if (x < 3 || y < 3 || x >= w - 3 || y >= h - 3 || !isWater[y * w + x] || nearStop(x, y, 9)) continue; c.fillStyle = n % 3 ? "#8a8aa4" : coral[n % 4]; c.fillRect(x, y, 2, 1); c.fillRect(x, y - 1, 1, 1); }
  // mountains (Danger Mountain), Skull Rock with its waterfall, the crystal caves
  L.mount.forEach((m, i) => mpMountain(c, Math.round(m[0] * w), Math.round(m[1] * h), m[3], m[2] / 2 + 6, 30 + i));
  { const rx = Math.round(L.rock[0] * w), ry = Math.round(L.rock[1] * h), sc = 1.5;
    const inside = (X, Y) => { const a = X / sc, b = Y / sc; return ((a * a) / 144 + ((b + 2) * (b + 2)) / 100 <= 1 && b <= 4) || (b > 3 && b <= 11 && Math.abs(a) <= 7); };
    for (let y = -19; y <= 18; y++) for (let x = -19; x <= 19; x++) { if (!inside(x, y)) continue; const edge = !inside(x + 1, y) || !inside(x - 1, y) || !inside(x, y + 1) || !inside(x, y - 1);
      c.fillStyle = edge ? MC.ink : (x + y < -7 ? "#c4c4d8" : x + y > 9 ? "#7a7a94" : "#a0a0b8"); c.fillRect(rx + x, ry + y, 1, 1); if (!edge && mpHash(x, y, 31) < 0.07) { c.fillStyle = "#8a8aa4"; c.fillRect(rx + x, ry + y, 1, 1); } }
    c.fillStyle = MC.ink; [[-10, -6], [9, -6]].forEach(([ex, ey]) => { c.fillRect(rx + ex - 3, ry + ey - 3, 7, 8); c.fillRect(rx + ex - 2, ry + ey - 4, 5, 10); });
    c.fillStyle = "#f8c83a"; c.fillRect(rx - 9, ry - 6, 1, 1); c.fillRect(rx + 10, ry - 6, 1, 1);   // a friendly gleam in each eye
    c.fillStyle = MC.ink; c.fillRect(rx - 2, ry + 3, 5, 4); c.fillRect(rx - 1, ry + 2, 3, 1);
    c.fillStyle = MC.ink; c.fillRect(rx - 10, ry + 8, 21, 1); c.fillRect(rx - 10, ry + 16, 21, 1);
    for (let t = -8; t <= 8; t += 3) { c.fillStyle = "#f8f0dc"; c.fillRect(rx + t, ry + 9, 2, 7); c.fillStyle = MC.ink; c.fillRect(rx + t + 2, ry + 9, 1, 7); }
    // the waterfall pouring from the skull's brow down the hillside
    for (let y = 0; y < 30; y++) { const x = rx - 23 + Math.round(Math.sin(y * 0.4)); c.fillStyle = y % 4 === 0 ? "#ffffff" : "#59c5ec"; c.fillRect(x, ry - 8 + y, 3, 1); c.fillStyle = "#2f8fd8"; c.fillRect(x + 3, ry - 8 + y, 1, 1); }
    c.fillStyle = "#d8f8f8"; c.fillRect(rx - 27, ry + 22, 11, 1); c.fillRect(rx - 25, ry + 23, 7, 1); }
  { const cx = Math.round(L.cave[0] * w), cy = Math.round(L.cave[1] * h);
    for (let y = -7; y <= 4; y++) for (let x = -12; x <= 12; x++) { if ((x * x) / 144 + (y * y) / 49 > 1 || y > 3) continue; const edge = (x * x) / 144 + (y * y) / 49 > 0.78; c.fillStyle = edge ? MC.ink : (x + y < -3 ? "#a0a0b8" : "#7a7a94"); c.fillRect(cx + x, cy + y, 1, 1); }
    c.fillStyle = "#1a1030"; c.fillRect(cx - 4, cy - 2, 8, 6); c.fillRect(cx - 3, cy - 3, 6, 1);
    [[-9, 2, "#f06ac8", 5], [-6, 3, "#58f0f0", 4], [6, 3, "#58f0f0", 5], [9, 2, "#f06ac8", 4], [0, -5, "#c8a0ff", 3]].forEach(([dx, dy, col, hh]) => { for (let k = 0; k < hh; k++) { c.fillStyle = col; c.fillRect(cx + dx, cy + dy - k, k < hh - 2 ? 2 : 1, 1); } c.fillStyle = "#ffffff"; c.fillRect(cx + dx, cy + dy - hh + 1, 1, 1); }); }
  // trees and palms (kept clear of the stops and the sprites)
  const clear = (x, y, r) => !nearStop(x, y, r) && Math.hypot(x - L.rock[0] * w, y - L.rock[1] * h) > 22 && Math.hypot(x - L.cave[0] * w, y - L.cave[1] * h) > 18 && !L.mount.some(m => Math.hypot(x - m[0] * w, (y - m[1] * h) * 0.6) < m[2] * 0.7);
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
  // the wreck (the Black Factor's broken stern on the reef) with a torn sail
  { const wx = Math.round(L.wreck[0] * w), wy = Math.round(L.wreck[1] * h);
    for (let r = 0; r < 9; r++) for (let x = 0; x < 30 - r; x++) { const X = wx - 15 + x + Math.round(r * 0.6), Y = wy + r - Math.round(x * 0.22); c.fillStyle = (x === 0 || x === 29 - r || r === 8 || r === 0) ? MC.ink : (r === 2 ? "#c08850" : (r % 3 === 0 ? "#6a3e1e" : "#8a5a2b")); c.fillRect(X, Y, 1, 1); }
    mpLine(c, wx - 4, wy - 2, wx + 3, wy - 19, MC.ink, 4); mpLine(c, wx - 4, wy - 2, wx + 3, wy - 19, "#e0b070", 2);
    for (let y = 0; y < 11; y++) { c.fillStyle = MC.ink; c.fillRect(wx + 4, wy - 18 + y, Math.max(2, 9 - (y >> 1)) + (y % 2) + 2, 1); c.fillStyle = y % 3 === 2 ? "#b8b0a0" : "#ece4cc"; c.fillRect(wx + 5, wy - 18 + y, Math.max(2, 9 - (y >> 1)) + (y % 2), 1); }
    mpLine(c, wx + 3, wy - 19, wx + 3, wy - 29, "#e0b070", 1); K.jollyRoger(c, wx + 4, wy - 32, 1, null, true);
    for (let x = -18; x < 20; x += 3) { c.fillStyle = MC.foam; c.fillRect(wx + x, wy + 10 - Math.round(x * 0.22), 2, 1); } }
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
let MAP_REX = null;
function mapRexSprite() {   // a small 8-bit pixel Rex, the player marker
  if (MAP_REX) return MAP_REX; const K = ArcadeKit, cv = document.createElement("canvas"); cv.width = 16; cv.height = 22; const c = cv.getContext("2d");
  K.paintRex(c, K.SPR.stand, 3, 5, false); const d = c.getImageData(0, 0, 16, 22).data; let x0 = 16, x1 = 0, y0 = 22, y1 = 0;
  for (let y = 0; y < 22; y++) for (let x = 0; x < 16; x++) if (d[(y * 16 + x) * 4 + 3]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1, big = document.createElement("canvas"); big.width = bw * 5; big.height = bh * 5; const b = big.getContext("2d"); b.imageSmoothingEnabled = false; b.drawImage(cv, x0, y0, bw, bh, 0, 0, bw * 5, bh * 5);
  return (MAP_REX = { url: big.toDataURL("image/png"), w: bw * 5, h: bh * 5 });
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
function mapSvg(opIdx, stopNow, rexFrom) {
  const wide = innerWidth >= innerHeight, Ly = mapLayout(wide), W = Ly.w * MAP_U, H = Ly.h * MAP_U, P = Ly.px.map(p => [p[0] * MAP_U, p[1] * MAP_U]), u = MAP_U, R = 8 * u;
  let s = '<svg class="mapsvg" viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="xMidYMid meet" shape-rendering="crispEdges" aria-label="Journey map">' +
    '<image href="' + mapPixelArt(wide) + '" width="' + W + '" height="' + H + '" style="image-rendering:pixelated"/>';
  // the route: pixel dots from stop to stop (gold once walked)
  mpTrail(P).forEach(([x, y, leg]) => { const done = leg < stopNow; s += '<rect x="' + (x - 8) + '" y="' + (y - 8) + '" width="16" height="16" fill="' + MC.ink + '"/><rect x="' + (x - 4) + '" y="' + (y - 4) + '" width="8" height="8" fill="' + (done ? MC.gold : "#fcfcfc") + '"/>'; });
  // labels: place each plaque beside its stop where it doesn't collide with a badge, another plaque or the map edge
  const wrap = t => { const words = t.split(" "), lines = []; let cur = ""; words.forEach(wd => { if ((cur + " " + wd).trim().length > 14 && cur) { lines.push(cur); cur = wd; } else cur = (cur + " " + wd).trim(); }); lines.push(cur); return lines; };
  const FS = 16, LH = 24, placed = [], marker = Math.min(stopNow, mpE.END_STOP), rexBox = (() => { const q = P[marker - 1], rs = mapRexSprite(); return [q[0] - rs.w / 2 - 8, q[1] - R - rs.h - 36, q[0] + rs.w / 2 + 8, q[1] - R + 4]; })();
  const hit = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
  const badges = P.map(q => [q[0] - R - 6, q[1] - R - 6, q[0] + R + 6, q[1] + R + 6]);
  const L2 = {}; MAP_LEG.forEach((t, i) => {
    const n = i + 1, q = P[i], lines = wrap(t), tw = Math.max(...lines.map(l => l.length)) * FS + 24, th = lines.length * LH + 8, pref = (wide ? MAP_LAYOUT.wide : MAP_LAYOUT.tall).pref[i];
    const spot = ch => { const g = 10; return ch === "b" ? [q[0] - tw / 2, q[1] + R + g] : ch === "t" ? [q[0] - tw / 2, q[1] - R - g - th] : ch === "r" ? [q[0] + R + g, q[1] - th / 2] : [q[0] - R - g - tw, q[1] - th / 2]; };
    const tries = []; for (const ch of pref + "btrl") tries.push(spot(ch));
    for (const rr of [24, 64, 110]) for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, cs = Math.cos(a), sn = Math.sin(a); tries.push([q[0] + cs * (R + rr + tw / 2 * Math.abs(cs)) - tw / 2, q[1] + sn * (R + rr * 0.6 + th / 2 * Math.abs(sn)) - th / 2]); }
    let best = null; for (const [tx, ty] of tries) { const x = Math.round(tx / u) * u, y = Math.round(ty / u) * u, box = [x, y, x + tw, y + th];
      if (box[0] < 14 || box[1] < 14 || box[2] > W - 14 || box[3] > H - 14) continue; if (badges.some((b, k) => k !== i && hit(box, b)) || hit(box, badges[i]) || placed.some(b => hit(box, b)) || hit(box, rexBox)) continue;
      best = { x, y, box }; break; }
    if (!best) { const [x, y] = spot(pref[0]); best = { x: Math.max(14, Math.min(W - 14 - tw, Math.round(x / u) * u)), y: Math.max(14, Math.min(H - 14 - th, Math.round(y / u) * u)) }; best.box = [best.x, best.y, best.x + tw, best.y + th]; }
    placed.push(best.box); L2[n] = { x: best.x, y: best.y, tw, th, lines };
  });
  // stops
  P.forEach((p, i) => {
    const n = i + 1, end = n === mpE.END_STOP, passed = n < stopNow, cur = n === stopNow, fill = passed ? "#3fb04c" : cur || end ? MC.gold : "#f0e8d0";
    s += '<g class="stop' + (passed ? " passed" : "") + (cur ? " cur" : "") + '" data-stop="' + n + '" transform="translate(' + p[0] + " " + p[1] + ')"><path class="hit" d="' + mpDisc(12) + '" fill="#000" fill-opacity="0"/>';
    if (cur) s += '<path class="ring" d="' + mpDisc(10) + '" fill="' + MC.gold + '" opacity=".55"/>';
    s += '<path d="' + mpDisc(8) + '" fill="' + MC.ink + '"/><path d="' + mpDisc(6) + '" fill="' + fill + '"/><rect x="-16" y="-20" width="8" height="4" fill="#fff" opacity=".7"/><rect x="-20" y="-16" width="4" height="8" fill="#fff" opacity=".7"/>';
    if (end) {
      s += '<g fill="#cfd6dd" stroke="' + MC.ink + '" stroke-width="2">' + [[-12, -12], [-8, -8], [-4, -4], [0, 0], [4, 4], [8, 8]].map(([x, y]) => '<rect x="' + x + '" y="' + y + '" width="8" height="8"/><rect x="' + (-x - 8) + '" y="' + y + '" width="8" height="8"/>').join("") + "</g>" +
        '<rect x="-16" y="8" width="8" height="4" fill="#8a5a2b"/><rect x="8" y="8" width="8" height="4" fill="#8a5a2b"/>';
    } else if (passed) s += '<g fill="#fff" transform="translate(0 -4)">' + [[-12, 0], [-8, 4], [-4, 8], [0, 4], [4, 0], [8, -4], [12, -8]].map(([x, y]) => '<rect x="' + x + '" y="' + y + '" width="8" height="8"/>').join("") + "</g>";
    else s += '<text y="' + (n > 9 ? 8 : 12) + '" text-anchor="middle" class="snum" fill="' + MC.ink + '" style="font-size:' + (n > 9 ? 16 : 24) + 'px">' + n + "</text>";
    if (n >= mpE.FORM_B_FROM && !end) s += '<g transform="translate(24 -24)"><path d="' + mpDisc(4) + '" fill="' + MC.ink + '"/><path d="' + mpDisc(3) + '" fill="#e0782a"/><text y="6" text-anchor="middle" class="sq">?</text></g>';
    const lb = L2[n];
    if (lb) { const x0 = lb.x - p[0], y0 = lb.y - p[1], w0 = lb.tw, h0 = lb.th, bg = cur ? MC.gold : MC.cream;
      s += '<g class="slp"><rect x="' + (x0 + 4) + '" y="' + y0 + '" width="' + (w0 - 8) + '" height="' + h0 + '" fill="' + MC.ink + '"/><rect x="' + x0 + '" y="' + (y0 + 4) + '" width="' + w0 + '" height="' + (h0 - 8) + '" fill="' + MC.ink + '"/>' +
        '<rect x="' + (x0 + 8) + '" y="' + (y0 + 4) + '" width="' + (w0 - 16) + '" height="' + (h0 - 8) + '" fill="' + bg + '"/><rect x="' + (x0 + 4) + '" y="' + (y0 + 8) + '" width="' + (w0 - 8) + '" height="' + (h0 - 16) + '" fill="' + bg + '"/></g>' +
        '<text class="slbl' + (passed ? " done" : "") + '" x="' + (x0 + w0 / 2) + '" y="' + (y0 + 8 + 16 + 0) + '" text-anchor="middle">' + lb.lines.map((l, k) => '<tspan x="' + (x0 + w0 / 2) + '" dy="' + (k ? LH : 0) + '">' + mpEsc(l) + "</tspan>").join("") + "</text>"; }
    s += "</g>";
  });
  // Rex marker: a small pixel Rex hopping along the route (never a photo)
  const at = P[Math.min(stopNow, mpE.END_STOP) - 1], from = rexFrom ? P[rexFrom - 1] : at, rs = mapRexSprite();
  s += '<g id="rexm" style="transform:translate(' + from[0] + "px," + from[1] + 'px)" data-to="' + at[0] + "," + at[1] + '"><g class="rexbob" transform="translate(' + (-rs.w / 2) + " " + (-R - rs.h - 24) + ')">' +
    '<image href="' + rs.url + '" width="' + rs.w + '" height="' + rs.h + '" style="image-rendering:pixelated"/></g>' +
    '<g transform="translate(0 ' + (-R - 20) + ')" fill="' + MC.gold + '" stroke="' + MC.ink + '" stroke-width="4" paint-order="stroke"><rect x="-12" y="-4" width="24" height="4"/><rect x="-8" y="0" width="16" height="4"/><rect x="-4" y="4" width="8" height="4"/></g></g>';
  return s + "</svg>";
}
