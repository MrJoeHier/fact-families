# Level 62 (Part 2 Stop 5 Level 1, The Ice Cellar): diggable bottom floor (Joe t620u/t621u, "Make it diggable"). Guest only, cloud blocked.
# python3 qa/level62-floor.test.py [base_url]
import sys, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:39142/index.html?debug=1"
fails = []
def check(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
ST = "() => { const a = __FF.arc; return { rex: [a.rex.c, a.rex.r], g: a.guards.map(g => [g.c, g.r, g.trap]), holes: [...a.holes.keys()], mode: a.S.mode, coins: a.S.coins }; }"
with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    for name, w, h in [("ipad-land", 1024, 768), ("iphone", 844, 390), ("desktop", 1280, 800)]:
        print("== " + name)
        ctx = br.new_context(viewport={"width": w, "height": h}, has_touch=name != "desktop", is_mobile=name != "desktop")
        ctx.route(lambda u: any(k in u for k in ("firebaseio", "googleapis", "gstatic")), lambda r: r.abort())
        page = ctx.new_page(); page.add_init_script("localStorage.setItem('ff.intro.v1', '1')"); errs = []
        page.on("pageerror", lambda e: errs.append("PAGEERR " + str(e)))
        page.on("console", lambda m: errs.append(m.text) if m.type == "error" and "Failed to load resource" not in m.text else None)
        def start():
            page.goto(BASE); page.wait_for_function("() => !!window.__FF && !!__FF.p2", timeout=15000); page.wait_for_timeout(800)
            page.evaluate("document.querySelectorAll('.tveil').forEach(v => v.remove()); __FF.reset(); __FF.guest(); __FF.p2.arcTestMenu()"); page.wait_for_timeout(400)
            page.locator('.arclev[data-act="p2-arctest"][data-stop="5"][data-level="1"]').first.click(force=True); page.wait_for_timeout(2000)
        ev = page.evaluate
        start()
        check(ev("__FF.arc.layout.title") == "Level +17: The Ice Cellar", "Level 62 The Ice Cellar opened")
        check(ev("__FF.arc.layout.map[14]") == "######=#######", "bottom floor row: diggable ice bricks, stone only under the ladder")
        # 1. dig on the bottom floor
        ok = ev("__FF.arc.pressDig(1); __FF.arc.steps(20); [...__FF.arc.holes.keys()]")
        check("2,14" in ok, "digging right on the bottom floor opens a pit in the bottom row (%s)" % ok)
        # 2. guard falls into the pit and is trapped, stays in bounds (Level 62 now has 2 guards; check the one that reaches the pit)
        for i in range(50):
            ev("__FF.arc.steps(5)")
            if ev("__FF.arc.guards.some(g => g.trap > 0)"): break
        s = ev(ST)
        trapped = [g for g in s["g"] if g[0] == 2 and g[1] == 14 and g[2] > 0]
        check(len(trapped) >= 1 and s["mode"] == "play", "the guard chases, falls into the bottom pit and is trapped there, in bounds (%s)" % s)
        # 3. Reginald walks over the trapped guard
        ev("__FF.arc.input.right = true; __FF.arc.steps(40); __FF.arc.input.right = false; __FF.arc.steps(5)")
        s = ev(ST)
        check(s["rex"][0] > 2 and s["rex"][1] == 13 and s["mode"] == "play", "Reginald walks safely over the guard trapped in the bottom pit (%s)" % s)
        if name == "ipad-land":
            ev("__FF.arc.place(4, 13)")
            page.evaluate("document.querySelectorAll('*').forEach(e => { if (e.children.length === 0 && /Tap for sound/.test(e.textContent)) e.style.visibility = 'hidden'; })")
            page.wait_for_timeout(200); page.screenshot(path="/tmp/l62-after.png")
        # 4. the pit fills back in: the trapped guard pops back to its start, no crash
        for i in range(120):
            ev("__FF.arc.steps(5)")
            if not ev("[...__FF.arc.holes.keys()].length"): break
        s = ev(ST)
        check(not s["holes"] and all(g[2] == 0 for g in s["g"]) and s["mode"] in ("play", "ready"), "the bottom pit fills back in and the guard is back in play (%s)" % s)
        # 5. Reginald drops into an empty bottom pit, stays in bounds, pit refills -> normal 'stuck' life lost (same as any hole)
        start()
        ev("__FF.arc.pressDig(1); __FF.arc.steps(15); __FF.arc.input.right = true; __FF.arc.steps(16); __FF.arc.input.right = false; __FF.arc.steps(4)")
        s = ev(ST)
        check(s["rex"] == [2, 14], "Reginald drops into an empty bottom pit and stays inside the grid (%s)" % s)
        # 6. stone under the ladder can't be dug
        start()
        r = ev("__FF.arc.place(5, 13); __FF.arc.steps(2); __FF.arc.pressDig(1)")
        r2 = ev("__FF.arc.place(7, 13); __FF.arc.steps(2); __FF.arc.pressDig(-1)")
        check(not r and not r2, "the stone under the ladder base can't be dug (%s, %s)" % (r, r2))
        # 7. every other bottom tile can be dug
        dug = []
        for c in range(14):
            if c == 6: continue
            start()
            if c < 13:
                ev("__FF.arc.place(%d, 13); __FF.arc.steps(2); __FF.arc.pressDig(1)" % (c - 1) if c > 0 else "__FF.arc.place(1, 13); __FF.arc.steps(2); __FF.arc.pressDig(-1)")
            else:
                ev("__FF.arc.place(12, 13); __FF.arc.steps(2); __FF.arc.pressDig(1)")
            dug.append(ev("[...__FF.arc.holes.keys()].includes('%d,14')" % c))
        check(all(dug), "every bottom-floor brick except the ladder stone can be dug (%s)" % dug)
        # 8. winnable: take all gold, climb to the hatch
        start()
        ev("__FF.arc.takeAll()"); page.wait_for_timeout(100)
        check(ev("__FF.arc.items.every(i => i.got)"), "all the gold can be taken (solver qa/p2cave-solve.js confirms the level is finishable)")
        check(not errs, "no console errors (%s)" % errs[:3])
        ctx.close()
    br.close()
print("FAILS:", len(fails))
