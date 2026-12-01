# Countdown ticks: python3 qa/countdown.test.py [base_url]
# From 10 s left to 6 s: one tick per second (10, 9, 8, 7, 6). From 5 s to 0.5 s: two per second (5, 4.5, ... 0.5). Nothing else, nothing at 0.
# Checked for the math minute (real clock, tick spacing) and for the Crossing arcade timers (exact remaining time at every tick).
import sys, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18601/"
fails = []
def check(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    page = br.new_page(viewport={"width": 1280, "height": 800}); errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.add_init_script("localStorage.setItem('ff.intro.v1', '1')")
    page.goto(BASE); page.wait_for_timeout(900); ev = page.evaluate
    ev("__FF.reset(); __FF.guest(); __FF.setAnim(0)")
    print("== beat function")
    beats = ev("(() => { const o = []; let last = null; for (let t = 11; t > 0; t -= 0.01) { const b = __FF.mathClockBeat(t); if (b != null && b !== last) o.push([+t.toFixed(2), b]); last = b; } return o; })()")
    check(len(beats) == 15 and sum(1 for b in beats if b[1][0] == "s") == 5 and sum(1 for b in beats if b[1][0] == "h") == 10, "5 single ticks + 10 double ticks (%d)" % len(beats))
    check([round(b[0]) for b in beats[:5]] == [10, 9, 8, 7, 6] and [b[0] for b in beats[5:]] == [5.0, 4.5, 4.0, 3.5, 3.0, 2.5, 2.0, 1.5, 1.0, 0.5] or all(abs(a[0] - e) < 0.02 for a, e in zip(beats[5:], [5, 4.5, 4, 3.5, 3, 2.5, 2, 1.5, 1, 0.5])), "ticks sit at 10..6 then 5, 4.5 ... 0.5 (%s)" % [b[0] for b in beats])
    print("== math minute, real clock")
    ev("__FF.jump(0, 1)"); page.wait_for_timeout(800); ev("__FF.goStop()"); page.wait_for_timeout(500); page.click("text=Go!"); page.wait_for_timeout(600)
    ev("__FF.G.R.t0 -= (60 - 12.0) * 1000")
    ev("window.__tk = []; window.__last = __FF.mathClockTicks; window.__iv = setInterval(() => { const n = __FF.mathClockTicks; if (n !== window.__last) { window.__tk.push(performance.now()); (window.__tl2 = window.__tl2 || []).push(+__FF.timeLeft().toFixed(3)); window.__last = n; } }, 10)")
    page.wait_for_timeout(12500)
    tk = ev("window.__tk"); gaps = [round((tk[i + 1] - tk[i]) / 1000, 2) for i in range(len(tk) - 1)]
    check(len(tk) == 15, "math minute plays exactly 15 ticks (%d)" % len(tk))
    tl = ev("window.__tl2"); want = [10, 9, 8, 7, 6, 5, 4.5, 4, 3.5, 3, 2.5, 2, 1.5, 1, 0.5]
    check(len(tl) == 15 and all(abs(a - e) < 0.06 for a, e in zip(tl, want)), "each tick lands within 60 ms of its beat (time left at each tick: %s)" % tl)
    check(all(0.8 <= g <= 1.2 for g in gaps[1:4]) and all(0.4 <= g <= 0.62 for g in gaps[5:]), "spacing: ~1 s between the single ticks, ~0.5 s between the last ten (%s)" % gaps)
    ev("clearInterval(window.__iv)")

    print("== the math clock is one constant clock (60 s of wall time = 60 s of game clock across many question changes)")
    page2 = br.new_page(viewport={"width": 1280, "height": 800}); page2.on("pageerror", lambda e: errs.append(str(e)))
    page2.add_init_script("localStorage.setItem('ff.intro.v1', '1')"); page2.goto(BASE); page2.wait_for_timeout(900); ev2 = page2.evaluate
    ev2("__FF.reset(); __FF.guest()")   # animations stay ON: the answer feedback / fact-explode holds are what used to freeze the clock
    ev2("__FF.jump(0, 1)"); page2.wait_for_timeout(600); ev2("__FF.goStop()"); page2.wait_for_timeout(500); page2.click("text=Go!"); page2.wait_for_timeout(300)
    ev2("""(() => { window.__w0 = performance.now(); window.__q = 0; window.__tk = 0; window.__tl = __FF.timeLeft(); window.__w0 = performance.now(); window.__tl0 = __FF.timeLeft();
      window.__iv = setInterval(() => { const R = __FF.G.R; if (R && R.over && !window.__end) window.__end = performance.now(); if (R && !R.over && __FF.G.cur && !__FF.G.busy && !__FF.G.overlay && window.__q < 19 && performance.now() - window.__w0 > (window.__q + 1) * 2900) { __FF.solve(window.__q % 2 ? 500 : 1500); window.__q++; } }, 25); })()""")
    for k in range(1, 12):
        page2.wait_for_timeout(5000)
        w = ev2("(performance.now() - window.__w0) / 1000"); left = ev2("__FF.timeLeft()")
        if ev2("__FF.G.R && !__FF.G.R.over"):
            check(abs(left - (ev2("window.__tl0") - w)) < 0.2, "at %.1f s of wall time the game clock reads %.2f s (expected %.2f, %d question changes)" % (w, left, ev2("window.__tl0") - w, ev2("window.__q")))
        else: break
    page2.wait_for_timeout(9000)
    end = ev2("window.__end ? (window.__end - window.__w0) / 1000 : -1")
    check(abs(end - ev2("window.__tl0")) < 0.6, "the round ended at %.2f s of wall time (the clock started at %.2f s)" % (end, ev2("window.__tl0")))
    check(ev2("window.__q") >= 18, "many question changes happened (%d)" % ev2("window.__q"))
    check(ev2("__FF.mathClockTicks") == 15 or ev2("__FF.mathClockTicks") == 0, "the tick schedule stayed in step (%d ticks)" % ev2("__FF.mathClockTicks"))
    ev2("clearInterval(window.__iv)"); page2.close()
    print("== crossing arcade timer (exact remaining time)")
    for lv, nm in [(1, "Port Town Street"), (4, "The Black Factor")]:
        ev("(lv) => { __FF.jump(0, 1); const J = __FF.J; J.phase = 'arcade'; J.lives = 9; J.level = lv; __FF.arcadeScreen(true); }", lv); page.wait_for_timeout(1500)
        r = ev("""(() => { const a = __FF.arc; a.holdTraffic(true); a.resetTicks(); a.setTime(10.5); const out = []; let n = 0;
          for (let i = 0; i < 700 && a.S.mode === 'play'; i++) { a.steps(1); if (a.ticks() !== n) { n = a.ticks(); out.push(+a.timeLeft().toFixed(3)); } }
          return { out, mode: a.S.mode, left: a.timeLeft() }; })()""")
        o = r["out"]; want = [10, 9, 8, 7, 6, 5, 4.5, 4, 3.5, 3, 2.5, 2, 1.5, 1, 0.5]
        check(len(o) == 15 and all(abs(a - e) < 0.03 for a, e in zip(o, want)), "%s: 5 single ticks then 10 double ticks at the right remaining time (%s)" % (nm, o))
    check(not errs, "no page errors %s" % errs[:2]); br.close()
print("FAILED: %d" % len(fails)); sys.exit(1 if fails else 0)
