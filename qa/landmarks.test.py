# Landmarks 1-2 of the final story plan (Port Town Chase, Aboard the Black Factor) + the new campaign order.
# python3 qa/landmarks.test.py [base_url]     env OUT=dir for screenshots (default /tmp/ffqa/)
import sys, os, io, base64, json, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
from PIL import Image
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18601/"
OUT = os.environ.get("OUT", "/tmp/ffqa/")
os.makedirs(OUT, exist_ok=True)
fails = []
def check(cond, msg):
    print(("  ok  " if cond else "  FAIL ") + msg)
    if not cond: fails.append(msg)
NAMES = ["Port Town Chase", "Aboard the Black Factor", "The Treasure Hold", "Crow's Nest Climb", "Shipwreck Reef", "Skull Island", "Cliffs of Insanity", "Crystal Caves", "Danger Mountain", "Shark Lagoon"]
ENGINES = ["crossing", "runner", "cave", "climb", "crossing", "runner", "climb", "cave", "runner", "crossing"]
OPS = ["add", "sub", "mul", "div", "mixed", "add", "sub", "mul", "div", "mixed"]
with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    ctx = br.new_context(viewport={"width": 1180, "height": 820}, has_touch=True, device_scale_factor=2)
    page = ctx.new_page(); errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    ev = page.evaluate
    def canvas(name):
        url = ev("(() => { const a = __FF.arc, was = a.S.paused; a.S.paused = false; a.draw(); const u = document.getElementById('arcv').toDataURL('image/png'); a.S.paused = was; return u; })()")
        Image.open(io.BytesIO(base64.b64decode(url.split(",")[1]))).convert("RGB").resize((448, 512), Image.NEAREST).save(OUT + name, optimize=True)
    def open_level(stop, level, to_play=True):
        ev("([s, l]) => { __FF.Progress.cur || __FF.Progress.loginGuest(); const b = __FF.arcLevel(s, l); __FF.arcTest(b.engine, b.layout); }", [stop, level])
        page.wait_for_timeout(200); ev("__FF.arc.pause()")
        if to_play: ev("() => { const a = __FF.arc; let n = 0; while (a.S.mode !== 'play' && n++ < 400) a.steps(1); }")

    # ---- 1. save migration: an old (map v1) save keeps its place, facts, lives and treasure; old coin lists are cleared ----
    print("== save migration")
    page.add_init_script("localStorage.setItem('ff.intro.v1', '1')")
    page.goto(BASE); page.wait_for_timeout(600)
    ev("""localStorage.setItem('ff.guest.v2', JSON.stringify({ id: 'guest', name: 'Guest', v: 3, pools: { add: { m: { 'add:A:3,4': 3 }, w: {}, done: { 'add:A:3,4': true } } },
          journey: { v: 3, op: 0, stop: 3, level: 2, phase: 'arcade', lives: 4, carry: 1, done: false }, treasure: 7, coins: { '1-1': [0, 1], '3-2': [2] }, stats: {}, ts: 1 }))""")
    page.reload(); page.wait_for_timeout(1200)
    check("Landmark 3, level 2" in page.inner_text(".tstart"), "title: Continue · Landmark 3, level 2 (%s)" % page.inner_text(".tstart"))
    ev("document.querySelectorAll('.tveil').forEach(v => v.remove())"); page.click(".tstart", force=True); page.wait_for_timeout(800)
    rec = json.loads(ev("localStorage.getItem('ff.guest.v2')"))
    j = rec["journey"]
    check(rec.get("map") == 2 and rec["coins"] == {} and [j["stop"], j["level"], j["phase"], j["lives"]] == [3, 2, "arcade", 4] and rec["treasure"] == 7 and rec["pools"]["add"]["done"].get("add:A:3,4"),
          "old save migrated: stop 3 level 2 arcade, 4 lives, 7 treasure and mastered facts kept, old coin lists cleared, map=2")
    t = page.inner_text("#cine")
    check("The Treasure Hold" in t and "Continue to the arcade" in t, "map: Landmark 3 · The Treasure Hold, arcade waiting")
    ev("__FF.reset(); __FF.guest(); __FF.mapScreen()"); page.wait_for_timeout(300)

    # ---- 2. campaign order + map ----
    print("== campaign order")
    got = ev("""(() => { const out = []; for (let s = 1; s <= 10; s++) { const b = __FF.arcLevel(s, 1); out.push([b.engine, __FF.E.opAtStop(s)]); } return out; })()""")
    check(got == [[e, o] for e, o in zip(ENGINES, OPS)], "games + math per landmark: %s" % got)
    svg = ev("document.querySelector('.mapsvg').textContent")
    check(all(n in svg for n in NAMES) and "Rowboat Duel" in svg and page.locator(".mapsvg .stop").count() == 11, "map labels: 10 landmarks + Rowboat Duel end point")
    page.wait_for_timeout(6500)
    check("Black Factor" in page.inner_text("#mstext") and "Port Town" in page.inner_text("#mstext"), "stop 1 story banner: Pete snatches the map in Port Town, the Black Factor")
    page.screenshot(path=OUT + "map-landmark-1.png")
    # the duel placeholder (stop 11): banner, then the showdown + ending
    ev("__FF.jump(0, 11)"); page.wait_for_timeout(3500)
    t = page.inner_text("#cine")
    check("Rowboat Duel" in t and "duel for the ruby treasure" in page.inner_text("#mstext"), "stop 11 banner: Rowboat Duel")
    page.screenshot(path=OUT + "map-rowboat-duel.png")
    page.click("text=The Rowboat Duel"); page.wait_for_timeout(500)
    check(ev("__FF.G.screen") == "intro" and ev("__FF.intro.kind") == "showdown", "Rowboat Duel (placeholder) -> showdown cutscene")
    page.click(".iskip"); page.wait_for_timeout(400)
    check(ev("__FF.intro.kind") == "ending", "-> dinner ending")
    page.click(".iskip"); page.wait_for_timeout(400)
    ev("__FF.reset(); __FF.guest(); __FF.mapScreen()"); page.wait_for_timeout(200)
    # teacher tools: 11 buttons (10 landmarks + duel)
    ev("__FF.teacherPanel()"); page.wait_for_timeout(200)
    check(page.locator("[data-tpstop]").count() == 11 and "rebuilt" in page.inner_text("#overlay-root"), "teacher tools list landmarks 1-10 + 11 duel")
    page.click('[data-tpstop="2"]'); page.wait_for_timeout(150)
    page.screenshot(path=OUT + "teacher-tools.png")
    ev("__FF.overlay && 0"); page.click('[data-act="tp-close"]')

    # ---- 3. one screenshot per level ----
    print("== level shots")
    LV1 = ["street", "docks", "wharf", "black-factor"]; LV2 = ["stern", "main-mast", "cargo-deck", "bow"]
    for lv in (1, 2, 3, 4):
        open_level(1, lv); ev("() => { const a = __FF.arc; a.steps(90); }")
        canvas("L1-port-town-chase-%d-%s.png" % (lv, LV1[lv - 1]))
        info = ev("[__FF.arc.layout.title, __FF.arc.layout.hint]")
        check(info[0].startswith(["Port Town Street", "Harbor Docks", "Fish Wharf", "The Black Factor"][lv - 1]) and info[0].endswith("%d/4" % lv), "Port Town Chase level %d title: %s" % (lv, info))
    for lv in (1, 2, 3, 4):
        open_level(2, lv); ev("(sc) => { const a = __FF.arc; a.holdHazards(false); a.teleport(sc, 30); a.steps(60); }", [1, 1, 0, 3][lv - 1])
        canvas("L2-black-factor-%d-%s.png" % (lv, LV2[lv - 1]))
        info = ev("[__FF.arc.layout.title, __FF.arc.layout.skin.scene]")
        check(info[0] == ["The Stern", "The Main Mast", "The Cargo Deck", "The Bow"][lv - 1] + " %d/4" % lv and info[1] == ["stern", "mast", "cargo", "bow"][lv - 1], "Black Factor level %d: %s" % (lv, info))
    open_level(2, 1); ev("() => __FF.arc.teleport(0, 30)"); canvas("L2-black-factor-1-stern-cabin-and-wheel.png")

    # ---- 4. cutscene beats ----
    print("== cutscene beats")
    open_level(2, 1, False)
    ev("() => { const a = __FF.arc; while (a.S.t < 18) a.steps(1); }"); canvas("beat-L2-intro-1-pete-grabs-the-map.png")
    ev("() => { const a = __FF.arc; while (a.S.t < 70) a.steps(1); }")
    r = ev("[__FF.arc.S.mode, __FF.arc.K.introFrames]"); canvas("beat-L2-intro-2-pete-runs-off.png")
    ev("() => { const a = __FF.arc; while (a.S.t < 130) a.steps(1); }"); canvas("beat-L2-intro-3-hes-getting-away.png")
    check(r == ["ready", 200], "level 1 intro: Pete runs off, 'He's getting away with the map!' (ready for 200 frames, %s)" % r)
    ev("() => { const a = __FF.arc; while (a.S.mode === 'ready') a.steps(1); }")
    check(ev("__FF.arc.S.mode") == "play" and ev("__FF.arc.S.t") <= 2, "intro ends -> play")
    open_level(2, 1, False); ev("() => { const a = __FF.arc; a.steps(30); a.pressJump(); a.steps(1); }")
    check(ev("__FF.arc.S.mode") == "play" and ev("__FF.arc.rex.state") == "ground", "a JUMP tap skips the intro (and doesn't make Rex jump)")
    open_level(6, 1, False); ev("() => { const a = __FF.arc; a.steps(80); }")
    check(ev("__FF.arc.S.mode") == "play" and not ev("__FF.arc.layout.intro"), "the Black Factor intro only plays at landmark 2 (stand-in at landmark 6 has none)")
    # level 4 end: Pete taunts, slides down a rope through the hatch; Rex follows below (real journey -> card -> stop 3)
    ev("""(() => { __FF.reset(); __FF.guest(); Object.assign(__FF.J, { op: 0, stop: 2, level: 4, phase: 'arcade', lives: 3, carry: 0, lastCarry: 0, done: false }); __FF.Progress.save(); __FF.arcadeScreen(); })()""")
    page.wait_for_timeout(300); ev("__FF.arc.pause()")
    ev("() => { const a = __FF.arc; let n = 0; while (a.S.mode !== 'play' && n++ < 400) a.steps(1); a.holdHazards(true); a.teleport(3, 170); a.input.right = true; let k = 0; while (a.S.mode === 'play' && k++ < 200) a.steps(1); a.input.right = false; }")
    check(ev("__FF.arc.S.mode") == "win", "reaching Pete at the bow wins level 4")
    shots = [(20, "1-you-cant-catch-me"), (70, "2-pete-grabs-the-rope"), (100, "3-pete-slides-below"), (125, "4-rex-runs-to-the-hatch"), (150, "5-rex-follows-below"), (260, "6-stage-clear")]
    hidden = None
    for t, nm in shots:
        ev("(t) => { const a = __FF.arc; while (a.S.t < t && !a.S.ended) a.steps(1); }", t); canvas("beat-L2-end-%s.png" % nm)
        if t == 260: hidden = ev("[__FF.arc.rex.state, __FF.arc.rex.y > __FF.arc.DECK + 18]")
    check(hidden == ["slide", True], "Rex follows Pete down the rope and disappears below (%s)" % hidden)
    ev("() => { const a = __FF.arc; a.resume(); }"); page.wait_for_timeout(1800)
    t = page.inner_text("#overlay-root")
    check(ev("__FF.G.overlay") == "arcwin" and "Aboard the Black Factor cleared" in t and "slid down a rope" in t, "stage-clear card: Pete slid down a rope into the hold, Rex followed")
    page.screenshot(path=OUT + "beat-L2-end-7-card.png")
    page.click('[data-act="arc-next"]'); page.wait_for_timeout(300)
    check(ev("[__FF.J.stop, __FF.J.level, __FF.J.phase]") == [3, 1, "math"], "-> map at landmark 3, The Treasure Hold")
    page.wait_for_timeout(3600); page.screenshot(path=OUT + "map-landmark-3.png")
    # Port Town Chase level 4 end: Rex lands on the Black Factor, Pete: hoist the sails
    open_level(1, 4)
    ev("""() => { const a = __FF.arc; let c = a.clock(); for (let k = 0; k < 4000; k++) if (a.platformAt(1, 112, c + k) && a.platformAt(1, 112, c + k + 1)) { a.setClock(c + k); break; } a.teleportX(112, 1); a.rex.inv = 99; a.input.tap = 'up'; let n = 0; while (a.S.mode === 'play' && n++ < 30) a.steps(1); }""")
    check(ev("__FF.arc.S.mode") == "win", "landing on the Black Factor's deck wins Port Town Chase level 4")
    for t, nm in ((40, "1-blast-hoist-the-sails"), (240, "2-aboard-the-black-factor")):
        ev("(t) => { const a = __FF.arc; while (a.S.t < t && !a.S.ended) a.steps(1); }", t); canvas("beat-L1-end-%s.png" % nm)

    # ---- 5. iPad touch controls (real touch events on the on-screen buttons) ----
    print("== iPad touch")
    cdp = ctx.new_cdp_session(page)
    def tap(sel, hold=120):
        b = page.locator(sel).bounding_box(); x, y = b["x"] + b["width"] / 2, b["y"] + b["height"] / 2
        cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y, "id": 1}]}); page.wait_for_timeout(hold)
        cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    def wait_play():
        for i in range(100):
            if ev("__FF.arc && __FF.arc.S.mode === 'play'"): return True
            page.wait_for_timeout(50)
        return False
    ev("""(() => { __FF.reset(); __FF.guest(); Object.assign(__FF.J, { op: 0, stop: 2, level: 1, phase: 'arcade', lives: 3, carry: 0, lastCarry: 0, done: false }); __FF.Progress.save(); __FF.arcadeScreen(); })()""")
    page.wait_for_timeout(700); tap("#jumpb"); page.wait_for_timeout(200)
    check(wait_play(), "iPad: tapping JUMP during the intro skips to play")
    page.screenshot(path=OUT + "ipad-black-factor-touch.png")
    ev("__FF.arc.holdHazards(true)")
    tap("#jumpb", 60); page.wait_for_timeout(80)
    check(ev("__FF.arc.rex.state") == "air", "iPad: JUMP button jumps")
    page.wait_for_timeout(800); x0 = ev("__FF.arc.rex.x")
    b = page.locator("#dpad").bounding_box(); x, y = b["x"] + b["width"] * 0.88, b["y"] + b["height"] / 2
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y, "id": 2}]}); page.wait_for_timeout(600)
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []}); page.wait_for_timeout(100)
    check(ev("__FF.arc.rex.x") > x0 + 10, "iPad: holding the d-pad right runs Rex right (%.0f -> %.0f)" % (x0, ev("__FF.arc.rex.x")))
    ev("""(() => { __FF.reset(); __FF.guest(); Object.assign(__FF.J, { op: 0, stop: 1, level: 1, phase: 'arcade', lives: 3, carry: 0, lastCarry: 0, done: false }); __FF.Progress.save(); __FF.arcadeScreen(); })()""")
    wait_play(); ev("__FF.arc.holdTraffic(true)"); r0 = ev("__FF.arc.rex.row")
    check(page.locator("#jumpb").inner_text().strip() == "HOP", "iPad: Port Town Chase shows the HOP button")
    tap("#jumpb"); page.wait_for_timeout(300)
    check(ev("__FF.arc.rex.row") == r0 - 1, "iPad: HOP hops Rex forward one row")
    page.screenshot(path=OUT + "ipad-port-town-touch.png")
    check(not errs, "no page/console errors (%s)" % errs[:3])
    br.close()
print("\nFAILED: %d" % len(fails) if fails else "\nALL OK")
sys.exit(1 if fails else 0)
