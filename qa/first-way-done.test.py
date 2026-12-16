# After an operation's FIRST WAY is mastered it must serve only its 2nd/3rd-way facts (Joe t567u)
# python3 qa/first-way-done.test.py [base_url]    screenshots -> $OUT       env ONLY=ipad,iphone,desktop
# Masters addition's first way mid-session (real answers, the celebration plays, Continue) and checks that the very next problems are
# add form B ("__ + 2 = 4" / "2 + __ = 4"), never "2 + 2 = __" and never a first-way review. Math minutes at landmarks 1, 5 (mixed) and 6,
# the Part 1 duel, a Part 2 math minute and Bike Hill; normal fake guest, no teacher saves.
import os, sys
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18437/"
OUT = os.environ.get("OUT", "/tmp/ffqa/"); os.makedirs(OUT, exist_ok=True)
SIZES_ALL = [("ipad", 1024, 768, True), ("iphone", 844, 390, True), ("desktop", 1280, 800, False)]
SIZES = [x for x in SIZES_ALL if not os.environ.get("ONLY") or x[0] in os.environ["ONLY"].split(",")]
fails = []
def check(cond, msg):
    print(("  ok  " if cond else "  FAIL ") + msg)
    if not cond: fails.append(msg)
LAST = "add:A:13,13"
UNLOCK = "() => { __FF.reset(); __FF.guest(); const j = __FF.Progress.cur.journey; Object.assign(j, { done: true, stop: 11, level: 4, op: 0 }); j.best = { stop: 11, level: 4, done: true }; __FF.Progress.save(); }"
# add's first way all mastered except LAST, which is one quick answer from exploding
PREP = """() => { const E = __FF.E, st = __FF.Progress.opState('add'); E.firstWayPool('add').forEach(f => { st.done[f.id] = 1; delete st.m[f.id]; delete st.w[f.id]; });
  delete st.done['%s']; st.m['%s'] = 2; st.bag = []; __FF.Progress.save(); }""" % (LAST, LAST)
FORCE = """() => { const E = __FF.E, f = E.firstWayPool('add').find(x => x.id === '%s'); const G = __FF.G;
  G.cur = { f, pos: f.pos, t0: __FF.gnow(), entry: '', graded: false, wrongs: 0, step: 2, fixed: null, review: false }; G.busy = false; }""" % LAST

def new_page(b, w, h, touch):
    ctx = b.new_context(viewport={"width": w, "height": h}, has_touch=touch)
    pg = ctx.new_page(); errs = []
    pg.add_init_script("localStorage.setItem('ff.intro.v1','1')")
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(BASE); pg.wait_for_function("() => !!window.__FF && !!__FF.p2", timeout=15000); pg.wait_for_timeout(700)
    pg.evaluate("document.querySelectorAll('.tveil').forEach(v => v.remove()); __FF.reset(); __FF.guest(); __FF.setAnim(1)")
    return pg, errs

def finish_opm(pg):
    seen = []
    for i in range(12):
        o = pg.evaluate("__FF.opm && { op: __FF.opm.op, kind: __FF.opm.kind }")
        if not o: break
        seen.append(o["op"] + ":" + o["kind"])
        pg.wait_for_function("__FF.opm && __FF.opm.ready", timeout=4000)
        pg.click(".opmgo"); pg.wait_for_timeout(120)
    return seen

