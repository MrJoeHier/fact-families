# Playwright QA (Joe t536u): sound recovers after a suspend, a closed context, a device change, a frozen clock and a hidden/visible tab;
# the title theme waits for a running context; mute is honored. python3 qa/audio-recover.test.py [base_url]
import sys, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18651/"
fails = []
def check(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
INIT = """
window.__osc = 0; window.__bufsrc = 0;
const P = (window.AudioContext || window.webkitAudioContext).prototype;
const o1 = P.createOscillator; P.createOscillator = function () { window.__osc++; return o1.apply(this, arguments); };
const o2 = P.createBufferSource; P.createBufferSource = function () { window.__bufsrc++; return o2.apply(this, arguments); };
"""
def st(pg): return pg.evaluate("__FF.audioState()")
def wait(pg, js, ms=4000):
    for _ in range(ms // 100):
        if pg.evaluate(js): return True
        pg.wait_for_timeout(100)
    return False
def osc_in(pg, ms=1600):
    a = pg.evaluate("window.__osc"); pg.wait_for_timeout(ms); return pg.evaluate("window.__osc") - a
def clock_moves(pg):
    a = pg.evaluate("__FF.audioCtx.currentTime"); pg.wait_for_timeout(500); return pg.evaluate("__FF.audioCtx.currentTime") - a > 0.2
def tap(pg): pg.evaluate("document.body.dispatchEvent(new PointerEvent('pointerdown', {bubbles: true}))")
def set_hidden(pg, h):
    pg.evaluate("h => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => h ? 'hidden' : 'visible' }); document.dispatchEvent(new Event('visibilitychange')); }", h)
def run(name, launch, chrome):
    print("==", name)
    br = launch(); pg = br.new_context(viewport={"width": 1280, "height": 800}).new_page(); errs = []
    pg.add_init_script(INIT); pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(BASE + "?debug=1"); pg.wait_for_selector(".tveil", timeout=8000); pg.wait_for_timeout(1500)
    # 1. title theme starts on the tap and waits for a running context
    pg.evaluate("__FF.audioCtx && __FF.audioCtx.suspend()"); pg.wait_for_timeout(300)
    pg.locator(".tveil").click(force=True)
    check(wait(pg, "__FF.introTheme.playing", 6000), "title theme plays after the first tap")
    check(st(pg)["ctx"] == "running", "context running after the tap")
    # 2. forced suspend mid-theme: comes back on the next tap (and by itself in Chrome), theme still playing, clock moving
    pg.evaluate("__FF.audioCtx.suspend()"); pg.wait_for_timeout(400); tap(pg)
    check(wait(pg, "__FF.audioState().ctx === 'running'"), "resumes after suspend")
    check(pg.evaluate("__FF.introTheme.playing") and clock_moves(pg), "theme keeps playing after the resume")
    # 3. closed context: the next tap makes a fresh one and the theme carries over
    made = st(pg)["made"]; pg.evaluate("__FF.audioCtx.close()"); pg.wait_for_timeout(300); tap(pg)
    check(wait(pg, "__FF.audioState().ctx === 'running'") and st(pg)["made"] == made + 1, "closed context replaced by a fresh running one")
    check(wait(pg, "__FF.introTheme.playing", 3000) and clock_moves(pg), "theme carried over to the fresh context")
    # 4. arcade music: suspend / resume, close / recreate, device change, all keep notes being scheduled
    pg.evaluate("__FF.introTheme.stop(); __FF.arcTest('climb')"); wait(pg, "__FF.audioState().bgm", 8000); pg.wait_for_timeout(300)
    check(st(pg)["bgm"] and osc_in(pg) > 3, "arcade music scheduling notes")
    pg.evaluate("__FF.audioCtx.suspend()"); pg.wait_for_timeout(600); tap(pg); pg.wait_for_timeout(400)
    check(st(pg)["ctx"] == "running" and osc_in(pg) > 3, "arcade music scheduling again after a suspend")
    pg.evaluate("__FF.audioCtx.close()"); pg.wait_for_timeout(1700); tap(pg); pg.wait_for_timeout(500)
    s = st(pg); check(s["ctx"] == "running" and s["bgm"] and osc_in(pg) > 3, "arcade music on a fresh context after close (resyncs %d)" % s["resyncs"])
    made = st(pg)["made"]; pg.evaluate("__FF.audioDeviceChanged()"); pg.wait_for_timeout(1500)
    s = st(pg); check(s["made"] == made + 1 and s["ctx"] == "running" and osc_in(pg) > 3, "device change: fresh context, music carries on")
    # 5. frozen clock ('running' but stuck, the silent-context case): heartbeat notices, pill shows, next tap rebuilds it
    pg.evaluate("Object.defineProperty(__FF.audioCtx, 'currentTime', { get: () => 5 })")
    check(wait(pg, "__FF.audioState().bad && __FF.audioState().hint", 7000), "frozen clock noticed and 'Tap for sound' shown")
    made = st(pg)["made"]; tap(pg); pg.wait_for_timeout(1000)
    s = st(pg); n = osc_in(pg); print("   ", s, n); check(s["made"] == made + 1 and not s["bad"] and not s["hint"] and n > 3, "tap rebuilds the frozen context, pill hidden, music back")
    # 6. hidden tab while suspended, then visible again: resumes without a tap (Chrome)
    pg.evaluate("__FF.audioCtx.suspend()"); set_hidden(pg, True); pg.wait_for_timeout(500)
    set_hidden(pg, False); pg.wait_for_timeout(800)
    if chrome: check(st(pg)["ctx"] == "running", "resumes on visibilitychange (visible) without a tap")
    pg.evaluate("window.dispatchEvent(new Event('focus')); window.dispatchEvent(new PageTransitionEvent('pageshow', {persisted: true}))"); pg.wait_for_timeout(300)
    # 7. mute: no new context, no pill, no notes
    pg.evaluate("__FF.settings.sound = false; __FF.audioDeviceChanged()"); pg.wait_for_timeout(900); tap(pg)
    made = st(pg)["made"]; pg.wait_for_timeout(900)
    s = st(pg); check(not s["hint"] and s["made"] == made, "muted: no fresh context, no pill")
    check(not errs, "no page errors " + str(errs[:3]))
    br.close()
with sync_playwright() as p:
    run("chrome (autoplay needs a gesture)", lambda: p.chromium.launch(channel="chrome", args=["--no-sandbox", "--autoplay-policy=user-gesture-required"]), True)
    try:
        run("webkit", lambda: p.webkit.launch(), False)
    except Exception as e:
        print("webkit unavailable:", str(e)[:600])
print("FAILS:", fails)
sys.exit(1 if fails else 0)
