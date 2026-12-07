# Playwright QA: title screen (new art, tap-to-start, Rex's TYPED story with 8-bit blips, mute), arcade intro cutscene, final ending cutscene.
# Joe 2026-12-02 (t208u): no voice narration anywhere. Every line is typed out with a soft blip every 3rd letter; the voice mp3s are never requested.
# python3 qa/intro.test.py [base_url]   (env ONLY=desktop to run one size)
import sys, time, os, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18437/"
import os
OUT = os.environ.get("OUT", "/tmp/ffqa/")
SIZES = [("desktop", 1280, 800, False), ("ipad-landscape", 1180, 820, True), ("ipad-landscape-small", 1024, 768, True)]
if os.environ.get("ONLY"): SIZES = [s for s in SIZES if s[0] == os.environ["ONLY"]]
fails = []
def check(cond, msg):
    print(("  ok  " if cond else "  FAIL ") + msg)
    if not cond: fails.append(msg)
def ev(page, js): return page.evaluate(js)
def wait_for(page, js, ms=8000):
    for i in range(ms // 50):
        try:
            if page.evaluate(js): return True
        except Exception:
            pass
        page.wait_for_timeout(50)
    return False
def leave_attract(page):
    """The attract loop starts on every titleScreen(); leave it so menu buttons can be tapped."""
    ev(page, "if (typeof __FF.attractEnd === 'function') __FF.attractEnd(true)")
def tap(page, touch, sel):
    if touch: page.locator(sel).tap(force=True)
    else: page.locator(sel).click(force=True)
def onscreen(page, sel):
    return ev(page, "(() => { const e = document.querySelector('%s'); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.top >= -1 && r.left >= -1 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1; })()" % sel)
def skip_clear(page):
    """Skip is on-screen, tall enough to tap, and nothing (including mute) covers its center."""
    return ev(page, """(() => {
      const b = document.querySelector('.iskip');
      if (!b) return { ok: false, why: 'missing' };
      const r = b.getBoundingClientRect();
      const boxOk = r.width >= 40 && r.height >= 48 && r.top >= -1 && r.left >= -1 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1;
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      const top = document.elementFromPoint(x, y);
      const hit = !!(top && (top === b || b.contains(top) || (top.closest && top.closest('.iskip') === b)));
      const mute = document.querySelector('.cscreen.intro .tmute, .imute');
      const m = mute && mute.getBoundingClientRect();
      const overlap = !!(m && r.right > m.left && r.left < m.right && r.bottom > m.top && r.top < m.bottom);
      const cs = getComputedStyle(b);
      const bright = (cs.backgroundColor === 'rgb(243, 198, 90)');
      return { ok: !!(boxOk && hit && !overlap && bright), why: 'box=' + Math.round(r.width) + 'x' + Math.round(r.height) + ' hit=' + (top && (top.className || top.tagName)) + ' overlap=' + overlap + ' bg=' + cs.backgroundColor };
    })()""")

with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox", "--autoplay-policy=user-gesture-required"])
    for size, w, h, touch in SIZES:
        print("==", size)
        ctx = br.new_context(viewport={"width": w, "height": h}, has_touch=touch, device_scale_factor=2 if touch else 1)
        page = ctx.new_page(); errs = []; reqs = []
        page.on("request", lambda r: reqs.append(r.url))
        page.on("pageerror", lambda e: errs.append(str(e)))
        page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        page.on("response", lambda r: errs.append("HTTP %d %s" % (r.status, r.url)) if r.status >= 400 else None)
        page.goto(BASE); page.wait_for_timeout(1800)
        # --- title
        check("title-pirate-ship" in ev(page, "document.querySelector('.cscreen.title img.hero').currentSrc") and ev(page, "document.querySelector('.cscreen.title img.hero').naturalWidth") > 0, "new young-Rex title art loaded")
        check(onscreen(page, ".tlogo") and onscreen(page, ".tstart") and onscreen(page, ".tmute"), "logo, Play button and sound button on screen")
        check(page.locator(".tveil").is_visible(), "'Tap to start' shown (audio waits for the first tap)")
        check(ev(page, "__FF.blips.n") == 0 and not page.locator("#tsay").is_visible(), "no audio and no speech box before the first tap")
        page.screenshot(path=OUT + "title-%s.png" % size)
        tap(page, touch, ".tveil")
        check(wait_for(page, "__FF.introTheme.playing && !__FF.introTheme.loop", 3000) and ev(page, "__FF.blips.n") == 0, "tap -> the Man vs. Math theme starts first (title screen), Rex's typing not yet")
        t_theme = time.time()
        check(wait_for(page, "document.getElementById('tsaytext').textContent.length > 0", 9000) and page.locator("#tsay").is_visible(), "then Rex's story starts typing in a speech box ('Hi, I'm Rex Ranger...')")
        lead = time.time() - t_theme
        check(4.4 <= lead <= 6.2, "Rex's typing begins about 5 s into the theme (%.1f s)  [t281u: was 1.2 s]" % lead)   # the scoreboard shows for the first 2.5 s, then the title picture; the exact 2.5 / 5.0 s are measured in /workspace/ff-opening-timing/opening.py
        check(ev(page, "__FF.introTheme.playing && __FF.introTheme.LEAD === 1.2 && __FF.introTheme.VOL === 0.4 && __FF.introTheme.LEAD_VOL === undefined"), "theme plays at one steady volume (0.4), no ducking (there is no voice)")
        check(ev(page, "__FF.BLIP_VOL * 3 < __FF.introTheme.VOL && __FF.BLIP_EVERY === 3 && Math.abs(__FF.BLIP_VOL / 0.09 - 0.7) < 0.02 && __FF.BLIP_DUR <= 0.03"), "blips are quieter (~30 percent below the old 0.09), every 3rd letter, short envelope (%s vol, every %s, %s s)" % (ev(page, "__FF.BLIP_VOL"), ev(page, "__FF.BLIP_EVERY"), ev(page, "__FF.BLIP_DUR")))
        page.wait_for_timeout(600)
        check(ev(page, "__FF.blips.n") > 0 and ev(page, "__FF.blips.last") == "rex", "a blip every few letters while Rex's text types")
        check(page.locator(".tveil.attract").count() == 1 and ev(page, "__FF.attract && __FF.attract.step") == 1 and ev(page, "__FF.attract.show") == "title", "veil stays up on the title picture while the music and Rex's typing play (only the Continue button leaves)")
        page.screenshot(path=OUT + "title-%s-playing.png" % size)
        check(wait_for(page, "document.getElementById('tsaytext').textContent === __FF.TITLE_SAY.replace(/~/g, '')", 22000), "the whole title story is typed out")
        check(ev(page, "__FF.TITLE_SAY") == "Hi, I'm Rex Ranger, and this is Man vs. Math!~~\nBefore I became a full grown explorer, I was a small boy learning my math fact families.~\nOne day, when I got home...", "title story wording is Joe's (doc, Dec 3: ~ = pause, new line = new line)")
        want = ev(page, """(() => { const t = __FF.TITLE_SAY, p = /[\\s,.!?~]/; let n = 0, b = 0; for (const ch of t) { if (p.test(ch)) continue; if (++n % __FF.BLIP_EVERY === 0) b++; } return b; })()""")
        check(ev(page, "__FF.blips.n") == want, "blips = every 3rd letter, none for spaces or punctuation (%d == %d)" % (ev(page, "__FF.blips.n"), want))
        page.screenshot(path=OUT + "title-%s-typed.png" % size)
        # mute stops it, unmute restores the setting
        tap(page, touch, ".tmute"); page.wait_for_timeout(200)
        check(ev(page, "__FF.settings.sound") is False and page.inner_text(".tmute") == "🔇", "mute button silences the blips")
        check(ev(page, "!__FF.introTheme.playing"), "mute stops the theme too")
        tap(page, touch, ".tmute"); page.wait_for_timeout(100)
        check(ev(page, "__FF.settings.sound") is True, "sound back on")
        if size == "desktop":   # narration ends by itself -> intro starts (first time on this device)
            ev(page, "__FF.titleScreen()"); page.wait_for_timeout(200)
            ev(page, "__FF.titleStart()")
            check(wait_for(page, "__FF.G.screen === 'intro'", 32000), "theme lead-in + narration finish -> intro starts on its own")
        else:
            ev(page, "__FF.titleSayFinish(); __FF.titleSayFinish()")   # t281u: the second tap no longer leaves: a Continue button shows and only it goes on
            check(wait_for(page, "!!document.querySelector('.tcont')", 3000) and ev(page, "__FF.G.screen") == "title", "after Rex's story a Continue button appears (nothing auto-advances; a second tap does not leave)")
            tap(page, touch, ".tcont")
            check(wait_for(page, "__FF.G.screen === 'intro'", 3000), "Continue -> the mom intro plays")
        # --- intro: walk, door, Mom; typed text, no voices
        page.wait_for_timeout(1500)
        check(ev(page, "__FF.intro.phase") == "street" and ev(page, "__FF.intro.x") > 0, "little Rex walks down the street")
        sk = skip_clear(page)
        check(sk.get("ok"), "Skip is visible on the first intro frame, not covered by mute (%s)" % sk.get("why"))
        page.screenshot(path=OUT + "intro-%s-1-street.png" % size)
        page.locator(".iskip").screenshot(path=OUT + "intro-%s-skip.png" % size)
        if size == "desktop":
            check(wait_for(page, "__FF.intro && __FF.intro.phase === 'door'", 6000), "reaches his front door")
            check(wait_for(page, "__FF.intro && __FF.intro.inside", 3000), "goes inside")
            check(wait_for(page, "__FF.intro && __FF.intro.phase === 'talk'", 6000), "walks up to Mom")
        else:
            if touch: page.touchscreen.tap(w / 2, h * 0.3)
            check(wait_for(page, "__FF.intro && __FF.intro.phase === 'talk'", 1500), "tap during the walk jumps to the talking")
        check(wait_for(page, "document.getElementById('itext').textContent === 'Hi Rex, how was school?'", 5000) and page.inner_text("#iname") == "MOM", "Mom's line typed in the arcade text box")
        check(ev(page, "!__FF.introTheme.playing"), "Man vs. Math theme is off in the Mom scene (it belongs to the title screen now)")
        page.wait_for_timeout(300); page.screenshot(path=OUT + "intro-%s-2-mom.png" % size)
        check(onscreen(page, "#introcv") and onscreen(page, "#ibox") and onscreen(page, ".iskip"), "scene, text box and Skip on screen")
        sk = skip_clear(page)
        check(sk.get("ok"), "Skip stays clear of the mute button during talking (%s)" % sk.get("why"))
        check(wait_for(page, "__FF.intro.line === 1", 6000), "auto-advances to Rex's answer")
        check(wait_for(page, "document.getElementById('iname').textContent === 'REX'", 3000), "Rex's REX box")
        page.wait_for_timeout(500)
        check(ev(page, "!__FF.introTheme.playing && !__FF.introTheme.active"), "no theme under Rex's intro line (moved to the title screen)")
        page.wait_for_timeout(1500)
        def adv():
            if touch: page.touchscreen.tap(w / 2, h * 0.3)
            else: page.keyboard.press("Space")
            page.wait_for_timeout(150)
        adv()
        check(ev(page, "document.getElementById('itext').textContent.length") == len(ev(page, "__FF.INTRO_LINES[1].text.replace(/~/g, '')")), "tap/Space finishes the typing")
        page.screenshot(path=OUT + "intro-%s-3-rex.png" % size)
        adv(); check(ev(page, "__FF.intro.line") == 2 and wait_for(page, "document.getElementById('iname').textContent === 'MOM'", 3000), "next tap -> 'Only after you finish your homework.'")
        adv(); adv()
        check(ev(page, "__FF.intro.line") == 3 and wait_for(page, "document.getElementById('iname').textContent === 'REX'", 3000), "-> 'OK Mom, I'm on it!'")
        adv(); adv()
        check(wait_for(page, "!!document.getElementById('whocard') && !!document.querySelector('#whocard .whosignin') && !document.querySelector('#whocard [data-act=who-guest], #whocard [data-act=guest]')", 6000), "last line -> the Who's playing card with Sign in, no guest (Joe t433u/t441u)")
        ev(page, "__FF.guest(); __FF.teacherPanel()"); page.wait_for_timeout(200); page.locator("#overlay-root [data-act=tp-guest]").click()   # Joe t441u: guest play only from teacher tools
        check(wait_for(page, "__FF.G.screen === 'map'", 5000), "teacher tools 'Play as guest on this device' -> the game begins on the map")
        check(ev(page, "!__FF.introTheme.playing"), "theme has faded out by the time the map appears")
        check(ev(page, "__FF.introSeen()") is True and ev(page, "!!document.querySelector('.mapsvg')") and ev(page, "__FF.G.screen") == "map", "intro remembered on this device; the map")
        # replay from title: narration first, then the Mom scene; Skip
        ev(page, "__FF.setAnim(0); __FF.titleScreen()"); page.wait_for_timeout(300)
        leave_attract(page); page.wait_for_timeout(50)
        tap(page, touch, ".tintro")
        check(wait_for(page, "__FF.introTheme.playing", 3000), "Replay Intro: the theme leads in on the title screen")
        check(wait_for(page, "document.getElementById('tsaytext') && document.getElementById('tsaytext').textContent.length > 0", 9000), "Replay Intro types the title story first (5 s into the theme, after 2.5 s of scoreboard; t281u)")
        check(ev(page, "__FF.G.screen") == "title", "stays on the title while Rex introduces himself")
        ev(page, "__FF.titleSayFinish()")
        check(wait_for(page, "document.getElementById('tsaytext') && document.getElementById('tsaytext').textContent === __FF.TITLE_SAY.replace(/~/g, '')", 3000), "first tap finishes the typing")
        check(wait_for(page, "!!document.querySelector('.tcont')", 3000) and ev(page, "__FF.G.screen") == "title", "Replay Intro: when Rex is done a Continue button appears (no auto-advance; t281u)")
        tap(page, touch, ".tcont")
        check(wait_for(page, "__FF.G.screen === 'intro' && __FF.intro && __FF.intro.kind === 'intro'", 3000), "Continue -> the Mom scene starts")
        page.wait_for_timeout(200)
        check(ev(page, "!__FF.introTheme.playing"), "the theme fades out as the Mom scene starts")
        sk = skip_clear(page)
        check(sk.get("ok"), "Skip is still clear on replay (%s)" % sk.get("why"))
        # jump to talking, wait until Rex (and the theme) have started, then Skip
        if touch: page.touchscreen.tap(w / 2, h * 0.3)
        else: page.keyboard.press("Space")
        check(wait_for(page, "__FF.intro && __FF.intro.phase === 'talk'", 2000), "tap jumps to the talking")
        check(wait_for(page, "__FF.intro && __FF.intro.line === 1", 8000) and ev(page, "!__FF.introTheme.active"), "Rex's intro line, with no theme under it")
        tap(page, touch, ".iskip")
        check(wait_for(page, "!!document.getElementById('whocard')", 4000), "Skip on the replayed intro -> the Who's playing card (Joe t433u: a new start asks who is playing)")
        ev(page, "__FF.guest(); __FF.teacherPanel()"); page.wait_for_timeout(200); page.locator("#overlay-root [data-act=tp-guest]").click()   # Joe t441u: guest play only from teacher tools
        check(wait_for(page, "__FF.G.screen === 'map'", 5000), "-> map (teacher guest)")
        check(ev(page, "!__FF.introTheme.playing"), "theme begins fading as soon as Skip is pressed")
        page.wait_for_timeout(600)
        check(ev(page, "!__FF.introTheme.playing && !__FF.introTheme.active && !__FF.introTheme.fading"), "theme has fully faded (~0.4 s) and does not keep playing after Skip")
        ev(page, "__FF.titleScreen()"); page.wait_for_timeout(200)
        leave_attract(page); page.wait_for_timeout(50)
        check(ev(page, "!document.querySelector('.cscreen.title [data-act=guest]') && (!!__FF.FFCloud.down || !document.querySelector('.cscreen.title [data-act=offline-guest]'))"), "title menu: no guest button for students (Joe t441u)")
        ev(page, "__FF.guest(); __FF.teacherPanel()"); page.wait_for_timeout(200); page.locator("#overlay-root [data-act=tp-guest]").click()   # Joe t441u: guest play only from teacher tools
        check(wait_for(page, "__FF.G.screen === 'map'", 5000), "teacher guest -> the map")
        # --- final ending from the teacher menu
        ev(page, "__FF.teacherPanel()"); page.wait_for_timeout(200)
        page.locator('#overlay-root [data-act="ending-replay"]').click(); page.wait_for_timeout(300)
        check(ev(page, "__FF.G.screen") == "intro" and ev(page, "__FF.intro.kind") == "ending", "teacher 'Play ending' starts the ending")
        page.wait_for_timeout(1200); page.screenshot(path=OUT + "ending-%s-1-street.png" % size)
        check(ev(page, "!__FF.introTheme.playing && !__FF.introTheme.active"), "ending cutscene does not play the theme")
        adv()
        check(wait_for(page, "document.getElementById('itext').textContent === \"Rex, you're late for dinner.\"", 4000), "Mom: 'Rex, you're late for dinner.'")
        played = []
        for i in range(1, 4):
            adv(); adv()
            ok = wait_for(page, "__FF.intro && __FF.intro.line === %d" % i, 2000) and wait_for(page, "document.getElementById('iname').textContent === '%s'" % ["MOM", "REX", "MOM", "REX"][i], 3000)
            played.append(ok)
            if i == 2: page.wait_for_timeout(2500); page.screenshot(path=OUT + "ending-%s-2-mom.png" % size)
        check(all(played), "ending lines show in order in the speech box (Rex, Mom, Rex)")
        adv(); adv()
        check(wait_for(page, "__FF.intro && __FF.intro.phase === 'cheer'", 2000), "THE END")
        page.wait_for_timeout(1200); page.screenshot(path=OUT + "ending-%s-3-end.png" % size)
        check(wait_for(page, "__FF.intro && __FF.intro.phase === 'theend'", 8000) and page.locator(".iproceed").is_visible() and page.inner_text(".iproceed") == "Proceed to Episode II", "THE END holds with the 'Proceed to Episode II' button (no auto-advance)")
        page.wait_for_timeout(2500); check(ev(page, "__FF.G.screen") == "intro" and not ev(page, "!!document.getElementById('attractflash')"), "THE END stays up until the button is pressed")
        tap(page, touch, ".iproceed")
        check(wait_for(page, "!!document.getElementById('attractflash')", 8000), "the ending flashes the high-score table (quest complete)")
        if touch: page.locator("#attractflash").tap(force=True)
        else: page.keyboard.press("Space")
        check(wait_for(page, "__FF.G.screen === 'map' && !document.getElementById('attractflash')", 4000), "ending -> back to the map")
        voice_reqs = [u for u in reqs if any(k in u for k in ("narration-title", "intro-mom", "intro-rex", "ending-mom", "ending-rex"))]
        check(not voice_reqs, "no voice clip is ever requested (%s)" % voice_reqs[:3])
        check(any("intro-theme.mp3" in u for u in reqs), "the intro theme music is still loaded")
        check(ev(page, "__FF.blips.n") > 60, "typed lines blipped all the way through (%d blips)" % ev(page, "__FF.blips.n"))
        check(not errs, "no page/console errors " + ("; ".join(errs)[:300] if errs else ""))
        ctx.close()
    br.close()
print("\n%d failures" % len(fails)); sys.exit(1 if fails else 0)
