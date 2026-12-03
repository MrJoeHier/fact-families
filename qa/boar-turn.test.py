# Boars (LM6.3 Jungle Gauntlet, LM6.4 Boar Charge): after charging past Rex a boar keeps going off the left of the screen, turns there and charges back;
# it is not removed at the left edge, and only one boar is alive at a time (Joe t242u/t243u).   python3 qa/boar-turn.test.py [base_url]
import sys, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18601/"
fails = []
def check(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
START = "([s, l]) => { __FF.Progress.cur || __FF.Progress.loginGuest(); __FF.arcCleanup(); const b = __FF.arcLevel(s, l); __FF.arcTest(b.engine, b.layout); __FF.arc.destroy(); let n = 0; while (__FF.arc.S.mode !== 'play' && n++ < 800) __FF.arc.steps(1); }"
RUN = """(i) => { const a = __FF.arc; a.teleport(i, 100); a.rex.inv = 1e9; let maxLive = 0, minTurn = null, offLeftLive = false, back = false, gone = false, second = false, turnedOnScreen = false;
  for (let f = 0; f < 2000; f++) { a.rex.x = 100; a.steps(1); const L = a.barrelList().filter(b => b.live); maxLive = Math.max(maxLive, L.length);
    L.forEach(b => { if (b.turned && minTurn === null) minTurn = b.x; if (!b.turned && b.x < -12) offLeftLive = true; if (b.turned && b.x > 0 && b.x < 224) back = true; });
    if (back && !L.length) gone = true; if (gone && L.length) { second = true; break; } }
  return { maxLive, minTurn, offLeftLive, back, gone, second }; }"""
with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"]); page = br.new_context().new_page(); page.add_init_script("localStorage.setItem('ff.intro.v1', '1')")
    page.goto(BASE); page.wait_for_timeout(1200)
    for lv, scr in ((3, 0), (3, 2), (4, 0), (4, 2)):
        page.evaluate(START, [6, lv]); r = page.evaluate(RUN, scr)
        check(r["offLeftLive"] and r["minTurn"] is not None and r["minTurn"] < -40 and r["back"] and r["gone"] and r["second"] and r["maxLive"] == 1,
              "LM6.%d screen %d: boar runs off the left (not removed), turns at x=%s off-screen, charges back, leaves right, next boar only then; max alive %s" % (lv, scr + 1, r["minTurn"], r["maxLive"]))
    k = page.evaluate("() => ['jungleGauntlet'].map(k => __FF.ARCADE_LAYOUTS.runner[k].screens.filter(s => s.barrels && s.barrels.kind === 'boar').map(s => [s.barrels.count, s.barrels.speed]))[0]")
    check(k == [[1, 1.5], [1, 1.6], [1, 1.6]], "LM6.3 boar speeds are the original 1.5 / 1.6 (one boar each) %s" % k)
    br.close()
print("ALL OK" if not fails else "FAILED: %d" % len(fails)); sys.exit(1 if fails else 0)
