# Playwright QA: python3 qa/play.test.py [base_url]
import sys, json
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18437/"
OUT = "/workspace/fact-families/qa/"
SIZES = [("ipad-portrait", 820, 1180, True), ("ipad-landscape", 1180, 820, True), ("iphone", 390, 844, True), ("iphone-landscape", 844, 390, True), ("desktop", 1440, 900, False)]
fails = []
def check(cond, msg):
    print(("  ok  " if cond else "  FAIL ") + msg)
    if not cond: fails.append(msg)
def fits(page, sel):
    return page.evaluate("""s => { const r = document.querySelector(s).getBoundingClientRect(); return r.top >= -1 && r.left >= -1 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1; }""", sel)
def tap(page, sel, touch):
    (page.locator(sel).first.tap() if touch else page.locator(sel).first.click())
def finish_round(page, ms=2500):
    for i in range(40):
        if page.evaluate("!__FF.G.R || __FF.G.R.over"): break
        page.evaluate("__FF.solve(%d)" % ms); page.wait_for_timeout(330)
    page.wait_for_timeout(500)

with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    for name, w, h, touch in SIZES:
        print("==", name)
        ctx = b.new_context(viewport={"width": w, "height": h}, has_touch=touch, is_mobile=touch and w < 700, device_scale_factor=2 if touch else 1)
        page = ctx.new_page(); errs = []
        page.on("pageerror", lambda e: errs.append(str(e)))
        page.goto(BASE); page.wait_for_timeout(2200)
        page.screenshot(path=OUT + name + "-1-title.png")
        page.click("text=Play as Guest", force=True); page.wait_for_timeout(700)
        check(page.evaluate("__FF.G.screen") == "map" and "Addition Journey" in page.inner_text("#cine"), "start -> map, Addition journey")
        check(page.locator(".mapsvg .stop").count() == 11, "map has 10 stops + end point")
        check(fits(page, ".mbar .big"), "map Go button on screen")
        page.screenshot(path=OUT + name + "-2-map.png")
        page.click("text=Go to Stop 1"); page.wait_for_timeout(400)
        page.click("text=Go!"); page.wait_for_timeout(300)
        c = page.evaluate("__FF.cur()")
        check(c and c["pos"] == 2 and c["id"].startswith("add:A:"), "stop 1: answer after = (%s)" % (c and c["id"]))
        for d in str(c["answer"]): tap(page, '.key[data-key="%s"]' % d, touch)
        check(page.evaluate("__FF.cur().entry") == str(c["answer"]), "keypad typed entry")
        check(fits(page, ".pad"), "keypad fully on screen")
        page.screenshot(path=OUT + name + "-3-play-stop1.png")
        tap(page, '.key[data-key="enter"]', touch) if touch else page.keyboard.press("Enter")
        page.wait_for_timeout(450)
        check(page.evaluate("__FF.G.R.solved") == 1, "submitted via GO/Enter")
        # stop 6: the mix (form A + missing first/second)
        page.evaluate("__FF.jump(0, 6)"); page.wait_for_timeout(500)
        page.click("text=Go to Stop 6"); page.wait_for_timeout(300); page.click("text=Go!"); page.wait_for_timeout(300)
        seen = set()
        for i in range(25):
            c = page.evaluate("__FF.cur()"); seen.add(c["pos"])
            if c["pos"] in (0, 1) and len(seen) >= 1 and (2 in seen or i > 15): break
            page.evaluate("__FF.solve(2500)"); page.wait_for_timeout(320)
        c = page.evaluate("__FF.cur()")
        check(c["pos"] in (0, 1), "stop 6 shows a missing-number problem (%s)" % c["id"])
        for d in str(c["answer"]): tap(page, '.key[data-key="%s"]' % d, touch)
        check(page.evaluate("(() => { const e = document.querySelector('#eq').getBoundingClientRect(), p = document.querySelector('#plaque').getBoundingClientRect(); return e.left >= p.left - 1 && e.right <= p.right + 1; })()"), "equation fits the board")
        page.screenshot(path=OUT + name + "-4-play-stop6-missing.png")
        if name == "desktop":
            for i in range(60):
                c = page.evaluate("__FF.cur()"); seen.add(c["pos"])
                if seen >= {0, 1, 2}: break
                page.evaluate("__FF.solve(2500)"); page.wait_for_timeout(300)
            check(seen >= {0, 1, 2}, "stop 6 mixes answer-after-= and missing first/second: %s" % sorted(seen))
            page.keyboard.press("Escape"); page.wait_for_timeout(200); page.click("text=Quit round"); page.wait_for_timeout(300)
            page.evaluate("__FF.reset(); __FF.jump(0, 1)"); page.wait_for_timeout(400)
            page.click("text=Go to Stop 1"); page.wait_for_timeout(300); page.click("text=Go!"); page.wait_for_timeout(300)
            c = page.evaluate("__FF.cur()"); page.keyboard.type(str(c["answer"])); page.keyboard.press("Enter"); page.wait_for_timeout(450)
            check(page.evaluate("__FF.G.R.solved") == 1, "physical keyboard answer")
            # --- mastery colors on one item ---
            fid = page.evaluate("__FF.cur().id")
            r = page.evaluate("__FF.answer(__FF.cur().answer, 1200)"); page.wait_for_timeout(400)
            check(r["kind"] == "quick" and page.evaluate("__FF.G.st.m['%s']" % fid) == 1, "quick-correct #1 -> step 1")
            page.evaluate("__FF.solve(3000)"); page.wait_for_timeout(400)
            page.evaluate("__FF.G.st.bag.push('%s')" % fid); page.evaluate("__FF.solve(3000)"); page.wait_for_timeout(400)
            check(page.evaluate("__FF.cur().id") == fid and page.get_attribute("#eq", "class") == "m1", "item returns yellow-orange")
            check(page.evaluate("getComputedStyle(document.querySelector('#eq')).color") == "rgb(255, 182, 39)", "yellow-orange color")
            page.screenshot(path=OUT + "desktop-5-yellow-orange.png")
            page.evaluate("__FF.answer(__FF.cur().answer, 1800)"); page.wait_for_timeout(400)
            page.evaluate("__FF.solve(2500)"); page.wait_for_timeout(400)
            page.evaluate("__FF.G.st.bag.push('%s')" % fid); page.evaluate("__FF.solve(2500)"); page.wait_for_timeout(400)
            check(page.evaluate("__FF.cur().id") == fid and page.evaluate("getComputedStyle(document.querySelector('#eq')).color") == "rgb(255, 90, 31)", "item returns red-orange")
            page.screenshot(path=OUT + "desktop-6-red-orange.png")
            r = page.evaluate("__FF.answer(__FF.cur().answer, 900)"); page.wait_for_timeout(180)
            page.screenshot(path=OUT + "desktop-7-explode.png")
            check(r["exploded"] and page.evaluate("!!__FF.G.st.done['%s']" % fid), "third quick-correct explodes")
            page.wait_for_timeout(900)
            base = fid.split(":")[2]
            check(page.evaluate("!__FF.G.st.done['add:B0:%s'] && !__FF.G.st.done['add:B1:%s']" % (base, base)), "missing-number forms of that fact still need their own 3 quick answers")
            # wrong: -10%, same problem stays, weight 2
            c = page.evaluate("__FF.cur()"); r = page.evaluate("__FF.wrong(800)"); page.wait_for_timeout(200)
            check(r["kind"] == "wrong" and page.evaluate("__FF.G.R.strength") == 90 and page.evaluate("__FF.cur().id") == c["id"] and page.evaluate("__FF.G.st.w['%s']" % c["id"]) == 2, "wrong -> 90%, same problem stays, weight 2")
            page.evaluate("__FF.solve(4000)"); page.wait_for_timeout(400)
            finish_round(page)
            txt = page.inner_text("#overlay-root")
            check("Round passed!" in txt and "Base life" in txt and "Total lives" in txt and "Carried over" not in txt, "win card with lives (no carry yet)")
            L1 = page.evaluate("__FF.G.R.lives.total")
            page.screenshot(path=OUT + "desktop-8-win.png")
            page.click("text=Vine Swing arcade"); page.wait_for_timeout(500)
            check("VINE SWING" in page.inner_text("#cine") and page.evaluate("__FF.J.lives") == L1, "stop 1 arcade placeholder with %d lives" % L1)
            page.screenshot(path=OUT + "desktop-9-arcade.png")
            page.click("text=Lose a life (test)"); page.wait_for_timeout(300)
            check(page.evaluate("__FF.J.lives") == L1 - 1 and page.evaluate("__FF.G.screen") == "arcade", "lose a life (test)")
            page.click("text=Beat it (test)"); page.wait_for_timeout(300)
            check(page.evaluate("__FF.J.stop") == 2 and page.evaluate("__FF.J.carry") == L1 - 1, "beat -> stop 2, carry %d" % (L1 - 1))
            page.wait_for_timeout(1700)
            check("Carried over: %d" % (L1 - 1) in page.inner_text("#cine"), "map shows Carried over")
            page.screenshot(path=OUT + "desktop-10-map-stop2.png")
            page.click("text=Go to Stop 2"); page.wait_for_timeout(400)
            check("Carried over: %d" % (L1 - 1) in page.inner_text("#overlay-root"), "round card shows carry")
            page.click("text=Go!"); page.wait_for_timeout(300); finish_round(page, 1000)
            t = page.inner_text("#overlay-root"); L2 = page.evaluate("__FF.G.R.lives.total")
            check("Carried over" in t and page.evaluate("__FF.J.lives") == L2 + L1 - 1, "win at stop 2: earned %d + carried %d" % (L2, L1 - 1))
            page.screenshot(path=OUT + "desktop-11-win-carry.png")
            page.click("text=Croc Creek Dash arcade"); page.wait_for_timeout(400)
            check("Carried over: %d" % (L1 - 1) in page.inner_text("#cine"), "arcade shows Carried over")
            page.screenshot(path=OUT + "desktop-12-arcade-carry.png")
            for i in range(30):
                if page.evaluate("__FF.G.screen") != "arcade": break
                page.click("text=Lose a life (test)"); page.wait_for_timeout(120)
            check(page.evaluate("__FF.G.screen") == "lose" and page.evaluate("__FF.J.phase") == "math" and page.evaluate("__FF.J.stop") == 2 and page.evaluate("__FF.J.carry") == 0, "out of lives -> back to math at stop 2, nothing carried")
            page.wait_for_timeout(2100); page.click("#cine .again"); page.wait_for_timeout(300)
            check(page.evaluate("__FF.G.overlay") == "start" and "stop 2" in page.inner_text("#overlay-root").lower(), "one tap back to a stop-2 math round")
            # timer and strength losses
            page.click("text=Go!"); page.wait_for_timeout(300)
            page.evaluate("__FF.advance(30000)"); page.wait_for_timeout(300)
            check(page.inner_text("#h-time .tv") == "30", "pie timer at 30 s")
            page.evaluate("__FF.advance(31000)"); page.wait_for_timeout(500)
            check(page.evaluate("__FF.G.screen") == "lose" and "Time ran out" in page.inner_text("#cine"), "time out -> lose")
            page.wait_for_timeout(2100); page.screenshot(path=OUT + "desktop-13-lose.png"); page.click("#cine .again"); page.wait_for_timeout(300)
            check(page.evaluate("__FF.timeLeft() > 59"), "try again = fresh minute")
            for i in range(9): page.evaluate("__FF.wrong(500)"); page.wait_for_timeout(60)
            page.wait_for_timeout(300)
            check("Out of strength" in page.inner_text("#cine"), "9 mistakes -> lose")
            # teacher tools by long-press
            page.wait_for_timeout(2100); page.click("#cine .lquit"); page.wait_for_timeout(500)
            box = page.locator("#mtitle").bounding_box(); page.mouse.move(box["x"] + 20, box["y"] + 10); page.mouse.down(); page.wait_for_timeout(1200); page.mouse.up(); page.wait_for_timeout(200)
            check(page.evaluate("__FF.G.overlay") == "teacher", "long-press map title opens teacher tools")
            page.screenshot(path=OUT + "desktop-14-teacher.png")
            page.click('[data-tpop="2"]'); page.click('[data-tpstop="6"]'); page.click('[data-act="tp-jump"]'); page.wait_for_timeout(400)
            check("Multiplication Journey" in page.inner_text("#cine") and page.evaluate("__FF.J.stop") == 6, "teacher jump to Multiplication stop 6")
            # review mode
            page.evaluate("__FF.teacherPanel()"); page.wait_for_timeout(200); page.click("text=Explode all facts"); page.click("text=Close"); page.wait_for_timeout(200)
            page.click("text=Go to Stop 6"); page.wait_for_timeout(300); page.click("text=Go!"); page.wait_for_timeout(300)
            check(page.evaluate("__FF.cur().review") is True, "all exploded -> light review")
            page.keyboard.press("Escape"); page.click("text=Quit round"); page.wait_for_timeout(300)
            # end point -> next journey
            page.evaluate("__FF.jump(0, 10)"); page.wait_for_timeout(300); page.click("text=Go to Stop 10"); page.wait_for_timeout(300); page.click("text=Go!"); page.wait_for_timeout(300)
            finish_round(page, 1000); page.click("text=Summit Climb arcade"); page.wait_for_timeout(300); page.click("text=Beat it (test)"); page.wait_for_timeout(1800)
            check(page.evaluate("__FF.J.stop") == 11 and "Addition journey complete" in page.inner_text("#cine"), "stop 10 beaten -> end point")
            page.screenshot(path=OUT + "desktop-15-end.png")
            page.click("text=Start the Subtraction journey"); page.wait_for_timeout(400)
            check("Subtraction Journey" in page.inner_text("#cine") and page.evaluate("[__FF.J.op, __FF.J.stop]") == [1, 1], "trip starts over at stop 1 with Subtraction")
            page.screenshot(path=OUT + "desktop-16-map-subtraction.png")
            page.reload(); page.wait_for_timeout(1500); page.click("text=Play as Guest", force=True); page.wait_for_timeout(500)
            check("Subtraction Journey" in page.inner_text("#cine"), "journey saved on this device")
            page.goto(BASE + "?debug=1"); page.wait_for_timeout(1500); page.click("text=Play as Guest", force=True); page.wait_for_timeout(500)
            check(page.locator(".mdbg").count() == 1, "?debug=1 shows teacher button")
        if name == "iphone":
            page.evaluate("__FF.G.R.over = true; __FF.J.phase = 'arcade'; __FF.J.lives = 4; __FF.J.lastCarry = 2; __FF.arcadeScreen()"); page.wait_for_timeout(400)
            check(fits(page, ".abtns"), "arcade buttons on screen (phone)")
            page.screenshot(path=OUT + "iphone-5-arcade.png")
        check(not errs, "no page errors " + "; ".join(errs))
        ctx.close()
    b.close()
print("FAILURES:", len(fails)); [print(" -", f) for f in fails]
sys.exit(1 if fails else 0)
