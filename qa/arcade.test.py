# Playwright QA for all four arcade games through the Arcade Test menu + the real journey wiring.
# python3 qa/arcade.test.py [base_url]   (env ONLY=desktop to run one size)
import sys, os, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from ffqa import skip_score_flash, wait_contains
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
        if page.evaluate(js): return True
        page.wait_for_timeout(50)
    return False
def center(page, sel, fx=0.5, fy=0.5):
    b = page.locator(sel).bounding_box(); return b["x"] + b["width"] * fx, b["y"] + b["height"] * fy

# per game: name, calm (hazards off), position read, a move direction, coin setup, death setup, win setup
GAMES = {
 "climb": dict(name="Crow's Nest Climb", calm="__FF.arc.holdThrows(true); __FF.arc.clearBalls()", pos="__FF.arc.rex.x", dir="right", key="ArrowRight",
    act="#jumpb", actok="__FF.arc.rex.state === 'air'",
    coin="__FF.arc.teleport(204, 1); __FF.arc.input.right = true", coinend="__FF.arc.input.right = false",
    death="__FF.arc.teleport(120, 0); __FF.arc.rex.inv = 0; __FF.arc.spawnBallAt(128, 0, -1)",
    win="__FF.arc.teleport(132, 4); __FF.arc.input.up = true"),
 "crossing": dict(name="Port Town Chase", calm="__FF.arc.holdTraffic(true)", pos="-__FF.arc.rex.row", dir="up", key="ArrowUp",
    act="#jumpb", actok="__FF.arc.rex.hop != null || __FF.arc.rex.row <= 11",
    # works on every Crossing level (street, docks, wharf, ship): uses the level's own coins, hazards and goal
    coin="(() => { const a = __FF.arc, c = a.coinList.find(q => q.lane == null && !q.got); a.teleportX(c.x, c.row); })()", coinend="",
    death="(() => { const a = __FF.arc; a.rex.inv = 0; a.holdTraffic(true); const l = a.layout.lanes.find(q => q.type === 'road' || q.type === 'dock'); if (l) { const v = a.items(l.row).find(x => x + l.len / 2 > 12 && x + l.len / 2 < 212); a.teleportX(v + l.len / 2, l.row); return l.row; } const w = a.layout.lanes.find(q => q.type === 'water'); for (let c = 1; c < 13; c++) if (!a.platformAt(w.row, c * 16 + 8) && a.groundOk(w.row + 1, c * 16 + 8) === 'ok' && !a.laneAt(w.row + 1)) { a.teleport(c, w.row + 1); a.input.up = true; return c; } a.teleportX(1, w.row); return -1; })()",
    win="(() => { const a = __FF.arc, l = a.laneAt(1); for (let c = 1; c < 13; c++) { const x = c * 16 + 8; if (a.groundOk(0, x) !== 'ok') continue; if (l.type === 'water' ? (a.platformAt(1, x) && !a.platformAt(1, x).head) : (a.hazardAt(1, x) == null)) { a.teleport(c, 1); a.input.up = true; return c; } } })()"),
 "runner": dict(name="Aboard the Black Factor", calm="__FF.arc.holdHazards(true); __FF.arc.clearBarrels()", pos="__FF.arc.rex.x", dir="right", key="ArrowRight",
    act="#jumpb", actok="__FF.arc.rex.state === 'air'",
    coin="(() => { const a = __FF.arc, c = a.coinList.find(q => !q.got) || a.coinList[0]; a.teleport(c.scr, c.x); a.rex.y = c.y + 8; a.rex.state = 'air'; a.rex.vy = 0; a.steps(2); })()", coinend="",
    death="(() => { const a = __FF.arc; a.rex.inv = 0; const sc = a.layout.screens; for (let i = 0; i < sc.length; i++) { const h = (sc[i].holes || []).find(q => !q.trap); if (h) { a.teleport(i, (h.x1 + h.x2) / 2); return i; } } })()",
    win="__FF.arc.teleport(__FF.arc.layout.screens.length - 1, 178); __FF.arc.input.right = true"),
 "cave": dict(name="The Treasure Hold", calm="__FF.arc.holdGuards(true)", pos="__FF.arc.rex.c", dir="right", key="ArrowRight",
    # works on every hold layout: finds a spot where digging left is allowed, the nearest gold, and wakes a deckhand for the bump
    act="#digl", actok="__FF.arc.holes().length > 0",
    actsetup="(() => { const a = __FF.arc, R = a.rules; for (let r = 1; r < R.ROWS - 1; r++) for (let c = 1; c < R.COLS; c++) if (R.supported(c, r) && !R.isSolid(c, r) && !R.isLadder(c, r) && !R.isRope(c, r) && R.diggable(c - 1, r + 1) && !R.isSolid(c - 1, r) && !R.isLadder(c - 1, r) && !R.isRope(c - 1, r) && !a.gold.some(g => !g.got && g.c === c - 1 && g.r === r) && !a.guards().some(g => Math.abs(g.c - c) < 2 && g.r === r)) { a.teleport(c, r); a.rex.face = -1; return [c, r]; } })()",
    coin="(() => { const a = __FF.arc, g = a.gold.find(q => !q.got); a.teleport(g.c, g.r); })()", coinend="",
    death="(() => { const a = __FF.arc; a.K.wakeFrames = 0; a.holdGuards(false); a.rex.inv = 0; const g = a.guards().find(q => q.kind !== 'rat') || a.guards()[0]; g.nap = 0; a.placeGuard(a.guards().indexOf(g), a.rex.c, a.rex.r); })()",
    win="(() => { const a = __FF.arc; a.collectAllBut(1); const g = a.gold.find(q => !q.got); a.teleport(g.c, g.r); return [g.c, g.r]; })()"),
}
DPAD = {"right": (0.88, 0.5), "up": (0.5, 0.1), "left": (0.12, 0.5)}

