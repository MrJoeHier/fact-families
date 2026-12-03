# Playwright QA: the classic-arcade attract-mode opening (title art <-> HIGH SCORES loop, first tap starts the music + Rex, next tap goes on).
# python3 qa/attract.test.py [base_url]   (env ONLY=desktop to run one size; OUT=/dir for screenshots)
import sys, time, os, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18437/"
OUT = os.environ.get("OUT", "/tmp/ffqa/")
os.makedirs(OUT, exist_ok=True)
SIZES = [("desktop", 1280, 800, False), ("ipad-landscape", 1180, 820, True), ("ipad-landscape-small", 1024, 768, True)]
if os.environ.get("ONLY"): SIZES = [s for s in SIZES if s[0] == os.environ["ONLY"]]
fails = []
def check(cond, msg):
    print(("  ok  " if cond else "  FAIL ") + msg)
    if not cond: fails.append(msg)
def ev(page, js): return page.evaluate(js)
def wait_for(page, js, ms=8000):
    for i in range(ms // 50):
        if page.evaluate(js): return True
        page.wait_for_timeout(50)
    return False
def press(page, touch, key="a"):
    if touch: page.locator(".tveil").tap(force=True)
    else: page.keyboard.press(key)
def inside(page, sel):
    return ev(page, "(() => { const e = document.querySelector('%s'); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.top >= -1 && r.left >= -1 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1; })()" % sel)
def rows_ok(page):   # every score row and the prompt are fully on screen and the prompt does not sit over the last row
    return ev(page, """(() => { const rs = [...document.querySelectorAll('.tscores .tsr')]; if (rs.length !== 10) return 'rows=' + rs.length;
      const last = rs[9].getBoundingClientRect(), pr = document.querySelector('.tprompt').getBoundingClientRect();
      if (last.bottom > innerHeight || rs[0].getBoundingClientRect().top < 0) return 'off screen';
      if (pr.top < last.bottom - 1) return 'prompt over last row (' + Math.round(pr.top) + ' < ' + Math.round(last.bottom) + ')';
      const t = document.querySelector('.tscores .tsh').getBoundingClientRect(); if (t.top < 0) return 'title cut'; return 'ok'; })()""")

with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox", "--autoplay-policy=user-gesture-required"])
    for size, w, h, touch in SIZES:
        print("==", size)
        ctx = br.new_context(viewport={"width": w, "height": h}, has_touch=touch, device_scale_factor=2 if touch else 1)
        page = ctx.new_page(); errs = []
        page.on("pageerror", lambda e: errs.append(str(e)))
        page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        page.on("response", lambda r: errs.append("HTTP %d %s" % (r.status, r.url)) if r.status >= 400 else None)
        t_load = time.time(); page.goto(BASE); page.wait_for_timeout(1500)
        MS = ev(page, "__FF.ATTRACT_MS")
        check(6000 <= MS <= 8000, "the loop switches every %d ms (6-8 s)" % MS)
        # --- 1. title view
        check(ev(page, "__FF.G.screen") == "title" and page.locator(".tveil.attract").count() == 1, "opens on the title with the attract veil")
        check("title-pirate-ship" in ev(page, "document.querySelector('.cscreen.title img.hero').currentSrc") and ev(page, "document.querySelector('.cscreen.title img.hero').naturalWidth") > 0, "full-color title art loaded")
        txt = page.inner_text(".tprompt")
        check(txt == ("TAP TO START" if touch else "PRESS ANY KEY"), "blinking prompt reads '%s'" % txt)
        check(ev(page, "getComputedStyle(document.querySelector('.tprompt')).animationName") == "tblink", "the prompt blinks")
        check(inside(page, ".tlogo") and inside(page, ".tprompt") and inside(page, ".tmute"), "logo, prompt and sound button on screen")
        check(ev(page, "getComputedStyle(document.querySelector('.tstart')).visibility") == "hidden", "menu buttons stay out of sight during the loop")
        check(ev(page, "!__FF.introTheme.active") and not page.locator("#tsay").is_visible(), "silent and no captions until the first tap")
        check(ev(page, "__FF.attract && __FF.attract.show") == "title" and ev(page, "document.querySelector('.tveil').dataset.show") == "title", "starts on the title art")
        page.screenshot(path=OUT + "attract-title-%s.png" % size)
        # --- 2. high scores view (real timing, silent)
        check(wait_for(page, "__FF.attract && __FF.attract.show === 'scores'", MS + 2500), "after ~%.0f s it switches to HIGH SCORES by itself" % (MS / 1000))
        lead = time.time() - t_load
        check(MS / 1000 - 1.5 <= lead <= MS / 1000 + 1.5, "switch time %.1f s" % lead)
        page.wait_for_timeout(800)
        check(ev(page, "getComputedStyle(document.querySelector('.tscores')).opacity") == "1" and "HIGH SCORES" in page.inner_text(".tscores .tsh"), "HIGH SCORES screen is showing")
        check(ev(page, "!__FF.introTheme.active") and ev(page, "(!__FF.voice || (__FF.voice.playing === null && !__FF.voice.log.some(x => /^play/.test(x))))"), "still silent while the loop runs")
        check("OPENS SOON" in page.inner_text(".tscores .tss"), "no open board on this device -> tidy placeholder ('%s')" % page.inner_text(".tscores .tss"))
        check(page.locator(".tscores .tsr").count() == 10 and page.locator(".tscores .tsr.empty").count() == 10, "10 placeholder rows")
        check(rows_ok(page) == "ok", "all rows and the prompt fit on screen (%s)" % rows_ok(page))
        page.screenshot(path=OUT + "attract-scores-empty-%s.png" % size)
        check(wait_for(page, "__FF.attract && __FF.attract.show === 'title'", MS + 2500), "then back to the title art (the loop repeats)")
        # --- 3. real rows: rank, name, landmark, points (reuses the scoreboard ranking)
        ev(page, """(() => { const C = __FF.FFCloud; C.boardVisible = () => true; C.board = {
          a: { uid: 'a', name: 'Maya R.', stop: 4, level: 2, done: false, points: 3120, facts: 100, reach: 5, hidden: false },
          b: { uid: 'b', name: 'Leo K.', stop: 7, level: 1, done: false, points: 900, facts: 200, reach: 4, hidden: false },
          c: { uid: 'c', name: 'Ana P.', stop: 11, level: 1, done: true, points: 15000, facts: 900, reach: 3, hidden: false },
          d: { uid: 'd', name: 'Hidden Kid', stop: 11, level: 4, done: true, points: 99999, facts: 900, reach: 9, hidden: true },
          e: { uid: 'e', name: 'Sam T.', stop: 7, level: 3, done: false, points: 1200, facts: 50, reach: 2, hidden: false } };
          __FF.attract.boardState = 'ok'; })()""")
        ev(page, "__FF.attractShow('scores')"); page.wait_for_timeout(700)
        names = ev(page, "[...document.querySelectorAll('.tscores .tsr .nm')].map(e => e.textContent)")
        check(names[:4] == ["Ana P.", "Sam T.", "Leo K.", "Maya R."] and "Hidden Kid" not in names, "ranked like the scoreboard (beat Pete, then landmark, level, points); hidden kids not shown: %s" % names[:5])
        row0 = ev(page, "[...document.querySelectorAll('.tscores .tsr:nth-child(4) span')].map(e => e.textContent)")
        check(row0 == ["1ST", "Ana P.", "BEAT PETE!", "15,000"], "row: rank, name, landmark, points %s" % row0)
        check("7 " in ev(page, "document.querySelectorAll('.tscores .tsr .wh')[1].textContent") and page.locator(".tscores .tsr.empty").count() == 6, "landmark shown ('%s'); 6 rows still empty" % ev(page, "document.querySelectorAll('.tscores .tsr .wh')[1].textContent"))
        check(rows_ok(page) == "ok", "five rows fit (%s)" % rows_ok(page))
        page.screenshot(path=OUT + "attract-scores-rows-%s.png" % size)
        # --- 4. first tap/key: music + Rex start, loop keeps alternating, still on the same screen
        ev(page, "__FF.attractShow('title')")
        press(page, touch, "a")
        check(wait_for(page, "__FF.introTheme.playing", 3000), "first %s starts the Man vs. Math theme" % ("tap" if touch else "key"))
        t_theme = time.time()
        check(page.locator(".tveil.attract").count() == 1 and ev(page, "__FF.attract && __FF.attract.step") == 1 and ev(page, "__FF.G.screen") == "title", "still the attract screen (no menu yet)")
        check(page.inner_text(".tprompt") == ("TAP TO PLAY" if touch else "PRESS ANY KEY TO PLAY"), "prompt now says '%s'" % page.inner_text(".tprompt"))
        check(ev(page, "getComputedStyle(document.querySelector('.tstart')).visibility") == "hidden", "menu still hidden while the audio plays")
        check(not page.locator("#tsay").is_visible(), "Rex's speech box waits for the theme's lead-in (1.2 s)")
        check(wait_for(page, "document.getElementById('tsaytext') && document.getElementById('tsaytext').textContent.length > 3", 9000), "Rex's typed speech starts over the loop")
        check(0.6 <= time.time() - t_theme <= 3, "typing begins ~1.2 s into the theme (%.1f s)" % (time.time() - t_theme))
        check(ev(page, "(!__FF.voice || (__FF.voice.playing === null && !__FF.voice.log.some(x => /^play/.test(x))))"), "no voice audio is played")
        check(page.inner_text("#tsay .iname") == "REX" and ev(page, "document.getElementById('tsaytext').textContent").startswith("Hi"), "caption box says REX: '%s'" % ev(page, "document.getElementById('tsaytext').textContent"))
        seen = set([ev(page, "__FF.attract.show")])
        end = time.time() + MS / 1000 + 2
        while time.time() < end and len(seen) < 2:
            seen.add(ev(page, "__FF.attract.show")); page.wait_for_timeout(100)
        check(len(seen) == 2 and ev(page, "__FF.introTheme.playing"), "the title <-> scores loop keeps alternating while the audio plays")
        check(ev(page, "(() => { const c = document.getElementById('tsay').getBoundingClientRect(), p = document.querySelector('.tprompt').getBoundingClientRect(); return (c.left >= p.right - 1 || c.top >= p.bottom - 1) && c.top >= 0 && c.left >= 0 && c.right <= innerWidth + 1 && c.bottom <= innerHeight + 1; })()"), "Rex's speech box is on screen and clear of the prompt")
        ev(page, "__FF.attractShow('scores')"); page.wait_for_timeout(700)
        check(rows_ok(page) == "ok" and ev(page, "document.querySelector('.tscores .tsr:last-child').getBoundingClientRect().bottom <= document.getElementById('tsay').getBoundingClientRect().top + 1"), "with Rex\'s box up, the score rows still fit above it (%s)" % rows_ok(page))
        page.screenshot(path=OUT + "attract-playing-scores-%s.png" % size)
        ev(page, "__FF.attractShow('title')"); page.wait_for_timeout(700)
        page.screenshot(path=OUT + "attract-playing-%s.png" % size)
        # --- 5. the next tap/key goes on and stops the audio cleanly
        page.wait_for_timeout(500)
        press(page, touch, " ")
        check(wait_for(page, "!document.querySelector('.tveil')", 1500), "next %s leaves the loop" % ("tap" if touch else "key"))
        check(not page.locator("#tsay").is_visible() or ev(page, "document.getElementById('tsay').classList.contains('gone')"), "speech box gone")
        page.wait_for_timeout(700)
        check(ev(page, "!__FF.introTheme.playing && !__FF.introTheme.active && !__FF.introTheme.fading"), "theme fades out and stops")
        check(ev(page, "__FF.attract") is None and ev(page, "__FF.G.screen") == "title", "on the normal title menu")
        check(inside(page, ".tstart") and ev(page, "getComputedStyle(document.querySelector('.tstart')).visibility") == "visible" and page.locator(".tarc").count() >= 2, "menu buttons are there (Play as Guest, Arcade Test, Intro)")
        page.wait_for_timeout(MS + 1500)
        check(page.locator(".tscores").count() == 0 and ev(page, "__FF.G.screen") == "title", "the loop does not come back after the menu is up")
        page.screenshot(path=OUT + "attract-menu-%s.png" % size)
        tp = page.locator(".tstart"); (tp.tap(force=True) if touch else tp.click(force=True))
        check(wait_for(page, "__FF.G.screen === 'intro' || __FF.G.screen === 'map'", 3000), "Play as Guest still starts the game")
        check(not errs, "no console or network errors %s" % errs[:3])
        ctx.close()

    # ---- extra flows (desktop size)
    def fresh(w=1280, h=800, touch=False, url=None):
        c = br.new_context(viewport={"width": w, "height": h}, has_touch=touch); pg = c.new_page(); pg.goto(url or BASE); pg.wait_for_timeout(1200); return c, pg
    print("== speech ends by itself (first time on this device)")
    c, pg = fresh()
    pg.keyboard.press("Enter")   # Enter must count once, not twice (the veil is the primary button)
    check(wait_for(pg, "document.getElementById('tsaytext') && document.getElementById('tsaytext').textContent.length > 3", 9000), "Enter starts the audio and the typed speech")
    check(ev(pg, "__FF.attract && __FF.attract.step") == 1 and pg.locator(".tveil").count() == 1, "one Enter = one press (the loop is still up)")
    t0 = time.time()
    check(wait_for(pg, "__FF.attract && __FF.attract.show", 500) and ev(pg, "document.getElementById('tsaytext').textContent.length") < 60, "the speech is typed out a few letters at a time")
    ev(pg, "__FF.titleSayFinish(); __FF.titleSayFinish()")
    check(wait_for(pg, "!document.querySelector('.tveil')", 1000), "when Rex finishes, the loop ends")
    check(wait_for(pg, "__FF.G.screen === 'intro'", 3000), "first time on this device -> the intro plays on its own (existing flow)")
    c.close()
    print("== speech ends by itself (intro already seen)")
    c, pg = fresh()
    ev(pg, "localStorage.setItem('ff.intro.v1', '1')"); pg.goto(BASE); pg.wait_for_timeout(1200)
    check(ev(pg, "__FF.introSeen()") is True, "intro marked as seen on this device")
    pg.keyboard.press("x")
    check(wait_for(pg, "document.getElementById('tsaytext') && document.getElementById('tsaytext').textContent.length > 3", 9000), "audio and typed speech started")
    ev(pg, "__FF.titleSayFinish(); __FF.titleSayFinish()")
    check(wait_for(pg, "!document.querySelector('.tveil')", 1000), "loop ends and the menu shows when the speech ends")
    pg.wait_for_timeout(1500)
    check(ev(pg, "__FF.G.screen") == "title" and pg.locator(".tstart").is_visible(), "stays on the title menu (no intro replay)")
    c.close()
    print("== sound off: the speech still types, silently")
    c, pg = fresh()
    ev(pg, "__FF.settings.sound = false")
    pg.keyboard.press("a")
    check(wait_for(pg, "document.getElementById('tsaytext').textContent.length > 3", 4000) and ev(pg, "!__FF.introTheme.active") and pg.locator(".tveil.attract").count() == 1, "muted: the first press types Rex's story with no music; the loop keeps going")
    pg.wait_for_timeout(600); pg.keyboard.press("x")
    check(wait_for(pg, "!document.querySelector('.tveil')", 1500), "next press -> menu")
    c.close()
    print("== the full speech types out and ends the loop by itself")
    c, pg = fresh()
    ev(pg, "localStorage.setItem('ff.intro.v1', '1')"); pg.goto(BASE); pg.wait_for_timeout(1200)
    pg.keyboard.press("a")
    check(wait_for(pg, "!document.querySelector('.tveil')", 30000), "after the three caption pages the loop ends by itself (menu shows)")
    check(ev(pg, "__FF.G.screen") == "title" and ev(pg, "__FF.introTheme.playing"), "theme is allowed to finish under the menu")
    c.close()
    print("== guest with saved progress: the high-score screen shows this device's best")
    c, pg = fresh()
    pg.evaluate("__FF.guest(); __FF.Progress.cur.points = { total: 4200, paid: {} }; __FF.Progress.save()")
    pg.goto(BASE); pg.wait_for_timeout(1200)
    ev(pg, "__FF.attractShow('scores')"); pg.wait_for_timeout(700)
    check("YOUR BEST" in pg.inner_text(".tscores .tss"), "'%s'" % pg.inner_text(".tscores .tss"))
    check(pg.locator(".tscores .tsr:not(.empty)").count() == 1 and "4,200" in pg.inner_text(".tscores .tsr:nth-child(4)"), "one row: this device's guest points")
    c.close()
    print("== veil removed (tests / teacher tools) -> plain title, nothing left running")
    c, pg = fresh()
    ev(pg, "document.querySelectorAll('.tveil').forEach(v => v.remove())"); pg.wait_for_timeout(MS + 1500)
    check(ev(pg, "__FF.attract") is None and pg.locator(".tstart").is_visible() and ev(pg, "getComputedStyle(document.querySelector('.tstart')).visibility") == "visible", "menu visible, loop stopped")
    c.close()
    print("== ?debug=1 still opens on the attract screen")
    c, pg = fresh(url=BASE + ("&" if "?" in BASE else "?") + "debug=1")
    check(pg.locator(".tveil.attract").count() == 1, "attract veil present with ?debug=1")
    c.close()
    br.close()
print("\nFAILS:", len(fails))
for f in fails: print(" -", f)
sys.exit(1 if fails else 0)
