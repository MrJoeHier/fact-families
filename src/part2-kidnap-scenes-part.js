/* ===== PART 2 kidnapping cutscene: the two scenes (village, then harbor). Animation = f(line index, ticks since that line began), so it always matches the text. ===== */
const P2K_RAID = (() => {
  const A = P2K, R = A.R, cl = A.clamp, lerp = A.lerp, ease = A.ease, PW = A.PIRATES;
  const tracker = which => { const s = { t0: [], last: 0 }; return (t, L) => { const li = Math.max(0, SC[which].lines.indexOf(L)); if (t < s.last) s.t0 = []; s.last = t; if (s.t0[li] == null) s.t0[li] = t; return [li, t - s.t0[li]]; }; };
  const frame = (x, dir) => Math.floor((dir > 0 ? x : -x) / 5.5) & 3;
  // cartoon flames: a flickering orange / gold / yellow tongue sitting on (x, y); sz = height in px
  const flame = (b, x, y, sz, t, sd) => { const f = ((t >> 2) + sd) % 4, h = sz + [0, 2, 1, 3][f], w = Math.max(3, Math.round(sz * 0.7));
    R(b, x - (w >> 1), y - h, w, h, "#e8501a"); R(b, x - (w >> 1) + 1, y - h + 2, w - 2, h - 2, "#ff8a1a"); R(b, x - (w >> 2), y - Math.round(h * 0.6), Math.max(1, w >> 1), Math.round(h * 0.6), "#ffd23f");
    R(b, x - 1 + (f & 1), y - h - 2, 2, 2, "#ff8a1a"); R(b, x - (w >> 1) + (f >> 1), y - h + 1, 1, 2, "#ffb22a"); R(b, x - 1, y - 2, 2, 2, "#fff2a8"); };
  const FIRES = [[18, 62, 7, 0], [34, 53, 9, 2], [47, 63, 6, 5], [190, 58, 7, 1], [207, 50, 9, 3], [222, 60, 6, 6], [100, 66, 5, 4]], WFIRES = [[19, 86, 5, 1], [42, 86, 4, 3], [188, 86, 5, 2], [217, 86, 4, 0]];   // + flames in the windows   // roofs (left cottage, right cottage) and the market stall awning
  const clouds = (b, t) => { A.cloud(b, ((t * 0.12 + 20) % 330) - 40, 14, 1.2); A.cloud(b, ((t * 0.08 + 170) % 330) - 40, 30, 1); A.cloud(b, ((t * 0.1 + 260) % 330) - 40, 8, 0.9); };
  const beat = (n, was) => ({ who: "narr", name: "", text: "", beat: n, was });   // a silent beat (Joe 12/15): the picture plays, no text box; 'was' = the old line
  const bub = (b, x, y, txt, t, W) => { if (((t >> 3) & 3) !== 3) P2Art.bubble(b, x, y, txt, W || 256); };

  /* ---- scene 1: the village. line 0: the pirates swarm in; line 1: they lift her; line 2: they carry her off to the docks ---- */
  const trk1 = tracker(0);
  function village(b, t, W, H, L) {
    const [li, dt] = trk1(t, L), XP = 125, GY = 119;
    b.drawImage(A.villageBG(), 0, 0); clouds(b, t);
    // Joe 12/15: the village is BURNING after the raid - an orange glow over the sky and houses, flickering roof and window fires, dark smoke drifting up and out to sea
    const glow = 0.16 + 0.05 * Math.sin(t / 7) + 0.03 * Math.sin(t / 3.1);
    b.fillStyle = "rgba(255,110,30," + glow.toFixed(3) + ")"; b.fillRect(0, 0, 256, 104);
    b.fillStyle = "rgba(255,150,40," + (glow * 0.6).toFixed(3) + ")"; b.fillRect(0, 44, 70, 60); b.fillRect(170, 42, 66, 62);
    FIRES.forEach(([fx, fy, sz, sd]) => {   // smoke first (behind the flames): puffs rise and drift right with the sea wind
      for (let k = 0; k < 14; k++) { const s = (t * 0.45 + k * 4.5 + sd * 13) % 63, r = 3 + s / 6, a = Math.max(0, 0.6 - s / 105);
        b.fillStyle = "rgba(52,50,56," + a.toFixed(2) + ")"; b.fillRect(Math.round(fx + s * 0.55 + Math.sin((s + sd * 5) / 6) * 2 - r / 2), Math.round(fy - sz - 2 - s * 0.85 - r / 2), Math.round(r), Math.round(r)); } });
    FIRES.concat(WFIRES).forEach(([fx, fy, sz, sd]) => flame(b, fx, fy, sz, t, sd));
    const walk = li === 0 ? 0 : li === 1 ? cl(dt - 34, 0, 60) : 60 + dt * 1.0, xg = XP + walk, moving = li >= 1 && dt > 34 || li >= 2;
    // Princess: at first she waters flowers by the well; then she is lifted and carried
    if (li >= 1 && dt > 8) { R(b, 118, GY - 4, 9, 4, "#8a5a2b"); R(b, 118, GY - 5, 9, 1, "#c8a870"); R(b, 123, GY - 2, 3, 3, "#e8503a"); R(b, 113, GY, 3, 3, "#e8503a"); R(b, 129, GY - 1, 3, 3, "#e8503a"); }   // her dropped basket and apples
    const pr = (x, y) => { P2Art.princess(b, x, y, ((t >> 4) & 1) === 1, false); };
    const P = (who, x, flip, o) => A.pirate(b, x, GY, flip, Object.assign({ who, t }, o));
    // arrivals
    const xa = li === 0 ? lerp(-24, XP - 15, dt / 118) : xg - 15, xb = li === 0 ? lerp(292, XP + 15, dt / 118) : xg + 15, xl = li === 0 ? lerp(292, XP + 37, (dt - 40) / 112) : xg + 37;
    const lift = li === 0 ? 0 : li === 1 ? (dt < 8 ? 0 : dt < 20 ? 1 : 2) : 2;
    if (lift === 0) { pr(XP, GY); }
    if (lift === 0 && li === 0 && dt > 105) bub(b, XP + 6, GY - 22, "!?", t, 256);
    const aMove = li === 0 ? dt < 118 : moving, bMove = li === 0 ? dt < 118 : moving, lMove = li === 0 ? dt > 40 && dt < 152 : moving;
    P(PW.one, xl, !(li >= 1 && dt >= 10), { f: lMove ? frame(xl, li === 0 ? -1 : 1) : 4, arms: "cut" });
    P(PW.two, xb, !(li >= 1 && dt >= 30), { f: bMove ? frame(xb, li === 0 ? -1 : 1) : 4, arms: lift ? "carryL" : "swing" });
    P(PW.three, xa, false, { f: aMove ? frame(xa, 1) : 4, arms: lift ? "carryR" : "swing" });
    if (lift === 1) pr(XP, GY - 5);
    if (lift === 2) A.carried(b, xg, GY - 10 - ((t >> 4) & 1), t);
    if (lift === 2 && ((t >> 3) & 3) !== 3) P2Art.bubble(b, xg + 4, GY - 26, "HELP!", 256);
  }

  /* ---- scene 2: the harbor. 0 they carry her to the ship; 1 Bart laughs, the plank is hauled up; 2 she cries for help; 3 Reginald runs in and shouts; 4 Bart mocks him; 5 the ship sails away ---- */
  const trk2 = tracker(1);
  function harbor(b, t, W, H, L) {
    const [li, dt] = trk2(t, L), bobAt = tt => Math.round(Math.sin(tt / 24) * 1.2), bob = bobAt(t);
    // ship position: docked, then slowly leaves, then sails off the right edge
    const sx = li <= 1 ? 124 : li === 2 ? lerp(124, 130, ease(dt / 120)) : li === 3 ? lerp(130, 140, dt / 160) : li === 4 ? lerp(140, 150, dt / 200) : lerp(150, 340, Math.pow(cl(dt / 300, 0, 1), 1.6));
    const sailing = li >= 2;
    b.drawImage(A.harborBG(), 0, 0); clouds(b, t); A.drawSea(b, t);
    for (let i = 0; i < 2; i++) { const gx = (t * 0.5 + i * 130) % 300 - 20, gy = 22 + i * 14 + Math.sin(t / 10 + i) * 3; R(b, gx, gy, 3, 1, "#fff"); R(b, gx + 3, gy - 1 + ((t >> 3) & 1), 2, 1, "#fff"); R(b, gx - 2, gy - 1 + ((t >> 3) & 1), 2, 1, "#fff"); }
    const deckY = A.drawShip(b, sx, t, bob);
    // deck-relative crew (from line 1 on), chest and Bart
    const grp = xg => ({ a: xg - 15, p: xg, b: xg + 15, l: xg + 37 });
    const onDeck = li >= 1, rel = { a: 13, p: 28, b: 43, l: 64, bart: 88 };
    const hoist = li === 1 ? ease((dt - 30) / 70) : li >= 2 ? 1 : 0;
    // Bart, always on deck, a big captain; he laughs, then mocks from line 4
    const bartArm = li >= 4 ? "wave" : li >= 1 ? "hips" : "down";
    A.bart(b, sx + rel.bart, deckY, li >= 3, bartArm, t + 1);
    const mockTurn = li >= 4 && ((t >> 6) & 1) === 0;   // from line 4 on, Bart's bubble and the princess's take turns
    if (li === 1 && dt > 12 && ((t >> 3) & 3) !== 3) P2Art.bubble(b, sx + rel.bart, deckY - 30, "HAR HAR!", 256);
    if (mockTurn && sx + rel.bart < 236 && ((t >> 3) & 3) !== 3) P2Art.bubble(b, sx + rel.bart - 6, deckY - 30, ((t >> 7) & 1) ? "CATCH ME!" : "HAR HAR HAR!", 256);
    // stage 0: the group climbs the pier and the gangplank
    const xgAt = li === 0 ? (dt < 175 ? lerp(-40, 100, dt / 175) : lerp(100, 152, (dt - 175) / 95)) : 152;
    const yAt = x => { const k = cl((x - 116) / 20, 0, 1); return A.PIER + (deckY - A.PIER) * k; };
    // far-side layers first: pier, water, then the people on the pier/plank
    A.pier(b, t); A.water(b, t);
    if (sailing) { for (let i = 0; i < 7; i++) { const k = (t * 0.6 + i * 9) % 26; R(b, sx + 104 - i * 2 + (k >> 3), A.WATER - 1 + (i & 1), 5, 1, "#f4fbff"); R(b, sx + 8 - k * 1.3 - i * 7, A.WATER + 1 + (i % 3) * 2, 8 - (k >> 3), 1, "rgba(244,251,255,.8)"); } }
    // gangplank: lies from the pier to the deck, then is hauled up against the ship's side
    const pivX = sx + 12, pivY = deckY;
    const a0 = Math.atan2(A.PIER - deckY, 116 - pivX), a1 = Math.atan2(-18, -3);
    if (!sailing && li < 1) A.plank(b, pivX, pivY, a0, Math.hypot(pivX - 116, deckY - A.PIER) + 2);
    else A.plank(b, pivX, pivY, hoist < 1 ? a0 + (a1 - a0) * hoist + (a0 + (a1 - a0) * hoist > Math.PI ? 0 : 0) : a1, 20);
    const pirateAt = (who, x, y, flip, o) => A.pirate(b, x, y, flip, Object.assign({ who, t }, o));
    if (li === 0) {
      const g = grp(xgAt), mv = dt < 270;
      const put = dt > 240;   // she is set down on deck
      const fa = A.PIER, ya = yAt(g.a), yb = yAt(g.b), yl = yAt(g.l), yp = yAt(g.p);
      pirateAt(PW.three, g.a, ya, false, { f: mv ? (Math.floor(g.a / 5.5) & 3) : 4, arms: put ? "idle" : "carryR" });
      pirateAt(PW.two, g.b, yb, false, { f: mv ? (Math.floor(g.b / 5.5) & 3) : 4, arms: put ? "idle" : "carryL" });
      pirateAt(PW.one, g.l, yl, false, { f: mv ? (Math.floor(g.l / 5.5) & 3) : 4, arms: "cut" });
      if (put) P2Art.princess(b, g.p, yp, ((t >> 4) & 1) === 1, false);
      else { A.carried(b, g.p, yp - 10 - ((t >> 4) & 1), t); }
      if (!put && dt > 15 && ((t >> 3) & 3) !== 3) P2Art.bubble(b, g.p + 4, yp - 26, "HELP!", 256);
      if (put && dt > 255 && ((t >> 3) & 3) !== 3) P2Art.bubble(b, g.p + 2, yp - 24, "HELP!", 256);
    } else {
      const wave = ((t >> 4) & 1) === 1;
      const faceL = li >= 3;
      const jig = li >= 4 ? ((t >> 3) & 1) : 0;
      pirateAt(PW.three, sx + rel.a, deckY, faceL, { f: 4, arms: li === 1 && hoist < 1 && dt > 20 ? (((t >> 3) & 1) ? "up" : "idle") : "idle" });
      pirateAt(PW.two, sx + rel.b, deckY, faceL, { f: 4, arms: li >= 4 ? "fist" : "idle" });
      pirateAt(PW.one, sx + rel.l, deckY - jig, faceL, { f: 4, arms: "cut" });
      P2Art.princess(b, sx + rel.p, deckY, wave, li >= 3);
      if (li >= 2 && (li < 4 || !mockTurn) && ((t >> 3) & 3) !== 3 && sx + rel.p < 236) P2Art.bubble(b, sx + rel.p + 2, deckY - 24, li === 2 ? "HELP! HELP!" : "HELP!", 256);
      else if (li === 1 && dt > 40 && ((t >> 3) & 3) !== 3) P2Art.bubble(b, sx + rel.p + 2, deckY - 24, "HELP!", 256);
    }
    // young Reginald runs along the pier from the left (line 3), shouts at the ship, then stands at the end (lines 4, 5)
    if (li >= 3) {
      const rx = li === 3 ? lerp(-14, 106, dt / 105) : 106, run = li === 3 && dt < 105;
      A.reginald(b, rx, A.PIER, false, run ? Math.floor(rx / 5) & 3 : 0, run ? {} : { stand: true, shout: ((t >> 4) & 3) !== 3, up: li >= 4 && (t >> 3) % 7 === 0 ? 2 : 0 });
      if (!run && ((t >> 3) & 3) !== 3 && (li === 3 || li === 4 && dt < 140)) P2Art.bubble(b, rx + 6, A.PIER - 22, li === 3 ? "STOP!" : "HEY! WAIT!", 256);
    }
  }
  const SC = [
    { draw: village, delay: 22, lines: [
      beat(170, "One sunny morning, Barnacle Bart's pirates swarmed into the village, waving their cutlasses!"),
      beat(100, "PRINCESS ROSABELLA: Help! Let go of me!"),   // the HELP! bubble in the picture says it
      beat(120, "They carried her away toward the docks, where Bart's ship was waiting.")] },
    { draw: harbor, delay: 22, lines: [
      beat(290, "Up the gangplank they marched, and onto Barnacle Bart's ship."),
      { who: "bart", name: "BARNACLE BART", text: "HAR HAR! Welcome aboard, me beauty! Haul up the plank, ye scurvy dogs!" },
      beat(130, "PRINCESS ROSABELLA: Help! Somebody help me!"),   // the HELP! bubble says it
      beat(150, "YOUNG REGINALD: Stop! Bring back Princess Rosabella, Barnacle Bart!"),   // the STOP! bubble says it
      { who: "bart", name: "BARNACLE BART", text: "Har har! Catch me if ye can, landlubber! Yer legs be quick, but me sails be quicker!" },
      beat(300, "Bart's ship sailed west, past Port Town, toward the far lands. Reginald set out after it...")] }];
  return SC;
})();
