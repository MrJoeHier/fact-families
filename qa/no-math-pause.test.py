# Joe t477u/t478u/t479u: no way to pause a math minute or a sword duel (no button, Escape/P do nothing, no Paused screen when the tab is hidden or the device is portrait,
# though the clock still freezes then and runs again on return). Arcade keeps #arcpause and its keys.
# python3 qa/no-math-pause.test.py "http://127.0.0.1:PORT/?debug=1"
import sys, os, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18437/?debug=1"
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
SIZES = [("ipad-land", 1180, 820), ("ipad-port", 820, 1180), ("iphone-land", 844, 390), ("desktop", 1440, 900)]   # ipad-port: only the math-minute checks (arcade/duel want landscape)
with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    for name, w, h in SIZES:
        print("== " + name)
        TOUCH = name != "desktop"
        ctx = br.new_context(viewport={"width": w, "height": h}, has_touch=TOUCH, is_mobile=TOUCH)
        page = ctx.new_page(); page.add_init_script("localStorage.setItem('ff.intro.v1', '1')")
        errs = []; page.on("pageerror", lambda e: errs.append(str(e)))
        page.goto(BASE); page.wait_for_function("() => !!window.__FF", timeout=15000)
        ev = page.evaluate
        ev("document.querySelectorAll('.tveil').forEach(v => v.remove()); __FF.setAnim(0); __FF.reset(); __FF.guest(); __FF.jump(0, 1)")
        page.wait_for_timeout(300)
        if page.locator("text=Go!").count(): page.click("text=Go!")
        else: ev("__FF.startRound()")
        check(wait_for(page, "__FF.G.R && !__FF.G.R.over && __FF.G.cur"), "math minute running")
        check(page.locator("header.hud").is_visible(), "math header visible")
        check(not page.locator("#btn-pause").is_visible(), "math minute: no pause button")
        page.keyboard.press("Escape"); page.wait_for_timeout(250)
        check(ev("__FF.G.overlay") is None and not ev("__FF.holds.has('pause')"), "math minute: Escape does NOT pause")
        page.keyboard.press("p"); page.wait_for_timeout(250)
        check(ev("__FF.G.overlay") is None and not ev("__FF.holds.has('pause')"), "math minute: p does NOT pause")
        page.keyboard.press("P"); page.wait_for_timeout(250)
        check(ev("__FF.G.overlay") is None and not ev("__FF.holds.has('pause')"), "math minute: P does NOT pause")
        if h < w:   # (a portrait iPad starts held by the rotate cover, so the clock checks are landscape / desktop only)
            t0 = ev("__FF.timeLeft()"); page.wait_for_timeout(700)
            check(ev("__FF.timeLeft()") < t0 - 0.4, "math minute: clock keeps running after Escape/P")
            page.evaluate("document.getElementById('btn-pause').click()"); page.wait_for_timeout(200)
            check(ev("__FF.G.overlay") is None, "math minute: a click on the (hidden) button does nothing")
            # tab hidden: no Paused screen, clock freezes, runs again when back
            ev("Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange'))"); page.wait_for_timeout(150)
            check(ev("__FF.G.overlay") is None, "math minute: tab hidden shows no Paused screen")
            check(ev("__FF.holds.has('hidden')"), "math minute: tab hidden holds the clock")
            t1 = ev("__FF.timeLeft()"); page.wait_for_timeout(800)
            check(abs(ev("__FF.timeLeft()") - t1) < 0.05, "math minute: clock frozen while the tab is hidden")
            ev("Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange'))"); page.wait_for_timeout(100)
            check(not ev("__FF.holds.has('hidden')"), "math minute: hold released when the tab is back")
            t2 = ev("__FF.timeLeft()"); page.wait_for_timeout(700)
            check(ev("__FF.timeLeft()") < t2 - 0.4, "math minute: clock runs again after the tab is back")
            if TOUCH:   # rotate: portrait freezes the clock with no Paused screen; landscape runs it again
                page.set_viewport_size({"width": h, "height": w}); page.wait_for_timeout(300)
                check(ev("__FF.holds.has('rotate')"), "math minute: portrait holds the clock")
                check(ev("__FF.G.overlay") is None, "math minute: portrait shows no Paused screen")
                t3 = ev("__FF.timeLeft()"); page.wait_for_timeout(800)
                check(abs(ev("__FF.timeLeft()") - t3) < 0.05, "math minute: clock frozen while portrait")
                page.set_viewport_size({"width": w, "height": h}); page.wait_for_timeout(300)
                check(not ev("__FF.holds.has('rotate')"), "math minute: hold released in landscape")
                t4 = ev("__FF.timeLeft()"); page.wait_for_timeout(700)
                check(ev("__FF.timeLeft()") < t4 - 0.4, "math minute: clock runs again in landscape")
        if name == "ipad-land": page.screenshot(path=OUT + "local-math.png")
        page.keyboard.press("Escape"); page.wait_for_timeout(250)
        page.keyboard.press("Escape"); page.wait_for_timeout(250)
        ev("__FF.G.overlay && document.querySelector('#overlay-root [data-act=\"title\"]') && document.querySelector('#overlay-root [data-act=\"title\"]').click()"); page.wait_for_timeout(300)
        if h > w:   # arcade and the duel ask for landscape on a portrait screen
            check(not errs, "no page errors %s" % errs[:2]); ctx.close(); continue
        ev("__FF.arcCleanup && __FF.arcCleanup(); __FF.arcTestMenu()"); page.wait_for_timeout(300)
        page.locator('.arclev[data-stop="1"][data-level="1"]').first.click(force=True); page.wait_for_timeout(500)
        check(wait_for(page, "!!__FF.arc && __FF.arc.S && __FF.arc.S.mode === 'play'"), "arcade level playing")
        check(page.locator("#arcpause").is_visible(), "arcade: pause button still shown")
        if name == "ipad-land": page.screenshot(path=OUT + "local-arcade.png")
        ev("__FF.arcCleanup && __FF.arcCleanup()")
        ev("() => { Object.assign(__FF.J, { op: 0, stop: 11, level: 1, phase: 'arcade', lives: 3, carry: 0, lastCarry: 0, done: false }); __FF.duelScreen({ lv: 1 }); __FF.duelManual(true); __FF.duelFinish(); __FF.duelManual(false); }"); page.wait_for_timeout(800)
        if name == "ipad-land": page.screenshot(path=OUT + "local-duel.png")
        check(wait_for(page, "!!__FF.G.D"), "duel open")
        check(not page.locator("#btn-pause").is_visible(), "duel: no pause button")
        page.evaluate("document.getElementById('btn-pause').click()"); page.wait_for_timeout(250)
        check(ev("__FF.G.overlay") is None and not ev("__FF.holds.has('pause')"), "duel: the (hidden) button does nothing")
        for k in ("Escape", "p", "P"):
            page.keyboard.press(k); page.wait_for_timeout(250)
            check(ev("__FF.G.overlay") is None and not ev("__FF.holds.has('pause')"), "duel: %s does NOT pause" % k)
        ev("Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange'))"); page.wait_for_timeout(150)
        check(ev("__FF.G.overlay") is None and ev("__FF.holds.has('hidden')"), "duel: tab hidden holds the clock, no Paused screen")
        g1 = ev("__FF.gnow()"); page.wait_for_timeout(600)
        check(abs(ev("__FF.gnow()") - g1) < 30, "duel: clock frozen while hidden")
        ev("Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange'))"); page.wait_for_timeout(100)
        g2 = ev("__FF.gnow()"); page.wait_for_timeout(500)
        check(not ev("__FF.holds.has('hidden')") and ev("__FF.gnow()") > g2 + 300, "duel: clock runs again after the tab is back")
        if TOUCH:
            page.set_viewport_size({"width": h, "height": w}); page.wait_for_timeout(300)
            check(ev("__FF.holds.has('rotate')") and ev("__FF.G.overlay") is None, "duel: portrait holds the clock, no Paused screen")
            page.set_viewport_size({"width": w, "height": h}); page.wait_for_timeout(300)
            g3 = ev("__FF.gnow()"); page.wait_for_timeout(500)
            check(not ev("__FF.holds.has('rotate')") and ev("__FF.gnow()") > g3 + 300, "duel: clock runs again in landscape")
        check(not errs, "no page errors %s" % errs[:2])
        ctx.close()
    br.close()
print("%d failures" % len(fails)); sys.exit(1 if fails else 0)
