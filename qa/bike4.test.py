# Bike Hill, four hills with hill physics (Joe t548u, t553u, t554u): python3 qa/bike4.test.py [base_url]   (guest only; no account, no cloud writes)
# iPad landscape 1024x768, iPhone landscape 844x390, desktop 1280x800. The climb goes RIGHT TO LEFT (west): start bottom right, flat top at the left,
# he pedals off the left edge; each hill steeper and rolling back faster (hill 1 slowly); the scene is taller; no seconds on screen; the problem board never
# covers Rex; rolling back past the line = runaway (speeding up, pedals backward) off the RIGHT edge, then back onto the PREVIOUS hill from its LEFT side,
# just below the flat top, still rolling back (hill 1 starts over); hill 4 top = Grandpa's house + "You made it! Click to start Part 2!" -> p2GoTitle,
# Bike Hill saved (p2Unlocked), teacher panel Hill 1-4 and the Arcade Test Bike button, zero console errors.
import sys, os, time, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:39143/index.html?debug=1"
OUT = os.environ.get("OUT", "/tmp/ff-bike4-qa/"); SHOTS = os.environ.get("SHOTS", "")
os.makedirs(OUT, exist_ok=True)
fails = []
def check(cond, msg):
    print(("  ok  " if cond else "  FAIL ") + msg)
    if not cond: fails.append(msg)