def ready(pg, ms=6000):
    for i in range(ms // 40):
        if pg.evaluate("(() => { const D = __FF.G.D; if (D) { __FF.duelFinish(); return D.phase === 'fight' && !D.anim && !__FF.G.busy && !!__FF.cur(); } return !!__FF.G.R && !__FF.G.R.over && !__FF.G.busy && !!__FF.cur(); })()"): return True
        pg.wait_for_timeout(40)
    return False

def master_then_serve(pg, label, n=6, shot=None, sample_pool=False):
    """answer the last first-way addition fact quickly, play the celebration, then look at the next problems"""
    check(ready(pg), label + ": a problem is up")
    pg.evaluate(PREP); pg.evaluate(FORCE)
    pts0 = pg.evaluate("__FF.points")
    r = pg.evaluate("__FF.answer(__FF.E.answerOf(__FF.G.cur.f, __FF.G.cur.pos), 500)")
    check(r and r.get("exploded"), label + ": the last first-way addition fact exploded")
    check(pg.evaluate("!!__FF.opm && __FF.opm.op == 'add' && __FF.opm.kind == 'first'"), label + ": ADDITION FACTS MASTERED! celebration plays")
    seen = finish_opm(pg)
    check(seen[:1] == ["add:first"], label + ": celebration closed (%s)" % seen)
    check(pg.evaluate("__FF.E.opFirstMastered(__FF.Progress.opState('add'), 'add')"), label + ": addition's first way is mastered")
    served = []; shot_done = False
    for i in range(n):
        if not ready(pg, 5000): break
        c = pg.evaluate("__FF.cur()")
        served.append((c["id"], c["review"]))
        if shot and not shot_done and c["id"].startswith("add:B"): pg.screenshot(path=OUT + shot); shot_done = True   # the first 2nd/3rd-way addition problem after the celebration
        pg.evaluate("__FF.solve(2500)")   # a plain correct answer: no mastery change, round goes on
        pg.wait_for_timeout(60)
    adds = [s for s in served if s[0].startswith("add:")]
    if shot and not shot_done: pg.screenshot(path=OUT + shot)
    check(len(served) >= 3, label + ": served %d problems after the celebration" % len(served))
    check(not any(s[0].startswith("add:A") for s in served), label + ": no first-way addition problem came back (%s)" % [s[0] for s in served][:8])
    check(not any(s[1] for s in adds), label + ": no first-way review of addition")
    if "landmark 1" in label or "landmark 6" in label:
        check(len(adds) == len(served) and all(s[0].startswith("add:B") for s in adds), label + ": every problem is a 2nd/3rd-way addition fact (%s)" % [s[0] for s in served][:6])
    # a big sample from the real pick on the live session pool
    samp = pg.evaluate("""() => { const E = __FF.E, G = __FF.G, out = {}; for (let i = 0; i < 300; i++) { const f = E.pick(G.st, G.pool, G.rng, G.poolKey); const k = f.op + ':' + f.form + (f.review ? ':review' : ''); out[k] = (out[k] || 0) + 1; } return out; }""")
    check(not any(k.startswith("add:A") for k in samp), label + ": 300 more picks from the live pool, none is first-way addition (%s)" % samp)
    need = 100 if ("mixed" in label or "duel" in label) else 1   # on mixed levels addition's share is about 40% of the next 300
    check(samp.get("add:B", 0) >= need, label + ": addition 2nd/3rd-way facts are being served right away (%s of 300)" % samp.get("add:B", 0))
    return served

def math_minute(pg, stop, label, shot=None):
    pg.evaluate("__FF.jump(0, %d)" % stop); pg.wait_for_timeout(250)
    pg.evaluate("__FF.goStop(); __FF.startRound()"); pg.wait_for_timeout(250)
    check(pg.evaluate("__FF.G.screen") == "play" and pg.evaluate("__FF.G.stop") == stop, label + ": math minute at landmark %d" % stop)
    return master_then_serve(pg, label, shot=shot)

def duel(pg, label, shot=None):
    pg.evaluate("""() => { const P = __FF.Progress; Object.assign(P.J, { op: 0, stop: __FF.E.END_STOP, level: 1, phase: 'arcade', lives: 3, carry: 0, lastCarry: 0, done: false }); delete P.J.tp; P.save(); __FF.duelScreen({ lv: 1 }); }""")
    check(pg.evaluate("!__FF.noPoints"), label + ": normal guest")
    return master_then_serve(pg, label, n=30, shot=shot)

def part2_minute(pg, label):
    pg.evaluate(UNLOCK)
    pg.evaluate("""() => { __FF.p2.p2Enter(); const J = __FF.p2.p2J(); Object.assign(J, { op: 0, stop: 1, level: 1, phase: 'math', lives: 0, carry: 0, lastCarry: 0, done: false }); __FF.Progress.save(); __FF.mapScreen(); __FF.goStop(); __FF.startRound(); }""")
    check(pg.evaluate("__FF.G.part") == 2 and pg.evaluate("__FF.G.p2plan.ops.join()") == "add", label + ": Part 2 math minute on addition")
    return master_then_serve(pg, label)

def bike(pg, label):
    pg.evaluate(UNLOCK)
    pg.evaluate("__FF.p2.p2Enter(); __FF.p2.p2BikeStart(false)")
    ok = False
    for i in range(300):
        if pg.evaluate("!!(__FF.G.D && __FF.G.D.bk && __FF.G.D.phase === 'fight' && !!__FF.cur() && !__FF.G.busy)"): ok = True; break
        pg.evaluate("__FF.G.D && __FF.duelStep(20)"); pg.wait_for_timeout(30)
    check(ok, label + ": Bike Hill is up with a problem")
    if not ok: return
    pg.evaluate("__FF.G.D.manual = true")
    pg.evaluate(PREP); pg.evaluate(FORCE)
    r = pg.evaluate("__FF.answer(__FF.E.answerOf(__FF.G.cur.f, __FF.G.cur.pos), 500)")
    check(r and r.get("exploded"), label + ": the last first-way addition fact exploded on Bike Hill")
    seen = finish_opm(pg); check(seen[:1] == ["add:first"], label + ": celebration (%s)" % seen)
    samp = pg.evaluate("""() => { const E = __FF.E, G = __FF.G, out = {}; for (let i = 0; i < 300; i++) { const f = E.pick(G.st, G.pool, G.rng, G.poolKey); const k = f.op + ':' + f.form + (f.review ? ':review' : ''); out[k] = (out[k] || 0) + 1; } return out; }""")
    check(not any(k.startswith("add:A") for k in samp) and samp.get("add:B", 0) > 0, label + ": Bike Hill pool serves only 2nd/3rd-way addition now (%s)" % samp)

with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"])
    for name, w, h, touch in SIZES:
        print("==", name, w, h)
        shotm = "first-way-done-math-%s.png" % name; shotd = "first-way-done-duel-%s.png" % name
        scen = [("math minute, landmark 1 (addition)", lambda pg: math_minute(pg, 1, "math minute, landmark 1 (addition)", shotm)),
                ("duel", lambda pg: duel(pg, "Part 1 duel", shotd))]
        if name == "ipad" or name == "desktop":
            scen += [("mixed", lambda pg: math_minute(pg, 5, "math minute, landmark 5 (mixed)")),
                     ("l6", lambda pg: math_minute(pg, 6, "math minute, landmark 6 (addition, both forms)")),
                     ("p2", lambda pg: part2_minute(pg, "Part 2 math minute")),
                     ("bike", lambda pg: bike(pg, "Bike Hill"))]
        for key, fn in scen:
            pg, errs = new_page(b, w, h, touch)
            try: fn(pg)
            except Exception as e: check(False, "%s crashed: %s" % (key, str(e)[:300]))
            check(not errs, "no page errors (%s)" % (errs[:2],))
            pg.context.close()
    b.close()
print("\nFAILS:", len(fails)); [print("  -", f) for f in fails]
sys.exit(1 if fails else 0)
