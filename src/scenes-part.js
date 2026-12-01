/* ================= math-minute backdrops: one pixel-art scene per landmark (1-10) + the Rowboat Duel (11) =================
   Painted once per size into a small canvas behind the fact board (scaled up crisp). The board, dots, message and
   "Facts conquered" line sit on their own solid panels, so the scene never touches the readability of the facts. */
const Scenes = (() => {
  const NAMES = ["", "port", "deck", "hold", "storm", "reef", "jungle", "cliffs", "crystal", "mountain", "lagoon", "rowboat"];
  function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function paint(cv, stop) {
    const b = cv.getContext("2d"), W = cv.width, H = cv.height, r = rng(stop * 7919 + 13);
    b.imageSmoothingEnabled = false;
    const R = (x, y, w, h, c) => { b.fillStyle = c; b.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
    const bands = (cols, y0, y1) => { const h = (y1 - y0) / cols.length; cols.forEach((c, i) => R(0, y0 + i * h, W, h + 1, c)); };
    const tri = (x1, y1, x2, y2, x3, y3, c) => { b.fillStyle = c; b.beginPath(); b.moveTo(x1, y1); b.lineTo(x2, y2); b.lineTo(x3, y3); b.closePath(); b.fill(); };
    const poly = (pts, c) => { b.fillStyle = c; b.beginPath(); pts.forEach(([x, y], i) => i ? b.lineTo(x, y) : b.moveTo(x, y)); b.closePath(); b.fill(); };
    const ridge = (y, amp, f, c, ph) => { b.fillStyle = c; b.beginPath(); b.moveTo(0, H); for (let x = 0; x <= W; x += 2) b.lineTo(x, y + Math.sin(x * f + ph) * amp + Math.sin(x * f * 2.7 + ph * 2) * amp * 0.4); b.lineTo(W, H); b.closePath(); b.fill(); };
    const cloud = (x, y, s, c) => { R(x, y, 18 * s, 4 * s, c); R(x + 4 * s, y - 3 * s, 9 * s, 3 * s, c); R(x + 2 * s, y + 4 * s, 13 * s, 2 * s, c); };
    const waves = (y0, y1, c, n) => { for (let i = 0; i < n; i++) R(r() * W, y0 + r() * (y1 - y0), 3 + r() * 6, 1, c); };
    const palm = (x, y, h, lean) => { for (let i = 0; i < h; i++) R(x + Math.sin(i / h * 1.6) * lean, y - i, 3, 1, i % 4 ? "#8a5a2b" : "#6b4220");
      const tx = x + Math.sin(1.6) * lean + 1, ty = y - h; [[-12, 3], [-8, -3], [12, 3], [8, -3], [0, -5]].forEach(([dx, dy]) => { b.strokeStyle = "#2f7a2a"; b.lineWidth = 3; b.beginPath(); b.moveTo(tx, ty); b.quadraticCurveTo(tx + dx * 0.6, ty + dy - 4, tx + dx, ty + dy + 4); b.stroke(); }); };
    const pine = (x, y, s, c) => { R(x - 1, y - 3 * s, 2, 3 * s, "#5a3b20"); for (let i = 0; i < 3; i++) tri(x - (6 - i * 1.5) * s, y - (3 + i * 4) * s, x, y - (10 + i * 4) * s, x + (6 - i * 1.5) * s, y - (3 + i * 4) * s, c); };
    const house = (x, y, w, h, wall, roof) => { R(x, y - h, w, h, wall); tri(x - 2, y - h, x + w / 2, y - h - w * 0.45, x + w + 2, y - h, roof);
      for (let wy = y - h + 4; wy < y - 5; wy += 7) for (let wx = x + 3; wx < x + w - 4; wx += 6) R(wx, wy, 3, 3, r() < 0.6 ? "#ffe08a" : "#5a6b80"); R(x + w / 2 - 2, y - 6, 4, 6, "#6b4a2a"); };
    // the Black Factor: dark hull with a gold stripe, two masts with big dark sails (faded skull on the main), Jolly Rogers on top
    const ship = (x, y, s) => { poly([[x - 30 * s, y - 7 * s], [x + 32 * s, y - 9 * s], [x + 22 * s, y + 5 * s], [x - 22 * s, y + 5 * s]], "#4a2a14"); R(x - 28 * s, y - 4 * s, 56 * s, 1.5 * s, "#f3c65a"); R(x - 30 * s, y - 9 * s, 6 * s, 3 * s, "#4a2a14");
      [-11, 9].forEach((dx, i) => { const mx = Math.round(x + dx * s), top = Math.round(y - 52 * s); R(mx, top, Math.max(1, 1.6 * s), 46 * s, "#2a1a0e");
        R(mx - 13 * s, top + 9 * s, 27 * s, 1.5 * s, "#2a1a0e"); ArcadeKit.pirateSail(b, mx - 12 * s, top + 10 * s, 25 * s, 13 * s, 2); R(mx - 16 * s, top + 25 * s, 33 * s, 1.5 * s, "#2a1a0e"); ArcadeKit.pirateSail(b, mx - 15 * s, top + 26 * s, 31 * s, 17 * s, 3, null, i === 1);
        ArcadeKit.jollyRoger(b, mx + 2, top - 1, 1, null, true); });
      R(x + 30 * s, y - 14 * s, 14 * s, 1.5 * s, "#2a1a0e"); };
    const skull = (x, y, w, h, c, dark) => { poly([[x, y + h], [x + w * 0.05, y + h * 0.3], [x + w * 0.25, y], [x + w * 0.75, y], [x + w * 0.95, y + h * 0.3], [x + w, y + h]], c);
      R(x + w * 0.22, y + h * 0.3, w * 0.18, h * 0.18, dark); R(x + w * 0.6, y + h * 0.3, w * 0.18, h * 0.18, dark); R(x + w * 0.45, y + h * 0.55, w * 0.1, h * 0.1, dark);
      for (let i = 0; i < 5; i++) R(x + w * (0.28 + i * 0.1), y + h * 0.75, w * 0.06, h * 0.08, dark); };
    const coral = (x, y, c) => { for (let i = 0; i < 4; i++) { const h = 5 + r() * 8; R(x + i * 3, y - h, 2, h, c); R(x + i * 3 - 1, y - h, 4, 2, c); } };
    const crystal = (x, y, s, c, hi) => { tri(x - 3 * s, y, x, y - 12 * s, x + 3 * s, y, c); tri(x, y, x, y - 12 * s, x + 3 * s, y, hi); };
    const boulder = (x, y, s) => { R(x - 6 * s, y - 8 * s, 12 * s, 8 * s, "#8a7a68"); R(x - 4 * s, y - 10 * s, 8 * s, 2 * s, "#a8988a"); R(x - 6 * s, y - 2 * s, 12 * s, 2 * s, "#5f5446"); };
    const mangrove = (x, y, s) => { for (let i = -2; i <= 2; i++) { b.strokeStyle = "#5a4630"; b.lineWidth = 2; b.beginPath(); b.moveTo(x, y - 14 * s); b.quadraticCurveTo(x + i * 4 * s, y - 10 * s, x + i * 6 * s, y); b.stroke(); }
      R(x - 1, y - 24 * s, 3, 12 * s, "#5a4630"); [[-10, -30], [0, -36], [10, -30], [-4, -26], [6, -26]].forEach(([dx, dy]) => R(x + dx * s - 7 * s, y + dy * s, 14 * s, 8 * s, "#2f6b34")); };
    const n = NAMES[stop] || "port";
    if (n === "port") {   // Port Town: bunting and gulls over the harbor, a row of shops on the quay, the Black Factor at anchor
      bands(["#7cc4f2", "#8ccbf2", "#9fd3f0", "#b5dcec", "#cfe3e0"], 0, H * 0.8); R(W * 0.84, H * 0.05, 12, 12, "#fff3c4");
      cloud(W * 0.06, H * 0.05, 1.2, "#fff"); cloud(W * 0.5, H * 0.1, 1, "#fff");
      b.strokeStyle = "#5a3b20"; b.lineWidth = 1; b.beginPath(); b.moveTo(0, H * 0.03); b.quadraticCurveTo(W / 2, H * 0.16, W, H * 0.03); b.stroke();
      for (let k = 0; k < W / 9; k++) { const x = k * 9 + 3, t = x / W, y = H * 0.03 + 4 * t * (1 - t) * H * 0.065; tri(x - 3, y, x, y + 7, x + 3, y, ["#e0453a", "#ffd23f", "#3f8fd8", "#4caf50"][k % 4]); }
      for (let i = 0; i < 4; i++) { const gx = W * (0.15 + i * 0.2), gy = H * (0.17 + (i % 2) * 0.03); R(gx, gy, 3, 1, "#fff"); R(gx + 4, gy, 3, 1, "#fff"); R(gx + 3, gy + 1, 1, 1, "#fff"); }
      let x = -4; while (x < W * 0.66) { const w = 14 + Math.floor(r() * 9), h = 16 + Math.floor(r() * 14); house(x, H * 0.86, w, h, ["#f1e1b8", "#e8b48a", "#cfe0ef", "#f3d27a", "#e9d8b0"][Math.floor(r() * 5)], ["#b8432f", "#8a3a2a", "#4a6b8a"][Math.floor(r() * 3)]); x += w + 2; }
      R(0, H * 0.86, W, 3, "#9c8a6a"); bands(["#3f8fc0", "#3584b5", "#2c78a8"], H * 0.88, H); waves(H * 0.89, H, "#8fd0ee", W / 4);
      R(W * 0.6, H * 0.86, W * 0.1, 3, "#8a5a2b"); ship(W * 0.84, H * 0.93, 1.3);
    } else if (n === "deck") {
      bands(["#5fb2ee", "#72bcef", "#86c6ef", "#9bd0ef", "#b3daee"], 0, H * 0.5); cloud(W * 0.2, H * 0.12, 1.3, "#fff"); cloud(W * 0.65, H * 0.18, 1, "#fff");
      bands(["#2c78a8", "#2a6fa0", "#256593"], H * 0.5, H * 0.62); waves(H * 0.5, H * 0.62, "#8fd0ee", W / 4);
      R(0, H * 0.62, W, 2, "#4a2c14"); for (let px = 0; px < W; px += 12) R(px, H * 0.62, 3, H * 0.12, "#6b4220"); R(0, H * 0.6, W, 3, "#8a5a2b");
      bands(["#a8743e", "#9c6a38", "#a8743e", "#93622f", "#a8743e", "#9c6a38"], H * 0.74, H); for (let y = H * 0.74; y < H; y += H * 0.043) R(0, y, W, 1, "#6b4220");
      [W * 0.12, W * 0.88].forEach(mx => { R(mx - 3, 0, 6, H * 0.76, "#5a3418"); R(mx - 2, 0, 2, H * 0.76, "#7a4a24"); ArcadeKit.jollyRoger(b, mx + 4, 1, 1, null, true);
        R(mx - 28, H * 0.07, 56, 3, "#5a3418"); ArcadeKit.pirateSail(b, mx - 26, H * 0.07 + 3, 52, H * 0.22, 3); R(mx - 32, H * 0.33, 64, 3, "#5a3418"); ArcadeKit.pirateSail(b, mx - 30, H * 0.33 + 3, 60, H * 0.24, 4, null, true);
        b.strokeStyle = "#3b2414"; b.lineWidth = 1; for (let i = 0; i < 5; i++) { b.beginPath(); b.moveTo(mx, H * 0.05); b.lineTo(mx + (i - 2) * 14, H * 0.62); b.stroke(); } });
      [[W * 0.25, 1], [W * 0.3, 0.8], [W * 0.72, 1]].forEach(([bx, s]) => { R(bx - 6 * s, H * 0.9 - 14 * s, 12 * s, 14 * s, "#8a5a2b"); R(bx - 6 * s, H * 0.9 - 11 * s, 12 * s, 2, "#3b2414"); R(bx - 6 * s, H * 0.9 - 4 * s, 12 * s, 2, "#3b2414"); });
    } else if (n === "hold") {
      bands(["#2a1a0e", "#352213", "#3f2a17", "#46301a", "#3f2a17"], 0, H); for (let px = 0; px < W; px += 9) R(px, 0, 1, H, "#24160b");
      for (let y = 6; y < H * 0.7; y += 26) { R(0, y, W, 6, "#5a3a1e"); R(0, y + 6, W, 2, "#1a0f07"); }
      [0.2, 0.5, 0.8].forEach(f => { const lx = W * f; R(lx, 12, 1, 14, "#1a0f07"); b.fillStyle = "rgba(255,200,90,.16)"; b.beginPath(); b.arc(lx, 32, 26, 0, 7); b.fill(); b.fillStyle = "rgba(255,210,110,.25)"; b.beginPath(); b.arc(lx, 32, 13, 0, 7); b.fill(); R(lx - 3, 26, 7, 9, "#ffd86b"); R(lx - 4, 25, 9, 2, "#3b2414"); R(lx - 4, 35, 9, 2, "#3b2414"); });
      R(W * 0.66 - 1, H * 0.36 - 1, 17, 1, "#1a0f07"); ArcadeKit.jollyRoger(b, Math.round(W * 0.66), Math.round(H * 0.36), 1);
      b.strokeStyle = "#c9b48a"; b.lineWidth = 2; b.beginPath(); b.moveTo(W * 0.32, H * 0.42); b.quadraticCurveTo(W * 0.42, H * 0.56, W * 0.52, H * 0.42); b.stroke();
      R(0, H * 0.84, W, H * 0.16, "#2a1a0e");
      const crate = (x, y, s) => { R(x, y - 14 * s, 16 * s, 14 * s, "#9c6a38"); b.strokeStyle = "#5a3418"; b.lineWidth = 1.5; b.strokeRect(x + 0.5, y - 14 * s + 0.5, 16 * s - 1, 14 * s - 1); b.beginPath(); b.moveTo(x, y - 14 * s); b.lineTo(x + 16 * s, y); b.moveTo(x + 16 * s, y - 14 * s); b.lineTo(x, y); b.stroke(); };
      crate(2, H * 0.86, 1.3); crate(24, H * 0.86, 1.1); crate(8, H * 0.86 - 18, 1.1); crate(W - 26, H * 0.86, 1.4); crate(W - 46, H * 0.86, 1.1);
      [[W * 0.35, 1], [W * 0.62, 1.2]].forEach(([gx, s]) => { tri(gx - 12 * s, H * 0.86, gx, H * 0.86 - 9 * s, gx + 12 * s, H * 0.86, "#e0a820"); for (let i = 0; i < 7; i++) R(gx - 9 * s + r() * 18 * s, H * 0.86 - r() * 7 * s - 2, 2, 2, "#ffe27a"); });
    } else if (n === "storm") {
      bands(["#2e3646", "#353e50", "#3c4659", "#444f63", "#4c586c"], 0, H * 0.7);
      for (let i = 0; i < 7; i++) cloud(r() * W - 10, r() * H * 0.25, 1.4 + r(), i % 2 ? "#232a37" : "#5a6478");
      b.strokeStyle = "#fff7c0"; b.lineWidth = 2; b.beginPath(); b.moveTo(W * 0.62, 0); b.lineTo(W * 0.58, H * 0.14); b.lineTo(W * 0.63, H * 0.14); b.lineTo(W * 0.57, H * 0.32); b.stroke();
      b.strokeStyle = "rgba(200,215,235,.35)"; b.lineWidth = 1; for (let i = 0; i < W / 2; i++) { const x = r() * W, y = r() * H; b.beginPath(); b.moveTo(x, y); b.lineTo(x - 3, y + 7); b.stroke(); }
      bands(["#1f3a55", "#1b334c", "#172c42"], H * 0.7, H); for (let i = 0; i < W / 6; i++) { const x = r() * W, y = H * 0.72 + r() * H * 0.26; R(x, y, 5, 1, "#c9dcea"); R(x + 1, y - 1, 3, 1, "#c9dcea"); }
      [W * 0.08, W * 0.92].forEach(mx => { R(mx - 2, 0, 4, H * 0.12, "#4a2c14"); ArcadeKit.jollyRoger(b, mx < W / 2 ? mx + 2 : mx - 13, 1, 1, 3, true); R(mx - 3, H * 0.12, 6, H * 0.88, "#4a2c14"); R(mx - 13, H * 0.1, 26, 8, "#6b4220"); R(mx - 13, H * 0.1, 26, 2, "#8a5a2b");
        b.strokeStyle = "#b89a6a"; b.lineWidth = 1; for (let i = 0; i < 4; i++) { b.beginPath(); b.moveTo(mx, H * 0.18); b.lineTo(mx + (mx < W / 2 ? 1 : -1) * (10 + i * 9), H); b.stroke(); }
        for (let y = H * 0.3; y < H; y += 9) { b.beginPath(); b.moveTo(mx, y); b.lineTo(mx + (mx < W / 2 ? 1 : -1) * (10 + (y - H * 0.18) / (H * 0.82) * 27), y); b.stroke(); } });
    } else if (n === "reef") {
      bands(["#7cc8f0", "#92d1f0", "#a9daef", "#c2e3ec"], 0, H * 0.2); cloud(W * 0.2, H * 0.04, 1.1, "#fff");
      bands(["#3fb6c8", "#36a8bf", "#2e9ab5", "#278caa", "#207e9f"], H * 0.2, H);
      poly([[W * 0.5, H * 0.21], [W * 0.58, H * 0.12], [W * 0.72, H * 0.1], [W * 0.88, H * 0.13], [W * 0.98, H * 0.21]], "#5d9a57"); skull(W * 0.66, H * 0.02, W * 0.13, H * 0.13, "#9a9aa2", "#3a3942"); palm(W * 0.56, H * 0.19, 10, 4); palm(W * 0.92, H * 0.2, 9, -3); waves(H * 0.44, H, "#bff0f5", W / 3);
      poly([[W * 0.02, H * 0.86], [W * 0.3, H * 0.76], [W * 0.34, H * 0.84], [W * 0.08, H * 0.96]], "#5a3418"); R(W * 0.02, H * 0.84, W * 0.3, 2, "#8a5a2b"); poly([[W * 0.16, H * 0.82], [W * 0.26, H * 0.7], [W * 0.27, H * 0.72], [W * 0.18, H * 0.83]], "#3b2414");
      for (let i = 0; i < 8; i++) coral(r() * W, H - r() * 6, ["#ff7a8a", "#ffb05a", "#e86ad0"][i % 3]); for (let i = 0; i < 6; i++) boulder(r() * W, H * (0.9 + r() * 0.1), 0.8);
    } else if (n === "jungle") {
      bands(["#a8dca0", "#94cf8c", "#80c178"], 0, H * 0.3);
      ridge(H * 0.32, 6, 0.05, "#2f6b34", 0); ridge(H * 0.48, 7, 0.07, "#3f8a3c", 2);
      for (let i = 0; i < 7; i++) palm(W * (0.04 + i * 0.16) + r() * 8, H * 0.82, 30 + r() * 26, (r() - 0.5) * 18);
      ridge(H * 0.78, 4, 0.12, "#2a5a26", 4); for (let i = 0; i < W / 8; i++) { const x = r() * W; tri(x - 5, H, x, H * 0.78 - r() * 10, x + 5, H, "#4f9a3c"); }
      for (let i = 0; i < 10; i++) { const vx = r() * W, vl = H * (0.15 + r() * 0.3); R(vx, 0, 1, vl, "#2f6b2a"); R(vx - 1, vl, 3, 3, "#3f8a3c"); }
      for (let i = 0; i < 9; i++) R(r() * W, H * (0.84 + r() * 0.14), 3, 3, ["#ff5a5a", "#ffd23f", "#ff8ad8"][i % 3]);
      b.fillStyle = "rgba(255,255,200,.12)"; for (let i = 0; i < 3; i++) { const x = W * (0.2 + i * 0.3); poly([[x, 0], [x + 10, 0], [x + 30, H], [x + 14, H]], "rgba(255,255,200,.12)"); }
    } else if (n === "cliffs") {   // Skull Rock: the skull face up top, mossy ledges and the waterfall into the pool below
      bands(["#8fcdf0", "#a2d6f0", "#b8def0"], 0, H * 0.3); cloud(W * 0.08, H * 0.05, 1, "#fff");
      poly([[0, H], [0, H * 0.16], [W * 0.14, H * 0.12], [W * 0.3, H * 0.04], [W * 0.46, 0], [W, 0], [W, H]], "#7d7a80");
      skull(W * 0.5, -H * 0.04, W * 0.4, H * 0.3, "#a29fa8", "#3a3942");
      for (let i = 0; i < 9; i++) { const lx = r() * W, ly = H * (0.7 + r() * 0.16); R(lx, ly, 18, 3, "#5a5560"); R(lx, ly - 2, 18, 2, "#4f9a3c"); }
      R(W * 0.14, H * 0.12, 3, H * 0.76, "#5a5560"); R(W * 0.17, H * 0.12, 9, H * 0.76, "#cfefff"); for (let y = H * 0.12; y < H * 0.88; y += 5) R(W * 0.17 + (y % 4), y, 2, 3, "#ffffff");
      for (let i = 0; i < 10; i++) { const vx = r() * W; R(vx, 0, 1, H * (0.08 + r() * 0.12), "#3f8a3c"); R(vx - 1, H * 0.12, 3, 2, "#4f9a3c"); }
      bands(["#3fa6c8", "#3496ba"], H * 0.88, H); for (let i = 0; i < 8; i++) R(W * 0.14 + r() * 24, H * 0.88 + r() * 5, 3, 2, "#fff");
    } else if (n === "crystal") {
      bands(["#120a24", "#1a1030", "#22163c", "#2a1b48", "#22163c", "#1a1030"], 0, H);
      for (let i = 0; i < W / 10; i++) { const x = r() * W, h = 6 + r() * 18; tri(x - 4, 0, x, h, x + 4, 0, "#2e2448"); }
      ridge(H * 0.84, 5, 0.09, "#2e2448", 1);
      const cols = [["#3fe0ff", "#b8f6ff"], ["#ff4fa8", "#ffc2e2"], ["#a86bff", "#e0c8ff"], ["#ff2d55", "#ffb0c0"]];
      for (let i = 0; i < 14; i++) { const x = r() * W, y = H * (0.86 + r() * 0.12), c = cols[i % 4], s = 0.8 + r() * 1.2; b.fillStyle = c[0] + "22"; b.beginPath(); b.arc(x, y - 6 * s, 12 * s, 0, 7); b.fill(); crystal(x - 3 * s, y, s * 0.7, c[0], c[1]); crystal(x, y, s, c[0], c[1]); crystal(x + 4 * s, y, s * 0.6, c[0], c[1]); }
      for (let i = 0; i < 6; i++) { const x = r() * W, y = H * (0.2 + r() * 0.4), c = cols[i % 4]; R(x, y, 2, 2, c[1]); }
      for (let i = 0; i < 30; i++) R(r() * W, r() * H * 0.8, 1, 1, "#d8c8ff");
    } else if (n === "mountain") {   // Danger Mountain: snowy peaks up top, a rocky slope with pines, boulders and the muddy trail below
      bands(["#6fb6ea", "#83c0ec", "#99cbee", "#b2d7ef"], 0, H * 0.4);
      [[0.1, 0.0, 0.34], [0.38, -0.04, 0.4], [0.68, 0.01, 0.36], [0.95, 0.03, 0.3]].forEach(([fx, fy, fw]) => { const x = W * fx, y = H * fy, w = W * fw; tri(x - w / 2, H * 0.5, x, y, x + w / 2, H * 0.5, "#8f8aa0"); tri(x - w / 2, H * 0.5, x, y, x - w * 0.1, H * 0.5, "#7a7590"); tri(x - w * 0.17, y + H * 0.11, x, y, x + w * 0.17, y + H * 0.11, "#fbf6ea"); });
      poly([[0, H * 0.4], [W, H * 0.3], [W, H], [0, H]], "#9a7a56"); poly([[0, H * 0.76], [W, H * 0.66], [W, H], [0, H]], "#7a5a3a");
      for (let i = 0; i < 12; i++) pine(r() * W, H * (0.72 + r() * 0.06), 1.2, i % 2 ? "#2f6b34" : "#3f7f3c");
      b.strokeStyle = "#5a3b20"; b.lineWidth = 4; b.beginPath(); b.moveTo(0, H * 0.94); b.quadraticCurveTo(W * 0.5, H * 0.82, W, H * 0.8); b.stroke();
      for (let i = 0; i < 7; i++) boulder(r() * W, H * (0.86 + r() * 0.13), 0.9 + r() * 0.6);
    } else if (n === "lagoon") {
      bands(["#ffd9a0", "#ffe2b0", "#fdebc6", "#f0f0d8"], 0, H * 0.24);
      skull(W * 0.4, -H * 0.02, W * 0.2, H * 0.22, "#8a8794", "#3a3942"); ridge(H * 0.2, 2, 0.06, "#5d9a57", 3);
      bands(["#2fb3b3", "#29a5a8", "#23979c", "#1d8990"], H * 0.24, H); waves(H * 0.47, H, "#bff0e8", W / 3);
      mangrove(W * 0.06, H * 0.95, 1.4); mangrove(W * 0.2, H * 0.9, 1); mangrove(W * 0.94, H * 0.95, 1.4); mangrove(W * 0.8, H * 0.9, 1); mangrove(W * 0.08, H * 0.3, 1.1); mangrove(W * 0.92, H * 0.3, 1.1);
      tri(W * 0.5, H * 0.92, W * 0.53, H * 0.83, W * 0.55, H * 0.92, "#6b7a86"); R(W * 0.48, H * 0.92, W * 0.09, 1, "#e0fff8");
      for (let i = 0; i < 6; i++) { const x = r() * W, y = H * (0.8 + r() * 0.17); R(x, y, 8, 3, "#4f9a3c"); R(x + 2, y + 1, 2, 1, "#2f6b2a"); }
    } else {   // rowboat: the duel at sunset on the lagoon
      bands(["#3b2a6b", "#5a3478", "#8a4280", "#c25a72", "#f07a5a", "#ffb05a"], 0, H * 0.5); R(W * 0.5 - 12, H * 0.38, 24, 12, "#ffe08a"); R(W * 0.5 - 8, H * 0.35, 16, 3, "#ffe08a");
      skull(W * 0.68, H * 0.18, W * 0.22, H * 0.32, "#4a3a5a", "#24182e"); poly([[0, H * 0.5], [W * 0.12, H * 0.36], [W * 0.24, H * 0.5]], "#2e2440");
      bands(["#2a4a6a", "#24405e", "#1e3652", "#182c46"], H * 0.5, H); for (let y = H * 0.52; y < H; y += 4) R(W * 0.5 - 14 + r() * 8, y, 14 + r() * 10, 1, "#ff9a5a");
      waves(H * 0.52, H, "#5a7aa0", W / 4);
      const bx = W * 0.18, by = H * 0.84; poly([[bx - 22, by - 4], [bx + 22, by - 4], [bx + 16, by + 3], [bx - 16, by + 3]], "#1a1424"); R(bx - 12, by - 14, 4, 10, "#1a1424"); R(bx + 8, by - 14, 4, 10, "#1a1424"); R(bx - 13, by - 17, 6, 3, "#1a1424"); R(bx + 7, by - 17, 6, 3, "#1a1424");
      b.strokeStyle = "#e8e0f0"; b.lineWidth = 1; b.beginPath(); b.moveTo(bx - 8, by - 12); b.lineTo(bx + 1, by - 22); b.moveTo(bx + 8, by - 12); b.lineTo(bx - 1, by - 22); b.stroke();
      for (let i = 0; i < 12; i++) R(r() * W, r() * H * 0.25, 1, 1, "#fff");
    }
  }
  let key = "";
  function sync(stop) {
    const work = document.getElementById("work"); if (!work) return;
    let cv = document.getElementById("scenecv");
    if (!cv) { cv = document.createElement("canvas"); cv.id = "scenecv"; cv.setAttribute("aria-hidden", "true"); work.insertBefore(cv, work.firstChild); }
    const cw = work.clientWidth || 800, ch = work.clientHeight || 600, H = 170, W = Math.max(90, Math.min(420, Math.round(H * cw / ch)));
    const k = stop + "|" + W; if (k === key && cv.width === W) return; key = k;
    cv.width = W; cv.height = H; cv.dataset.scene = NAMES[stop] || "port"; paint(cv, stop);
    work.dataset.scene = cv.dataset.scene;
  }
  return { NAMES, paint, sync };
})();
