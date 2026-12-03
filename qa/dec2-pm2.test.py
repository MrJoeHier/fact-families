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
    ev(START, [7, 4]); page.wait_for_timeout(100)

    print("== done")
    check(not errs, "no page errors (%s)" % errs[:2])
print("FAILS:", fails) if fails else print("ALL OK")
sys.exit(1 if fails else 0)
