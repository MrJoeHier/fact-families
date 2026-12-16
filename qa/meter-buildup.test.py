# Facts Mastered meter buildup + Advanced meter (Joe, 12/15): python3 qa/meter-buildup.test.py [base_url]
# - Advanced meters count ONLY the 2nd and 3rd ways: 0/392 add, 0/392 sub, 0/364 mul, 0/338 div right after the first way; All Advanced = 1,486
# - the full label ("Advanced Addition Facts Mastered") always shows and fits on iPad 1024x768, iPhone landscape 844x390, desktop 1280x800
# - last 20 glow (data-near=glow), last 10 swell (pulse/hot) with --k rising 0.1 (10 left) .. 1 (1 left); full still keys off facts left
import os, sys, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18711/"
fails = []
# every frequency the synth sets, so the rising last-3 chimes can be checked without listening: their 2.52x-bell partial is unique to them
FREQ_SPY = "(() => { const o = AudioParam.prototype.setValueAtTime; window.__freqs = []; AudioParam.prototype.setValueAtTime = function (v, t) { try { window.__freqs.push(Math.round(v)); } catch (e) {} return o.call(this, v, t); }; })()"
BELL = 440 * 2 ** ((88 - 69) / 12)
RISE = [round(BELL * 2 ** (n / 12) * 2.52) for n in (0, 4, 7)]   # 3 left, 2 left, 1 left
LAST = {"id": None}
def quick(page):
    for _ in range(120):   # the next problem (an explode holds the old card on screen for a moment); other operations' seeded celebrations are closed
        if page.evaluate("!!__FF.opm"): page.evaluate("__FF.closeOpMastery()")
        if page.evaluate("(last) => !__FF.G.busy && !!__FF.cur() && !__FF.opm && __FF.cur().id !== last && !__FF.holds.has('fx')", LAST["id"]): break
        page.wait_for_timeout(50)
    else: print("     (waited)", page.evaluate("[__FF.G.busy, __FF.cur() && __FF.cur().id, [...__FF.holds].join(','), !!__FF.opm, __FF.G.screen, __FF.instantNow, document.querySelector('#h-mast b').textContent]"), LAST["id"])
    LAST["id"] = page.evaluate("__FF.cur() && __FF.cur().id")
    page.evaluate("window.__freqs = []; const e = document.getElementById('mastedge'); if (e) e.classList.remove('on')")
    page.evaluate("__FF.solve(300)"); page.wait_for_timeout(350)
    return page.evaluate("""() => { const m = document.querySelector('#h-mast'), pop = m.querySelector('.mastpop'), e = document.getElementById('mastedge'), hd = document.querySelector('header.hud').getBoundingClientRect();
      const pr = pop && pop.getBoundingClientRect();
      return { n: m.querySelector('b').textContent, near: m.dataset.near, pop: pop && pop.textContent, popPe: pop && getComputedStyle(pop).pointerEvents, popBottom: pr && pr.bottom, hdBottom: hd.bottom,
        edge: !!(e && e.classList.contains('on')), ec: e && e.style.getPropertyValue('--ec'), gc: getComputedStyle(m).getPropertyValue('--gc').trim(), edgePe: e && getComputedStyle(e).pointerEvents, freqs: window.__freqs.slice() }; }""")
