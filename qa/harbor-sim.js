// Harbor (levels 46-49) simulated player, run INSIDE the page on the real engine (no mocks): qa/harbor-levels.test.py and qa/harbor-sim.py load this file.
// (skill) -> a human-ish rower: looks at what the lanes will do for 'look' frames, decides every 'react' frames, and slips 'err' of the time.
(function () {
  const T = 16, W = 224, PAD = 3;
  const SKILLS = {   // react = frames between decisions; slack = extra frames of clear water the rower wants after landing; err = chance of a wrong tap
    expert:  { react: 3,  slack: 3, err: 0 },
    good:    { react: 9,  slack: 4, err: 0.03 },
    average: { react: 18, slack: 5, err: 0.07 },
    slow:    { react: 30, slack: 6, err: 0.12 },
    novice:  { react: 40, slack: 0, err: 0.16 }
  };
  function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function trial(skillName, seed, opt) {
    opt = opt || {}; const sk = SKILLS[skillName], rnd = mulberry(seed), a = __FF.arc, K = a.K, L = a.layout, rex = a.rex, S = a.S, rows = L.rows || 14;
    const lane = r => (L.lanes || []).find(l => l.row === r);
    S.lives = opt.lives || 3;
    const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
    // exact copy of the engine's rules for one idle-after-the-first-frame look ahead. returns "ok" | "dead" | "win" | "blocked" (the hop never started)
    function look(s0, act, H) {
      const s = { row: s0.row, x: s0.x, hop: s0.hop ? Object.assign({}, s0.hop) : null }; let clk = s0.clk;
      for (let f = 0; f < H; f++) {
        clk++;
        if (s.hop) { s.hop.t++; const u = Math.min(1, s.hop.t / K.hopFrames); s.x = s.hop.fx + (s.hop.tx - s.hop.fx) * u; if (s.hop.t >= K.hopFrames) { s.row = s.hop.tr; s.x = s.hop.tx; s.hop = null; if (s.row === 0) return "win"; } continue; }
        if (f === 0 && act) {
          const d = DIRS[act], nr = s.row + d[1], nx = s.x + d[0] * T;
          if (nr < 0 || nr >= rows || nx < 4 || nx > W - 4) return "blocked";
          if (a.hopBlockedAt(nr, nx, clk + K.hopFrames)) return "blocked";
          const tcol = Math.round((nx - 8) / T), l2 = lane(nr), snap = d[0] || nr === 0 || (l2 && l2.dock);
          s.hop = { fx: s.x, fr: s.row, tx: snap ? tcol * T + 8 : nx, tr: nr, t: 1 }; continue;
        }
        const l = lane(s.row);
        if (l && l.current) s.x += l.current * K.speedMul;
        if (l && l.items) { const its = a.laneItemsAt(s.row, clk); if (its.some(it => s.x + 5 > it.x + PAD && s.x - 5 < it.x + it.len - PAD)) return "dead"; }
        if (s.x < 3 || s.x > W - 3) s.x = Math.max(4, Math.min(W - 4, s.x));
      }
      return "ok";
    }
    // the next barrier above: a dock row or the goal; returns the x it is easiest to reach
    function targetX() {
      for (let r = rex.row - 1; r >= 0; r--) {
        const l = lane(r); let gaps = null;
        if (r === 0) gaps = L.goal.cols; else if (l && l.dock) gaps = l.dock.gaps;
        if (gaps) { let best = null; gaps.forEach(c => { const gx = c * T + 8; if (best == null || Math.abs(gx - rex.x) < Math.abs(best - rex.x)) best = gx; }); return { x: best, row: r }; }
      }
      return null;
    }
    let play = 0, lastDec = -999, deaths = 0, lastLives = S.lives, guard = 0, blockedHops = 0;
    while (guard++ < 40000) {
      const m = S.mode;
      if (m === "win") return { won: true, deaths, secs: play / 60 };
      if (m === "over" || S.ended) return { won: false, deaths: deaths + (S.lives < lastLives ? lastLives - S.lives : 0), secs: play / 60 };
      if (S.lives < lastLives) { deaths += lastLives - S.lives; lastLives = S.lives; if (opt.log) opt.log.push([S.dieKind, S.dieText, rex.row, Math.round(rex.x), a.now(), play]); }
      if (m !== "play") { a.stepOnly(1); continue; }
      play++;
      if (!rex.hop && play - lastDec >= sk.react) {
        lastDec = play;
        const st = { row: rex.row, x: rex.x, hop: null, clk: a.now() };
        let act = null;
        if (rnd() < sk.err) act = ["up", "left", "right", "down", null][Math.floor(rnd() * 5)];
        else {
          const tgt = targetX(), safe = {};
          const tryA = k => (k in safe) ? safe[k] : (safe[k] = look(st, k, K.hopFrames + sk.react + sk.slack));
          const side = tgt && Math.abs(tgt.x - rex.x) > 5 ? (tgt.x > rex.x ? "right" : "left") : null;
          const upDelay = tgt && tgt.row === rex.row - 1 && side;   // the barrier is right above and we are not lined up: line up first
          if (!upDelay && (tryA("up") === "ok" || tryA("up") === "win")) act = "up";
          else if (side && tryA(side) === "ok") act = side;
          else if (tryA(null) === "ok") act = null;
          else { const alts = ["up", "left", "right", "down"].filter(k => tryA(k) === "ok" || tryA(k) === "win"); act = alts.length ? alts[Math.floor(rnd() * alts.length)] : (["up", "left", "right", "down"][Math.floor(rnd() * 4)]); }
        }
        if (act) { const before = rex.row; a.input.tap = act; a.stepOnly(1); if (!rex.hop && S.mode === "play") blockedHops++; continue; }
      }
      a.stepOnly(1);
    }
    return { won: false, deaths, secs: play / 60, stuck: true };
  }
  return { trial, SKILLS };
})()
