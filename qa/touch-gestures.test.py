# Touch QA (Joe t597u, 2026-12-16): (1) the on-screen number pad is a real keypad (7-8-9 on top, 1-2-3 above the bottom row), and
# (2) Crossy Road touch controls on the crossing levels (Part 1 crossings and the Part 2 harbor): tap = step forward, swipe left / right = one step
# sideways, swipe down = step back, swipe up = forward; taps on buttons / the arrow pad never add a step. Desktop keeps the keyboard.
# python3 qa/touch-gestures.test.py [base_url]   (static server on the repo folder)   screenshots -> $OUT (default /tmp/ff-touch/); iPad shots also to $SHOTS if set
# Three viewports: iPad 1024x768, iPhone landscape 844x390, desktop 1280x800. Guest saves only; never touches Firebase.
import sys, os, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18641/index.html?debug=1"
OUT = os.environ.get("OUT", "/tmp/ff-touch/"); SHOTS = os.environ.get("SHOTS", "")
os.makedirs(OUT, exist_ok=True)
fails = []
def check(cond, msg):
    print(("  ok  " if cond else "  FAIL ") + msg)
    if not cond: fails.append(msg)
def shot(page, name, vname):
    path = OUT + name + ".png"; page.screenshot(path=path)
    if SHOTS and vname == "ipad":
        os.makedirs(SHOTS, exist_ok=True); page.screenshot(path=SHOTS + name + ".png")