def check(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
NAMES = {"add": "Addition", "sub": "Subtraction", "mul": "Multiplication", "div": "Division"}
INFO = "() => { const m = document.querySelector('#h-mast'), hd = document.querySelector('header.hud'), t = document.querySelector('#h-time'); return { label: m.querySelector('.hgl').textContent.replace('\\n', ' '), n: m.querySelector('b').textContent, near: m.dataset.near, k: m.style.getPropertyValue('--k'), goal: m.dataset.goal, mr: m.getBoundingClientRect().right, tl: t.getBoundingClientRect().left, hb: hd.getBoundingClientRect().bottom, sw: hd.scrollWidth, cw: hd.clientWidth, ch: m.querySelector('.hgl').getBoundingClientRect().height }; }"
def play(page, op, seed_first_all=True, add_left=None, seed_op='add', stop=None):
    ev = page.evaluate
    ev("document.querySelectorAll('.tveil').forEach(v => v.remove()); __FF.guest(); __FF.mapScreen()")
    stop = stop or ev("(op) => { for (let s = 1; s <= __FF.E.END_STOP; s++) if (__FF.E.opAtStop(s) === op) return s; return 1; }", op)
    ev("([n, so]) => { ['add','sub','mul','div'].forEach(o => { const st = __FF.Progress.opState(o); st.done = {}; st.m = st.m || {}; const fw = __FF.E.firstWayPool(o); fw.forEach((f, i) => { if (n == null || o !== so || i < fw.length - n) st.done[f.id] = true; else st.m[f.id] = 2; }); }); __FF.Progress.save(); }", [add_left, seed_op])
    ev("__FF.setAnim(1)"); ev("(s) => __FF.jump(0, s)", stop); page.wait_for_timeout(300)
    if page.locator("text=Go to Landmark").count(): page.locator("text=Go to Landmark").first.click(); page.wait_for_timeout(250)
    if page.locator("text=Go!").count(): page.click("text=Go!"); page.wait_for_timeout(300)
    if ev("__FF.G.screen") != "play": ev("__FF.startRound && __FF.startRound()"); page.wait_for_timeout(300)
    page.wait_for_timeout(500)
with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"])
    for name, w, h, touch in [("ipad", 1024, 768, True), ("iphone-landscape", 844, 390, True), ("desktop", 1280, 800, False)]:
        if os.environ.get("ONLY") and name not in os.environ["ONLY"].split(","): continue
        print("==", name)
        ctx = br.new_context(viewport={"width": w, "height": h}, has_touch=touch); page = ctx.new_page(); errs = []
        page.add_init_script("localStorage.setItem('ff.intro.v1', '1')"); page.add_init_script(FREQ_SPY); page.on("pageerror", lambda e: errs.append(str(e)))
        page.goto(BASE); page.wait_for_timeout(900)
        want = {"add": 392, "sub": 392, "mul": 364, "div": 338}
        for op in ["add", "sub", "mul", "div"]:
            play(page, op); m = page.evaluate(INFO)
            check(m["goal"] == op + "-family" and m["n"] == "0/%d" % want[op], "%s: Advanced meter starts at 0/%d (%s %s)" % (op, want[op], m["goal"], m["n"]))
            check(m["label"] == "Advanced %s Facts Mastered" % NAMES[op], "%s: full label (%s)" % (op, m["label"]))
            check(m["mr"] < m["tl"] - 4 and m["hb"] <= 62 and m["sw"] <= m["cw"] + 1, "%s: fits the top row, no overlap (meter right %d, clock left %d, header bottom %d)" % (op, m["mr"], m["tl"], m["hb"]))
        tot = page.evaluate("(() => { let t = 0; __FF.E.OP_ORDER.forEach(o => { t += __FF.E.opMasteryPool(o).filter(f => f.form !== 'A').length; }); return t; })()")
        check(tot == 1486, "the four Advanced meters add up to the combined Advanced meter's 1,486 (%d)" % tot)
        print("-- glow / swell stages by facts LEFT (addition first way, 196)")
        for left, near in [(25, ""), (20, "glow"), (11, "glow"), (10, "pulse"), (4, "pulse"), (3, "hot"), (1, "hot")]:
            play(page, "add", add_left=left); m = page.evaluate(INFO)
            k = float(m["k"] or 0); wantk = round((11 - left) / 10, 2) if left <= 10 else 0
            check(m["near"] == near and abs(k - wantk) < 0.011 and m["n"] == "%d/196" % (196 - left), "%d left: near=%r, --k=%s (want %r, %s)" % (left, near, m["k"], near, wantk))
        play(page, "add", add_left=1)
        ev = page.evaluate
        ev("__FF.solve(300)"); page.wait_for_timeout(300)
        m = ev("() => document.querySelector('#h-mast').dataset.near")
        check(m in ("full", "fullq"), "the last fact fills the meter: full (%s)" % m)
        print("-- countdown extras (6 left -> mastered): 5 left! pop, edge flash on the last 3, rising chimes")
        for _ in range(100):   # the mastery just above queued a celebration: close it first
            if not page.evaluate("!!__FF.opm || __FF.pendingOpMastery.length"): break
            page.evaluate("__FF.opm ? __FF.closeOpMastery() : __FF.flushOpMastery()"); page.wait_for_timeout(100)
        page.evaluate("__FF.reset()")
        play(page, "add", add_left=6)
        page.evaluate("document.querySelectorAll('#mastedge').forEach(e => e.remove())")
        steps = {}
        for left in (5, 4, 3, 2, 1):
            steps[left] = quick(page)
        r5 = steps[5]
        print("     steps:", {k: (v["n"], v["near"], v["edge"], v["ec"], len(v["freqs"])) for k, v in steps.items()})
        check(r5["n"] == "191/196" and r5["pop"] == "5 left!" and r5["popPe"] == "none", "5 left: the '5 left!' pop shows (%s, %r, pointer-events %s)" % (r5["n"], r5["pop"], r5["popPe"]))
        check(r5["popBottom"] is not None and r5["popBottom"] <= r5["hdBottom"] + 2, "the pop stays in the top bar, off the problem and keypad (pop bottom %s, top bar bottom %s)" % (r5["popBottom"], r5["hdBottom"]))
        check(not r5["edge"] and not steps[4]["edge"], "no edge flash at 5 or 4 left")
        check(not steps[2]["pop"] and not steps[1]["pop"], "the pop fades away on its own (gone a couple of seconds later)")
        check(all(steps[k]["edge"] and steps[k]["ec"] == steps[k]["gc"] == "#8ff0a0" and steps[k]["edgePe"] == "none" for k in (3, 2, 1)), "3, 2 and 1 left: the screen edges flash in addition's green (%s)" % [(k, steps[k]["edge"], steps[k]["ec"]) for k in (3, 2, 1)])
        check(not any(f in steps[4]["freqs"] for f in RISE), "4 left: no rising chime yet")
        check(all(RISE[i] in steps[3 - i]["freqs"] and not any(RISE[j] in steps[3 - i]["freqs"] for j in range(3) if j != i) for i in range(3)), "3, 2, 1 left: a chime that climbs a step each time (%s)" % RISE)
        check(all(RISE[0] not in steps[k]["freqs"] for k in (5, 4)) and any(f in steps[3]["freqs"] for f in (round(BELL * 1.5), round(BELL * 3))), "the last-10 chime still plays under it")
        for _ in range(100):
            if not page.evaluate("!!__FF.opm || __FF.pendingOpMastery.length"): break
            page.evaluate("__FF.opm ? __FF.closeOpMastery() : (__FF.cur() && !__FF.G.busy ? __FF.solve(300) : 0)"); page.wait_for_timeout(120)

        page.evaluate("__FF.reset()")
        print("-- mixed level (landmark 5): the flash takes the current problem's color (subtraction blue)")
        play(page, "mixed", add_left=4, seed_op="sub", stop=5)
        page.evaluate("document.querySelectorAll('#mastedge').forEach(e => e.remove())")
        got = None; seen = []
        for _ in range(3): seen.append(page.evaluate("__FF.cur() && __FF.cur().op")); quick(page)   # a few problems of other operations first (their meters switch in and out)
        for _ in range(80):
            if page.evaluate("!__FF.G.busy && !!__FF.cur() && !__FF.holds.has('fx')"): break
            page.wait_for_timeout(50)
        # make the next problem a subtraction one (as the meter-mixed test does), then answer it the normal way
        page.evaluate("""() => { const G = __FF.G, st = __FF.Progress.opState('sub'), f = G.pool.find(q => q.op === 'sub' && !st.done[q.id]); G.cur = { f, pos: f.pos, t0: __FF.gnow(), entry: '', graded: false, wrongs: 0, step: 2, fixed: null, review: false }; dispatchEvent(new Event('resize')); }""")
        LAST["id"] = None
        got = quick(page)
        check(got is not None and got["edge"] and got["ec"] == "#9fd3ff" and got["n"] == "193/196", "a subtraction answer at 3 left flashes the edges blue (%s, ops seen %s, screen %s)" % (got and (got["n"], got["ec"]), seen, page.evaluate("__FF.G.screen")))

        print("-- teacher tools: Meter buildup test")
        page.evaluate("document.querySelectorAll('.tveil').forEach(v => v.remove()); __FF.reset(); __FF.guest(); __FF.mapScreen()")
        page.evaluate("() => { const st = __FF.Progress.opState('mul'); __FF.E.firstWayPool('mul').slice(0, 12).forEach(f => { st.done[f.id] = true; }); __FF.Progress.save(); }")
        before = page.evaluate("localStorage.getItem('ff.guest.v2')"); pts0 = page.evaluate("__FF.points")
        for _ in range(100):   # (celebrations left over from the seeded saves above)
            if not page.evaluate("!!__FF.opm || __FF.pendingOpMastery.length"): break
            page.evaluate("__FF.opm ? __FF.closeOpMastery() : __FF.flushOpMastery()"); page.wait_for_timeout(100)
        page.evaluate("__FF.mapScreen()"); page.wait_for_timeout(200)
        before = page.evaluate("localStorage.getItem('ff.guest.v2')"); pts0 = page.evaluate("__FF.points")
        page.evaluate("__FF.teacherPanel()"); page.wait_for_timeout(250)
        check(page.locator(".msimtp").count() == 1 and page.locator('[data-act="tp-msim"]').count() == 6, "the panel lists the 6 meter stages")
        page.locator('[data-act="tp-msimop"][data-op="mul"]').click(); page.wait_for_timeout(150)
        if name == "ipad":
            page.locator(".msimtp").scroll_into_view_if_needed(); page.wait_for_timeout(200)
            page.screenshot(path=os.environ.get("SHOTS", "/tmp/") + "meter-sim-picker-ipad.png")
        page.locator('[data-act="tp-msim"][data-left="6"]').click(); page.wait_for_timeout(300)
        if page.locator("text=Go!").count(): page.click("text=Go!"); page.wait_for_timeout(400)
        m = page.evaluate(INFO)
        check(page.evaluate("__FF.G.screen") == "play" and m["goal"] == "mul-first" and m["n"] == "190/196" and page.evaluate("__FF.noPoints"), "stage 4 (multiplication): a math minute with the meter at 190/196, points off (%s %s)" % (m["goal"], m["n"]))
        r = quick(page)
        check(r["n"] == "191/196" and r["pop"] == "5 left!", "the next quick answer sets off the '5 left!' pop (%s)" % r["n"])
        page.evaluate("__FF.teacherPanel()"); page.wait_for_timeout(200)
        page.locator('[data-act="tp-msim"][data-left="1"]').click(); page.wait_for_timeout(300)
        if page.locator("text=Go!").count(): page.click("text=Go!"); page.wait_for_timeout(400)
        quick(page); page.wait_for_timeout(600)
        op = page.evaluate("__FF.opm")
        check(op and op["preview"] and op["kind"] == "first" and op["op"] == "mul", "stage 6: the last fact plays the celebration as a preview (%s)" % op)
        for _ in range(60):
            if not page.evaluate("!!__FF.opm"): break
            page.evaluate("__FF.closeOpMastery()"); page.wait_for_timeout(100)
        check(page.evaluate("localStorage.getItem('ff.guest.v2')") == before, "nothing was saved while the test ran")
        page.evaluate("__FF.mapScreen()"); page.wait_for_timeout(300)
        n12 = page.evaluate("() => { const st = __FF.Progress.opState('mul'); return __FF.E.firstWayPool('mul').filter(f => st.done[f.id]).length; }")
        check(page.evaluate("__FF.msim") is None and n12 == 12 and page.evaluate("__FF.points") == pts0 and not page.evaluate("__FF.noPoints") and page.evaluate("localStorage.getItem('ff.guest.v2')") == before, "back on the map the real save is exactly as before (12 multiplication facts, points %s, points back on)" % pts0)
        page.evaluate("__FF.teacherPanel()"); page.wait_for_timeout(200)
        page.locator('[data-act="tp-msimop"][data-op="add"]').click(); page.wait_for_timeout(100)
        page.locator('[data-act="tp-msimkind"][data-adv="1"]').click(); page.wait_for_timeout(100)
        page.locator('[data-act="tp-msim"][data-left="21"]').click(); page.wait_for_timeout(300)
        if page.locator("text=Go!").count(): page.click("text=Go!"); page.wait_for_timeout(400)
        m = page.evaluate(INFO)
        check(m["goal"] == "add-family" and m["n"] == "371/392", "Advanced option: Advanced Addition at 371/392 (%s %s)" % (m["goal"], m["n"]))
        r = None
        for _ in range(6):
            r = quick(page)
            if r["n"] != "371/392": break
        check(r and r["n"] == "372/392" and r["near"] == "glow", "an Advanced answer reaches 20 left: glow (%s %s)" % (r and r["n"], r and r["near"]))
        page.evaluate("__FF.mapScreen()"); page.wait_for_timeout(300)
        check(page.evaluate("localStorage.getItem('ff.guest.v2')") == before and page.evaluate("__FF.msim") is None, "the Advanced test also leaves the save untouched")
        check(not errs, "no page errors %s" % errs[:2])
        ctx.close()
    br.close()
print("FAILED:" if fails else "ALL PASSED", len(fails))
sys.exit(1 if fails else 0)
