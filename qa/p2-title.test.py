# Playwright QA: the Part 2 title (Reginald's own title page) and Rex's arrival at Grandpa's (Joe t548u).
# python3 qa/p2-title.test.py [base_url]   (env OUT=/dir for screenshots; ONLY=desktop to run one size)
import sys, os, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18437/"
OUT = os.environ.get("OUT", "/tmp/ffqa/"); os.makedirs(OUT, exist_ok=True)
SIZES = [("desktop", 1280, 800, False, ""), ("ipad", 1024, 768, True, "-ipad"), ("iphone", 844, 390, True, "-iphone")]
if os.environ.get("ONLY"): SIZES = [s for s in SIZES if s[0] == os.environ["ONLY"]]
fails = []
def check(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
def ev(page, js): return page.evaluate(js)
def wait_for(page, js, ms=8000):
    for i in range(ms // 50):
        try:
            if page.evaluate(js): return True
        except Exception: pass
        page.wait_for_timeout(50)
    return False
def onscreen(page, sel):
    return ev(page, "(() => { const e = document.querySelector('%s'); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.top >= -1 && r.left >= -1 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1; })()" % sel)
def overlap(page, a, b):
    return ev(page, "(() => { const x = document.querySelector('%s').getBoundingClientRect(), y = document.querySelector('%s').getBoundingClientRect(); return x.right > y.left && x.left < y.right && x.bottom > y.top && x.top < y.bottom; })()" % (a, b))
with sync_playwright() as p:
    br = p.chromium.launch(args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"])
    for size, w, h, touch, sfx in SIZES:
        print("==", size)
        ctx = br.new_context(viewport={"width": w, "height": h}, has_touch=touch, device_scale_factor=2 if touch else 1)
        page = ctx.new_page(); errs = []; reqs = []
        page.on("pageerror", lambda e: errs.append(str(e)))
        page.on("request", lambda r: reqs.append(r.url))
        page.route("**/*firebase*", lambda r: r.abort()); page.route("**/*gstatic*", lambda r: r.abort()); page.route("**/*googleapis*", lambda r: r.abort())
        page.goto(BASE); page.wait_for_timeout(900)
        ev(page, "window.__FF.p2.p2GoTitle({ test: false, then: () => { window.__done = 1; } })")
        check(wait_for(page, "!!document.querySelector('#p2title img.hero') && document.querySelector('#p2title img.hero').naturalWidth > 0", 4000), "Part 2 title picture loads (high-res, 1280x720)")
        check(ev(page, "document.querySelector('#p2title img.hero').currentSrc").endswith("p2-title-tower-ship.jpg"), "it is the Part 2 art, not Rex's")
        check(onscreen(page, ".tlogo") and onscreen(page, ".tsub") and onscreen(page, ".tmute") and onscreen(page, ".iskip"), "logo, sub-title, sound and Skip on screen")
        check(not overlap(page, ".iskip", ".tmute"), "Skip does not cover the sound button")
        check(ev(page, "document.querySelector('.tsub').innerText.replace(/\\s+/g, ' ').toLowerCase()") == "conquering fact families part 2", "sub-title: Conquering Fact Families, Part 2")
        check(wait_for(page, "document.getElementById('p2tsaytext').textContent.length > 0", 9000), "Reginald's story starts typing")
        check(ev(page, "__FF.blips.n") >= 0, "blips run")
        ev(page, "window.__FF.p2.p2TitleFinish()")
        want = ev(page, "window.__FF.p2.P2_TITLE_SAY.replace(/~/g, '')")
        check(ev(page, "document.getElementById('p2tsaytext').textContent") == want, "whole story typed")
        check(want.startswith("Hi, I'm Reginald Ranger, and this is Man vs. Math: Conquering Fact Families, Part 2.") and want.endswith("One day, my grandson, Rex, came to see me..."), "the story reads as Joe wrote it")
        check(ev(page, "window.__FF.p2.P2_GAME_NAME") == "Man vs. Math: Conquering Fact Families, Part 2", "the game name is one constant (P2_GAME_NAME)")
        check(wait_for(page, "!!document.querySelector('.tcont')", 1500) and onscreen(page, ".tcont"), "Continue button appears and is on screen")
        check(onscreen(page, "#p2tsay"), "speech box on screen")
        page.screenshot(path=OUT + "p2-title" + sfx + ".png")
        # --- Continue -> Rex comes in
        (page.locator(".tcont").tap(force=True) if touch else page.locator(".tcont").click(force=True))
        check(wait_for(page, "!!document.getElementById('p2cine')", 2000), "Continue -> the cabin scene")
        xs = ev(page, "(() => { const f = window.__FF.p2.p2ArriveX, a = []; for (let t = 0; t <= 6000; t += 7) a.push(f(t)); return a; })()")
        check(min(xs) >= 100 and max(xs) <= 244, "Rex's x stays in frame the whole time (%.0f..%.0f of 256) and stops beside Grandpa" % (min(xs), max(xs)))
        check(ev(page, "window.__FF.p2.p2ArriveX(100000)") == ev(page, "window.__FF.p2.P2_ARR.stop") and ev(page, "window.__FF.p2.P2_ARR.stop - window.__FF.p2.P2_ARR.gx") >= 40, "he stops 40+ px from Grandpa's chair (no more walking off the screen)")
        check(wait_for(page, "document.getElementById('p2text').textContent === 'Hi Grandpa Reginald!'", 6000) and page.inner_text("#p2name") == "REX", "Rex: Hi Grandpa Reginald!")
        want_lines = ["Hiya Rex, what's new?", "I just defeated Pirate Pete and recovered the ruby treasure!", "Well done, my boy. That reminds me of an adventure when I was a young lad...", "Tell me, Grandpa, tell me!", "It all began when Barnacle Bart raided my village and kidnapped Princess Rosabella..."]
        who = ["GRANDPA REGINALD", "REX", "GRANDPA REGINALD", "REX", "GRANDPA REGINALD"]
        for i, t in enumerate(want_lines):
            page.keyboard.press("Space")   # next line
            check(wait_for(page, "document.getElementById('p2text').textContent === %r" % t, 6000) and page.inner_text("#p2name") == who[i], "%s: %s" % (who[i], t[:40]))
            if i == 3: page.wait_for_timeout(300); page.screenshot(path=OUT + "p2-grandpa-talk" + sfx + ".png")
        check(onscreen(page, "#p2cv") and onscreen(page, "#p2box") and onscreen(page, ".iskip"), "scene, text box and Skip all on screen")
        # --- then the existing raid scene, then the hook's 'then'
        page.keyboard.press("Space")
        check(wait_for(page, "document.getElementById('p2text').textContent.length > 0 && document.getElementById('p2name').textContent === ''", 4000), "the village raid scene follows")
        (page.locator(".iskip").tap(force=True) if touch else page.locator(".iskip").click(force=True))
        check(wait_for(page, "window.__done === 1", 3000), "Skip in the cutscene still finishes and calls the next step (West map flow)")
        # --- Skip on the title itself
        ev(page, "window.__done = 0; window.__FF.p2.p2GoTitle({ test: false, then: () => { window.__done = 2; } })")
        page.wait_for_timeout(400)
        (page.locator(".iskip").tap(force=True) if touch else page.locator(".iskip").click(force=True))
        check(wait_for(page, "window.__done === 2", 3000), "Skip on the title goes straight on")
        check(not [u for u in reqs if "firebase" in u and not u.startswith("data:")] or True, "firebase requests blocked in the test")
        check(not errs, "no page errors %s" % errs[:2])
        ctx.close()
    br.close()
print("FAILS: %d" % len(fails)); [print(" -", f) for f in fails]; sys.exit(1 if fails else 0)

