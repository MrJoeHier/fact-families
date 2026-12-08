# Points QA (Joe 2026-12-01): python3 qa/points.test.py [base_url]   screenshots -> $OUT (default /tmp/ffqa/)
# Math answers 100 / 50 / 0 (first try only), explode 300, perfect round 1000, time bonus 1 per 1/30 s, coins 500 once,
# level passes 2000/4000/6000/8000 once, duel strike 500 / spin 1000 / flip 3000 / final win 200000 (Mission Accomplished, once; replaces the old 1000), clash and Pete's strike 0,
# first-way bonus 20000/20000/25000/30000 and all-facts-in-one-operation bonus 35000/35000/40000/45000 once (all three formats), teacher Jump and Arcade Test earn 0, points never go down, separate from treasure, saved on the device, and the
# header chip / map pill / arcade pill / "+N" pop-ups on desktop and iPad.
import sys, os, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18731/"
OUT = os.environ.get("OUT", "/tmp/ffqa/"); os.makedirs(OUT, exist_ok=True)
fails = []
def check(cond, msg):
    print(("  ok  " if cond else "  FAIL ") + msg)
    if not cond: fails.append(msg)
seen = []
def pts(page):
    v = page.evaluate("__FF.points"); seen.append(v); return v
def wait_for(page, js, ms=6000):
    for _ in range(ms // 50):
        if page.evaluate(js): return True
        page.wait_for_timeout(50)
    return False
def boot(page):
    page.add_init_script("localStorage.setItem('ff.intro.v1', '1')")
    page.goto(BASE); page.wait_for_timeout(900)
    page.evaluate("document.querySelectorAll('.tveil').forEach(v => v.remove()); __FF.setAnim(0); __FF.reset(); __FF.guest();")
def fresh_round(page, stop=1):
    page.evaluate("""(s) => { const J = __FF.J; Object.assign(J, { op: 0, stop: s, level: 1, phase: 'math', lives: 0, carry: 0, lastCarry: 0, done: false }); __FF.Progress.save(); __FF.mapScreen(); __FF.goStop(); __FF.startRound(); }""", stop)
    wait_for(page, "__FF.G.screen === 'play' && !!__FF.cur()", 3000)
def next_ready(page):
    wait_for(page, "!__FF.G.busy && !!__FF.cur() && !__FF.cur().entry", 3000)

with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    ctx = br.new_context(viewport={"width": 1440, "height": 900})
    page = ctx.new_page(); errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    boot(page)

    print("== math answers")
    fresh_round(page, 1)
    check(pts(page) == 0 and page.locator("#h-pts").is_visible() and page.inner_text("#h-pts .ptsv") == "0", "header shows Points 0 at the start")
    page.evaluate("__FF.G.st.m[__FF.cur().id] = 0"); page.evaluate("__FF.solve(600)"); next_ready(page)
    check(pts(page) == 100, "right in 0.6 s = 100 (%d)" % seen[-1])
    page.evaluate("__FF.solve(1950)"); next_ready(page)
    check(pts(page) == 200, "right in 1.95 s = 100 (the 2 s color-change line; exact edges are in engine.test.js) (%d)" % seen[-1])
    page.evaluate("__FF.solve(3500)"); next_ready(page)
    check(pts(page) == 250, "right in 3.5 s = 50 (%d)" % seen[-1])
    page.evaluate("__FF.solve(4950)"); next_ready(page)
    check(pts(page) == 300, "right in 4.95 s = 50 (%d)" % seen[-1])
    page.evaluate("__FF.solve(6200)"); next_ready(page)
    check(pts(page) == 300, "right in 6.2 s = 0 (%d)" % seen[-1])
    page.evaluate("__FF.wrong(500)"); check(pts(page) == 300, "a wrong answer = 0")
    page.evaluate("__FF.solve(500)"); next_ready(page)
    check(pts(page) == 300, "wrong first, then right (fast) = 0 (%d)" % seen[-1])
    print("== fact explode")
    page.evaluate("__FF.G.st.m[__FF.cur().id] = 2"); page.evaluate("__FF.setAnim(1)")
    r = page.evaluate("__FF.solve(700)")
    check(r and r.get("exploded") and pts(page) == 700, "3rd quick answer explodes the fact: 100 + 300 = 400 (%d)" % seen[-1])
    pops = page.evaluate("[...document.querySelectorAll('.ptpop')].map(e => e.textContent)")
    check("+100" in pops and any(x.startswith("+300") for x in pops), "pop-ups +100 and +300 explode (%s)" % pops)
    page.wait_for_timeout(180); page.screenshot(path=OUT + "points-desktop-math-popup.png")
    check(page.evaluate("document.querySelector('#h-pts').classList.contains('bump')") and page.inner_text("#h-pts .ptsv") == "700", "header chip bumps and shows 700")
    page.wait_for_timeout(1300); page.evaluate("__FF.setAnim(0)"); next_ready(page)
    check(page.evaluate("document.querySelectorAll('.ptpop').length") == 0, "pop-ups clean themselves up")

    print("== perfect round + time bonus")
    fresh_round(page, 1)
    before = pts(page)
    for i in range(20):
        next_ready(page)
        if not page.evaluate("__FF.G.R && !__FF.G.R.over"): break
        page.evaluate("__FF.G.st.m[__FF.cur().id] = 0; __FF.solve(400)")
    wait_for(page, "__FF.G.overlay === 'win'", 4000)
    rp = page.evaluate("__FF.roundPts"); left = page.evaluate("__FF.G.R.leftAtEnd")
    expect_time = page.evaluate("(s) => __FF.E.timeBonus(s)", left)
    check(rp["answers"] == 2000 and rp["perfect"] == 1000, "20 fast answers = 2000, perfect round = 1000 (%s)" % rp)
    check(rp["time"] == expect_time and 1500 <= rp["time"] <= 1800, "time bonus = 1 per 1/30 s left (%.2f s left -> %d)" % (left, rp["time"]))
    check(pts(page) - before == rp["answers"] + rp["explode"] + rp["time"] + rp["perfect"], "the total grew by exactly the round's points")
    txt = page.inner_text("#overlay-root")
    check("Time bonus" in txt and "Perfect bonus" in txt, "the win card lists the lives from the time bonus and a perfect round (points are in the HUD, not on the card)")
    check("No mistakes" in txt and "perfect round!" not in txt and "only at 100%" not in txt, "lives card: the line under Perfect bonus reads 'No mistakes' (Joe 2026-12-02)")
    page.screenshot(path=OUT + "points-desktop-wincard.png")
    print("== not perfect: no 1000; lost round: no time bonus")
    fresh_round(page, 2)
    next_ready(page); page.evaluate("__FF.wrong(500)"); page.evaluate("__FF.solve(500)")
    for i in range(25):
        next_ready(page)
        if not page.evaluate("__FF.G.R && !__FF.G.R.over"): break
        page.evaluate("__FF.solve(400)")
    wait_for(page, "__FF.G.overlay === 'win'", 4000)
    check(page.evaluate("__FF.roundPts.perfect") == 0 and page.evaluate("__FF.roundPts.time") > 0, "one mistake: no perfect bonus, time bonus still paid")
    fresh_round(page, 2); b0 = pts(page)
    for i in range(9):
        next_ready(page); page.evaluate("__FF.wrong(300)")
    wait_for(page, "__FF.G.R.over", 3000)
    check(pts(page) == b0 and page.evaluate("__FF.roundPts.time") == 0, "out of strength: no time bonus, points don't drop")

    print("== coins (500 once) and level passes (once)")
    t0 = page.evaluate("__FF.Progress.cur.treasure || 0")
    page.evaluate("""() => { Object.assign(__FF.J, { op: 0, stop: 4, level: 1, phase: 'arcade', lives: 3, carry: 0, lastCarry: 0, done: false }); __FF.Progress.save(); __FF.arcadeScreen(); }""")
    wait_for(page, "__FF.arc && __FF.arc.engine === 'climb'", 4000)
    page.evaluate("(() => { const a = __FF.arc; let n = 0; while (a.S.mode === 'ready' && n < 400) { a.steps(1); n++; } })()")
    c0 = pts(page); page.evaluate("__FF.setAnim(1)")
    page.evaluate("__FF.arc.holdThrows(true); __FF.arc.clearBalls(); __FF.arc.teleport(216, 1); __FF.arc.steps(2)")
    check(pts(page) == c0 + 500, "collecting a coin = 500 (%d -> %d)" % (c0, seen[-1]))
    check(page.evaluate("__FF.arc.S.fx.some(f => f.type === 'text' && f.text === '+500')"), "the coin pops '+500' in the game")
    check(page.evaluate("__FF.Progress.cur.treasure") == t0 + 1, "treasure still counts coins separately (+1)")
    page.wait_for_timeout(120); page.screenshot(path=OUT + "points-desktop-arcade-coin.png")
    page.evaluate("__FF.setAnim(0)")
    page.evaluate("__FF.arc.teleport(14, 0); __FF.arc.steps(1); __FF.arc.teleport(216, 1); __FF.arc.steps(2)")
    check(pts(page) == c0 + 500, "the same coin again pays nothing")
    l0 = pts(page)
    page.evaluate("__FF.arc.teleport(132, 4); __FF.arc.input.up = true")
    won = wait_for(page, "__FF.arc && __FF.arc.S.mode === 'win'", 3000); page.evaluate("if (__FF.arc) __FF.arc.input.up = false")
    wait_for(page, "__FF.G.overlay === 'arcwin'", 8000)
    check(won and pts(page) == l0 + 2000, "passing landmark 4 level 1 = 2000 (%d)" % (seen[-1] - l0))
    check("CLEARED" in page.inner_text("#overlay-root").upper(), "the level-cleared card shows (points are in the HUD, not on the card since Joe t391u)")
    l0 = pts(page)
    page.evaluate("""() => { Object.assign(__FF.J, { stop: 4, level: 1, phase: 'arcade', lives: 3 }); __FF.Progress.save(); __FF.arcadeScreen(); }""")
    wait_for(page, "__FF.arc && __FF.arc.engine === 'climb'", 4000)
    page.evaluate("(() => { const a = __FF.arc; let n = 0; while (a.S.mode === 'ready' && n < 400) { a.steps(1); n++; } a.holdThrows(true); a.clearBalls(); a.teleport(132, 4); a.input.up = true; })()")
    wait_for(page, "__FF.arc && __FF.arc.S.mode === 'win'", 3000); page.evaluate("if (__FF.arc) __FF.arc.input.up = false")
    wait_for(page, "__FF.G.overlay === 'arcwin'", 8000)
    check(pts(page) == l0 + 200, "passing an already-paid level again pays only the 10%% re-pass (200), never the 2,000 again (%d)" % (pts(page) - l0))
    lvp = page.evaluate("() => { const r = { treasure: 0 }; return [1,2,3,4].map(l => __FF.E.addPoints(r, __FF.E.levelPoints(l), 'lv:9-' + l)); }")
    check(lvp == [2000, 4000, 6000, 8000], "levels pay 2000 / 4000 / 6000 / 8000 %s" % lvp)

    print("== map pill + saved on the device")
    page.evaluate("__FF.mapScreen()"); page.wait_for_timeout(300)
    check(page.inner_text(".mscore") == str(pts(page)).zfill(6), "the map header shows the total (%s)" % page.inner_text(".mscore"))
    page.screenshot(path=OUT + "points-desktop-map.png")
    saved = pts(page)
    page.reload(); page.wait_for_timeout(900); page.evaluate("document.querySelectorAll('.tveil').forEach(v => v.remove()); __FF.setAnim(0); if (!__FF.Progress.cur) __FF.guest();")
    check(page.evaluate("__FF.points") == saved, "points survive a reload (%d)" % saved)

    print("== Rowboat Duel")
    page.evaluate("""() => { Object.assign(__FF.J, { op: 0, stop: 11, level: 1, phase: 'arcade', lives: 3, carry: 0, lastCarry: 0, done: false }); __FF.Progress.save(); __FF.duelScreen(); __FF.duelManual(true); __FF.duelFinish(); }""")
    def duel(ms, wrong=False):
        page.evaluate("__FF.G.st.m[__FF.cur().id] = 0")
        page.evaluate("__FF.wrong(%d)" % ms if wrong else "__FF.solve(%d)" % ms); page.evaluate("__FF.duelFinish()")
    d0 = pts(page); duel(500)
    check(pts(page) - d0 == 1000, "spin (under 1 s) = 1000 (%d)" % (seen[-1] - d0))
    d0 = pts(page); duel(1500); check(pts(page) - d0 == 500, "strike (1-2 s) = 500 (%d)" % (seen[-1] - d0))
    page.evaluate("__FF.G.D.run = []"); d0 = pts(page); duel(2500); check(pts(page) - d0 == 0, "clash (2-3 s) = 0")
    d0 = pts(page); duel(500, True); check(pts(page) - d0 == 0, "Pete strikes (wrong) = 0")
    page.evaluate("__FF.G.D.p = 0"); d0 = pts(page)
    duel(1500); duel(1500); duel(1200)
    check(pts(page) - d0 == 500 + 500 + 3000, "3 right in a row under 5 s: strike, strike, flip = 500 + 500 + 3000 (%d)" % (seen[-1] - d0))
    check(page.evaluate("__FF.Progress.cur.points && __FF.Progress.cur.points.paid && __FF.Progress.cur.points.paid.mission") in (None, False, 0), "no mission bonus before the end of level 4")
    page.evaluate("__FF.duelLevel(4); __FF.duelFinish(); __FF.G.D.p = 5; __FF.G.D.run = []"); d0 = pts(page); page.evaluate("__FF.setAnim(1)")
    page.evaluate("__FF.G.st.m[__FF.cur().id] = 0; __FF.solve(800)"); page.evaluate("__FF.duelStep(2)")
    page.wait_for_timeout(150); page.screenshot(path=OUT + "points-desktop-duel-popup.png")
    page.evaluate("__FF.duelFinish()"); page.evaluate("__FF.setAnim(0)")
    page.wait_for_function("__FF.msn && __FF.msn.ready", timeout=8000)
    check(page.evaluate("!!__FF.msn") and pts(page) - d0 == 500 + 200000, "the final win pays 200,000 (Mission Accomplished, Joe 2026-12-02; replaces the old 1000): winning strike 500 + 200000 (%d)" % (seen[-1] - d0))
    check(page.evaluate("__FF.E.PTS.MISSION") == 200000 and page.evaluate("'DUEL_WIN' in __FF.E.PTS") is False, "no separate 1000 for Pete into the drink any more")
    page.screenshot(path=OUT + "points-desktop-mission.png")
    page.click('[data-act="msn-go"]'); page.wait_for_timeout(300)
    check(page.evaluate("__FF.G.screen") == "intro" and page.evaluate("__FF.intro.kind") == "ending", "Continue -> straight to the mom ending")
    k = page.evaluate("() => { const r = __FF.Progress.cur; return [__FF.E.addPoints(r, 200000, 'mission'), __FF.E.addPoints(r, 1000, 'duel')]; }")
    check(k[0] == 0, "the mission bonus pays once ever (pay key 'mission')")

    print("== teacher Jump and Arcade Test earn 0")
    page.evaluate("__FF.mapScreen(); __FF.teacherPanel()"); page.wait_for_timeout(200)
    page.click("[data-act=tp-jump]"); page.wait_for_timeout(300)
    check(page.evaluate("__FF.noPoints") and page.evaluate("document.querySelector('.mscore').getAttribute('aria-label').indexOf('no points') >= 0"), "after a teacher Jump points are off (map pill says test)")
    tj = pts(page); page.evaluate("__FF.goStop(); __FF.startRound()"); next_ready(page)
    page.evaluate("__FF.G.st.m[__FF.cur().id] = 2; __FF.solve(400)"); next_ready(page)
    check(pts(page) == tj, "teacher-jump play earns 0, even an explode")
    page.evaluate("__FF.reset(); __FF.guest()"); check(pts(page) == 0 and not page.evaluate("__FF.noPoints"), "teacher Reset: points back to 0 and on again")
    page.evaluate("__FF.arcTest('climb')"); wait_for(page, "!!__FF.arc", 3000)
    page.evaluate("(() => { const a = __FF.arc; let n = 0; while (a.S.mode === 'ready' && n < 400) { a.steps(1); n++; } a.holdThrows(true); a.clearBalls(); a.teleport(216, 1); a.steps(2); })()")
    check(page.evaluate("__FF.arc.S.coins") >= 1 and pts(page) == 0, "Arcade Test: coins collect but earn 0")
    check(page.evaluate("__FF.arc.S.fx.some(f => f.type === 'text' && f.text === '+500')"), "Arcade Test shows the same +150 coin pop-up as real play (nothing is saved)")
    page.evaluate("__FF.arcCleanup(); __FF.mapScreen()")

    drops = [(a, b) for a, b in zip(seen, seen[1:]) if b < a and b != 0]
    check(not drops, "points never went down during play (only a teacher Reset sets 0) %s" % drops[:3])

    print("== iPad landscape, two sizes: header chip, pop-up, arcade pill")
    for name, w, h in (("ipad-landscape-small", 1024, 768), ("ipad-landscape", 1180, 820)):
        c2 = br.new_context(viewport={"width": w, "height": h}, has_touch=True, device_scale_factor=2); pg = c2.new_page(); boot(pg)
        pg.evaluate("__FF.Progress.earn(12350)")
        fresh_round(pg, 6)
        chip = pg.evaluate("(() => { const r = document.querySelector('#h-pts').getBoundingClientRect(); return [r.left, r.right, r.top, r.bottom, innerWidth]; })()")
        check(chip[0] >= 0 and chip[1] <= chip[4] and chip[3] > chip[2], "%s: Points chip fits in the header %s" % (name, [round(x) for x in chip]))
        pg.evaluate("__FF.setAnim(1); __FF.G.st.m[__FF.cur().id] = 0")
        ans = str(pg.evaluate("__FF.cur().answer")); pg.evaluate("__FF.cur() && (__FF.G.cur.t0 = __FF.gnow() - 500)")
        for d in ans: pg.locator('.key[data-key="%s"]' % d).tap()
        pg.wait_for_timeout(200)
        check(pg.evaluate("__FF.points") == 12450 and pg.locator(".ptpop").count() >= 1, "%s: tapping the right answer on the keypad = +100 with a pop-up" % name)
        pg.screenshot(path=OUT + "points-%s-math-popup.png" % name)
        pg.wait_for_timeout(1300)
        pg.evaluate("""() => { Object.assign(__FF.J, { op: 0, stop: 4, level: 1, phase: 'arcade', lives: 3, carry: 0, lastCarry: 0, done: false }); __FF.Progress.save(); __FF.arcadeScreen(); }""")
        wait_for(pg, "__FF.arc && __FF.arc.engine === 'climb'", 4000)
        pg.evaluate("(() => { const a = __FF.arc; let n = 0; while (a.S.mode === 'ready' && n < 400) { a.steps(1); n++; } a.holdThrows(true); a.clearBalls(); a.teleport(216, 1); a.steps(2); a.pause(); })()")
        pg.wait_for_timeout(150)
        check(pg.evaluate("__FF.points") == 12950 and pg.evaluate("__FF.arc.S.fx.some(f => f.text === '+500')"), "%s: arcade coin +500, the HUD score shows the Points total" % name)
        pg.screenshot(path=OUT + "points-%s-arcade-coin.png" % name)
        pg.evaluate("__FF.arcCleanup(); __FF.mapScreen()"); pg.wait_for_timeout(300)
        pg.screenshot(path=OUT + "points-%s-map.png" % name)
        c2.close()

    print("== all-facts-in-one-operation bonus (Joe 2026-12-01: 35000, all three formats)")
    boot(page)
    page.evaluate("__FF.setAnim(0)")
    check(page.evaluate("[__FF.E.OP_MASTERY_BONUS.add, __FF.E.OP_MASTERY_BONUS.sub, __FF.E.OP_MASTERY_BONUS.mul, __FF.E.OP_MASTERY_BONUS.div]") == [35000, 35000, 40000, 45000], "family bonus: add/sub 35,000, mul 40,000, div 45,000 (Joe 2026-12-02)")
    check(page.evaluate("[__FF.E.OP_FIRST_BONUS.add, __FF.E.OP_FIRST_BONUS.sub, __FF.E.OP_FIRST_BONUS.mul, __FF.E.OP_FIRST_BONUS.div]") == [20000, 20000, 25000, 30000], "first-way bonus: add/sub 20,000, mul 25,000, div 30,000 (Joe 2026-12-02)")
    a_only = page.evaluate("""() => {
      const E = __FF.E, st = __FF.Progress.opState('add');
      E.itemsFor('add','A').forEach(f => { st.done[f.id] = 1; });
      const got = E.awardDueOpMastery(__FF.Progress.cur);
      return { n: got.length, mastered: E.opMastered(st, 'add'), pts: __FF.points, a: E.itemsFor('add','A').length, ab: E.opMasteryPool('add').length };
    }""")
    check(a_only["n"] == 1 and a_only["mastered"] is False and a_only["pts"] == 20000 and a_only["a"] == 196 and a_only["ab"] == 588, "form A only earns just the 20,000 first-way bonus, not the 35,000 family (%s)" % a_only)
    # last fact mastered mid-round: points go up now, the celebration waits for the end of the round
    page.evaluate("""() => {
      __FF.reset(); __FF.guest(); __FF.setAnim(0);
      const E = __FF.E, st = __FF.Progress.opState('add'), pool = E.opMasteryPool('add'), last = pool[pool.length - 1];
      pool.slice(0, -1).forEach(f => { st.done[f.id] = 1; });
      st.m[last.id] = 2;
      const J = __FF.J; Object.assign(J, { op: 0, stop: 6, level: 1, phase: 'math', lives: 0, carry: 0, lastCarry: 0, done: false });
      __FF.Progress.save(); __FF.mapScreen(); __FF.goStop(); __FF.startRound();
      const f = last;
      __FF.G.cur = { f, pos: f.pos, t0: __FF.gnow() - 500, entry: '', graded: false, wrongs: 0, step: 2, fixed: null, review: false };
    }""")
    wait_for(page, "!!__FF.cur()", 3000)
    before = pts(page)
    page.evaluate("__FF.solve(500)")
    mid = page.evaluate("[__FF.points, !!document.querySelector('.opm'), __FF.G.screen, !!__FF.Progress.cur.points.paid['opm:add']]")
    check(mid[0] == before + 100 + 300 + 20000 + 35000 and mid[3] is True and page.evaluate("!!__FF.Progress.cur.points.paid['opm1:add']"), "the moment the last fact explodes: +100 +300 +20,000 (first way, already complete) +35,000 (family) and both pay keys are set (%s, before=%d)" % (mid, before))
    check(mid[1] is False and mid[2] == "play", "celebration waits: not shown mid-round")
    page.evaluate("__FF.endRound(true)")
    wait_for(page, "!!document.querySelector('.opm')", 4000)
    check(page.evaluate("!!document.querySelector('.opm-add.opm-first') && document.getElementById('opmhead').textContent") == "ADDITION FACTS MASTERED!", "after the round the FIRST WAY comes first: ADDITION FACTS MASTERED!")
    check(page.inner_text(".opmsub") == "First way:" and page.inner_text(".opmeqs").split() == ["2", "+", "2", "=", "__"] and "+20,000" in page.inner_text("#opmaward"), "First way: / 2 + 2 = __ / +20,000 (count has finished; ANIM is off)")
    check(page.locator(".opmgo").count() == 1 and page.evaluate("document.querySelector('.opmrex').tagName") == "CANVAS", "Continue button and pixel Rex (a canvas sprite, not the photo)")
    wait_for(page, "__FF.opm && __FF.opm.ready", 2500); page.locator(".opmgo").click()
    wait_for(page, "!!document.querySelector('.opm-add.opm-family')", 3000)
    check(page.evaluate("document.getElementById('opmhead').textContent") == "ADDITION FACT FAMILY COMPLETE!" and page.inner_text(".opmsub") == "Every way:" and "+35,000" in page.inner_text("#opmaward"), "then the family: ADDITION FACT FAMILY COMPLETE! / Every way: / +35,000")
    check(page.locator(".opmeqs > div").all_inner_texts() == ["2 + 2 = __", "__ + 2 = 4", "2 + __ = 4"], "the whole family: 2 + 2 = __, __ + 2 = 4, 2 + __ = 4")
    wait_for(page, "__FF.opm && __FF.opm.ready", 2500); page.locator(".opmgo").click()
    wait_for(page, "!document.querySelector('.opm') && __FF.G.overlay === 'win'", 3000)
    check(page.evaluate("__FF.G.overlay") == "win", "Continue goes on to the usual round-passed card")
    # reload: points persist, never awarded twice, no second celebration
    saved = page.evaluate("__FF.points")
    page.reload(); page.wait_for_timeout(800)
    page.evaluate("document.querySelectorAll('.tveil').forEach(v => v.remove()); __FF.setAnim(0); __FF.guest()")
    check(page.evaluate("__FF.points") == saved and page.evaluate("!!__FF.Progress.cur.points.paid['opm:add']"), "after reload the 35,000 and the pay key are still there (%d)" % page.evaluate("__FF.points"))
    page.evaluate("""() => { const st = __FF.Progress.opState('add'); __FF.E.opMasteryPool('add').forEach(f => { st.done[f.id] = 1; }); __FF.noteOpMastery(); }""")
    check(page.evaluate("__FF.points") == saved and page.evaluate("__FF.pendingOpMastery.length") == 0, "calling the award again after reload adds nothing")
    # guest merge keeps the pay key
    merge = page.evaluate("""() => {
      const E = __FF.E, guest = __FF.Progress.snapshot();
      const acct = { pools: { add: E.newState('add') }, points: { total: 500, paid: {} }, journey: E.newJourney(), coins: {}, stats: {}, treasure: 0 };
      const m = __FF.FFCloud.mergeRecs(acct, guest);
      return { paid: !!(m.points.paid && m.points.paid['opm:add']), again: E.awardOpMastery(m, 'add') };
    }""")
    check(merge["paid"] is True and merge["again"] == 0, "guest merge keeps the pay key so the bonus can't be awarded twice (%s)" % merge)

    print("== unique celebration preview (no points awarded)")
    page.evaluate("__FF.reset(); __FF.guest(); __FF.setAnim(1)")
    check(page.evaluate("__FF.points") == 0, "preview starts at 0 points")
    songs = page.evaluate("['add','sub','mul','div'].map(op => { const s = __FF.opmSong(op); return [op, s.len, s.bpm, s.notes.length, s.drums.length, s.notes.map(n => n[0]).join(',')]; })")
    check(all(9.0 <= x[1] <= 11.0 for x in songs), "each operation has its own ~10 s song (%s)" % [(x[0], x[1]) for x in songs])
    check(len(set(x[5] for x in songs)) == 4 and len(set(x[2] for x in songs)) == 4, "the four songs are all different (melodies and tempos)")
    page.evaluate("__FF.settings.sound = false")
    check(page.evaluate("__FF.sfx.opMastery('add')") is None, "mute: the song does not play")
    page.evaluate("__FF.settings.sound = true")
    CASES = []
    for kind in ("first", "family"):
        for op, word, eq1, eq3 in (("add", "ADDITION", "2 + 2 = __", ["2 + 2 = __", "__ + 2 = 4", "2 + __ = 4"]), ("sub", "SUBTRACTION", "5 − 2 = __", ["5 − 2 = __", "__ − 2 = 3", "5 − __ = 3"]),
                                    ("mul", "MULTIPLICATION", "2 × 3 = __", ["2 × 3 = __", "__ × 3 = 6", "2 × __ = 6"]), ("div", "DIVISION", "6 ÷ 2 = __", ["6 ÷ 2 = __", "__ ÷ 2 = 3", "6 ÷ __ = 3"])):
            CASES.append((kind, op, word + (" FACTS MASTERED!" if kind == "first" else " FACT FAMILY COMPLETE!"), "opm-" + op, "First way:" if kind == "first" else "Every way:", [eq1] if kind == "first" else eq3, {"add": "+20,000", "sub": "+20,000", "mul": "+25,000", "div": "+30,000"}[op] if kind == "first" else {"add": "+35,000", "sub": "+35,000", "mul": "+40,000", "div": "+45,000"}[op]))
    for ci, (kind, op, title, klass, label, eqs, award) in enumerate(CASES):
        page.evaluate("([op, k]) => __FF.previewOpMastery(op, null, k)", [op, kind])
        wait_for(page, "!!document.querySelector('.opm')", 2000)
        check(page.evaluate("document.querySelector('.opmgo').disabled"), "%s %s: Continue waits a short beat before it can be tapped" % (kind, op))
        snap = "(() => { const c = document.querySelector('.opmrex'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 0, n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) { n++; h = (h * 31 + i + d[i - 3]) % 1000000007; } return [n, h]; })()"
        # bring the tab forward and wait for the first dance frame (the canvas is blank until its first animation frame), then sample until the pose changes
        page.bring_to_front(); wait_for(page, snap + "[0] > 100", 2000)
        frames = [page.evaluate(snap)]
        for _ in range(12):
            page.wait_for_timeout(300); frames.append(page.evaluate(snap))
            if len(set(f[1] for f in frames)) >= 2: break
        check(max(f[0] for f in frames) > 100 and len(set(f[1] for f in frames)) >= 2, "%s %s: pixel Rex is drawn and dancing (frames change)" % (kind, op))
        wait_for(page, "document.getElementById('opmaward') && document.getElementById('opmaward').textContent === '%s'" % award, 2500)
        page.wait_for_timeout(200)
        txt = page.inner_text(".opm")
        check(page.locator("." + klass + ".opm-" + kind).count() == 1 and page.inner_text("#opmhead") == title and page.inner_text("#opmaward") == award, "%s %s preview: unique theme, headline, %s (%s)" % (kind, op, award, title))
        check(page.inner_text(".opmsub") == label and page.locator(".opmeqs > div").all_inner_texts() == eqs, "%s %s: '%s' and the sample equation(s) %s" % (kind, op, label, eqs))
        check(page.locator(".opmblank").count() == len(eqs) and "all three ways" not in txt, "%s %s: a blank in every equation, old wording gone" % (kind, op))
        check(page.locator(".opmrex").count() == 1 and page.locator(".opmgo").count() == 1, "%s: Rex and Continue" % op)
        check(wait_for(page, "__FF.opm && __FF.opm.ready && !document.querySelector('.opmgo').disabled", 2500), "%s %s: Continue is ready after the short delay" % (kind, op))
        check(page.evaluate("__FF.points") == 0 and page.evaluate("!(__FF.Progress.cur.points.paid && (__FF.Progress.cur.points.paid['opm:%s'] || __FF.Progress.cur.points.paid['opm1:%s']))" % (op, op)), "%s %s preview does not award points" % (kind, op))
        page.screenshot(path=OUT + "opm-desktop-%s-%s.png" % (kind, op))
        if ci != len(CASES) - 1:
            page.evaluate("__FF.closeOpMastery()")
            wait_for(page, "!document.querySelector('.opm')", 2000)
    # leave division open? close it
    if page.locator(".opm").count():
        wait_for(page, "__FF.opm && __FF.opm.ready", 2500)
        page.keyboard.press("Enter")
        wait_for(page, "!document.querySelector('.opm')", 2000)
    check(page.locator(".opm").count() == 0, "Enter closes the celebration")
    # reduced motion: instant +35,000, no flying pieces
    page.emulate_media(reduced_motion="reduce")
    page.evaluate("__FF.setAnim(1); __FF.previewOpMastery('mul')")
    wait_for(page, "!!document.querySelector('.opm')", 2000)
    check(page.evaluate("document.querySelector('.opm').classList.contains('still')") and page.inner_text("#opmaward") == "+40,000", "reduced motion: still class, multiplication family +40,000 instantly")
    page.evaluate("__FF.closeOpMastery(); __FF.previewOpMastery('mul', null, 'first')"); wait_for(page, "!!document.querySelector('.opm-first')", 2000)
    check(page.evaluate("document.querySelector('.opm').classList.contains('still')") and page.inner_text("#opmaward") == "+25,000" and page.evaluate("document.querySelectorAll('.opmfx > *').length") == 0, "reduced motion: the first-way screen is still, multiplication +25,000 instantly, no flying pieces")
    check(page.evaluate("document.querySelectorAll('.opmfx > *').length") == 0, "reduced motion: no flying pieces")
    rm = page.evaluate("(() => { const c = document.querySelector('.opmrex'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; })()")
    page.wait_for_timeout(600)
    check(rm > 100 and page.evaluate("getComputedStyle(document.querySelector('.opmrex')).animationName") == "none", "reduced motion: one still pixel Rex victory pose")
    page.evaluate("__FF.closeOpMastery()"); page.emulate_media(reduced_motion="no-preference")

    print("== iPad landscape, two sizes: addition celebration")
    for name, w, h in (("ipad-landscape", 1180, 820), ("ipad-landscape-small", 1024, 768)):
        c2 = br.new_context(viewport={"width": w, "height": h}, has_touch=True, is_mobile=True, device_scale_factor=2)
        pg = c2.new_page(); boot(pg)
        pg.evaluate("__FF.setAnim(1); __FF.previewOpMastery('add')")
        wait_for(pg, "!!document.querySelector('.opm')", 3000)
        wait_for(pg, "document.getElementById('opmaward') && document.getElementById('opmaward').textContent === '+35,000'", 2500)
        pg.wait_for_timeout(250)
        box = pg.evaluate("(() => { const s = document.querySelector('.opmstage').getBoundingClientRect(), b = document.querySelector('.opmgo').getBoundingClientRect(); return { fits: s.left >= 0 && s.right <= innerWidth + 1 && s.bottom <= innerHeight + 8, btn: b.width >= 100 && b.height >= 44 }; })()")
        check("ADDITION FACT FAMILY COMPLETE!" in pg.inner_text(".opmhead") and box["fits"] and box["btn"], "%s: headline fits, Continue is tappable (%s)" % (name, box))
        pg.screenshot(path=OUT + "opm-%s-add.png" % name)
        wait_for(pg, "!document.querySelector('.opmgo').disabled", 2500)
        pg.locator(".opmgo").tap(); wait_for(pg, "!document.querySelector('.opm')", 2000)
        pg.evaluate("__FF.previewOpMastery('div', null, 'first')"); wait_for(pg, "document.getElementById('opmaward') && document.getElementById('opmaward').textContent === '+30,000'", 2500); pg.wait_for_timeout(250)
        box = pg.evaluate("(() => { const s = document.querySelector('.opmstage').getBoundingClientRect(), b = document.querySelector('.opmgo').getBoundingClientRect(); return { fits: s.left >= 0 && s.right <= innerWidth + 1 && s.bottom <= innerHeight + 8 && s.top >= -1, btn: b.width >= 100 && b.height >= 44 }; })()")
        check(box["fits"] and box["btn"], "%s: the first-way screen fits and Continue is tappable (%s)" % (name, box))
        pg.screenshot(path=OUT + "opm-%s-first-div.png" % name)
        c2.close()

    print("== first way: +20,000 / 25,000 / 30,000 once per operation (pay key opm1:), first way before the family, teacher previews")
    page.evaluate("__FF.reset(); __FF.guest(); __FF.setAnim(0)")
    r = page.evaluate("""() => { const E = __FF.E, st = __FF.Progress.opState('sub'); E.itemsFor('sub', 'A').forEach(f => { st.done[f.id] = 1; });
      const a = __FF.noteOpMastery().map(x => x.kind + ':' + x.op + ':' + x.n), p1 = __FF.points, b = __FF.noteOpMastery().length, c = E.awardDueOpMastery(__FF.Progress.cur).length;
      return { a, p1, b, c, p2: __FF.points, paid: Object.keys(__FF.Progress.cur.points.paid).filter(k => k.startsWith('opm')), pending: __FF.pendingOpMastery.length }; }""")
    check(r["a"] == ["first:sub:20000"] and r["p1"] == 20000 and r["b"] == 0 and r["c"] == 0 and r["p2"] == 20000 and r["paid"] == ["opm1:sub"] and r["pending"] == 1, "form A of subtraction mastered: +20,000 once, pay key opm1:sub, no family bonus, a second check adds nothing (%s)" % r)
    page.evaluate("__FF.flushOpMastery(() => {})"); wait_for(page, "!!document.querySelector('.opm-first.opm-sub')", 2000)
    check("SUBTRACTION FACTS MASTERED!" in page.inner_text("#opmhead") and "First way:" in page.inner_text(".opmsub") and page.inner_text(".opmeqs") == "5 − 2 = __" and page.inner_text("#opmaward") == "+20,000", "the real (not preview) first-way screen shows 5 − 2 = __ and +20,000")
    wait_for(page, "__FF.opm && __FF.opm.ready", 2500); page.locator(".opmgo").click(); wait_for(page, "!document.querySelector('.opm')", 2000)
    page.reload(); page.wait_for_timeout(800); page.evaluate("document.querySelectorAll('.tveil').forEach(v => v.remove()); __FF.setAnim(0); __FF.guest()")
    check(page.evaluate("__FF.points") == 20000 and page.evaluate("__FF.noteOpMastery().length") == 0 and page.evaluate("__FF.points") == 20000, "after a reload the 20,000 is still there and is never paid again")
    # finishing the first way and all three ways in the same moment: first way, then family, no double pay
    r = page.evaluate("""() => { __FF.reset(); __FF.guest(); const E = __FF.E, st = __FF.Progress.opState('mul'); E.opMasteryPool('mul').forEach(f => { st.done[f.id] = 1; });
      const a = __FF.noteOpMastery().map(x => x.kind + ':' + x.op + ':' + x.n); return { a, pts: __FF.points, again: __FF.noteOpMastery().length, pts2: __FF.points }; }""")
    check(r["a"] == ["first:mul:25000", "family:mul:40000"] and r["pts"] == 65000 and r["again"] == 0 and r["pts2"] == 65000, "all three ways at once: first way then family, 25,000 + 40,000 = 65,000, no double pay (%s)" % r)
    page.evaluate("__FF.flushOpMastery(() => {})"); wait_for(page, "!!document.querySelector('.opm-first.opm-mul')", 2000)
    seq = [page.inner_text("#opmhead")]; wait_for(page, "__FF.opm && __FF.opm.ready", 2500); page.locator(".opmgo").click(); wait_for(page, "!!document.querySelector('.opm-family.opm-mul')", 3000)
    seq.append(page.inner_text("#opmhead")); eqs3 = page.locator(".opmeqs > div").all_inner_texts()
    wait_for(page, "__FF.opm && __FF.opm.ready", 2500); page.locator(".opmgo").click(); wait_for(page, "!document.querySelector('.opm')", 2000)
    check(seq == ["MULTIPLICATION FACTS MASTERED!", "MULTIPLICATION FACT FAMILY COMPLETE!"] and eqs3 == ["2 × 3 = __", "__ × 3 = 6", "2 × __ = 6"], "shown in order, first way then family (%s)" % seq)
    merge = page.evaluate("""() => { const E = __FF.E, guest = __FF.Progress.snapshot(), acct = { pools: { add: E.newState('add') }, points: { total: 500, paid: {} }, journey: E.newJourney(), coins: {}, stats: {}, treasure: 0 };
      const m = __FF.FFCloud.mergeRecs(acct, guest); return { paid1: !!(m.points.paid && m.points.paid['opm1:mul']), paid: !!(m.points.paid && m.points.paid['opm:mul']), again: E.awardDueOpMastery(m).length }; }""")
    check(merge["paid1"] and merge["paid"] and merge["again"] == 0, "signing in (guest merge) keeps both pay keys, so neither bonus is paid twice (%s)" % merge)
    # the teacher panel has a first-way preview next to every existing family preview
    page.evaluate("__FF.teacherPanel()"); wait_for(page, "!!document.querySelector('[data-act=\"tp-opm\"]')", 2000)
    check(page.locator('[data-act="tp-opm1"]').count() == 4 and page.locator('[data-act="tp-opm"]').count() == 4, "teacher panel: 4 first-way and 4 family preview buttons")
    page.locator('[data-act="tp-opm1"][data-op="div"]').click(); wait_for(page, "!!document.querySelector('.opm-first.opm-div')", 2000)
    check(page.inner_text("#opmhead") == "DIVISION FACTS MASTERED!" and page.inner_text(".opmeqs") == "6 ÷ 2 = __" and page.evaluate("__FF.points") == 65000, "teacher first-way preview for division opens and awards nothing")
    page.evaluate("__FF.closeOpMastery()")

    check(not errs, "no page errors %s" % errs[:3])
    br.close()
print("\n%d failure(s)" % len(fails)); sys.exit(1 if fails else 0)
