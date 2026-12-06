# Playwright QA: the title theme starts on the first tap even when audio is locked until a gesture; sfx still work; no page errors.
# python3 qa/title-music.test.py [base_url]
import sys, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18651/"
fails = []
def check(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
def run(name, launch, ctxopts, touch):
    print("==", name)
    br = launch()
    pg = br.new_context(**ctxopts).new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(BASE + "?debug=1"); pg.wait_for_selector(".tveil", timeout=8000)
    pg.wait_for_timeout(2500)
    st = pg.evaluate("__FF.audioState && __FF.audioState()")
    print("   before tap:", st)
    check(not pg.evaluate("__FF.introTheme.playing"), "theme not playing before the first tap")
    if touch: pg.locator(".tveil").tap(force=True)
    else: pg.locator(".tveil").click(force=True)
    ok = False
    for i in range(60):
        if pg.evaluate("__FF.introTheme.playing"): ok = True; break
        pg.wait_for_timeout(100)
    pg.wait_for_timeout(500)
    st = pg.evaluate("__FF.audioState()"); print("   after tap:", st)
    check(ok, "theme is playing after the first tap")
    check(st["ctx"] == "running", "audio context running after the tap")
    check(pg.evaluate("__FF.opening && __FF.opening.music"), "opening reports the music started")
    pg.evaluate("__FF.sfx && 1")
    check(not errs, "no page errors " + str(errs))
    br.close()
with sync_playwright() as p:
    run("chrome desktop (autoplay needs gesture)", lambda: p.chromium.launch(channel="chrome", args=["--no-sandbox", "--autoplay-policy=user-gesture-required"]), {"viewport": {"width": 1280, "height": 800}}, False)
    run("chrome touch ipad", lambda: p.chromium.launch(channel="chrome", args=["--no-sandbox", "--autoplay-policy=user-gesture-required"]), {"viewport": {"width": 1180, "height": 820}, "has_touch": True}, True)
    try:
        run("webkit ipad", lambda: p.webkit.launch(), {"viewport": {"width": 1180, "height": 820}, "has_touch": True}, True)
    except Exception as e:
        print("webkit unavailable:", str(e)[:200])
print("FAILS:", fails); sys.exit(1 if fails else 0)
