# Joe t477u/t478u: no pause button on the math minute; arcade (#arcpause) and the sword duel keep theirs; keyboard pause still works.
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
SIZES = [("ipad-land", 1180, 820), ("ipad-port", 820, 1180), ("iphone-land", 844, 390), ("desktop", 1440, 900)]
with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    for name, w, h in SIZES:
        print("== " + name)
        ctx = br.new_context(viewport={"width": w, "height": h}, has_touch=True)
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
        check(ev("__FF.G.overlay") == "pause", "math minute: Escape still opens pause")
        page.keyboard.press("Escape"); page.wait_for_timeout(250)
        check(ev("__FF.G.overlay") is None, "Escape resumes")
        page.keyboard.press("p"); page.wait_for_timeout(250)
        check(ev("__FF.G.overlay") == "pause", "math minute: p still opens pause")
        page.keyboard.press("Escape"); page.wait_for_timeout(250)
        if name == "ipad-land": page.screenshot(path=OUT + "local-math.png")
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
        check(page.locator("#btn-pause").is_visible(), "duel: pause button still shown")
        page.locator("#btn-pause").click(); page.wait_for_timeout(250)
        check(ev("__FF.G.overlay") == "pause", "duel: pause button opens pause")
        check(not errs, "no page errors %s" % errs[:2])
        ctx.close()
    br.close()
print("%d failures" % len(fails)); sys.exit(1 if fails else 0)
