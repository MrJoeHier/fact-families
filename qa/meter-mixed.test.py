# Facts Mastered meter on MIXED levels (Joe, voice call 12/15): python3 qa/meter-mixed.test.py [base_url]
# Mixed rounds, the Part 1 sword duel and Part 2's mixed levels show the meter of the CURRENT problem's operation
# ("Addition Facts Mastered N/196", "Advanced ..." once that first way is done), switching as each new problem appears.
# Single-operation levels keep their own meter. Switching never bursts a full meter again; mastering a fact still counts up.
# env SHOTS=/workspace/ff-live-shots/ saves meter-mixed-add.png, meter-mixed-sub.png, meter-single.png (desktop)
import os, sys, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18601/"
OUT = os.environ.get("OUT", "/tmp/ffqa/"); SHOTS = os.environ.get("SHOTS", OUT)
os.makedirs(OUT, exist_ok=True); os.makedirs(SHOTS, exist_ok=True)
SIZES = [("desktop", 1280, 800, False), ("ipad", 1024, 768, True), ("iphone-landscape", 844, 390, True)]
NAMES = {"add": "Addition", "sub": "Subtraction", "mul": "Multiplication", "div": "Division"}
fails = []
def check(cond, msg):
    print(("  ok  " if cond else "  FAIL ") + msg)
    if not cond: fails.append(msg)
METER = "() => { const m = document.querySelector('#h-mast'), c = __FF.cur(); return { op: c && c.op, goal: m.dataset.goal, near: m.dataset.near, label: m.querySelector('.hgl').textContent, icon: m.querySelector('.hmi').textContent, n: m.querySelector('b').textContent, hidden: m.hidden, aria: m.getAttribute('aria-label'), fill: getComputedStyle(m.querySelector('.mastfill')).backgroundColor, vis: m.getBoundingClientRect().width > 0 && m.getBoundingClientRect().right <= innerWidth + 1 }; }"
# seed first-way marks on a fresh guest: {op: n} marks the first n first-way facts mastered
SEED = """(seed) => { const r = __FF.Progress.cur; Object.keys(seed).forEach(op => { const st = __FF.Progress.opState(op); st.done = st.done || {}; __FF.E.firstWayPool(op).slice(0, seed[op]).forEach(f => { st.done[f.id] = true; }); }); __FF.Progress.save(); }"""
def label_ok(m, op, kind="first"):
    nm = NAMES[op]
    long = (nm if kind == "first" else "Advanced " + nm) + " Facts Mastered"; short = nm if kind == "first" else "Adv. " + nm
    return m["goal"] == op + "-" + kind and m["label"] in (long, short) and m["aria"].startswith(long) and not m["hidden"] and m["vis"]
