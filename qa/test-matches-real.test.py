# Test entry points build EXACTLY the level real play builds (only "no points / no saved progress / no math round (3 lives)" differ).
# For every landmark (1-10) x level (1-4), three ways in are fingerprinted and compared: a student's path (math passed -> Go),
# the Arcade Test menu button, and Teacher Jump's "Play arcade for this landmark". Also the 4-level duel (?debug=1&duel=N,
# Teacher Jump at landmark 11, and real level-to-level play), the stop order (8 = division, 9 = multiplication), the 40 menu
# buttons, the old-layout QA hook, and that test runs save no coins / treasure / points.
# python3 qa/test-matches-real.test.py [base_url]
import sys, os, json, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18437/"
fails = []
def check(cond, msg):
    print(("  ok  " if cond else "  FAIL ") + msg)
    if not cond: fails.append(msg)

OPS = ["add", "sub", "mul", "div", "mixed", "add", "sub", "div", "mul", "mixed"]
ENGS = ["crossing", "runner", "cave", "climb", "crossing", "runner", "climb", "cave", "runner", "crossing"]

# everything the engine was built with, plus its first frame's state; functions and canvases are compared by shape only
FP_JS = r"""() => {
  const a = __FF.arc; if (!a) return null;
  const rep = (k, v) => typeof v === "function" ? "fn" : (v && v.tagName) ? "<" + v.tagName + ">" : v;
  const L = __FF.ARCADE_LAYOUTS[a.engine][a.layoutKey];
  window.__bgm = window.__bgm || [];
  return JSON.stringify({ engine: a.engine, key: a.layoutKey, layout: JSON.stringify(L, rep), K: a.K, lives: a.S.lives,
    S: Object.assign({}, a.S, { fx: a.S.fx.length, t: 0, frame: 0 }), guards: a.guards ? a.guards().map(g => [g.c, g.r, g.kind]) : null,
    gold: a.gold ? a.gold.map(g => [g.c, g.r, !!g.got, !!g.ruby]) : null, grid: a.grid || null, bgm: window.__bgm.slice(-1)[0] || null,
    hud: !!document.getElementById("arcv") });
}"""
SPY = "() => { window.__bgm = []; const s = __FF.bgm.start.bind(__FF.bgm); __FF.bgm.start = function () { window.__bgm.push([].slice.call(arguments)); return s.apply(this, arguments); }; }"

def fresh(br, query="?debug=1"):
    ctx = br.new_context(viewport={"width": 1180, "height": 820})
    page = ctx.new_page(); page.add_init_script("localStorage.setItem('ff.intro.v1', '1')"); errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(BASE + query); page.wait_for_function("() => !!window.__FF", timeout=15000)
    page.evaluate("document.querySelectorAll('.tveil').forEach(v => v.remove())")
    page.evaluate("__FF.guest(); __FF.setAnim(0)"); page.evaluate(SPY)
    return ctx, page, errs

def via_real(page, s, lv):   # a student who just passed the math minute: lives from math, then the map's Go -> goStop()
    page.evaluate("([s, lv]) => { const J = __FF.Progress.J; delete J.tp; Object.assign(J, { op: 0, stop: s, level: lv, phase: 'math', lives: 0, done: false }); __FF.E.mathPassed(J, { total: 3 }); __FF.Progress.save(); __FF.goStop(); }", [s, lv])
def via_menu(page, s, lv):   # the real Arcade Test menu, its real button
    page.evaluate("__FF.arcCleanup(); __FF.mapScreen()"); page.wait_for_timeout(60)
    page.click(".marc[data-act=arctest]"); page.wait_for_timeout(60)
    page.click('.arclev[data-stop="%d"][data-level="%d"]' % (s, lv))
def via_tp(page, s, lv):     # Teacher Jump panel: pick the landmark and level, then "Play arcade for this landmark"
    page.evaluate("([s, lv]) => { __FF.arcCleanup(); __FF.mapScreen(); __FF.G.tp = { op: 0, stop: s, level: lv }; __FF.teacherPanel(); }", [s, lv])
    page.wait_for_timeout(60); page.click('[data-act="tp-arcade"]')

def grid(br, via):
    ctx, page, errs = fresh(br); out = {}
    for s in range(1, 11):
        for lv in range(1, 5):
            via(page, s, lv); page.wait_for_function("() => !!__FF.arc", timeout=5000)
            out[(s, lv)] = json.loads(page.evaluate(FP_JS))
    ctx.close(); return out, errs

