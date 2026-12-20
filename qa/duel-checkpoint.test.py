# Duel levels 41-44 save progress per level, like levels 1-40 (Joe t612u, 2026-12-18).
# python3 qa/duel-checkpoint.test.py [base_url]   iPad 1024x768, iPhone 844x390, desktop 1280x800. Guest saves only; Firebase blocked.
# 1 passing 41 saves level 42; 2-3 losing on 42/43/44 (out of lives) -> math minute -> the SAME level again, never 41;
# 4 reload after passing 41 resumes at 42, and the Stop 11 map picker offers 41 and 42 (43-44 locked);
# 5 winning 44 still runs the Part 1 ending. Plus: a loss with lives left replays the same level, picking 41 on the map plays 41,
# LEVEL WON shows 41-43, and Part 2's Castle Duel is reported (unchanged: it still starts over at 86).
import sys, os, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ffqa import skip_score_flash
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18691/index.html?debug=1"
OUT = os.environ.get("OUT", "/tmp/ffqa-duelcp/"); os.makedirs(OUT, exist_ok=True)
fails = []
def check(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)

AT = """([lv, lives]) => { const F = __FF; if (F.G.D) F.duelStop(); F.reset(); F.guest();
  Object.assign(F.J, { op: 0, stop: 11, level: lv, phase: 'arcade', lives, carry: 0, lastCarry: 0, done: false, tp: 0, best: { stop: 11, level: lv, done: false } });
  F.Progress.save(); F.duelScreen(); F.duelManual(true); F.duelFinish(); return [F.duel.lv, F.J.level]; }"""
WINLV = """() => { const F = __FF; F.G.D.p = F.duelCfgFor(F.G.D.lv).FWD_WIN - 1; F.G.D.run = []; F.solve(500); F.duelFinish(); return F.G.D ? [F.G.D.lv, F.G.D.phase] : null; }"""
FALL = """() => { const F = __FF; for (let i = 0; i < 3; i++) { F.wrong(2500); F.duelFinish(); } F.duelFinish(); return F.G.D ? [F.G.D.lv, F.G.D.p] : null; }"""
STATE = "() => { const J = __FF.J; return { stop: J.stop, level: J.level, phase: J.phase, lives: J.lives, done: !!J.done, best: J.best, won: __FF.levelWon(J.best) }; }"

