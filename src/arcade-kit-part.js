/*KIT-START*/
/* Shared arcade kit for the Crossing, Runner and Cave engines: 224x256 pixel buffer, Rex + Pete sprites,
   ready/play/dying/over/win flow, cute knock-back (stars), splash and fall animations, HUD, fixed-timestep loop.
   Each engine supplies hooks; every level is a data object (layout + skin + knobs). */
const ArcadeKit = (() => {
  const W = 224, H = 256;
  const BASE_KNOBS = { readyFrames: 75, dieFrames: 110, invulnFrames: 60, winFrames: 270, overFrames: 84, coinPoints: 500, jumpPoints: 100 };
  const PAL = { H: "#6b3e1f", S: "#f1c27d", B: "#3b2412", E: "#1a1a1a", K: "#c8b273", k: "#9c8a52", G: "#5d7a3a", P: "#6b5232", O: "#3a2a1a",
    T: "#1d1d24", W: "#f2f2f2", R: "#c0392b", Y: "#f3c65a", N: "#2c3e6b", L: "#151519", l: "#8a8fa0", g: "#3fae49", y: "#ffd23f", e: "#e74c3c",
    o: "#c98a12", h: "#ff4d6d", b: "#2f6fb0", w: "#9fd3ff", r: "#8a1f14", u: "#3b5ea8", d: "#7a4a22", D: "#4a2a10", c: "#d9a066", s: "#5b5b66", C: "#fff4d6", a: "#8a8fa0" };
  // in-game Rex is 10 years old: beard pixels (B) become skin, plus the oversized explorer hat
  const REX_PAL = Object.assign({}, PAL, { B: "#f1c27d" });
  const TOP = ["...HHHH...", "..HHHHHHH.", "..HHSSSSH.", "..HSSSESS.", "..HSSSSSS.", "..HBSSSSB.", "...BBBBB..", "...GGGGG..",
    "..KKKKKKK.", ".KKKkKKKKS", ".SKKkKKKK.", "..KKkKKK.."];
  const SPR = {
    stand: TOP.concat(["..PPPPPP..", "..PP..PP..", "..PP..PP..", "..OOO.OOO."]),
    walk: TOP.concat(["..PPPPPP..", ".PP...PP..", "PP.....PP.", "OO.....OOO"]),
    jump: TOP.concat(["..PPPPPP..", ".PPP..PPP.", "OO......OO", ".........."]),
    climb: ["S..HHHH...", "S.HHHHHH..", "K.HHHHHH..", "K.HHHHHH..", "KKHHHHHH.S", ".KKHHHH..S", "..KGGGGKKK", "..KKKKKK.K",
      "..KKKKKK..", "..KKKKKK..", "..KKKKKK..", "..KKKKKK..", "..PPPPPP..", "..PP..PP..", "..PP..PP..", "..OO..OO.."],
    hang: ["S........S", "K..HHHH..K", "K.HHHHHHHK", "KKHHSSSSHK", ".KHSSSESK.", "..HSSSSSS.", "..HBSSSSB.", "...BBBBB..",
      "..KKKKKKK.", "..KKkKKKK.", "..KKkKKKK.", "..KKkKKK..", "..PPPPPP..", "..PP..PP..", "..PP..PP..", "..OO..OO.."],
    cap: ["....TTTTTT....", "..TTTTTTTTTT..", "TTTTTTWWTTTTTT", "....SSSSSS....", "....SESSES....", "....SSSSSS....", "...BBBBBBBB...",
      "....BBBBBB....", "..RRRRRRRRRR..", ".RRRYRRRRYRRR.", ".RRRRRRRRRRRR.", "SRRRRRRRRRRRRS", ".RRRRYRRYRRRR.", "..RRRRRRRRRR..",
      "..LLLLYYLLLL..", "...NNN..NNN...", "...NNN..NNN...", "...NNN..NNN...", "..OOOO..OOOO.."],
    capRun: ["....TTTTTT....", "..TTTTTTTTTT..", "TTTTTTWWTTTTTT", "....SSSSSS....", "....SESSES....", "....SSSSSS....", "...BBBBBBBB...",
      "....BBBBBB....", "..RRRRRRRRRR..", ".RRRYRRRRYRRR.", "SRRRRRRRRRRRR.", ".RRRRRRRRRRRRS", ".RRRRYRRYRRRR.", "..RRRRRRRRRR..",
      "..LLLLYYLLLL..", "..NNN....NNN..", ".NNN......NNN.", "NNN........NN.", "OOO........OOO"],
    hat: ["....cccccc....", "...cccccccc...", "...DDDDDDDD...", "cccccccccccccc", ".cc........cc."],
    parrot: [".ee...", "eeey..", ".ggg..", ".gggg.", "..g.g."], parrot2: [".ee...", "eeey..", "gggggg", ".ggg..", "..g.g."],
    coin: [".yyyyy.", "yyYyyyy", "yYyyyyy", "yYyyyyy", "yyyyyyy", "yyyyyoy", ".yyyyy."], coinThin: ["..yyy..", "..yYy..", "..yYy..", "..yYy..", "..yyy..", "..yoy..", "..yyy.."],
    heart: [".hh.hh.", "hhhhhhh", "hhhhhhh", ".hhhhh.", "..hhh..", "...h..."],
    star: ["..y..", ".yyy.", "yyyyy", ".yyy.", ".y.y."],
    drop: [".w.", "www", ".w."],
    // HUD clock (Joe t350u): round cream face, grey rim, dark hands at 12 and 3, ticks at 6 and 9. Drawn at (CLOCK_X, CLOCK_Y).
    clock: ["..aaaaa..", ".aCCCCCa.", "aCCCECCCa", "aCCCECCCa", "aECCEEECa", "aCCCCCCCa", "aCCCCCCCa", ".aCCECCa.", "..aaaaa.."]
  };
  function spr(c, s, x, y, flip, pal) {
    const w = s[0].length, P = pal || PAL;
    for (let r = 0; r < s.length; r++) for (let i = 0; i < w; i++) {
      const ch = s[r][flip ? w - 1 - i : i]; if (ch === ".") continue;
      c.fillStyle = P[ch] || PAL[ch] || ch; c.fillRect(Math.round(x) + i, Math.round(y) + r, 1, 1);
    }
  }
  // HUD coin readout (Joe t350u): the coin icon is followed by the wallet (coins to spend in the outfit shop), not "got/total".
  // Journey coins are banked the moment they are picked up, so opts.hudWallet() already counts up live; without it (old callers) it
  // falls back to this level's count. A long number slides the coin left so it never reaches the clock/timer at x 96.
  const CLOCK_X = 96, CLOCK_Y = 2;
  function hudCoins(b, opts, fallback) {
    const n = typeof opts.hudWallet === "function" ? opts.hudWallet() : fallback, t = String(Math.max(0, Math.floor(n || 0)));
    b.font = font; const tw = b.measureText(t).width, cx = Math.max(32, Math.min(52, Math.floor(CLOCK_X - 3 - tw - 10)));
    spr(b, SPR.coin, cx, 3, false); b.fillStyle = "#fff"; b.fillText(t, cx + 10, 10);
  }
  // the outfit shop (outfits-part.js) sets a dresser that paints Rex's worn outfit; it returns false for the classic explorer look
  let dresser = null;
  const setDresser = fn => { dresser = fn; };
  function paintRex(c, s, x, y, flip, opt) {
    if (dresser && dresser(c, s, x, y, flip, opt)) return;
    spr(c, s, x + ((opt && opt.sx) || 0), y + ((opt && opt.sy) || 0), flip, REX_PAL); spr(c, SPR.hat, x - 2, y - 2, flip);
  }
  function seeded(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  const clamp = (v, a, z) => Math.max(a, Math.min(z, v));
  const font = '8px "Arcade MVM", monospace', fontS = '6px "Arcade MVM", monospace';
  // Small text (6px) is drawn with our own crisp 5x5 pixel letters instead of the 8px arcade font shrunk down, where B and D,
  // or O and Q, blur into each other ("RUBY" could read "RUDY"). Same 6px advance per letter, so every bubble keeps its size.
  const GLYPH5 = {"A": 18415150, "B": 16301615, "C": 31491134, "D": 16303663, "E": 32554047, "F": 1096767, "G": 32039998, "H": 18415153, "I": 32641183, "J": 6594844, "K": 18128177, "L": 32539681, "M": 18405233, "N": 18667121, "O": 15255086, "P": 1097263, "Q": 23385646, "R": 18136623, "S": 16267326, "T": 4329631, "U": 15255089, "V": 4539953, "W": 18732593, "X": 18157905, "Y": 4329809, "Z": 32575775, "0": 15324974, "1": 14815366, "2": 32553487, "3": 16267791, "4": 8682793, "5": 16268351, "6": 15252526, "7": 4334111, "8": 15252014, "9": 15235630, "!": 4198532, "?": 4207150, ".": 4194304, ",": 2228224, "'": 132, "\"": 330, "-": 14336, "+": 145536, ":": 131200, "/": 1118480, "(": 8523912, ")": 2232450, "&": 23386406, "=": 459200, "*": 332096, "×": 332096, "÷": 4208644, "%": 17895697, "#": 11512810, "<": 8521864, ">": 2236546};
  const TITLE_W = 224 - 44;   // level titles wrap inside this width, clear of the pause button in the top corner
  function wrapText(b, text, maxW) {   // "\n" starts a new line; a line wider than maxW breaks between words ("(3 of 4)" stays together)
    const out = [];
    String(text).split("\n").forEach(par => {
      let cur = "";
      (par.match(/\([^)]*\)|\S+/g) || [""]).forEach(word => { const t = cur ? cur + " " + word : word; if (cur && b.measureText(t).width > maxW) { out.push(cur); cur = word; } else cur = t; });
      out.push(cur);
    });
    return out;
  }
  function pixelFont(ctx) {
    const fill = ctx.fillText.bind(ctx), meas = ctx.measureText.bind(ctx), small = () => /^6px/.test(ctx.font);
    ctx.measureText = t => small() ? { width: String(t).length * 6 } : meas(t);
    ctx.fillText = (t, x, y, mw) => {
      if (!small()) return fill(t, x, y, mw);
      t = String(t).toUpperCase(); const al = ctx.textAlign, w = t.length * 6;
      const x0 = Math.round(x - (al === "center" ? w / 2 : al === "right" || al === "end" ? w : 0)), y0 = Math.round(y) - 5;
      for (let i = 0; i < t.length; i++) { const ch = t[i], g = GLYPH5[ch];
        if (ch === " ") continue; if (g === undefined) { const a0 = ctx.textAlign; ctx.textAlign = "left"; fill(ch, x0 + i * 6, y); ctx.textAlign = a0; continue; }
        for (let k = 0; k < 25; k++) if (g & (1 << k)) ctx.fillRect(x0 + i * 6 + (k % 5), y0 + Math.floor(k / 5), 1, 1); }
    };
    return ctx;
  }

  // Big yellow "PETE GOT AWAY!" in the 5x5 pixel font, drawn on the frozen 224-wide playfield
  // the instant the last life is lost (scale 3, two lines). A short white flash, then the letters.
  // t is frames since the loss. H defaults to the arcade field height.
  function drawAwayTitle(b, W, t, H, lines0) {
    H = H || 256;
    if (t < 10) { b.fillStyle = "rgba(255,255,255," + (0.5 * (1 - t / 10)).toFixed(3) + ")"; b.fillRect(0, 0, W, H); }
    const lines = lines0 || ["PETE GOT", "AWAY!"], scale = 3, pitch = 5 * scale + 2, lh = 5 * scale + 6;
    const totalH = lines.length * lh, y0 = Math.round((H - totalH) / 2) - 2;
    const wob = t > 6 ? Math.round(Math.sin(t / 5) * 1) : 0;
    b.fillStyle = "rgba(0,0,0,.62)"; b.fillRect(2, y0 - 8, W - 4, totalH + 16);
    function paint(text, y, color, ox, oy) {
      const w = text.length * pitch - 2, x = Math.round((W - w) / 2) + wob + (ox || 0);
      for (let i = 0; i < text.length; i++) {
        const ch = text[i], g = GLYPH5[ch]; if (ch === " " || g == null) continue;
        for (let k = 0; k < 25; k++) if (g & (1 << k)) b.fillRect(x + i * pitch + (k % 5) * scale + (ox || 0), y + Math.floor(k / 5) * scale + (oy || 0), scale, scale);
      }
    }
    lines.forEach((line, i) => {
      const y = y0 + i * lh;
      b.fillStyle = "#3a0a06"; paint(line, y, "#3a0a06", 2, 2);
      b.fillStyle = "#c1121f"; paint(line, y, "#c1121f", 1, 1);
      b.fillStyle = "#ffd23f"; paint(line, y, "#ffd23f", 0, 0);
    });
  }
  // Copy the pixel buffer to the page canvas; a brief shake on the last-life beat (t < 16).
  function blitShake(ctx, buf, canvas, t, on) {
    ctx.imageSmoothingEnabled = false; ctx.clearRect(0, 0, canvas.width, canvas.height);
    const sh = on && t < 16 ? (8 - t / 2) : 0;
    const ox = sh ? Math.round(Math.sin(t * 2.1) * sh) : 0, oy = sh ? Math.round(Math.cos(t * 2.7) * sh) : 0;
    ctx.drawImage(buf, ox, oy, canvas.width, canvas.height);
  }

  // hooks: { knobs, rex (object, x = center, y = feet), init(), update() -> during play, respawn(), drawWorld(b), drawFront(b),
  //          drawWin(b, t), hud(b) -> extra HUD, coinIcon, coinTotal(), api (extra methods) }
  function makeGame(canvas, layout, opts, hooks) {
    const K = Object.assign({}, BASE_KNOBS, hooks.knobs, layout.knobs), rng = opts.rng || Math.random, sfx = opts.sfx || (() => {});
    const buf = document.createElement("canvas"); buf.width = W; buf.height = H;
    const b = pixelFont(buf.getContext("2d")), ctx = canvas.getContext("2d");
    const S = { mode: "ready", t: 0, frame: 0, lives: opts.lives, coins: 0, score: 0, jumps: 0, deaths: 0, fx: [], paused: false, ended: false, dieKind: null, dieText: "" };
    const rex = hooks.rex, input = { left: false, right: false, up: false, down: false, jumpQ: 0, jump: false, jumpTap: false };
    const G = { K, S, rex, input, b, rng, sfx, layout, W, H, clamp, spr, SPR, PAL, font, fontS };
    G.setMode = m => { S.mode = m; S.t = 0; };
    G.fx = (type, x, y, text) => S.fx.push({ type, x, y, text, t: 0 });
    G.stats = () => ({ lives: S.lives, coins: S.coins, coinsTotal: hooks.coinTotal(), score: S.score, jumps: S.jumps, deaths: S.deaths });
    // opts.hudScore (journey play): the HUD shows the game's real Points and coins pop "+opts.coinPts"; the arcade's own
    // jump/trap bonuses are worth 0 real points, so their "+N" text is left off (Joe 2026-12-01). Test runs show the same HUD, with a points total that is never saved.
    const RP = typeof opts.hudScore === "function";
    G.coin = (x, y, i) => { S.coins++; S.score += K.coinPoints; G.fx("text", x, y - 6, "+" + (RP && opts.coinPts != null ? opts.coinPts : K.coinPoints)); G.fx("spark", x, y); sfx("coin"); opts.onCoin && opts.onCoin(G.stats(), i); };
    G.bonus = (pts, x, y) => { S.score += pts; if (!RP) G.fx("text", x, y, "+" + pts); sfx("bonus"); };
    // kind: "hit" (knock-back with stars), "splash" (fell in the water), "fall" (dropped through a hole), "time"
    G.die = (kind, fromX, text) => {
      if (S.mode !== "play") return;
      S.lives = Math.max(0, S.lives - 1); S.deaths++; S.dieKind = kind; S.dieText = text || { hit: "BONK!", splash: "SPLASH!", fall: "OOPS!", time: "TIME!" }[kind] || "";
      rex.dx0 = rex.x; rex.dy0 = rex.y; rex.hop = 0; rex.hvx = fromX != null && fromX > rex.x ? -0.6 : 0.6; rex.hvy = kind === "hit" ? -2.2 : kind === "fall" ? 0 : -1;
      if (S.lives === 0) {   // last life: freeze the playfield, sting + big yellow letters this frame (no dying anim, no hit cue)
        sfx("finalLose"); G.setMode("over"); opts.onLifeLost && opts.onLifeLost(S.lives, G.stats()); return;
      }
      sfx(kind === "splash" ? "splash" : "hit");
      G.setMode("dying"); opts.onLifeLost && opts.onLifeLost(S.lives, G.stats());
    };
    G.win = () => { if (S.mode === "play") G.setMode("win"); };
    G.stepOnly = () => step();   // one fixed-timestep update without drawing (test bots)
    // Joe t286u/t287u: an empty line ("" = Joe cleared it) draws nothing; a line too wide for the field wraps between words (up: extra lines go above y, so READY! stays put)
    G.centerText = (text, y, color, size, up, maxW) => {
      if (!text) return;
      b.font = size === "s" ? fontS : font; const lines = wrapText(b, text, maxW || W - 6), lh = size === "s" ? 8 : 10;
      lines.forEach((l, i) => { const yy = up ? y - (lines.length - 1 - i) * lh : y + i * lh, w = b.measureText(l).width, x = Math.round((W - w) / 2);
        b.fillStyle = "#000"; b.fillText(l, x + 1, yy + 1); b.fillStyle = color; b.fillText(l, x, yy); });
    };
    G.bubble = (x, y, text) => {   // "\n" in the text makes a two-line bubble (it grows upward); a very long line wraps; "" draws nothing
      if (!text) return;
      b.font = fontS; const lines = wrapText(b, text, W - 16), hh = 4 + 8 * lines.length, w = Math.ceil(Math.max(...lines.map(l => b.measureText(l).width))) + 8;
      const bx = clamp(Math.round(x - w / 2), 2, W - w - 2), by = Math.max(16, Math.round(y - hh));
      b.fillStyle = "#fff"; b.fillRect(bx, by, w, hh); b.fillStyle = "#000"; b.fillRect(bx, by, w, 1); b.fillRect(bx, by + hh - 1, w, 1); b.fillRect(bx, by, 1, hh); b.fillRect(bx + w - 1, by, 1, hh);
      lines.forEach((l, i) => b.fillText(l, bx + 4, by + 9 + 8 * i));
    };
    G.drawCoin = (x, y) => spr(b, (S.frame >> 4) % 4 === 3 ? SPR.coinThin : SPR.coin, x - 3, y - 3 + (((S.frame >> 4) & 1) ? 0 : -1), false);
    G.drawCaptain = (x, y, pose, flip) => { spr(b, pose === "run" ? SPR.capRun : SPR.cap, x - 7, y - 19, flip); spr(b, (S.frame >> 3) & 1 ? SPR.parrot : SPR.parrot2, flip ? x - 11 : x + 4, y - 15, flip); };
    // paint a Rex body sprite with kid palette + oversized hat. (x, y) is the top-left of the 10px-wide body.
    G.paintRex = paintRex;
    // Rex sprite for a state: stand, walk, jump, climb, hang. (x, y) is feet-center, matching the old 16px-tall body.
    G.drawRex = (state, x, y, flip, anim) => {
      let s = SPR.stand;
      if (state === "climb") { s = SPR.climb; flip = ((anim >> 3) & 1) === 1; }
      else if (state === "hang") { s = SPR.hang; flip = ((anim >> 3) & 1) === 1; }
      else if (state === "jump") s = SPR.jump;
      else if (state === "walk" && ((anim >> 3) & 1)) s = SPR.walk;
      G.paintRex(b, s, x - 5, y - 16, flip);
    };
    function drawDying() {
      const t = S.t, k = S.dieKind;
      if (k === "splash") {
        const sink = Math.min(16, t / 2);
        if (t < 34) { b.save(); b.beginPath(); b.rect(0, 0, W, rex.dy0 - 2); b.clip(); G.paintRex(b, SPR.jump, rex.dx0 - 5, rex.dy0 - 16 + sink, false); b.restore(); }
        b.fillStyle = "#e8f6ff"; for (let i = 0; i < 2; i++) { const r = (t * 0.5 + i * 6) % 18; b.fillRect(rex.dx0 - r, rex.dy0 - 1, 1, 1); b.fillRect(rex.dx0 + r, rex.dy0 - 1, 1, 1); b.fillRect(rex.dx0 - r * .7, rex.dy0 - 3, 2, 1); b.fillRect(rex.dx0 + r * .7, rex.dy0 - 3, 2, 1); }
        if (t < 40) for (let i = 0; i < 6; i++) { const a = -Math.PI / 2 + (i - 2.5) * 0.45, d = t * 0.9; spr(b, SPR.drop, rex.dx0 - 1 + Math.cos(a) * d, rex.dy0 - 6 + Math.sin(a) * d + t * t * 0.02, false); }
        if (t > 50 && t < 100) { G.paintRex(b, SPR.stand.slice(0, 7), rex.dx0 - 5, rex.dy0 - 7, false); for (let i = 0; i < 3; i++) { const a = t / 8 + i * 2.1; spr(b, SPR.star, rex.dx0 - 2 + Math.cos(a) * 7, rex.dy0 - 13 + Math.sin(a) * 2, false); } }
      } else if (k === "fall") {
        const y = rex.dy0 + Math.min(70, t * t * 0.06);
        if (t < 45) G.paintRex(b, SPR.jump, rex.dx0 - 5, y - 16, (t >> 3) & 1);
        else for (let i = 0; i < 3; i++) { const a = t / 8 + i * 2.1; spr(b, SPR.star, rex.dx0 - 2 + Math.cos(a) * 9, Math.min(H - 12, rex.dy0 + 40) + Math.sin(a) * 2, false); }
      } else {
        if (t < 40) { rex.hvy += 0.15; rex.hop = Math.min(0, rex.hop + rex.hvy); rex.dx0 = clamp(rex.dx0 + rex.hvx, 4, W - 4); }
        const ry = rex.dy0 + rex.hop - 16; G.paintRex(b, SPR.jump, rex.dx0 - 5, ry, false);
        for (let i = 0; i < 3; i++) { const a = t / 8 + i * 2.1; spr(b, SPR.star, rex.dx0 - 2 + Math.cos(a) * 7, ry - 6 + Math.sin(a) * 2, false); }
      }
      if (t > 6 && t < 70) G.centerText(S.dieText, 112, k === "splash" ? "#9fd3ff" : "#ffd23f");
    }
    function step() {
      if (S.ended) return;
      S.frame++; S.t++;
      S.fx.forEach(f => f.t++); S.fx = S.fx.filter(f => f.t < 45);
      if (input.jumpQ > 0 && S.mode !== "play") input.jumpQ--;
      if (hooks.always) hooks.always();
      if (S.mode === "ready") {   // the first READY of a level can run a short story beat (K.introFrames); a JUMP tap skips it
        const intro = !S.deaths && K.introFrames;
        if (intro && S.t > 20 && input.jumpQ > 0) { input.jumpTap = false; input.jumpQ = 0; G.setMode("play"); return; }
        // crossings: the very first press (key, tap or d-pad) ends READY and Rex moves at once (Joe 2026-12-02: he waited a second, then died)
        if (K.readyInput && (input.tap || input.jumpQ > 0 || (S.t >= (intro ? 12 : 6) && (input.left || input.right || input.up || input.down)))) { G.setMode("play"); return; }
        if (S.t >= (intro ? K.introFrames : K.readyFrames)) G.setMode("play"); return;
      }
      if (S.mode === "dying") {
        if (S.t >= K.dieFrames) { if (S.lives > 0) { hooks.respawn(); rex.inv = K.invulnFrames; input.tap = null; input.jumpQ = 0; G.setMode("ready"); } else G.setMode("over"); }
        return;
      }
      if (S.mode === "over") { if (S.t === K.overFrames) { S.ended = true; opts.onOutOfLives && opts.onOutOfLives(G.stats()); } return; }
      if (S.mode === "win") { if (S.t === 1) sfx("win"); if (hooks.winStep) hooks.winStep(S.t); if (S.t === K.winFrames) { S.ended = true; opts.onWin && opts.onWin(G.stats()); } return; }
      if (rex.inv > 0) rex.inv--;
      hooks.update();
      if (input.jumpQ > 0) input.jumpQ--;
    }
    function draw() {
      b.fillStyle = (layout.skin && layout.skin.clear) || "#0b1020"; b.fillRect(0, 0, W, H);   // never leave old frames behind see-through art
      hooks.drawWorld(b);
      if (S.mode === "dying") drawDying();
      else if (!(rex.inv > 0 && S.mode === "play" && (S.frame >> 2) & 1)) hooks.drawRex(b);
      if (hooks.drawFront) hooks.drawFront(b);
      if (S.mode === "win" && hooks.drawWin) hooks.drawWin(b, S.t);
      S.fx.forEach(f => {
        if (f.type === "text") { b.font = fontS; b.fillStyle = "#000"; b.fillText(f.text, f.x - 9, f.y - f.t / 3 + 1); b.fillStyle = "#ffd23f"; b.fillText(f.text, f.x - 10, f.y - f.t / 3); }
        else { b.fillStyle = "#fff6c8"; for (let i = 0; i < 6; i++) { const a = i * 1.05, d = f.t / 2; b.fillRect(Math.round(f.x + Math.cos(a) * d), Math.round(f.y + Math.sin(a) * d), 1, 1); } }
      });
      // hooks.tilt() (radians): the playfield is drawn tipped (e.g. the Danger Mountain mud slide runs downhill), the HUD stays level.
      // Looks only: positions and hits don't change. Scaled up a little so no corner shows.
      const tl = hooks.tilt ? hooks.tilt() : 0;
      if (tl) {
        if (!G.tiltBuf) { G.tiltBuf = document.createElement("canvas"); G.tiltBuf.width = W; G.tiltBuf.height = H; }
        const tc = G.tiltBuf.getContext("2d"); tc.clearRect(0, 0, W, H); tc.drawImage(buf, 0, 0);
        b.fillStyle = (layout.skin && layout.skin.sky && layout.skin.sky[0]) || "#0b1020"; b.fillRect(0, 0, W, H);
        const sc = Math.cos(Math.abs(tl)) + (Math.max(W, H) / Math.min(W, H)) * Math.sin(Math.abs(tl)) + 0.01;
        b.save(); b.translate(W / 2, H / 2); b.rotate(tl); b.scale(sc, sc); b.drawImage(G.tiltBuf, -W / 2, -H / 2); b.restore();
      }
      // HUD
      b.fillStyle = "rgba(0,0,0,.72)"; b.fillRect(0, 0, W, 13); b.font = font;
      spr(b, SPR.heart, 3, 3, false); b.fillStyle = "#fff"; b.fillText("x" + S.lives, 12, 10);
      hudCoins(b, opts, S.coins);
      if (hooks.hud) hooks.hud(b);
      const sc = String(RP ? opts.hudScore() : S.score).padStart(6, "0"); b.font = font; b.fillStyle = "#ffd23f"; b.fillText(sc, W - 4 - b.measureText(sc).width, 10);
      if (S.mode === "ready" && !(K.introFrames && !S.deaths && S.t < K.introFrames - 75)) { const ry = (hooks && hooks.readyY) || 120, TT = layout.title.toUpperCase(); b.font = font;
        const tn = wrapText(b, TT, TITLE_W).length - 1, up = ry - tn * 10 >= 24, dy = up ? 0 : tn * 10;   // a 2-line title grows up, or down (and READY! with it) when it would hit the HUD
        G.centerText(TT, ry, "#ffd23f", null, up, TITLE_W); G.centerText(S.deaths ? "TRY AGAIN!" : "READY!", ry + 14 + dy, "#fff"); if (layout.hint && !S.deaths) G.centerText(layout.hint, ry + 28 + dy, "#9fd3ff", "s"); }
      if (S.mode === "over") drawAwayTitle(b, W, S.t, H, layout.awayLines);
      if (S.mode === "win" && S.t > K.winFrames - 110) { G.centerText("STAGE CLEAR!", 128, "#ffd23f"); G.centerText(layout.winLine != null ? layout.winLine : "WELL DONE, REX!", 142, "#fff", "s"); }
      if (S.paused) { b.fillStyle = "rgba(0,0,0,.55)"; b.fillRect(0, 13, W, H - 13); G.centerText("PAUSED", 128, "#fff"); }
      // Joe t323u: keep "Level N: Name" at the top of arcade screens during play. The 13 px HUD is full, so a slim strip sits just under it.
      if (layout.title && S.mode !== "ready" && S.mode !== "over") {
        const TT = String(layout.title).toUpperCase();
        b.font = fontS;
        const tw = b.measureText(TT).width;
        b.fillStyle = "rgba(0,0,0,.62)";
        b.fillRect(0, 13, W, 8);
        b.fillStyle = "#ffd23f";
        b.fillText(TT, Math.round((W - tw) / 2), 19);
      }
      blitShake(ctx, buf, canvas, S.t, S.mode === "over");
    }
    let raf = 0, last = 0, acc = 0, alive = true;
    function loop(ts) {
      if (!alive) return; raf = requestAnimationFrame(loop);
      if (!last) last = ts; const dt = Math.min(0.25, (ts - last) / 1000); last = ts;
      if (!S.paused && !S.ended) { acc += dt; let n = 0; while (acc >= 1 / 60 && n < 5) { step(); acc -= 1 / 60; n++; } if (n === 5) acc = 0; }
      draw();
    }
    G.api = Object.assign({
      W, H, S, rex, input, layout, K,
      start() { draw(); raf = requestAnimationFrame(loop); },
      destroy() { alive = false; cancelAnimationFrame(raf); },
      pause() { S.paused = true; draw(); }, resume() { S.paused = false; last = 0; acc = 0; },
      pressJump() { input.jumpQ = 8; input.jumpTap = true; },
      pressDig() {},
      steps(n) { for (let i = 0; i < n; i++) step(); draw(); },
      draw, stats: G.stats
    }, hooks.api ? hooks.api(G) : {});
    return G;
  }
  // ---- the Black Factor's pirate look, shared by every scene it appears in (crossing, runner, climb, hold, backdrops) ----
  // Jolly Roger: a friendly white skull over crossed bones on black. Big 15x15 and small 11x9 versions.
  const JOLLY = ["...............", ".....WWWWW.....", "....WWWWWWW....", "....W..W..W....", "....WWW.WWW....", ".....WWWWW.....", ".....W.W.W.....",
    ".W...........W.", "..WW.......WW..", "....WW...WW....", "......WWW......", "....WW...WW....", "..WW.......WW..", ".W...........W.", "..............."];
  const JOLLY_S = ["...........", "....WWW....", "...W.W.W...", "...WWWWW...", "....W.W....", ".WW.....WW.", "...WWWWW...", ".WW.....WW.", "..........."];
  // flag: top-left at (x, y), pixel size p; t (frames) makes it wave; small = the 11x9 version
  function jollyRoger(c, x, y, p, t, small) {
    const G = small ? JOLLY_S : JOLLY; p = p || 1;
    for (let col = 0; col < G[0].length; col++) {
      const dy = t == null ? 0 : Math.round(Math.sin(col * 0.7 - t * 0.12) * (col / G[0].length) * 1.5);
      for (let row = 0; row < G.length; row++) { c.fillStyle = G[row][col] === "W" ? "#f2ecdc" : "#141414"; c.fillRect(x + col * p, y + (row + dy) * p, p, p); }
    }
  }
  const SAIL = { sail: "#3f3732", shade: "#24201c", seam: "#2f2925", patch: "#6e604c", emblem: "#b5a585" };   // weathered charcoal canvas
  // a big pirate sail: billows down in the middle, panel seams, a patch, optional faded skull-and-bones emblem
  function pirateSail(c, x, y, w, h, billow, pal, emblem) {
    pal = pal || SAIL; x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
    const step = Math.max(6, Math.round(w / 6));
    for (let i = 0; i < w; i++) { const bot = h + Math.round(Math.sin(i / Math.max(1, w - 1) * Math.PI) * (billow || 0));
      c.fillStyle = pal.sail; c.fillRect(x + i, y, 1, bot); c.fillStyle = pal.shade; c.fillRect(x + i, y + bot - 2, 1, 2); if (i % step === 0 && i) { c.fillStyle = pal.seam; c.fillRect(x + i, y, 1, bot - 2); } }
    c.fillStyle = pal.seam; c.fillRect(x, y + Math.round(h * 0.45), w, 1);
    c.fillStyle = pal.patch; c.fillRect(x + Math.round(w * 0.66), y + Math.round(h * 0.18), Math.max(2, Math.round(w * 0.13)), Math.max(2, Math.round(h * 0.16)));
    if (emblem) { const q = Math.max(1, Math.floor(Math.min(w / 15, h / 15) * 0.7)), ex = x + Math.round((w - 15 * q) / 2), ey = y + Math.round((h - 15 * q) / 2) + 1;
      for (let row = 0; row < 15; row++) for (let col = 0; col < 15; col++) if (JOLLY[row][col] === "W") { c.fillStyle = pal.emblem; c.fillRect(ex + col * q, ey + row * q, q, q); } }
  }
  // Countdown ticks (Joe 2026-12-01): from 10 s left down to 6 s one tick per second (at 10, 9, 8, 7, 6), then from 5 s down to 0.5 s
  // two ticks per second (5, 4.5, ... 0.5): 5 + 10 ticks, none at 0. Returns an id for the beat the remaining time t (seconds) is in; a
  // new id means "tick now". Every countdown asks with its REAL remaining time (never a frame count), so it stays steady on any device.
  function countdownBeat(t) {
    if (t > 10 || t <= 0) return null;
    return t > 5 ? "s" + Math.ceil(t) : "h" + (Math.ceil(t * 2) / 2);
  }
  return { hudCoins, CLOCK_X, CLOCK_Y, wrapText, TITLE_W, countdownBeat, W, H, PAL, REX_PAL, SPR, spr, paintRex, setDresser, seeded, clamp, makeGame, font, fontS, pixelFont, GLYPH5, drawAwayTitle, blitShake, FINAL_OVER_FRAMES: 84, jollyRoger, pirateSail, SAIL, JOLLY, JOLLY_S };
})();
/*KIT-END*/