with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])

    print("== the stop order and the menu")
    ctx, page, errs = fresh(br)
    got = page.evaluate("() => [__FF.E.STOP_OPS, __FF.ENGINE_AT_STOP, [...Array(10)].map((_, i) => __FF.E.opAtStop(i + 1))]")
    check(got[0] == OPS and got[2] == OPS, "ops by landmark: + − × ÷ mix + − ÷ × mix (8 = division, 9 = multiplication)")
    check(got[1] == ENGS, "game by landmark: %s" % ENGS)
    page.evaluate("__FF.mapScreen()"); page.click(".marc[data-act=arctest]"); page.wait_for_timeout(100)
    btns = page.evaluate("() => [...document.querySelectorAll('.arclev')].map(b => [+b.dataset.stop, +b.dataset.level, b.dataset.eng])")
    duel_btns = [b for b in btns if b[0] == 11]; btns = [b for b in btns if b[0] <= 10]
    check(len(btns) == 40 and all(ENGS[s - 1] == e for s, lv, e in btns) and [(s, lv) for s, lv, e in btns] == [(s, lv) for s in range(1, 11) for lv in range(1, 5)] and [(s, lv) for s, lv, e in duel_btns] == [(11, lv) for lv in range(1, 5)], "Arcade Test menu: 40 buttons, one per landmark and level, each tagged with that landmark's game, plus the 4 duel levels (LM11, Dec 2 pm)")
    tpl = page.evaluate("() => { __FF.arcCleanup(); __FF.mapScreen(); __FF.G.tp = null; __FF.teacherPanel(); return [...document.querySelectorAll('[data-tpstop]')].slice(0, 10).map(b => b.textContent.replace(/\\s/g, '')); }")
    sym = {"add": "+", "sub": "−", "mul": "×", "div": "÷", "mixed": "mix"}
    check(tpl == [str(i + 1) + sym[OPS[i]] for i in range(10)], "Teacher Jump's landmark buttons show the same ops (%s)" % tpl)
    # the QA hook that used to build the old pre-journey levels now builds the journey's own first level for a game
    for eng in ["climb", "crossing", "runner", "cave"]:
        page.evaluate("(e) => { __FF.arcCleanup(); __FF.arcTest(e); }", eng)
        a = page.evaluate("() => [__FF.arc.engine, __FF.arc.layoutKey]")
        s = ENGS.index(eng) + 1
        check(a == [eng, "s%dl1" % s], "arcTest('%s') with no key builds landmark %d level 1 (%s), not an old level" % (eng, s, a))
    ctx.close()

    print("== real play vs Arcade Test menu vs Teacher Jump: all 10 landmarks x 4 levels")
    real, e1 = grid(br, via_real); menu, e2 = grid(br, via_menu); tp, e3 = grid(br, via_tp)
    check(not (e1 or e2 or e3), "no page errors (%s)" % (e1 + e2 + e3))
    for name, other in (("Arcade Test menu", menu), ("Teacher Jump", tp)):
        bad = []
        for s in range(1, 11):
            for lv in range(1, 5):
                r, o = real[(s, lv)], other[(s, lv)]
                d = [k for k in r if k != "bgm" and r[k] != o[k]]
                if r["bgm"] != o["bgm"]: d.append("bgm")
                if d: bad.append("landmark %d level %d: %s" % (s, lv, ",".join(d)))
        check(not bad, "%s builds the same engine, layout, knobs, lives, entities, first frame and music tempo as real play, all 40 levels %s" % (name, bad[:6]))
    check(all(real[(s, lv)]["engine"] == ENGS[s - 1] and real[(s, lv)]["key"] == "s%dl%d" % (s, lv) for s in range(1, 11) for lv in range(1, 5)), "every real level is the built journey level sNlM of that landmark's game")
    tiers = [real[(s, lv)]["bgm"][1] for s in range(1, 11) for lv in range(1, 5)]
    check(all(abs(tiers[(s - 1) * 4 + lv - 1] - (1 + 0.05 * ((3 if s >= 6 else 0) + lv - 1))) < 1e-9 for s in range(1, 11) for lv in range(1, 5)), "music tempo ramp is the same in test and real play")

    print("== test runs save nothing; real runs do (gold at landmark 3 and 8, level 1)")
    for stop, paths in ((3, ("menu", "tp", "real")), (8, ("menu", "tp", "real"))):
        for path in paths:
            ctx, page, errs = fresh(br)
            {"menu": via_menu, "tp": via_tp, "real": via_real}[path](page, stop, 1); page.wait_for_function("() => !!__FF.arc", timeout=5000)
            pts0 = page.evaluate("__FF.points"); n = page.evaluate("__FF.arc.gold.length")
            page.evaluate("() => { const g = __FF.arc.gold[0]; __FF.arc.teleport(g.c, g.r); }")
            r = page.evaluate("() => ({ treasure: __FF.Progress.cur.treasure || 0, coins: (__FF.Progress.cur.coins || {})[__FF.Progress.coinKey(__FF.J.stop, __FF.J.level)] || [], pts: __FF.points, noPoints: __FF.noPoints })")
            if path == "real": check(r["treasure"] == 1 and len(r["coins"]) == 1 and r["pts"] == pts0 + 150, "landmark %d real play: gold is saved, +1 treasure, +150 points (%s)" % (stop, r))
            else: check(r["treasure"] == 0 and r["coins"] == [] and r["pts"] == pts0, "landmark %d %s run: gold saves nothing, no treasure, no points (%s)" % (stop, path, r))
            ctx.close()

    print("== the 4-level duel: same four levels however you get there")
    ctx, page, errs = fresh(br)
    cfgs = []
    for lv in range(1, 5):
        page.evaluate("([lv]) => { __FF.arcCleanup(); __FF.guest(); Object.assign(__FF.J, { op: 0, stop: 11, level: 1, phase: 'arcade', lives: 3, done: false }); __FF.duelScreen({ lv }); __FF.duelManual(true); }", [lv])
        cfgs.append(page.evaluate("() => ({ lv: __FF.G.D.lv, phase: __FF.G.D.phase, cfg: __FF.duel.cfg })"))
    ctx.close()
    for name, make in (("?debug=1&duel=N", None), ("Teacher Jump landmark 11", "tp")):
        got = []
        for lv in range(1, 5):
            ctx, page, errs = fresh(br, "?debug=1&duel=%d" % lv if make is None else "?debug=1")
            if make == "tp":
                page.evaluate("([lv]) => { __FF.G.tp = { op: 0, stop: 11, level: lv }; __FF.teacherPanel(); }", [lv]); page.wait_for_timeout(60); page.click('[data-act="tp-arcade"]')
            page.wait_for_function("() => !!__FF.G.D", timeout=5000)
            page.evaluate("__FF.duelManual(true)")
            got.append(page.evaluate("() => ({ lv: __FF.G.D.lv, phase: __FF.G.D.phase, cfg: __FF.duel.cfg })")); ctx.close()
        check(got == cfgs, "%s opens duel levels 1-4 with identical config, entry and speed (%s)" % (name, [g["cfg"].get("STRIKE_SECS") for g in got]))
    check([c["phase"] for c in cfgs] == ["intro", "enter", "enter", "enter"], "level 1 opens with the intro, levels 2-4 open the way real play does between levels (Pete and Rex run in)")
    # real progression: win levels the real way (answers through the real submit path) and the next level's config must equal the test entry's
    ctx, page, errs = fresh(br)
    page.evaluate("() => { Object.assign(__FF.J, { op: 0, stop: 11, level: 1, phase: 'arcade', lives: 3, done: false }); __FF.duelScreen(); __FF.duelManual(true); }")
    seen = {}
    for i in range(3000):
        r = page.evaluate("""() => { const D = __FF.G.D; if (!D) return null; __FF.duelFinish(); if (D.phase === 'fight' && __FF.cur()) { if (!window.__seen) window.__seen = {}; window.__seen[D.lv] = JSON.stringify(__FF.duel.cfg); __FF.solve(300); } return [D.lv, D.phase]; }""")
        if r and r[0] == 4 and r[1] in ("done", "win", "final"): break
        if not r: break
    seen = page.evaluate("window.__seen || {}")
    check(all(seen.get(str(lv)) == json.dumps(cfgs[lv - 1]["cfg"], separators=(",", ":")) or json.loads(seen.get(str(lv), "null")) == cfgs[lv - 1]["cfg"] for lv in range(1, 5)), "real play, level by level, runs the same four configs as the test entries (levels reached: %s)" % sorted(seen))
    ctx.close()

    br.close()
print("\nFAILED: %d" % len(fails) if fails else "\nall ok")
sys.exit(1 if fails else 0)
