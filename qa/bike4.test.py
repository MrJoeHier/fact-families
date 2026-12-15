# Bike Hill, four screens with hill physics (Joe t548u): python3 qa/bike4.test.py [base_url]   (guest only; no account, no cloud writes)
# iPad landscape 1024x768, iPhone landscape 844x390, desktop 1280x800: smooth pushes (no step jumps), rolling back while waiting (hill 2+),
# rolling off the left edge = he rolls off screen and tries the same hill again, each hill won at the flat -> he pedals off -> next hill,
# hill 4 top = Grandpa's house + "You made it! Click to start Part 2!" -> p2GoTitle (cabin + raid until the Part 2 title exists),
# Bike Hill saved (p2Unlocked), teacher panel Hill 1-4 and the Arcade Test Bike button, zero console errors.
import sys, os, time, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:39143/index.html?debug=1"
OUT = os.environ.get("OUT", "/tmp/ff-bike4-qa/"); SHOTS = os.environ.get("SHOTS", "")
os.makedirs(OUT, exist_ok=True)
fails = []
def check(cond, msg):
    print(("  ok  " if cond else "  FAIL ") + msg)
    if not cond: fails.append(msg)
UNLOCK = "() => { __FF.reset(); __FF.guest(); const j = __FF.Progress.cur.journey; Object.assign(j, { done: true, stop: 11, level: 4, op: 0 }); j.best = { stop: 11, level: 4, done: true }; __FF.Progress.save(); }"
with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    for name, w, h in [("ipad-land", 1024, 768), ("iphone-land", 844, 390), ("desktop", 1280, 800)]:
        print("== " + name)
        TOUCH = name != "desktop"
        ctx = br.new_context(viewport={"width": w, "height": h}, has_touch=TOUCH, is_mobile=TOUCH)
        ctx.route("**/*", lambda r: r.abort() if ("firebase" in r.request.url or "googleapis" in r.request.url or "gstatic" in r.request.url) else r.continue_())
        page = ctx.new_page(); page.add_init_script("localStorage.setItem('ff.intro.v1', '1')"); errs = []
        page.on("pageerror", lambda e: errs.append("PAGEERR " + str(e)))
        page.on("console", lambda m: errs.append(m.text) if m.type == "error" and "firebase" not in m.text.lower() and "ERR_FAILED" not in m.text else None)
        page.goto(BASE); page.wait_for_function("() => !!window.__FF && !!__FF.p2", timeout=15000); page.wait_for_timeout(600)
        ev = page.evaluate
        def until(js, ms=15000):
            t = time.time()
            while time.time() - t < ms / 1000:
                try:
                    if ev(js): return True
                except Exception: pass
                page.wait_for_timeout(60)
            return False
        def shot(fn):
            page.screenshot(path=OUT + name + "-" + fn)
            if SHOTS and name == "ipad-land": page.screenshot(path=SHOTS + fn)
        D = "__FF.p2.D"
        READY = "(() => { const D = __FF.G.D; return !!(D && D.bk && D.phase === 'fight' && !__FF.G.busy && __FF.cur()); })()"
        def bk(): return ev("(() => { const k = __FF.G.D && __FF.G.D.bk; return k && { scr: k.scr, x: k.x, v: k.v, phase: __FF.G.D.phase }; })()")
        def climb(n, ms=900, stop="false"):
            for _ in range(n):
                if ev(stop): return True
                if until(READY + " || (" + stop + ")", 9000):
                    if ev(stop): return True
                    ev("__FF.solve(%d)" % ms)
                page.wait_for_timeout(40)
            return ev(stop)
        ev(UNLOCK)

        print("-- hill 1: pushes are smooth, no roll back")
        ev("__FF.p2.p2BikeStart(true, 1)")
        check(until("!!__FF.G.D && !!__FF.G.D.bike && !!__FF.G.D.bk"), "Bike Hill starts (test run)")
        check(until(READY, 9000), "hill 1: first problem")
        b0 = bk(); check(b0["scr"] == 1 and abs(b0["x"] - 40) < 0.01, "starts on hill 1 at the bottom-left (%s)" % b0)
        page.wait_for_timeout(1200); check(abs(bk()["x"] - b0["x"]) < 0.5, "hill 1: hardly rolls back while waiting (%.2f -> %.2f)" % (b0["x"], bk()["x"]))
        x0 = bk()["x"]; ev("__FF.solve(900)"); page.wait_for_timeout(90); x1 = bk()["x"]; page.wait_for_timeout(700); x2 = bk()["x"]
        check(x0 < x1 < x2 and x1 - x0 < (x2 - x0) * 0.6, "a right answer is a push that eases in (%.1f -> %.1f -> %.1f)" % (x0, x1, x2))
        climb(3); page.wait_for_timeout(300); shot("bike4-s1.png")
        check(climb(30, stop="__FF.G.D && __FF.G.D.phase === 'scrwin'"), "hill 1 won at the flat")
        check(until("__FF.G.D.bk.x > 200", 5000), "he pedals off to the right by himself")
        check(until("__FF.G.D.bk.scr === 2 && __FF.G.D.phase === 'enter'", 6000), "hill 2 opens")
        check(until(READY, 9000) and abs(bk()["x"] - 40) < 3, "hill 2 starts at the bottom-left")

        print("-- hill 2: rolls back while waiting")
        a = bk()["x"]; page.wait_for_timeout(1500); bb = bk()
        check(bb["x"] < a - 1 and bb["v"] < 0, "hill 2: the bike rolls back while you think (%.1f -> %.1f, v %.3f)" % (a, bb["x"], bb["v"]))
        climb(4); page.wait_for_timeout(250); shot("bike4-s2.png")
        print("-- hill 3")
        ev("__FF.duelStop(); __FF.p2.p2BikeStart(true, 3)"); check(until(READY, 9000) and bk()["scr"] == 3, "teacher/test start on hill 3")
        a = bk()["x"]; page.wait_for_timeout(1000); r3 = a - bk()["x"]
        climb(5); page.wait_for_timeout(250); shot("bike4-s3.png")
        print("-- hill 4: lose (rolls off the left edge, same hill again)")
        ev("__FF.duelStop(); __FF.p2.p2BikeStart(true, 4)"); check(until(READY, 9000) and bk()["scr"] == 4, "hill 4")
        a = bk()["x"]; page.wait_for_timeout(1000); r4 = a - bk()["x"]
        check(r4 > r3 > 0, "hill 4 rolls back faster than hill 3 (%.1f vs %.1f px in 1 s)" % (r4, r3))
        if until(READY, 4000): ev("__FF.wrong(500)")
        check(until("__FF.G.D.phase === 'lose'", 12000), "waiting / wrong answers: he rolls back past the left edge")
        page.wait_for_timeout(500); shot("bike4-lose.png")
        check(bk()["x"] < -10, "he rolls back off the screen (x %.1f)" % bk()["x"])
        check(until(READY, 12000) and bk()["scr"] == 4 and abs(bk()["x"] - 40) < 3, "tries hill 4 again from the bottom (no lives lost)")
        climb(6, ms=700); page.wait_for_timeout(200); shot("bike4-s4-mid.png")
        check(climb(60, ms=700, stop="__FF.G.D && (__FF.G.D.phase === 'win' || __FF.G.D.phase === 'done')"), "hill 4: reached the top")
        check(until("__FF.G.D && __FF.G.D.phase === 'done' && !!document.querySelector('[data-act=p2-bike-go]')", 8000), "top: the end card")
        page.wait_for_timeout(400)
        if name == "ipad-land" and SHOTS:
            ev("document.querySelector('#overlay-root').style.visibility = 'hidden'"); page.screenshot(path=SHOTS + "bike4-s4.png"); ev("document.querySelector('#overlay-root').style.visibility = ''")
        else:
            ev("document.querySelector('#overlay-root').style.visibility = 'hidden'"); shot("bike4-s4.png"); ev("document.querySelector('#overlay-root').style.visibility = ''")
        card = ev("document.querySelector('#overlay-root .card').innerText")
        check("You made it!" in card and "Click to start Part 2!" in card, "says 'You made it! Click to start Part 2!' (%s)" % card.replace("\n", " | "))
        shot("bike4-win.png")
        o = ev("[document.documentElement.scrollWidth, document.documentElement.scrollHeight, innerWidth, innerHeight]"); check(o[0] <= o[2] and o[1] <= o[3], "no overflow (%s)" % o)
        page.click("[data-act=p2-bike-go]")
        check(until("!!document.getElementById('p2title')", 6000), "the click goes to the Part 2 title (Reginald)")
        ev("(() => { const s = document.querySelector('[data-act=p2-title-skip]'); if (s) s.click(); })()"); page.wait_for_timeout(600); ev("(() => { for (let i = 0; i < 20 && __FF.p2.cine; i++) __FF.p2.p2CineFinish(); })()"); page.wait_for_timeout(500)
        check(ev("!__FF.p2.p2J().bike"), "a test run saves nothing")

        print("-- real climb saves Bike Hill")
        ev(UNLOCK); ev("__FF.p2.mapScreen && __FF.p2.mapScreen()"); page.wait_for_timeout(300)
        ev("__FF.p2.p2BikeStart(false, 4)")
        check(climb(60, ms=600, stop="__FF.G.D && (__FF.G.D.phase === 'win' || __FF.G.D.phase === 'done')"), "real run: hill 4 top")
        check(until("!!document.querySelector('[data-act=p2-bike-go]')", 8000), "real run: end card")
        check(ev("__FF.p2.p2J().bike") is True and ev("__FF.p2.p2Unlocked()") is True, "Bike Hill saved; p2Unlocked() true")
        page.click("[data-act=p2-bike-go]")
        check(until("!!document.getElementById('p2title')", 6000), "real run: click -> the Part 2 title")
        ev("(() => { const s = document.querySelector('[data-act=p2-title-skip]'); if (s) s.click(); })()"); page.wait_for_timeout(600); ev("(() => { for (let i = 0; i < 20 && __FF.p2.cine; i++) __FF.p2.p2CineFinish(); })()"); page.wait_for_timeout(900)

        print("-- teacher tools")
        page.wait_for_timeout(2500); ev("__FF.p2.teacherPanel()"); until("!!document.querySelector('.p2tp')", 4000); page.wait_for_timeout(300); ev("document.querySelector(\".p2tp [data-act=p2-tpstop][data-stop='0']\").click()"); page.wait_for_timeout(300)
        check(ev("document.querySelectorAll('.p2tp [data-act=p2-tplevel]').length") == 4, "teacher panel: Bike has Hill 1-4")
        ev("document.querySelector(\".p2tp [data-act=p2-tplevel][data-level='3']\").click()"); page.wait_for_timeout(300); ev("document.querySelector('.p2tp [data-act=p2-tp-play]').click()")
        check(until("!!__FF.G.D && !!__FF.G.D.bk && __FF.G.D.bk.scr === 3", 8000), "teacher: Play Bike Hill hill 3")
        ev("__FF.duelStop()"); ev("__FF.p2.arcTestMenu()"); page.wait_for_timeout(300)
        ev("document.querySelector(\"[data-act=p2-arctest][data-stop='0']\").click()")
        check(until("!!__FF.G.D && !!__FF.G.D.bk && __FF.G.D.bk.scr === 1", 8000), "Arcade Test: Bike button starts hill 1")
        ev("__FF.duelStop()")
        check(not errs, "no console errors (%s)" % errs[:3])
        ctx.close()
    br.close()
print("\nFAILS: %d" % len(fails)); [print("  - " + f) for f in fails]
sys.exit(1 if fails else 0)
