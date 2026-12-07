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
            check(wait(page, "!!document.getElementById('whocard')", 8000), "first Start shows the Who's playing card (Joe t417u/t433u)")
            check(page.evaluate("!document.querySelector('.mapsvg') && !__FF.Progress.cur"), "not on the map, nobody picked yet")
            gb = page.evaluate("(() => { const c = document.querySelector('.overlay .card').getBoundingClientRect(); return c.bottom <= innerHeight + 1 && c.top >= -1; })()")
            check(gb, "card fits on screen")
            page.screenshot(path="/tmp/ffqa-signin-%s-%s.png" % (size, case))
            txt = page.inner_text("#whocard")
            # Joe t441u: every student signs in; a guest save on the device (returning) is not offered and is left alone
            check("Sign in" in txt and "Create account" in txt and "guest" not in txt.lower() and page.locator("#whocard .whome").count() == 0, "%s: Sign in + Create account only, no guest (%r)" % (case, txt.replace("\n", " | ")))
            if case == "returning": check(page.evaluate("localStorage.getItem('ff.guest.v2')") is not None, "returning: the device's guest save is left alone")
            tap(page, touch, "#whocard .whosignin")
            check(wait(page, "__FF.G.overlay === 'account' && !!document.getElementById('acform') && document.querySelectorAll('[data-act=ac-in],[data-act=ac-up]').length === 2", 8000), "Sign in opens the sign-in box (Sign in + Create account tabs)")
            check(page.locator("#overlay-root [data-act=guest], .acguest").count() == 0, "no guest button on the sign-in box")
            check(not page.evaluate("!!document.querySelector('.mapsvg')"), "still not on the map")
        if case == "signedin":
            check(wait(page, "!!document.getElementById('whocard')", 8000), "remembered sign-in: the Who's playing card asks first (no silent continue)")
            txt = page.inner_text("#whocard")
            check("Play as QA Kid?" in txt and "That's me, keep going" in txt and "Not you? Sign out" in txt and page.locator("#whocard button").count() == 2, "remembered account: 'Play as QA Kid?' with only That's me + Not you? Sign out (t442u)")
            check(not page.evaluate("!!document.querySelector('.mapsvg')"), "not on the map yet")
            tap(page, touch, ".whome")
            check(wait(page, "!!document.querySelector('.mapsvg') && __FF.Progress.mode === 'cloud'", 8000), "That's me, keep going -> the map as that player (one tap)")
        if case == "offline":
            check(wait(page, "!!document.querySelector('[data-act=offline-guest]') && !document.querySelector('.tveil')", 12000), "Firebase unreachable: 'Play offline on this device' is offered (nobody stranded)")
            check(not page.evaluate("!!document.querySelector('.mapsvg')"), "not dropped on the map")
            page.screenshot(path="/tmp/ffqa-signin-offline.png")
            tap(page, touch, "[data-act=offline-guest]")
            check(wait(page, "!!document.querySelector('.mapsvg') && __FF.Progress.mode === 'guest'", 8000), "offline: Play offline -> the map as Guest")
        check(not errs, "no page errors %s" % errs[:2])
        ctx.close()
    br.close()
print("FAILS:", len(fails)); [print(" -", f) for f in fails]
sys.exit(1 if fails else 0)
