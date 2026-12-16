# Facts Mastered meter buildup + Advanced meter (Joe, 12/15): python3 qa/meter-buildup.test.py [base_url]
# - Advanced meters count ONLY the 2nd and 3rd ways: 0/392 add, 0/392 sub, 0/364 mul, 0/338 div right after the first way; All Advanced = 1,486
# - the full label ("Advanced Addition Facts Mastered") always shows and fits on iPad 1024x768, iPhone landscape 844x390, desktop 1280x800
# - last 20 glow (data-near=glow), last 10 swell (pulse/hot) with --k rising 0.1 (10 left) .. 1 (1 left); full still keys off facts left
import sys, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18711/"
fails = []
def check(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
NAMES = {"add": "Addition", "sub": "Subtraction", "mul": "Multiplication", "div": "Division"}
INFO = "() => { const m = document.querySelector('#h-mast'), hd = document.querySelector('header.hud'), t = document.querySelector('#h-time'); return { label: m.querySelector('.hgl').textContent.replace('\\n', ' '), n: m.querySelector('b').textContent, near: m.dataset.near, k: m.style.getPropertyValue('--k'), goal: m.dataset.goal, mr: m.getBoundingClientRect().right, tl: t.getBoundingClientRect().left, hb: hd.getBoundingClientRect().bottom, sw: hd.scrollWidth, cw: hd.clientWidth, ch: m.querySelector('.hgl').getBoundingClientRect().height }; }"
def play(page, op, seed_first_all=True, add_left=None):
    ev = page.evaluate
    ev("document.querySelectorAll('.tveil').forEach(v => v.remove()); __FF.guest(); __FF.mapScreen()")
    stop = ev("(op) => { for (let s = 1; s <= __FF.E.END_STOP; s++) if (__FF.E.opAtStop(s) === op) return s; return 1; }", op)
    ev("(n) => { ['add','sub','mul','div'].forEach(o => { const st = __FF.Progress.opState(o); st.done = {}; st.m = st.m || {}; const fw = __FF.E.firstWayPool(o); fw.forEach((f, i) => { if (n == null || o !== 'add' || i < fw.length - n) st.done[f.id] = true; else st.m[f.id] = 2; }); }); __FF.Progress.save(); }", add_left)
    ev("__FF.setAnim(1)"); ev("(s) => __FF.jump(0, s)", stop); page.wait_for_timeout(300)
    if page.locator("text=Go to Landmark").count(): page.locator("text=Go to Landmark").first.click(); page.wait_for_timeout(250)
    if page.locator("text=Go!").count(): page.click("text=Go!"); page.wait_for_timeout(300)
    if ev("__FF.G.screen") != "play": ev("__FF.startRound && __FF.startRound()"); page.wait_for_timeout(300)
    page.wait_for_timeout(500)
with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    for name, w, h, touch in [("ipad", 1024, 768, True), ("iphone-landscape", 844, 390, True), ("desktop", 1280, 800, False)]:
        print("==", name)
        ctx = br.new_context(viewport={"width": w, "height": h}, has_touch=touch); page = ctx.new_page(); errs = []
        page.add_init_script("localStorage.setItem('ff.intro.v1', '1')"); page.on("pageerror", lambda e: errs.append(str(e)))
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
        check(not errs, "no page errors %s" % errs[:2])
        ctx.close()
    br.close()
print("FAILED:" if fails else "ALL PASSED", len(fails))
sys.exit(1 if fails else 0)