with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    for vname, w, h, touch in [("ipad", 1024, 768, True), ("iphone", 844, 390, True), ("desktop", 1280, 800, False)]:
        print("== " + vname)
        ctx = br.new_context(viewport={"width": w, "height": h}, has_touch=touch, is_mobile=touch, device_scale_factor=1)
        ctx.route("**/*", lambda r: r.abort() if any(k in r.request.url for k in ["firebase", "googleapis", "gstatic"]) else r.continue_())
        page = ctx.new_page(); page.add_init_script("localStorage.setItem('ff.intro.v1', '1')"); errs = []
        page.on("pageerror", lambda e: errs.append("PAGEERR " + str(e)))
        def load():
            page.goto(BASE); page.wait_for_function("() => !!window.__FF && !!__FF.G", timeout=15000); page.wait_for_timeout(1000)
        load(); ev = page.evaluate
        def shot(n): page.screenshot(path=OUT + vname + "-" + n + ".png")
        def math_minute_then_duel():
            page.click('[data-act="stop"]'); page.wait_for_timeout(300)
            card = page.inner_text("#overlay-root")
            if page.locator('[data-act="go"]').count(): page.click('[data-act="go"]')
            page.wait_for_timeout(300)
            for i in range(40):
                if ev("!__FF.G.R || __FF.G.R.over"): break
                for k in range(60):
                    if ev("!__FF.G.busy"): break
                    page.wait_for_timeout(50)
                ev("__FF.solve(1000)")
            try: page.wait_for_selector('#overlay-root [data-act="arcade"]', timeout=10000)
            except Exception: pass
            wb = page.locator('#overlay-root button.primary').first
            btn = wb.inner_text() if wb.count() else ""
            wb.click(); page.wait_for_timeout(300); ev("__FF.duelManual(true); __FF.duelFinish()")
            return card, btn
        def lose_all(lv):
            n = ev("__FF.J.lives")
            for i in range(n):
                ev(FALL)
                if ev("__FF.G.overlay") == "duelout": break
            return page.inner_text("#overlay-root") if ev("__FF.G.overlay") == "duelout" else ""

        # 1. passing 41 advances and saves 42
        st = ev(AT, [1, 3]); check(st == [1, 1], "start the duel at level 41 (%s)" % st)
        r = ev(WINLV); s = ev(STATE)
        check(r and r[0] == 2, "passing 41 opens level 42 (%s)" % r)
        check(s["level"] == 2 and s["best"]["stop"] == 11 and s["best"]["level"] == 2, "passing 41 saves progress at level 42 (journey level %s, best %s)" % (s["level"], s["best"]))
        check(s["won"] == 41, "LEVEL WON shows 41 once 41 is passed (%s)" % s["won"])
        # pass 42 -> 43 saved, 43 -> 44 saved
        ev(WINLV); s = ev(STATE); check(ev("__FF.duel.lv") == 3 and s["level"] == 3 and s["won"] == 42, "passing 42 opens and saves level 43 (level %s, LEVEL WON %s)" % (s["level"], s["won"]))
        ev(WINLV); s = ev(STATE); check(ev("__FF.duel.lv") == 4 and s["level"] == 4 and s["won"] == 43, "passing 43 opens and saves level 44 (level %s, LEVEL WON %s)" % (s["level"], s["won"]))

        # 2-3. lose on 42 / 43 / 44 -> same level again
        for lv, no in [(2, 42), (3, 43), (4, 44)]:
            ev(AT, [lv, 2])
            # a fall with a life left replays the same level
            ev(FALL); d = ev("[__FF.duel.lv, __FF.duel.phase, __FF.J.lives]")
            check(d == [lv, "fight", 1], "%d: a fall with a life left replays level %d (%s)" % (no, no, d))
            txt = lose_all(lv); s = ev(STATE); shot("out-of-lives-%d" % no)
            check("Out of lives" in txt and s["phase"] == "math" and s["level"] == lv, "%d: out of lives on level %d -> math minute, saved level stays %d (%s)" % (no, no, no, s["level"]))
            check(("Level %d" % no) in txt and "Level 41" not in txt.replace("Level %d" % no, "") and "starts over" not in txt, "%d: the Out of lives card names level %d, not 41 (%r)" % (no, no, txt.replace("\n", " | ")))
            card, btn = math_minute_then_duel()
            d = ev("__FF.duel ? [__FF.duel.lv, __FF.duel.phase, __FF.J.lives] : null")
            check(d and d[0] == lv and d[2] > 0, "%d: after the math minute the duel restarts on level %d with new lives (%s; button %r)" % (no, no, d, btn))
            check(("Level %d" % no) in btn, "%d: the math-minute card's button says 'To Level %d' (%r)" % (no, no, btn))

        # 4. reload after passing 41 resumes at 42; Stop 11 picker
        ev(AT, [1, 3]); ev(WINLV)
        page.reload(); page.wait_for_function("() => !!window.__FF && !!__FF.G", timeout=15000); page.wait_for_timeout(1200)
        for sel in ['[data-act="continue"]', 'button:has-text("Continue")']:
            if page.locator(sel).count() and page.locator(sel).first.is_visible():
                page.locator(sel).first.click(); page.wait_for_timeout(600); break
        if ev("__FF.G.screen") != "map":
            ev("() => { if (!__FF.Progress.cur) __FF.guest(); __FF.mapScreen(); }"); page.wait_for_timeout(500)
        s = ev(STATE)
        check(s["stop"] == 11 and s["level"] == 2, "reload after passing 41: the save is still at level 42 (%s)" % s)
        mt = page.inner_text(".cscreen.map")
        check("Level 42" in mt, "reload: the map shows Level 42 (%r)" % mt.replace("\n", " | ")[-160:])
        shot("reload-map-42")
        page.locator('.mapsvg .stop[data-stop="11"]').click(); page.wait_for_timeout(400)
        rows = ev("""() => [...document.querySelectorAll('.lvpick .lvrow')].map(b => [b.querySelector('b').textContent, b.disabled, b.className.replace('lvrow', '').trim()])""")
        shot("picker-stop11")
        check(len(rows) == 4 and not rows[0][1] and not rows[1][1] and rows[2][1] and rows[3][1], "Stop 11 picker: 41 and 42 can be picked, 43 and 44 are locked (%s)" % rows)
        # pick 42 -> math minute (no lives) -> duel on 42
        page.locator('.lvpick .lvrow[data-level="2"]').click(); page.wait_for_timeout(500)
        if ev("__FF.G.overlay") == "start":
            page.click('[data-act="go"]'); page.wait_for_timeout(300)
            for i in range(40):
                if ev("!__FF.G.R || __FF.G.R.over"): break
                for k in range(60):
                    if ev("!__FF.G.busy"): break
                    page.wait_for_timeout(50)
                ev("__FF.solve(1000)")
            page.wait_for_timeout(900)
            if page.locator('[data-act="arcade"]').count(): page.click('[data-act="arcade"]'); page.wait_for_timeout(300)
        d = ev("__FF.duel ? __FF.duel.lv : null")
        check(d == 2, "picking 42 on the map plays level 42 (%s)" % d)
        ev("() => __FF.mapScreen()"); page.wait_for_timeout(400)
        page.locator('.mapsvg .stop[data-stop="11"]').click(); page.wait_for_timeout(400)
        page.locator('.lvpick .lvrow[data-level="1"]').click(); page.wait_for_timeout(500)
        if ev("__FF.G.overlay") == "start":
            page.click('[data-act="go"]'); page.wait_for_timeout(300)
            for i in range(40):
                if ev("!__FF.G.R || __FF.G.R.over"): break
                for k in range(60):
                    if ev("!__FF.G.busy"): break
                    page.wait_for_timeout(50)
                ev("__FF.solve(1000)")
            page.wait_for_timeout(900)
            if page.locator('[data-act="arcade"]').count(): page.click('[data-act="arcade"]'); page.wait_for_timeout(300)
        d = ev("__FF.duel ? [__FF.duel.lv, __FF.J.level] : null"); s = ev(STATE)
        check(d == [1, 1], "picking 41 on the map (a replay) plays level 41 (%s)" % d)
        check(s["best"]["level"] == 2 and s["won"] == 41, "replaying 41 never lowers the furthest spot (best %s, LEVEL WON %s)" % (s["best"], s["won"]))

        # 5. winning 44 -> Part 1 ending
        ev(AT, [4, 3]); ev(WINLV); page.wait_for_timeout(300)
        ev("__FF.duelFinish()")
        try: page.wait_for_function("!!__FF.msn", timeout=12000)
        except Exception: pass
        try: page.wait_for_function("__FF.msn && __FF.msn.ready", timeout=12000); page.click('[data-act="msn-go"]')
        except Exception: pass
        page.wait_for_timeout(800)
        check(ev("__FF.G.screen") == "intro" and ev("__FF.intro && __FF.intro.kind") == "ending", "winning 44 goes to Mission Accomplished and the mom ending (%s)" % ev("[__FF.G.screen, __FF.intro && __FF.intro.kind]"))
        shot("win-44-ending")
        page.click(".iskip"); page.wait_for_function("__FF.intro && __FF.intro.phase === 'theend'", timeout=8000)
        page.click(".iproceed"); page.wait_for_timeout(500); skip_score_flash(page); page.wait_for_timeout(500)
        s = ev(STATE)
        check(s["done"] and s["won"] == 44, "after the ending: quest complete, LEVEL WON 44 (%s)" % s)

        # Part 2 Castle Duel: unchanged
        ev("""() => { __FF.duelStop && __FF.duelStop(); __FF.reset(); __FF.guest(); const j = __FF.Progress.cur.journey; Object.assign(j, { done: true, stop: 11, level: 4, op: 0 }); j.best = { stop: 11, level: 4, done: true }; __FF.Progress.save(); }""")
        ev("() => { __FF.p2.p2Enter(); Object.assign(__FF.p2.p2J(), { stop: 11, level: 1, phase: 'arcade', lives: 1, done: false, bike: true }); __FF.Progress.save(); __FF.p2.duelScreen({ lv: 2 }); __FF.duelManual(true); __FF.duelFinish(); }")
        ev(FALL); page.wait_for_timeout(1500)
        t2 = page.inner_text("#overlay-root") if ev("__FF.G.overlay") == "duelout" else ""
        p2lv = ev("__FF.p2.p2J().level")
        check("starts over at Level +41" in t2 and p2lv == 1, "Part 2 Castle Duel unchanged: out of lives on 87 -> starts over at Level +41 (level %s; %r)" % (p2lv, t2.replace("\n", " | ")[:150]))
        check(not errs, "no page errors (%s)" % errs[:3])
        ctx.close()
    br.close()
print("\n%d failure(s)" % len(fails))
for f in fails: print("  - " + f)
sys.exit(1 if fails else 0)
