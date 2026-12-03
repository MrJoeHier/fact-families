# Joe's Dec 2 afternoon playtest, leftover Batch B QA: python3 qa/dec2-pm2.test.py [base_url]   screenshots -> $OUT
# 1 LM7 boulders/coconuts roll down through every ledge and always take a ladder when Rex is near it; 2 LM7 mountain goats; 3 LM6/LM9 runs are longer
import sys, os, functools, json
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18711/"
OUT = os.environ.get("OUT", "/tmp/ffqa/"); os.makedirs(OUT, exist_ok=True)
fails = []
def check(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    ctx = br.new_context(viewport={"width": 1000, "height": 900}, device_scale_factor=1)
    page = ctx.new_page(); page.add_init_script("localStorage.setItem('ff.intro.v1', '1')"); errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(BASE + "?debug=1"); page.wait_for_timeout(1200); ev = page.evaluate
    ev("__FF.reset(); __FF.guest()")
    START = "([s, l]) => { __FF.Progress.cur || __FF.Progress.loginGuest(); __FF.arcCleanup(); const b = __FF.arcLevel(s, l); __FF.arcTest(b.engine, b.layout); __FF.arc.destroy(); let n = 0; while (__FF.arc.S.mode !== 'play' && n++ < 800) __FF.arc.steps(1); __FF.arc.rex.inv = 99999; __FF.arc.holdThrows(true); }"

    print("== 1 LM7: balls roll down every ledge and drop down a ladder whenever Rex is near it")
    for lv in (1, 2, 3, 4):
        ev(START, [7, lv])
        r = ev("""() => { const a = __FF.arc; a.holdThrows(false); a.K.throwEvery = 30; a.K.maxBalls = 12; a.clearBalls(); const last = {}, exits = {}; let spawned = 0;
          for (let t = 0; t < 5000; t++) { a.steps(1); const bs = a.snapshot().S.balls; spawned = Math.max(spawned, bs.length); bs.forEach(b => { last[b.id] = b.floor; }); const ids = new Set(bs.map(b => b.id));
            Object.keys(last).forEach(id => { if (!ids.has(+id)) { exits[last[id]] = (exits[last[id]] || 0) + 1; delete last[id]; } }); }
          return { exits, edgeDrop: a.K.edgeDrop, near: a.K.ladderNear }; }""")
        ex = r["exits"]
        check(r["edgeDrop"] and r["near"] and list(ex.keys()) == ["0"] and ex["0"] >= 20, "level %d: %s balls all rolled down to the bottom ledge before leaving (exits by ledge: %s)" % (lv, ex.get("0"), ex))
        ev(START, [7, lv])
        r = ev("""() => { const a = __FF.arc; const Ls = a.layout.ladders.filter(L => !L.broken); let took = 0, tot = 0;
          for (const L of Ls) for (let k = 0; k < 3; k++) { a.clearBalls(); const f = a.floors[L.b]; a.spawnBallAt(Math.max(f.x1 + 1, Math.min(f.x2 - 1, L.x - 12)), L.b, 1); a.teleport(L.x, L.a); a.rex.inv = 99999;
            let seen = false; for (let i = 0; i < 40; i++) { a.steps(1); const b = a.snapshot().S.balls[0]; if (b && b.state === 'ladder') { seen = true; break; } } tot++; if (seen) took++; }
          return [took, tot]; }""")
        check(r[1] > 0 and r[0] == r[1], "level %d: a ball that rolls past a ladder with Rex near it always drops down it (%d of %d)" % (lv, r[0], r[1]))
    print("== 2 LM7: mountain goats trot along the ledges; a bump like any other hazard; jump them; only on Danger Mountain's cliff")
    for lv in (1, 2, 3, 4):
        ev(START, [7, lv]); r = ev("""() => { const a = __FF.arc; a.rex.inv = 0; const f = a.rex.floor; a.holdThrows(true); a.K.gullEvery = 0; let n = 0, g0 = null; a.rex.x = 112; while (n++ < 900) { a.steps(1); a.rex.inv = 99999; const g = a.snapshot().S.goats[0]; if (g) { g0 = { n, x: g.x, dir: g.dir, floor: g.floor }; break; } }
          const x1 = g0 && a.snapshot().S.goats[0].x; for (let i = 0; i < 30; i++) a.steps(1); const g1 = a.snapshot().S.goats[0]; return { g0, moved: g1 ? Math.round((g1.x - x1) * g0.dir) : null, every: a.K.goatEvery, floor: f }; }""")
        check(r["g0"] and r["g0"]["n"] < r["every"] and r["moved"] > 15, "level %d: a goat appears after %s frames (goatEvery %s) and trots %s px toward Rex in 0.5 s" % (lv, r["g0"] and r["g0"]["n"], r["every"], r["moved"]))
    ev(START, [7, 2])
    r = ev("""() => { const a = __FF.arc; a.holdThrows(true); a.K.gullEvery = 0; a.rex.inv = 0; const f = a.rex.floor, L = a.lives !== undefined ? 0 : 0; const lives = a.S.lives; a.teleport(112, f); a.spawnGoatAt(112, f, 1); for (let i = 0; i < 3; i++) a.steps(1); return { lives0: lives, lives: a.S.lives, mode: a.S.mode }; }""")
    check(r["mode"] == "dying" and r["lives"] == r["lives0"] - 1, "a goat bumps Rex like any hazard: one life, no more (%s)" % r)
    ev(START, [7, 2])
    r = ev("""() => { const a = __FF.arc; a.holdThrows(true); a.K.gullEvery = 0; a.rex.inv = 0; a.K.goatEvery = 1e9; const f = a.rex.floor, lives = a.S.lives; a.teleport(120, f); a.spawnGoatAt(150, f, -1); let jumped = false;
      for (let i = 0; i < 90; i++) { const g = a.snapshot().S.goats[0]; if (g && !jumped && g.x - a.rex.x < 13) { a.pressJump(); jumped = true; } a.steps(1); } return { lives0: lives, lives: a.S.lives, mode: a.S.mode, jumped }; }""")
    check(r["jumped"] and r["mode"] == "play" and r["lives"] == r["lives0"], "jumping over a goat is safe (%s)" % r)
    ev("""() => { __FF.arcCleanup(); const b = __FF.arcLevel(7, 1); __FF.arcTest(b.engine, b.layout); }"""); page.wait_for_timeout(300)
    ev("""() => { const a = __FF.arc; let n = 0; while (a.S.mode !== 'play' && n++ < 800) a.steps(1); a.holdThrows(true); a.K.gullEvery = 0; a.K.goatEvery = 1e9; a.rex.inv = 99999; const f = 2; a.teleport(a.floors[f].x1 + 20, f); a.spawnGoatAt(a.floors[f].x1 + 100, f, -1); a.S.paused = false; }""")
    page.wait_for_timeout(500)
    page.locator("canvas").first.screenshot(path=OUT + "lm7-goat.png")
    for stop, lv in ((4, 1), (4, 4), (6, 1), (9, 1), (7, 1)):
        ev(START.replace(" __FF.arc.holdThrows(true);", ""), [stop, lv]); check(bool(ev("__FF.arc.K.goatEvery")) == (stop == 7), "LM%d.%d goats %s" % (stop, lv, "yes" if stop == 7 else "none"))

    print("== done")
    check(not errs, "no page errors (%s)" % errs[:2])
print("FAILS:", fails) if fails else print("ALL OK")
sys.exit(1 if fails else 0)
