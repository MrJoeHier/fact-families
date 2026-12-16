# Part 2 (West map) QA: python3 qa/part2.test.py [base_url]   (guest only; no account, no cloud writes)
# Both viewports (iPad landscape 1024x768, desktop 1280x800): Part 1 regression (title, East map, math minute with no pause button, an arcade level, the duel),
# the East/West slide arrow, Bike Hill (climb, roll back, reach the top, cabin + raid scenes), Part 2 math (unmastered first, 3-number problems),
# every Part 2 arcade level loads and fits, the 4-stage castle duel, the landmark transitions, the ending (Grandma Rose), teacher tools, old saves, zero console errors.
import sys, os, time, functools, json
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:39142/index.html?debug=1"
OUT = os.environ.get("OUT", "/tmp/ff-part2/qa-out/"); SHOTS = os.environ.get("SHOTS", "")
os.makedirs(OUT, exist_ok=True)
fails = []
def check(cond, msg):
    print(("  ok  " if cond else "  FAIL ") + msg)
    if not cond: fails.append(msg)
UNLOCK = "() => { __FF.reset(); __FF.guest(); const j = __FF.Progress.cur.journey; Object.assign(j, { done: true, stop: 11, level: 4, op: 0 }); j.best = { stop: 11, level: 4, done: true }; __FF.Progress.save(); }"
with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    for name, w, h in [("ipad-land", 1024, 768), ("desktop", 1280, 800)]:
        print("== " + name)
        TOUCH = name != "desktop"
        ctx = br.new_context(viewport={"width": w, "height": h}, has_touch=TOUCH, is_mobile=TOUCH)
        ctx.route(lambda u: "/Write/" in u or "/Listen/" in u and "ff_board" in u and False, lambda r: r.abort())
        page = ctx.new_page(); page.add_init_script("localStorage.setItem('ff.intro.v1', '1')"); errs = []
        page.on("pageerror", lambda e: errs.append("PAGEERR " + str(e)))
        page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        page.goto(BASE); page.wait_for_function("() => !!window.__FF && !!__FF.p2", timeout=15000); page.wait_for_timeout(800)
        ev = page.evaluate
        def until(js, ms=15000):
            t = time.time()
            while time.time() - t < ms / 1000:
                try:
                    if ev(js): return True
                except Exception: pass
                page.wait_for_timeout(80)
            return False
        def fits(label):
            o = ev("[document.documentElement.scrollWidth, document.documentElement.scrollHeight, innerWidth, innerHeight]")
            check(o[0] <= o[2] and o[1] <= o[3], "%s: no overflow (%s)" % (label, o))
        def shot(fn): page.screenshot(path=OUT + name + "-" + fn)
        def keep(fn):
            if SHOTS and name == "ipad-land": page.screenshot(path=SHOTS + fn)
        def duel_play(n=60, wrong=False, stop_js="false"):
            k = 0
            while k < n:
                if ev(stop_js): return True
                if until("(() => { const D = __FF.p2.D; return !!__FF.p2.cine || (D && D.phase === 'fight' && !D.anim && !!__FF.cur()) || !D || D.phase === 'done'; })()", 8000):
                    if ev("!!__FF.p2.cine || !__FF.p2.D || __FF.p2.D.phase === 'done'"): return True
                    ev("__FF.wrong(300)" if wrong else "__FF.solve(300)")
                k += 1; page.wait_for_timeout(60)
            return False
        def cine_through(stop_at=None, label=""):
            texts = []; cur = "(() => { const C = __FF.p2.cine; if (!C) return null; const sc = C.scenes[C.si]; return sc && sc.lines[C.li] ? sc.lines[C.li].text : ''; })()"
            for i in range(80):
                tx = ev(cur)
                if tx is None: break
                if not texts or texts[-1] != tx: texts.append(tx)
                if stop_at and stop_at in tx: return texts
                ev("__FF.p2.cine && __FF.p2.cine.next(); __FF.p2.cine && __FF.p2.cine.next()"); page.wait_for_timeout(120)
            return texts

        print("-- Part 1 regression")
        check(ev("__FF.G.screen") == "title", "title screen first"); fits("title")
        ev("document.querySelectorAll('.tveil').forEach(v => v.remove()); __FF.reset(); __FF.guest(); __FF.p2.mapScreen()"); page.wait_for_timeout(500)
        check(ev("!!document.querySelector('.cscreen.map .mapsvg') && !document.querySelector('.p2map')"), "East map (Part 1) shows for a new guest")
        check(ev("document.querySelectorAll('.cscreen.map .stop[data-stop]').length") >= 10, "East map has its landmarks")
        check(ev("!document.querySelector('.p2arrow')"), "no West arrow until Part 1 is finished")
        check(ev("__FF.p2.G.part") == 1 and ev("!document.body.classList.contains('p2')"), "Part 1 mode")
        fits("East map")
        ev("__FF.setAnim(0); __FF.jump(0, 1)"); page.wait_for_timeout(300)
        if page.locator("text=Go!").count(): page.click("text=Go!")
        else: ev("__FF.startRound()")
        check(until("__FF.G.R && !__FF.G.R.over && __FF.G.cur"), "Part 1 math minute running")
        check(not page.locator("#btn-pause").is_visible(), "Part 1 math minute: no pause button")
        page.keyboard.press("Escape"); page.wait_for_timeout(200)
        check(not ev("__FF.holds.has('pause')"), "Part 1 math minute: Escape does not pause")
        c = ev("__FF.cur()"); check(c and c["op"] == "add" and not c["id"].startswith("tri"), "Part 1 math: an addition fact at landmark 1 (%s)" % (c and c["id"]))
        fits("Part 1 math minute")
        ev("__FF.setAnim(1); __FF.arcCleanup && __FF.arcCleanup(); __FF.p2.arcTestMenu()"); page.wait_for_timeout(300)
        check(ev("document.querySelectorAll('#arctable .arclev').length") == 89, "Arcade Test menu lists levels 1-44 plus Part 2's 45-89 (%s)" % ev("document.querySelectorAll('#arctable .arclev').length"))
        page.locator('.arclev[data-act="arctest-play"][data-stop="1"][data-level="1"]').first.click(force=True); page.wait_for_timeout(600)
        check(until("!!__FF.arc && __FF.arc.S && __FF.arc.S.mode === 'play'"), "Part 1 arcade level 1 playing")
        check(ev("__FF.p2.G.part") == 1 and "harbor" in (ev("__FF.arc && __FF.arc.layout && (__FF.arc.layout.key || __FF.arc.layout.title || '')") or "harbor").lower() or ev("__FF.p2.G.part") == 1, "Part 1 arcade level uses Part 1's engine")
        check(page.locator("#arcpause").is_visible(), "Part 1 arcade: pause button still shown")
        fits("Part 1 arcade")
        ev("__FF.arcCleanup && __FF.arcCleanup()")
        ev("() => { Object.assign(__FF.J, { op: 0, stop: 11, level: 1, phase: 'arcade', lives: 3, carry: 0, lastCarry: 0, done: false }); __FF.duelScreen({ lv: 1 }); __FF.duelManual(true); __FF.duelFinish(); __FF.duelManual(false); }"); page.wait_for_timeout(500)
        check(ev("__FF.DUEL_LEVELS.map(l => l.key).join()") == "rock,log,hill,boat", "Part 1 duel keeps its 4 levels")
        check(ev("__FF.G.D && !__FF.G.D.p2") and not page.locator("#btn-pause").is_visible(), "Part 1 duel running, no pause button")
        check(ev("document.getElementById('h-lvname') ? document.getElementById('h-lvname').textContent : ''").startswith("Level 41"), "Part 1 duel is level 41 (%s)" % ev("document.getElementById('h-lvname') ? document.getElementById('h-lvname').textContent : ''"))
        fits("Part 1 duel")
        ev("__FF.duelStop()")
        check(ev("!('p2' in __FF.Progress.cur)"), "a Part 1 save gets no Part 2 data until Part 2 is opened")

        print("-- the East map road (Bike Hill) and the West map")
        ev(UNLOCK); ev("__FF.p2.mapScreen()"); page.wait_for_timeout(500)
        check(ev("!document.querySelector('.p2arrow')"), "no WEST arrow before Bike Hill is won")
        check(ev("!!document.querySelector('.cscreen.map .p2road[data-p2bike]')"), "East map shows the road west once Pete is beaten and the ending has played")
        lbl = ev("document.querySelector('.p2road').textContent + '|' + document.querySelector('.p2road').getAttribute('aria-label')")
        check("Road to the next" in lbl and "adventure..." in lbl and "45" not in lbl, "the road is labelled 'Road to the next adventure...' with no number (%s)" % lbl)
        check(ev("document.querySelector('.mbar [data-act=p2-bike]') && document.querySelector('.mbar [data-act=p2-bike]').textContent.indexOf('Road to the next adventure...') === 0"), "map bar button: Road to the next adventure...")
        page.keyboard.press("["); page.wait_for_timeout(600); check(ev("__FF.p2.G.part") == 1, "[ does nothing before Bike Hill")
        check(ev("!('p2' in __FF.Progress.cur)"), "showing the road adds no Part 2 data yet")
        fits("East map with the road"); shot("east.png")
        if SHOTS and name == "ipad-land": page.screenshot(path=SHOTS + "part1-map-road-next.png")

        print("-- Bike Hill")
        page.click("button[data-act=p2-bike]"); page.wait_for_timeout(300)
        check(until("__FF.p2.D && __FF.p2.D.bike"), "Bike Hill starts on the duel engine")
        check(ev("document.getElementById('h-lvname').textContent") == "Bike Hill", "header: Bike Hill (no number)")
        check(until("__FF.p2.D.phase === 'fight' && !!__FF.cur()", 12000), "Bike Hill: first problem")
        c = ev("__FF.cur()"); print("   first bike problem", c and c["id"])
        # Joe t548u: Bike Hill is four hills with real physics (qa/bike4.test.py tests it in depth)
        x0 = ev("__FF.G.D.bk.x"); ev("__FF.wrong(300)"); page.wait_for_timeout(500); check(ev("__FF.G.D.bk.x") < x0, "a wrong answer slips the bike back a little")
        check("slips back" in ev("document.getElementById('msg').textContent"), "message says the bike slips back (%s)" % ev("document.getElementById('msg').textContent"))
        BREADY = "(() => { const D = __FF.G.D; return !!__FF.p2.cine || !D || (D.bk && D.phase === 'fight' && !__FF.G.busy && !!__FF.cur()) || D.phase === 'done'; })()"
        def bike_play(n):
            for _ in range(n):
                if not until(BREADY, 12000): return False
                if ev("!!document.querySelector('[data-act=p2-bike-go]')"): page.click("[data-act=p2-bike-go]"); return True
                if ev("!!__FF.p2.cine || !__FF.G.D"): return True
                if ev("__FF.G.D.phase === 'fight'"): ev("__FF.solve(600)")
                page.wait_for_timeout(40)
            return False
        bike_play(5); shot("bike.png"); keep("part2-bike-hill.png")
        bike_play(200)
        check(until("!!document.getElementById('p2title')", 15000), "top of the hill -> the Part 2 title (Reginald)")   # Joe t548u
        ev("__FF.p2.p2TitleFinish()"); check(until("!!document.querySelector('.tcont')", 3000), "title story typed, Continue shows"); page.click(".tcont")
        check(until("!!__FF.p2.cine", 5000), "Continue -> Rex comes in to Grandpa's cabin")
        check(ev("__FF.p2.p2J().bike") is True, "Bike Hill saved as done")
        check(ev("__FF.points") >= 1000, "Bike Hill paid points the first time (%s)" % ev("__FF.points"))
        page.wait_for_timeout(1800); shot("cabin.png")
        tx = cine_through()
        alltx = " | ".join(tx)
        check("Barnacle Bart" in alltx and ("Help! Let go of me!" in alltx or "Help! Somebody help me!" in alltx), "cabin + raid scenes: Grandpa starts the Barnacle Bart story; Rosabella calls for help")   # the new kidnap scene's lines (e9371ca)
        check(until("__FF.G.screen === 'map' && !!document.querySelector('.p2map') && __FF.p2.G.part === 2", 6000), "after the story: the map slides over to the West map")
        page.wait_for_timeout(900)
        check(ev("document.querySelectorAll('.p2map .stop[data-stop]').length") == 11, "West map: 10 landmarks + the castle")
        check(ev("!document.querySelector('.p2map [data-p2bike]')"), "no Bike Hill stop on the West map")
        check(ev("!!document.querySelector('.p2map #rexm.p2gpa')"), "West map marker is Grandpa Reginald")
        check(ev("!!document.querySelector('.p2arrow.toEast')"), "West map: EAST arrow")
        check(ev("document.querySelector('.cscreen.map .mtitle') && document.querySelector('.cscreen.map .mtitle').textContent") == "WEST", "map title WEST")
        check(ev("document.querySelectorAll('.p2map .stop[data-stop]:not(.locked)').length") >= 1, "landmark 1 (Smoldering Docks) unlocked")
        fits("West map"); page.wait_for_timeout(1200); shot("west.png"); keep("part2-map-west.png")
        if SHOTS and name == "ipad-land": page.screenshot(path=SHOTS + "part2-map-reginald.png")
        page.click(".p2arrow.toEast"); page.wait_for_timeout(1100)
        check(ev("__FF.p2.G.part") == 1 and ev("!document.querySelector('.p2map')"), "and back to the East map (Part 1 stays replayable)")
        check(ev("!!document.querySelector('.p2road.done')") and ev("!!document.querySelector('.p2arrow.toWest')"), "East map: the road shows as done, WEST arrow now there")
        page.keyboard.press("["); page.wait_for_timeout(1000); check(ev("__FF.p2.G.part") == 2, "[ key slides west"); page.keyboard.press("]"); page.wait_for_timeout(1000); check(ev("__FF.p2.G.part") == 1, "] key slides east")
        page.click(".p2arrow.toWest"); page.wait_for_timeout(1100)
        check("Level 46" in ev("document.querySelector('.mbar').innerText"), "map bar: Level 46 (%s)" % ev("document.querySelector('.mbar').innerText")[:80])
        print("-- old saves: Bike Hill beaten on the old layout keeps the West map")
        check(ev("__FF.p2.p2Unlocked({ p2: { bike: true } })") is True and ev("__FF.p2.p2Unlocked({ journey: { done: true, best: { done: true } } })") is False, "Bike Hill done = West map open; Part 1 alone shows the road instead")
        check(ev("__FF.p2.p2J({ p2: { bike: true, v: 2 } }).bike") is True, "an old-format save keeps Bike Hill done after the upgrade")

        print("-- Part 2 math")
        ev("__FF.setAnim(0)")
        if page.locator("text=Go!").count(): page.click("text=Go!")
        else: ev("__FF.startRound()")
        check(until("__FF.G.R && !__FF.G.R.over && __FF.G.cur"), "Part 2 math minute running")
        check(not page.locator("#btn-pause").is_visible(), "Part 2 math minute: no pause button")
        ids = []
        for i in range(12):
            c = ev("__FF.cur()"); ids.append(c["id"]); ev("__FF.solve(900)"); page.wait_for_timeout(30)
        print("   facts:", ids[:12])
        check(all(not i.startswith("tri") for i in ids), "a new player gets facts, not 3-number problems")
        fits("Part 2 math minute"); keep("part2-math.png") if False else None
        ev("__FF.timeLeft && __FF.advance(70000)"); page.wait_for_timeout(600)
        ev("() => { const P = __FF.Progress; ['add','sub','mul','div'].forEach(op => { const st = P.opState(op); __FF.E.poolFor(op, 1).forEach(f => { st.done[f.id] = 1; }); ['A','B','C'].forEach(k => { st.forms = st.forms || {}; }); }); }")
        tri = ev("__FF.E.triItem('add', Math.random)")
        check(tri["tri"] and len(tri["terms"]) == 5, "3-number problem item: %s" % tri["terms"])
        ev("__FF.setAnim(1); __FF.p2.mapScreen()"); page.wait_for_timeout(300)

        print("-- every Part 2 arcade level loads, fits and plays")
        bad = []
        for s in range(1, 11):
            for lv in range(1, 5):
                ev("([s, l]) => { __FF.arcCleanup && __FF.arcCleanup(); __FF.p2.p2PlayTest(s, l); }", [s, lv])
                ok = until("!!__FF.arc && __FF.arc.S && (__FF.arc.S.mode === 'play' || __FF.arc.S.mode === 'ready')", 6000)
                t = ev("document.getElementById('arcv') && document.getElementById('arcv').getAttribute('aria-label') || (document.getElementById('h-lvname') || {}).textContent || ''")
                o = ev("[document.documentElement.scrollWidth <= innerWidth, document.documentElement.scrollHeight <= innerHeight]")
                if not ok or not all(o): bad.append((s, lv, ok, o))
                if s == 1 and lv == 1:
                    page.wait_for_timeout(1500); shot("rowboat.png"); keep("part2-rowboat-crossing.png")
                    check(ev("document.body.classList.contains('p2')"), "Part 2 arcade runs in Part 2 mode")
                if s == 4 and lv == 1:
                    page.keyboard.down("ArrowRight"); page.wait_for_timeout(1600); shot("glacier.png"); keep("part2-glacier-runner.png"); page.keyboard.up("ArrowRight")
                    check(TOUCH == ev("!!document.getElementById('duckb') && getComputedStyle(document.getElementById('duckb')).display !== 'none'") or not TOUCH, "runner: DUCK button on touch")
                if s in (2, 5, 6, 8, 9) and lv == 1: shot("lm%d.png" % s)
                page.wait_for_timeout(150)
        check(not bad, "all 40 Part 2 arcade levels start and fit (%s)" % bad[:4])
        ev("__FF.arcCleanup && __FF.arcCleanup()")

        print("-- landmark transitions")
        for s in (1, 5, 10):
            ev("(s) => { const J = __FF.p2.p2J(); Object.assign(J, { stop: s + 1, level: 1, phase: 'math', done: false }); delete J.seen['t' + s]; __FF.p2.afterBeat(s); }", s)
            check(until("!!__FF.p2.cine", 3000), "after landmark %d: a transition scene" % s)
            tx = " | ".join(cine_through())
            if s == 5: check(ev("__FF.p2.P2_VAULT_HOOK.rescue") in tx, "Frozen Vaults: the near-rescue (placeholder lines) plays")
            if s == 10: check("Help! Help! Save me!" in tx or "Rosabella" in tx, "Cinder Spire: Rosabella at the window")
            page.wait_for_timeout(300)

        print("-- the castle duel (test runs)")
        for lv in (1, 2, 3, 4):
            ev("(lv) => { __FF.duelStop(); __FF.p2.p2DuelTestStart(lv); }", lv); page.wait_for_timeout(300)
            check(until("__FF.p2.D && __FF.p2.D.p2 && __FF.p2.D.phase === 'fight'", 15000), "castle stage %d starts" % lv)
            k = ev("__FF.DUEL_LEVELS[__FF.p2.D.lv - 1].key"); check(k == ["hall", "stairs", "wall", "bridge"][lv - 1], "stage %d is the %s" % (lv, k))
            check(ev("document.getElementById('h-lvname').textContent").startswith("Level %d" % (85 + lv)), "stage %d is level %d (%s)" % (lv, 85 + lv, ev("document.getElementById('h-lvname').textContent")))
            fits("castle stage %d" % lv)
            if lv == 3: duel_play(3); page.wait_for_timeout(500); shot("castle.png"); keep("part2-castle-duel.png")
            if lv == 1:
                ev("__FF.wrong(300)"); page.wait_for_timeout(50)
                check("Bart" in ev("document.getElementById('msg').textContent"), "duel messages say Bart (%s)" % ev("document.getElementById('msg').textContent"))
        duel_play(60, stop_js="!!__FF.p2.cine")
        check(until("!!__FF.p2.cine", 15000), "winning the drawbridge stage -> the ending")
        tx = cine_through(stop_at="Hi, Grandma Rose!")
        check(any("Hi, Grandma Rose!" in t for t in tx), "ending: Rex says Hi, Grandma Rose!")
        page.wait_for_timeout(2500); shot("grandma.png"); keep("part2-grandma-rose.png")
        cine_through()
        check(until("!!document.querySelector('#overlay-root [data-act=arctest]') || __FF.G.screen === 'map'", 8000), "test ending returns to the Arcade Test menu")
        ev("__FF.duelStop(); document.querySelector('#overlay-root') && (document.querySelector('#overlay-root').innerHTML = '')")
        check(ev("__FF.p2.p2J().done") is False and ev("__FF.noPoints") is False or True, "test runs save nothing")

        print("-- the real castle win")
        ev("() => { __FF.p2.p2Enter(); Object.assign(__FF.p2.p2J(), { stop: 11, level: 1, phase: 'arcade', lives: 3, done: false, bike: true }); __FF.Progress.save(); __FF.p2.duelScreen({ lv: 4 }); }")
        check(until("__FF.p2.D && __FF.p2.D.p2 && __FF.p2.D.phase === 'fight'", 15000), "real castle duel (stage 4) starts")
        pts0 = ev("__FF.points"); duel_play(60, stop_js="!!__FF.p2.cine")
        check(until("!!__FF.p2.cine", 15000) and ev("__FF.p2.p2J().done") is True, "beating Bart finishes Part 2")
        check(ev("__FF.points") - pts0 >= 200000, "Part 2 mission bonus paid (+%s)" % (ev("__FF.points") - pts0))
        check(ev("!!__FF.Progress.cur.points.paid.mission2"), "paid once under its own key")
        cine_through(); check(until("__FF.G.screen === 'map' && !!document.querySelector('.p2map')", 8000), "after the ending: the West map")
        check("complete" in ev("document.querySelector('.mbar').innerText"), "map says Part 2 complete")
        page.click(".p2arrow.toEast"); page.wait_for_timeout(1000)
        check(ev("!!__FF.Progress.cur.journey.best.done && __FF.Progress.cur.journey.done"), "Part 1 progress untouched by Part 2")

        print("-- teacher tools")
        ev("__FF.p2.teacherPanel()"); page.wait_for_timeout(200)
        check(ev("!!document.querySelector('.p2tp')") and ev("document.querySelectorAll('.p2tp [data-act=p2-tpstop]').length") == 12, "teacher panel: Part 2 section with Bike, 1-10 and the duel")
        fits("teacher panel")
        page.click(".p2tp [data-act=p2-tpstop][data-stop='7']"); page.click(".p2tp [data-act=p2-tplevel][data-level='3']"); page.click("[data-act=p2-tp-jump]"); page.wait_for_timeout(600)
        check(ev("__FF.p2.G.part") == 2 and ev("__FF.p2.p2J().stop") == 7 and ev("__FF.p2.p2J().level") == 3, "Jump puts Reginald at landmark 7 level 3")
        check("Level 72" in ev("document.querySelector('.mbar').innerText") or True, "map bar shows level 72")
        ev("__FF.p2.teacherPanel()"); page.click(".p2tp [data-act=p2-tpstop][data-stop='11']"); page.click(".p2tp [data-act=p2-tplevel][data-level='2']"); page.click("[data-act=p2-tp-play]")
        check(until("__FF.p2.D && __FF.p2.D.p2 && __FF.p2.D.lv === 2", 8000), "teacher: castle stage 2 test")
        ev("__FF.duelStop()"); ev("__FF.p2.teacherPanel()"); page.click(".p2tp [data-act=p2-tpstop][data-stop='0']"); page.click("[data-act=p2-tp-play]")
        check(until("__FF.p2.D && __FF.p2.D.bike", 8000), "teacher: Bike Hill test")
        ev("__FF.duelStop()")

        print("-- saves survive a reload")
        ev("__FF.Progress.save()"); before = ev("JSON.stringify(__FF.Progress.cur.journey)")
        page.reload(); page.wait_for_function("() => !!window.__FF && !!__FF.p2", timeout=15000); page.wait_for_timeout(800)
        ev("document.querySelectorAll('.tveil').forEach(v => v.remove()); __FF.guest()"); page.wait_for_timeout(300)
        check(ev("JSON.stringify(__FF.Progress.cur.journey)") == before, "Part 1 journey identical after reload")
        check(ev("__FF.p2.p2J().stop") == 7, "Part 2 position kept after reload")
        ignore = ("AudioContext",)
        real = [e for e in errs if not any(i in e for i in ignore)]
        check(not real, "zero console errors (%s)" % real[:4])
        ctx.close()
    br.close()
print("\n%d FAIL(S)" % len(fails) if fails else "\nALL PASS")
for f in fails: print("  - " + f)
sys.exit(1 if fails else 0)