with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    for name, w, h, touch in SIZES:
        print("==", name, w, "x", h)
        ctx = br.new_context(viewport={"width": w, "height": h}, has_touch=touch, device_scale_factor=2 if name == "desktop" else 1)
        page = ctx.new_page(); page.add_init_script("localStorage.setItem('ff.intro.v1', '1')"); errs = []
        page.on("pageerror", lambda e: errs.append(str(e)))
        page.goto(BASE); page.wait_for_timeout(1200); ev = page.evaluate
        meter = lambda: ev(METER)
        tot = ev("({ add: __FF.E.firstWayPool('add').length, sub: __FF.E.firstWayPool('sub').length, mul: __FF.E.firstWayPool('mul').length, div: __FF.E.firstWayPool('div').length })")

        print("-- Part 1 sword duel (mixed)")
        ev("document.querySelectorAll('.tveil').forEach(v => v.remove()); __FF.reset(); __FF.guest()")
        ev(SEED, {"add": 120, "sub": 60})
        ev("() => { Object.assign(__FF.J, { op: 0, stop: 11, level: 1, phase: 'arcade', lives: 3, carry: 0, lastCarry: 0, done: false }); __FF.Progress.save(); __FF.duelScreen(); __FF.duelManual(true); __FF.duelFinish(); }")
        page.wait_for_timeout(300)
        check(not ev("__FF.noPoints"), "a normal guest save (not a teacher test)")
        seen = {}; okall = True; prev_op = None; switches = 0
        for i in range(60):
            m = meter()
            if m["op"]:
                good = label_ok(m, m["op"]) and m["icon"] == ev("(o) => __FF.E.OPS[o]", m["op"])
                want = {"add": 120, "sub": 60}.get(m["op"], 0)
                good = good and m["n"] == "%d/%d" % (want, tot[m["op"]])
                if not good: okall = False; print("     bad:", m)
                if prev_op and m["op"] != prev_op: switches += 1
                prev_op = m["op"]
                if m["op"] in ("add", "sub") and m["op"] not in seen:
                    seen[m["op"]] = m
                    if name == "desktop": page.wait_for_timeout(450); page.screenshot(path=SHOTS + "meter-mixed-%s.png" % m["op"])
            if "add" in seen and "sub" in seen and switches >= 3 and i > 12: break
            ev("__FF.solve(2500)"); ev("__FF.duelFinish()")   # a clash: no mastery step, just the next problem
        check(okall, "every duel problem shows its own operation's meter (label, icon, N/M)")
        check("add" in seen and "sub" in seen and switches >= 3, "the meter switched as the operation changed (%d switches; add %s, sub %s)" % (switches, seen.get("add", {}).get("n"), seen.get("sub", {}).get("n")))
        check(all(v["near"] == "" for v in seen.values()), "no glow on meters far from full")
        check(seen.get("add", {}).get("fill") == "rgb(143, 240, 160)" and seen.get("sub", {}).get("fill") == "rgb(159, 211, 255)", "the meter's color follows the operation: addition green, subtraction blue (%s / %s)" % (seen.get("add", {}).get("fill"), seen.get("sub", {}).get("fill")))

        print("-- mastering a fact still counts up and glows; switching away and back does not burst again")
        ev(SEED, {"add": tot["add"] - 2})
        last2 = ev("() => __FF.E.firstWayPool('add').slice(-2).map(f => f.id)")
        def force(fid, m):   # make this fact the current duel problem, one quick answer from exploding
            ev("""([fid, m]) => { const G = __FF.G, f = G.pool.find(q => q.id === fid); G.st.m[fid] = m; G.cur = { f, pos: f.pos, t0: __FF.gnow(), entry: '', graded: false, wrongs: 0, step: m, fixed: null, review: false }; G.busy = false; }""", [fid, m])
        show = lambda fid, m: (force(fid, m), ev("dispatchEvent(new Event('resize'))"), meter())[2]
        sub_f = ev("() => __FF.G.pool.find(f => f.op === 'sub' && !__FF.Progress.opState('sub').done[f.id]).id")
        m0 = show(sub_f, 0)
        check(m0["goal"] == "sub-first" and m0["near"] == "", "a subtraction problem: Subtraction meter, no glow (%s)" % m0["n"])
        m0 = show(last2[0], 2)
        check(m0["goal"] == "add-first" and m0["n"] == "%d/%d" % (tot["add"] - 2, tot["add"]) and m0["near"] == "hot", "an addition problem: Addition meter %s, hot with 2 left (%s)" % (m0["n"], m0["near"]))
        ev("__FF.solve(300)"); m1 = meter()
        check(m1["goal"] == "add-first" and m1["n"] == "%d/%d" % (tot["add"] - 1, tot["add"]) and m1["near"] == "hot", "a quick answer explodes the fact: the Addition meter counts up to %s, still hot (%s)" % (m1["n"], m1["near"]))
        ev("__FF.duelFinish()")
        show(last2[1], 2); ev("__FF.solve(300)"); m2 = meter()
        check(m2["goal"] == "add-first" and m2["near"] == "full" and m2["n"] == "%d/%d" % (tot["add"], tot["add"]), "the last first-way addition fact fills the meter with the burst (%s %s %s)" % (m2["goal"], m2["n"], m2["near"]))
        ev("__FF.duelFinish()")
        for _ in range(100):   # if the celebration plays right away, close it
            if not ev("!!__FF.opm"): break
            ev("__FF.closeOpMastery && __FF.closeOpMastery()"); page.wait_for_timeout(100)
        ms = show(sub_f, 0)
        add_f = ev("() => __FF.G.pool.find(f => f.op === 'add' && f.form !== 'A').id")
        ma = show(add_f, 0)
        check(ms["goal"] == "sub-first" and ms["near"] == "", "the next subtraction problem shows Subtraction again, no glow (%s)" % ms["n"])
        check(ma["goal"].startswith("add-") and ma["near"] != "full", "back on addition: no second burst (%s %s near=%s)" % (ma["goal"], ma["n"], ma["near"]))
        if ma["goal"] == "add-family":
            check(label_ok(ma, "add", "family"), "after the celebration, addition shows its Advanced meter (%s %s)" % (ma["label"], ma["n"]))
        ev("__FF.duelStop && __FF.duelStop()")
        for _ in range(100):   # the Addition celebration from the duel (if it waited for the next pause) plays and is closed before the next level
            if not ev("!!__FF.opm || __FF.pendingOpMastery.length"): break
            ev("__FF.opm ? __FF.closeOpMastery() : __FF.flushOpMastery && __FF.flushOpMastery()"); page.wait_for_timeout(100)
        check(not ev("!!__FF.opm || __FF.pendingOpMastery.length"), "no celebration left on screen or waiting")

        print("-- Part 1 mixed math round (landmark 5)")
        ev("__FF.reset(); __FF.guest(); __FF.setAnim(0)")
        ev(SEED, {"mul": 30})
        ev("__FF.jump(0, 5)"); page.wait_for_timeout(300)
        if page.locator("text=Go!").count(): page.click("text=Go!", force=True)
        else: ev("__FF.startRound()")
        page.wait_for_timeout(300)
        check(ev("__FF.G.op") == "mixed" and ev("!!(__FF.G.R && __FF.cur())"), "landmark 5 math round is mixed (%s)" % ev("__FF.G.op"))
        ops = set(); okall = True
        for i in range(10):
            m = meter()
            if m["op"]:
                ops.add(m["op"]); want = 30 if m["op"] == "mul" else 0
                if not (label_ok(m, m["op"]) and m["n"] == "%d/%d" % (want, tot[m["op"]])): okall = False; print("     bad:", m)
            ev("__FF.solve(4000)"); page.wait_for_timeout(900)
            if not ev("!!(__FF.G.R && !__FF.G.R.over)"): break
        check(okall and len(ops) >= 2, "mixed math round: the meter follows each problem's operation (%s)" % sorted(ops))

        print("-- Part 2 mixed level")
        ev("__FF.reset(); __FF.guest(); __FF.setAnim(0)")
        ev("() => { __FF.p2.p2Enter(); Object.assign(__FF.p2.p2J(), { stop: 5, level: 1, phase: 'math', done: false, bike: true }); __FF.Progress.save(); }")
        ev("__FF.p2.mapScreen()"); page.wait_for_timeout(300); ev("__FF.goStop()")
        for _ in range(60):
            if page.locator("text=Go!").count() or ev("!!(__FF.G.R && __FF.cur())"): break
            page.wait_for_timeout(50)
        for _ in range(20):   # Part 2's start card: tap its Go! button (JS click: the label text can sit behind the scene art)
            if ev("!!(__FF.G.R && __FF.cur())"): break
            ev("() => { const b = Array.from(document.querySelectorAll('[data-a]')).find(e => /^(go|mstart)$/.test(e.dataset.a) && e.getClientRects().length); if (b) b.click(); else __FF.startRound(); }")
            page.wait_for_timeout(150)
        for _ in range(60):
            if ev("!!(__FF.G.R && __FF.cur())"): break
            page.wait_for_timeout(50)
        pk = ev("__FF.G.poolKey")
        ops = set(); okall = True
        for i in range(10):
            m = meter()
            if m["op"]:
                ops.add(m["op"])
                if not (label_ok(m, m["op"]) and m["n"] == "0/%d" % tot[m["op"]]): okall = False; print("     bad:", m)
            ev("__FF.solve(4000)"); page.wait_for_timeout(900)
            if not ev("!!(__FF.G.R && !__FF.G.R.over)"): break
        check(str(pk).startswith("p2:") and "," in str(pk), "Part 2 landmark 5 draws from several operations (%s)" % pk)
        check(okall and len(ops) >= 2, "Part 2 mixed level: the meter follows each problem's operation (%s)" % sorted(ops))
        ev("__FF.p2.p2Leave()")

        print("-- single-operation level unchanged (landmark 1, addition)")
        ev("__FF.reset(); __FF.guest(); __FF.setAnim(0)")
        ev(SEED, {"add": 40, "sub": 90})
        ev("__FF.jump(0, 1)"); page.wait_for_timeout(300)
        if page.locator("text=Go!").count(): page.click("text=Go!", force=True)
        else: ev("__FF.startRound()")
        page.wait_for_timeout(400)
        okall = True
        for i in range(5):
            m = meter()
            if not (label_ok(m, "add") and m["n"] == "40/%d" % tot["add"] and m["op"] == "add"): okall = False; print("     bad:", m)
            if i == 1 and name == "desktop": page.wait_for_timeout(300); page.screenshot(path=SHOTS + "meter-single.png")
            ev("__FF.solve(4000)"); page.wait_for_timeout(900)
            if not ev("!!(__FF.G.R && !__FF.G.R.over)"): break
        check(okall, "landmark 1 keeps the Addition meter (40/%d) on every problem" % tot["add"])
        check(not errs, "no page errors (%s)" % errs[:3])
        ctx.close()
    br.close()
print("FAILS:", len(fails)); [print("  -", f) for f in fails]
sys.exit(1 if fails else 0)
