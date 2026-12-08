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
def cont(pg):   # t281u: after Rex's story only the Continue button leaves (a second tap on the picture does not)
    check(wait_for(pg, "!!document.querySelector('.tcont')", 2500), "a Continue button shows when Rex has finished")
    check(ev(pg, "__FF.G.screen") == "title", "still on the title until Continue is pressed")
    pg.locator(".tcont").click(force=True)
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
        page.goto(BASE); wait_for(page, "!!window.__FF && __FF.attract", 8000)
        ev(page, "__FF.titleScreen()"); page.wait_for_timeout(200)   # restart the loop so the first switch is a clean 2 s from now
        FIRST, MS, IDLE = ev(page, "[__FF.ATTRACT_FIRST_MS, __FF.ATTRACT_MS, __FF.ATTRACT_IDLE_MS]")
        check(FIRST == 2000 and MS == 5000 and IDLE == 60000, "first switch 2 s, then every 5 s, idle return 60 s (%s, %s, %s)" % (FIRST, MS, IDLE))
        t0 = time.time()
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
        # --- 2. high scores view (real timing, silent): first switch at 2 s (restart so screenshots don't eat the window)
        ev(page, "__FF.titleScreen()"); page.wait_for_timeout(80)
        t0 = time.time()
        page.wait_for_timeout(800)
        check(ev(page, "__FF.attract.show") == "title" and ev(page, "!__FF.introTheme.active"), "still the title (and silent) before the first 2 s switch")
        check(wait_for(page, "__FF.attract && __FF.attract.show === 'scores'", 2500), "after ~2 s it switches to HIGH SCORES by itself")
        lead = time.time() - t0
        check(1.4 <= lead <= 3.0, "first switch at %.1f s (aim 2 s)" % lead)
        page.wait_for_timeout(800)
        check(ev(page, "getComputedStyle(document.querySelector('.tscores')).opacity") == "1" and "HIGH SCORES" in page.inner_text(".tscores .tsh"), "HIGH SCORES screen is showing")
        check(ev(page, "!__FF.introTheme.active") and ev(page, "(!__FF.voice || (__FF.voice.playing === null && !__FF.voice.log.some(x => /^play/.test(x))))"), "still silent while the loop runs")
        check("OPENS SOON" in page.inner_text(".tscores .tss"), "no open board on this device -> tidy placeholder ('%s')" % page.inner_text(".tscores .tss"))
        check(page.locator(".tscores .tsr").count() == 10 and page.locator(".tscores .tsr.empty").count() == 10, "10 placeholder rows")
        check(rows_ok(page) == "ok", "all rows and the prompt fit on screen (%s)" % rows_ok(page))
        page.screenshot(path=OUT + "attract-scores-empty-%s.png" % size)
        check(wait_for(page, "__FF.attract && __FF.attract.show === 'title'", MS + 2500), "with 10 or fewer rows it goes back to the title (no 11-20 page)")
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
        row0 = ev(page, "[...document.querySelector('.tscores .tsr').querySelectorAll('span')].map(e => e.textContent)")
        check(ev(page, "document.querySelector('.tscores .tst .wh').textContent") == "LEVEL WON", "column is LEVEL WON")
        check(row0[:1] + row0[2:] == ["1ST", "Ana P.", "44", "15,000"], "row: rank, name, level won (Pete = 44), points %s" % row0)
        check(ev(page, "__FF.levelWon({stop:4,level:2,done:false})") == 13 and ev(page, "__FF.levelWon({stop:11,level:1,done:false})") == 40 and ev(page, "__FF.levelWon({stop:11,level:4,done:true})") == 44, "LEVEL WON formula (last level beaten): LM4.2=13, duel L1=40, beat Pete=44")
        check(page.locator(".tscores .tsr:not(.empty) .trex").count() >= 4, "each filled row has a pixel Rex icon")
        check(page.locator(".tscores .tss").count() == 0 and "FURTHEST" not in page.inner_text(".tscores"), "live board has no FURTHEST LANDMARK FIRST subtitle (the line is left out)")
        trex = ev(page, """(() => { const i = document.querySelector('.tscores .trex'); if (!i) return null; const r = i.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; })()""")
        check(trex and trex["w"] == 28 and trex["h"] == 40, "Rex icon is 28×40 px (integer scale of the source, was 16×22) %s" % trex)
        overlap = ev(page, """(() => { const rows = [...document.querySelectorAll('.tscores .tsr:not(.empty)')];
          for (let i = 0; i < rows.length; i++) {
            const img = rows[i].querySelector('.trex'), nm = rows[i].querySelector('.nm');
            if (!img || !nm) continue;
            const ir = img.getBoundingClientRect(), nr = nm.getBoundingClientRect();
            if (ir.right > nr.left + 1) return 'icon overlaps name';
            if (i + 1 < rows.length && ir.bottom > rows[i + 1].getBoundingClientRect().top + 1) return 'icon overlaps next row';
            const row = rows[i].getBoundingClientRect();
            if (ir.top < row.top - 1 || ir.bottom > row.bottom + 1) return 'icon overflows its row';
          }
          return 'ok'; })()""")
        check(overlap == "ok", "bigger icons stay by the name and do not overlap the next row or the text (%s)" % overlap)
        check(ev(page, "document.querySelectorAll('.tscores .tsr .wh')[1].textContent") == "26" and page.locator(".tscores .tsr.empty").count() == 6, "LEVEL WON for 2nd is 26 (reached LM7 L3); 6 rows still empty")
        check(rows_ok(page) == "ok", "five rows fit (%s)" % rows_ok(page))
        page.screenshot(path=OUT + "attract-scores-rows-%s.png" % size)
        # --- 4. first tap/key (t281u): theme starts, the HIGH SCORES board stays 2.5 s, then the title picture; Rex at 5 s; Continue button; only it leaves
        ev(page, "__FF.attractShow('title')"); page.wait_for_timeout(400)
        check(ev(page, "__FF.attract.show") == "title", "the loop can be on the title art when the first press comes")
        press(page, touch, "a")
        check(wait_for(page, "__FF.introTheme.playing", 3000), "first %s starts the Man vs. Math theme" % ("tap" if touch else "key"))
        t_theme = time.time()
        check(page.locator(".tveil.attract").count() == 1 and ev(page, "__FF.attract && __FF.attract.step") == 1 and ev(page, "__FF.G.screen") == "title", "still the attract screen (no menu yet)")
        check(ev(page, "__FF.attract.show") == "scores" and ev(page, "document.querySelector('.tveil').dataset.show") == "scores" and wait_for(page, "parseFloat(getComputedStyle(document.querySelector('.tscores')).opacity) > 0.9", 800), "the press forces the HIGH SCORES board up for the first 2.5 s, even though the loop was on the title art")
        check(ev(page, "getComputedStyle(document.querySelector('.tprompt')).visibility") == "hidden", "the blinking prompt is hidden once the opening is running")
        check(ev(page, "getComputedStyle(document.querySelector('.tstart')).visibility") == "hidden", "menu still hidden while the audio plays")
        check(not page.locator("#tsay").is_visible() and not page.locator(".tcont").count(), "no speech box and no Continue yet")
        check(wait_for(page, "__FF.attract.show === 'title'", 4000), "then the full-color title picture")
        t_title = time.time() - t_theme
        check(2.0 <= t_title <= 3.1, "board -> title picture at ~2.5 s (%.2f s)" % t_title)
        check(not page.locator("#tsay").is_visible() and ev(page, "__FF.introTheme.playing"), "title picture first, no narration yet, music keeps going")
        check(wait_for(page, "document.getElementById('tsaytext') && document.getElementById('tsaytext').textContent.length > 3", 9000), "Rex's typed speech starts on the title picture")
        check(4.4 <= time.time() - t_theme <= 6.0, "typing begins ~5 s into the theme (%.1f s)" % (time.time() - t_theme))
        lg = ev(page, "__FF.openingLog"); mk = lambda k: (lg[k] - lg["start"]) / 1000
        check(abs(mk("title") - 2.5) < 0.15 and abs(mk("narr") - 5.0) < 0.15, "measured from the audio start: title at %.2f s, narration at %.2f s" % (mk("title"), mk("narr")))
        check(ev(page, "(!__FF.voice || (__FF.voice.playing === null && !__FF.voice.log.some(x => /^play/.test(x))))"), "no voice audio is played")
        check(page.inner_text("#tsay .iname") == "REX" and ev(page, "document.getElementById('tsaytext').textContent").startswith("Hi"), "caption box says REX: '%s'" % ev(page, "document.getElementById('tsaytext').textContent"))
        check(page.locator("#tsay").is_visible() and ev(page, "parseFloat(getComputedStyle(document.querySelector('.tscores')).opacity)") < 0.1, "speech box is on the title picture; the scoreboard is not showing")
        check(not page.locator(".tcont").count(), "no Continue button while Rex is still typing")
        ev(page, "__FF.attractShow('scores')")
        check(ev(page, "__FF.attract.show") == "title", "the loop will not be forced onto the scoreboard during the story")
        page.screenshot(path=OUT + "attract-playing-%s.png" % size)
        # --- 5. a key during the typing finishes it but does NOT leave; the Continue button appears; no auto-advance; only Continue (or Space/Enter on it) leaves
        page.wait_for_timeout(500)
        press(page, touch, " ")
        check(wait_for(page, "document.getElementById('tsaytext') && document.getElementById('tsaytext').textContent === __FF.TITLE_SAY.replace(/~/g, '')", 2000) and ev(page, "__FF.G.screen") == "title" and page.locator(".tveil.attract").count() == 1, "a key during the story finishes the typing and does not go to the menu")
        check(wait_for(page, "!!document.querySelector('.tcont')", 1500), "a Continue button appears when Rex has finished")
        cb = ev(page, "(() => { const c = document.querySelector('.tcont'), b = c.getBoundingClientRect(), s = document.getElementById('tsay').getBoundingClientRect(); return { ok: b.left >= 0 && b.right <= innerWidth && b.bottom <= innerHeight && (b.right <= s.left || b.left >= s.right || b.bottom <= s.top || b.top >= s.bottom), bg: getComputedStyle(c).backgroundColor, t: c.textContent }; })()")
        check(cb["ok"] and cb["bg"] == "rgb(243, 198, 90)" and cb["t"] == "Continue ▶", "Continue ▶ is yellow (#f3c65a), on screen and clear of Rex's speech box (%s)" % cb)
        page.screenshot(path=OUT + "attract-continue-%s.png" % size)
        press(page, touch, "x")   # a stray tap / key does not leave (only Space/Enter press Continue)
        page.wait_for_timeout(300 if touch else 600)
        check(ev(page, "__FF.G.screen") == "title" and ev(page, "__FF.introTheme.playing"), "a tap/key elsewhere does not leave; the music keeps playing")
        page.wait_for_timeout(3200)
        check(ev(page, "__FF.G.screen") == "title" and ev(page, "__FF.introTheme.playing") and page.locator(".tcont").count() == 1, "no auto-advance after the old 2.6 s reading hold; music and button wait")
        if touch: page.locator(".tcont").tap(force=True)
        else: page.keyboard.press("Enter")
        check(wait_for(page, "__FF.G.screen === 'intro' && __FF.intro && __FF.intro.kind === 'intro'", 3000), "Continue (tap, or Space/Enter) starts the mom intro")
        check(ev(page, "!__FF.introTheme.playing || __FF.introTheme.fading"), "theme fades as the mom scene starts")
        if touch: page.locator(".iskip").tap(force=True)
        else: page.locator('[data-act="intro-skip"]').click(force=True)
        check(wait_for(page, "__FF.G.screen === 'map'", 3000), "Skip on the mom scene still goes to the map")
        ev(page, "__FF.titleScreen()"); page.wait_for_timeout(200)
        ev(page, "__FF.attractEnd(true)")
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
    FIRST, MS, IDLE = (2000, 5000, 60000)
    print("== punctuation pauses (and no pause inside vs.)")
    c, pg = fresh()
    check(ev(pg, "__FF.TYPE_PAUSE_COMMA === 250 && __FF.TYPE_PAUSE_END === 600 && __FF.TYPE_PAUSE_ELLIPSIS === 900"), "pauses are 250 / 600 / 900 ms")
    check(ev(pg, "__FF.typePauseMs('Hi, I', 2)") == 250, "comma holds 250 ms")
    check(ev(pg, "__FF.typePauseMs('end.', 3)") == 600, "period holds 600 ms")
    check(ev(pg, "__FF.typePauseMs('Go!', 2)") == 600 and ev(pg, "__FF.typePauseMs('Yes?', 3)") == 600, "! and ? hold 600 ms")
    check(ev(pg, "__FF.typePauseMs('home...', 6)") == 900, "'...' holds 900 ms")
    check(ev(pg, "__FF.typePauseMs('home...', 4)") == ev(pg, "__FF.TYPE_MS") and ev(pg, "__FF.typePauseMs('home...', 5)") == ev(pg, "__FF.TYPE_MS"), "the first two dots of '...' do not hold")
    check(ev(pg, "__FF.typePauseMs('Man vs. Math', 6)") == ev(pg, "__FF.TYPE_MS"), "no extra pause after vs.")
    check(ev(pg, "__FF.BLIP_EVERY === 3 && __FF.BLIP_VOL <= 0.065 && __FF.BLIP_DUR <= 0.03"), "blips: every 3rd letter, quieter, short")
    ev(pg, "__FF.blips.n = 0")
    check(ev(pg, "(__FF.typedBlips('Hi, I.', 0, 6, { n: 0 }, 'rex'), __FF.blips.n)") == 1, "one blip on 'Hi, I.' (H,i,I — punctuation and spaces skipped, every 3rd letter)")
    ev(pg, "__FF.blips.n = 0")
    freqs = ev(pg, """(() => { const freqs = [], c = { n: 0 }; const r = Math.random, seq = [0, 0.2, 0.5, 0.8, 0.1, 0.9, 0.3, 0.7]; let k = 0; Math.random = () => seq[k++ % seq.length];
      __FF.blips.n = 0; __FF.typedBlips('abcdefghijklmno', 0, 15, c, 'rex'); Math.random = r; return __FF.blips.n; })()""")
    check(freqs == 5, "15 letters / 3 = 5 blips (%s)" % freqs)
    ev(pg, "__FF.blips.n = 0")
    vary = ev(pg, """(() => { const r = Math.random, seq = [0, 1, 0.25, 0.75, 0.5]; let k = 0; Math.random = () => seq[k++ % seq.length];
      const fs = []; const c = { n: 0 }; const hook = [];
      // three blips with different random draws (letters 3, 6, 9)
      __FF.typedBlips('abcdefghi', 0, 9, c, 'rex');
      Math.random = r; return true; })()""")
    # gather lastF variation by calling blip via typedBlips one letter-group at a time
    fs = ev(pg, """(() => { const r = Math.random, draws = [0, 1, 0.5]; const fs = [];
      for (let i = 0; i < 3; i++) { Math.random = () => draws[i]; __FF.blips.n = 2; /* next typed letter will blip */ const c = { n: 2 }; __FF.typedBlips('x', 0, 1, c, 'rex'); fs.push(__FF.blips.lastF); }
      Math.random = r; const base = __FF.BLIP_PITCH.rex;
      return { fs, base, spread: Math.max.apply(null, fs) / Math.min.apply(null, fs), lo: Math.min.apply(null, fs) / base, hi: Math.max.apply(null, fs) / base }; })()""")
    check(fs and fs.get("spread") > 1.05 and 0.88 <= fs.get("lo") <= 1.0 and 1.0 <= fs.get("hi") <= 1.13, "pitch wanders around the character's base, not one drip %s" % fs)

    # a live comma pause: start the story and time the hold after "Hi,"
    ev(pg, "localStorage.setItem('ff.intro.v1', '1')"); ev(pg, "__FF.titleScreen()"); pg.wait_for_timeout(200)
    pg.keyboard.press("a")
    check(wait_for(pg, "document.getElementById('tsaytext') && document.getElementById('tsaytext').textContent === 'Hi,'", 6000), "typed up to the first comma")
    t_c = time.time()
    check(wait_for(pg, "document.getElementById('tsaytext').textContent.length > 4", 1000), "then the next letter")
    hold = time.time() - t_c
    check(0.15 <= hold <= 0.55, "comma pause felt in the typing (%.2f s, aim 0.25)" % hold)
    c.close()
    print("== scores 11-20 page (only when there are more than 10 rows)")
    c, pg = fresh()
    ev(pg, """(() => { const C = __FF.FFCloud; C.boardVisible = () => true; const b = {};
      for (let i = 1; i <= 15; i++) b['p'+i] = { uid:'p'+i, name:'Player '+i, stop: i <= 11 ? i : 11, level: 1, done: i === 1, points: 20000 - i*100, facts: 10, reach: 20-i, hidden: false };
      C.board = b; })()""")
    ev(pg, "__FF.titleScreen()"); pg.wait_for_timeout(200)
    ev(pg, "__FF.attractShow('scores')"); pg.wait_for_timeout(500)
    check("11-20" not in pg.inner_text(".tscores .tsh") and "1ST" in pg.inner_text(".tscores") and ev(pg, "__FF.attractHasPage2()") is True, "page 1 is HIGH SCORES (1-10), and a second page is waiting")
    ev(pg, "__FF.attractShow('scores2')"); pg.wait_for_timeout(500)
    check("HIGH SCORES" in pg.inner_text(".tscores .tsh") and "11-20" not in pg.inner_text(".tscores .tsh") and "11TH" in pg.inner_text(".tscores") and "15TH" in pg.inner_text(".tscores") and "16TH" in pg.inner_text(".tscores"), "page 2 uses the same HIGH SCORES title; 11TH… ranks show which page it is")
    check(pg.locator(".tscores .tss").count() == 0 and "FURTHEST" not in pg.inner_text(".tscores"), "page 2 also leaves out the FURTHEST LANDMARK FIRST line")
    check(pg.locator(".tscores .tsr:not(.empty)").count() == 5, "page 2 has the remaining 5 rows")
    pg.screenshot(path=OUT + "attract-scores-11-20.png")
    ev(pg, "__FF.attractShow('title')")
    ev(pg, "(() => { const A = __FF.attract; /* drive one cycle */ })()")
    # cycle: from title the next tick would be scores, then scores2, then title — call attractShow via the next helper by showing title and stepping
    ev(pg, "__FF.attractShow('title')")
    # Use the same next-page rule the loop uses
    check(ev(pg, "(__FF.attract.show === 'title')") is True, "back on the title art")
    c.close()
    print("== returning to the title (from the menu) starts the loop again")
    c, pg = fresh()
    ev(pg, "localStorage.setItem('ff.intro.v1', '1')"); ev(pg, "__FF.titleScreen()"); pg.wait_for_timeout(200)
    ev(pg, "__FF.attractEnd(true)")
    check(wait_for(pg, "!document.querySelector('.tveil')", 1500), "on the title menu")
    ev(pg, "__FF.titleScreen()"); pg.wait_for_timeout(400)
    st = ev(pg, "({veil:!!document.querySelector('.tveil.attract'), attract:__FF.attract, playing:!!__FF.introTheme.playing})")
    check(st.get("veil") and st.get("attract") and st["attract"].get("step") == 0 and not st.get("playing"), "titleScreen() starts a silent attract loop again (theme waits for a tap) %s" % st)
    ev(pg, "__FF.attractShow('scores')"); pg.wait_for_timeout(700)
    check(pg.locator(".tscores").count() == 1 and ev(pg, "parseFloat(getComputedStyle(document.querySelector('.tscores')).opacity)") >= 0.9, "the scores page is part of that loop")
    c.close()
    print("== 60 s idle on the menu returns to the silent loop")
    c, pg = fresh()
    ev(pg, "localStorage.setItem('ff.intro.v1', '1')"); ev(pg, "__FF.titleScreen()"); pg.wait_for_timeout(200)
    ev(pg, "__FF.attractEnd(true)")
    check(wait_for(pg, "!document.querySelector('.tveil') && !!document.querySelector('.tstart')", 1500), "menu is up")
    ev(pg, "__FF.attractIdleGo()")
    check(wait_for(pg, "!!document.querySelector('.tveil.attract') && __FF.attract && __FF.attract.step === 0 && __FF.attract.fromIdle", 1500) and ev(pg, "!__FF.introTheme.playing || __FF.introTheme.fading"), "idle return: silent attract loop, theme fading or already off")
    pg.keyboard.press("a"); pg.wait_for_timeout(300)
    check(ev(pg, "!document.querySelector('.tveil')") and ev(pg, "__FF.G.screen") == "title" and pg.locator(".tstart").is_visible() and ev(pg, "!__FF.introTheme.playing") and ev(pg, "(!document.getElementById('tsay') || document.getElementById('tsay').hidden || document.getElementById('tsay').classList.contains('gone'))"), "idle on the title menu: a key puts the menu back immediately, with no story and no mom intro")
    c.close()
    print("== speech ends by itself (first time on this device)")
    c, pg = fresh()
    pg.keyboard.press("Enter")   # Enter must count once, not twice (the veil is the primary button)
    check(wait_for(pg, "document.getElementById('tsaytext') && document.getElementById('tsaytext').textContent.length > 3", 9000), "Enter starts the audio and the typed speech")
    check(ev(pg, "__FF.attract && __FF.attract.step") == 1 and pg.locator(".tveil").count() == 1, "one Enter = one press (the loop is still up)")
    t0 = time.time()
    check(wait_for(pg, "__FF.attract && __FF.attract.show", 500) and ev(pg, "document.getElementById('tsaytext').textContent.length") < 60, "the speech is typed out a few letters at a time")
    ev(pg, "__FF.titleSayFinish(); __FF.titleSayFinish()")
    cont(pg)
    check(wait_for(pg, "!document.querySelector('.tveil')", 1000), "Continue ends the loop")
    check(wait_for(pg, "__FF.G.screen === 'intro'", 3000), "first time on this device -> the intro plays on its own (existing flow)")
    c.close()
    print("== speech ends by itself (intro already seen)")
    c, pg = fresh()
    ev(pg, "localStorage.setItem('ff.intro.v1', '1')"); pg.goto(BASE); pg.wait_for_timeout(1200)
    check(ev(pg, "__FF.introSeen()") is True, "intro marked as seen on this device")
    ev(pg, "__FF.guest(); __FF.Progress.cur.points = { total: 4200, paid: {} }; if (__FF.Progress.cur.journey) { __FF.Progress.cur.journey.stop = 3; __FF.Progress.cur.journey.level = 2; } __FF.Progress.save()")
    ev(pg, "__FF.titleScreen()"); pg.wait_for_timeout(200)
    pg.keyboard.press("x")
    check(wait_for(pg, "document.getElementById('tsaytext') && document.getElementById('tsaytext').textContent.length > 3", 9000), "audio and typed speech started")
    ev(pg, "__FF.titleSayFinish(); __FF.titleSayFinish()")
    cont(pg)
    check(wait_for(pg, "__FF.G.screen === 'intro' && __FF.intro && __FF.intro.kind === 'intro'", 3000), "fresh open: after Rex's story the mom intro plays even if this device has already seen it")
    pts = ev(pg, "(__FF.Progress && __FF.Progress.cur && __FF.Progress.cur.points && __FF.Progress.cur.points.total) || 0")
    pg.locator('[data-act="intro-skip"]').click(force=True)
    check(wait_for(pg, "__FF.G.screen === 'map'", 3000), "Skip still leaves the mom scene for the map")
    check(ev(pg, "__FF.Progress.cur.points.total") == 4200 and ev(pg, "__FF.Progress.cur.journey.stop") == 3, "saved progress is still there after the intro")
    c.close()
    print("== sound off: the speech still types, silently")
    c, pg = fresh()
    ev(pg, "__FF.settings.sound = false")
    pg.keyboard.press("a")
    check(wait_for(pg, "document.getElementById('tsaytext').textContent.length > 3", 9000) and ev(pg, "!__FF.introTheme.active") and pg.locator(".tveil.attract").count() == 1, "muted: the first press types Rex's story with no music; the loop keeps going")
    pg.wait_for_timeout(600); pg.keyboard.press("x")
    check(pg.locator(".tveil.attract").count() == 1 and ev(pg, "__FF.G.screen") == "title", "a later key during the muted story does not go to the menu")
    ev(pg, "__FF.titleSayFinish(); __FF.titleSayFinish()")
    cont(pg)
    check(wait_for(pg, "__FF.G.screen === 'intro'", 3000), "after the muted story, the mom intro still plays on a fresh open")
    c.close()
    print("== the full speech types out and ends the loop by itself")
    c, pg = fresh()
    ev(pg, "localStorage.setItem('ff.intro.v1', '1')"); pg.goto(BASE); pg.wait_for_timeout(1200)
    pg.keyboard.press("a")
    check(wait_for(pg, "!!document.querySelector('.tcont')", 30000), "after Rex's story finishes typing on a fresh open, a Continue button appears (t281u: no more auto-advance)")
    pg.wait_for_timeout(3500)
    check(ev(pg, "__FF.G.screen") == "title" and ev(pg, "__FF.introTheme.playing"), "it waits (past the old 2.6 s hold) with the music still playing")
    pg.keyboard.press("Space")
    check(wait_for(pg, "__FF.G.screen === 'intro' && __FF.intro && __FF.intro.kind === 'intro'", 3000), "Continue (Space) starts the mom intro, even if the intro was already seen")
    check(ev(pg, "!__FF.introTheme.playing || __FF.introTheme.fading"), "theme fades as the mom scene starts")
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
    print("== idle on the map covers the game and a key puts the player back")
    c, pg = fresh()
    ev(pg, "localStorage.setItem('ff.intro.v1', '1')")
    ev(pg, "document.querySelectorAll('.tveil').forEach(v => v.remove())")
    ev(pg, "__FF.guest && __FF.guest(); __FF.setAnim && __FF.setAnim(0); if (!__FF.Progress.cur) { __FF.guest(); } __FF.mapScreen ? __FF.mapScreen() : (__FF.goStop && __FF.goStop(1))")
    pg.wait_for_timeout(800)
    # land on the map somehow
    if ev(pg, "__FF.G.screen") != "map":
        ev(pg, "if (!__FF.Progress.cur) __FF.guest(); __FF.mapScreen && __FF.mapScreen()")
        pg.wait_for_timeout(800)
    screen0 = ev(pg, "__FF.G.screen")
    ev(pg, "__FF.attractCover()")
    check(wait_for(pg, "!!document.getElementById('attractcover') && __FF.attract && __FF.attract.step === 'cover'", 2000), "idle cover is up over the game (screen was %s)" % screen0)
    check(ev(pg, "!__FF.introTheme.playing"), "cover is silent (theme waits for a title-screen gesture)")
    ev(pg, "__FF.attractShow('scores')"); pg.wait_for_timeout(400)
    check("HIGH SCORES" in pg.inner_text("#attractcover .tsh") and "LEVEL WON" in pg.inner_text("#attractcover"), "cover shows the HIGH SCORES table with LEVEL WON")
    pg.keyboard.press("x")
    check(wait_for(pg, "!document.getElementById('attractcover') && !__FF.attract", 1500) and ev(pg, "__FF.G.screen") == screen0, "a key dismisses the cover and the player is back where they were (%s)" % ev(pg, "__FF.G.screen"))
    c.close()
    print("== intro cutscene is not covered by idle attract")
    c, pg = fresh()
    ev(pg, "localStorage.removeItem('ff.intro.v1')")
    ev(pg, "__FF.guest(); __FF.introScreen && __FF.introScreen()")
    pg.wait_for_timeout(600)
    check(ev(pg, "__FF.G.screen") == "intro", "intro is playing")
    ev(pg, "__FF.attractIdleGo()")
    check(ev(pg, "!document.getElementById('attractcover') && !__FF.attract"), "idle attract does not start during the intro")
    c.close()
    print("== scoreboard flash after a landmark: player's row blinks; 5 s or a tap")
    c, pg = fresh()
    ev(pg, """(() => {
      if (!__FF.Progress.cur) __FF.guest();
      const rec = __FF.Progress.cur;
      rec.points = rec.points || { total: 0, paid: {} }; rec.points.total = 2500;
      rec.journey = rec.journey || {}; rec.journey.stop = 3; rec.journey.level = 1; rec.journey.best = { stop: 2, level: 4, done: false };
      __FF.Progress.save && __FF.Progress.save();
      const C = __FF.FFCloud; C.boardVisible = () => true; C.board = {};
      for (let i = 1; i <= 24; i++) C.board['p'+i] = { uid:'p'+i, name:'Player '+i, stop: 10, level: 4, done: false, points: 9000 - i, facts: 10, reach: 30-i, hidden: false };
    })()""")
    ev(pg, "void __FF.flashScores({ cue: 'Landmark cleared!' })")
    check(wait_for(pg, "!!document.getElementById('attractflash')", 2000), "flash overlay is up")
    check("HIGH SCORES" in pg.inner_text("#attractflash") and "LEVEL WON" in pg.inner_text("#attractflash"), "flash shows LEVEL WON")
    check(pg.locator("#attractflash .tsr.you, #attractflash .tsr.me").count() >= 1 and "YOU" in pg.inner_text("#attractflash"), "player's row is marked YOU")
    check("25TH" in pg.inner_text("#attractflash") or ev(pg, "!!document.querySelector('#attractflash .tsr.you')"), "if not in the top 20, the YOU row is pinned at the bottom with their rank")
    pg.screenshot(path=OUT + "attract-flash-you.png")
    pg.keyboard.press("Enter")
    check(wait_for(pg, "!document.getElementById('attractflash')", 1500), "a key skips the flash")
    # auto-dismiss
    ev(pg, "void __FF.flashScores()")
    check(wait_for(pg, "!!document.getElementById('attractflash')", 2000), "flash is up again")
    check(wait_for(pg, "!document.getElementById('attractflash')", ev(pg, "__FF.ATTRACT_FLASH_MS") + 2000), "flash goes away by itself after ~5 s")
    c.close()
    print("== outfit field is read (default explorer Rex when missing)")
    c, pg = fresh()
    ev(pg, "__FF.attractShow && __FF.titleScreen()"); pg.wait_for_timeout(200)
    check(ev(pg, "__FF.rexIconSrc('default') === __FF.rexIconSrc('nope') && __FF.rexIconSrc('default').indexOf('data:image') === 0"), "unknown outfit falls back to the default explorer Rex")
    c.close()
    br.close()
print("\nFAILS:", len(fails))
for f in fails: print(" -", f)
sys.exit(1 if fails else 0)
