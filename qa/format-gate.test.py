# Form gate QA: python3 qa/format-gate.test.py [base_url]   screenshots -> $OUT
# Joe 2026-12-02 t265: a form B problem ("__ x 2 = 4", "2 x __ = 4") may only appear once EVERY form A ("2 x 2 = __") of that operation has exploded.
# Checked where problems are really drawn: math minutes (landmarks 6-10, mixed too) and the final duel at all four levels.
# A student with no form A mastered must still get a valid pool (form A only).
import sys, os, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18601/"
OUT = os.environ.get("OUT", "/tmp/ffqa/"); os.makedirs(OUT, exist_ok=True)
fails = []
def check(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
# draw n problems in the running math round / duel, answering each one SLOWLY (3 s: right but no colour change, so nothing explodes), and report what was shown
DRAW = """(n) => { const out = []; for (let i = 0; i < n; i++) { const c = __FF.cur(); if (!c) break; out.push([c.id, c.pos, c.review]); __FF.answer(c.answer, 3000); if (__FF.G.R && __FF.G.R.over) break; } return out; }"""
with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    ctx = br.new_context(viewport={"width": 1180, "height": 820}, has_touch=True, device_scale_factor=2)
    page = ctx.new_page(); page.add_init_script("localStorage.setItem('ff.intro.v1', '1')"); errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(BASE); page.wait_for_timeout(1200); ev = page.evaluate
    ev("__FF.setAnim(0)")
    print("== math minutes at landmarks 6-10 (no form A mastered yet)")
    for stop in (6, 7, 8, 9, 10):
        ev("([s]) => { __FF.reset(); __FF.guest(); __FF.jump(0, s); }", [stop]); page.wait_for_timeout(500)
        ev("__FF.goStop()"); page.wait_for_timeout(400)
        pool = ev("__FF.G.pool.length"); ev("__FF.startRound()"); page.wait_for_timeout(300)
        seen = ev(DRAW, 24)
        check(len(seen) >= 20 and all(s[1] == 2 and ":A:" in s[0] for s in seen), "landmark %d (%s, pool %d): %d problems, every one is form A (answer after the equals)" % (stop, ev("__FF.G.op"), pool, len(seen)))
        if stop == 6: page.screenshot(path=OUT + "math-minute-stop6-formA.png")
    print("== half of addition's form A mastered: still no form B; all of it mastered: form B opens")
    def master(every):
        return """() => { const st = __FF.Progress.opState('add'); __FF.E.itemsFor('add', 'A').forEach((f, i) => { if (i %% %d === 0) st.done[f.id] = 1; }); __FF.Progress.save(); }""" % every
    got = []
    for r in range(6):
        ev("__FF.reset(); __FF.guest(); __FF.jump(0, 6)"); ev(master(2)); ev("__FF.goStop()"); ev("__FF.startRound()")
        got += ev(DRAW, 24)
    check(len(got) >= 100 and all(g[1] == 2 and ":A:" in g[0] for g in got), "half of addition's first way mastered: %d problems, no form B at all" % len(got))
    got = []
    for r in range(4):
        ev("__FF.reset(); __FF.guest(); __FF.jump(0, 6)"); ev(master(1)); ev("__FF.goStop()"); ev("__FF.startRound()")
        got += ev(DRAW, 24)
    bs = [g for g in got if g[1] != 2]
    check(len(bs) >= 60 and all(g[0].startswith("add:B") for g in bs), "all of addition's first way mastered: form B (2nd and 3rd ways) shows up (%d of %d problems)" % (len(bs), len(got)))
    check(all(g[1] != 2 or g[2] for g in got), "mastered form A items are not asked again (only as review)")
    print("== the final duel, all four levels")
    for lv in (1, 2, 3, 4):
        ev("([n]) => { __FF.reset(); __FF.guest(); __FF.duelLevel(n); __FF.duelManual(true); __FF.duelFinish(); }", [lv]); page.wait_for_timeout(300)
        seen = ev("""() => { const out = []; for (let i = 0; i < 20; i++) { const c = __FF.cur(); if (!c) break; out.push([c.id, c.pos]); __FF.G.cur.t0 = __FF.gnow() - 3000; __FF.G.cur.entry = String(c.answer); __FF.G.busy = false; try { __FF.G.cur && __FF.answer(c.answer, 3000); } catch (e) {} __FF.duelFinish(); } return out; }""")
        check(len(seen) >= 5 and all(s[1] == 2 for s in seen), "duel level %d (mixed pool): %d problems, all form A for a student with none mastered" % (lv, len(seen)))
        if lv == 1: page.screenshot(path=OUT + "duel-level1-formA.png")
    ev("() => { __FF.reset(); __FF.guest(); __FF.duelLevel(2); __FF.duelManual(true); __FF.duelFinish(); ['add','sub','mul','div'].forEach(op => { const st = __FF.Progress.opState(op); __FF.E.itemsFor(op, 'A').forEach((f, i) => { if (i % 2 === 0) st.done[f.id] = 1; }); }); __FF.G.st.bag = []; __FF.G.st.bagKey = null; }")
    mast = ev("() => { const m = {}; ['add','sub','mul','div'].forEach(op => { __FF.E.itemsFor(op, 'A').forEach((f, i) => { if (i % 2 === 0) m[f.id] = 1; }); }); return m; }")
    seen = ev("""() => { const out = []; for (let i = 0; i < 60; i++) { const c = __FF.cur(); if (!c) break; out.push([c.id, c.pos]); __FF.duelNext(); } return out; }""")
    if True:
        bb = [s for s in seen if s[1] != 2]
        check(len(seen) >= 30 and not bb, "duel level 2 with half of every operation's form A mastered: no form B at all (%d problems, %d form B)" % (len(seen), len(bb)))
    ev("() => { const st = __FF.Progress.opState('add'); __FF.E.itemsFor('add', 'A').forEach(f => { st.done[f.id] = 1; }); __FF.G.st.bag = []; __FF.G.st.bagKey = null; }")
    seen = ev("""() => { const out = []; for (let i = 0; i < 80; i++) { const c = __FF.cur(); if (!c) break; out.push([c.id, c.pos]); __FF.duelNext(); } return out; }""")
    bb = [s for s in seen if s[1] != 2]
    check(len(bb) > 0 and all(s[0].startswith("add:B") for s in bb), "duel: addition's first way all mastered -> addition form B appears, other operations' form B stay locked (%d form B: %s)" % (len(bb), sorted(set(s[0].split(':')[0] for s in bb))))
    check(not errs, "no page errors %s" % errs[:2]); br.close()
print("FAILED: %d" % len(fails)); sys.exit(1 if fails else 0)
