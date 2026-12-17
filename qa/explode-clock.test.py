# Exploding facts cost no math time (Joe t604u, 2026-12-17): from the conquering answer until the next problem appears
# (the red-orange beat + the burst, about 1.1 s with animations on), the math-minute clock is frozen. Normal answers' short
# feedback beats still run on the clock as before (unchanged).
# python3 qa/explode-clock.test.py [base_url]   (static server on the repo folder). iPad 1024x768, iPhone 844x390, desktop 1280x800.
# Guest saves only; never touches Firebase.
import sys, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18677/index.html?debug=1"
fails = []
def check(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
# answer the current fact quickly and time the gap until the next problem is on screen; returns clock readings around it
MEASURE = """async (explode) => { const F = __FF, c0 = F.cur(); const st = F.Progress.opState(c0.op);
  if (explode) st.m[c0.id] = 2; else { st.m[c0.id] = 0; delete st.done[c0.id]; }
  F.G.cur.step = st.m[c0.id] || 0; const q0 = F.G.R.solved, k0 = F.G.R.conquered;
  const tl0 = F.timeLeft(), w0 = performance.now(); F.solve(500); const tl1 = F.timeLeft();
  let sawBoom = F.holds.has('boom'), mid = null;
  while (F.G.busy && performance.now() - w0 < 5000) { await new Promise(r => setTimeout(r, 5)); if (mid == null && performance.now() - w0 > 500) mid = F.timeLeft(); sawBoom = sawBoom || F.holds.has('boom'); }
  const tl2 = F.timeLeft(), w2 = performance.now();
  return { tl0, tl1, mid, tl2, wall: (w2 - w0) / 1000, solved: F.G.R.solved - q0, conq: F.G.R.conquered - k0, sawBoom, boomLeft: F.holds.has('boom'), next: !!F.cur() && !F.G.busy, opm: !!F.opm }; }"""
with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    for vname, w, h, touch in [("ipad", 1024, 768, True), ("iphone", 844, 390, True), ("desktop", 1280, 800, False)]:
        print("== " + vname)
        ctx = br.new_context(viewport={"width": w, "height": h}, has_touch=touch, is_mobile=touch, device_scale_factor=2 if touch else 1)
        page = ctx.new_page(); page.add_init_script("localStorage.setItem('ff.intro.v1', '1')"); errs = []
        page.on("pageerror", lambda e: errs.append("PAGEERR " + str(e)))
        page.goto(BASE); page.wait_for_function("() => !!window.__FF && !!__FF.G", timeout=15000); page.wait_for_timeout(1200)
        ev = page.evaluate
        ev("() => { __FF.reset(); __FF.guest(); }"); page.wait_for_timeout(700); ev("__FF.setAnim(1)")
        ev("__FF.jump(0, 1)"); page.wait_for_timeout(800); ev("__FF.goStop()"); page.wait_for_timeout(500); page.click("text=Go!"); page.wait_for_timeout(600)
        check(ev("!!__FF.G.R && !__FF.G.R.over && !!__FF.cur()"), "a math minute is running")
        for i in range(2):
            r = ev(MEASURE, True)
            check(r["conq"] == 1 and r["solved"] == 1 and r["sawBoom"], "explosion %d: the fact was conquered (boom hold on during the burst)" % (i + 1))
            check(r["wall"] > 0.9, "explosion %d: the burst really played (%.2f s of wall time)" % (i + 1, r["wall"]))
            check(abs(r["tl2"] - r["tl0"]) < 0.05, "explosion %d: the math clock read the same before and after (%.3f s -> %.3f s, %d ms apart)" % (i + 1, r["tl0"], r["tl2"], round(abs(r["tl2"] - r["tl0"]) * 1000)))
            check(r["mid"] is not None and abs(r["mid"] - r["tl0"]) < 0.05, "explosion %d: and was frozen mid-burst (%s)" % (i + 1, r["mid"]))
            check(not r["boomLeft"] and r["next"], "explosion %d: the hold is released and the next problem is up" % (i + 1))
            page.wait_for_timeout(400)
            a = ev("__FF.timeLeft()"); page.wait_for_timeout(1000); b = ev("__FF.timeLeft()")
            check(0.9 < a - b < 1.1, "explosion %d: the clock runs again afterwards (%.2f s in 1 s)" % (i + 1, a - b))
        r = ev(MEASURE, False)
        check(r["conq"] == 0 and not r["sawBoom"], "normal answer: no explosion, no boom hold")
        check(abs((r["tl0"] - r["tl2"]) - r["wall"]) < 0.06, "normal answer: its short feedback beat still runs on the clock as before (clock moved %.2f s in %.2f s)" % (r["tl0"] - r["tl2"], r["wall"]))
        # quitting mid-burst never leaves the clock frozen
        c = ev("""async () => { const F = __FF, c0 = F.cur(), st = F.Progress.opState(c0.op); st.m[c0.id] = 2; F.G.cur.step = 2; F.solve(500);
          const on = F.holds.has('boom'); F.endRound(false, 'quit'); await new Promise(r => setTimeout(r, 1600)); return { on, left: [...F.holds] }; }""") if ev("typeof __FF.endRound") == "function" else None
        if c is not None: check(c["on"] and "boom" not in c["left"], "a round ending mid-burst clears the boom hold (%s)" % c["left"])
        check(not errs, "no page errors %s" % errs[:2]); ctx.close()
    br.close()
print("FAILED: %d" % len(fails)); sys.exit(1 if fails else 0)
