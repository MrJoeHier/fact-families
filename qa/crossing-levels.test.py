# Crossing redesign QA: each of the 4 levels (every Crossing landmark) is solvable by a planner and the hazards behave.
# python3 qa/crossing-levels.test.py [base_url]   screenshots -> $OUT (default /workspace/fact-families/qa/)
import sys, os, json, functools, base64, io
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18461/"
import os
OUT = os.environ.get("OUT", "/tmp/ffqa/")
fails = []
def check(cond, msg):
    print(("  ok  " if cond else "  FAIL ") + msg)
    if not cond: fails.append(msg)

# planner: breadth-first over frames using the engine's own look-ahead probes (platformAt/hazardAt/groundOk with a clock value),
# then the plan is played on the real engine frame by frame.
PLAN_JS = r"""
(maxFrames) => {
  const a = __FF.arc, K = a.K, c0 = a.clock(), T = 16, W = 224;
  const lane = r => a.laneAt(r);
  const feetDirs = [["up", 0, -1], ["left", -1, 0], ["right", 1, 0], ["down", 0, 1]];
  let cur = [{ row: a.rex.row, x: a.rex.x, hop: null, p: -1, act: null }], hist = [];
  for (let k = 1; k <= maxFrames; k++) {
    const clk = c0 + k, next = new Map(), lvl = [];
    for (let si = 0; si < cur.length; si++) {
      const s = cur[si], opts = s.hop ? [null] : [null].concat(feetDirs);
      for (const o of opts) {
        let row = s.row, x = s.x, hop = s.hop ? Object.assign({}, s.hop) : null, landed = false, dead = false, win = false;
        if (o && !hop) { const nr = row + o[2], nx = x + o[1] * T; if (nr < 0 || nr > 12 || nx < 6 || nx > W - 6) continue; hop = { fx: x, fr: row, tx: nx, tr: nr, t: 0 }; }
        if (hop) {
          hop.t++; hop.tx += a.carry(hop.tr, hop.tx, clk);
          x = hop.fx + (hop.tx - hop.fx) * hop.t / K.hopFrames;
          if (hop.t >= K.hopFrames) { row = hop.tr; x = hop.tx; hop = null; landed = true; }
        }
        if (!hop) {
          const g = a.groundOk(row, x, clk); if (g !== "ok") dead = true;
          else if (row === 0 && landed) win = true;
          else { const l = lane(row); if (l && l.type === "water") { x += a.carry(row, x, clk); const pl = a.platformAt(row, x, clk); if (!pl || pl.head || x < K.edgeKill || x > W - K.edgeKill) dead = true; else if (landed && l.leap && a.leapH(row, pl.i, clk) > 3) dead = true; } }   // (Dec 2 pm: landing on a dolphin that is in the air = splash)
        }
        if (!dead && !win) { const hr = hop ? Math.round(hop.fr + (hop.tr - hop.fr) * hop.t / K.hopFrames) : row; if (a.hazardAt(hr, x, clk) != null) dead = true; }
        if (dead) continue;
        const ns = { row, x, hop, p: si, act: o ? o[0] : null };
        if (win) { hist.push(lvl.concat([ns])); const acts = []; let f = hist.length - 1, st = ns; while (f >= 0) { acts.push(st.act); if (f === 0) break; st = hist[f - 1][st.p]; f--; } acts.reverse(); return { frames: k, acts }; }
        const key = row + "|" + Math.round(x) + "|" + (hop ? hop.t + "," + hop.tr + "," + Math.round(hop.tx) : "");
        if (!next.has(key)) { next.set(key, lvl.length); lvl.push(ns); }
      }
    }
    if (!lvl.length) return { frames: k, acts: null, stuck: true };
    // keep the search small: prefer states furthest up the screen
    lvl.sort((p, q) => p.row - q.row); if (lvl.length > 6000) lvl.length = 6000;
    hist.push(lvl); cur = lvl;
  }
  return { frames: maxFrames, acts: null };
}
"""
LEVEL_NAMES = {1: "street", 2: "docks", 3: "wharf", 4: "ship"}
with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    ctx = br.new_context(viewport={"width": 1180, "height": 820}, has_touch=True, device_scale_factor=2)
    page = ctx.new_page(); page.add_init_script("localStorage.setItem('ff.intro.v1', '1')"); errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    page.goto(BASE); page.wait_for_timeout(1200)
    def snap(name, h=None):   # copy the canvas right after a draw (before the paused loop redraws "PAUSED")
        from PIL import Image
        url = page.evaluate("(() => { const a = __FF.arc, was = a.S.paused; a.S.paused = false; a.draw(); const u = document.getElementById('arcv').toDataURL('image/png'); a.S.paused = was; return u; })()")
        im = Image.open(io.BytesIO(base64.b64decode(url.split(",")[1])))
        if h: im = im.crop((0, 0, im.width, int(im.height * h / 256)))
        im.save(OUT + name)
    def open_level(stop, level):
        page.evaluate("([s, l]) => { __FF.Progress.cur || __FF.Progress.loginGuest(); const b = __FF.arcLevel(s, l); __FF.arcTest(b.engine, b.layout); }", [stop, level])
        page.wait_for_timeout(250)
        page.evaluate("__FF.arc.pause()")
        page.evaluate("() => { const a = __FF.arc; let n = 0; while (a.S.mode !== 'play' && n++ < 200) a.steps(1); }")
    # ---- routing: every Crossing landmark level gets the right layout ----
    for lv in (1, 2, 3, 4):
        g = page.evaluate("([s, l]) => { const b = __FF.arcLevel(s, l), L = __FF.ARCADE_LAYOUTS[b.engine][b.layout]; return [b.engine, L.goal && L.goal.type, L.title, L.knobs.speedMul, L.lanes.map(q => q.type + (q.tide ? '~' : '') + (q.wave ? 'W' : '') + (q.dive ? 'D' : '') + (q.fins ? 'J' : '')).join(' ')]; }", [5, lv])
        want = {1: "Level 17: Floating Wreckage (1 of 4)", 2: "Level 18: Shark Waters (2 of 4)", 3: "Level 19: Wreckage Field (3 of 4)", 4: "Level 20: The Surf Zone (4 of 4)"}[lv]
        check(g[0] == "crossing" and g[1] == "beach" and g[2] == want and ("~" not in g[4]) and (("W" in g[4]) == (lv == 4)) and (("D" in g[4] and "J" in g[4]) == (lv == 3)),
              "Shipwreck Reef level %d -> %s, beach goal, speed x%s (%s)" % (lv, g[2], g[3], g[4]))
    for lv in (1, 2, 3, 4):
        g = page.evaluate("([s, l]) => { const b = __FF.arcLevel(s, l), L = __FF.ARCADE_LAYOUTS[b.engine][b.layout]; return [b.engine, L.goal && L.goal.type, L.title, L.knobs.speedMul, L.lanes.map(q => q.kind || q.type).join(' '), L.lanes.some(q => q.gators), L.lanes.some(q => q.leap), L.lanes.some(q => q.whirl), L.lanes.some(q => q.fins && q.fins.kind === 'shark'), L.lanes.some(q => q.tide), L.lanes.some(q => q.wave)]; }", [10, lv])
        want = {1: "Level 37: Open Lagoon (1 of 4)", 2: "Level 38: Gator Channel (2 of 4)", 3: "Level 39: Sandbar Shallows (3 of 4)", 4: "Level 40: Catch Pete (4 of 4)"}[lv]   # Joe 2026-12-02 t254 reorder
        check(g[0] == "crossing" and g[1] == ("rowboat" if lv == 4 else "mangrove") and g[2] == want and g[5] and g[6] and g[7] and g[8] and g[9] == (lv >= 3) and g[10] == (lv == 4),
              "Shark Lagoon level %d -> %s, %s goal, speed x%s, gators %s, dolphins %s, whirlpools %s, shark fins %s, sandbars %s, surf %s" % (lv, g[2], g[1], g[3], g[5], g[6], g[7], g[8], g[9], g[10]))
    for stop in (1,):
        for lv in (1, 2, 3, 4):
            g = page.evaluate("([s, l]) => { const b = __FF.arcLevel(s, l), L = __FF.ARCADE_LAYOUTS[b.engine][b.layout]; return [b.engine, L.goal && L.goal.type, L.hint, L.knobs.speedMul, L.lanes.some(q => q.dive), L.lanes.some(q => q.gators), L.lanes.some(q => q.swing), (L.goal && L.goal.ship && L.goal.ship.name) || '']; }", [stop, lv])
            want_goal = {1: "street", 2: "dock", 3: "dock", 4: "ship"}[lv]
            nets = lv == 4; gators = False
            check(g[0] == "crossing" and g[1] == want_goal and g[4] == (lv >= 3) and g[5] == gators and g[6] == nets and (g[7] == "BLACK FACTOR") == (stop == 1 and lv == 4),
                  "stop %d level %d -> %s (%s, speed x%s, nets %s, gators %s, hull name '%s')" % (stop, lv, want_goal, g[2], g[3], g[6], g[5], g[7]))
    # ---- winnable: plan + play each level at every Crossing landmark ----
    for stop in (1, 5, 10):
        for lv in (1, 2, 3, 4):
            open_level(stop, lv)
            if stop == 10 and lv == 1: page.evaluate("() => { const a = __FF.arc; a.setTime(30); }")
            plan = page.evaluate(PLAN_JS, 1400)
            if not plan["acts"]:
                check(False, "stop %d level %d: planner found a way across (%s)" % (stop, lv, plan)); continue
            res = page.evaluate("(acts) => { const a = __FF.arc; for (const d of acts) { if (d) a.input.tap = d; a.steps(1); if (a.S.mode !== 'play') break; } let n = 0; while (a.S.mode === 'play' && n++ < 5) a.steps(1); return [a.S.mode, a.S.deaths, a.timeLeft(), a.S.dieText]; }", plan["acts"])
            check(res[0] == "win", "stop %d level %d: real engine wins following the plan (%d frames, %.1f s left, mode %s %s)" % (stop, lv, plan["frames"], res[2], res[0], res[3]))
    # ---- Shipwreck Reef mechanics ----
    # levels 1 and 2 are all sea (Joe t234u): no sandbar rows, no crabs; level 2 keeps its shark fins, level 1 has diving sea turtles
    for lv in (1, 2):
        info = page.evaluate("([s, l]) => { const b = __FF.arcLevel(s, l), L = __FF.ARCADE_LAYOUTS[b.engine][b.layout]; return { rows: L.lanes.length, land: L.lanes.filter(q => q.type !== 'water').length, crabs: L.lanes.filter(q => q.kind === 'crab' || (q.fins && q.fins.kind === 'crab')).length, sharks: L.lanes.filter(q => q.fins && !q.fins.kind).length, divers: L.lanes.filter(q => q.kind === 'seaturtle' && q.dive).length, barrels: L.lanes.filter(q => q.kind === 'barrels').length }; }", [5, lv])
        check(info["rows"] == 11 and info["land"] == 0 and info["crabs"] == 0 and (info["sharks"] >= 3 if lv == 2 else info["divers"] >= 2 and info["barrels"] >= 2 and info["sharks"] == 0), "Shipwreck Reef level %d is all sea, no crabs (%s)" % (lv, info))
    # level 3: the top-row crabs go the opposite way from the crates below them (Joe t234u)
    info = page.evaluate("() => { const L = __FF.ARCADE_LAYOUTS.crossing.reefWreckField; return [L.lanes[0].kind, L.lanes[0].dir, L.lanes[1].kind, L.lanes[1].dir]; }")
    check(info == ["crab", 1, "crates", -1], "Wreckage Field: top-row crabs (dir 1) run opposite to the crates below (dir -1) %s" % info)
    # sinking wreckage (L3 row 3, items 0 and 2 sink; item 1 never does)
    open_level(5, 3)
    r = page.evaluate("""() => { const a = __FF.arc, R = 3, l = a.laneAt(R); let c = a.clock();
      for (let k = 0; k < 2000; k++) { if (a.diveState(R, 0, c + k) === 'up' && a.diveState(R, 0, c + k - 1) !== 'up') { c = c + k; break; } }
      for (let k = 0; k < 2000; k++) { const x = a.items(R, c + k)[0]; if (x > 8 && x < 60 && a.diveState(R, 0, c + k) === 'up') { c = c + k; break; } }
      a.setClock(c); a.teleportX(a.items(R)[0] + l.len / 2, R); a.rex.inv = 0; let warnAlive = false, n = 0;
      while (a.S.mode === 'play' && n++ < 800) { a.steps(1); if (a.diveState(R, 0) === 'warn' && a.S.mode === 'play') warnAlive = true; }
      return { mode: a.S.mode, text: a.S.dieText, warnAlive }; }""")
    check(r["mode"] == "dying" and r["text"] in ("GLUG!", "SPLASH!") and r["warnAlive"], "sinking wreckage: safe while it bubbles, then it sinks (%s)" % r)
    # jellyfish (L3 row 4): soft BOOP, splash animation
    open_level(5, 3)
    r = page.evaluate("""() => { const a = __FF.arc, R = 4, fx = a.laneAt(R).fins; let c = a.clock(); for (let k = 0; k < 4000; k++) { const P = fx.count * fx.spacing; const v = (((fx.offset + fx.dir * fx.speed * a.K.speedMul * (c + k)) % P) + P) % P - fx.len + fx.len / 2; if (v > 30 && v < 190 && a.platformAt(R, v, c + k)) { a.setClock(c + k); a.teleportX(v, R); a.rex.inv = 0; a.steps(1); break; } } return { mode: a.S.mode, text: a.S.dieText, kind: a.S.dieKind }; }""")
    check(r["mode"] == "dying" and r["text"] == "BOOP!", "jellyfish gives a soft BOOP (%s)" % r)
    # big waves (L4 row 6 sand): calm is safe, the foam warning is safe, the sweep = WHOOSH
    open_level(5, 4)
    r = page.evaluate("""() => { const a = __FF.arc, R = 6, c0 = a.clock(); let c = c0; for (let k = 0; k < 600; k++) if (a.waveState(R, c0 + k) === 'warn' && a.waveState(R, c0 + k - 1) === 'calm') { c = c0 + k; break; }
      a.setClock(c); a.teleportX(100, R); a.rex.inv = 0; let warnAlive = false, n = 0; while (a.S.mode === 'play' && n++ < 400) { a.steps(1); if (a.waveState(R) === 'warn' && a.S.mode === 'play') warnAlive = true; }
      return { mode: a.S.mode, text: a.S.dieText, warnAlive, n }; }""")
    check(r["mode"] == "dying" and r["text"] == "WHOOSH!" and r["warnAlive"], "big wave: foam warning first, then it sweeps the lane (%s)" % r)
    # sea turtle ride (L4 row 11): carries Rex for 3 s
    open_level(5, 4)
    r = page.evaluate("""() => { const a = __FF.arc, R = 11, l = a.laneAt(R); let c = a.clock(); for (let k = 0; k < 3000; k++) { const x = a.items(R, c + k)[0]; if (x > 4 && x < 30) { a.setClock(c + k); break; } }
      a.teleportX(a.items(R)[0] + l.len / 2, R); a.rex.inv = 0; const x0 = a.rex.x; let n = 0; while (a.S.mode === 'play' && n++ < 180) a.steps(1); return { mode: a.S.mode, moved: Math.round(a.rex.x - x0) }; }""")
    check(r["mode"] == "play" and r["moved"] > 30, "a sea turtle carries Rex for 3 s (%s)" % r)
    # crabs on a sandbar bonk (L3 row 1, the one next to the beach)
    open_level(5, 3)
    r = page.evaluate("""() => { const a = __FF.arc, R = 1, l = a.laneAt(R); let c = a.clock(); for (let k = 0; k < 3000; k++) { const x = a.items(R, c + k)[0]; if (x > 40 && x < 160) { a.setClock(c + k); break; } }
      a.teleportX(a.items(R)[0] + l.len / 2, R); a.rex.inv = 0; a.steps(1); return { mode: a.S.mode, text: a.S.dieText }; }""")
    check(r["mode"] == "dying" and r["text"] == "BONK!", "a crab on the sandbar bonks Rex (%s)" % r)
    # ---- screenshots, one per level (stop 2), mid-play ----
    for lv in (1, 2, 3, 4):
        open_level(1, lv); page.evaluate("() => { const a = __FF.arc; a.steps(150); a.teleport(7, 12); a.holdTraffic(true); a.S.paused = false; a.draw(); }"); page.wait_for_timeout(100)
        page.locator("#arcv").screenshot(path=OUT + "crossing-L%d-%s.png" % (lv, LEVEL_NAMES[lv]))
    # ---- hazards ----
    # turtles (fish wharf row 4: items 0 and 2 dive, item 1 never does)
    open_level(1, 3)
    r = page.evaluate("""() => { const a = __FF.arc, R = 4, l = a.laneAt(R);
      // find a clock where item 0 just surfaced and stand on it
      let c = a.clock(); for (let k = 0; k < 2000; k++) { if (a.diveState(R, 0, c + k) === 'up' && a.diveState(R, 0, c + k - 1) !== 'up') { c = c + k; break; } }
      a.setClock(c); const xs = a.items(R); a.teleportX(xs[0] + l.len / 2, R); a.rex.inv = 0;
      const log = []; let warnAlive = false, n = 0;
      while (a.S.mode === 'play' && n++ < 800) { a.steps(1); const st = a.diveState(R, 0); if (st === 'warn' && a.S.mode === 'play') warnAlive = true; log.push(st); }
      return { mode: a.S.mode, text: a.S.dieText, warnAlive, stateAtDeath: a.diveState(R, 0, a.clock()), frames: n }; }""")
    check(r["mode"] == "dying" and r["text"] == "GLUG!" and r["warnAlive"] and r["stateAtDeath"] == "under", "turtle: safe while it bobs (warning), GLUG only once it is under (%s)" % r)
    open_level(1, 3)
    r = page.evaluate("""() => { const a = __FF.arc, R = 4, l = a.laneAt(R), c0 = a.clock(); let solid = true;
      for (let k = 0; k < l.dive.period * 2; k++) { const xs = a.items(R, c0 + k); if (!a.platformAt(R, xs[1] + l.len / 2, c0 + k)) solid = false; }
      // and ride it for real: wait until it is at the left side, then stand on it for 150 frames
      let c = c0; for (let k = 0; k < 3000; k++) { const x = a.items(R, c0 + k)[1]; if (x > 10 && x < 40) { c = c0 + k; break; } }
      a.setClock(c); const xs = a.items(R); a.teleportX(xs[1] + l.len / 2, R); a.rex.inv = 0;
      let n = 0; while (a.S.mode === 'play' && n++ < 150) { a.steps(1); } return { mode: a.S.mode, solid, n }; }""")
    check(r["mode"] == "play" and r["solid"], "turtle that never dives carries Rex a full dive cycle (%s)" % r)
    # screenshot: a diving turtle mid-warning and one under
    open_level(1, 3)
    page.evaluate("""() => { const a = __FF.arc, R = 4; let c = a.clock(); for (let k = 0; k < 2000; k++) if (a.diveState(R, 0, c + k) === 'warn' && a.diveState(R, 2, c + k) === 'under') { a.setClock(c + k); break; } a.holdTraffic(true); a.teleport(7, 11); a.steps(1); a.S.paused = false; }"""); page.wait_for_timeout(100)
    page.locator("#arcv").screenshot(path=OUT + "crossing-turtles-dive.png")
    # swinging cargo nets (Port Town Chase level 4, rows 1 and 5): ride one for 3 s, it carries Rex both ways and he stays safe
    open_level(1, 4)
    r = page.evaluate("""() => { const a = __FF.arc, R = 5, l = a.laneAt(R); a.holdTraffic(false); const xs = a.items(R); a.teleportX(xs[1] + l.len / 2, R); a.rex.inv = 0;
      let n = 0, mn = 1e9, mx = -1e9; while (a.S.mode === 'play' && n++ < 180) { a.steps(1); mn = Math.min(mn, a.rex.x); mx = Math.max(mx, a.rex.x); }
      const off = a.rex.x - (a.items(R)[1] + l.len / 2); return { mode: a.S.mode, span: Math.round(mx - mn), off: Math.round(off * 10) / 10 }; }""")
    check(r["mode"] == "play" and r["span"] > 20 and abs(r["off"]) < 1, "a swinging net carries Rex side to side and he stays on it for 3 s (%s)" % r)
    open_level(1, 4)
    r = page.evaluate("""() => { const a = __FF.arc, R = 5, l = a.laneAt(R), xs = a.items(R); let gap = xs[1] - 12; a.teleportX(gap, R); a.rex.inv = 0; a.steps(1); return { mode: a.S.mode, text: a.S.dieText }; }""")
    check(r["mode"] == "dying" and r["text"] == "SPLASH!", "missing the nets = splash (%s)" % r)
    # log gators live in Shark Lagoon (Sandbar Shallows, level 3 row 4: items 0 and 2 are gators; row 10 item 0 is a plain log)
    open_level(10, 3)
    r = page.evaluate("""() => { const a = __FF.arc, R = 4, l = a.laneAt(R), c0 = a.clock(); let c = c0; for (let k = 0; k < 3000; k++) { const x = a.items(R, c0 + k)[0]; if (x > 10 && x < 40) { c = c0 + k; break; } }
      a.setClock(c); const xs = a.items(R), back = l.dir > 0 ? xs[0] + 14 : xs[0] + l.len - 14;
      a.teleportX(back, R); a.rex.inv = 0; let n = 0; while (a.S.mode === 'play' && n++ < 120) a.steps(1); return { mode: a.S.mode, n }; }""")
    check(r["mode"] == "play", "gator back is rideable for 2 s (%s)" % r)
    open_level(10, 3)
    r = page.evaluate("""() => { const a = __FF.arc, R = 4, l = a.laneAt(R); let c = a.clock(); for (let k = 0; k < 3000; k++) { const x = a.items(R, c + k)[0]; if (x > 10 && x < 100) { a.setClock(c + k); break; } } const xs = a.items(R), head = l.dir > 0 ? xs[0] + l.len - 6 : xs[0] + 6;
      // hop onto the head from the row below: stand still on row 6 barrels? simpler: freeze traffic, place Rex on row 6 under the head, hop up
      a.setClock(a.clock()); a.teleportX(head, R); a.rex.inv = 0; a.steps(1); return { mode: a.S.mode, text: a.S.dieText }; }""")
    check(r["mode"] == "dying" and r["text"] == "CHOMP!", "landing on a gator head = CHOMP (%s)" % r)
    open_level(10, 3)
    r = page.evaluate("""() => { const a = __FF.arc, R = 10, l = a.laneAt(R); let c = a.clock(); for (let k = 0; k < 3000; k++) { const x = a.items(R, c + k)[0]; if (x > 90 && x < 140) { a.setClock(c + k); break; } } const xs = a.items(R), mid = l.dir > 0 ? xs[0] + l.len - 6 : xs[0] + 6;
      a.teleportX(mid, R); a.rex.inv = 0; let n = 0; while (a.S.mode === 'play' && n++ < 60) a.steps(1); return { mode: a.S.mode }; }""")
    check(r["mode"] == "play", "a plain log's front end is still safe (only gators bite) (%s)" % r)
    # sharks still bump
    open_level(1, 4)
    r = page.evaluate("""() => { const a = __FF.arc, R = 2; let c = a.clock(); for (let k = 0; k < 4000; k++) { const fx = a.laneAt(R).fins; const P = fx.count * fx.spacing; const v = (((fx.offset + fx.dir * fx.speed * a.K.speedMul * (c + k)) % P) + P) % P - fx.len + fx.len / 2; if (v > 40 && v < 190 && a.platformAt(R, v, c + k)) { a.setClock(c + k); a.teleportX(v, R); a.rex.inv = 0; a.steps(1); break; } } return { mode: a.S.mode, text: a.S.dieText }; }""")
    check(r["mode"] == "dying" and r["text"] == "BUMP!", "shark fin bumps Rex off (%s)" % r)
    # ship: flat deck wins, curved ends slip, past the hull = splash
    def ship_try(x):
        open_level(1, 4)
        return page.evaluate("""(x) => { const a = __FF.arc; let c = a.clock(); for (let k = 0; k < 4000; k++) if (a.platformAt(1, x, c + k) && a.platformAt(1, x, c + k + 1)) { a.setClock(c + k); break; }
          a.teleportX(x, 1); a.rex.inv = 0; a.input.tap = 'up'; let n = 0; while (a.S.mode === 'play' && n++ < 30) a.steps(1); return { mode: a.S.mode, text: a.S.dieText, rise: a.shipRise(a.rex.x) }; }""", x)
    for x, want, label in ((112, ("win", None), "middle of the deck"), (60, ("win", None), "deck edge by the stern curve"), (34, ("dying", "SLIP!"), "curved stern end"), (190, ("dying", "SLIP!"), "curved bow end"), (12, ("dying", "SPLASH!"), "past the hull")):
        r = ship_try(x)
        check(r["mode"] == want[0] and (want[1] is None or r["text"] == want[1]), "ship %s (x=%d): %s" % (label, x, r))
    # close-up of the ship
    open_level(1, 4); page.evaluate("() => { const a = __FF.arc; a.teleport(7, 8); a.holdTraffic(true); a.S.paused = false; a.draw(); }"); page.wait_for_timeout(100)
    page.locator("#arcv").screenshot(path=OUT + "crossing-ship-full.png")
    b = page.locator("#arcv").bounding_box(); sc = b["width"] / 224
    page.screenshot(path=OUT + "crossing-ship-closeup.png", clip={"x": b["x"], "y": b["y"] + 4 * sc, "width": b["width"], "height": 66 * sc})
    # slip moment
    open_level(1, 4)
    page.evaluate("""() => { const a = __FF.arc, x = 190; let c = a.clock(); for (let k = 0; k < 4000; k++) if (a.platformAt(1, x, c + k)) { a.setClock(c + k); break; } a.teleportX(x, 1); a.rex.inv = 0; a.input.tap = 'up'; a.steps(22); a.S.paused = false; a.draw(); a.S.paused = true; }""")
    snap("crossing-ship-slip.png", 130)
    # gator chomp moment (Shark Lagoon level 3)
    open_level(10, 3)
    page.evaluate("""() => { const a = __FF.arc, R = 4, l = a.laneAt(R), xs = a.items(R); a.teleportX(l.dir > 0 ? xs[0] + l.len - 6 : xs[0] + 6, R); a.rex.inv = 0; a.steps(14); a.S.paused = false; a.draw(); a.S.paused = true; }""")
    snap("crossing-gator-chomp.png")
    # touch (Joe t383u): no HOP button on crossings; the Up arrow of the keyboard-style pad hops forward one row
    open_level(1, 1); page.evaluate("__FF.arc.resume(); __FF.arc.holdTraffic(true)")
    check(page.locator("#jumpb").count() == 0, "no HOP button on a crossing")
    ub = page.locator("#dpad .kk.u").bounding_box(); cdp = ctx.new_cdp_session(page)
    row0 = page.evaluate("__FF.arc.rex.row")
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": ub["x"] + ub["width"] / 2, "y": ub["y"] + ub["height"] / 2, "id": 1}]})
    page.wait_for_timeout(120); cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []}); page.wait_for_timeout(300)
    check(page.evaluate("__FF.arc.rex.row") == row0 - 1, "tapping the Up arrow on iPad hops Rex forward one row")
    check(not errs, "no page errors (%s)" % errs[:3])
    br.close()
print("\nFAILED: %d" % len(fails) if fails else "\nALL OK")
sys.exit(1 if fails else 0)
