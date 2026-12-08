# Playwright QA (Joe t452u): the LEVEL WON column shows the last level actually BEATEN, not the one reached.
# Mocked board rows only (fake names), no Firebase. python3 qa/level-won.test.py [base_url]   (OUT=/dir for screenshots)
import sys, os, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:19647/"
OUT = os.environ.get("OUT", "/tmp/ffqa/"); os.makedirs(OUT, exist_ok=True)
fails = []
def check(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
def wait_for(page, js, ms=8000):
    for _ in range(ms // 50):
        if page.evaluate(js): return True
        page.wait_for_timeout(50)
    return False
with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    for size, w, h, touch in [("desktop", 1280, 800, False), ("ipad-landscape", 1180, 820, True)]:
        print("==", size)
        ctx = br.new_context(viewport={"width": w, "height": h}, has_touch=touch)
        page = ctx.new_page(); errs = []
        page.on("pageerror", lambda e: errs.append(str(e)))
        page.goto(BASE); wait_for(page, "!!window.__FF && __FF.attract")
        lw = lambda o: page.evaluate("__FF.levelWon(%s)" % o)
        check(lw("{stop:1,level:1,done:false}") == 0, "fresh player (LM1 L1 reached) = 0 levels won")
        check(lw("{stop:1,level:2,done:false}") == 1, "reached LM1 L2 = won 1")
        check(lw("{stop:3,level:2,done:false}") == 9, "reached LM3 L2 = won 9 (was 10)")
        check(lw("{stop:10,level:4,done:false}") == 39, "reached LM10 L4 = won 39")
        check(lw("{stop:11,level:1,done:false}") == 40, "reached the duel = all 40 arcade levels won")
        check(lw("{stop:11,level:1,done:true}") == 44 and lw("{stop:11,level:4,done:true}") == 44, "beat Pete = 44, the final level (not one less)")
        check(lw("{}") == 0 and lw("null") == 0, "missing fields = 0")
        # the real save path: a journey that beats levels writes a board row whose LEVEL WON counts them
        got = page.evaluate("""(() => { const E = __FF.E, C = __FF.FFCloud, j = E.newJourney(), out = [];
          const row = () => __FF.levelWon(C.rowOf({ journey: E.touchBest(j), points: { total: 1 } }, 'QA'));
          out.push(row()); E.arcadeBeat(j); out.push(row()); for (let i = 0; i < 3; i++) E.arcadeBeat(j); out.push(row());
          for (let i = 0; i < 36; i++) E.arcadeBeat(j); out.push(row()); E.nextJourney(j); out.push(row()); return out; })()""")
        check(got == [0, 1, 4, 40, 44], "save path: start 0, beat 1 -> 1, beat LM1 -> 4, beat all 40 -> 40, beat Pete -> 44 (%s)" % got)
        page.evaluate("""(() => { const C = __FF.FFCloud; C.boardVisible = () => true; C.board = {
          a: { uid: 'a', name: 'Qa Johnny', stop: 3, level: 2, done: false, points: 44668, facts: 10, reach: 1, hidden: false },
          b: { uid: 'b', name: 'Qa Fresh', stop: 1, level: 1, done: false, points: 700, facts: 0, reach: 2, hidden: false },
          c: { uid: 'c', name: 'Qa Champ', stop: 11, level: 1, done: true, points: 30000, facts: 900, reach: 3, hidden: false },
          d: { uid: 'd', name: 'Qa Duel', stop: 11, level: 1, done: false, points: 20000, facts: 800, reach: 4, hidden: false },
          e: { uid: 'e', name: 'Qa Four', stop: 1, level: 4, done: false, points: 15000, facts: 5, reach: 5, hidden: false } };
          __FF.attract.boardState = 'ok'; })()""")
        page.evaluate("__FF.attractShow('scores')"); page.wait_for_timeout(700)
        rows = page.evaluate("[...document.querySelectorAll('.tscores .tsr:not(.empty)')].map(r => [r.querySelector('.nm').textContent, r.querySelector('.wh').textContent, r.className])")
        m = {n: v for n, v, _ in rows}
        check(page.evaluate("document.querySelector('.tscores .tst .wh').textContent") == "LEVEL WON", "column still reads LEVEL WON")
        check(m == {"Qa Johnny": "9", "Qa Fresh": "0", "Qa Champ": "44", "Qa Duel": "40", "Qa Four": "3"}, "board shows levels beaten %s" % m)
        check([r[0] for r in rows] == ["Qa Champ", "Qa Duel", "Qa Johnny", "Qa Four", "Qa Fresh"], "ranking unchanged (beat Pete, furthest spot, then points) %s" % [r[0] for r in rows])
        check(" top" in rows[0][2] and " top2" in rows[1][2] and " top3" in rows[2][2] and "top" not in rows[3][2], "gold / silver / bronze top 3 kept")
        page.screenshot(path=OUT + "level-won-%s.png" % size)
        check(not errs, "no page errors %s" % errs[:3])
        ctx.close()
    br.close()
print("\n%d failure(s)" % len(fails)); sys.exit(1 if fails else 0)