UNLOCK = "() => { __FF.reset(); __FF.guest(); const j = __FF.Progress.cur.journey; Object.assign(j, { done: true, stop: 11, level: 4, op: 0 }); j.best = { stop: 11, level: 4, done: true }; __FF.Progress.save(); }"
with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    for name, w, h in [("ipad-land", 1024, 768), ("iphone-land", 844, 390), ("desktop", 1280, 800)]:
        print("== " + name)
        TOUCH = name != "desktop"
        ctx = br.new_context(viewport={"width": w, "height": h}, has_touch=TOUCH, is_mobile=TOUCH)
        ctx.route("**/*", lambda r: r.abort() if ("firebase" in r.request.url or "googleapis" in r.request.url or "gstatic" in r.request.url) else r.continue_())
        page = ctx.new_page(); page.add_init_script("localStorage.setItem('ff.intro.v1', '1')"); errs = []
        page.on("pageerror", lambda e: errs.append("PAGEERR " + str(e)))
        page.on("console", lambda m: errs.append(m.text) if m.type == "error" and "firebase" not in m.text.lower() and "ERR_FAILED" not in m.text else None)
        page.goto(BASE); page.wait_for_function("() => !!window.__FF && !!__FF.p2", timeout=15000); page.wait_for_timeout(600)
        ev = page.evaluate
        def until(js, ms=15000):
            t = time.time()
            while time.time() - t < ms / 1000:
                try:
                    if ev(js): return True
                except Exception: pass
                page.wait_for_timeout(60)
            return False
        def shot(fn):
            page.screenshot(path=OUT + name + "-" + fn)
            if SHOTS and name == "ipad-land": page.screenshot(path=SHOTS + fn)
        D = "__FF.p2.D"
        READY = "(() => { const D = __FF.G.D; return !!(D && D.bk && D.phase === 'fight' && !__FF.G.busy && __FF.cur()); })()"
        def overlap():
            return ev("""(() => { const D = __FF.G.D, k = D && D.bk, pl = document.getElementById('plaque'), cv = document.getElementById('duelcv'); if (!k || !pl || !cv || pl.classList.contains('noq') || (pl.style.opacity !== '' && +pl.style.opacity < 0.5)) return false;
              const c = cv.getBoundingClientRect(), p = pl.getBoundingClientRect(), L = __FF.p2.bkL, s = c.width / L.CW, T = __FF.p2.p2BkPath(k.scr), y = __FF.p2.p2BkY(T, k.x);
              const rx = c.left + (224 + L.E - k.x) * s, ry = c.top + (y + L.OY) * s, r = { l: rx - 12 * s, r: rx + 12 * s, t: ry - 26 * s, b: ry + 2 * s };
              const m = 3 * s; return !(r.r < p.left + m || r.l > p.right - m || r.b < p.top + m || r.t > p.bottom - m); })()   // (a few px of graze for a frame or two at the steepest middle is fine)""")
        bad_overlap = []; bad_hud = []
        def fill_check(when):   # Joe t576u: the bike scene fills the whole play panel edge to edge (no inset box), the message + progress bar sit on its grass
            f = ev("""(() => { const c = document.getElementById('duelcv').getBoundingClientRect(), w = document.getElementById('work').getBoundingClientRect(), L = __FF.p2.bkL,
              m = document.getElementById('msg').getBoundingClientRect(), q = document.getElementById('conq').getBoundingClientRect(), T = __FF.p2.p2BkPath(1);
              const roadBottom = c.top + (__FF.p2.p2BkY(T, 0) + L.OY) * c.width / L.CW;
              return { d: [c.left - w.left, c.top - w.top, w.right - c.right, w.bottom - c.bottom].map(v => Math.round(v)), L, q: [q.top, q.bottom, w.bottom], roadBottom, msgTop: Math.min(m.height ? m.top : 1e9, q.top) }; })()""")
            check(all(abs(v) <= 2 for v in f["d"]), "%s: the bike scene fills the play panel edge to edge (gaps %s, layout %s)" % (when, f["d"], f["L"]))
            check(f["q"][1] <= f["q"][2] + 1, "%s: the progress bar is on screen (%s)" % (when, f["q"]))
            check(f["roadBottom"] <= f["msgTop"] + 2, "%s: the road at the bottom right is above the message and progress bar (%s / %s)" % (when, round(f["roadBottom"]), round(f["msgTop"])))
        def hud_overlap():   # the problem board must sit fully below the header strip (BIKE HILL n/4 + the hill meter)
            return ev("(() => { const pl = document.getElementById('plaque'), cv = document.getElementById('duelcv'); if (!pl || !cv || pl.classList.contains('noq')) return false; const c = cv.getBoundingClientRect(), p = pl.getBoundingClientRect(); return p.top < c.top + 10 * c.width / __FF.p2.bkL.CW + 1; })()")
        def bk(): return ev("(() => { const k = __FF.G.D && __FF.G.D.bk; return k && { scr: k.scr, x: k.x, v: k.v, phase: __FF.G.D.phase }; })()")
        def climb(n, ms=900, stop="false"):
            for _ in range(n):
                if ev(stop): return True
                if until(READY + " || (" + stop + ")", 9000):
                    if ev(stop): return True
                    ev("__FF.solve(%d)" % ms)
                    if overlap(): bad_overlap.append(bk())
                    if hud_overlap(): bad_hud.append(bk())
                    page.wait_for_timeout(150)
                    if overlap(): bad_overlap.append(bk())
                page.wait_for_timeout(40)
            return ev(stop)
        ev(UNLOCK)

        print("-- shape: taller scene, full-width slopes, steeper each hill, rolls back faster each hill")
        shp = ev("""(() => { const out = []; for (let i = 0; i < 4; i++) { const S = __FF.p2.P2_BK_SCR[i], T = __FF.p2.p2BkPath(i + 1); let lo = 999, hi = -1;
          for (let x = 0; x < 224; x++) { const sf = T.sf[x + 64]; if (sf > 0.3) { lo = Math.min(lo, x); hi = Math.max(hi, x); } } out.push({ k: T.k, span: hi - lo, g: S.g, push: S.push, flat: S.flat, rise: S.rise }); } return out; })()""")
        check(all(shp[i]["k"] < shp[i + 1]["k"] for i in range(3)) and shp[3]["k"] > 0.6, "each hill steeper than the last; hill 4 steep (slopes %s)" % [round(v["k"], 2) for v in shp])
        check(all(shp[i]["g"] < shp[i + 1]["g"] for i in range(3)) and shp[0]["g"] > 0, "hill 1 rolls back slowly, each later hill clearly faster (g %s)" % [v["g"] for v in shp])
        check(all(v["span"] >= 100 for v in shp), "every slope runs most of the screen width (steep spans %s px of 224)" % [v["span"] for v in shp])
        check(ev("__FF.p2.P2_BIKE_H") >= 140, "the bike scene is taller than the duel scene")
        # Joe t582u "way too easy": hill 1 25% harder, 2 50%, 3 75%, 4 100% (stronger pull back, smaller push per answer than 5aa85e4)
        old = [(0.0008, 0.52), (0.002, 0.66), (0.0032, 0.82), (0.005, 1.02)]
        check(all(shp[i]["g"] > old[i][0] and shp[i]["push"] / shp[i]["g"] < old[i][1] / old[i][0] * 0.8 for i in range(4)), "every hill is harder than before: more pull back for each push (g %s, push %s)" % ([v["g"] for v in shp], [v["push"] for v in shp]))
        check(ev("__FF.p2.P2_BK_SCR[0].arrow === true"), "the first sign has the painted arrow")
        ev("__FF.p2.p2BikeStart(true, 1)"); until("!!__FF.G.D && !!__FF.G.D.bk")
        cvr = ev("(() => { const c = document.getElementById('duelcv'); return [c.width, c.height, c.getBoundingClientRect().width, c.getBoundingClientRect().height, innerWidth, innerHeight]; })()")
        fill_check("hill 1 start")
        ev("__FF.duelStop()")

        print("-- hill 1: pushes are smooth, only a slow roll back")
        ev("__FF.p2.p2BikeStart(true, 1)")
        check(until("!!__FF.G.D && !!__FF.G.D.bike && !!__FF.G.D.bk"), "Bike Hill starts (test run)")
        check(until(READY, 9000), "hill 1: first problem")
        b0 = bk(); check(b0["scr"] == 1 and abs(b0["x"] - 44) < 0.01, "starts on hill 1 at the bottom right (%s)" % b0)
        page.wait_for_timeout(1200); h1b = b0["x"] - bk()["x"]; check(0 < h1b < 5, "hill 1: rolls back, but only slowly while waiting (%.2f px in 1.2 s)" % h1b)
        check(not __import__("re").search(r"\d\s?s\b", ev("document.getElementById('msg').textContent")), "no seconds shown in the message (%s)" % ev("document.getElementById('msg').textContent"))
        x0 = bk()["x"]; ev("__FF.solve(900)"); page.wait_for_timeout(90); x1 = bk()["x"]; page.wait_for_timeout(700); x2 = bk()["x"]
        check(x0 < x1 < x2 and x1 - x0 < (x2 - x0) * 0.6, "a right answer is a push that eases in (%.1f -> %.1f -> %.1f)" % (x0, x1, x2))
        print("-- hill 1: rolling off the left edge starts hill 1 over")
        until(READY, 4000); ev("(() => { const k = __FF.G.D.bk; k.x = 22; k.v = -0.8; k.q = []; })()")
        check(until("__FF.G.D.phase === 'lose'", 6000), "hill 1: rolled back past the line (runaway)")
        check(until("__FF.G.D.bk.x < -20", 4000), "hill 1: he rolls off the RIGHT edge"); ev("__FF.hold('pause', false)")
        check(until(READY, 12000) and bk()["scr"] == 1 and abs(bk()["x"] - 44) < 3, "hill 1 starts over from the bottom (%s)" % bk())
        climb(3); page.wait_for_timeout(300); shot("bike8-s1.png")
        check(climb(30, stop="__FF.G.D && __FF.G.D.phase === 'scrwin'"), "hill 1 won at the flat")
        until("__FF.G.D.bk.x > __FF.p2.P2_BK_SCR[0].flat + 14", 3000); ev("__FF.hold('pause', true)"); shot("bike8-s1-top.png"); fill_check("hill 1 flat top"); ev("__FF.hold('pause', false)")
        check(until("__FF.G.D.bk.x > 200", 5000), "he pedals off to the right by himself")
        check(until("__FF.G.D.bk.scr === 2 && __FF.G.D.phase === 'enter'", 6000), "hill 2 opens")
        check(until(READY, 9000) and abs(bk()["x"] - 44) < 3, "hill 2 starts at the bottom-left")

        print("-- hill 2: rolls back faster than hill 1 while waiting")
        a = bk()["x"]; page.wait_for_timeout(1200); bb = bk()
        check(bb["x"] < a - 1 and bb["v"] < 0 and (a - bb["x"]) > h1b, "hill 2: the bike rolls back while you think, faster than hill 1 (%.1f -> %.1f px vs %.1f, v %.3f)" % (a, bb["x"], h1b, bb["v"]))
        climb(4); page.wait_for_timeout(250); shot("bike8-s2.png")
        print("-- hill 3")
        ev("__FF.duelStop(); __FF.p2.p2BikeStart(true, 3)"); check(until(READY, 9000) and bk()["scr"] == 3, "teacher/test start on hill 3")
        a = bk()["x"]; page.wait_for_timeout(1000); r3 = a - bk()["x"]
        climb(5); page.wait_for_timeout(250); shot("bike8-s3.png")
        print("-- hill 4: roll off the left edge -> back onto hill 3 from its right side")
        ev("__FF.duelStop(); __FF.p2.p2BikeStart(true, 4)"); check(until(READY, 9000) and bk()["scr"] == 4, "hill 4")
        a = bk()["x"]; page.wait_for_timeout(1000); r4 = a - bk()["x"]
        check(r4 > r3 > 0, "hill 4 rolls back faster than hill 3 (%.1f vs %.1f px in 1 s)" % (r4, r3))
        if until(READY, 4000): ev("__FF.wrong(500)")
        check(until("__FF.G.D.phase === 'lose'", 14000), "waiting / wrong answers: past the line he lets go (runaway)")
        check(ev("document.getElementById('msg').textContent.trim()") == "", "no roll-back explanation in the message box (Joe t571u): '%s'" % ev("document.getElementById('msg').textContent"))
        fx = []; t0 = time.time(); shot_done = False
        while time.time() - t0 < 4 and ev("__FF.G.D.phase") == "lose":
            kk = bk(); fx.append((kk["x"], kk["v"]))
            if kk["x"] < 6 and not shot_done:
                ev("__FF.hold('pause', true)"); shot("bike8-falling.png"); ev("__FF.hold('pause', false)"); shot_done = True
            page.wait_for_timeout(30)
        sp = [abs(v) for _, v in fx if v is not None]
        check(len(sp) > 3 and sp[-1] > sp[0] * 2 and max(sp) > 2.5, "the roll back speeds up fast (|v| %.2f -> %.2f)" % (sp[0], sp[-1]))
        check(ev("__FF.G.D.bk.ped") is not None and ev("(() => { const k = __FF.G.D.bk; return k.v < 0; })()"), "pedals spin backward (rolling backward)")
        check(until("__FF.G.D.phase === 'reenter'", 8000), "the previous hill appears")
        until("__FF.G.D.bk.scr === 3 && __FF.G.D.bk.x < 215", 3000); ev("__FF.hold('pause', true)"); shot("bike8-rollback.png"); fill_check("roll-back"); b3 = bk(); ev("__FF.hold('pause', false)")
        check(b3["scr"] == 3 and b3["x"] > 150 and b3["v"] < 0, "back on hill 3, coming in from the LEFT side with momentum, rolling backward (%s)" % b3)
        flat3 = ev("__FF.p2.P2_BK_SCR[2].flat")
        check(until(READY, 6000), "hill 3: problems again")
        b3 = bk(); check(b3["scr"] == 3 and flat3 - 30 < b3["x"] < flat3 and b3["v"] < 0, "just below hill 3's flat top, still rolling back (%s, flat %s)" % (b3, flat3))
        check(ev("document.getElementById('h-lvname').textContent").startswith("Bike Hill"), "header still Bike Hill")
        check(climb(40, ms=700, stop="__FF.G.D && __FF.G.D.phase === 'scrwin'"), "climbs back up to hill 3's flat and wins it again")
        check(until("__FF.G.D.bk.scr === 4", 8000) and until(READY, 9000) and abs(bk()["x"] - 44) < 3, "then on to hill 4 from the bottom right")
        climb(6, ms=700); page.wait_for_timeout(200); shot("bike8-s4-mid.png"); fill_check("hill 4 mid-climb")
        check(climb(60, ms=700, stop="__FF.G.D && (__FF.G.D.phase === 'win' || __FF.G.D.phase === 'done')"), "hill 4: reached the top")
        check(until("__FF.G.D && __FF.G.D.phase === 'done' && !!document.querySelector('[data-act=p2-bike-go]')", 8000), "top: the end card")
        page.wait_for_timeout(400)
        if name == "ipad-land" and SHOTS:
            ev("document.querySelector('#overlay-root').style.visibility = 'hidden'"); page.screenshot(path=SHOTS + "bike8-s4.png"); ev("document.querySelector('#overlay-root').style.visibility = ''")
        else:
            ev("document.querySelector('#overlay-root').style.visibility = 'hidden'"); shot("bike8-s4.png"); ev("document.querySelector('#overlay-root').style.visibility = ''")
        card = ev("document.querySelector('#overlay-root .card').innerText")
        check("You made it!" in card and "Click to start Part 2!" in card, "says 'You made it! Click to start Part 2!' (%s)" % card.replace("\n", " | "))
        shot("bike8-win.png")
        o = ev("[document.documentElement.scrollWidth, document.documentElement.scrollHeight, innerWidth, innerHeight]"); check(o[0] <= o[2] and o[1] <= o[3], "no overflow (%s)" % o)
        page.click("[data-act=p2-bike-go]")
        check(until("!!document.getElementById('p2title')", 6000), "the click goes to the Part 2 title (Reginald)")
        ev("(() => { const s = document.querySelector('[data-act=p2-title-skip]'); if (s) s.click(); })()"); page.wait_for_timeout(600); ev("(() => { for (let i = 0; i < 20 && __FF.p2.cine; i++) __FF.p2.p2CineFinish(); })()"); page.wait_for_timeout(500)
        check(ev("!__FF.p2.p2J().bike"), "a test run saves nothing")

        check(not bad_overlap, "the problem board never covered Rex (%s hits: %s)" % (len(bad_overlap), bad_overlap[:6]))
        check(not bad_hud, "the problem board never covers the header or the hill meter (%s)" % bad_hud[:3])
        print("-- real climb saves Bike Hill")
        ev(UNLOCK); ev("__FF.p2.mapScreen && __FF.p2.mapScreen()"); page.wait_for_timeout(300)
        ev("__FF.p2.p2BikeStart(false, 4)")
        check(climb(60, ms=600, stop="__FF.G.D && (__FF.G.D.phase === 'win' || __FF.G.D.phase === 'done')"), "real run: hill 4 top")
        check(until("!!document.querySelector('[data-act=p2-bike-go]')", 8000), "real run: end card")
        check(ev("__FF.p2.p2J().bike") is True and ev("__FF.p2.p2Unlocked()") is True, "Bike Hill saved; p2Unlocked() true")
        page.click("[data-act=p2-bike-go]")
        check(until("!!document.getElementById('p2title')", 6000), "real run: click -> the Part 2 title")
        ev("(() => { const s = document.querySelector('[data-act=p2-title-skip]'); if (s) s.click(); })()"); page.wait_for_timeout(600); ev("(() => { for (let i = 0; i < 20 && __FF.p2.cine; i++) __FF.p2.p2CineFinish(); })()"); page.wait_for_timeout(900)

        print("-- teacher tools")
        page.wait_for_timeout(2500); ev("__FF.p2.teacherPanel()"); until("!!document.querySelector('.p2tp')", 4000); page.wait_for_timeout(300); ev("document.querySelector(\".p2tp [data-act=p2-tpstop][data-stop='0']\").click()"); page.wait_for_timeout(300)
        check(ev("document.querySelectorAll('.p2tp [data-act=p2-tplevel]').length") == 4, "teacher panel: Bike has Hill 1-4")
        ev("document.querySelector(\".p2tp [data-act=p2-tplevel][data-level='3']\").click()"); page.wait_for_timeout(300); ev("document.querySelector('.p2tp [data-act=p2-tp-play]').click()")
        check(until("!!__FF.G.D && !!__FF.G.D.bk && __FF.G.D.bk.scr === 3", 8000), "teacher: Play Bike Hill hill 3")
        ev("__FF.duelStop()"); ev("__FF.p2.arcTestMenu()"); page.wait_for_timeout(300)
        ev("document.querySelector(\"[data-act=p2-arctest][data-stop='0']\").click()")
        check(until("!!__FF.G.D && !!__FF.G.D.bk && __FF.G.D.bk.scr === 1", 8000), "Arcade Test: Bike button starts hill 1")
        ev("__FF.duelStop()")
        check(not errs, "no console errors (%s)" % errs[:3])
        ctx.close()
    br.close()
print("\nFAILS: %d" % len(fails)); [print("  - " + f) for f in fails]
sys.exit(1 if fails else 0)