with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    for vname, w, h, touch, mobile in [("ipad", 1024, 768, True, True), ("iphone", 844, 390, True, True), ("desktop", 1280, 800, False, False)]:
        print("== " + vname)
        ctx = br.new_context(viewport={"width": w, "height": h}, has_touch=touch, is_mobile=mobile, device_scale_factor=2 if touch else 1)
        page = ctx.new_page(); page.add_init_script("localStorage.setItem('ff.intro.v1', '1')"); errs = []
        page.on("pageerror", lambda e: errs.append("PAGEERR " + str(e)))
        page.on("console", lambda m: errs.append(m.text) if m.type == "error" and "favicon" not in m.text else None)
        page.goto(BASE); page.wait_for_function("() => !!window.__FF && !!__FF.p2", timeout=15000); page.wait_for_timeout(1500)
        ev = page.evaluate
        cdp = ctx.new_cdp_session(page) if touch else None
        def tp(kind, pts): cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [{"x": x, "y": y, "id": i} for i, x, y in pts]})
        def tap(x, y): tp("touchStart", [(1, x, y)]); page.wait_for_timeout(40); tp("touchEnd", []); page.wait_for_timeout(60)
        def swipe(x, y, dx, dy, n=5):
            tp("touchStart", [(1, x, y)])
            for i in range(1, n + 1): tp("touchMove", [(1, x + dx * i / n, y + dy * i / n)]); page.wait_for_timeout(8)
            tp("touchEnd", []); page.wait_for_timeout(60)
        # ---------- 1. the keypad ----------
        ev("() => { __FF.reset(); __FF.guest(); }"); page.wait_for_timeout(700); ev("__FF.setAnim(0)")
        ev("__FF.jump(0, 1)"); page.wait_for_timeout(800); ev("__FF.goStop()"); page.wait_for_timeout(500); page.click("text=Go!"); page.wait_for_timeout(600)
        keys = ev("() => [...document.querySelectorAll('.pad .key')].map(k => { const r = k.getBoundingClientRect(); return { k: k.dataset.key, x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width) }; })")
        rows = {}
        for k in keys: rows.setdefault(k["y"], []).append(k)
        order = [[k["k"] for k in sorted(r, key=lambda k: k["x"])] for _, r in sorted(rows.items())]
        print("  keypad rows top->bottom:", order)
        check(order == [["7", "8", "9"], ["4", "5", "6"], ["1", "2", "3"], ["0", "back"]], "keypad is 7-8-9 / 4-5-6 / 1-2-3 / 0 + backspace (top to bottom)")
        check(ev("document.querySelectorAll('.key').length") == 11 and ev("document.querySelectorAll('.pad').length") == 1, "one keypad on the page, 11 keys (no key lost)")
        for i in range(30):
            c = ev("__FF.cur()")
            if c["answer"] >= 10: break
            ev("__FF.solve(2500)"); page.wait_for_timeout(250)
        c = ev("__FF.cur()"); d = "7" if str(c["answer"])[0] != "7" else "8"
        sel = '.key[data-key="%s"]' % d; b = ev("s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }", sel)
        if touch: tap(b[0], b[1])
        else: page.click(sel)
        page.wait_for_timeout(120)
        check(ev("__FF.cur().entry") == d, "tapping the key labelled %s types %s" % (d, d))
        shot(page, "keypad-after-" + vname, vname)
        # ---------- 2. crossing levels ----------
        # the harbor's boat can be crashed by hazards while the test runs in real time, so the QA copy of the layout has its moving hazards and dock planks
        # taken out (the controls, not the hazards, are what is under test; the hazards have their own suites).
        ev("() => { window.CLEAR = key => { const L = __FF.ARCADE_LAYOUTS.p2crossing[key]; L.lanes.forEach(l => { l.items = []; delete l.dock; }); }; }")
        for label, opener in [("part1 crossing (stop 1 level 1)", "() => { __FF.arcCleanup && __FF.arcCleanup(); __FF.arcTestStop(1, 1); }"),
                              ("harbor level 46", "() => { __FF.arcCleanup && __FF.arcCleanup(); CLEAR('p2s1l1'); __FF.p2.p2PlayTest(1, 1); }"),
                              ("harbor level 47", "() => { __FF.arcCleanup && __FF.arcCleanup(); CLEAR('p2s1l2'); __FF.p2.p2PlayTest(1, 2); }")]:
            print(" -- " + label)
            ev(opener); page.wait_for_timeout(900)
            check(ev("!!__FF.arc && /crossing$/.test(__FF.arc.engine)"), "crossing engine is running")
            ev("() => { __FF.arc.rex.inv = 1e6; }"); page.wait_for_timeout(100)
            cv = ev("() => { const r = document.getElementById('arcv').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }")
            cx, cy = cv[0] + cv[2] * 0.5, cv[1] + cv[3] * 0.45
            pos = lambda: ev("() => [__FF.arc.rex.row, Math.round(__FF.arc.rex.x * 100) / 100]")
            def settle(): page.wait_for_timeout(450)
            if not touch:
                # desktop: keyboard stays; a mouse drag / click on the field does nothing
                page.mouse.click(cx, cy); page.mouse.move(cx, cy); page.mouse.down(); page.mouse.move(cx - 60, cy, steps=4); page.mouse.up(); settle()
                p0 = pos(); page.keyboard.press("ArrowUp"); settle(); p1 = pos()
                check(p1[0] == p0[0] - 1, "desktop: ArrowUp still hops forward (row %s -> %s)" % (p0[0], p1[0]))
                page.keyboard.press("ArrowLeft"); settle(); p2 = pos(); check(p2[1] < p1[1] and p2[0] == p1[0], "desktop: ArrowLeft still hops left")
                page.keyboard.press("ArrowDown"); settle(); p3 = pos(); check(p3[0] == p2[0] + 1, "desktop: ArrowDown still hops back")
                continue
            p0 = pos()
            # (a) a tap anywhere steps forward (also starts the level from READY)
            tap(cx, cy); settle(); p1 = pos(); check(p1[0] == p0[0] - 1, "tap steps forward one row (row %s -> %s)" % (p0[0], p1[0]))
            if label.startswith("harbor level 46") or label.startswith("part1"): shot(page, "crossing-after-tap-" + vname + ("-harbor" if "harbor" in label else ""), vname)
            # (b) swipe left / right: one step sideways, same row
            swipe(cx, cy, -60, 0); settle(); p2 = pos(); check(p2[0] == p1[0] and p2[1] < p1[1], "swipe left: one step left (x %s -> %s)" % (p1[1], p2[1]))
            swipe(cx, cy, 60, 0); settle(); p3 = pos(); check(p3[0] == p2[0] and p3[1] > p2[1], "swipe right: one step right (x %s -> %s)" % (p2[1], p3[1]))
            # exactly one step per swipe, however long the drag
            swipe(cx, cy, 160, 5, n=12); settle(); p3b = pos(); check(p3b[0] == p3[0] and abs((p3b[1] - p3[1]) - (p3[1] - p2[1])) < 0.6, "a long swipe is still ONE step (dx %s)" % round(p3b[1] - p3[1], 2))
            swipe(cx, cy, -160, 5, n=12); settle(); p3 = pos()
            # (c) swipe up = forward; swipe down = one step back
            swipe(cx, cy, 0, -60); settle(); p4 = pos(); check(p4[0] == p3[0] - 1, "swipe up: forward (row %s -> %s)" % (p3[0], p4[0]))
            swipe(cx, cy, 0, 60); settle(); p5 = pos(); check(p5[0] == p4[0] + 1, "swipe down: one step back (row %s -> %s)" % (p4[0], p5[0]))
            # (d) a slanted swipe goes the dominant way
            swipe(cx, cy, 45, -20); settle(); p6 = pos(); check(p6[0] == p5[0] and p6[1] > p5[1], "slanted swipe (mostly right) steps right")
            # (e) a tiny wiggle (under 30 px) is a tap = forward
            swipe(cx, cy, 12, 6, n=2); settle(); p7 = pos(); check(p7[0] == p6[0] - 1, "a wiggle under 30 px counts as a tap (forward)")
            # (f) buttons never step: pause button, then taps in the pause menu
            pb = ev("() => { const r = document.getElementById('arcpause').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }")
            tap(pb[0], pb[1]); settle(); q = pos(); check(ev("__FF.arc.S.paused === true") and q[0] == p7[0] and abs(q[1] - p7[1]) < 4, "tap on the pause button pauses, no step")
            mb = ev("() => { const r = document.querySelector('#arcmenu .ax').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }")
            tap(mb[0], mb[1]); swipe(mb[0], mb[1], -60, 0); settle(); check(ev("__FF.arc.S.paused === true") and pos() == q, "taps / swipes while paused do nothing")
            ev("() => document.querySelector('[data-act=arc-resume]').click()"); settle()
            # (g) the arrow pad still works, and one tap on an arrow is one step (not arrow + forward)
            dk = ev("() => { const r = document.querySelector('#dpad .kk.l').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }")
            pa = pos(); tap(dk[0], dk[1]); settle(); pb2 = pos(); check(pb2[0] == pa[0] and pb2[1] < pa[1], "arrow pad left key: exactly one step left, no extra forward step")
            if vname == "ipad" and label.startswith("harbor level 46"):
                # a short strip: before, after a tap, after a swipe left, after a swipe down
                pass
            check(ev("document.getElementById('arcv').style.touchAction || getComputedStyle(document.getElementById('arcv')).touchAction") == "none", "touch-action: none on the play area")
        print("  console errors:", errs); check(not errs, vname + ": no page errors")
        ctx.close()
    br.close()
print("FAILS:", len(fails))
for f in fails: print("  -", f)
sys.exit(1 if fails else 0)
