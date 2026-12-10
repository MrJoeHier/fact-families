# "Turn your iPad sideways" (Joe 2026-12-01): the game is landscape only. Phones and iPads held upright get a full-screen cover
# with a pixel rotate icon; it never shows in landscape or on a desktop (even a tall, narrow desktop window).
# Rotating upright mid-game freezes it (math clock held, no Paused screen since Joe t479u; arcade paused), and turning back clears the cover.
# python3 qa/rotate.test.py [base_url]   screenshots -> $OUT
import sys, os, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18601/"
OUT = os.environ.get("OUT", "/tmp/ffqa/"); os.makedirs(OUT, exist_ok=True)
fails = []
def check(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
def wait_for(page, js, ms=4000):
    for _ in range(ms // 50):
        if page.evaluate(js): return True
        page.wait_for_timeout(50)
    return False
COVER = "(() => { const r = document.getElementById('rotate'); if (r.hidden) return false; const b = r.getBoundingClientRect(), top = document.elementFromPoint(innerWidth / 2, innerHeight / 2); return b.width >= innerWidth - 1 && b.height >= innerHeight - 1 && r.contains(top); })()"
SHOWN = "!document.getElementById('rotate').hidden"
with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"]); errs = []
    for nm, vp, kw, want in [("ipad-portrait", (820, 1180), {"has_touch": True, "is_mobile": True, "device_scale_factor": 2}, True),
                             ("phone-portrait", (390, 844), {"has_touch": True, "is_mobile": True, "device_scale_factor": 3}, True),
                             ("ipad-landscape", (1180, 820), {"has_touch": True, "is_mobile": True, "device_scale_factor": 2}, False),
                             ("phone-landscape", (844, 390), {"has_touch": True, "is_mobile": True, "device_scale_factor": 3}, False),
                             ("desktop", (1440, 900), {}, False), ("desktop-tall-window", (700, 1100), {}, False)]:
        print("== " + nm)
        ctx = br.new_context(viewport={"width": vp[0], "height": vp[1]}, **kw); page = ctx.new_page()
        page.on("pageerror", lambda e: errs.append(str(e)))
        page.add_init_script("localStorage.setItem('ff.intro.v1', '1')"); page.goto(BASE); page.wait_for_timeout(900)
        if want:
            check(page.evaluate(COVER), "upright touch screen: the 'turn sideways' cover fills the screen and sits on top")
            t = page.inner_text("#rotate")
            check("Turn your iPad sideways" in t and page.locator("#rotate .rotico").count() == 1, "says 'Turn your iPad sideways' with the pixel rotate icon")
            check(page.evaluate("getComputedStyle(document.querySelector('#rotate .rothead')).fontFamily").startswith('"Arcade MVM"'), "in the game's arcade font")
            page.screenshot(path=OUT + "rotate-%s.png" % nm)
            # turn sideways -> the cover goes, the title is usable
            page.set_viewport_size({"width": vp[1], "height": vp[0]}); page.wait_for_timeout(300)
            check(not page.evaluate(SHOWN) and page.evaluate("document.elementFromPoint(innerWidth / 2, innerHeight / 2).closest('#rotate') === null"), "turned sideways: the cover is gone")
        else:
            check(not page.evaluate(SHOWN), "never shown here")
            page.evaluate("document.querySelectorAll('.tveil').forEach(v => v.remove()); __FF.setAnim(0); __FF.reset(); __FF.guest(); __FF.jump(0, 3)"); page.wait_for_timeout(800)
            check(not page.evaluate(SHOWN) and page.locator(".mapsvg").count() == 1, "map shows with no cover")
        if nm == "ipad-landscape":
            # mid-round: turning upright pauses the math clock and opens the pause menu; turning back clears the cover
            page.evaluate("""() => { const J = __FF.J; Object.assign(J, { op: 0, stop: 1, level: 1, phase: 'math', lives: 0, carry: 0, lastCarry: 0, done: false }); __FF.Progress.save(); __FF.mapScreen(); __FF.goStop(); __FF.startRound(); }""")
            wait_for(page, "__FF.G.screen === 'play' && !!__FF.cur()", 3000)
            page.set_viewport_size({"width": 820, "height": 1180}); page.wait_for_timeout(300)
            check(page.evaluate(COVER), "mid-round, turned upright: the cover appears")
            a = page.evaluate("__FF.timeLeft()"); page.wait_for_timeout(700); b = page.evaluate("__FF.timeLeft()")
            check(page.evaluate("__FF.holds.has('rotate')") and abs(a - b) < 0.05 and page.evaluate("__FF.G.overlay") is None, "the math clock stops and no Paused screen shows (%.2f -> %.2f)" % (a, b))
            page.set_viewport_size({"width": 1180, "height": 820}); page.wait_for_timeout(300)
            check(not page.evaluate(SHOWN) and not page.evaluate("__FF.holds.has('rotate')"), "turned back: the cover goes and the math clock runs again")
            # arcade: turning upright pauses the game
            page.evaluate("""() => { if (__FF.G.R) __FF.G.R.over = true; __FF.hold('pause', false); document.getElementById('overlay-root').innerHTML = ''; __FF.G.overlay = null; Object.assign(__FF.J, { op: 0, stop: 4, level: 1, phase: 'arcade', lives: 3, carry: 0, lastCarry: 0, done: false }); __FF.Progress.save(); __FF.arcadeScreen(); }""")
            wait_for(page, "__FF.arc && __FF.arc.engine === 'climb'", 4000)
            page.set_viewport_size({"width": 820, "height": 1180}); page.wait_for_timeout(300)
            check(page.evaluate(COVER) and page.evaluate("__FF.arc.S.paused"), "arcade, turned upright: the cover appears and the arcade is paused")
            page.set_viewport_size({"width": 1180, "height": 820}); page.wait_for_timeout(300)
            check(not page.evaluate(SHOWN), "turned back: cover gone")
        if nm == "ipad-portrait":
            page.set_viewport_size({"width": 820, "height": 1180}); page.emulate_media(reduced_motion="reduce"); page.wait_for_timeout(200)
            check(page.evaluate("getComputedStyle(document.querySelector('#rotate .rottab')).animationName") == "none", "reduced motion: the icon holds still")
        ctx.close()
    check(not errs, "no page errors %s" % errs[:2]); br.close()
print("FAILED: %d" % len(fails)); sys.exit(1 if fails else 0)
