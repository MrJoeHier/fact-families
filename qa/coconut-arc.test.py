# LM6.1 River Crossing: the monkey lobs coconuts up in a little arc and the throws vary in length (Joe t235u); other monkeys unchanged.
# python3 qa/coconut-arc.test.py [base_url]
import sys, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18601/"
fails = []
def check(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
START = "([s, l]) => { __FF.Progress.cur || __FF.Progress.loginGuest(); __FF.arcCleanup(); const b = __FF.arcLevel(s, l); __FF.arcTest(b.engine, b.layout); __FF.arc.destroy(); let n = 0; while (__FF.arc.S.mode !== 'play' && n++ < 800) __FF.arc.steps(1); }"
LOG = "() => { const a = __FF.arc, out = [], seen = {}; for (let i = 0; i < 2600 && out.length < 8; i++) { a.rex.x = 30; a.rex.inv = 1e9; a.steps(1); a.barrelList().forEach((b, k) => { if (b.live && !seen[k]) { seen[k] = 1; out.push({ vx: b.vx, vy: b.vy, x: b.x }); } else if (!b.live) seen[k] = 0; }); } return out; }"
with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"]); page = br.new_context().new_page(); page.add_init_script("localStorage.setItem('ff.intro.v1', '1')")
    page.goto(BASE); page.wait_for_timeout(1200)
    flags = page.evaluate("() => ['riverCrossing', 'ropeBridges', 'jungleGauntlet', 'boarCharge'].map(k => !!__FF.ARCADE_LAYOUTS.runner[k].knobs.coconutArc)")
    check(flags == [True, False, False, False], "only LM6.1 (River Crossing) has the coconut arc knob %s" % flags)
    page.evaluate(START, [6, 1]); page.evaluate("() => __FF.arc.teleport(1, 30)")
    th = page.evaluate(LOG)
    check(len(th) >= 6 and all(t["vy"] <= -2 for t in th), "every throw goes up with an arc (vy0 %s)" % [round(t["vy"], 1) for t in th])
    sp = sorted(abs(t["vx"]) for t in th)
    check(sp[-1] > 2.5 * sp[0] and all(t["vx"] < 0 for t in th), "throws vary in length, all toward Rex's side (|vx| %s)" % [round(v, 2) for v in sp])
    page.evaluate(START, [6, 2]); page.evaluate("() => __FF.arc.teleport(0, 30)")
    th2 = page.evaluate("() => { const a = __FF.arc; a.rex.inv = 1e9; for (let i = 0; i < 900; i++) { a.steps(1); const b = a.barrelList().find(b => b.live); if (b && b.vx) return [b.vx, b.vy]; } return null; }")
    check(th2 is not None and abs(th2[1]) < 1.2, "LM6.2 coconuts keep the old low throw (%s)" % th2)
    br.close()
print("ALL OK" if not fails else "FAILED: %d" % len(fails)); sys.exit(1 if fails else 0)
