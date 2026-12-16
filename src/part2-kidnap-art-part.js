/* ===== PART 2 kidnapping cutscene (Joe t548u, 2026-12-14): 8-bit village and harbor, Bart's ship, mean pirate sidekicks with a real walk cycle,
   Barnacle Bart on deck, young Reginald running in. Everything is drawn in code (no images); animation is driven by (line index, ticks since that line began). ===== */
const P2K = (() => {
  const K = ArcadeKit, S = K.SPR;
  const R = (b, x, y, w, h, c) => { b.fillStyle = c; b.fillRect(Math.round(x), Math.round(y), w, h); };
  const clamp = (v, a, z) => Math.max(a, Math.min(z, v)), lerp = (a, z, k) => a + (z - a) * clamp(k, 0, 1);
  const ease = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
  function line(b, x0, y0, x1, y1, c) { x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1); const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy; b.fillStyle = c;
    for (let n = 0; n < 400; n++) { b.fillRect(x0, y0, 1, 1); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } } }
  function thick(b, x0, y0, x1, y1, c, w) { for (let i = 0; i < w; i++) line(b, x0 + i, y0, x1 + i, y1, c); }
  const mk = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
  const rnd = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const mirror = rows => rows.map(r => r.split("").reverse().join(""));
  function disc(b, cx, cy, r, c) { for (let y = -r; y <= r; y++) { const w = Math.floor(Math.sqrt(r * r - y * y + 0.5)); R(b, cx - w, cy + y, w * 2 + 1, 1, c); } }

  /* ---------- the village (static layer cached, little animated bits on top) ---------- */
  function cottage(b, x, base, w, h, rh, wall, roof, roofD, o) {
    o = o || {};
    R(b, x, base - h, w, h, wall); R(b, x, base - 6, w, 6, "#8d8d94");
    for (let i = 0; i < w; i += 5) R(b, x + i + (i % 10 ? 1 : 0), base - 5 + ((i / 5) & 1) * 2, 3, 2, "#a8a8b0");
    R(b, x, base - h, w, 2, "#5a3a1e"); R(b, x, base - 7, w, 1, "#5a3a1e"); R(b, x, base - h, 2, h - 6, "#5a3a1e"); R(b, x + w - 2, base - h, 2, h - 6, "#5a3a1e");
    R(b, x + (w >> 1) - 1, base - h, 2, h - 6, "#5a3a1e"); line(b, x + 2, base - h + 2, x + (w >> 1) - 1, base - 8, "#5a3a1e"); line(b, x + w - 3, base - h + 2, x + (w >> 1) + 1, base - 8, "#5a3a1e");
    const cx = x + w / 2;
    for (let i = 0; i < rh; i++) {   // stepped roof with shingle rows
      const half = Math.round((w / 2 + 5) * (i + 1) / rh), y = base - h - rh + i;
      R(b, cx - half, y, half * 2, 1, i % 3 === 2 ? roofD : roof);
      for (let k = -half + (i & 1) * 3; k < half; k += 6) R(b, cx + k, y, 1, 1, roofD);
      R(b, cx - half, y, 1, 1, "#4a2c14"); R(b, cx + half - 1, y, 1, 1, "#4a2c14");
    }
    R(b, cx - (w / 2 + 5), base - h - 1, w + 10, 2, "#4a2c14");
    if (o.chimney) { const c = x + o.chimney; R(b, c, base - h - rh - 6, 7, 12, "#9a6a58"); R(b, c - 1, base - h - rh - 7, 9, 2, "#6a4a3a"); for (let k = 0; k < 4; k++) R(b, c + 1, base - h - rh - 3 + k * 3, 2, 1, "#7a5444"); }
    (o.win || []).forEach(wx => { const X = x + wx, Y = base - h + 6; R(b, X - 1, Y - 1, 12, 12, "#4a2c14"); R(b, X, Y, 10, 10, "#a8d8f0"); R(b, X + 4, Y, 2, 10, "#4a2c14"); R(b, X, Y + 4, 10, 2, "#4a2c14"); R(b, X + 1, Y + 1, 2, 2, "#e8f6ff");
      R(b, X - 4, Y - 1, 3, 12, o.shut || "#2f6f9a"); R(b, X + 11, Y - 1, 3, 12, o.shut || "#2f6f9a"); R(b, X - 2, Y + 11, 14, 3, "#6a4220"); for (let k = 0; k < 5; k++) R(b, X - 1 + k * 3, Y + 9 + (k & 1), 2, 2, ["#e74c3c", "#ffd23f", "#ff7eb6", "#fff", "#e74c3c"][k]); });
    if (o.door != null) { const X = x + o.door, Y = base - 17; R(b, X - 1, Y - 1, 12, 18, "#4a2c14"); R(b, X, Y, 10, 17, "#8a5a2b"); R(b, X + 1, Y - 2, 8, 2, "#8a5a2b"); R(b, X + 4, Y, 1, 17, "#6a4220"); R(b, X + 7, Y + 9, 2, 2, "#f3c65a"); R(b, X - 2, base - 1, 14, 2, "#a8a8b0"); }
  }
  function tree(b, x, base, r) { R(b, x - 3, base - 22, 6, 22, "#6b4222"); R(b, x - 3, base - 22, 2, 22, "#8a5a2b"); R(b, x - 6, base - 2, 12, 2, "#6b4222");
    [[0, -34, r], [-9, -26, r - 3], [9, -27, r - 3], [0, -24, r - 2]].forEach(([dx, dy, rr]) => disc(b, x + dx, base + dy, rr, "#2f7a3a")); [[-3, -38, r - 5], [-9, -29, r - 7], [7, -30, r - 7]].forEach(([dx, dy, rr]) => disc(b, x + dx, base + dy, rr, "#4aa24a"));
    for (let i = 0; i < 9; i++) R(b, x - 14 + rnd(i + x) * 28, base - 44 + rnd(i * 3 + x) * 26, 2, 2, "#e8503a"); }
  function well(b, x, base) { R(b, x - 11, base - 14, 22, 14, "#8d8d94"); for (let r = 0; r < 3; r++) for (let i = 0; i < 22; i += 6) R(b, x - 11 + i + (r & 1) * 3, base - 14 + r * 5, 5, 4, r & 1 ? "#a8a8b0" : "#9a9aa2"); R(b, x - 11, base - 15, 22, 2, "#6a6a72"); R(b, x - 8, base - 14, 16, 3, "#1a3a5a");
    R(b, x - 12, base - 34, 3, 20, "#6b4222"); R(b, x + 9, base - 34, 3, 20, "#6b4222"); R(b, x - 14, base - 36, 28, 2, "#6b4222");
    for (let i = 0; i < 8; i++) { const hw = 14 - i * 1.5; R(b, x - hw, base - 38 - i, hw * 2, 1, i % 2 ? "#b5483a" : "#c9573f"); }
    R(b, x - 1, base - 34, 2, 14, "#c8b48a"); R(b, x - 3, base - 22, 6, 6, "#8a5a2b"); R(b, x - 3, base - 22, 6, 1, "#c8b48a"); }
  function stall(b, x, base, w) { R(b, x, base - 12, w, 12, "#8a5a2b"); R(b, x, base - 12, w, 2, "#a8743a"); for (let i = 3; i < w; i += 8) R(b, x + i, base - 10, 1, 10, "#6a4220");
    R(b, x + 1, base - 34, 3, 22, "#6b4222"); R(b, x + w - 4, base - 34, 3, 22, "#6b4222");
    for (let i = 0; i < w + 4; i += 6) { R(b, x - 2 + i, base - 38, 6, 7, (i / 6) & 1 ? "#f4f0e8" : "#d94a3a"); R(b, x - 2 + i, base - 31, 6, 2, (i / 6) & 1 ? "#f4f0e8" : "#d94a3a"); }
    for (let i = 0; i < 6; i++) { R(b, x + 4 + i * 5, base - 16, 4, 4, ["#e8503a", "#ffd23f", "#e8503a", "#7acb4a", "#e8503a", "#ffd23f"][i]); R(b, x + 5 + i * 5, base - 17, 1, 1, "#4a2c14"); }
    R(b, x + w - 14, base - 9, 12, 9, "#6b4222"); R(b, x + w - 14, base - 9, 12, 1, "#a8743a"); }
  function barrel(b, x, base) { R(b, x, base - 11, 9, 11, "#8a5a2b"); R(b, x + 1, base - 12, 7, 1, "#8a5a2b"); R(b, x, base - 9, 9, 1, "#3a2a1a"); R(b, x, base - 3, 9, 1, "#3a2a1a"); R(b, x + 2, base - 11, 1, 11, "#a8743a"); }
  let VBG = null;
  function villageBG() {
    if (VBG) return VBG; const c = mk(256, 144), b = c.getContext("2d");
    ["#5fb4ee", "#6cc0f0", "#7ccaf2", "#8cd2f2", "#a0dcf2", "#b6e6f0", "#cdeeee", "#e0f2e6", "#f0f4dc"].forEach((col, i) => R(b, 0, i * 9, 256, 10, col));
    disc(b, 216, 22, 9, "#fff3a8"); disc(b, 216, 22, 7, "#ffe36a");
    for (let x = 0; x < 256; x++) R(b, x, 66 + Math.round(Math.sin(x / 22) * 4 + Math.sin(x / 9) * 1.5), 1, 30, "#7fbf8a");   // far hills
    R(b, 192, 70, 64, 22, "#3a86c4"); R(b, 192, 70, 64, 2, "#6cb4e4"); for (let i = 0; i < 9; i++) R(b, 196 + i * 7, 76 + (i % 3) * 4, 4, 1, "#9fd3f0");   // the bay
        for (let x = 0; x < 256; x++) R(b, x, 84 + Math.round(Math.sin(x / 17 + 1) * 3), 1, 60, "#5aae48");
    for (let i = 0; i < 160; i++) { const x = rnd(i) * 256, y = 86 + rnd(i + 99) * 56; R(b, x, y, 1, 2, "#4a9a3c"); R(b, x + 1, y + 1, 1, 1, "#74c45c"); }
    // the dirt road (full width) and the path that climbs to the docks
    R(b, 0, 108, 256, 20, "#c8a870"); R(b, 0, 108, 256, 1, "#a8884e"); R(b, 0, 127, 256, 1, "#a8884e");
    for (let i = 0; i < 70; i++) R(b, rnd(i + 5) * 256, 110 + rnd(i + 41) * 16, 2, 1, i & 1 ? "#b8985e" : "#dcc08a");
    for (let y = 86; y < 108; y++) { const cx = 234 - (y - 86) * 1.0, hw = 3 + (y - 86) * 0.45; R(b, cx - hw, y, hw * 2, 1, "#c8a870"); R(b, cx - hw, y, 1, 1, "#a8884e"); R(b, cx + hw - 1, y, 1, 1, "#a8884e"); }
    tree(b, 74, 100, 12);
    cottage(b, 6, 100, 52, 28, 22, "#efe2c0", "#c9a247", "#a8822f", { win: [8, 30], door: null, shut: "#2f6f9a", chimney: 40 }); 
    stall(b, 92, 104, 44); barrel(b, 138, 106);
    well(b, 150, 108);
    cottage(b, 178, 100, 50, 30, 22, "#f1d9a8", "#b5483a", "#8e3328", { win: [6, 34], shut: "#3a8a4a", chimney: 36 });
    R(b, 196, 85, 10, 15, "#4a2c14"); R(b, 197, 86, 8, 14, "#8a5a2b"); R(b, 200, 86, 1, 14, "#6a4220"); R(b, 203, 93, 2, 2, "#f3c65a");
    // the door of the left cottage
    R(b, 26, 83, 12, 18, "#4a2c14"); R(b, 27, 84, 10, 17, "#8a5a2b"); R(b, 28, 82, 8, 2, "#8a5a2b"); R(b, 31, 84, 1, 17, "#6a4220"); R(b, 34, 92, 2, 2, "#f3c65a");
    // a signpost to the docks
    R(b, 240, 96, 2, 24, "#6b4222"); R(b, 223, 98, 32, 9, "#a8743a"); R(b, 223, 98, 32, 1, "#c89a5a"); R(b, 253, 99, 1, 7, "#a8743a"); b.font = K.fontS; b.fillStyle = "#2a1a0a"; b.textAlign = "left"; b.fillText("DOCKS", 225, 105);
    // foreground: grass strip, picket fence, flowers
    R(b, 0, 128, 256, 16, "#4aa24a"); for (let i = 0; i < 90; i++) { const x = rnd(i + 7) * 256, y = 130 + rnd(i + 3) * 13; R(b, x, y, 1, 2, "#2f7a3a"); }
    for (let x = 4; x < 256; x += 9) { R(b, x, 128, 5, 12, "#f4f0e8"); R(b, x + 4, 128, 1, 12, "#c8c0a8"); R(b, x, 128, 5, 1, "#fff"); }
    R(b, 0, 131, 256, 2, "#e4dcc4"); R(b, 0, 137, 256, 2, "#e4dcc4");
    for (let i = 0; i < 26; i++) { const x = rnd(i + 21) * 250, y = 140 + rnd(i + 8) * 3; R(b, x, y, 2, 2, ["#ff7eb6", "#ffd23f", "#fff", "#e74c3c"][i & 3]); }
    return VBG = c;
  }
  function cloud(b, x, y, s) { R(b, x + 4 * s, y, 12 * s, 3 * s, "#fff"); R(b, x, y + 3 * s, 22 * s, 3 * s, "#fff"); R(b, x + 2 * s, y + 6 * s, 18 * s, s, "#dcecf4"); }

  /* ---------- the characters ---------- */
  const PIR_TOP = ["...rrrrrr...", "..rrrrrrrr..", "rrrRRrrrrrr.", "..SDDSSDDS..", "..SSESSESS..", "..SSSnnSSS..", "..BBBBBBBB..", "...BmmWmB...", "....BBBB....",
    "..vvWsWsvv..", "..vvsWsWvv..", "..vvWsWsvv..", "..vvsWsWvv..", "..bbbYYbbb.."];
  const PIR_LEGS = [
    ["..pppppppp..", ".ppp....ppp.", "ppp......ppp", "pp........pp", "OOO.....OOOO"],
    ["..pppppppp..", "...ppp.ppp..", "...ppp..pp..", "...ppp..OO..", "...OOO......"],
    ["..pppppppp..", ".ppp....ppp.", "ppp......ppp", "pp........pp", "OOOO.....OOO"],
    ["..pppppppp..", "..ppp.ppp...", "..pp..ppp...", "..OO..ppp...", "......OOO..."],
    ["..pppppppp..", "...ppp.ppp..", "...ppp.ppp..", "...ppp.ppp..", "...OOO.OOO.."]];
  PIR_LEGS[0] = ["..pppppppp..", ".ppp....ppp.", "ppp......ppp", "pp........pp", "OOO......OOO"]; PIR_LEGS[2] = ["..pppppppp..", ".ppp....ppp.", "ppp......ppp", "pp........pp", "OOO......OOO"];
  const PIR_PAL = { r: "#c0392b", R: "#f4f0e8", S: "#d99a62", D: "#2a1a0e", E: "#101010", k: "#101010", n: "#b07040", B: "#7a4a32", m: "#5a1a14", W: "#f4f0e8", v: "#5a3a22", s: "#2c3e6b", b: "#2a1a10", Y: "#f3c65a", p: "#3a3848", O: "#1c1410", t: "#2a7a9a", x: "#e8a0a0", c: "#c8c8d0", h: "#8a6a3a" };
  const PIRATES = {
    one: { band: "#c0392b", stripe: "#2c3e6b", patch: true, beard: false, scar: true, tat: true },     // the lead: eyepatch, scar, anchor tattoo, cutlass
    two: { band: "#2c5a9a", stripe: "#a8322a", patch: false, beard: true, ear: true, tat: true },     // big black beard, gold earring
    three: { band: "#3a8a4a", stripe: "#3a3a3a", patch: false, beard: false, tooth: true, tat: true } // missing tooth, skull tattoo
  };
  // x, y = feet centre. o = { who, f (0-3 walk, 4 stand), arms: "swing"|"carryR"|"carryL"|"cut"|"idle"|"up"|"fist", t }
  function pirate(b, x, y, flip, o) {
    const w = o.who, pal = Object.assign({}, PIR_PAL, { r: w.band, s: w.stripe });
    if (w.beard) { pal.B = "#161012"; pal.S = "#d99a62"; }
    let top = PIR_TOP.slice(); const set = (r, c, ch) => { top[r] = top[r].slice(0, c) + ch + top[r].slice(c + 1); };
    if (w.patch) { top[4] = "..SkkkSESS.."; set(3, 2, "k"); set(3, 3, "k"); }
    if (w.beard) { top[6] = "..BBBBBBBB.."; top[7] = "..BBmmmBBB.."; top[8] = "...BBBBBB..."; top[5] = "..SSSnnSSS.."; set(5, 2, "B"); set(5, 9, "B"); }
    if (w.ear) set(5, 1, "Y"); if (w.scar) { set(4, 9, "x"); set(5, 9, "x"); }
    if (w.tooth) top[7] = "...BmmmmB...";
    const f = o.f == null ? 4 : o.f, legs = PIR_LEGS[f] || PIR_LEGS[4], X = Math.round(x) - 6, Y = Math.round(y) - 19, rows = top.concat(legs);
    // the hero painter reaches into PAL by char: give it our palette
    K.spr(b, rows, X, Y, flip, pal);
    const P = (lx, ly, ww, hh, col) => R(b, flip ? X + 12 - lx - ww : X + lx, Y + ly, ww, hh, col);
    const sl = w.stripe, sk = "#d99a62";
    const armDown = (side, dy, dx) => { const lx = side < 0 ? 0 + dx : 10 + dx; P(lx, 9 + dy, 2, 2, "#f4f0e8"); P(lx, 11 + dy, 2, 1, sl); P(lx, 12 + dy, 2, 3, sk); if (w.tat) P(lx, 13 + dy, 1, 1, "#2a7a9a"); P(lx, 15 + dy, 2, 1, sk); };
    const arm = o.arms || "swing", sw = f === 0 ? 1 : f === 2 ? -1 : 0;
    if (arm === "swing") { armDown(-1, sw < 0 ? -1 : sw > 0 ? 1 : 0, sw * -1); armDown(1, sw > 0 ? -1 : sw < 0 ? 1 : 0, sw); }
    else if (arm === "idle") { armDown(-1, 0, 0); armDown(1, 0, 0); }
    else if (arm === "carryR") { armDown(-1, 0, 0); P(10, 10, 2, 2, "#f4f0e8"); P(12, 10, 4, 2, sk); if (w.tat) P(13, 10, 1, 1, "#2a7a9a"); P(16, 9, 2, 3, sk); }
    else if (arm === "carryL") { armDown(1, 0, 0); P(0, 10, 2, 2, "#f4f0e8"); P(-4, 10, 4, 2, sk); if (w.tat) P(-3, 10, 1, 1, "#2a7a9a"); P(-6, 9, 2, 3, sk); }
    else if (arm === "up") { armDown(-1, 0, 0); P(10, 5, 2, 2, sk); P(10, 7, 2, 2, "#f4f0e8"); P(11, 9, 1, 1, sl); P(10, 3, 3, 3, sk); }
    else if (arm === "fist") { armDown(-1, 0, 0); P(10, 7, 2, 2, "#f4f0e8"); P(11, 5, 3, 3, sk); P(12, 3, 3, 3, sk); }
    if (arm === "cut" || arm === "swing" && o.cut) {   // cutlass in the right hand: swings between two angles
      if (arm === "cut") armDown(-1, 0, 0);
      const up = ((o.t >> 4) & 1), hx = 10, hy = 8 - up; P(hx, 9 - up, 2, 2, "#f4f0e8"); P(hx, 7 - up, 2, 2, sk); P(hx - 1, 6 - up, 4, 1, "#f3c65a");
      for (let i = 0; i < 11; i++) P(hx + 1 + i * (up ? 0.6 : 0.9) | 0, 5 - up - i, 1, 1, i > 8 ? "#ffffff" : "#d8dce8");
      for (let i = 0; i < 11; i++) P((hx + 2 + i * (up ? 0.6 : 0.9)) | 0, 5 - up - i, 1, 1, "#9aa0b4");
    }
    if (w.tat && (arm === "idle" || arm === "swing")) {}
    // a little skull tattoo on the chest of the third pirate shows through the open vest
    if (w.tooth) P(5, 10, 2, 2, "#f4f0e8");
  }
  // Bart (Joe t557u): tall, skinny and mean in a long black captain's coat with silver trim, a black plumed captain's hat, a thin black moustache and a pointed goatee,
  // narrow angry eyes, a silver hook; no parrot. x, y = feet centre, arm: "down"|"hips"|"wave"
  const BART_BIG = ["....PPPTTTT.......", "...PPTTTTTTTT.....", "..PPTTTTTWWTTT....", ".TTTTTTTTTTTTTTT..", "..TYYYYYYYYYYYYT..", "......SSSSSS......", "......DDSSDD......", "......SESSES......", "......SSSnSS......", ".....MMMMMMMM.....", ".....M.SmmS.M.....", ".......SGGS.......", "........GG........", ".....gRRccRRg.....", ".....RRRccRRR.....", ".....RgRccRgR.....", ".....RRRccRRR.....", ".....RgRRRRgR.....", ".....LLLQQLLL.....", ".....RRRRRRRR.....", ".....RRR..RRR.....", "....gRRR..RRRg....", "....RRRN..NRRR....", "....grrN..Nrrg....", "......NN..NN......", ".....OOO..OOO....."];
  const BART_PAL = { T: "#15151c", Y: "#c8ccd8", P: "#3a3a48", W: "#f4f0e8", S: "#e0a870", D: "#101010", E: "#101010", n: "#c08050", M: "#141418", m: "#6a1a14", G: "#141418", R: "#1f1f28", r: "#34343f", g: "#c8ccd8", c: "#efe8d0", L: "#3a2a1a", Q: "#c8ccd8", N: "#2a2a34", O: "#101014", H: "#c8ccd8" };
  function bart(b, x, y, flip, arm, t) {
    const X = Math.round(x) - 9, Y = Math.round(y) - 26; K.spr(b, BART_BIG, X, Y, flip, BART_PAL);
    const P = (lx, ly, ww, hh, col) => R(b, flip ? X + 18 - lx - ww : X + lx, Y + ly, ww, hh, col);
    const coat = "#1f1f28", dark = "#0e0e14", trim = "#c8ccd8", hook = "#c8ccd8";
    P(3, 13, 2, 8, coat); P(3, 13, 2, 1, trim); P(3, 21, 2, 2, "#e0a870");   // left arm (hand)
    if (arm === "wave") {   // hook arm raised and shaking
      const w = (t >> 3) & 1; P(13, 13, 2, 3, coat); P(14, 10 - w, 2, 4, coat); P(15, 7 - w, 2, 3, coat); P(15, 6 - w, 2, 1, trim);
      P(15, 3 - w, 1, 3, hook); P(16, 2 - w, 2, 1, hook); P(18, 3 - w, 1, 2, hook); P(17, 5 - w, 1, 1, hook);
    } else if (arm === "hips") { P(13, 13, 2, 4, coat); P(15, 16, 2, 3, coat); P(13, 18, 3, 2, coat); P(12, 19, 2, 2, hook); P(13, 21, 1, 1, hook); }
    else { P(13, 13, 2, 8, coat); P(13, 13, 2, 1, trim); P(13, 21, 2, 1, hook); P(14, 22, 1, 3, hook); P(13, 25, 2, 1, hook); P(12, 24, 1, 1, hook); }
  }
  // young Reginald running: the hero body with a real 4-frame run cycle (arms pump, legs swap)
  const RUN_LEGS = [["..PPPPPP..", ".PP...PP..", "PP.....PP.", "OO.....OOO"], ["..PPPPPP..", "..PP.PPP..", "..PP..OO..", "..OO......"], ["..PPPPPP..", "..PP...PP.", ".PP.....PP", "OOO.....OO"], ["..PPPPPP..", "..PPP.PP..", "..OO..PP..", "......OO.."]];
  function reginald(b, x, y, flip, f, o) {
    o = o || {}; const A = P2Art, top = S.stand.slice(0, 12).slice(), legs = o.legs || RUN_LEGS[f & 3], X = Math.round(x) - 5, Y = Math.round(y) - 16 - (o.up || 0);
    K.spr(b, top.concat(o.stand ? S.stand.slice(12) : legs), X, Y, flip, A.HERO_PAL); K.spr(b, A.BANDANA, X - 1 + (flip ? -1 : 0), Y - 1, flip, A.BAND_PAL);
    const P = (lx, ly, ww, hh, col) => R(b, flip ? X + 10 - lx - ww : X + lx, Y + ly, ww, hh, col);
    if (o.shout) { P(9, 6, 2, 2, "#f1c27d"); P(10, 4, 2, 3, "#f1c27d"); P(-1, 9, 2, 2, "#f1c27d"); }       // a hand beside the mouth, shouting
    else { const sw = f & 1 ? 0 : (f === 0 ? -1 : 1); P(9, 9 + sw, 2, 2, "#f1c27d"); P(-1, 9 - sw, 2, 2, "#f1c27d"); }
  }
  // Princess carried, or standing on deck
  function carried(b, x, y, t, phase) {    // horizontal across two pirates' hands; head to the left
    b.save(); b.translate(Math.round(x), Math.round(y)); b.rotate(-Math.PI / 2); P2Art.princess(b, 0, 10, ((t >> 4) & 1) === 1, false); b.restore();
  }

  /* ---------- the harbor ---------- */
  const DECK = 88, PIER = 96, WATER = 106;
  let HBG = null, SHIPC = null;
  function harborBG() {
    if (HBG) return HBG; const c = mk(256, 144), b = c.getContext("2d");
    ["#4aa8ec", "#5cb4ee", "#6cc0f0", "#7ccaf2", "#8ed4f2", "#a4e0f2", "#bde8f0", "#d4f0ee"].forEach((col, i) => R(b, 0, i * 9, 256, 10, col));
    disc(b, 40, 24, 10, "#fff3a8"); disc(b, 40, 24, 8, "#ffe36a");
    R(b, 0, 66, 256, 78, "#2f7ab8");   // sea
    for (let x = 0; x < 80; x++) R(b, x, 56 + Math.round(Math.sin(x / 8) * 2), 1, 12, "#6aa87a");   // headland
    cottage(b, 4, 64, 22, 12, 7, "#efe2c0", "#b5483a", "#8e3328", {}); cottage(b, 30, 62, 20, 11, 6, "#f1d9a8", "#c9a247", "#a8822f", {});
    R(b, 66, 42, 6, 24, "#f4f0e8"); R(b, 66, 46, 6, 3, "#c0392b"); R(b, 66, 53, 6, 3, "#c0392b"); R(b, 65, 40, 8, 3, "#3a3a44"); R(b, 67, 36, 4, 4, "#ffe36a"); R(b, 66, 35, 6, 1, "#b5483a");   // lighthouse
    return HBG = c;
  }
  function drawSea(b, t) {
    for (let i = 0; i < 14; i++) { const x = (i * 41 + t * 0.15 * (1 + i % 3 * 0.3)) % 270 - 10, y = 70 + (i * 17) % 70; R(b, x, y, 8 + i % 3 * 3, 1, "#8ccaf0"); R(b, x + 2, y + 1, 4, 1, "#5a9ad0"); }
  }
  function shipCanvas() {
    if (SHIPC) return SHIPC; const OX = 4, OY = 84, c = mk(150, 124), b = c.getContext("2d"), X = x => x + OX, Y = y => y + OY;
    // sails and masts first
    const sail = (x0, x1, y0, y1, bulge, patchy) => {
      for (let x = x0; x <= x1; x++) { const u = (x - x0) / (x1 - x0), bow = Math.round(Math.sin(u * Math.PI) * bulge), yb = y1 + Math.round(Math.sin(u * Math.PI) * 3);
        R(b, X(x), Y(y0), 1, yb - y0 + 1, (x - x0) % 7 < 3 ? "#efe6c8" : "#dccfa8"); R(b, X(x), Y(y0) + 2, 1, 1, "#c8b88a"); }
      R(b, X(x0), Y(y0), x1 - x0 + 1, 1, "#b8a878"); if (patchy) { R(b, X(x0 + 5), Y(y0 + 8), 8, 7, "#c0392b"); R(b, X(x1 - 14), Y(y0 + 14), 9, 8, "#2f6f9a"); R(b, X(x0 + 6), Y(y0 + 9), 6, 1, "#8a2a20"); } };
    R(b, X(51), Y(-80), 3, 82, "#5a3a1e"); R(b, X(51), Y(-80), 1, 82, "#7a5028"); R(b, X(97), Y(-62), 3, 64, "#5a3a1e"); R(b, X(97), Y(-62), 1, 64, "#7a5028");
    sail(34, 70, -58, -28, 4, true); sail(40, 64, -76, -62, 3, false); sail(83, 113, -55, -31, 3, true);
    R(b, X(31), Y(-60), 43, 2, "#5a3a1e"); R(b, X(38), Y(-78), 29, 2, "#5a3a1e"); R(b, X(81), Y(-57), 35, 2, "#5a3a1e");
    // Jolly Roger painted on the main sail: a grinning skull and crossed bones
    const cx = X(52), cy = Y(-42); line(b, cx - 8, cy - 8, cx + 8, cy + 8, "#1d1d24"); line(b, cx + 8, cy - 8, cx - 8, cy + 8, "#1d1d24"); line(b, cx - 8, cy - 7, cx + 8, cy + 9, "#1d1d24"); line(b, cx + 8, cy - 7, cx - 8, cy + 9, "#1d1d24");
    disc(b, cx, cy - 1, 6, "#1d1d24"); R(b, cx - 3, cy + 4, 7, 4, "#1d1d24"); R(b, cx - 4, cy - 3, 3, 3, "#efe6c8"); R(b, cx + 2, cy - 3, 3, 3, "#efe6c8"); R(b, cx, cy + 1, 1, 2, "#efe6c8"); R(b, cx - 2, cy + 6, 1, 2, "#efe6c8"); R(b, cx + 1, cy + 6, 1, 2, "#efe6c8");
    // rigging
    [[52, -78, 2, -9], [52, -78, 108, -9], [52, -60, 14, -8], [98, -60, 112, -8], [98, -60, 70, -8], [52, -78, 98, -60]].forEach(([a, bb, c2, d]) => line(b, X(a), Y(bb), X(c2), Y(d), "#3a2a1a"));
    for (let i = 1; i < 6; i++) { const yy = -9 - i * 7, xl = 52 - (52 - 14) * ((-9 - yy) / 51), xr = 52 + (14 - 52) * 0; line(b, X(xl), Y(yy), X(xl + 8 + i), Y(yy), "#3a2a1a"); }
    // hull
    for (let y = 0; y < 26; y++) { const xs = Math.floor(y * 0.5) + (y < 3 ? -1 : 0), xe = Math.round(126 - y * 0.95), col = y % 4 === 3 ? "#4a2c14" : (y < 3 ? "#8a5a2b" : "#7a4a28"); R(b, X(xs), Y(y), xe - xs, 1, col);
      for (let k = xs + ((y >> 2) & 1) * 9; k < xe; k += 18) R(b, X(k), Y(y), 1, 1, "#4a2c14"); R(b, X(xs), Y(y), 1, 1, "#2a1a0a"); R(b, X(xe - 1), Y(y), 1, 1, "#2a1a0a"); }
    R(b, X(1), Y(-1), 124, 2, "#a8743a"); R(b, X(1), Y(1), 124, 1, "#4a2c14"); R(b, X(5), Y(7), 112, 2, "#e0b040"); R(b, X(5), Y(9), 110, 1, "#a07820");
    for (let i = 0; i < 4; i++) { const px = 22 + i * 24; R(b, X(px), Y(11), 8, 7, "#1d1d24"); R(b, X(px) - 1, Y(10), 10, 1, "#c8a870"); R(b, X(px + 2), Y(13), 6, 3, "#555a66"); R(b, X(px + 7), Y(13), 2, 3, "#3a3a44"); }
    R(b, X(110), Y(1), 3, 3, "#f4f0e8"); R(b, X(113), Y(2), 2, 3, "#f4f0e8");   // a painted skull on the bow
    // deck rail (far side), lantern
    R(b, X(2), Y(-7), 121, 1, "#a8743a"); for (let k = 2; k < 122; k += 7) R(b, X(k), Y(-7), 2, 8, "#8a5a2b"); R(b, X(2), Y(-1), 121, 1, "#6a4220");
    R(b, X(3), Y(-16), 3, 6, "#ffd23f"); R(b, X(3), Y(-17), 3, 1, "#3a2a1a"); R(b, X(4), Y(-10), 1, 3, "#3a2a1a");
    thick(b, X(120), Y(-3), X(139), Y(-17), "#6a4220", 2); line(b, X(139), Y(-17), X(111), Y(-6), "#3a2a1a");   // bowsprit and stay
    // a treasure chest and a crate on deck
    R(b, X(70), Y(-8), 12, 8, "#6a4220"); R(b, X(70), Y(-8), 12, 3, "#8a5a2b"); R(b, X(70), Y(-6), 12, 1, "#f3c65a"); R(b, X(75), Y(-5), 2, 2, "#f3c65a"); R(b, X(88), Y(-6), 9, 6, "#8a5a2b"); R(b, X(88), Y(-4), 9, 1, "#4a2c14");
    SHIPC = c; SHIPC.ox = OX; SHIPC.oy = OY; return c;
  }
  function flag(b, x, y, t) {   // the Jolly Roger flying from the top of the mast (x, y = pole top)
    for (let i = 0; i < 19; i++) { const dy = Math.round(Math.sin(t / 6 - i / 3) * 1.6 * (i / 19 + 0.2)); R(b, x + i, y + dy, 1, 12, "#14141a"); }
    const dy = Math.round(Math.sin(t / 6 - 2) * 1);
    R(b, x + 5, y + 3 + dy, 5, 4, "#f4f0e8"); R(b, x + 6, y + 6 + dy, 3, 2, "#f4f0e8"); R(b, x + 6, y + 4 + dy, 1, 1, "#14141a"); R(b, x + 8, y + 4 + dy, 1, 1, "#14141a");
    line(b, x + 3, y + 8 + dy, x + 12, y + 2 + dy, "#f4f0e8"); line(b, x + 3, y + 2 + dy, x + 12, y + 8 + dy, "#f4f0e8");
  }
  function drawShip(b, sx, t, bob) {   // sx = the ship's stern x (the deck's left end); returns the deck y
    const c = shipCanvas(), y0 = DECK + bob; b.drawImage(c, Math.round(sx) - c.ox, y0 - c.oy);
    flag(b, Math.round(sx) + 52, y0 - 80, t); return y0;
  }
  function pier(b, t) {
    R(b, 0, PIER, 122, 6, "#8a5a2b"); R(b, 0, PIER, 122, 1, "#b88a4a"); for (let x = 0; x < 122; x += 9) R(b, x, PIER, 1, 6, "#4a2c14"); R(b, 0, PIER + 5, 122, 1, "#4a2c14");
    for (const px of [10, 46, 82, 114]) { R(b, px, PIER + 6, 6, 40, "#5a3a1e"); R(b, px, PIER + 6, 2, 40, "#7a5028"); R(b, px - 1, PIER - 2, 8, 3, "#6a4220"); }
    R(b, 18, PIER - 22, 3, 22, "#4a2c14"); R(b, 14, PIER - 24, 11, 3, "#4a2c14"); R(b, 16, PIER - 21, 7, 8, "#ffd23f"); R(b, 17, PIER - 20, 5, 6, "#fff3a8");   // lantern post
    barrel(b, 30, PIER); barrel(b, 40, PIER); R(b, 36, PIER - 20, 9, 9, "#8a5a2b"); R(b, 36, PIER - 20, 9, 1, "#a8743a"); R(b, 36, PIER - 15, 9, 1, "#4a2c14");   // barrels
    R(b, 56, PIER - 4, 10, 4, "#c8b48a"); R(b, 57, PIER - 6, 8, 2, "#d8c89a"); for (let i = 0; i < 3; i++) R(b, 57 + i * 3, PIER - 5, 1, 4, "#a8986a");   // rope coil
    R(b, 80, PIER - 14, 2, 14, "#4a2c14"); R(b, 74, PIER - 17, 14, 7, "#a8743a"); R(b, 74, PIER - 17, 14, 1, "#c89a5a"); b.font = K.fontS; b.fillStyle = "#2a1a0a"; b.fillText("DOCK", 76, PIER - 11);
  }
  function water(b, t) {
    b.fillStyle = "rgba(34,92,150,.78)"; b.fillRect(0, WATER, 256, 144 - WATER);
    for (let x = 0; x < 256; x += 4) { const y = WATER + Math.round(Math.sin(x / 7 + t / 14) * 1.2); R(b, x, y, 4, 1, "#9fd3f0"); R(b, x, y + 1, 4, 1, "#4a9ad0"); }
    for (let i = 0; i < 10; i++) { const x = (i * 29 + t * 0.4) % 256, y = WATER + 8 + (i * 7) % 28; R(b, x, y, 9, 1, "rgba(180,225,250,.55)"); }
  }
  function plank(b, pivX, pivY, ang, len) { const ex = pivX + Math.cos(ang) * len, ey = pivY + Math.sin(ang) * len; thick(b, ex, ey, pivX, pivY, "#a8743a", 1); line(b, ex, ey + 1, pivX, pivY + 1, "#8a5a2b"); line(b, ex, ey + 2, pivX, pivY + 2, "#5a3a1e"); line(b, ex, ey - 1, pivX, pivY - 1, "#c89a5a"); }
  return { R, clamp, lerp, ease, line, thick, disc, villageBG, cloud, pirate, PIRATES, bart, reginald, carried, harborBG, drawSea, drawShip, pier, water, plank, DECK, PIER, WATER, rnd, shipCanvas, flag, PIR_TOP, PIR_LEGS, BART_BIG, RUN_LEGS };
})();