with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    for size, w, h, touch in SIZES:
        print("==", size)
        ctx = br.new_context(viewport={"width": w, "height": h}, has_touch=touch, device_scale_factor=2 if touch else 1)
        page = ctx.new_page(); page.add_init_script("localStorage.setItem('ff.intro.v1', '1')"); errs = []
        page.on("pageerror", lambda e: errs.append(str(e)))
        page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        page.goto(BASE); page.wait_for_timeout(1500)
        cdp = ctx.new_cdp_session(page) if touch else None
        def touches(pts, kind):
            cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [{"x": x, "y": y, "id": i, "radiusX": 8, "radiusY": 8} for (i, x, y) in pts]})
        # --- title screen: Arcade Test button visible, opens the 10×4 landmark grid
        page.evaluate("document.querySelectorAll('.tveil').forEach(v => v.remove())");
        btn = page.locator(".tarc").first
        check(btn.is_visible() and btn.bounding_box()["y"] + btn.bounding_box()["height"] <= h, "Arcade Test button visible on the title screen")
        btn.click(force=True); page.wait_for_timeout(400)
        picks = page.locator(".arclev")
        check(ev(page, "__FF.G.overlay") == "arctest" and picks.count() == 44, "Arcade Test menu lists 44 levels (10 landmarks × 4, plus the LM11 duel × 4)")
        text = page.locator("#arctable").inner_text()
        names = ["Port Town Chase", "Aboard the Black Factor", "The Treasure Hold", "Crow's Nest Climb", "Shipwreck Reef", "Skull Island", "Cliffs of Insanity", "Crystal Caves", "Danger Mountain", "Shark Lagoon"]
        kinds = ["Climb", "Crossing", "Runner", "Treasure Cave"]
        check(all(n in text for n in names), "menu names every landmark")
        check(all(k in text for k in kinds), "menu shows each game type")
        if size == "desktop":
            page.screenshot(path=OUT + "arcade-test-menu.png")
            page.locator(".card-arc").screenshot(path=OUT + "arcade-test-grid.png")
        if size == "ipad-landscape-small":
            page.screenshot(path=OUT + "arcade-test-menu-ipad-small.png")
            page.evaluate("(() => { const c = document.querySelector('.card-arc'); if (c) { c.style.maxHeight = 'none'; c.style.overflow = 'visible'; } })()")
            page.locator(".card-arc").screenshot(path=OUT + "arcade-test-grid-ipad-small.png")
            page.evaluate("(() => { const c = document.querySelector('.card-arc'); if (c) { c.style.maxHeight = ''; c.style.overflow = ''; } })()")
        ev(page, "__FF.setAnim(0)")
        treasure0 = ev(page, "__FF.Progress.cur ? (__FF.Progress.cur.treasure || 0) : 0")
        for eng, g in GAMES.items():
            print(" --", eng)
            if not ev(page, "__FF.G.overlay === 'arctest'"): ev(page, "__FF.arcTestMenu()"); page.wait_for_timeout(300)
            page.locator('.arclev[data-eng="%s"]' % eng).first.click(); page.wait_for_timeout(400)
            check(ev(page, "__FF.G.screen") == "climb" and ev(page, "__FF.arc && __FF.arc.engine") == eng and ev(page, "__FF.arc.S.lives") == 3, "%s opens with 3 lives" % g["name"])
            check(wait_for(page, "__FF.arc.S.mode === 'play'"), "READY -> play")
            sel = g["act"]
            r = ev(page, """(() => { const c = document.getElementById('arcv').getBoundingClientRect(), q = s => document.querySelector(s).getBoundingClientRect();
                const ov = (a, b) => !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
                const vis = s => getComputedStyle(document.querySelector(s)).display !== 'none';
                const on = b => b.left >= -1 && b.top >= -1 && b.right <= innerWidth + 1 && b.bottom <= innerHeight + 1;
                const acts = [...document.querySelectorAll('#climbscr .actb')];
                return { aspect: c.width / c.height, fieldOn: on(c), pad: vis('#dpad'), acts: acts.map(a => [getComputedStyle(a).display !== 'none', on(a.getBoundingClientRect()), ov(c, a.getBoundingClientRect()), a.getBoundingClientRect().width]),
                  padOver: ov(c, q('#dpad')), padOn: on(q('#dpad')), padW: q('#dpad').width, scroll: document.scrollingElement.scrollHeight <= innerHeight + 1,
                  actOver: acts.length === 2 && ov(acts[0].getBoundingClientRect(), acts[1].getBoundingClientRect()) }; })()""")
            check(abs(r["aspect"] - 224 / 256) < 0.02 and r["fieldOn"] and r["scroll"], "field fits, keeps its shape, no scroll")
            if touch:
                check(r["pad"] and r["padOn"] and not r["padOver"] and r["padW"] >= 150, "d-pad big, on screen, outside the field")
                check(all(a[0] and a[1] and not a[2] and a[3] >= 100 for a in r["acts"]) and not r["actOver"], "%d action button(s) big, on screen, outside the field" % len(r["acts"]))
            else:
                check(not r["pad"] and not any(a[0] for a in r["acts"]), "no touch buttons on desktop")
            if size != "desktop" or True: page.screenshot(path=OUT + "%s-%s-1-start.png" % (size, eng))
            ev(page, g["calm"])
            if eng == "crossing":  # traffic frozen; stand under a gap in the cart lane so the hop up is safe
                ev(page, "window.SAFE = () => { const a = __FF.arc; for (let c = 2; c < 12; c++) if (a.hazardAt(11, c * 16 + 8) == null && a.hazardAt(10, c * 16 + 8) == null) return c; return 7; }; __FF.arc.teleport(SAFE(), 12)"); page.wait_for_timeout(100)
            # --- movement (keyboard / touch d-pad)
            p0 = ev(page, g["pos"])
            if touch:
                fx, fy = DPAD[g["dir"]]; px, py = center(page, "#dpad", fx, fy)
                touches([(1, px, py)], "touchStart"); page.wait_for_timeout(450 if eng != "crossing" else 150); touches([], "touchEnd")
            else:
                if eng == "crossing": page.keyboard.press(g["key"])
                else: page.keyboard.down(g["key"]); page.wait_for_timeout(450); page.keyboard.up(g["key"])
            page.wait_for_timeout(300); p1 = ev(page, g["pos"])
            check(p1 > p0, "moves %s (%s -> %s)" % (g["dir"], p0, p1))
            # --- action button (JUMP / HOP / DIG) — on touch a 2nd finger while holding the d-pad (multi-touch)
            if g.get("actsetup"): ev(page, g["actsetup"]); page.wait_for_timeout(100)
            if eng == "crossing": ev(page, "__FF.arc.teleport(SAFE(), 12)"); page.wait_for_timeout(100)
            if touch:
                ax, ay = center(page, sel)
                if eng in ("climb", "runner"):
                    px, py = center(page, "#dpad", 0.88, 0.5); touches([(1, px, py)], "touchStart"); page.wait_for_timeout(150)
                    touches([(1, px, py), (2, ax, ay)], "touchStart"); page.wait_for_timeout(100)
                    ok = ev(page, g["actok"]) and ev(page, "__FF.arc.input.right")
                    touches([], "touchEnd")
                    check(ok, "multi-touch: %s while holding right" % sel[1:].upper())
                else:
                    touches([(2, ax, ay)], "touchStart"); page.wait_for_timeout(100); touches([], "touchEnd"); page.wait_for_timeout(60)
                    check(ev(page, g["actok"]), "tap %s works" % page.inner_text(sel))
            else:
                page.keyboard.press("z" if eng == "cave" else "Space"); page.wait_for_timeout(100)
                check(ev(page, g["actok"]), ("Z digs left" if eng == "cave" else "Space ") + ("" if eng == "cave" else ("hops" if eng == "crossing" else "jumps")))
            page.wait_for_timeout(700)
            if eng == "cave":
                page.wait_for_timeout(300); page.screenshot(path=OUT + "%s-cave-2-dig.png" % size)
            ev(page, g["calm"])
            # --- coin
            c0 = ev(page, "__FF.arc.S.coins"); ev(page, g["coin"]); page.wait_for_timeout(700)
            if g["coinend"]: ev(page, g["coinend"])
            check(ev(page, "__FF.arc.S.coins") == c0 + 1, "coin picked up (%d -> %d)" % (c0, ev(page, "__FF.arc.S.coins")))
            # --- pause by tab hidden
            ev(page, "Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange'))")
            page.wait_for_timeout(150); check(ev(page, "__FF.arc.S.paused"), "tab hidden -> paused")
            ev(page, "Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange'))")
            page.click("text=Resume"); page.wait_for_timeout(150)
            # --- death
            wait_for(page, "__FF.arc.rex.inv <= 0", 2000); l0 = ev(page, "__FF.arc.S.lives"); ev(page, g["calm"]); ev(page, g["death"])
            check(wait_for(page, "__FF.arc.S.mode === 'dying'", 3000), "death: %s" % ev(page, "[__FF.arc.S.dieKind, __FF.arc.S.dieText, __FF.arc.rex.row, __FF.arc.rex.x]"))
            ev(page, "__FF.arc.input.up = false; __FF.arc.input.right = false")
            page.wait_for_timeout(450); page.screenshot(path=OUT + "%s-%s-3-death.png" % (size, eng))
            check(ev(page, "__FF.arc.S.lives") == l0 - 1, "one life lost (%d -> %d)" % (l0, l0 - 1))
            check(wait_for(page, "__FF.arc.S.mode === 'play'", 5000), "respawn and play again")
            ev(page, g["calm"])
            # --- win -> test result card -> map
            ev(page, g["win"])
            if eng == "cave":
                check(wait_for(page, "__FF.arc.exitOpen()", 2000), "all gold -> EXIT OPEN")
                page.wait_for_timeout(300); page.screenshot(path=OUT + "%s-cave-4-exit.png" % size)
                ev(page, "(() => { const m = __FF.arc.layout.map; let c = 6; for (const row of m) { const i = row.indexOf('S'); if (i >= 0) { c = i; break; } } __FF.arc.teleport(c, 2); __FF.arc.input.up = true; })()")
            check(wait_for(page, "__FF.arc.S.mode === 'win'", 4000), "reaching the goal wins %s" % ev(page, "[__FF.arc.S.mode, __FF.arc.S.dieText, __FF.arc.rex.row, __FF.arc.rex.x, __FF.arc.S.lives]"))
            ev(page, "__FF.arc.input.up = false; __FF.arc.input.right = false")
            page.wait_for_timeout(2000); page.screenshot(path=OUT + "%s-%s-4-win.png" % (size, eng))
            check(wait_for(page, "__FF.G.overlay === 'arctestend'", 8000) and "cleared" in page.inner_text("#overlay-root"), "win scene -> '%s cleared!' card" % g["name"])
            if eng == "cave": page.screenshot(path=OUT + "%s-arcade-test-result.png" % size)
            if eng == "crossing":  # Play again from the result card, then run out of lives
                page.click("text=Play again"); page.wait_for_timeout(300)
                check(ev(page, "__FF.arc.engine") == "crossing" and ev(page, "__FF.arc.S.lives") == 3, "Play again restarts with 3 lives")
                wait_for(page, "__FF.arc.S.mode === 'play'")
                for i in range(3):
                    wait_for(page, "__FF.arc.S.mode === 'play' && __FF.arc.rex.inv <= 0", 5000); ev(page, g["death"])
                    wait_for(page, "__FF.arc.S.mode !== 'play'", 2000); ev(page, "__FF.arc.input.up = false")
                check(wait_for(page, "__FF.G.overlay === 'arctestend'", 8000) and "Out of lives" in page.inner_text("#overlay-root"), "3 deaths -> Out of lives card")
            page.locator('#overlay-root [data-act="arctest-map"]').click(); page.wait_for_timeout(400)
            check(ev(page, "__FF.G.screen") == "map" and ev(page, "__FF.arc") is None, "result card -> Map, game cleaned up")
            check(ev(page, "[__FF.J.stop, __FF.J.phase]") == [1, "math"] and ev(page, "__FF.Progress.cur.treasure || 0") == treasure0, "test run left the journey and treasure total alone")
            # map has its own Arcade Test button
            mb = page.locator('.marc[data-act="arctest"]'); check(mb.is_visible(), "Arcade Test button on the map")
            home = page.locator(".mhome"); check(home.is_visible() and "Title" in home.inner_text(), "map has a labeled Title button")
            mb.click(); page.wait_for_timeout(300)
        # --- teacher menu has the Arcade Test too
        ev(page, "__FF.mapScreen(); __FF.teacherPanel()"); page.wait_for_timeout(300)
        page.locator('#overlay-root [data-act="arctest"]').click(); page.wait_for_timeout(300)
        check(ev(page, "__FF.G.overlay") == "arctest", "teacher menu -> Arcade Test")
        ev(page, "__FF.mapScreen()")
        # --- real journey wiring (desktop): stops 1, 2, 3 (Crossing, Runner, Cave); a win counts treasure + advances the map
        if size == "desktop":
            for stop, eng in [(1, "crossing"), (2, "runner"), (3, "cave")]:
                g = GAMES[eng]
                # a student's route (math passed -> Go). Teacher Jump / Arcade Test runs save no coins or treasure (qa/test-matches-real.test.py)
                ev(page, "(function (s) { __FF.mapScreen(); const J = __FF.Progress.J; delete J.tp; Object.assign(J, { op: 0, stop: s, level: 4, phase: 'math', lives: 0, done: false }); __FF.E.mathPassed(J, { total: 3 }); __FF.Progress.save(); __FF.goStop(); })(%d)" % stop); page.wait_for_timeout(400)
                check(ev(page, "__FF.arc && __FF.arc.engine") == eng, "stop %d plays %s" % (stop, g["name"]))
                wait_for(page, "__FF.arc.S.mode === 'play'"); ev(page, g["calm"])
                t0 = ev(page, "__FF.Progress.cur.treasure || 0"); ev(page, g["coin"]); page.wait_for_timeout(700)
                if g["coinend"]: ev(page, g["coinend"])
                check(ev(page, "__FF.Progress.cur.treasure") == t0 + 1, "stop %d coin adds to the treasure total (%d -> %d)" % (stop, t0, t0 + 1))
                ev(page, g["calm"]); ev(page, g["win"])
                if eng == "cave": wait_for(page, "__FF.arc.exitOpen()", 2000); ev(page, "(() => { const m = __FF.arc.layout.map; let c = 6; for (const row of m) { const i = row.indexOf('S'); if (i >= 0) { c = i; break; } } __FF.arc.teleport(c, 2); __FF.arc.input.up = true; })()")
                check(wait_for(page, "__FF.G.overlay === 'arcwin'", 12000), "stop %d win -> stage-clear card" % stop)
                if stop == 2: page.screenshot(path=OUT + "desktop-journey-stop2-clear.png")
                page.click('[data-act="arc-next"]'); page.wait_for_timeout(400)
                skip_score_flash(page)
                check(ev(page, "[__FF.J.stop, __FF.J.level, __FF.J.phase]") == [stop + 1, 1, "math"], "level 4 cleared -> map advances to stop %d, level 1" % (stop + 1))
            for stop, eng in [(4, "climb"), (5, "crossing"), (6, "runner"), (7, "climb"), (8, "cave"), (9, "runner"), (10, "crossing")]:
                ev(page, "__FF.mapScreen(); __FF.teacherPanel()"); page.wait_for_timeout(200)
                page.click('[data-tpstop="%d"]' % stop); page.click('[data-act="tp-arcade"]'); page.wait_for_timeout(300)
                check(ev(page, "__FF.arc && __FF.arc.engine") == eng, "stop %d plays the %s engine" % (stop, eng))
            ev(page, "__FF.mapScreen()")
        check(not errs, "no page/console errors " + ("; ".join(errs)[:300] if errs else ""))
        ctx.close()
    br.close()
print("\n%d failures" % len(fails)); sys.exit(1 if fails else 0)
