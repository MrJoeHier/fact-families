# Playwright QA: python3 qa/play.test.py [base_url]
import sys, json
from playwright.sync_api import sync_playwright
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from ffqa import skip_score_flash, wait_contains
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18437/"
import os
OUT = os.environ.get("OUT", "/tmp/ffqa/")
SIZES_ALL = [("ipad-landscape-small", 1024, 768, True), ("ipad-landscape", 1180, 820, True), ("iphone-landscape", 844, 390, True), ("desktop", 1440, 900, False)]   # portrait shows "turn sideways" (rotate.test.py)
SIZES = [x for x in SIZES_ALL if not os.environ.get("ONLY") or x[0] in os.environ["ONLY"].split(",")]
fails = []
def check(cond, msg):
    print(("  ok  " if cond else "  FAIL ") + msg)
    if not cond: fails.append(msg)
def fits(page, sel):
    return page.evaluate("""s => { const r = document.querySelector(s).getBoundingClientRect(); return r.top >= -1 && r.left >= -1 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1; }""", sel)
def tap(page, sel, touch):
    (page.locator(sel).first.tap() if touch else page.locator(sel).first.click())
def skip_story(page):
    for i in range(30):
        if page.evaluate("__FF.G.screen") == "story": break
        page.wait_for_timeout(100)
    page.wait_for_timeout(1150); page.keyboard.press("Space"); page.wait_for_timeout(400)
