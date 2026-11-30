# Landmarks 1-5 of the final story plan (Port Town Chase, Aboard the Black Factor, The Treasure Hold, Crow's Nest Climb, Shipwreck Reef) + the campaign order.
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

    # ---- 4b. landmarks 3 + 4: level shots and story beats ----
    print("== The Treasure Hold + Crow's Nest Climb")
    LV3 = ["1-lower-hold", "2-crate-stacks", "3-hammock-ropes", "4-cargo-maze"]; LV4 = ["1-lower-rigging", "2-broken-ratlines", "3-yardarm-gaps", "4-crows-nest"]
    for lv in (1, 2, 3, 4):
        open_level(3, lv); ev("() => { const a = __FF.arc; a.steps(200); }")
        canvas("L3-treasure-hold-%s.png" % LV3[lv - 1])
        info = ev("[__FF.arc.layout.title, __FF.arc.guards().filter(g => g.kind !== 'rat').length, __FF.arc.guards().filter(g => g.kind === 'rat').length, __FF.arc.layout.skin.scene]")
        check(info[0] == ["The Lower Hold", "Crate Stacks", "Hammock Ropes", "Cargo Maze"][lv - 1] + " %d/4" % lv and info[1] == [1, 1, 2, 3][lv - 1] and info[2] == [1, 1, 0, 0][lv - 1] and info[3] == "hold",
              "Treasure Hold level %d: %s (deckhands, rats)" % (lv, info))
    for lv in (1, 2, 3, 4):
        open_level(4, lv); ev("() => { const a = __FF.arc; a.steps(330); }")
        canvas("L4-crows-nest-%s.png" % LV4[lv - 1])
        info = ev("[__FF.arc.layout.title, __FF.arc.layout.skin.scene, __FF.arc.K.barrelEvery, !!__FF.arc.layout.mop, __FF.arc.K.gullEvery > 0, (__FF.arc.layout.sails || []).length, __FF.arc.K.sway]")
        check(info[0] == ["Lower Rigging", "Broken Ratlines", "Yardarm Gaps", "The Crow's Nest"][lv - 1] + " %d/4" % lv and info[1] == "mast" and info[2] == 2 and info[3]
              and info[4] == (lv >= 3) and (info[5] > 0) == (lv == 3) and (info[6] > 0) == (lv == 4), "Crow's Nest level %d: %s (barrels, mop, gulls, sails, sway)" % (lv, info))
    open_level(7, 1); check(ev("__FF.arc.layout.skin.scene") != "mast" and ev("__FF.arc.layout.capExit") is None, "Cliffs of Insanity (stand-in) keeps the old climb levels")
    open_level(8, 1); check(ev("__FF.arc.layout.skin.scene") != "hold", "Crystal Caves (stand-in) keeps the old hold level")
    # power-up, gulls, sails, sway
    open_level(4, 1)
    r = ev("""() => { const a = __FF.arc, m = a.layout.mop; a.teleport(m.x - 12, m.floor); a.input.right = true; a.steps(14); a.input.right = false; const got = a.S.mopT > 0;
      a.spawnBallAt(a.rex.x + 16, m.floor, -1); a.S.balls[a.S.balls.length - 1].barrel = true; const d0 = a.S.deaths, s0 = a.S.score; a.steps(24); return { got, died: a.S.deaths > d0, score: a.S.score - s0, balls: a.S.balls.length }; }""")
    canvas("L4-crows-nest-mop-power-up.png")
    check(r["got"] and not r["died"] and r["score"] >= 300, "the mop power-up swishes a barrel away (no bonk, +300) (%s)" % r)
    open_level(4, 3)
    r = ev("""() => { const a = __FF.arc; let n = 0; while (!a.S.gulls.length && n++ < 2000) { a.rex.inv = 99; a.tick(1); } a.steps(70); return { gulls: a.S.gulls.length, n }; }""")
    canvas("L4-crows-nest-seagull.png")
    check(r["gulls"] > 0, "Yardarm Gaps: a seagull swoops along Rex's yardarm (%s)" % r)
    r = ev("""() => { const a = __FF.arc, sl = a.layout.sails[0]; a.teleport((sl.x1 + sl.x2) / 2 - 10, sl.floor); let k = 0; while (k++ < 400) { const on = Math.sin(2 * Math.PI * (a.S.frame + (sl.phase || 0)) / sl.period) > 0.3; if (on) break; a.tick(1); a.rex.inv = 99; }
      a.teleport((sl.x1 + sl.x2) / 2 - 10, sl.floor); const x0 = a.rex.x; a.clearBalls(); a.tick(20); return { pushed: a.rex.x - x0, dir: sl.dir }; }""")
    canvas("L4-crows-nest-loose-sail.png")
    check(r["pushed"] * r["dir"] > 4, "Yardarm Gaps: a gust from the loose sail pushes Rex sideways (%s)" % r)
    open_level(4, 4)
    r = ev("""() => { const a = __FF.arc, f = a.floors[6], y = []; for (let k = 0; k < 4; k++) { y.push(+(f.y(f.x2) - f.y(f.x1)).toFixed(1)); a.holdThrows(true); a.rex.inv = 99; a.steps(70); } return y; }""")
    check(max(r) - min(r) > 6, "The Crow's Nest: the mast sways, so the yardarm's tilt changes (%s)" % r)
    # landmark 3 intro + footsteps ending in the real journey
    open_level(3, 1, False); ev("() => { const a = __FF.arc; while (a.S.t < 60) a.steps(1); }"); canvas("beat-L3-intro-grab-the-gold.png")
    check(ev("__FF.arc.S.mode") == "ready" and "FIND PIRATE PETE" in ev("__FF.arc.layout.intro"), "Treasure Hold level 1 intro: 'Grab the gold, then find Pirate Pete!'")
    ev("""(() => { __FF.reset(); __FF.guest(); Object.assign(__FF.J, { op: 0, stop: 3, level: 4, phase: 'arcade', lives: 3, carry: 0, lastCarry: 0, done: false }); __FF.Progress.save(); __FF.arcadeScreen(); })()""")
    page.wait_for_timeout(300); ev("__FF.arc.pause()")
    ev("""() => { const a = __FF.arc; let n = 0; while (a.S.mode !== 'play' && n++ < 400) a.steps(1); a.holdGuards(true); a.collectAllBut(0); a.applyCollected([]); const g = a.gold.find(q => !q.got); a.teleport(12, 3); a.input.up = true; let k = 0; while (a.S.mode === 'play' && k++ < 400) a.steps(1); a.input.up = false; }""")
    check(ev("__FF.arc.S.mode") == "win", "all the gold + the exit ladder wins the Cargo Maze")
    for t, nm in ((60, "1-clomp"), (140, "2-clomp-clomp"), (260, "3-pete-is-climbing-the-mast"), (380, "4-stage-clear")):
        ev("(t) => { const a = __FF.arc; while (a.S.t < t && !a.S.ended) a.steps(1); }", t); canvas("beat-L3-end-%s.png" % nm)
    ev("() => __FF.arc.resume()"); page.wait_for_timeout(1800)
    t = page.inner_text("#overlay-root")
    check(ev("__FF.G.overlay") == "arcwin" and "The Treasure Hold cleared" in t and "Footsteps" in t, "stage-clear card: footsteps on the ladder, Pete is heading up the mast")
    page.screenshot(path=OUT + "beat-L3-end-5-card.png")
    page.click('[data-act="arc-next"]'); page.wait_for_timeout(300)
    check(ev("[__FF.J.stop, __FF.J.level, __FF.J.phase]") == [4, 1, "math"], "-> map at landmark 4, Crow's Nest Climb")
    page.wait_for_timeout(6500); page.screenshot(path=OUT + "map-landmark-4.png")
    check("storm" in page.inner_text("#mstext"), "landmark 4 banner: Pete in the crow's nest, a storm is coming")
    # landmark 4 ending: Pete swings away, who's steering, the mast sways, CRASH, we've hit a reef
    ev("""(() => { __FF.reset(); __FF.guest(); Object.assign(__FF.J, { op: 0, stop: 4, level: 4, phase: 'arcade', lives: 3, carry: 0, lastCarry: 0, done: false }); __FF.Progress.save(); __FF.arcadeScreen(); })()""")
    page.wait_for_timeout(300); ev("__FF.arc.pause()")
    ev("""() => { const a = __FF.arc; let n = 0; while (a.S.mode !== 'play' && n++ < 400) a.steps(1); a.holdThrows(true); a.clearBalls(); a.teleport(66, 6); a.rex.inv = 999; a.input.up = true; let k = 0; while (a.S.mode === 'play' && k++ < 400) a.steps(1); a.input.up = false; }""")
    check(ev("__FF.arc.S.mode") == "win" and ev("__FF.arc.K.winFrames") == 600, "reaching the crow's nest wins level 4 (long story ending)")
    beats = [(20, "1-ye-ll-never-catch-me"), (90, "2-pete-swings-away"), (200, "3-whos-steering-the-ship"), (260, "4-the-mast-sways"), (303, "5-crash"), (380, "6-weve-hit-a-reef"), (520, "7-stage-clear")]
    for t, nm in beats:
        ev("(t) => { const a = __FF.arc; while (a.S.t < t && !a.S.ended) a.steps(1); }", t); canvas("beat-L4-end-%s.png" % nm)
    ev("() => __FF.arc.resume()"); page.wait_for_timeout(2200)
    t = page.inner_text("#overlay-root")
    check(ev("__FF.G.overlay") == "arcwin" and "Crow's Nest Climb cleared" in t and "reef" in t, "stage-clear card: Pete swung away, CRASH, the Black Factor hit a reef")
    page.screenshot(path=OUT + "beat-L4-end-8-card.png")
    page.click('[data-act="arc-next"]'); page.wait_for_timeout(300)
    check(ev("[__FF.J.stop, __FF.J.level, __FF.J.phase]") == [5, 1, "math"], "-> map at landmark 5, Shipwreck Reef")
    page.wait_for_timeout(6500); page.screenshot(path=OUT + "map-landmark-5.png")
    check("reef" in page.inner_text("#mstext"), "landmark 5 banner picks up the crash")

    # ---- 4c. landmark 5: Shipwreck Reef ----
    print("== Shipwreck Reef")
    LV5 = ["1-floating-wreckage", "2-tide-flats", "3-wreckage-field", "4-surf-zone"]
    for lv in (1, 2, 3, 4):
        open_level(5, lv); ev("() => { const a = __FF.arc; a.steps(150); }")
        canvas("L5-shipwreck-reef-%s.png" % LV5[lv - 1])
        info = ev("[__FF.arc.layout.title, __FF.arc.layout.goal.type, __FF.arc.layout.startDeck]")
        check(info == [["Floating Wreckage", "Tide Flats", "Wreckage Field", "The Surf Zone"][lv - 1] + " %d/4" % lv, "beach", "wreck"], "Shipwreck Reef level %d: %s" % (lv, info))
    def find_clock(js):
        ev("(js) => { const a = __FF.arc, f = new Function('a', 'c', 'return ' + js); let c = a.clock(); for (let k = 0; k < 3000; k++) if (f(a, c + k)) { a.setClock(c + k); break; } a.holdTraffic(true); }", js)
    open_level(5, 2); find_clock("a.tideState(8, c) === 'warn' && a.tideState(6, c) === 'wet'"); ev("() => __FF.arc.teleport(2, 10)"); canvas("L5-shipwreck-reef-tide-coming-in.png")
    open_level(5, 3); find_clock("a.diveState(3, 0, c) === 'warn' && a.diveState(8, 2, c) === 'under'"); ev("() => __FF.arc.teleport(7, 9)"); canvas("L5-shipwreck-reef-wreck-sinking-and-jellyfish.png")
    open_level(5, 4); find_clock("a.waveState(6, c) === 'warn' && a.waveState(3, c) === 'sweep'"); ev("() => __FF.arc.teleport(7, 9)"); canvas("L5-shipwreck-reef-big-waves.png")
    open_level(5, 1, False); ev("() => { const a = __FF.arc; while (a.S.t < 60) a.steps(1); }"); canvas("beat-L5-intro-we-hit-a-reef.png")
    check(ev("__FF.arc.S.mode") == "ready" and "REEF" in ev("__FF.arc.layout.intro"), "Shipwreck Reef level 1 intro: 'We hit a reef! Hop to the beach!'")
    ev("() => { const a = __FF.arc; a.steps(5); a.pressJump && a.pressJump(); a.input.jumpQ = 8; a.steps(1); }")
    check(ev("[__FF.arc.S.mode, __FF.arc.rex.row]") == ["play", 12], "a HOP tap skips the reef intro (and Rex doesn't hop)")
    # level 4 end in the real journey: Rex reaches the beach, Pete runs into the jungle, boot prints
    ev("""(() => { __FF.reset(); __FF.guest(); Object.assign(__FF.J, { op: 0, stop: 5, level: 4, phase: 'arcade', lives: 3, carry: 0, lastCarry: 0, done: false }); __FF.Progress.save(); __FF.arcadeScreen(); })()""")
    page.wait_for_timeout(300); ev("__FF.arc.pause()")
    ev("""() => { const a = __FF.arc; let n = 0; while (a.S.mode !== 'play' && n++ < 400) a.steps(1); let c = a.clock(); for (let k = 0; k < 3000; k++) if (a.waveState(1, c + k) === 'calm' && a.waveState(1, c + k + 20) === 'calm') { a.setClock(c + k); break; }
      a.holdTraffic(true); a.teleport(9, 1); a.rex.inv = 99; a.input.tap = 'up'; let k = 0; while (a.S.mode === 'play' && k++ < 30) a.steps(1); }""")
    check(ev("__FF.arc.S.mode") == "win", "reaching the beach wins The Surf Zone")
    for t, nm in ((40, "1-see-ye-in-the-jungle"), (150, "2-pirate-boot-prints"), (240, "3-stage-clear")):
        ev("(t) => { const a = __FF.arc; while (a.S.t < t && !a.S.ended) a.steps(1); }", t); canvas("beat-L5-end-%s.png" % nm)
    ev("() => __FF.arc.resume()"); page.wait_for_timeout(2200)
    t = page.inner_text("#overlay-root")
    check(ev("__FF.G.overlay") == "arcwin" and "Shipwreck Reef cleared" in t and "beach of Skull Island" in t, "stage-clear card: Rex reached the beach of Skull Island")
    page.screenshot(path=OUT + "beat-L5-end-4-card.png")
    page.click('[data-act="arc-next"]'); page.wait_for_timeout(300)
    check(ev("[__FF.J.stop, __FF.J.level, __FF.J.phase]") == [6, 1, "math"], "-> map at landmark 6, Skull Island")
    page.wait_for_timeout(6500); page.screenshot(path=OUT + "map-landmark-6.png")
    check("boot prints" in page.inner_text("#mstext").lower(), "landmark 6 banner: pirate boot prints into the jungle")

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
    # The Treasure Hold: the dig buttons skip the intro line, then dig
    ev("""(() => { __FF.reset(); __FF.guest(); Object.assign(__FF.J, { op: 0, stop: 3, level: 1, phase: 'arcade', lives: 3, carry: 0, lastCarry: 0, done: false }); __FF.Progress.save(); __FF.arcadeScreen(); })()""")
    page.wait_for_timeout(700)
    check(page.locator("#digl").count() == 1 and page.locator("#digr").count() == 1, "iPad: the Treasure Hold shows the two DIG buttons")
    tap("#digr"); page.wait_for_timeout(200)
    check(wait_play(), "iPad: tapping DIG during the intro line skips to play")
    ev("__FF.arc.holdGuards(true)"); page.wait_for_timeout(300)
    tap("#digr"); page.wait_for_timeout(400)
    check(len(ev("__FF.arc.holes()")) == 1, "iPad: DIG ▶ digs a hole")
    page.screenshot(path=OUT + "ipad-treasure-hold-touch.png")
    # Crow's Nest Climb: JUMP and the d-pad up a rope ladder
    ev("""(() => { __FF.reset(); __FF.guest(); Object.assign(__FF.J, { op: 0, stop: 4, level: 1, phase: 'arcade', lives: 3, carry: 0, lastCarry: 0, done: false }); __FF.Progress.save(); __FF.arcadeScreen(); })()""")
    wait_play(); ev("__FF.arc.holdThrows(true); __FF.arc.clearBalls()")
    tap("#jumpb", 60); page.wait_for_timeout(80)
    check(ev("__FF.arc.rex.state") == "air", "iPad: Crow's Nest JUMP button jumps")
    page.wait_for_timeout(900); ev("() => { const a = __FF.arc, L = a.layout.ladders.find(q => q.a === 0); a.teleport(L.x, 0); }")
    b = page.locator("#dpad").bounding_box(); x, y = b["x"] + b["width"] / 2, b["y"] + b["height"] * 0.12
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y, "id": 3}]}); page.wait_for_timeout(500)
    st = ev("__FF.arc.rex.state"); page.screenshot(path=OUT + "ipad-crows-nest-touch.png")
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []}); page.wait_for_timeout(100)
    check(st == "climb", "iPad: holding the d-pad up climbs the rope ladder (%s)" % st)
    # Shipwreck Reef: HOP button and the d-pad on a sandbar
    ev("""(() => { __FF.reset(); __FF.guest(); Object.assign(__FF.J, { op: 0, stop: 5, level: 1, phase: 'arcade', lives: 3, carry: 0, lastCarry: 0, done: false }); __FF.Progress.save(); __FF.arcadeScreen(); })()""")
    page.wait_for_timeout(700); tap("#jumpb"); page.wait_for_timeout(200)
    check(wait_play(), "iPad: tapping HOP during the reef intro skips to play")
    ev("() => { const a = __FF.arc; a.holdTraffic(true); a.teleport(7, 8); }"); page.wait_for_timeout(100)
    tap("#jumpb", 60); page.wait_for_timeout(400)
    r1 = ev("__FF.arc.rex.row")
    b = page.locator("#dpad").bounding_box(); x, y = b["x"] + b["width"] * 0.88, b["y"] + b["height"] / 2
    x0 = ev("__FF.arc.rex.x"); cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y, "id": 4}]}); page.wait_for_timeout(150)
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []}); page.wait_for_timeout(300)
    page.screenshot(path=OUT + "ipad-shipwreck-reef-touch.png")
    check(r1 == 7 and ev("__FF.arc.rex.x") > x0, "iPad: HOP hops up a row and the d-pad hops right on the sandbar (row %s)" % r1)
    check(not errs, "no page/console errors (%s)" % errs[:3])
    br.close()
print("\nFAILED: %d" % len(fails) if fails else "\nALL OK")
sys.exit(1 if fails else 0)
