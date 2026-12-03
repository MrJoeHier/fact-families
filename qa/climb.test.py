# Playwright QA for the Climb arcade (stop 4 "Crow's Nest Climb": real journey flow, touch, pause, lives carry-over): python3 qa/climb.test.py [base_url]
# desktop (keyboard) + iPad landscape, two sizes (touch emulation; portrait now shows 'turn sideways', see rotate.test.py, real multi-touch through CDP)
import sys, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from ffqa import skip_score_flash, wait_contains
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18437/"
import os
OUT = os.environ.get("OUT", "/tmp/ffqa/")
SIZES = [("desktop", 1280, 800, False), ("ipad-landscape", 1180, 820, True), ("ipad-landscape-small", 1024, 768, True)]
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
def calm(page):  # stop throws, clear balls, no invulnerability
    ev(page, "__FF.arc.holdThrows(true); __FF.arc.clearBalls()")
def center(page, sel, fx=0.5, fy=0.5):
    b = page.locator(sel).bounding_box(); return b["x"] + b["width"] * fx, b["y"] + b["height"] * fy

with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    for name, w, h, touch in SIZES:
        print("==", name)
        ctx = br.new_context(viewport={"width": w, "height": h}, has_touch=touch, device_scale_factor=2 if touch else 1)
        page = ctx.new_page(); page.add_init_script("localStorage.setItem('ff.intro.v1', '1')"); errs = []
        page.on("pageerror", lambda e: errs.append(str(e)))
        page.goto(BASE); page.wait_for_timeout(1500)
        page.evaluate("document.querySelectorAll('.tveil').forEach(v => v.remove())"); page.click("text=Play as Guest", force=True); page.wait_for_timeout(500)
        cdp = ctx.new_cdp_session(page) if touch else None
        def touches(pts, kind):
            cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [{"x": x, "y": y, "id": i, "radiusX": 8, "radiusY": 8} for (i, x, y) in pts]})
        # --- real flow: pass the stop 4 math round -> Climb with the earned lives
        ev(page, "__FF.setAnim(0)")
        ev(page, "__FF.jump(0, 4)"); page.wait_for_timeout(300); page.click("text=Go to Landmark 4"); page.wait_for_timeout(300); page.click("text=Go!"); page.wait_for_timeout(300)
        for i in range(40):
            if ev(page, "!__FF.G.R || __FF.G.R.over"): break
            ev(page, "__FF.solve(1000)"); page.wait_for_timeout(250)
        page.wait_for_timeout(500)
        L = ev(page, "__FF.J.lives")
        page.click("text=To Crow's Nest Climb"); page.wait_for_timeout(500)
        check(ev(page, "__FF.G.screen") == "climb" and ev(page, "__FF.arc.S.lives") == L, "math win at stop 4 launches the Climb with the %d earned lives" % L)
        check(wait_for(page, "__FF.arc.S.mode === 'play'"), "READY -> play")
        # layout: field letterboxed, buttons on screen and not covering the field, no scrolling
        r = ev(page, """(() => { const c = document.getElementById('arcv').getBoundingClientRect(), q = s => document.querySelector(s).getBoundingClientRect();
            const ov = (a, b) => !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
            const vis = s => getComputedStyle(document.querySelector(s)).display !== 'none';
            const on = b => b.left >= -1 && b.top >= -1 && b.right <= innerWidth + 1 && b.bottom <= innerHeight + 1;
            return { aspect: c.width / c.height, fieldOn: on(c), pad: vis('#dpad'), jump: vis('#jumpb'), padOn: on(q('#dpad')), jumpOn: on(q('#jumpb')),
              padOver: ov(c, q('#dpad')), jumpOver: ov(c, q('#jumpb')), padW: q('#dpad').width, jumpW: q('#jumpb').width, scroll: document.scrollingElement.scrollHeight <= innerHeight + 1 }; })()""")
        check(abs(r["aspect"] - 224 / 256) < 0.02 and r["fieldOn"], "field keeps its 224x256 shape and fits (%.3f)" % r["aspect"])
        if touch:
            check(r["pad"] and r["jump"] and r["padOn"] and r["jumpOn"], "touch d-pad and JUMP shown on screen")
            check(not r["padOver"] and not r["jumpOver"], "touch buttons sit outside the playfield")
            check(r["padW"] >= 150 and r["jumpW"] >= 110, "buttons are big (pad %dpx, jump %dpx)" % (r["padW"], r["jumpW"]))
        else:
            check(not r["pad"] and not r["jump"], "no touch buttons on desktop")
        check(r["scroll"], "page does not scroll")
        page.screenshot(path=OUT + name + "-climb-1-start.png")
        calm(page)
        # --- walk right
        x0 = ev(page, "__FF.arc.rex.x")
        if touch:
            px, py = center(page, "#dpad", 0.88, 0.5); touches([(1, px, py)], "touchStart"); page.wait_for_timeout(600)
            check(ev(page, "__FF.arc.input.right") is True, "touch d-pad right -> input right")
            x1 = ev(page, "__FF.arc.rex.x")
            # multi-touch: keep holding right, tap JUMP with a 2nd finger
            jx, jy = center(page, "#jumpb"); touches([(1, px, py), (2, jx, jy)], "touchStart"); page.wait_for_timeout(120)
            st = ev(page, "[__FF.arc.rex.state, __FF.arc.input.right]")
            touches([(1, px, py)], "touchEnd"); page.wait_for_timeout(250)
            x2 = ev(page, "__FF.arc.rex.x")
            check(st[0] == "air" and st[1] is True and x2 > x1, "multi-touch: jump while still holding right (%s, x %.0f -> %.0f)" % (st[0], x1, x2))
            touches([], "touchEnd"); page.wait_for_timeout(500)
            check(ev(page, "__FF.arc.input.right") is False, "lift fingers -> stop")
        else:
            page.keyboard.down("ArrowRight"); page.wait_for_timeout(600); x1 = ev(page, "__FF.arc.rex.x")
            page.keyboard.press("Space"); page.wait_for_timeout(120); st = ev(page, "__FF.arc.rex.state")
            page.keyboard.up("ArrowRight"); page.wait_for_timeout(700)
            check(st == "air", "Space jumps while walking")
            page.keyboard.down("a"); page.wait_for_timeout(300); page.keyboard.up("a")
        check(x1 > x0 + 10, "Rex walks right (x %.0f -> %.0f)" % (x0, x1))
        # --- ladder: stand at the dock ladder, hold up -> on floor 1
        ev(page, "__FF.arc.teleport(196, 0)")
        if touch:
            ux, uy = center(page, "#dpad", 0.5, 0.1); touches([(1, ux, uy)], "touchStart"); page.wait_for_timeout(300)
            mid = ev(page, "__FF.arc.rex.state"); page.wait_for_timeout(1400); touches([], "touchEnd")
        else:
            page.keyboard.down("ArrowUp"); page.wait_for_timeout(300); mid = ev(page, "__FF.arc.rex.state"); page.wait_for_timeout(1400); page.keyboard.up("ArrowUp")
        check(mid == "climb", "up at a ladder -> climbing")
        check(ev(page, "__FF.arc.rex.floor") == 1 and ev(page, "__FF.arc.rex.state") == "ground", "climbs the ladder to the next beam")
        # --- coin pickup (floor 1, right end) + treasure total saved
        t0 = ev(page, "__FF.Progress.cur.treasure || 0")
        ev(page, "__FF.arc.teleport(204, 1); __FF.arc.input.right = true"); page.wait_for_timeout(500); ev(page, "__FF.arc.input.right = false")
        check(ev(page, "__FF.arc.S.coins") == 1 and ev(page, "__FF.Progress.cur.treasure") == t0 + 1, "coin picked up, treasure total %d -> %d" % (t0, t0 + 1))
        check(ev(page, "JSON.parse(localStorage.getItem('ff.guest.v2')).treasure") == t0 + 1, "treasure total saved on this device")
        # --- jump over a cannonball for bonus points (stepped frame by frame, deterministic)
        ev(page, "__FF.arc.pause(); __FF.arc.teleport(60, 0); __FF.arc.rex.inv = 0; __FF.arc.spawnBallAt(130, 0, -1)")
        res = ev(page, """(() => { const a = __FF.arc, s0 = a.S.score, l0 = a.S.lives; let jumped = false;
            for (let i = 0; i < 240; i++) { const b = a.S.balls[0]; if (!jumped && b && b.x - a.rex.x < 10) { a.pressJump(); jumped = true; } a.steps(1); }
            return { bonus: a.S.score - s0, lives: a.S.lives - l0, jumps: a.S.jumps }; })()""")
        check(res["bonus"] >= 100 and res["lives"] == 0, "jump over a cannonball: +%d points, no life lost" % res["bonus"])
        ev(page, "__FF.arc.clearBalls(); __FF.arc.resume()")
        # --- pause (button / P) and tab hidden
        if touch: page.locator("#arcpause").tap()
        else: page.keyboard.press("p")
        page.wait_for_timeout(200); f0 = ev(page, "__FF.arc.S.frame"); page.wait_for_timeout(400)
        check(ev(page, "__FF.arc.S.paused") and ev(page, "__FF.arc.S.frame") == f0 and page.locator("#arcmenu").is_visible(), "pause stops the game and shows the menu")
        page.screenshot(path=OUT + name + "-climb-2-paused.png")
        page.click("text=Resume"); page.wait_for_timeout(300)
        check(not ev(page, "__FF.arc.S.paused"), "resume")
        ev(page, "Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange'))")
        page.wait_for_timeout(200)
        check(ev(page, "__FF.arc.S.paused"), "tab hidden -> paused")
        ev(page, "Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange'))")
        page.click("text=Resume"); page.wait_for_timeout(200)
        # --- death: knock-back with stars, respawn at the start, life lost (and saved in the journey)
        l0 = ev(page, "__FF.arc.S.lives")
        ev(page, "__FF.arc.teleport(120, 0); __FF.arc.rex.inv = 0; __FF.arc.spawnBallAt(128, 0, -1)")
        check(wait_for(page, "__FF.arc.S.mode === 'dying'", 2000), "touching a cannonball -> knocked back")
        page.wait_for_timeout(450); page.screenshot(path=OUT + name + "-climb-3-hit.png")
        check(ev(page, "__FF.arc.S.lives") == l0 - 1 and ev(page, "__FF.J.lives") == l0 - 1, "one life lost (%d -> %d)" % (l0, l0 - 1))
        check(wait_for(page, "__FF.arc.S.mode === 'play' || __FF.arc.S.mode === 'ready'", 4000) and abs(ev(page, "__FF.arc.rex.x") - 14) < 1 and ev(page, "__FF.arc.rex.floor") == 0, "respawn at the start")
        wait_for(page, "__FF.arc.S.mode === 'play'"); calm(page)
        # --- win: reach the top -> Pete grabs the map and swings off -> card -> map; leftover lives carry to the next landmark's math minute
        ev(page, "__FF.J.level = 4; __FF.arc.teleport(132, 4); __FF.arc.input.up = true"); 
        check(wait_for(page, "__FF.arc.S.mode === 'win'", 3000), "reaching Pete's beam wins")
        ev(page, "__FF.arc.input.up = false")
        page.wait_for_timeout(2300); page.screenshot(path=OUT + name + "-climb-4-cutscene.png")
        check(wait_for(page, "__FF.G.overlay === 'arcwin'", 6000), "cutscene ends -> stage-clear card")
        lives = ev(page, "__FF.arc ? -1 : __FF.J.carry")
        txt = page.inner_text("#overlay-root")
        check("Crow's Nest Climb cleared" in txt and "treasure total" in txt.lower(), "card shows coins + treasure total")
        page.screenshot(path=OUT + name + "-climb-5-clear.png")
        page.click('[data-act="arc-next"]'); page.wait_for_timeout(400)
        skip_score_flash(page)
        check(ev(page, "[__FF.J.stop, __FF.J.phase, __FF.J.carry, __FF.J.lives]") == [5, "math", l0 - 1, 0], "map advances to stop 5, %d lives carried, math minute first" % (l0 - 1))
        page.wait_for_timeout(2500)
        check("Carried over: %d" % (l0 - 1) in page.inner_text("#cine") and "Swim to the wreck" in page.inner_text("#cine"), "map: stop 5 name, carried-over lives shown")
        # --- out of lives -> back to math at the same stop
        ev(page, "__FF.climb(1)"); wait_for(page, "__FF.arc.S.mode === 'play'"); calm(page)
        ev(page, "__FF.arc.rex.inv = 0; __FF.arc.spawnBallAt(__FF.arc.rex.x + 8, 0, -1)")
        check(wait_for(page, "__FF.G.overlay === 'arclose'", 6000) and "Pete got away" in page.inner_text("#overlay-root"), "last life lost -> Pete got away retry card")
        check(ev(page, "[__FF.J.stop, __FF.J.phase]") == [4, "math"] and ev(page, "__FF.arc") is None, "back to math at stop 4, game cleaned up")
        page.click('#overlay-root [data-act="stop"]'); page.wait_for_timeout(300)
        check(ev(page, "__FF.G.overlay") == "start", "one tap back to the stop 4 math round")
        # --- teacher menu: Play arcade for this landmark
        page.keyboard.press("Escape") if False else None
        ev(page, "__FF.mapScreen(); __FF.teacherPanel()"); page.wait_for_timeout(300)
        page.click('[data-tpstop="4"]'); page.click('[data-act="tp-arcade"]'); page.wait_for_timeout(400)
        check(ev(page, "__FF.G.screen") == "climb", "teacher 'Play arcade for this landmark' opens the Climb")
        ev(page, "__FF.mapScreen()"); page.wait_for_timeout(200)
        check(ev(page, "__FF.arc") is None and ev(page, "__FF.G.screen") == "map", "leaving the arcade cleans it up")
        check(not errs, "no page errors " + ("; ".join(errs)[:200] if errs else ""))
        ctx.close()
    # live play: a short real run (real rAF loop, balls on) at desktop size for a screenshot
    ctx = br.new_context(viewport={"width": 1280, "height": 800}); page = ctx.new_page(); page.add_init_script("localStorage.setItem('ff.intro.v1', '1')");
    page.goto(BASE); page.wait_for_timeout(1200); page.evaluate("document.querySelectorAll('.tveil').forEach(v => v.remove())"); page.click("text=Play as Guest", force=True); page.wait_for_timeout(400)
    ev(page, "__FF.climb(3)"); page.wait_for_timeout(1300)
    page.keyboard.down("ArrowRight"); page.wait_for_timeout(2600); page.keyboard.up("ArrowRight")
    ev(page, "__FF.arc.teleport(112, 1)"); page.keyboard.down("ArrowUp"); page.wait_for_timeout(700); page.keyboard.up("ArrowUp")
    page.wait_for_timeout(2500); page.screenshot(path=OUT + "desktop-climb-6-action.png")
    check(ev(page, "__FF.arc.S.balls.length") >= 1, "Pete is throwing cannonballs")
    br.close()
print("\n%d failures" % len(fails)); sys.exit(1 if fails else 0)
