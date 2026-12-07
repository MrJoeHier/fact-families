# Playwright QA (Joe t417u): the very first Start asks who is playing.
# Fresh open -> tap to start -> Rex's story -> Continue -> mom intro (skipped) -> the Sign in card over the title menu, with Play as Guest.
# Before the fix the intro dropped everyone onto the map as a guest; the sign-in prompt only showed after going back to the title.
# Cases: fresh device, returning guest (save + intro seen), signed-in session (stubbed; all Firestore traffic blocked), Firebase unreachable.
# python3 qa/signin-first-start.test.py [base_url]
import sys, json, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18931/"
fails = []
def check(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
def wait(page, js, ms=15000):
    for _ in range(ms // 100):
        try:
            if page.evaluate(js): return True
        except Exception: pass
        page.wait_for_timeout(100)
    return False
def tap(page, touch, sel):
    l = page.locator(sel).first
    l.tap(force=True) if touch else l.click(force=True)
def opening(page, touch):
    page.wait_for_timeout(1500)
    tap(page, touch, ".tveil")
    check(wait(page, "!!document.querySelector('.tcont')", 30000), "Continue appears after Rex's story")
    page.wait_for_timeout(300); tap(page, touch, ".tcont")
    check(wait(page, "!!document.querySelector('.iskip')", 8000), "mom intro plays")
    page.wait_for_timeout(600); tap(page, touch, ".iskip")
SAVE = "localStorage.setItem('ff.intro.v1','1'); localStorage.setItem('ff.guest.v2', JSON.stringify({id:'guest',name:'Guest',v:2,map:2,pools:{},journey:Object.assign(__FF.E.newJourney(),{stop:2,level:1}),stats:{},ts:1,treasure:5}))"
CASES = [("desktop", 1280, 800, False, c) for c in ["fresh", "returning", "signedin", "offline"]] + [("ipad", 1180, 820, True, c) for c in ["fresh", "returning"]]
with sync_playwright() as p:
    br = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    for size, w, h, touch, case in CASES:
        print("==", size, case)
        ctx = br.new_context(viewport={"width": w, "height": h}, has_touch=touch)
        page = ctx.new_page(); errs = []
        page.on("pageerror", lambda e: errs.append(str(e)))
        if case == "offline": page.route("**/firebasejs/**", lambda r: r.abort())
        if case == "signedin": page.route("**/*firestore.googleapis.com*/**", lambda r: r.abort())   # nothing is written anywhere
        page.goto(BASE)
        if case == "returning":
            page.wait_for_timeout(1200); page.evaluate(SAVE); page.goto(BASE)
        if case == "signedin":
            page.wait_for_timeout(1200)
            page.evaluate("""(() => { const C = __FF.FFCloud;
              Object.defineProperty(C, 'user', { configurable: true, get: () => ({ uid: 'qa-fake', email: 'qa.kid@example.invalid' }) });
              Object.defineProperty(C, 'uid', { configurable: true, get: () => 'qa-fake' });
              C.name = 'QA Kid'; C.loadMine = async () => ({ rec: { id: 'qa-fake', name: 'QA Kid', v: 2, map: 2, pools: {}, journey: __FF.E.newJourney(), stats: {}, ts: 0 }, name: 'QA Kid' });
              __FF.Progress.sync = () => Promise.resolve(); })()""")
        opening(page, touch)
        if case in ("fresh", "returning"):
            check(wait(page, "!!document.getElementById('acform')", 8000), "first Start shows the Sign in card")
            check(page.evaluate("!document.querySelector('.mapsvg') && !__FF.Progress.cur"), "not on the map, nobody picked yet")
            lab = page.evaluate("(document.querySelector('.acguest')||{}).textContent")
            check(lab == ("Play as Guest" if case == "fresh" else "Continue as Guest"), "guest button on the card: %r" % lab)
            if case == "returning": check(page.evaluate("document.body.textContent.includes('Your guest progress on this device will be added')"), "card says guest progress will be added")
            r = page.evaluate("(() => { const b = document.querySelector('.acguest').getBoundingClientRect(), c = document.querySelector('.overlay .card').getBoundingClientRect(); return b.bottom <= c.bottom + 1 && c.bottom <= innerHeight + 1 && c.top >= -1; })()")
            check(r, "card and guest button fit on screen")
            page.screenshot(path="/tmp/ffqa-signin-%s-%s.png" % (size, case))
            tap(page, touch, ".acguest")
            check(wait(page, "!!document.querySelector('.mapsvg') && __FF.Progress.mode === 'guest' && !document.getElementById('acform')", 8000), "Play as Guest goes to the map")
            if case == "returning": check(page.evaluate("__FF.J.stop") == 2, "returning guest keeps their place (landmark 2)")
            if case == "fresh":   # Back from the card shows the title menu with sign in + guest
                page.goto(BASE); opening(page, touch); wait(page, "!!document.getElementById('acform')", 8000)
                tap(page, touch, "[data-act=ac-close]")
                check(wait(page, "!document.getElementById('acform') && !!document.querySelector('.cscreen.title .tstart[data-act=signin]') && !document.querySelector('.tveil')", 4000), "Back shows the title menu (sign in + guest)")
        if case == "signedin":
            check(wait(page, "!!document.querySelector('.mapsvg') && __FF.Progress.mode === 'cloud'", 8000), "signed-in session goes straight to the map as that player")
            check(not page.evaluate("!!document.getElementById('acform')"), "no sign-in card when already signed in")
        if case == "offline":
            check(wait(page, "__FF.G.screen === 'title' && !!document.querySelector('.cscreen.title [data-act=guest]') && !document.querySelector('.tveil')", 8000), "Firebase unreachable: title menu with guest play")
            check(not page.evaluate("!!document.getElementById('acform') || !!document.querySelector('.mapsvg')"), "no card, not dropped on the map")
        check(not errs, "no page errors %s" % errs[:2])
        ctx.close()
    br.close()
print("FAILS:", len(fails)); [print(" -", f) for f in fails]
sys.exit(1 if fails else 0)
