# Treasure Hold (landmark 3) and the Crystal Caves stand-in (landmark 8): every level is beaten by a search bot with the
# deckhands and rats awake (rewindable snapshots; the cave game is deterministic), then the found inputs are replayed on a
# fresh copy of the level from its start (must win with no lives lost). Also checks the new hold rules: crates dig like
# planks, trapdoors drop you, rats fall into holes, dozing deckhands are harmless, the intro line, and the footsteps ending.
# python3 qa/cave-levels.test.py [base_url]      env OUT=dir for shots (default /tmp/ffqa/)
import sys, os, io, base64, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18601/"
OUT = os.environ.get("OUT", "/tmp/ffqa/"); os.makedirs(OUT, exist_ok=True)
fails = []
def check(cond, msg):
    print(("  ok  " if cond else "  FAIL ") + msg)
    if not cond: fails.append(msg)

BOT_JS = r"""
({ beamW, seg, maxSegs, hs, nearW }) => {
  const a = __FF.arc;
  const ACTS = [[], ["left"], ["right"], ["up"], ["down"], ["digL"], ["digR"]];
  function dist() {
    // holes being dug count as open already (so a dig toward the gold scores right away); holes about to refill count as solid
    const HS = new Set(!hs ? [] : a.holes().filter(q => q.t < a.K.holeFrames - a.K.refillFrames).map(q => q.c + "," + q.r));
    const R = Object.assign({}, a.rules, { isSolid: (c, r) => a.rules.isSolid(c, r) && !HS.has(c + "," + r), holeOpen: (c, r) => HS.has(c + "," + r),
      supported: (c, r) => a.rules.isLadder(c, r) || a.rules.isRope(c, r) || (a.rules.isSolid(c, r + 1) && !HS.has(c + "," + (r + 1))) || a.rules.isLadder(c, r + 1) || r + 1 >= a.rules.ROWS });
    const left = a.gold.filter(g => !g.got), tg = new Set(left.map(g => g.c + "," + g.r));
    const sc = a.rex.p < 1 ? a.rex.tc : a.rex.c, sr = a.rex.p < 1 ? a.rex.tr : a.rex.r;
    const D = new Map([[sc + "," + sr, 0]]), q = [[0, sc, sr]];
    while (q.length) {
      q.sort((x, y) => x[0] - y[0]); const [d, c, r] = q.shift(); const k = c + "," + r;
      if (d > D.get(k)) continue;
      if (left.length ? tg.has(k) : r <= 0) return d;
      const out = [];
      if (!R.supported(c, r) && !R.isSolid(c, r + 1)) out.push([c, r + 1, 1]);
      else {
        if (!R.isSolid(c - 1, r)) out.push([c - 1, r, 1]); if (!R.isSolid(c + 1, r)) out.push([c + 1, r, 1]);
        if ((R.isLadder(c, r) || R.holeOpen(c, r)) && !R.isSolid(c, r - 1)) out.push([c, r - 1, 1]);
        if (!R.isSolid(c, r + 1) && (R.tile(c, r + 1) !== "." || R.isLadder(c, r) || R.isRope(c, r) || R.isLadder(c, r + 1))) out.push([c, r + 1, 1]);
        for (const dd of [-1, 1]) if (R.diggable(c + dd, r + 1) && !R.isSolid(c + dd, r) && !R.isLadder(c + dd, r) && !R.isRope(c, r)) out.push([c + dd, r + 1, 4]);
      }
      for (const [nc, nr, w] of out) { if (nr < 0 || nc < 0 || nc >= R.COLS || nr >= R.ROWS) continue; const nk = nc + "," + nr, nd = d + w; if (!D.has(nk) || nd < D.get(nk)) { D.set(nk, nd); q.push([nd, nc, nr]); } }
    }
    return 99;
  }
  const h = () => { const left = a.gold.filter(g => !g.got).length; const gs = a.guards().filter(g => g.poof <= 0 && g.trap <= 0);
    const near = gs.length ? Math.min(...gs.map(g => Math.abs(g.c - a.rex.c) + Math.abs(g.r - a.rex.r))) : 9; return -(left * 400 + dist() * 10) + Math.min(near, 5) * nearW; };
  const deaths0 = a.S.deaths;
  let beam = [{ sn: a.snapshot(), acts: [] }];
  for (let k = 0; k < maxSegs; k++) {
    const next = [], seen = new Set();
    for (const st of beam) for (let ai = 0; ai < ACTS.length; ai++) {
      a.restore(st.sn); const act = ACTS[ai];
      a.input.left = act.includes("left"); a.input.right = act.includes("right"); a.input.up = act.includes("up"); a.input.down = act.includes("down");
      if (act.includes("digL") && !a.pressDig(-1)) continue;
      if (act.includes("digR") && !a.pressDig(1)) continue;
      a.tick(seg);
      if (a.S.deaths > deaths0 || a.S.mode === "dying" || a.S.mode === "over") continue;
      const acts = st.acts.concat([ai]);
      if (a.S.mode === "win") return { acts, segs: k + 1 };
      const r = a.rex, key = [r.c, r.r, r.tc, r.tr, Math.round(r.p * 3), r.digT > 0 ? 1 : 0, a.gold.map(g => g.got ? 1 : 0).join(""),
        a.holes().map(q => q.c + ":" + q.r).sort().join(","), a.guards().map(g => g.c + ":" + g.r + ":" + g.tc + ":" + g.tr + ":" + (g.trap > 0 ? 1 : 0)).join(",")].join("|");
      if (seen.has(key)) continue; seen.add(key);
      next.push({ sn: a.snapshot(), acts, h: h() });
    }
    if (!next.length) { a.restore(beam[0].sn); return { acts: null, segs: k, stuck: true, rex: [a.rex.c, a.rex.r], left: a.gold.filter(g => !g.got).map(g => [g.c, g.r]), guards: a.guards().map(g => [g.c, g.r, g.kind]) }; }
    next.sort((p, q) => q.h - p.h); beam = next.slice(0, beamW);
  }
  if (beam[0]) a.restore(beam[0].sn);
  return { acts: null, segs: maxSegs, best: beam[0] && beam[0].h, rex: [a.rex.c, a.rex.r], left: a.gold.filter(g => !g.got).map(g => [g.c, g.r]), t: a.S.t };
}
"""
REPLAY_JS = r"""
({ acts, seg, start }) => {
  const a = __FF.arc, ACTS = [[], ["left"], ["right"], ["up"], ["down"], ["digL"], ["digR"]];
  a.restore(start);
  for (const ai of acts) { const act = ACTS[ai];
    a.input.left = act.includes("left"); a.input.right = act.includes("right"); a.input.up = act.includes("up"); a.input.down = act.includes("down");
    if (act.includes("digL")) a.pressDig(-1); if (act.includes("digR")) a.pressDig(1);
    a.steps(seg); if (a.S.mode !== "play") break; }
  return [a.S.mode, a.S.deaths, a.S.coins, a.gold.length];
}
"""
NAMES = ["1-lower-hold", "2-crate-stacks", "3-hammock-ropes", "4-cargo-maze"]
with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    page = br.new_page(viewport={"width": 1180, "height": 820}); errs = []
    page.add_init_script("localStorage.setItem('ff.intro.v1', '1')")
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(BASE); page.wait_for_timeout(1200)
    def open_level(stop, level, play=True):
        page.evaluate("([s, l]) => { __FF.Progress.cur || __FF.Progress.loginGuest(); const b = __FF.arcLevel(s, l); __FF.arcTest(b.engine, b.layout); }", [stop, level])
        page.wait_for_timeout(200); page.evaluate("__FF.arc.pause()")
        if play: page.evaluate("() => { const a = __FF.arc; let n = 0; while (a.S.mode !== 'play' && n++ < 400) a.steps(1); }")
    def snap(name):
        from PIL import Image
        url = page.evaluate("(() => { const a = __FF.arc, was = a.S.paused; a.S.paused = false; a.draw(); const u = document.getElementById('arcv').toDataURL('image/png'); a.S.paused = was; return u; })()")
        Image.open(io.BytesIO(base64.b64decode(url.split(",")[1]))).convert("RGB").resize((448, 512), Image.NEAREST).save(OUT + name, optimize=True)

    print("== every level won by the bot, deckhands and rats awake")
    for stop in (3, 8):
        for lv in (1, 2, 3, 4):
            open_level(stop, lv)
            info = page.evaluate("() => { const a = __FF.arc; return [a.layout.title, a.guards().length, a.guards().filter(g => g.kind === 'rat').length, a.gold.length]; }")
            start = page.evaluate("__FF.arc.snapshot()")
            for cfg in ({"hs": True, "nearW": 3, "beamW": 60}, {"hs": False, "nearW": 3, "beamW": 60}, {"hs": True, "nearW": 12, "beamW": 100}, {"hs": False, "nearW": 12, "beamW": 140}):
                page.evaluate("(s) => __FF.arc.restore(s)", start)
                res = page.evaluate(BOT_JS, dict(cfg, seg=6, maxSegs=900))
                if res["acts"]: break
            if not res["acts"]:
                check(False, "stop %d L%d %s: bot found a win (%s)" % (stop, lv, info[0], {k: v for k, v in res.items() if k != "acts"})); continue
            rp = page.evaluate(REPLAY_JS, {"acts": res["acts"], "seg": 6, "start": start})
            check(rp[0] == "win" and rp[1] == 0 and rp[2] == rp[3], "stop %d L%d %s (%d deckhands/rats, %d rats, %d gold): won in %.1f s, replayed from the start -> %s, lives lost %d, gold %d/%d"
                  % (stop, lv, info[0], info[1], info[2], info[3], res["segs"] * 6 / 60, rp[0], rp[1], rp[2], rp[3]))

    print("== hold rules")
    open_level(3, 2)
    r = page.evaluate("""() => { const a = __FF.arc; a.holdGuards(true); a.teleport(5, 6); a.steps(2); const ok = a.pressDig(1); a.steps(20);
      const open = a.rules.holeOpen(6, 7); a.input.right = true; a.steps(12); a.input.right = false; a.steps(30); return { ok, open, c: a.rex.c, r: a.rex.r, coins: a.S.coins }; }""")
    check(r["ok"] and r["open"] and r["c"] == 6 and r["r"] == 8 and r["coins"] >= 1, "Crate Stacks: dig a crate, drop into the first pocket and grab its gold (%s)" % r)
    r = page.evaluate("""() => { const a = __FF.arc; const ok = a.pressDig(1); a.steps(20); a.input.right = true; a.steps(12); a.input.right = false; a.steps(30); return { ok, c: a.rex.c, r: a.rex.r, coins: a.S.coins }; }""")
    check(r["ok"] and r["r"] == 10 and r["coins"] >= 2, "Crate Stacks: dig the second crate layer and drop to the gold below it (%s)" % r)
    open_level(3, 4)
    r = page.evaluate("""() => { const a = __FF.arc; a.holdGuards(true); a.teleport(4, 6); a.steps(2); a.input.right = true; a.steps(10); a.input.right = false; a.steps(40); return { c: a.rex.c, r: a.rex.r, mode: a.S.mode, tile: a.rules.tile(5, 7) }; }""")
    check(r["tile"] == "T" and r["r"] == 8 and r["mode"] == "play", "Cargo Maze: walking onto the trapdoor drops Rex into the gold vault (%s)" % r)
    open_level(3, 1)
    r = page.evaluate("""() => { const a = __FF.arc; const rat = a.guards().find(g => g.kind === 'rat'); a.guards().forEach(g => { if (g.kind !== 'rat') g.poof = 1e6; });
      a.teleport(5, 11); a.steps(2); a.rex.face = 1; const ok = a.pressDig(1); let trapped = false;
      for (let i = 0; i < 600 && !trapped; i++) { a.tick(1); if (rat.trap > 0) trapped = true; const rr = a.guards().find(g => g.kind === 'rat'); if (rr.trap > 0) trapped = true; }
      return { ok, trapped, mode: a.S.mode }; }""")
    check(r["trapped"] and r["mode"] == "play", "Lower Hold: the rat walks into a dug hole and gets stuck (%s)" % r)
    r = page.evaluate("""() => { const a = __FF.arc; const g = a.guards().find(q => q.kind !== 'rat'); g.poof = 0; g.nap = 500; a.teleport(g.c - 3, g.r); a.steps(1); g.nap = 500;
      a.rex.c = g.c; a.rex.tc = g.c; a.rex.r = g.r; a.rex.tr = g.r; a.rex.inv = 0; const d0 = a.S.deaths; a.tick(2); return { died: a.S.deaths > d0, nap: g.nap }; }""")
    check(not r["died"], "Lower Hold: a dozing deckhand is harmless (%s)" % r)
    open_level(3, 1, play=False)
    page.evaluate("__FF.arc.steps(60)"); snap("cave-L3-intro-bubble.png")
    r = page.evaluate("() => { const a = __FF.arc; return [a.S.mode, a.layout.intro, a.K.introFrames]; }")
    check(r[0] == "ready" and r[1].replace('\n', ' ') == "GRAB THE GOLD, THEN FIND PIRATE PETE!", "Lower Hold intro: Rex says 'Grab the gold, then find Pirate Pete!' (%s)" % r)
    page.evaluate("__FF.arc.pressJump(); __FF.arc.steps(2)")
    check(page.evaluate("__FF.arc.S.mode") == "play", "a tap (dig / JUMP) skips the intro")
    open_level(3, 4)
    page.evaluate("""() => { const a = __FF.arc; a.holdGuards(true); a.collectAllBut(0); a.applyCollected([]); }""")
    r = page.evaluate("""() => { const a = __FF.arc; a.gold.forEach(g => g.got = true); a.teleport(12, 3); a.steps(1); a.applyCollected([]); a.input.up = true; let n = 0; while (a.S.mode === 'play' && n++ < 400) a.steps(1); a.input.up = false;
      return { mode: a.S.mode, foot: a.layout.footsteps, win: a.K.winFrames }; }""")
    check(r["mode"] == "win" and r["foot"], "Cargo Maze: all gold + exit ladder -> win scene with Pete's footsteps (%s)" % r)
    page.evaluate("__FF.arc.steps(100)"); snap("cave-L3-end-footsteps.png")
    check(page.evaluate("__FF.arc.peteWin && __FF.arc.peteWin()") is None, "Pete never appears in the hold")
    check(not errs, "no page errors (%s)" % errs[:3])
    br.close()
print("\nFAILED: %d" % len(fails) if fails else "\nALL OK")
sys.exit(1 if fails else 0)