def wait_ready(page, ms=2500):
    for i in range(max(1, ms // 50)):
        if page.evaluate("!__FF.G || !__FF.G.busy"): return True
        page.wait_for_timeout(50)
    return False
def finish_round(page, ms=2500):
    for i in range(40):
        if page.evaluate("!__FF.G.R || __FF.G.R.over"): break
        wait_ready(page)
        page.evaluate("__FF.solve(%d)" % ms)
        wait_ready(page)
    page.wait_for_timeout(400)

with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    for name, w, h, touch in SIZES:
        print("==", name)
        ctx = b.new_context(viewport={"width": w, "height": h}, has_touch=touch, is_mobile=touch and w < 700, device_scale_factor=2 if touch else 1)
        page = ctx.new_page(); page.add_init_script("localStorage.setItem('ff.intro.v1', '1')"); errs = []
        page.on("pageerror", lambda e: errs.append(str(e)))
        page.goto(BASE); page.wait_for_timeout(2200)
        page.screenshot(path=OUT + name + "-1-title.png")
        page.evaluate("document.querySelectorAll('.tveil').forEach(v => v.remove())"); page.click("text=Play as Guest", force=True); page.wait_for_timeout(700); page.evaluate("__FF.setAnim(0)")
        check(page.evaluate("__FF.G.screen") == "map" and "Episode I" in page.inner_text("#cine") and "Port Town Chase" in page.inner_text("#cine") and "Rowboat" not in page.inner_text("#cine"), "start -> map, Episode I with Landmark 1 · Port Town Chase")
        page.wait_for_timeout(3600)
        check("Pirate Pete snatched the treasure map!" in page.inner_text("#mstext") and fits(page, ".mstory") and fits(page, ".mbar .big"), "stop 1 story banner typed on the map, banner + button on screen")
        page.screenshot(path=OUT + name + "-2b-map-story.png")
        if name == "desktop":
            page.click(".mstory"); page.wait_for_timeout(400)
            check(page.evaluate("__FF.G.screen") == "play" and page.evaluate("!!__FF.cur()"), "one tap on the story banner starts the stop's math")
            page.evaluate("__FF.mapScreen()"); page.wait_for_timeout(300)
        check(page.locator(".mapsvg .stop").count() == 11, "map has 10 stops + end point")
        check(fits(page, ".mbar .big"), "map Go button on screen")
        page.screenshot(path=OUT + name + "-2-map.png")
        page.click("text=Go to Landmark 1"); page.wait_for_timeout(400)
        page.click("text=Go!"); page.wait_for_timeout(300)
        c = page.evaluate("__FF.cur()")
        check(c and c["pos"] == 2 and c["id"].startswith("add:A:"), "stop 1: answer after = (%s)" % (c and c["id"]))
        check(page.locator('.key[data-key="enter"]').count() == 0 and page.locator('.key[data-key="back"]').count() == 1, "no Go key on the keypad (backspace kept)")
        # get a 2-digit answer so we can see a partial entry
        for i in range(30):
            c = page.evaluate("__FF.cur()")
            if c["answer"] >= 10: break
            page.evaluate("__FF.solve(2500)"); page.wait_for_timeout(250)
        s0 = page.evaluate("__FF.G.R.solved"); a = str(c["answer"])
        tap(page, '.key[data-key="%s"]' % a[0], touch); page.wait_for_timeout(100)
        check(page.evaluate("__FF.cur().entry") == a[0] and page.evaluate("__FF.G.R.solved") == s0, "partial entry waits (%s of %s)" % (a[0], a))
        if not touch: page.keyboard.press("Enter"); page.wait_for_timeout(150)
        check(page.evaluate("__FF.G.R.solved") == s0 and page.evaluate("__FF.cur().entry") == a[0], "Enter does nothing")
        check(fits(page, ".pad"), "keypad fully on screen")
        page.screenshot(path=OUT + name + "-3-play-stop1.png")
        tap(page, '.key[data-key="%s"]' % a[1], touch); page.wait_for_timeout(160)
        check(page.evaluate("__FF.G.R.solved") == s0 + 1 and page.evaluate("__FF.cur().id") != c["id"], "auto-accepted the moment the digits match, next problem right away")
        page.wait_for_timeout(250)
        c = page.evaluate("__FF.cur()"); a = str(c["answer"]); bad = "".join(str((int(ch) + 1) % 10) for ch in a)
        st0 = page.evaluate("__FF.G.R.strength")
        for d in bad: tap(page, '.key[data-key="%s"]' % d, touch)
        page.wait_for_timeout(120)
        check(page.evaluate("__FF.G.R.strength") == st0 - 10 and page.evaluate("__FF.cur().id") == c["id"] and page.evaluate("__FF.cur().entry") == "", "full-length wrong entry = mistake (-10%%), cleared, same problem stays (%s for %s)" % (bad, a))
        page.wait_for_timeout(400)
        # stop 6: the mix (form A + missing first/second, once that fact's form A is mastered)
        page.evaluate("__FF.jump(0, 6)"); page.wait_for_timeout(500)
        # (form B only shows once every addition form A has exploded, so master all of them first; qa/format-gate.test.py covers the gate itself)
        page.evaluate("() => { const st = __FF.Progress.opState('add'); __FF.E.itemsFor('add', 'A').forEach(f => { st.done[f.id] = 1; }); __FF.Progress.save(); }")   # Joe t265: form B only once ALL of addition's form A is exploded
        page.click("text=Go to Landmark 6"); page.wait_for_timeout(300); page.click("text=Go!"); page.wait_for_timeout(300)
        seen = set()
        for i in range(25):
            c = page.evaluate("__FF.cur()"); seen.add(c["pos"])
            if c["pos"] in (0, 1) and len(seen) >= 1 and (2 in seen or i > 15): break
            page.evaluate("__FF.solve(2500)"); page.wait_for_timeout(320)
        c = page.evaluate("__FF.cur()")
        check(c["pos"] in (0, 1), "stop 6 shows a missing-number problem (%s)" % c["id"])
        for d in str(c["answer"])[:-1]: tap(page, '.key[data-key="%s"]' % d, touch)
        check(page.evaluate("(() => { const e = document.querySelector('#eq').getBoundingClientRect(), p = document.querySelector('#plaque').getBoundingClientRect(); return e.left >= p.left - 1 && e.right <= p.right + 1; })()"), "equation fits the board")
        page.screenshot(path=OUT + name + "-4-play-stop6-missing.png")
        if name == "desktop":
            for i in range(60):
                c = page.evaluate("__FF.cur()"); seen.add(c["pos"])
                if seen >= {0, 1}: break
                page.evaluate("__FF.solve(2500)"); page.wait_for_timeout(300)
            check(seen >= {0, 1}, "stop 6 with addition's first way all exploded mixes missing first and missing second: %s" % sorted(seen))
            page.keyboard.press("Escape"); page.wait_for_timeout(200); page.click("text=Quit to map"); page.wait_for_timeout(300)
            page.evaluate("__FF.reset(); __FF.jump(0, 1)"); page.wait_for_timeout(400)
            page.click("text=Go to Landmark 1"); page.wait_for_timeout(300); page.click("text=Go!"); page.wait_for_timeout(300)
            c = page.evaluate("__FF.cur()"); page.keyboard.type(str(c["answer"])); page.wait_for_timeout(450)
            check(page.evaluate("__FF.G.R.solved") == 1, "physical keyboard answer")
            # --- mastery colors: the CURRENT problem changes color on a quick answer, then comes back in that color ---
            page.evaluate("__FF.setAnim(1)")
            fid = page.evaluate("__FF.cur().id")
            r = page.evaluate("__FF.answer(__FF.cur().answer, 1200)")
            check(r and r["kind"] == "quick" and page.evaluate("__FF.G.st.m['%s']" % fid) == 1, "quick-correct #1 -> step 1")
            check("m1" in (page.get_attribute("#eq", "class") or "") and page.evaluate("__FF.cur().id") == fid, "the same problem turns yellow-orange right away")
            check(page.evaluate("getComputedStyle(document.querySelector('#eq')).color") == "rgb(255, 182, 39)", "yellow-orange color on the card")
            check(page.evaluate("document.getElementById('plaque').classList.contains('up1')"), "plaque flashes yellow-orange")
            page.screenshot(path=OUT + "desktop-5-yellow-orange.png")
            wait_ready(page, 2000)
            page.evaluate("__FF.G.st.bag.push('%s')" % fid); page.evaluate("__FF.solve(3000)"); wait_ready(page)
            check(page.evaluate("__FF.cur().id") == fid and "m1" in (page.get_attribute("#eq", "class") or ""), "item returns yellow-orange")
            r = page.evaluate("__FF.answer(__FF.cur().answer, 1800)")
            check(r and r["kind"] == "quick" and "m2" in (page.get_attribute("#eq", "class") or ""), "second quick turns the same problem red-orange")
            check(page.evaluate("getComputedStyle(document.querySelector('#eq')).color") == "rgb(255, 90, 31)", "red-orange color on the card")
            page.screenshot(path=OUT + "desktop-6-red-orange.png")
            wait_ready(page, 2000)
            page.evaluate("__FF.G.st.bag.push('%s')" % fid); page.evaluate("__FF.solve(2500)"); wait_ready(page)
            check(page.evaluate("__FF.cur().id") == fid and page.evaluate("getComputedStyle(document.querySelector('#eq')).color") == "rgb(255, 90, 31)", "item returns red-orange")
            r = page.evaluate("__FF.answer(__FF.cur().answer, 900)")
            check(r and r["exploded"] and page.evaluate("!!__FF.G.st.done['%s']" % fid), "third quick-correct explodes")
            for i in range(30):
                if page.locator(".boom, .spark, .flyd").count(): break
                page.wait_for_timeout(40)
            page.screenshot(path=OUT + "desktop-7-explode.png")
            check(page.locator(".boom, .spark, .flyd").count() > 0, "kid-safe burst (BOOM / sparks) is on screen")
            check(page.evaluate("JSON.parse(localStorage.getItem('ff.guest.v2')).pools.add.done['%s']" % fid) == 1, "exploded fact is saved on this device")
            wait_ready(page, 2500)
            page.evaluate("__FF.setAnim(0)")
            base = fid.split(":")[2]
            check(page.evaluate("!__FF.G.st.done['add:B0:%s'] && !__FF.G.st.done['add:B1:%s']" % (base, base)), "missing-number forms of that fact still need their own 3 quick answers")
            # wrong: -10%, same problem stays, weight 2
            c = page.evaluate("__FF.cur()"); r = page.evaluate("__FF.wrong(800)"); page.wait_for_timeout(200)
            check(r["kind"] == "wrong" and page.evaluate("__FF.G.R.strength") == 90 and page.evaluate("__FF.cur().id") == c["id"] and page.evaluate("__FF.G.st.w['%s']" % c["id"]) == 2, "wrong -> 90%, same problem stays, weight 2")
            page.evaluate("__FF.solve(4000)"); page.wait_for_timeout(400)
            finish_round(page)
            txt = page.inner_text("#overlay-root")
            check("Round passed!" in txt and "Base lives" in txt and "Total lives" in txt and "Carried over" not in txt, "win card with lives (no carry yet)")
            L1 = page.evaluate("__FF.G.R.lives.total")
            page.screenshot(path=OUT + "desktop-8-win.png")
            page.click("text=To Port Town Chase"); page.wait_for_timeout(500)
            check(page.evaluate("__FF.G.screen") == "climb" and page.evaluate("__FF.arc.engine") == "crossing" and page.evaluate("__FF.arc.S.lives") == L1 and page.evaluate("__FF.J.level") == 1, "math win at stop 1 -> Port Town Chase (Crossing) level 1 with %d lives" % L1)
            page.screenshot(path=OUT + "desktop-9-arcade.png")
            def wait_play():
                for i in range(80):
                    if page.evaluate("__FF.arc && __FF.arc.S.mode") == "play": return
                    page.wait_for_timeout(100)
            wait_play()
            # a wagon bonks Rex: put him right in front of one on row 3
            print("   bonk setup:", page.evaluate("(() => { const a = __FF.arc; a.rex.inv = 0; for (let x = 10; x < 214; x++) { const h = a.hazardAt(3, x); if (h != null) { a.teleportX(h, 3); return [h, a.S.mode, a.rex.row]; } } return [a.S.mode, a.laneAt(3)]; })()")); page.wait_for_timeout(2600)
            check(page.evaluate("__FF.J.lives") == L1 - 1 and page.evaluate("__FF.G.screen") == "climb", "crossing: a wagon bonks Rex and he loses a life (%s)" % page.evaluate("[__FF.J.lives, __FF.G.screen, __FF.arc && __FF.arc.S.mode, __FF.arc && __FF.arc.S.deaths]"))
            def crossing_win():
                wait_play()
                page.evaluate("""(() => { const a = __FF.arc; a.rex.inv = 99; const l = a.laneAt(1);
                  if (l && l.type === 'water') { let c = a.clock(); for (let k = 0; k < 4000; k++) if (a.platformAt(1, 112, c + k) && !a.platformAt(1, 112, c + k).head && a.platformAt(1, 112, c + k + 1) && !a.platformAt(1, 112, c + k + 1).head && (a.boatX(c + k) == null || (a.boatX(c + k) <= 100 && a.boatX(c + k) + 56 >= 124))) {   /* Pete's rowboat (Shark Lagoon L4) must be under the hop too */ a.setClock(c + k); break; } a.holdTraffic(true); a.teleportX(112, 1); }
                  else { a.holdTraffic(true); a.teleport(7, 1); }
                  a.input.tap = 'up'; })()""")
                for i in range(60):
                    if page.evaluate("__FF.G.overlay") == "arcwin": break
                    page.wait_for_timeout(200)
            crossing_win()
            check("Level 1 cleared" in page.inner_text("#overlay-root") and page.evaluate("[__FF.J.stop, __FF.J.level, __FF.J.lives]") == [1, 2, L1 - 1], "level 1 cleared -> stop 1 level 2, lives kept (%s)" % page.evaluate("[__FF.J.stop, __FF.J.level, __FF.J.lives, __FF.G.overlay]"))
            page.screenshot(path=OUT + "desktop-9b-level-cleared.png")
            page.click('[data-act="arc-nextlevel"]'); page.wait_for_timeout(500)
            check(page.evaluate("__FF.arc.engine") == "crossing" and "(2 of 4)" in page.evaluate("__FF.arc.layout.title") and page.evaluate("__FF.arc.S.lives") == L1 - 1, "level 2 of Port Town Chase starts with the same lives (%s)" % page.evaluate("__FF.arc.layout.title"))
            page.evaluate("__FF.J.level = 4; __FF.arcadeScreen()"); page.wait_for_timeout(500); crossing_win()
            check("Port Town Chase cleared" in page.inner_text("#overlay-root") and "Black Factor set sail" in page.inner_text("#overlay-root"), "level 4 cleared -> stop cleared card (Rex leaped aboard the Black Factor)")
            page.click('[data-act="arc-next"]'); page.wait_for_timeout(300)
            skip_score_flash(page)
            check(page.evaluate("[__FF.J.stop, __FF.J.level, __FF.J.lives, __FF.J.carry, __FF.J.phase]") == [2, 1, 0, L1 - 1, "math"], "level 4 beaten -> stop 2 level 1, %d lives carried, math minute first" % (L1 - 1))
            page.wait_for_timeout(1700)
            check("Carried over: %d" % (L1 - 1) in page.inner_text("#cine"), "map shows carried-over lives")
            check(wait_contains(page, "#mstext", "Chase Pete and dodge what he throws at you!"), "stop 2 story banner (Aboard the Black Factor)")
            page.screenshot(path=OUT + "desktop-10-map-stop2.png")
            page.click("text=Go to Landmark 2"); page.wait_for_timeout(400)
            check("Carried over: %d" % (L1 - 1) in page.inner_text("#overlay-root"), "start card shows carried-over lives")
            page.click("text=Go!"); page.wait_for_timeout(300)
            check(page.evaluate("__FF.cur().id").startswith("sub:"), "stop 2 math is subtraction (%s)" % page.evaluate("__FF.cur().id"))
            finish_round(page, 1000)
            t = page.inner_text("#overlay-root"); L2 = page.evaluate("__FF.G.R.lives.total"); carried = L1 - 1
            check(("Carried over" in t) and ("%d carried + %d earned" % (carried, L2) in t) and page.evaluate("__FF.J.lives") == L2 + carried, "win at stop 2: %d carried + %d earned" % (carried, L2))
            page.screenshot(path=OUT + "desktop-11-win-lives.png")
            page.click("text=To Aboard the Black Factor"); page.wait_for_timeout(400)
            check(page.evaluate("__FF.arc.engine") == "runner" and page.evaluate("__FF.arc.S.lives") == L2 + carried, "stop 2 = Aboard the Black Factor (Runner) with carried + earned lives (%d)" % (L2 + carried))
            page.wait_for_timeout(1500); page.screenshot(path=OUT + "desktop-12-arcade-lives.png")
            page.evaluate("__FF.J.level = 3; __FF.arcadeScreen()"); page.wait_for_timeout(600)
            page.evaluate("__FF.arc.S.lives = 1; __FF.J.lives = 1")   # skip ahead to the last life on level 3
            wait_play()
            page.evaluate("(() => { const a = __FF.arc; a.holdHazards(true); a.rex.inv = 0; a.teleport(1, 65); })()")   # drop into the open hold
            for i in range(40):
                if page.evaluate("__FF.G.overlay") == "arclose": break
                page.wait_for_timeout(200)
            page.wait_for_timeout(200)
            check(page.evaluate("__FF.G.overlay") == "arclose" and "Pete got away" in page.inner_text("#overlay-root") and page.evaluate("[__FF.J.phase, __FF.J.stop, __FF.J.level, __FF.J.carry]") == ["math", 2, 3, 0], "out of lives on level 3 -> math at stop 2, level 3 waits, nothing carried")
            page.click('#overlay-root [data-act="stop"]'); page.wait_for_timeout(300)
            check(page.evaluate("__FF.G.overlay") == "start" and "landmark 2" in page.inner_text("#overlay-root").lower(), "one tap back to a landmark-2 math round")
            page.click("text=Go!"); page.wait_for_timeout(300); finish_round(page, 1000)
            page.click("text=To Aboard the Black Factor"); page.wait_for_timeout(400)
            check(page.evaluate("__FF.arc.engine") == "runner" and "(3 of 4)" in page.evaluate("__FF.arc.layout.title"), "math win -> resumes the Black Factor at level 3 (%s)" % page.evaluate("__FF.arc.layout.title"))
            page.evaluate("__FF.jump(0, 2)"); page.wait_for_timeout(300); page.click("text=Go to Landmark 2"); page.wait_for_timeout(300)
            # timer and strength losses
            page.click("text=Go!"); page.wait_for_timeout(300)
            page.evaluate("__FF.advance(30000)"); page.wait_for_timeout(300)
            check(page.inner_text("#h-time .tv") == "30", "pie timer at 30 s")
            page.evaluate("__FF.advance(31000)"); page.wait_for_timeout(500)
            check(page.evaluate("__FF.G.screen") == "lose" and "TIME RAN OUT" in page.inner_text("#cine"), "time out -> lose")
            page.wait_for_timeout(2100); page.screenshot(path=OUT + "desktop-13-lose.png"); page.click("#cine .again"); page.wait_for_timeout(300)
            check(page.evaluate("__FF.timeLeft() > 59"), "try again = fresh minute")
            for i in range(9): page.evaluate("__FF.wrong(500)"); page.wait_for_timeout(60)
            page.wait_for_timeout(300)
            check("TOO MANY MISTAKES!" in page.inner_text("#cine"), "9 mistakes -> lose")
            # teacher tools by long-press
            page.wait_for_timeout(2100); page.click("#cine .lquit[data-act=\"map\"]"); page.wait_for_timeout(500)
            box = page.locator("#mtitle").bounding_box(); page.mouse.move(box["x"] + 20, box["y"] + 10); page.mouse.down(); page.wait_for_timeout(1200); page.mouse.up(); page.wait_for_timeout(200)
            check(page.evaluate("__FF.G.overlay") == "teacher", "long-press map title opens teacher tools")
            page.screenshot(path=OUT + "desktop-14-teacher.png")
            page.click('[data-tpstop="6"]'); page.click('[data-act="tp-jump"]'); page.wait_for_timeout(400)
            check("skull island" in page.inner_text("#cine").lower() and page.evaluate("__FF.J.stop") == 6, "teacher jump to stop 6 (Skull Island)")
            # review mode
            page.evaluate("__FF.teacherPanel()"); page.wait_for_timeout(200); page.click("text=Explode all facts"); page.click("text=Close"); page.wait_for_timeout(200)
            page.click("text=Go to Landmark 6"); page.wait_for_timeout(300); page.click("text=Go!"); page.wait_for_timeout(300)
            check(page.evaluate("__FF.cur().review") is True, "all exploded -> light review")
            page.keyboard.press("Escape"); page.click("text=Quit to map"); page.wait_for_timeout(300)
            # stop 5: mixed = all four operations
            page.evaluate("__FF.reset(); __FF.jump(0, 5)"); page.wait_for_timeout(400); page.click("text=Go to Landmark 5"); page.wait_for_timeout(300); page.click("text=Go!"); page.wait_for_timeout(300)
            ops = set()
            for i in range(30):
                ops.add(page.evaluate("__FF.cur().id").split(":")[0])
                if len(ops) >= 3: break
                page.evaluate("__FF.solve(2500)"); page.wait_for_timeout(300)
            check(len(ops) >= 3, "stop 5 mixes the operations: %s" % sorted(ops))
            page.keyboard.press("Escape"); page.click("text=Quit to map"); page.wait_for_timeout(300)
            # stop 10 level 4 -> Rowboat Duel -> dinner ending -> quest complete
            page.evaluate("__FF.jump(0, 10); __FF.J.level = 4"); page.wait_for_timeout(300); page.click("text=Go to Landmark 10"); page.wait_for_timeout(300); page.click("text=Go!"); page.wait_for_timeout(300)
            finish_round(page, 1000); page.click("text=To Shark Lagoon"); page.wait_for_timeout(400)
            check(page.evaluate("__FF.arc.engine") == "crossing" and "(4 of 4)" in page.evaluate("__FF.arc.layout.title"), "stop 10 = Shark Lagoon (Crossing) level 4")
            for i in range(60):
                if page.evaluate("__FF.arc.S.mode") == "play": break
                page.wait_for_timeout(100)
            crossing_win()
            for i in range(40):
                if page.evaluate("__FF.G.overlay") == "arcwin": break
                page.wait_for_timeout(200)
            check("To Face off" in page.inner_text("#overlay-root"), "stop 10 level 4 cleared -> 'To Face off' button")
            page.click('[data-act="arc-next"]'); page.wait_for_timeout(600)
            skip_score_flash(page)
            check(page.evaluate("__FF.J.stop") == 11 and page.evaluate("__FF.J.phase") == "math" and page.evaluate("__FF.J.lives") == 0 and page.evaluate("__FF.J.carry") > 0 and page.locator('[data-act="duel"]').count() == 0, "-> map at the Rowboat Duel: leftover lives carried, math minute still comes first")
            page.click('[data-act="stop"]'); page.wait_for_timeout(400); page.click("text=Go!"); page.wait_for_timeout(300)
            finish_round(page, 1000)
            check(page.evaluate("[__FF.J.phase, __FF.J.lives > 0]") == ["arcade", True] and "To Face off" in page.inner_text("#overlay-root"), "the duel's math minute earns its lives")
            page.click("text=To Face off")
            try: page.wait_for_function("__FF.duel && __FF.duel.phase === 'fight'", timeout=9000)   # (Dec 2 pm: the opening words stay up 2 s longer)
            except Exception: pass
            check(page.evaluate("__FF.duel && __FF.duel.phase") == "fight", "the Rowboat Duel starts")
            page.screenshot(path=OUT + "desktop-15-rowboat-duel.png")
            page.evaluate("""() => { __FF.duelManual(true); let n = 0; while (__FF.duel && __FF.duel.phase !== 'done' && n++ < 40) { if (__FF.duel.phase === 'fight' && __FF.cur()) __FF.solve(500); __FF.duelFinish(); } }""")
            page.wait_for_function("__FF.msn && __FF.msn.ready", timeout=8000)
            check(page.evaluate("!!__FF.msn"), "fast answers win the duel -> the Mission Accomplished screen"); page.screenshot(path=OUT + "desktop-15b-mission-accomplished.png")
            page.click('[data-act="msn-go"]'); page.wait_for_timeout(600)
            check(page.evaluate("__FF.intro.kind") == "ending" and page.evaluate("__FF.G.overlay") is None, "Continue -> straight to the dinner ending")
            page.click(".iskip"); page.wait_for_function("__FF.intro && __FF.intro.phase === 'theend'", timeout=5000)
            check(page.inner_text(".iproceed") == "Proceed to Episode II", "THE END frame: Proceed to Episode II")
            page.click(".iproceed"); skip_score_flash(page)
            check(page.evaluate("__FF.J.done") is True and "quest complete" in page.inner_text("#cine").lower(), "after the ending: quest complete on the map")
            page.screenshot(path=OUT + "desktop-16-quest-complete.png")
            page.reload(); page.wait_for_timeout(1500)
            check("quest complete" in page.text_content(".tstart").lower(), "title button: Continue · quest complete (saved on this device)")
            page.goto(BASE + "?debug=1"); page.wait_for_timeout(1500); page.evaluate("document.querySelectorAll('.tveil').forEach(v => v.remove())"); page.click(".tstart", force=True); page.wait_for_timeout(500)
            check(page.locator(".mdbg").count() == 1, "?debug=1 shows teacher button")
        if name == "iphone-landscape":
            page.evaluate("__FF.G.R.over = true; __FF.J.phase = 'arcade'; __FF.J.lives = 4; __FF.J.lastCarry = 2; __FF.J.stop = 2; __FF.arcadeScreen(true)"); page.wait_for_timeout(400)
            check(page.evaluate("__FF.arc.engine") == "runner" and fits(page, "#arcv"), "stop 2 arcade (Runner) fits the phone screen")
            page.screenshot(path=OUT + "iphone-landscape-5-arcade.png")
        check(not errs, "no page errors " + "; ".join(errs))
        ctx.close()
    b.close()
print("FAILURES:", len(fails)); [print(" -", f) for f in fails]
sys.exit(1 if fails else 0)
