# Playwright QA: python3 qa/play.test.py [base_url]
import sys, json, time
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18437/"
OUT = "/workspace/fact-families/qa/"
SIZES = [("ipad-portrait", 820, 1180, True), ("ipad-landscape", 1180, 820, True), ("iphone", 390, 844, True), ("iphone-landscape", 844, 390, True), ("desktop", 1440, 900, False)]
fails = []
def check(cond, msg):
    print(("  ok  " if cond else "  FAIL ") + msg)
    if not cond: fails.append(msg)

def fits(page, sel):
    return page.evaluate("""s => { const r = document.querySelector(s).getBoundingClientRect(); return r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1; }""", sel)

with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"])
    for name, w, h, touch in SIZES:
        print("==", name)
        ctx = b.new_context(viewport={"width": w, "height": h}, has_touch=touch, is_mobile=touch and w < 700, device_scale_factor=2 if touch else 1)
        page = ctx.new_page(); errs = []
        page.on("pageerror", lambda e: errs.append(str(e)))
        page.goto(BASE); page.wait_for_timeout(2200)
        page.screenshot(path=OUT + name + "-1-title.png")
        page.click("text=Play as Guest", force=True); page.wait_for_timeout(500)
        page.screenshot(path=OUT + name + "-2-levels.png")
        lv = 8 if name == "ipad-portrait" else 10 if name == "iphone-landscape" else 1
        page.click('[data-lv="%d"]' % lv); page.wait_for_timeout(400)
        page.click("text=Go!"); page.wait_for_timeout(300)
        c = page.evaluate("__FF.cur()")
        check(c is not None, "problem shown: %s pos=%s" % (c and c["id"], c and c["pos"]))
        if lv == 1: check(c["pos"] == 2, "level 1 blank after the equal sign")
        if lv == 8: check(c["pos"] in (0, 1), "level 8 blank is first or second number")
        # type the answer with real taps on the on-screen keypad
        for d in str(c["answer"]):
            page.locator('.key[data-key="%s"]' % d).tap() if touch else page.locator('.key[data-key="%s"]' % d).click()
        check(page.evaluate("__FF.cur().entry") == str(c["answer"]), "keypad typed entry")
        check(fits(page, ".pad"), "keypad fully on screen")
        check(page.evaluate("(() => { const e = document.querySelector('#eq').getBoundingClientRect(), p = document.querySelector('#plaque').getBoundingClientRect(); return e.left >= p.left - 1 && e.right <= p.right + 1; })()"), "equation fits the board")
        page.screenshot(path=OUT + name + "-3-play.png")
        if touch: page.locator('.key[data-key="enter"]').tap()
        else: page.keyboard.press("Enter")
        page.wait_for_timeout(450)
        check(page.evaluate("__FF.G.R.solved") == 1, "submitted via GO/Enter")
        if name == "desktop":
            # physical keyboard
            c = page.evaluate("__FF.cur()"); page.keyboard.type(str(c["answer"])); page.keyboard.press("Enter"); page.wait_for_timeout(450)
            check(page.evaluate("__FF.G.R.solved") == 2, "physical keyboard answer")
            # --- mastery colors: quick-correct the same fact three times ---
            c = page.evaluate("__FF.cur()"); fid = c["id"]
            r = page.evaluate("__FF.answer(__FF.cur().answer, 1200)"); page.wait_for_timeout(400)
            check(r["kind"] == "quick" and page.evaluate("__FF.G.st.m['%s']" % fid) == 1, "quick-correct #1 -> step 1")
            page.evaluate("__FF.solve(3000)"); page.wait_for_timeout(400)   # 2-5 s, a different fact
            page.evaluate("__FF.G.st.bag.push('%s')" % fid)
            page.evaluate("__FF.solve(3000)"); page.wait_for_timeout(400)
            c = page.evaluate("__FF.cur()"); check(c["id"] == fid and page.get_attribute("#eq", "class") == "m1", "fact returns yellow-orange (m1)")
            col = page.evaluate("getComputedStyle(document.querySelector('#eq')).color"); check(col == "rgb(255, 182, 39)", "yellow-orange color " + col)
            page.screenshot(path=OUT + "desktop-4-yellow-orange.png")
            page.evaluate("__FF.answer(__FF.cur().answer, 1800)"); page.wait_for_timeout(400)
            page.evaluate("__FF.solve(2500)"); page.wait_for_timeout(400)
            page.evaluate("__FF.G.st.bag.push('%s')" % fid)
            c = page.evaluate("__FF.cur()")
            page.evaluate("__FF.solve(2500)"); page.wait_for_timeout(400)
            c = page.evaluate("__FF.cur()"); check(c["id"] == fid and page.get_attribute("#eq", "class") == "m2", "fact returns red-orange (m2)")
            check(page.evaluate("getComputedStyle(document.querySelector('#eq')).color") == "rgb(255, 90, 31)", "red-orange color")
            page.screenshot(path=OUT + "desktop-5-red-orange.png")
            r = page.evaluate("__FF.answer(__FF.cur().answer, 900)"); page.wait_for_timeout(180)
            page.screenshot(path=OUT + "desktop-6-explode.png")
            check(r["exploded"] and page.evaluate("!!__FF.G.st.done['%s']" % fid), "third quick-correct explodes and removes fact")
            page.wait_for_timeout(900)
            check("Facts conquered 1/196" in page.inner_text("#conq"), "progress shows 1/196: " + page.inner_text("#conq"))
            # --- wrong answer: -10% strength, same problem stays, weight 2 ---
            c = page.evaluate("__FF.cur()")
            r = page.evaluate("__FF.wrong(800)"); page.wait_for_timeout(200)
            check(r["kind"] == "wrong" and page.evaluate("__FF.G.R.strength") == 90, "wrong -> strength 90%")
            check(page.evaluate("__FF.cur().id") == c["id"], "same problem stays up after a wrong answer")
            check(page.evaluate("__FF.G.st.w['%s']" % c["id"]) == 2, "missed fact weight = 2")
            page.screenshot(path=OUT + "desktop-7-wrong.png")
            page.evaluate("__FF.solve(4000)"); page.wait_for_timeout(400)
            # slow (>5 s)
            c = page.evaluate("__FF.cur()"); r = page.evaluate("__FF.answer(__FF.cur().answer, 6000)"); page.wait_for_timeout(400)
            check(r["kind"] == "slow" and page.evaluate("__FF.G.st.w['%s']" % c["id"]) == 2, "slow (>5 s) correct counts as a miss")
            # finish the round quickly -> win card with lives
            for i in range(30):
                if page.evaluate("__FF.G.R.over"): break
                page.evaluate("__FF.solve(2500)"); page.wait_for_timeout(330)
            page.wait_for_timeout(500)
            txt = page.inner_text("#overlay-root")
            check("Round won!" in txt and "Base life" in txt and "Time bonus" in txt and "Perfect bonus" in txt and "Total lives" in txt, "win card with lives breakdown")
            R = page.evaluate("({s: __FF.G.R.strength, left: __FF.G.R.leftAtEnd, l: __FF.G.R.lives})")
            check(R["l"]["total"] == 1 + int(R["left"] // 15) + (1 if R["s"] == 100 else 0) and R["l"]["strength"] == 0, "lives = 1 + time + perfect: %s" % json.dumps(R))
            page.wait_for_timeout(1200); page.screenshot(path=OUT + "desktop-8-win.png")
            page.click("text=Arcade ▶"); page.wait_for_timeout(500); page.screenshot(path=OUT + "desktop-9-arcade.png")
            check("Coming soon" in page.inner_text("#cine"), "arcade placeholder")
            page.click("text=Next round"); page.wait_for_timeout(300); page.click("text=Go!"); page.wait_for_timeout(300)
            # timer: shrinks, then runs out -> lose
            page.evaluate("__FF.advance(30000)"); page.wait_for_timeout(300)
            check(page.evaluate("document.querySelector('#h-time').classList.contains('warn')") and page.inner_text("#h-time .tv") == "30", "pie timer at 30 s (warn) " + page.inner_text("#h-time .tv"))
            page.screenshot(path=OUT + "desktop-10-timer30.png")
            page.evaluate("__FF.advance(31000)"); page.wait_for_timeout(500)
            check(page.evaluate("__FF.G.screen") == "lose" and "Time ran out" in page.inner_text("#cine"), "time out -> lose screen")
            check(not page.evaluate("document.querySelector('#cine .again').classList.contains('show')"), "try-again hidden during the 2 s lose screen")
            page.wait_for_timeout(2000)
            check(page.evaluate("document.querySelector('#cine .again').classList.contains('show')"), "one-tap Try again after 2 s")
            page.screenshot(path=OUT + "desktop-11-lose.png")
            page.click("#cine .again"); page.wait_for_timeout(300)
            check(page.evaluate("__FF.G.R && !__FF.G.R.over && __FF.timeLeft() > 59"), "Try again starts a fresh 1-minute round")
            # strength: 9 mistakes = lose
            for i in range(9): page.evaluate("__FF.wrong(500)"); page.wait_for_timeout(60)
            page.wait_for_timeout(400)
            check(page.evaluate("__FF.G.screen") == "lose" and "Out of strength" in page.inner_text("#cine"), "9 mistakes (10%) -> lose")
            # pause holds the clock
            page.wait_for_timeout(2100); page.click("#cine .again"); page.wait_for_timeout(300)
            page.keyboard.press("Escape"); t1 = page.evaluate("__FF.timeLeft()"); page.wait_for_timeout(1200); t2 = page.evaluate("__FF.timeLeft()")
            check(abs(t1 - t2) < 0.01 and page.evaluate("__FF.G.overlay") == "pause", "pause stops the clock")
            page.keyboard.press("Escape")
            # persistence
            page.reload(); page.wait_for_timeout(1500); page.click("text=Play as Guest", force=True); page.wait_for_timeout(400)
            check("1/196 conquered" in page.inner_text('[data-lv="1"]'), "mastery saved on this device: " + page.inner_text('[data-lv="1"]'))
        check(not errs, "no page errors " + "; ".join(errs))
        ctx.close()
    b.close()
print("FAILURES:", len(fails)); [print(" -", f) for f in fails]
sys.exit(1 if fails else 0)
