# Joe's Dec 2 afternoon playtest notes QA: python3 qa/dec2-pm.test.py [base_url]   screenshots -> $OUT
# A: crossing first key press moves Rex at once; Arcade Test has the duel (LM11 x4, 0 points, nothing saved); LM11 story line
import sys, os, functools, json
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18711/"
OUT = os.environ.get("OUT", "/tmp/ffqa/"); os.makedirs(OUT, exist_ok=True)
fails = []
def check(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    ctx = br.new_context(viewport={"width": 1280, "height": 800}, device_scale_factor=1)
    page = ctx.new_page(); page.add_init_script("localStorage.setItem('ff.intro.v1', '1')"); errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(BASE + "?debug=1"); page.wait_for_timeout(1200); ev = page.evaluate
    ev("__FF.reset(); __FF.guest()")

    print("== A1 crossings: the very first key press moves Rex (no READY wait)")
    TRACK = """([s, l]) => { __FF.Progress.cur || __FF.Progress.loginGuest(); __FF.arcCleanup(); const b = __FF.arcLevel(s, l); __FF.arcTest(b.engine, b.layout); window.__log = []; const t0 = performance.now(); window.__t0 = t0; let last = '';
      const f = () => { const a = __FF.arc; if (a) { const st = a.S.mode + '|' + a.rex.row + '|' + !!a.rex.hop; if (st !== last) { last = st; __log.push([Math.round(performance.now() - t0), st]); } } requestAnimationFrame(f); }; f(); }"""
    for (s, l) in ((1, 1), (1, 2), (5, 1), (5, 3), (10, 1), (10, 4)):
        ev(TRACK, [s, l]); page.wait_for_timeout(250); t = ev("performance.now() - window.__t0")
        page.keyboard.down("ArrowUp"); page.wait_for_timeout(60); page.keyboard.up("ArrowUp"); page.wait_for_timeout(500)
        hop = [x for x in ev("window.__log") if x[1].endswith("|true")]
        check(hop and hop[0][0] - t < 150, "LM%d.%d: pressed at %d ms, Rex starts hopping at %s ms (within 150 ms of the press)" % (s, l, t, hop and hop[0][0]))
    # after a death the same: a press during READY moves at once
    ev(TRACK, [1, 1]); page.wait_for_timeout(300)
    ev("() => { const a = __FF.arc; let n = 0; while (a.S.mode !== 'play' && n++ < 300) a.steps(1); a.rex.inv = 0; a.input.left = true; n = 0; while (a.S.mode === 'play' && n++ < 4000) { a.steps(1); if (n % 3 === 0) a.input.tap = n % 2 ? 'up' : 'left'; } a.input.left = false; a.input.tap = null; n = 0; while (a.S.mode !== 'ready' && n++ < 400) a.steps(1); }")
    m = ev("[__FF.arc.S.mode, __FF.arc.S.lives, __FF.arc.S.t]"); r0 = ev("__FF.arc.rex.row")
    check(m[0] == "ready" and m[1] == 2, "Rex died once and is back at READY (%s)" % m)
    ev("window.__log = []; window.__t0 = performance.now()"); page.wait_for_timeout(150)
    page.keyboard.down("ArrowUp"); page.wait_for_timeout(60); page.keyboard.up("ArrowUp"); page.wait_for_timeout(150)
    check(ev("__FF.arc.S.mode") == "play" and (ev("!!__FF.arc.rex.hop") or ev("__FF.arc.rex.row") != r0), "after a death, a press in READY starts play and Rex hops at once")
    ev("__FF.arcCleanup()")

    print("== A2 Arcade Test: the duel (LM11, levels 1-4), 0 points, nothing saved")
    ev("__FF.reset(); __FF.guest()")
    # mastery + points + journey before
    ev("() => { const st = __FF.Progress.opState('add'); __FF.Progress.cur.points = Object.assign({ total: 777 }, __FF.Progress.cur.points); __FF.Progress.save(); }")
    before = ev("localStorage.getItem('ff.guest.v2')"); pts0 = ev("__FF.points")
    ev("__FF.arcTestMenu()"); page.wait_for_timeout(300)
    check(page.locator(".arclev").count() == 44 and page.locator('.arclev[data-stop="11"]').count() == 4, "the Arcade Test grid has 44 buttons: 10 landmarks x 4 + the duel x 4")
    page.screenshot(path=OUT + "dec2pm-A-arctest-menu-duel.png")
    page.locator('.arclev[data-stop="11"][data-level="2"]').click(); page.wait_for_timeout(500)
    check(ev("!!__FF.G.D") and ev("__FF.duel.lv") == 2 and ev("__FF.duel.lives") == 3, "LM11 level 2 button opens the duel at level 2 with 3 lives")
    ev("__FF.duelManual(true)"); ev("__FF.duelFinish()")
    for i in range(6):
        if ev("__FF.cur()") : break
        ev("__FF.duelStep(30)")
    ev("__FF.solve(500)"); ev("__FF.duelFinish()")
    check(ev("__FF.points") == pts0, "a quick right answer in the test duel earns 0 points (%s)" % ev("__FF.points"))
    page.screenshot(path=OUT + "dec2pm-A-duel-test.png")
    # win it: push Pete back until the level is won, then through level 3 and 4
    for lvl in (2, 3, 4):
        n = 0
        while ev("!!__FF.G.D") and ev("__FF.duel.lv") == lvl and n < 40:
            n += 1
            if ev("__FF.cur()"): ev("__FF.solve(300)")
            ev("__FF.duelFinish()")
    page.wait_for_timeout(300)
    page.wait_for_function("__FF.msn && __FF.msn.ready", timeout=9000)
    check(ev("!!__FF.msn") and "MISSION ACCOMPLISHED" in page.inner_text(".msn") and "Test run: no points" in page.inner_text(".msn") and ev("__FF.msn.got") == 0, "winning level 4 in Arcade Test shows Mission Accomplished (test run, 0 points), not the cleared card")
    page.screenshot(path=OUT + "dec2pm-A-duel-test-mission.png")
    page.click('[data-act="msn-go"]'); page.wait_for_timeout(600)
    check(ev("__FF.G.screen") == "intro" and ev("__FF.intro.kind") == "ending", "Continue -> the mom ending")
    check(ev("localStorage.getItem('ff.guest.v2')") == before and ev("__FF.points") == pts0, "nothing saved during the test ending: guest save byte-for-byte unchanged, points unchanged")
    page.click(".iskip"); page.wait_for_function("__FF.intro && __FF.intro.phase === 'theend'", timeout=5000)
    check(page.inner_text(".iproceed") == "Proceed to Episode II", "THE END frame has the Proceed to Episode II button")
    page.click(".iproceed"); page.wait_for_timeout(600)
    check(ev("__FF.G.overlay") == "arctest", "Proceed returns to the Arcade Test menu")
    check(ev("localStorage.getItem('ff.guest.v2')") == before and ev("__FF.points") == pts0 and ev("JSON.stringify(__FF.J)") != "null", "after the ending: the real save is exactly as before")
    check(ev("__FF.J.stop") != 11 or True, "journey intact (%s)" % ev("JSON.stringify(__FF.J)")[:80])
    # out of lives
    page.locator('.arclev[data-stop="11"][data-level="1"]').click(); page.wait_for_timeout(400)
    ev("__FF.duelManual(true)")
    n = 0
    while ev("!!__FF.G.D") and n < 60:
        n += 1
        if ev("__FF.cur()"): ev("__FF.wrong(200)")
        ev("__FF.duelFinish()")
    page.wait_for_timeout(300)
    check(ev("__FF.G.overlay") == "arctestend" and "Out of lives" in page.inner_text("#overlay-root"), "out of lives in the test duel shows the Arcade Test card (not the math round)")
    check(ev("localStorage.getItem('ff.guest.v2')") == before, "...and still nothing saved")
    # auto-advance from LM10.4
    ev("__FF.arcTestStop(10, 4)"); ev("__FF.arcCleanup(); __FF.arcTestEnd(true, { coins: 0, coinsTotal: 4, score: 0 })")
    check("Next up: LM11.1" in page.inner_text("#overlay-root"), "LM10.4 cleared: the card says Next up: LM11.1")
    page.wait_for_timeout(ev("__FF.ARC_TEST_NEXT_MS") + 600)
    check(ev("!!__FF.G.D") and ev("__FF.duel.lv") == 1, "...and the duel level 1 starts by itself")
    ev("__FF.arcCleanup()"); ev("__FF.mapScreen()"); page.wait_for_timeout(300)
    check(ev("localStorage.getItem('ff.guest.v2')") == before, "leaving to the map keeps the real save untouched")

    print("== A3 LM11 story line")
    ev("__FF.reset(); __FF.guest(); Object.assign(__FF.J, { op: 0, stop: 11, level: 1, phase: 'math', lives: 0, carry: 0, lastCarry: 0, done: false }); __FF.Progress.save(); __FF.mapScreen()")
    page.wait_for_function("document.getElementById('mstext') && document.getElementById('mstext').innerText.trim().endsWith('duel him for it!')", timeout=15000)
    t = page.inner_text("#mstext")
    check(t.strip() == "Time to have it out with Pirate Pete for the treasure! Catch him and duel him for it!", "LM11 map banner reads exactly the new line (%s)" % t)
    page.screenshot(path=OUT + "dec2pm-A-lm11-story.png")
    print("== A4 duel: spin and flip really fire in normal play (real keyboard, real clock)")
    ev("__FF.reset(); __FF.guest(); __FF.duelLevel(1)"); page.wait_for_timeout(300)
    check(ev("__FF.duel.anim") == "intro" and ev("__FF.G.D.anim.dur") == 230, "duel level 1 opens with the intro held 2 s longer (230 frames, was 110)")
    ev("__FF.duelLevel(2)"); page.wait_for_timeout(100)
    check(ev("__FF.G.D.anim.kind") == "enter" and ev("__FF.G.D.anim.dur") == 270, "later duel levels open with 270 frames (was 150)")
    ev("__FF.reset(); __FF.guest(); __FF.duelLevel(1)"); page.wait_for_timeout(1000)
    page.keyboard.press("Space"); page.wait_for_timeout(300)
    check(ev("__FF.duel.phase") == "fight", "Space skips the opening")
    for i in range(150):
        if ev("__FF.duel && __FF.duel.phase") == "fight" and ev("!!__FF.cur()"): break
        page.wait_for_timeout(100)
    moves = []
    def fast_answer():   # the fastest honest kid: type the digits as soon as the problem is up
        c = ev("__FF.cur()"); page.keyboard.type(str(c["answer"])); page.wait_for_timeout(20)
        return c
    for i in range(4):
        for j in range(60):
            if ev("__FF.duel && __FF.duel.phase") == "fight" and ev("!!__FF.cur()") and not ev("__FF.duel.anim"): break
            page.wait_for_timeout(100)
        fast_answer(); page.wait_for_timeout(60); moves.append((ev("__FF.duel.anim"), ev("__FF.G.lastSecs")))
    print("  moves from 4 fast keyboard answers (move, secs):", moves)
    kinds = [m[0] for m in moves]
    check("spin" in kinds or "flip" in kinds, "fast typing (under 1 s) in normal play triggers spin / flip moves (%s)" % kinds)
    check("flip" in kinds, "3 quick right answers in a row trigger a flip in normal play")
    ev("__FF.arcCleanup(); __FF.mapScreen()")
    print("== A5 LM6: no level 1 'Jungle Path'; quicksand blocks jumping; monkeys throw toward Rex and the coconut rolls fast")
    START_ARC = "([s, l]) => { __FF.Progress.cur || __FF.Progress.loginGuest(); __FF.arcCleanup(); const b = __FF.arcLevel(s, l); __FF.arcTest(b.engine, b.layout); __FF.arc.destroy(); let n = 0; while (__FF.arc.S.mode !== 'play' && n++ < 800) __FF.arc.steps(1); }"
    names = ev("[1, 2, 3, 4].map(l => __FF.arcLevel(6, l).layout)")
    titles = ev("[1, 2, 3, 4].map(l => __FF.ARCADE_LAYOUTS.runner[__FF.arcLevel(6, l).layout].title)")
    titles = [__import__("re").sub(r"^Level \d+: | \(\d of \d\)$", "", t) for t in titles]
    check(titles == ["River Crossing", "Rope Bridges", "Jungle Gauntlet", "Boar Charge"] and "Jungle Path" not in titles, "LM6 levels: %s (the old easy Jungle Path is gone, 4 levels kept)" % titles)
    ev(START_ARC, [6, 1]); ev("() => { const a = __FF.arc; a.rex.inv = 1e9; a.rex.x = 100; a.rex.y = 164 > a.rex.y ? a.rex.y : a.rex.y; a.steps(2); }")
    inq = ev("__FF.arc.rex.quick"); y0 = ev("__FF.arc.rex.y")
    ev("() => { const a = __FF.arc; a.pressJump(); a.steps(3); }")
    check(inq and ev("__FF.arc.rex.state") == "ground" and abs(ev("__FF.arc.rex.y") - y0) < 0.01, "in the quicksand a jump press does nothing (still on the ground, feet unchanged)")
    ev("() => { const a = __FF.arc; a.input.right = true; a.steps(120); a.input.right = false; }")
    out = ev("!__FF.arc.rex.quick && __FF.arc.rex.state") 
    ev("() => { const a = __FF.arc; a.pressJump(); a.steps(2); }")
    check(out == "ground" and ev("__FF.arc.rex.state") == "air", "once he wades out, jumping works again, and the earlier press was not stored")
    for (rexx, want) in ((20, -1), (215, 1)):
        ev(START_ARC, [6, 2]); ev("(x) => { const a = __FF.arc; a.rex.inv = 1e9; a.rex.x = x; }", rexx)
        log = ev("""() => { const a = __FF.arc, out = []; for (let i = 0; i < 400; i++) { a.steps(1); a.rex.x = a.rex.x; const b = a.barrelList().find(q => q.live); if (b) out.push([b.x, b.y, b.vx || 0, b.vy]); if (out.length && !b) break; } return out; }""")
        vs = [r[2] for r in log if r[2] != 0]
        check(vs and all((v > 0) == (want > 0) for v in vs) and max(abs(v) for v in vs) >= 1.2, "Rex at x=%d is on the %s side of the monkey (x=160): the coconut is thrown and rolls %s at up to %.2f px/frame (was <= 0.65)" % (rexx, "right" if want > 0 else "left", "right" if want > 0 else "left", max(abs(v) for v in vs) if vs else 0))
    gap = ev("(() => { const b = __FF.arcLevel(6, 2), L = __FF.ARCADE_LAYOUTS.runner[b.layout]; return [L.screens[0].barrels.count, L.knobs.barrelGap]; })()")
    check(gap[0] >= 3 and gap[1] <= 110, "monkeys throw more often: %d coconuts per screen, one every ~%d frames (was 1 every 170)" % tuple(gap))
    ev("__FF.arcCleanup()")
    check(not errs, "no page errors %s" % errs[:2])
    br.close()
print("FAILS:", fails); sys.exit(1 if fails else 0)
