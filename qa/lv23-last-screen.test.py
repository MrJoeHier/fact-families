# Level 23 (LM6.3 Jungle Gauntlet) last screen, Joe t340u: half as many coconuts, none on the start ledge, none while Rex swings or flies.
# Every other screen / level keeps its old coconut settings.  python3 qa/lv23-last-screen.test.py [base_url]
import sys, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18601/"
fails = []
def check(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
START = "([s, l]) => { __FF.Progress.cur || __FF.Progress.loginGuest(); __FF.arcCleanup(); const b = __FF.arcLevel(s, l); __FF.arcTest(b.engine, b.layout); __FF.arc.destroy(); let n = 0; while (__FF.arc.S.mode !== 'play' && n++ < 800) __FF.arc.steps(1); }"
# count throws over N frames with Rex parked at x (invulnerable), and the most coconuts ever on the start ledge
RATE = """([scr, x, N]) => { const a = __FF.arc; a.teleport(scr, x); a.rex.inv = 1e9; a.setTime(1e5); let th = 0, onLedge = 0, prev = a.barrelList().map(b => b.live);
  for (let i = 0; i < N; i++) { a.steps(1); a.barrelList().forEach((b, k) => { if (b.live && !prev[k]) th++; prev[k] = b.live; if (b.live && b.x < 40 && b.y > 150) onLedge++; }); } return { perSec: th / (N / 60), onLedge }; }"""
with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"]); page = br.new_context().new_page(); page.add_init_script("localStorage.setItem('ff.intro.v1', '1')")
    page.goto(BASE); page.wait_for_timeout(1200)
    page.evaluate(START, [6, 3])
    lay = page.evaluate("() => __FF.arc.layout.screens.map(s => s.barrels && s.barrels.kind === 'coconut' ? [s.barrels.count, s.barrels.gap == null ? null : s.barrels.gap, !!s.safe] : null)")
    check(lay[5] == [5, 200, True] and lay[1] == [6, None, False] and lay[3] == [6, None, False], "only the last screen has the slow coconuts + safe ledge; the other coconut screens are unchanged %s" % lay)
    old = page.evaluate(RATE, [3, 130, 7200]); new = page.evaluate(RATE, [5, 110, 7200])
    check(0.8 < new["perSec"] < 1.1, "last screen throws %.2f/s (it was 1.8/s; the level's other coconut screen still throws %.2f/s)" % (new["perSec"], old["perSec"]))
    ledge = page.evaluate(RATE, [5, 20, 3000])
    check(ledge["perSec"] == 0 and ledge["onLedge"] == 0, "Rex on the start ledge for 50 s: no coconut thrown, none on the ledge %s" % ledge)
    air = page.evaluate("""() => { const a = __FF.arc; a.teleport(5, 30); a.rex.inv = 1e9; a.setTime(1e5); for (let i = 0; i < 400; i++) a.steps(1); while (a.S.frame % 150 !== 60) a.steps(1); a.input.right = true; a.pressJump(); let th = 0, prev = a.barrelList().map(b => b.live), hung = 0, sw = 0;
      for (let i = 0; i < 90; i++) { a.steps(1); if (a.rex.state === 'hang') hung++; if (a.rex.state !== 'ground') sw++; a.barrelList().forEach((b, k) => { if (b.live && !prev[k]) th++; prev[k] = b.live; }); } return { th, hung, sw }; }""")
    check(air["hung"] > 20 and air["th"] == 0, "no coconut thrown while Rex swings or flies %s" % air)
    pop = page.evaluate("() => { const a = __FF.arc; a.teleport(5, 90); a.rex.inv = 1e9; a.setTime(1e5); a.clearBarrels(); a.dropCoconutAt(60, 190, -1.9); for (let i = 0; i < 80; i++) a.steps(1); return a.barrelList().filter(b => b.live && b.x < 40).length; }")
    check(pop == 0, "a coconut rolling toward the ledge pops at its lip (live on the ledge: %d)" % pop)
    br.close()
print("ALL OK" if not fails else "FAILED: %d" % len(fails)); sys.exit(1 if fails else 0)
