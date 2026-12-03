# Playwright QA for fact-color mastery: python3 qa/mastery.test.py [base_url]
# env ONLY=desktop,ipad-landscape-small to run a subset
import os, sys
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18437/"
import os
OUT = os.environ.get("OUT", "/tmp/ffqa/")
SIZES_ALL = [("desktop", 1440, 900, False), ("ipad-landscape-small", 1024, 768, True), ("ipad-landscape", 1180, 820, True)]
SIZES = [x for x in SIZES_ALL if not os.environ.get("ONLY") or x[0] in os.environ["ONLY"].split(",")]
fails = []
def check(cond, msg):
    print(("  ok  " if cond else "  FAIL ") + msg)
    if not cond: fails.append(msg)
def ev(page, expr):
    return page.evaluate(expr)
def wait_ready(page, ms=2500):
    for i in range(max(1, ms // 50)):
        if ev(page, "!__FF.G || !__FF.G.busy"): return True
        page.wait_for_timeout(50)
    return ev(page, "!__FF.G || !__FF.G.busy")
def start_round(page):
    page.evaluate("document.querySelectorAll('.tveil').forEach(v => v.remove())")
    if ev(page, "__FF.G.screen") != "map":
        if ev(page, "!!document.querySelector('.tstart')"):
            page.click(".tstart", force=True); page.wait_for_timeout(500)
        else:
            ev(page, "__FF.guest && __FF.guest(); __FF.mapScreen && __FF.mapScreen()")
            page.wait_for_timeout(400)
    ev(page, "__FF.setAnim(1)")
    if ev(page, "__FF.G.screen") != "play":
        ev(page, "__FF.jump(0, 1)")
        page.wait_for_timeout(200)
        if page.locator("text=Go to Landmark 1").count():
            page.click("text=Go to Landmark 1"); page.wait_for_timeout(250)
        if page.locator("text=Go!").count():
            page.click("text=Go!"); page.wait_for_timeout(300)
        if ev(page, "__FF.G.screen") != "play":
            ev(page, "__FF.startRound && __FF.startRound()"); page.wait_for_timeout(200)

with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    for name, w, h, touch in SIZES:
        print("==", name)
        ctx = b.new_context(viewport={"width": w, "height": h}, has_touch=touch, is_mobile=False)
        page = ctx.new_page(); errs = []
        page.add_init_script("localStorage.setItem('ff.intro.v1','1')")
        page.on("pageerror", lambda e: errs.append(str(e)))
        page.goto(BASE); page.wait_for_timeout(800)
        ev(page, "localStorage.removeItem('ff.guest.v2')")
        page.reload(); page.wait_for_timeout(1200)
        start_round(page)
        check(ev(page, "__FF.G.screen") == "play" and ev(page, "!!__FF.cur()"), "in a math round")
        fid = ev(page, "__FF.cur().id")
        # 1. first quick: THIS card turns yellow-orange
        r = ev(page, "__FF.answer(__FF.cur().answer, 800)")
        col = ev(page, "getComputedStyle(document.querySelector('#eq')).color")
        cls = page.get_attribute("#eq", "class") or ""
        check(r and r["kind"] == "quick" and ev(page, "__FF.G.st.m['%s']" % fid) == 1, "quick #1 saved as step 1")
        check(ev(page, "__FF.cur().id") == fid and "m1" in cls and col == "rgb(255, 182, 39)", "same problem is yellow-orange right away (%s, %s)" % (cls, col))
        if name == "desktop":
            page.screenshot(path=OUT + "mastery-yellow-orange.png")
        saved = ev(page, "JSON.parse(localStorage.getItem('ff.guest.v2')).pools.add.m['%s']" % fid)
        check(saved == 1, "step 1 written to localStorage after the answer")
        wait_ready(page, 2000)
        # 2. it comes back in that color
        ev(page, "__FF.G.st.bag.push('%s')" % fid); ev(page, "__FF.solve(3000)"); wait_ready(page)
        check(ev(page, "__FF.cur().id") == fid and "m1" in (page.get_attribute("#eq", "class") or ""), "fact returns yellow-orange")
        # 3. second quick: red-orange on the same card
        r = ev(page, "__FF.answer(__FF.cur().answer, 900)")
        col = ev(page, "getComputedStyle(document.querySelector('#eq')).color")
        check(r and r["kind"] == "quick" and "m2" in (page.get_attribute("#eq", "class") or "") and col == "rgb(255, 90, 31)", "second quick turns this card red-orange")
        if name == "desktop":
            page.screenshot(path=OUT + "mastery-red-orange.png")
        wait_ready(page, 2000)
        ev(page, "__FF.G.st.bag.push('%s')" % fid); ev(page, "__FF.solve(3000)"); wait_ready(page)
        check(ev(page, "__FF.cur().id") == fid and ev(page, "getComputedStyle(document.querySelector('#eq')).color") == "rgb(255, 90, 31)", "fact returns red-orange")
        # 4. third quick: explosion, removed from rotation, saved
        r = ev(page, "__FF.answer(__FF.cur().answer, 700)")
        check(r and r["exploded"] and ev(page, "!!__FF.G.st.done['%s']" % fid), "third quick explodes and removes it")
        for i in range(30):
            if page.locator(".boom, .spark, .flyd").count(): break
            page.wait_for_timeout(40)
        if name == "desktop":
            page.screenshot(path=OUT + "mastery-explode.png")
        check(page.locator(".boom, .spark, .flyd").count() > 0, "BOOM / sparkles visible")
        check(ev(page, "JSON.parse(localStorage.getItem('ff.guest.v2')).pools.add.done['%s']" % fid) == 1, "exploded status saved")
        wait_ready(page, 2500)
        check(ev(page, "!__FF.E.remaining(__FF.G.st, __FF.G.pool).some(f => f.id === '%s')" % fid), "exploded fact is out of the rotation")
        # 5. survives a reload
        page.reload(); page.wait_for_timeout(1600)
        ev(page, "document.querySelectorAll('.tveil').forEach(v => v.remove())")
        page.click(".tstart", force=True); page.wait_for_timeout(500)
        ev(page, "__FF.setAnim(0); __FF.jump(0, 1)")
        page.wait_for_timeout(200)
        if page.locator("text=Go to Landmark 1").count():
            page.click("text=Go to Landmark 1"); page.wait_for_timeout(200); page.click("text=Go!"); page.wait_for_timeout(200)
        check(ev(page, "!!(JSON.parse(localStorage.getItem('ff.guest.v2')).pools.add.done || {})['%s']" % fid), "exploded fact still saved after reload")
        check(ev(page, "!!__FF.G.st.done['%s']" % fid), "in-memory mastery restored after reload")
        check(ev(page, "!__FF.E.remaining(__FF.G.st, __FF.G.pool).some(f => f.id === '%s')" % fid), "still out of the rotation after reload")
        # 6. teacher Reset is the only thing that clears it
        ev(page, "__FF.Progress.resetAll(); __FF.jump(0, 1)")
        check(ev(page, "!__FF.G.st.done['%s'] && !__FF.G.st.m['%s']" % (fid, fid)), "teacher Reset clears mastery")
        if name == "desktop":
            # math lose screens (time + strength) and arcade out-of-lives
            ev(page, "__FF.setAnim(0)")
            if ev(page, "__FF.G.screen") != "play":
                ev(page, "__FF.jump(0, 1); __FF.startRound()"); page.wait_for_timeout(200)
            ev(page, "__FF.endRound(false, 'time')"); page.wait_for_timeout(900)
            check(ev(page, "__FF.G.screen") == "lose" and "TIME RAN OUT" in page.inner_text("#cine"), "math timeout uses the new lose screen")
            page.screenshot(path=OUT + "lose-math-time.png")
            page.click("text=Try again"); page.wait_for_timeout(300)
            ev(page, "__FF.endRound(false, 'strength')"); page.wait_for_timeout(900)
            check("TOO MANY MISTAKES!" in page.inner_text("#cine"), "math strength-lose uses the new lose screen")
            page.screenshot(path=OUT + "lose-math-strength.png")
            ev(page, "__FF.mapScreen(); __FF.jump(0, 2); __FF.J.phase = 'arcade'; __FF.J.lives = 1"); page.wait_for_timeout(200)
            ev(page, "__FF.arcadeLost()")
            page.wait_for_timeout(400)
            check(ev(page, "__FF.G.overlay") == "arclose" and "Pete got away" in page.inner_text("#overlay-root"), "arcade out of lives: retry card (no illustrated picture)")
            check(page.evaluate("!document.querySelector('#cine:not([hidden]) .cscreen.lose')"), "illustrated Pete-got-away picture screen is not shown")
            page.screenshot(path=OUT + "lose-arcade.png")
            ev(page, "__FF.mapScreen()")
            # sprite shots in all 4 games
            for stop, eng in ((4, "climb"), (1, "crossing"), (2, "runner"), (3, "cave")):
                ev(page, "__FF.jump(0, %d); __FF.J.phase = 'arcade'; __FF.J.lives = 3; __FF.J.level = 1; __FF.arcadeScreen()" % stop)
                page.wait_for_timeout(800)
                ev(page, """(() => { const a = __FF.arc; if (!a) return;
                  if (a.S && a.S.mode === 'ready') { a.S.t = (a.K && (a.K.introFrames || a.K.readyFrames)) || 75; if (a.steps) a.steps(3); }
                  if (a.engine === 'climb' && a.teleport) a.teleport(110, 0);
                  else if (a.rex && a.engine !== 'runner') a.rex.x = Math.max(a.rex.x, 80);
                  if (a.steps) a.steps(1);
                })()""")
                page.wait_for_timeout(400)
                check(ev(page, "__FF.arc && __FF.arc.engine") == eng, "sprite shot: %s is running" % eng)
                page.screenshot(path=OUT + "rex-%s.png" % eng)
            ev(page, "__FF.mapScreen()")
        check(not errs, "no page errors " + "; ".join(errs))
        ctx.close()
    b.close()
print("FAILURES:", len(fails)); [print(" -", f) for f in fails]
sys.exit(1 if fails else 0)
