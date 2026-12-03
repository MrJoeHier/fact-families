# Landmarks 1-9 of the final story plan (Joe 2026-12-01: 8 Crystal Caves = division, 9 Danger Mountain = multiplication) (Port Town Chase, Aboard the Black Factor, The Treasure Hold, Crow's Nest Climb, Shipwreck Reef, Skull Island, Cliffs of Insanity, Crystal Caves) + the campaign order.
# python3 qa/landmarks.test.py [base_url]     env OUT=dir for screenshots (default /tmp/ffqa/)
import sys, os, io, base64, json, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from ffqa import skip_score_flash, wait_contains
from PIL import Image
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18601/"
OUT = os.environ.get("OUT", "/tmp/ffqa/")
os.makedirs(OUT, exist_ok=True)
fails = []
def check(cond, msg):
    print(("  ok  " if cond else "  FAIL ") + msg)
    if not cond: fails.append(msg)
MAPLEG = ["Port Town Chase", "Aboard the Black Factor", "The Treasure Hold", "Crow's Nest Climb", "Shipwreck Reef", "Skull Island", "Cliffs of Insanity", "Crystal Caves", "Danger Mountain", "Shark Lagoon"]   # Joe 2026-12-03: the info bar uses the landmark names
NAMES = ["Port Town Chase", "Aboard the Black Factor", "The Treasure Hold", "Crow's Nest Climb", "Shipwreck Reef", "Skull Island", "Cliffs of Insanity", "Crystal Caves", "Danger Mountain", "Shark Lagoon"]
ENGINES = ["crossing", "runner", "cave", "climb", "crossing", "runner", "climb", "cave", "runner", "crossing"]
OPS = ["add", "sub", "mul", "div", "mixed", "add", "sub", "div", "mul", "mixed"]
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
    check("Landmark 3, level 2" in page.text_content(".tstart"), "title: Continue · Landmark 3, level 2 (%s)" % page.text_content(".tstart"))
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
    check(not any(n in svg for n in MAPLEG) and "Rowboat" not in svg and "RoboDuel" not in svg and page.locator(".mapsvg .stop").count() == 11, "map: numbers only (no leg plaques, no duel name), 11 stops")
    check("Port Town Chase" in page.inner_text("#cine"), "the landmark name is in the map's info bar")
    check(wait_contains(page, "#mstext", "snatched the treasure map") and wait_contains(page, "#mstext", "sails away on his ship", 3000), "stop 1 story banner: Pete snatched the treasure map (Joe's doc text)")
    page.screenshot(path=OUT + "map-landmark-1.png")
    # the Rowboat Duel (stop 11): banner; jumped there with no lives, so a math minute comes first
    ev("__FF.jump(0, 11)"); page.wait_for_timeout(300)
    t = page.inner_text("#cine")
    check("Face off" in t and "Rowboat" not in t and wait_contains(page, "#mstext", "Catch him and duel him for it!") and page.locator('[data-act="stop"]').count() == 1, "stop 11 banner: Face off (no lives yet -> math round button)")
    page.screenshot(path=OUT + "map-rowboat-duel.png")
    ev("__FF.reset(); __FF.guest(); __FF.mapScreen()"); page.wait_for_timeout(200)
    # teacher tools: 11 buttons (10 landmarks + duel)
    ev("__FF.teacherPanel()"); page.wait_for_timeout(200)
    check(page.locator("[data-tpstop]").count() == 11 and "Crossing level 1" in page.inner_text("#overlay-root") and "stand-in" not in page.inner_text("#overlay-root"), "teacher tools list landmarks 1-10 + 11 duel (no stand-in labels)")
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
        check(info[0] == "Level %d: %s (%d of 4)" % (lv, ["Look Both Ways", "Harbor Docks", "Fish Wharf", "Stowaway"][lv - 1], lv), "Port Town Chase level %d title: %s" % (lv, info))
    for lv in (1, 2, 3, 4):
        open_level(2, lv); ev("(sc) => { const a = __FF.arc; a.holdHazards(false); a.teleport(sc, 30); a.steps(60); }", [1, 1, 0, 3][lv - 1])
        canvas("L2-black-factor-%d-%s.png" % (lv, LV2[lv - 1]))
        info = ev("[__FF.arc.layout.title, __FF.arc.layout.skin.scene]")
        check(info[0] == "Level %d: %s (%d of 4)" % (4 + lv, ["The Stern", "The Main Mast", "The Cargo Deck", "The Bow"][lv - 1], lv) and info[1] == ["stern", "mast", "cargo", "bow"][lv - 1], "Black Factor level %d: %s" % (lv, info))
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
    open_level(9, 1, False); ev("() => { const a = __FF.arc; a.steps(80); }")
    check(ev("[__FF.arc.layout.introKind, __FF.arc.K.introFrames !== 200]") == ["prints", True], "the Black Factor intro (Pete runs off) only plays at landmark 2; Danger Mountain has Rex's own line")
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
    check(ev("__FF.G.overlay") == "arcwin" and "Aboard the Black Factor cleared" in t and "Follow him below!" in t, "stage-clear card: Follow him below! (Joe's doc text)")
    page.screenshot(path=OUT + "beat-L2-end-7-card.png")
    page.click('[data-act="arc-next"]'); page.wait_for_timeout(300)
    skip_score_flash(page)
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
        check(info[0] == "Level %d: %s (%d of 4)" % (8 + lv, ["The Lower Hold", "Crate Stacks", "Hammock Ropes", "Cargo Maze"][lv - 1], lv) and info[1] == [1, 1, 2, 2][lv - 1] and info[2] == [1, 1, 0, 0][lv - 1] and info[3] == "hold",
              "Treasure Hold level %d: %s (deckhands, rats)" % (lv, info))
    for lv in (1, 2, 3, 4):
        open_level(4, lv); ev("() => { const a = __FF.arc; a.steps(330); }")
        canvas("L4-crows-nest-%s.png" % LV4[lv - 1])
        info = ev("[__FF.arc.layout.title, __FF.arc.layout.skin.scene, __FF.arc.K.barrelEvery, !!__FF.arc.layout.mop, __FF.arc.K.gullEvery > 0, (__FF.arc.layout.sails || []).length, __FF.arc.K.sway]")
        check(info[0] == "Level %d: %s (%d of 4)" % (12 + lv, ["Lower Rigging", "Broken Ratlines", "Yardarm Gaps", "The Crow's Nest"][lv - 1], lv) and info[1] == "mast" and info[2] == 2 and info[3]
              and info[4] == (lv >= 3) and (info[5] > 0) == (lv == 3) and (info[6] > 0) == (lv == 4), "Crow's Nest level %d: %s (barrels, mop, gulls, sails, sway)" % (lv, info))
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
    check(ev("__FF.arc.layout.intro") is None and not ev("__FF.arc.K.introFrames"), "Treasure Hold level 1: no intro line (Joe cleared it in the doc)")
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
    skip_score_flash(page)
    check(ev("[__FF.J.stop, __FF.J.level, __FF.J.phase]") == [4, 1, "math"], "-> map at landmark 4, Crow's Nest Climb")
    page.screenshot(path=OUT + "map-landmark-4.png")
    check(wait_contains(page, "#mstext", "storm"), "landmark 4 banner: Pete in the crow's nest, a storm is coming")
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
    skip_score_flash(page)
    check(ev("[__FF.J.stop, __FF.J.level, __FF.J.phase]") == [5, 1, "math"], "-> map at landmark 5, Shipwreck Reef")
    page.screenshot(path=OUT + "map-landmark-5.png")
    check(wait_contains(page, "#mstext", "reef"), "landmark 5 banner picks up the crash")

    # ---- 4c. landmark 5: Shipwreck Reef ----
    print("== Shipwreck Reef")
    LV5 = ["1-floating-wreckage", "2-shark-waters", "3-wreckage-field", "4-surf-zone"]
    for lv in (1, 2, 3, 4):
        open_level(5, lv); ev("() => { const a = __FF.arc; a.steps(150); }")
        canvas("L5-shipwreck-reef-%s.png" % LV5[lv - 1])
        info = ev("[__FF.arc.layout.title, __FF.arc.layout.goal.type, __FF.arc.layout.startDeck]")
        check(info == ["Level %d: %s (%d of 4)" % (16 + lv, ["Floating Wreckage", "Shark Waters", "Wreckage Field", "The Surf Zone"][lv - 1], lv), "beach", "wreck"], "Shipwreck Reef level %d: %s" % (lv, info))
    def find_clock(js):
        ev("(js) => { const a = __FF.arc, f = new Function('a', 'c', 'return ' + js); let c = a.clock(); for (let k = 0; k < 3000; k++) if (f(a, c + k)) { a.setClock(c + k); break; } a.holdTraffic(true); }", js)
    open_level(5, 2); find_clock("true"); ev("() => __FF.arc.teleport(2, 10)"); canvas("L5-shipwreck-reef-shark-waters.png")
    open_level(5, 3); find_clock("a.diveState(3, 0, c) === 'warn' && a.diveState(8, 2, c) === 'under'"); ev("() => __FF.arc.teleport(7, 9)"); canvas("L5-shipwreck-reef-wreck-sinking-and-jellyfish.png")
    open_level(5, 4); find_clock("a.waveState(6, c) === 'warn' && a.waveState(3, c) === 'sweep'"); ev("() => __FF.arc.teleport(7, 9)"); canvas("L5-shipwreck-reef-big-waves.png")
    open_level(5, 1, False); ev("() => { const a = __FF.arc; while (a.S.t < 60) a.steps(1); }"); canvas("beat-L5-intro-we-hit-a-reef.png")
    check(ev("__FF.arc.layout.intro") is None, "Shipwreck Reef level 1: no intro line (Joe cleared it in the doc)")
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
    skip_score_flash(page)
    check(ev("[__FF.J.stop, __FF.J.level, __FF.J.phase]") == [6, 1, "math"], "-> map at landmark 6, Skull Island")
    page.screenshot(path=OUT + "map-landmark-6.png")
    check(wait_contains(page, "#mstext", "boot prints"), "landmark 6 banner: pirate boot prints into the jungle")

    # ---- 4d. landmark 6: Skull Island ----
    print("== Skull Island")
    LV6 = ["1-river-crossing", "2-rope-bridges", "3-jungle-gauntlet", "4-boar-charge"]; SHOT6 = [2, 2, 1, 3]
    for lv in (1, 2, 3, 4):
        open_level(6, lv); ev("(sc) => { const a = __FF.arc; a.teleport(sc, 20); a.tick(100); }", SHOT6[lv - 1])
        canvas("L6-skull-island-%s.png" % LV6[lv - 1])
        info = ev("[__FF.arc.layout.title, __FF.arc.layout.skin.scene, __FF.arc.layout.screens.length]")
        check(info == ["Level %d: %s (%d of 4)" % (20 + lv, ["River Crossing", "Rope Bridges", "Jungle Gauntlet", "Boar Charge"][lv - 1], lv), ["river", "bridge", "jungle", "ruins"][lv - 1], 6], "Skull Island level %d: %s" % (lv, info))
    # every coin can be reached (search bot with hazards held, starting from the left of the coin's screen), and none by just running the trail
    COIN_BOT = r"""(i) => { const a = __FF.arc, c = a.coinList[i]; a.holdHazards(true); a.clearBarrels(); a.coinList.forEach(q => { q.got = false; }); a.S.coins = 0; a.S.lives = 99;
      a.teleport(c.scr, 8); a.rex.inv = 999; const ACTS = [[], ["right"], ["left"], ["right", "jump"], ["jump"], ["left", "jump"]];
      const d = () => Math.abs(a.screen() - c.scr) * 300 + Math.hypot(a.rex.x - c.x, (a.rex.y - 8) - c.y);
      let beam = [{ sn: a.snapshot() }];
      for (let k = 0; k < 160; k++) { const next = [], seen = new Set();
        for (const st of beam) for (const act of ACTS) { a.restore(st.sn); a.input.left = act.includes("left"); a.input.right = act.includes("right"); a.input.jump = false; if (act.includes("jump")) a.pressJump();
          for (let t = 0; t < 6; t++) { a.tick(1); if (c.got) return { ok: true, k }; }
          if (a.S.mode !== "play") continue; const key = a.screen() + "|" + Math.round(a.rex.x / 2) + "|" + Math.round(a.rex.y / 2) + "|" + a.rex.state + "|" + Math.round(a.S.frame % 240 / 12); if (seen.has(key)) continue; seen.add(key); next.push({ sn: a.snapshot(), h: d() }); }
        if (!next.length) return { ok: false, stuck: k }; next.sort((p, q) => p.h - q.h); beam = next.slice(0, 60); }
      return { ok: false }; }"""
    WALK6 = r"""() => { const a = __FF.arc, lay = a.layout; a.holdHazards(true); a.clearBarrels(); a.coinList.forEach(q => { q.got = false; }); a.S.coins = 0; a.S.lives = 99;
      for (let s = 0; s < lay.screens.length; s++) { a.teleport(s, 4); a.rex.inv = 999; a.input.right = true; let n = 0; while (a.screen() === s && a.S.mode === 'play' && n++ < 600) a.tick(1); a.input.right = false; if (a.S.mode !== 'play') { a.S.mode = 'play'; } }
      return a.coinList.filter(q => q.got).map(q => [q.scr, q.x, q.y]); }"""
    for lv in (1, 2, 3, 4):
        open_level(6, lv)
        walked = ev(WALK6)
        n = ev("__FF.arc.coinList.length"); miss = []
        for i in range(n):
            open_level(6, lv); r = ev(COIN_BOT, i)
            if not r["ok"]: miss.append((i, ev("(i) => { const c = __FF.arc.coinList[i]; return [c.scr, c.x, c.y]; }", i), r))
        check(not miss and n == 12, "Skull Island level %d: all %d coins reachable by the search bot %s" % (lv, n, miss))
        check(walked == [], "Skull Island level %d: running straight along the trail collects no coins %s" % (lv, walked))
    B = "__FF.arc.snapshot().barrels"
    # quicksand: Rex wades at less than half speed and jumps lower, and it never costs a life
    open_level(6, 1)
    r = ev("""() => { const a = __FF.arc; a.holdHazards(true); a.teleport(0, 40); a.input.right = true; a.tick(20); const v1 = a.rex.x; a.tick(20); const fast = a.rex.x - v1; a.input.right = false;
      a.teleport(0, 90); a.input.right = true; a.tick(1); const q0 = a.rex.x; a.tick(20); const slow = a.rex.x - q0; a.input.right = false; const inQ = a.rex.quick;
      a.teleport(0, 30); a.pressJump(); let top1 = 999; for (let k = 0; k < 40; k++) { a.tick(1); top1 = Math.min(top1, a.rex.y); }
      a.teleport(0, 110); a.tick(1); a.pressJump(); let top2 = 999; for (let k = 0; k < 40; k++) { a.tick(1); top2 = Math.min(top2, a.rex.y); }
      a.teleport(0, 110); a.tick(1); return { fast: +fast.toFixed(1), slow: +slow.toFixed(1), inQ, jump: Math.round(a.DECK - top1), qjump: Math.round(a.DECK - top2), mode: a.S.mode }; }""")
    canvas("L6-skull-island-quicksand.png")
    check(r["inQ"] and r["slow"] < r["fast"] * 0.5 and r["qjump"] == 0 and r["jump"] > 10 and r["mode"] == "play", "quicksand slows Rex and he cannot jump in it (Dec 2 pm, was: jumps lower), no life lost (%s)" % r)
    # drifting logs on the river carry Rex; missing them = SPLASH
    open_level(6, 1)
    r = ev("""() => { const a = __FF.arc; a.holdHazards(true); a.teleport(2, 20); const fl = a.layout.screens[2].floats[0];
      let n = 0; while (n++ < 400) { a.tick(1); const s = a.snapshot(); } 
      // stand on log 1 in the middle and ride it for 2 s
      const span = fl.x2 - fl.w - fl.x1; let k = 0; for (; k < 400; k++) { const fx = fl.x1 + span * (0.5 - 0.5 * Math.cos(2 * Math.PI * (a.S.frame + 1 + (fl.phase || 0)) / fl.period)); if (fx < fl.x1 + 4) break; a.tick(1); }
      a.teleport(2, fl.x1 + fl.w / 2 + 2); a.rex.y = a.DECK - 1; const x0 = a.rex.x; let alive = true; for (let i = 0; i < 100; i++) { a.tick(1); if (a.S.mode !== 'play') { alive = false; break; } }
      const moved = Math.round(a.rex.x - x0); a.teleport(2, 160); a.rex.y = a.DECK - 1; let m = 0; const fx0 = a.snapshot(); for (let i = 0; i < 30 && a.S.mode === 'play'; i++) a.tick(1);
      return { alive, moved, mode: a.S.mode, text: a.S.dieText }; }""")
    check(r["alive"] and r["moved"] > 15, "a drifting log carries Rex across the river (%s)" % r)
    open_level(6, 1); ev("() => { const a = __FF.arc; a.holdHazards(true); a.teleport(1, 60); a.tick(4); }"); canvas("L6-skull-island-stepping-stones.png")
    r = ev("() => { const a = __FF.arc; a.holdHazards(true); a.teleport(1, 92); let n = 0; while (a.S.mode === 'play' && n++ < 60) a.tick(1); return [a.S.mode, a.S.dieText]; }")
    check(r == ["dying", "SPLASH!"], "falling in the river between the stones = SPLASH (%s)" % r)
    # rope bridge: the deck sways under Rex; a missing plank drops him (OOPS)
    open_level(6, 2)
    r = ev("""() => { const a = __FF.arc; a.holdHazards(true); a.teleport(1, 70); const ys = []; for (let k = 0; k < 150; k++) { a.tick(1); ys.push(a.rex.y); } const alive = a.S.mode === 'play';
      a.teleport(1, 107); let n = 0; while (a.S.mode === 'play' && n++ < 80) a.tick(1); return { sway: +(Math.max(...ys) - Math.min(...ys)).toFixed(1), low: +(Math.max(...ys) - a.DECK).toFixed(1), alive, mode: a.S.mode, text: a.S.dieText }; }""")
    check(r["alive"] and r["sway"] > 2 and r["mode"] == "dying" and r["text"] == "OOPS!", "the rope bridge sways under Rex; a missing plank = OOPS (%s)" % r)
    open_level(6, 2); ev("() => { const a = __FF.arc; a.holdHazards(true); a.teleport(2, 60); a.tick(30); }"); canvas("L6-skull-island-rope-bridge.png")
    # monkeys drop coconuts from the branch, which then roll along the trail
    open_level(6, 2)
    r = ev("""() => { const a = __FF.arc, m = a.layout.screens[0].monkeys[0]; a.teleport(0, 20); let first = null, n = 0, shot = false;
      while (n++ < 600) { a.tick(1); a.rex.inv = 99; const bl = a.snapshot().barrels.find(b => b.live); if (bl && !first) first = { x: Math.round(bl.x), y: Math.round(bl.y) }; if (bl && bl.y > a.DECK - 6) { return { first, rolled: Math.round(m.x - bl.x), n }; } } return { first, n }; }""")
    m6 = ev("__FF.arc.layout.screens[0].monkeys[0]")
    check(r.get("first") and abs(r["first"]["x"] - m6["x"]) < 4 and r["first"]["y"] < 140, "a monkey drops a coconut from its branch (%s)" % r)
    open_level(6, 2); ev("() => { const a = __FF.arc; a.teleport(0, 20); let n = 0; while (n++ < 600) { a.tick(1); a.rex.inv = 99; const bl = a.snapshot().barrels.find(b => b.live); if (bl && bl.y > 150) break; } }"); canvas("L6-skull-island-monkey-coconut.png")
    # the boar: a "!" warning, then it charges in from the right; touching it = BONK, jumping it is fine
    open_level(6, 4)
    r = ev("""() => { const a = __FF.arc; a.teleport(0, 100); a.rex.inv = 0; let warned = -1, live = -1, n = 0;
      while (a.S.mode === 'play' && n++ < 800) { const bs = a.snapshot().barrels; if (warned < 0 && bs.some(b => !b.live && b.delay < 45)) warned = n; if (live < 0 && bs.some(b => b.live)) live = n; a.tick(1); }
      return { warned, live, mode: a.S.mode, text: a.S.dieText }; }""")
    check(r["warned"] > 0 and r["live"] - r["warned"] >= 40 and r["mode"] == "dying" and r["text"] == "BONK!", "boar: the '!' shows first, then it charges; touching it = BONK (%s)" % r)
    open_level(6, 4); ev("() => { const a = __FF.arc; a.teleport(0, 40); let n = 0; while (n++ < 400) { a.rex.inv = 99; const bs = a.snapshot().barrels; if (bs.some(b => !b.live && b.delay < 30)) break; a.tick(1); } }"); canvas("L6-skull-island-boar-warning.png")
    ev("() => { const a = __FF.arc; let n = 0; while (n++ < 400) { a.rex.inv = 99; const bs = a.snapshot().barrels; if (bs.some(b => b.live && b.x < 150)) break; a.tick(1); } }"); canvas("L6-skull-island-boar-charge.png")
    # intro: boot prints, "Let's go!"; a JUMP tap skips it
    open_level(6, 1, False); ev("() => { const a = __FF.arc; while (a.S.t < 60) a.steps(1); }"); canvas("beat-L6-intro-boot-prints-lets-go.png")
    check(ev("__FF.arc.S.mode") == "ready" and "LET'S GO" in ev("__FF.arc.layout.intro"), "Skull Island level 1 intro: 'Pirate boot prints... Let's go!'")
    ev("() => { const a = __FF.arc; a.steps(5); a.pressJump(); a.steps(1); }")
    check(ev("[__FF.arc.S.mode, __FF.arc.rex.state]") == ["play", "ground"], "a JUMP tap skips the Skull Island intro (and doesn't make Rex jump)")
    # level 4 end in the real journey: Skull Rock, Pete climbs up the vines, Rex: he's climbing the cliffs!
    ev("""(() => { __FF.reset(); __FF.guest(); Object.assign(__FF.J, { op: 0, stop: 6, level: 4, phase: 'arcade', lives: 3, carry: 0, lastCarry: 0, done: false }); __FF.Progress.save(); __FF.arcadeScreen(); })()""")
    page.wait_for_timeout(300); ev("__FF.arc.pause()")
    ev("() => { const a = __FF.arc; let n = 0; while (a.S.mode !== 'play' && n++ < 400) a.steps(1); a.holdHazards(true); a.teleport(5, 120); a.input.right = true; let k = 0; while (a.S.mode === 'play' && k++ < 200) a.steps(1); a.input.right = false; }")
    check(ev("__FF.arc.S.mode") == "win", "reaching Skull Rock wins Boar Charge")
    for t, nm in ((20, "1-catch-me-at-the-top"), (90, "2-pete-climbs-the-vines"), (170, "3-hes-climbing-the-cliffs"), (285, "4-stage-clear")):
        ev("(t) => { const a = __FF.arc; while (a.S.t < t && !a.S.ended) a.steps(1); }", t); canvas("beat-L6-end-%s.png" % nm)
    ev("() => __FF.arc.resume()"); page.wait_for_timeout(2200)
    t = page.inner_text("#overlay-root")
    check(ev("__FF.G.overlay") == "arcwin" and "Skull Island cleared" in t and "Cliffs of Insanity" in t, "stage-clear card: the boot prints led to the Cliffs of Insanity")
    page.screenshot(path=OUT + "beat-L6-end-5-card.png")
    page.click('[data-act="arc-next"]'); page.wait_for_timeout(300)
    skip_score_flash(page)
    check(ev("[__FF.J.stop, __FF.J.level, __FF.J.phase]") == [7, 1, "math"], "-> map at landmark 7, Cliffs of Insanity")
    page.screenshot(path=OUT + "map-landmark-7.png")
    check(wait_contains(page, "#mstext", "Cliffs of Insanity"), "landmark 7 banner: the trail ends at the Cliffs of Insanity")

    # ---- Landmark 7: Cliffs of Insanity (climb, subtraction), 4 levels up the face of Skull Rock beside the waterfall ----
    print("== landmark 7: Cliffs of Insanity")
    LV7 = ["1-mossy-ledges", "2-broken-cliff-face", "3-beside-the-waterfall", "4-up-to-the-skull"]
    T7 = ["Mossy Ledges", "Broken Cliff Face", "Beside the Waterfall", "Up to the Skull"]
    for lv in (1, 2, 3, 4):
        open_level(7, lv)
        info = ev("(() => { const a = __FF.arc, L = a.layout; return { title: L.title, scene: L.skin.scene, crumble: a.floors.filter(f => f.crumble).length, spray: (L.spray || []).length, coco: a.K.cocoEvery, exit: L.capExit }; })()")
        check(info["title"] == "Level %d: %s (%d of 4)" % (24 + lv, T7[lv - 1], lv) and info["scene"] == "cliff", "level %d is %s on the Skull Rock cliff (%s)" % (lv, T7[lv - 1], info))
        ev("() => { const a = __FF.arc; a.rex.inv = 9999; a.steps(260); }"); canvas("L7-cliffs-%s.png" % LV7[lv - 1])
    # boulders: Pete rolls rocks (boulder sprite on the cliff), level 1 is slow
    open_level(7, 1)
    r = ev("(() => { const a = __FF.arc; a.rex.inv = 9999; let n = 0; while (n++ < 600 && !a.S.balls.length) a.steps(1); return [a.S.balls.length, a.K.ballSpeed, a.layout.skin.boulders]; })()")
    check(r[0] > 0 and r[1] < 0.9 and r[2], "Mossy Ledges: Pete rolls boulders down (Dec 2 pm: faster than before, still the gentlest level) (%s)" % r)
    # crumbly ledges: stand still -> shakes, then drops Rex to the ledge below (no life lost), and grows back
    open_level(7, 2)
    r = ev("""(() => { const a = __FF.arc; a.holdThrows(true); a.clearBalls(); a.rex.inv = 99999; const i = a.floors.findIndex(f => f.crumble), f = a.floors[i]; a.teleport((f.x1 + f.x2) / 2, i);
      const lives = a.S.lives; a.steps(70); const shake = a.S.crT[i]; a.steps(60); const gone = a.gone(i); a.steps(60); const fell = a.rex.floor !== i;
      let n = 0; while (a.gone(i) && n++ < 600) a.steps(1); return { i, shake, gone, fell, back: !a.gone(i), lives: a.S.lives === lives, mode: a.S.mode }; })()""")
    check(r["gone"] and r["fell"] and r["back"] and r["lives"] and r["mode"] == "play", "cracked ledge crumbles under Rex, he drops a ledge without losing a life, and it grows back (%s)" % r)
    open_level(7, 2); ev("() => { const a = __FF.arc; a.holdThrows(true); a.clearBalls(); const i = a.floors.findIndex(f => f.crumble), f = a.floors[i]; a.teleport((f.x1 + f.x2) / 2, i); a.steps(100); }")
    canvas("L7-cliffs-crumbling-ledge.png")
    r = ev("(() => { const a = __FF.arc; const i = a.floors.findIndex(f => f.crumble); a.steps(40); return a.gone(i); })()"); canvas("L7-cliffs-ledge-crumbled.png")
    # waterfall spray: warns, then blasts; on a vine in the spray Rex is pushed down and can't climb
    open_level(7, 3)
    r = ev("""(() => { const a = __FF.arc; a.holdThrows(true); a.clearBalls(); const sp = a.layout.spray[0], L = a.layout.ladders.find(q => Math.abs(q.x - sp.x) < 6 && !q.broken);
      const seen = []; let n = 0; while (a.sprayState(0) !== 'off' && n++ < 600) a.steps(1); while (a.sprayState(0) !== 'warn' && n++ < 1200) a.steps(1); seen.push(a.sprayState(0));
      a.teleport(L.x, L.a); a.input.up = true; a.steps(12); const climbing = a.rex.state; while (a.sprayState(0) !== 'on' && n++ < 1800) { a.steps(1); a.input.up = true; } seen.push(a.sprayState(0));
      const y0 = a.rex.y; a.steps(20); const y1 = a.rex.y; a.input.up = false;
      return { seen, climbing, y0, y1, st: a.rex.state }; })()""")
    check(r["seen"] == ["warn", "on"] and r["climbing"] == "climb" and r["y1"] > r["y0"] + 4, "waterfall spray: drips warn first, then the blast pushes Rex down the vine even holding up (%s)" % r)
    canvas("L7-cliffs-waterfall-spray.png")
    # coconuts: bounce at different heights each hop (seeded, so the bot proof is repeatable)
    open_level(7, 3)
    r = ev("""(() => { const a = __FF.arc; a.rex.inv = 9999; const hs = new Set(); let n = 0, coco = 0; while (n++ < 1500) { a.steps(1); a.S.balls.forEach(b => { if (b.coco) { coco++; hs.add(Math.round(b.bh)); } }); if (hs.size > 3) break; } return { coco, heights: [...hs] }; })()""")
    check(r["coco"] > 0 and len(r["heights"]) >= 3, "Beside the Waterfall: coconuts bounce at different heights (%s)" % r["heights"])
    ev("() => { const a = __FF.arc; let n = 0; while (n++ < 400 && !a.S.balls.some(b => b.coco && b.y > 100)) a.steps(1); }"); canvas("L7-cliffs-bouncing-coconut.png")
    # intro: "The trail ends at Skull Rock! Up the vines!"; a JUMP tap skips it
    open_level(7, 1, False); ev("() => { const a = __FF.arc; while (a.S.t < 60) a.steps(1); }"); canvas("beat-L7-intro-trail-ends-at-skull-rock.png")
    check(ev("__FF.arc.S.mode") == "ready" and "CLIFFS OF INSANITY" in ev("__FF.arc.layout.intro"), "Cliffs level 1 intro: 'The trail ends at the Cliffs of Insanity! Up the vines!'")
    ev("() => { const a = __FF.arc; a.steps(5); a.pressJump(); a.steps(1); }")
    check(ev("[__FF.arc.S.mode, __FF.arc.rex.state]") == ["play", "ground"], "a JUMP tap skips the Cliffs intro (and doesn't make Rex jump)")
    # level 4 end in the real journey: Pete runs into the cave in the skull's mouth
    ev("""(() => { __FF.reset(); __FF.guest(); Object.assign(__FF.J, { op: 0, stop: 7, level: 4, phase: 'arcade', lives: 3, carry: 0, lastCarry: 0, done: false }); __FF.Progress.save(); __FF.arcadeScreen(); })()""")
    page.wait_for_timeout(300); ev("__FF.arc.pause()")
    ev("() => { const a = __FF.arc; let n = 0; while (a.S.mode !== 'play' && n++ < 400) a.steps(1); a.holdThrows(true); a.clearBalls(); const L = a.layout.ladders.find(q => q.b === a.layout.goalFloor && !q.broken); a.teleport(L.x, L.a); a.input.up = true; let k = 0; while (a.S.mode === 'play' && k++ < 400) a.steps(1); a.input.up = false; }")
    check(ev("__FF.arc.S.mode") == "win", "climbing up to the skull's mouth wins Up to the Skull")
    for t, nm in ((20, "1-never-find-me-in-here"), (60, "2-pete-runs-into-the-skull"), (150, "3-he-ran-into-the-skull"), (290, "4-stage-clear")):
        ev("(t) => { const a = __FF.arc; while (a.S.t < t && !a.S.ended) a.steps(1); }", t); canvas("beat-L7-end-%s.png" % nm)
    ev("() => __FF.arc.resume()"); page.wait_for_timeout(2400)
    t = page.inner_text("#overlay-root")
    check(ev("__FF.G.overlay") == "arcwin" and "Cliffs of Insanity cleared" in t and "Crystal Cave" in t, "stage-clear card: Pete ran into the Crystal Cave (%s)" % t[:120].replace("\n", " "))
    page.screenshot(path=OUT + "beat-L7-end-5-card.png")
    page.click('[data-act="arc-next"]'); page.wait_for_timeout(300)
    skip_score_flash(page)
    check(ev("[__FF.J.stop, __FF.J.level, __FF.J.phase]") == [8, 1, "math"], "-> map at landmark 8, Crystal Caves")
    page.screenshot(path=OUT + "map-landmark-8.png")
    check(wait_contains(page, "#mstext", "Gorilla"), "landmark 8 banner: watch out for the Gorilla Guardians")

    # ---- Landmark 8: Crystal Caves (cave, multiplication), 4 levels in the glowing caves under Danger Mountain ----
    print("== landmark 8: Crystal Caves")
    LV8 = ["1-glowing-tunnels", "2-crisscross-tunnels", "3-the-crystal-room", "4-the-ruby-chamber"]
    T8 = ["Glowing Tunnels", "Crisscross Tunnels", "The Crystal Room", "The Ruby Chamber"]
    for lv in (1, 2, 3, 4):
        open_level(8, lv)
        # Joe 2026-12-02: The Crystal Room (L3) gets a bat so it is harder than Crisscross (L2)
        info = ev("(() => { const a = __FF.arc, L = a.layout; return { title: L.title, scene: L.skin.scene, gorillas: a.guards().filter(g => g.kind === 'gorilla').length, bats: a.guards().filter(g => g.kind === 'bat').length, ruby: a.gold.filter(g => g.ruby).length}; })()")
        check(info["title"] == "Level %d: %s (%d of 4)" % (28 + lv, T8[lv - 1], lv) and info["scene"] == "crystal" and info["gorillas"] == [1, 1, 2, 2][lv - 1] and info["bats"] == [0, 2, 1, 1][lv - 1] and info["ruby"] == (1 if lv == 4 else 0),
              "level %d is %s in the crystal caves (%s)" % (lv, T8[lv - 1], info))
        ev("() => { const a = __FF.arc; a.rex.inv = 9999; a.tick(200); }"); canvas("L8-crystal-caves-%s.png" % LV8[lv - 1])
    # Gorilla Guardians fall into dug holes, grumble and climb back out
    open_level(8, 1)
    r = ev("""(() => { const a = __FF.arc, g = a.guards()[0]; a.rex.inv = 9999; a.teleport(5, 5); a.rex.face = -1; a.tick(200); const dug = a.pressDig(-1); a.tick(16); a.placeGuard(0, 4, 5);
      let trapped = false, out = false, n = 0; a.rex.inv = 9999;
      while (n++ < 900) { a.tick(1); if (g.trap > 0) trapped = true; if (trapped && g.trap <= 0 && g.r === 5) { out = true; break; } } return { dug, trapped, out, mode: a.S.mode }; })()""")
    check(r["dug"] and r["trapped"] and r["out"], "Gorilla Guardian drops into a dug hole (BOO HOO HOO!) and climbs back out (%s)" % r)
    open_level(8, 1); ev("() => { const a = __FF.arc, g = a.guards()[0]; a.teleport(5, 5); a.rex.face = -1; a.tick(200); a.pressDig(-1); a.tick(16); a.placeGuard(0, 4, 5); a.rex.inv = 9999; let n = 0; while (!(g.trap > 0) && n++ < 400) a.tick(1); a.tick(10); }")
    canvas("L8-crystal-caves-gorilla-grumble.png")
    # hard stone can't be dug, dirt can
    open_level(8, 1)
    r = ev("(() => { const a = __FF.arc; a.holdGuards(true); a.teleport(9, 8); a.tick(2); const stone = a.pressDig(1); a.teleport(7, 8); a.tick(30); const dirt = a.pressDig(1); return { stone, dirt, tile: [a.rules.tile(10, 9), a.rules.tile(8, 9)] }; })()")
    check(not r["stone"] and r["dirt"], "hard stone can't be dug, the dirt next to it can (%s)" % r)
    # bats: a fixed flight path along their row (back and forth), never trapped, touching one = BONK
    open_level(8, 2)
    r = ev("""(() => { const a = __FF.arc, bat = a.guards().find(g => g.kind === 'bat'); a.teleport(13, 12); a.rex.inv = 9999; const rows = new Set(), cols = new Set(); let n = 0;
      while (n++ < 1400) { a.tick(1); rows.add(bat.r); cols.add(bat.c); } return { rows: [...rows], span: Math.max(...cols) - Math.min(...cols), trap: bat.trap }; })()""")
    check(len(r["rows"]) == 1 and r["span"] >= 8 and not r["trap"], "cave bat flies back and forth along its own row (%s)" % r)
    open_level(8, 2)
    r = ev("""(() => { const a = __FF.arc, bat = a.guards().find(g => g.kind === 'bat'); a.guards().forEach(g => { if (g.kind === 'gorilla') g.poof = 1e6; }); a.rex.inv = 0;
      a.teleport(bat.c + bat.dir * 2, bat.r); let n = 0; while (a.S.mode === 'play' && n++ < 400) a.tick(1); return { mode: a.S.mode, text: a.S.dieText }; })()""")
    check(r["mode"] == "dying" and r["text"] == "BONK!", "touching a bat = BONK (%s)" % r)
    open_level(8, 2); ev("() => { const a = __FF.arc; a.rex.inv = 9999; a.tick(260); }"); canvas("L8-crystal-caves-bats.png")
    # the ruby chest: taking it lights up the crystal steps (solid before, a ladder after)
    open_level(8, 4)
    r = ev("""(() => { const a = __FF.arc; a.holdGuards(true); const before = [a.rules.isSolid(9, 10), a.rules.isLadder(9, 10)]; const k = a.gold.find(g => g.ruby);
      a.teleport(k.c, k.r); a.tick(2); const after = [a.rules.isSolid(9, 10), a.rules.isLadder(9, 10)]; return { before, after, got: k.got, open: a.rubyOpen() }; })()""")
    check(r["before"] == [True, False] and r["after"] == [False, True] and r["got"] and r["open"], "grabbing the ruby chest turns the crystal stone into crystal steps to climb out (%s)" % r)
    ev("() => { const a = __FF.arc; a.teleport(8, 13); a.tick(20); }"); canvas("L8-crystal-caves-ruby-chest-crystal-steps.png")
    # intro: "Watch out for the Gorilla Guardians!"; a tap skips it
    open_level(8, 1, False); ev("() => { const a = __FF.arc; while (a.S.t < 60) a.steps(1); }"); canvas("beat-L8-intro-watch-out-for-the-gorillas.png")
    check(ev("__FF.arc.S.mode") == "ready" and "GORILLA GUARDIANS" in ev("__FF.arc.layout.intro"), "Crystal Caves level 1 intro: 'Watch out for the Gorilla Guardians!'")
    ev("() => { const a = __FF.arc; a.steps(5); a.pressDig(1); a.steps(2); }")
    check(ev("__FF.arc.S.mode") == "play", "a DIG tap skips the Crystal Caves intro")
    # level 4 end in the real journey: Rex on top of the mountain with the rubies, the parrot takes them to Pete, Pete laughs and runs off
    ev("""(() => { __FF.reset(); __FF.guest(); Object.assign(__FF.J, { op: 0, stop: 8, level: 4, phase: 'arcade', lives: 3, carry: 0, lastCarry: 0, done: false }); __FF.Progress.save(); __FF.arcadeScreen(); })()""")
    page.wait_for_timeout(300); ev("__FF.arc.pause()")
    ev("() => { const a = __FF.arc; let n = 0; while (a.S.mode !== 'play' && n++ < 400) a.steps(1); a.holdGuards(true); a.gold.forEach(g => g.got = true); a.applyCollected([]); a.teleport(6, 1); a.input.up = true; let k = 0; while (a.S.mode === 'play' && k++ < 200) a.steps(1); a.input.up = false; }")
    check(ev("__FF.arc.S.mode") == "win", "out the top of the Ruby Chamber with the chest wins")
    seen = []
    for t, nm in ((60, "1-hooray-i-got-the-ruby-treasure"), (185, "2-parrot-ill-take-that-squawk"), (240, "3-parrot-flies-to-the-rock"), (320, "4-pete-ha-ha-ha-thanks-for-extracting"), (450, "5-pete-runs-off"), (560, "6-got-to-catch-pirate-pete"), (600, "7-stage-clear")):
        ev("(t) => { const a = __FF.arc; while (a.S.t < t && !a.S.ended) a.steps(1); }", t); canvas("beat-L8-end-%s.png" % nm); seen.append(ev("__FF.arc.peteWin()"))
    check([q["chest"] for q in seen[:4]] == ["rex", "parrot", "parrot", "pete"] and seen[3]["x"] < 176 and not seen[5]["visible"],
          "ending: Rex holds the chest, the parrot takes it to Pete, who steps out from behind the rock and runs off (%s)" % [(q["chest"], round(q["x"]), q["visible"]) for q in seen])
    ev("() => __FF.arc.resume()"); page.wait_for_timeout(2400)
    t = page.inner_text("#overlay-root")
    check(ev("__FF.G.overlay") == "arcwin" and "Crystal Caves cleared" in t and "parrot" in t, "stage-clear card: the parrot snatched the rubies and gave them to Pete (%s)" % t[:120].replace("\n", " "))
    page.screenshot(path=OUT + "beat-L8-end-8-card.png")
    page.click('[data-act="arc-next"]'); page.wait_for_timeout(300)
    skip_score_flash(page)
    check(ev("[__FF.J.stop, __FF.J.level, __FF.J.phase]") == [9, 1, "math"], "-> map at landmark 9, Danger Mountain")
    page.screenshot(path=OUT + "map-landmark-9.png")
    check(wait_contains(page, "#mstext", "sneaky parrot"), "landmark 9 banner: that sneaky parrot gave the rubies to Pete")

    # ---- Landmark 9: Danger Mountain (runner), 4 levels down the mountain to Shark Lagoon ----
    print("== landmark 9: Danger Mountain")
    LV9 = ["1-jungle-trail", "2-rocky-slope", "3-canyon-crossing", "4-the-mud-slide"]
    T9 = ["Jungle Trail", "Rocky Canyon", "Canyon Crossing", "The Mud Slide"]   # Joe 2026-12-03 doc: Rocky Canyon
    for lv in (1, 2, 3, 4):
        open_level(9, lv); ev("() => { const a = __FF.arc; a.holdHazards(true); a.teleport(1, 30); a.tick(4); }"); canvas("L9-danger-mountain-%s.png" % LV9[lv - 1])
        info = ev("[__FF.arc.layout.title, !!__FF.arc.layout.skin.mountain, __FF.arc.layout.skin.scene, __FF.arc.layout.screens.length, __FF.arc.coinList.length]")
        check(info == ["Level %d: %s (%d of 4)" % (32 + lv, T9[lv - 1], lv), True, ["trail", "rocky", "canyon", "mud"][lv - 1], 6, 12], "Danger Mountain level %d: %s" % (lv, info))
        walked = ev(WALK6); miss = []
        for i in range(8):
            open_level(9, lv); r = ev(COIN_BOT, i)
            if not r["ok"]: miss.append((i, ev("(i) => { const c = __FF.arc.coinList[i]; return [c.scr, c.x, c.y]; }", i), r))
        check(not miss, "Danger Mountain level %d: all 12 coins reachable by the search bot %s" % (lv, miss))
        check(walked == [], "Danger Mountain level %d: running straight down the trail collects no coins %s" % (lv, walked))
    # vipers: coiled (rest) -> hiss (SSS!) -> lunge; standing in front of a lunge = OUCH! and a life; jumping a coiled viper is fine
    open_level(9, 1)
    r = ev("""() => { const a = __FF.arc, v = a.layout.screens[0].vipers[0]; const seq = []; for (let f = 0; f < v.period; f++) { const st = a.viperState(0, f); if (seq[seq.length - 1] !== st) seq.push(st); }
      let f = 0; while (a.viperState(0, a.S.frame) !== 'rest' || a.viperState(0, a.S.frame + 30) !== 'rest') { a.tick(1); if (f++ > 400) break; }
      a.teleport(0, v.x - 22); a.rex.inv = 0; a.pressJump(); a.input.right = true; let k = 0; while (k++ < 40 && a.S.mode === 'play') a.tick(1); a.input.right = false; const jumped = a.S.mode === 'play' && a.rex.x > v.x;
      a.teleport(0, v.x - 12); a.rex.inv = 0; k = 0; while (a.S.mode === 'play' && k++ < 400) a.tick(1); return { seq, jumped, mode: a.S.mode, text: a.S.dieText }; }""")
    check(r["seq"][:3] == ["rest", "hiss", "lunge"] and r["jumped"] and r["mode"] == "dying" and r["text"] == "OUCH!", "viper: coiled -> hiss -> lunge; jump it while coiled, a lunge = OUCH! (%s)" % r)
    open_level(9, 1); ev("() => { const a = __FF.arc; a.teleport(0, 60); a.rex.inv = 99; let k = 0; while (a.viperState(0) !== 'lunge' && k++ < 400) { a.tick(1); a.rex.inv = 99; } a.tick(6); }"); canvas("L9-danger-mountain-viper-lunge.png")
    # falling rocks: the shadow grows first (warning), then the rock drops; under it = BONK!
    open_level(9, 2)
    r = ev("""() => { const a = __FF.arc, fl = a.layout.screens[0].falls[0]; let shadow = -1, fall = -1;
      for (let f = 0; f < fl.period * 2; f++) { const st = a.fallState(0, f).st; if (shadow < 0 && st === 'shadow') shadow = f; if (shadow >= 0 && fall < 0 && st === 'fall') fall = f; }
      a.teleport(0, fl.x); a.rex.inv = 0; let k = 0; while (a.S.mode === 'play' && k++ < 500) a.tick(1); return { warn: fall - shadow, mode: a.S.mode, text: a.S.dieText }; }""")
    check(r["warn"] >= 40 and r["mode"] == "dying" and r["text"] == "BONK!", "falling rock: a shadow warns first (%s frames), then BONK! (%s)" % (r["warn"], r))
    open_level(9, 2); ev("() => { const a = __FF.arc; a.teleport(0, 40); let k = 0; while (a.fallState(0).st !== 'shadow' && k++ < 400) { a.tick(1); a.rex.inv = 99; } a.tick(30); a.rex.inv = 99; }"); canvas("L9-danger-mountain-rock-shadow.png")
    # rolling boulders: touching one = BONK (a life)
    open_level(9, 2)
    r = ev("""() => { const a = __FF.arc; a.teleport(2, 40); a.rex.inv = 0; let k = 0, seen = false; while (a.S.mode === 'play' && k++ < 900) { if (a.snapshot().barrels.some(b => b.live)) seen = true; a.tick(1); }
      return { seen, mode: a.S.mode, kind: a.layout.screens[2].barrels.kind }; }""")
    check(r["seen"] and r["mode"] == "dying" and r["kind"] == "boulder", "a boulder rolls down the slope; touching it costs a life (%s)" % r)
    open_level(9, 2); ev("() => { const a = __FF.arc; a.teleport(2, 30); let n = 0; while (n++ < 600) { a.rex.inv = 99; const bs = a.snapshot().barrels; if (bs.some(b => b.live && b.x < 160)) break; a.tick(1); } }"); canvas("L9-danger-mountain-boulder.png")
    # canyon: rope bridges sway; missing planks = OOPS
    open_level(9, 3)
    r = ev("() => { const a = __FF.arc, br = a.layout.screens[1].bridges[0]; a.holdHazards(true); a.teleport(1, br.gaps[0][0] + 8); let n = 0; while (a.S.mode === 'play' && n++ < 80) a.tick(1); return [a.S.mode, a.S.dieText]; }")
    check(r == ["dying", "OOPS!"], "Canyon Crossing: a missing plank on the rope bridge = OOPS (%s)" % r)
    open_level(9, 3); ev("() => { const a = __FF.arc; a.holdHazards(true); a.teleport(2, 60); a.tick(30); }"); canvas("L9-danger-mountain-canyon-bridge.png")
    # the mud slide: Rex keeps sliding downhill even with no keys held, and only slows a little when pushing back
    open_level(9, 4)
    r = ev("""() => { const a = __FF.arc; a.holdHazards(true); a.teleport(0, 20); a.tick(2); const x0 = a.rex.x; a.tick(20); const idle = a.rex.x - x0;
      a.teleport(0, 20); a.tick(2); a.input.left = true; const x1 = a.rex.x; a.tick(20); a.input.left = false; const back = a.rex.x - x1; return { idle: +idle.toFixed(1), back: +back.toFixed(1) }; }""")
    check(r["idle"] > 20 and 0 < r["back"] < r["idle"], "mud slide: Rex slides on his own and can't stop, pushing back only slows him (%s)" % r)
    open_level(9, 4); ev("() => { const a = __FF.arc; a.holdHazards(true); a.teleport(1, 40); a.tick(10); }"); canvas("L9-danger-mountain-mud-slide.png")
    # intro: "Got to catch that Pirate Pete!"; a JUMP tap skips it
    open_level(9, 1, False); ev("() => { const a = __FF.arc; while (a.S.t < 60) a.steps(1); }"); canvas("beat-L9-intro-got-to-catch-pirate-pete.png")
    check(ev("__FF.arc.layout.intro") is None, "Danger Mountain level 1: no intro line (Joe cleared it in the doc)")
    ev("() => { const a = __FF.arc; let n = 0; while (a.S.mode === 'ready' && n++ < 200) a.steps(1); }")
    check(ev("[__FF.arc.S.mode, __FF.arc.rex.state, __FF.arc.S.t <= 2]") == ["play", "ground", True], "no Danger Mountain intro now: the plain READY runs straight into play")
    # level 4 end in the real journey: the lagoon shore, Pete rows away with the ruby chest, Rex: he's getting away!
    ev("""(() => { __FF.reset(); __FF.guest(); Object.assign(__FF.J, { op: 0, stop: 9, level: 4, phase: 'arcade', lives: 3, carry: 0, lastCarry: 0, done: false }); __FF.Progress.save(); __FF.arcadeScreen(); })()""")
    page.wait_for_timeout(300); ev("__FF.arc.pause()")
    ev("() => { const a = __FF.arc; let n = 0; while (a.S.mode !== 'play' && n++ < 400) a.steps(1); a.holdHazards(true); a.teleport(5, 130); let k = 0; while (a.S.mode === 'play' && k++ < 200) a.steps(1); }")
    check(ev("__FF.arc.S.mode") == "win", "sliding onto the lagoon shore wins The Mud Slide")
    for t, nm in ((30, "1-so-long-lad-the-rubies-be-mine"), (80, "2-pete-rows-away-with-the-chest"), (180, "3-hes-getting-away"), (330, "4-stage-clear")):
        ev("(t) => { const a = __FF.arc; while (a.S.t < t && !a.S.ended) a.steps(1); }", t); canvas("beat-L9-end-%s.png" % nm)
    ev("() => __FF.arc.resume()"); page.wait_for_timeout(2400)
    t = page.inner_text("#overlay-root")
    check(ev("__FF.G.overlay") == "arcwin" and "Danger Mountain cleared" in t and "Shark Lagoon" in t, "stage-clear card: Rex reached Shark Lagoon, Pete is rowing away (%s)" % t[:120].replace("\n", " "))
    page.screenshot(path=OUT + "beat-L9-end-5-card.png")
    page.click('[data-act="arc-next"]'); page.wait_for_timeout(300)
    skip_score_flash(page)
    check(ev("[__FF.J.stop, __FF.J.level, __FF.J.phase]") == [10, 1, "math"], "-> map at landmark 10, Shark Lagoon")
    page.screenshot(path=OUT + "map-landmark-10.png")
    check(wait_contains(page, "#mstext", "getting away"), "landmark 10 banner: Pete is getting away")
    # the small pixel font: B and D are different letters (RUBY can't read as RUDY)
    g = ev("[ArcadeKit.GLYPH5.B, ArcadeKit.GLYPH5.D, ArcadeKit.GLYPH5.R, ArcadeKit.GLYPH5.P]")
    check(len(set(g)) == 4, "small font: B, D, R and P are four different glyphs (%s)" % g)

    # ---- Landmark 10: Shark Lagoon (crossing), 4 levels across the lagoon to Pete's rowboat ----
    print("== landmark 10: Shark Lagoon")
    LV10 = ["1-open-lagoon", "2-gator-channel", "3-sandbar-shallows", "4-catch-pete"]   # Joe 2026-12-02 t254 reorder
    for lv in (1, 2, 3, 4):
        open_level(10, lv); ev("() => { const a = __FF.arc; a.steps(150); }")
        canvas("L10-shark-lagoon-%s.png" % LV10[lv - 1])
        info = ev("[__FF.arc.layout.title, __FF.arc.layout.goal.type, __FF.arc.coinList.length]")
        check(info == ["Level %d: %s (%d of 4)" % (36 + lv, ["Open Lagoon", "Gator Channel", "Sandbar Shallows", "Catch Pete"][lv - 1], lv), "rowboat" if lv == 4 else "mangrove", 4], "Shark Lagoon level %d: %s" % (lv, info))
    # shark fins: a splash, never a bite
    open_level(10, 3)
    r = ev("""() => { const a = __FF.arc, R = 1, fx = a.laneAt(R).fins; let c = a.clock(); for (let k = 0; k < 6000; k++) { const P = fx.count * fx.spacing; const v = (((fx.offset + fx.dir * fx.speed * a.K.speedMul * (c + k)) % P) + P) % P - fx.len + fx.len / 2; if (v > 40 && v < 190 && a.platformAt(R, v, c + k) && a.platformAt(R, v, c + k + 1)) { a.setClock(c + k); a.teleportX(v, R); break; } }
      a.rex.inv = 0; a.steps(1); return { mode: a.S.mode, text: a.S.dieText, kind: a.S.dieKind }; }""")
    check(r["mode"] == "dying" and r["text"] == "SPLASH!" and r["kind"] == "splash", "a shark fin = a splash, never a bite (%s)" % r)
    open_level(10, 3); find_clock("(() => { const fx = a.laneAt(9).fins, P = fx.count * fx.spacing, v = (((fx.offset + fx.dir * fx.speed * a.K.speedMul * c) % P) + P) % P; return v > 80 && v < 140; })()"); ev("() => __FF.arc.teleport(7, 12)"); canvas("L10-shark-lagoon-shark-fin.png")
    # still rocks: they never move, Rex can stand on one for 3 s
    open_level(10, 2)
    r = ev("() => { const a = __FF.arc, R = 1, x0 = a.items(R)[2]; a.teleportX(x0 + 11, R); a.rex.inv = 999; let n = 0; while (a.S.mode === 'play' && n++ < 180) a.steps(1); return { mode: a.S.mode, still: a.items(R)[2] === x0, x: a.rex.x - x0 }; }")
    check(r["mode"] == "play" and r["still"] and r["x"] == 11, "a lagoon rock stays put and holds Rex (%s)" % r)
    # dolphins leap in arcs and carry Rex up with them
    open_level(10, 2)
    r = ev("""() => { const a = __FF.arc, R = 9, l = a.laneAt(R); let c = a.clock(); for (let k = 0; k < 3000; k++) { const x = a.items(R, c + k)[1]; if (a.leapH(R, 1, c + k) === 0 && a.leapH(R, 1, c + k + 20) > 0 && x > 20 && x < 90) { a.setClock(c + k); break; } }
      a.teleportX(a.items(R)[1] + l.len / 2, R); a.rex.inv = 0; let top = 0, n = 0; while (a.S.mode === 'play' && n++ < 90) { a.steps(1); top = Math.max(top, a.leapH(R, 1)); } return { mode: a.S.mode, top: Math.round(top) }; }""")
    check(r["mode"] == "play" and r["top"] >= 10, "a dolphin leaps in an arc with Rex riding it (%s)" % r)
    open_level(10, 2); find_clock("a.leapH(9, 1, c) > 10 && a.items(9, c)[1] > 60 && a.items(9, c)[1] < 150"); ev("() => { const a = __FF.arc; a.teleportX(a.items(9)[1] + 16, 9); a.draw(); }"); canvas("L10-shark-lagoon-dolphin-leap.png")
    # whirlpools (Joe 2026-12-02 t254): a fixed dark eye in the lane; touching it = WHIRLPOOL!, no invisible sideways pull
    open_level(10, 1)
    r = ev("() => { const a = __FF.arc, R = 2, l = a.laneAt(R), w = l.whirl[0], base = l.dir * l.speed * a.K.speedMul; return { eye: a.hazardAt(R, w.x + 3) != null, clear: a.hazardAt(R, w.x + w.core + 6) == null, pull: +(a.carry(R, w.x - 5) - base).toFixed(3) }; }")
    check(r["eye"] and r["clear"] and r["pull"] == 0, "a whirlpool's eye is deadly, just beside it is safe, and it no longer drags Rex sideways (%s)" % r)
    r = ev("""() => { const a = __FF.arc, R = 2, w = a.laneAt(R).whirl[0]; let c = a.clock(); for (let k = 0; k < 3000; k++) if (a.platformAt(R, w.x, c + k) && a.platformAt(R, w.x, c + k + 1)) { a.setClock(c + k); break; }
      a.teleportX(w.x, R); a.rex.inv = 0; a.steps(1); return [a.S.mode, a.S.dieText]; }""")
    check(r == ["dying", "WHIRLPOOL!"], "riding a lily into the whirlpool's eye = WHIRLPOOL! (%s)" % r)
    open_level(10, 1); ev("() => { const a = __FF.arc; a.teleport(7, 6); a.steps(30); }"); canvas("L10-shark-lagoon-whirlpools.png")
    # Pete's rowboat rocks back and forth; landing in it wins, missing it = SPLASH
    open_level(10, 4)
    r = ev("""() => { const a = __FF.arc, c0 = a.clock(); let mn = 1e9, mx = -1e9; for (let k = 0; k < 900; k++) { const x = a.boatX(c0 + k); mn = Math.min(mn, x); mx = Math.max(mx, x); }
      const bx = a.boatX(); return { span: Math.round(mx - mn), inBoat: a.groundOk(0, bx + 28), beside: a.groundOk(0, bx - 8) }; }""")
    check(r["span"] > 100 and r["inBoat"] == "ok" and r["beside"] == "water", "Pete's rowboat rocks back and forth along the last lane (%s)" % r)
    open_level(10, 4)
    r = ev("() => { const a = __FF.arc; let c = a.clock(); for (let k = 0; k < 3000; k++) if (a.boatX(c + k) > 120) { a.setClock(c + k); break; } a.holdTraffic(true); a.teleportX(40, 1); a.rex.inv = 0; a.input.tap = 'up'; let n = 0; while (a.S.mode === 'play' && n++ < 30) a.steps(1); return [a.S.mode, a.S.dieText]; }")
    check(r == ["dying", "SPLASH!"], "missing Pete's rowboat = SPLASH (%s)" % r)
    # intro: "He's getting away! Hop across the lagoon!"; a HOP tap skips it
    open_level(10, 1, False); ev("() => { const a = __FF.arc; while (a.S.t < 60) a.steps(1); }"); canvas("beat-L10-intro-hes-getting-away.png")
    check(ev("__FF.arc.layout.intro") is None, "Shark Lagoon level 1: no intro line (Joe cleared it in the doc)")
    ev("() => { const a = __FF.arc; a.steps(5); a.input.jumpQ = 8; a.steps(1); }")
    check(ev("[__FF.arc.S.mode, __FF.arc.rex.row]") == ["play", 12], "a HOP tap skips the lagoon intro (and Rex doesn't hop)")
    # level 4 end in the real journey: Rex jumps into Pete's rowboat, swords up -> the Rowboat Duel
    ev("""(() => { __FF.reset(); __FF.guest(); Object.assign(__FF.J, { op: 0, stop: 10, level: 4, phase: 'arcade', lives: 3, carry: 0, lastCarry: 0, done: false }); __FF.Progress.save(); __FF.arcadeScreen(); })()""")
    page.wait_for_timeout(300); ev("__FF.arc.pause()")
    ev("""() => { const a = __FF.arc; let n = 0; while (a.S.mode !== 'play' && n++ < 400) a.steps(1); let c = a.clock(); for (let k = 0; k < 3000; k++) if (Math.abs(a.boatX(c + k) - 60) < 1 && a.boatX(c + k + 8) > a.boatX(c + k)) { a.setClock(c + k); break; }
      a.holdTraffic(true); a.teleportX(a.boatX() + 26, 1); a.rex.inv = 99; a.input.tap = 'up'; let k = 0; while (a.S.mode === 'play' && k++ < 30) a.steps(1); }""")
    check(ev("__FF.arc.S.mode") == "win", "landing in Pete's rowboat wins Catch Pete")
    for t, nm in ((40, "1-avast-swords-up-lad"), (160, "2-give-back-the-rubies"), (280, "3-stage-clear")):
        ev("(t) => { const a = __FF.arc; while (a.S.t < t && !a.S.ended) a.steps(1); }", t); canvas("beat-L10-end-%s.png" % nm)
    ev("() => __FF.arc.resume()"); page.wait_for_timeout(2400)
    t = page.inner_text("#overlay-root")
    check(ev("__FF.G.overlay") == "arcwin" and "Shark Lagoon cleared" in t and "rowboat" in t and "To Face off" in t, "stage-clear card: Rex jumped into Pete's rowboat, swords up (%s)" % t[:140].replace("\n", " "))
    page.screenshot(path=OUT + "beat-L10-end-4-card.png")
    page.click('[data-act="arc-next"]'); page.wait_for_timeout(500)
    skip_score_flash(page)
    check(ev("[__FF.J.stop, __FF.J.phase, __FF.J.lives, __FF.J.carry]") == [11, "math", 0, 3] and page.locator('[data-act="duel"]').count() == 0 and page.locator('[data-act="stop"]').count() == 1,
          "-> map at the Rowboat Duel: Shark Lagoon's 3 lives carry over, and a math minute for the duel still comes first")
    page.wait_for_timeout(6000); page.screenshot(path=OUT + "beat-L10-end-5-to-the-duel.png")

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
    ev("""(() => { __FF.reset(); __FF.guest(); Object.assign(__FF.J, { op: 0, stop: 5, level: 3, phase: 'arcade', lives: 3, carry: 0, lastCarry: 0, done: false }); __FF.Progress.save(); __FF.arcadeScreen(); })()""")
    page.wait_for_timeout(700); tap("#jumpb"); page.wait_for_timeout(200)
    check(wait_play(), "iPad: tapping HOP during the reef intro skips to play")
    ev("() => { const a = __FF.arc; a.holdTraffic(true); a.teleport(7, 9); }"); page.wait_for_timeout(100)   # (level 3: row 9 is the sandbar; row 8 above it is water)
    b = page.locator("#dpad").bounding_box(); x, y = b["x"] + b["width"] * 0.88, b["y"] + b["height"] / 2
    x0 = ev("__FF.arc.rex.x"); cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y, "id": 4}]}); page.wait_for_timeout(150)
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []}); page.wait_for_timeout(300)
    page.screenshot(path=OUT + "ipad-shipwreck-reef-touch.png")
    dx_ok = ev("__FF.arc.rex.x") > x0
    ev("() => { const a = __FF.arc; a.holdTraffic(true); a.teleport(7, 9); }"); page.wait_for_timeout(100)
    tap("#jumpb", 60); page.wait_for_timeout(400)
    r1 = ev("__FF.arc.rex.row")
    check(r1 == 8 and dx_ok, "iPad: HOP hops up a row and the d-pad hops right on the sandbar (row %s)" % r1)
    # Skull Island: JUMP skips the intro, JUMP jumps, the d-pad runs (and wades through quicksand)
    ev("""(() => { __FF.reset(); __FF.guest(); Object.assign(__FF.J, { op: 0, stop: 6, level: 2, phase: 'arcade', lives: 3, carry: 0, lastCarry: 0, done: false }); __FF.Progress.save(); __FF.arcadeScreen(); })()""")
    wait_play(); ev("__FF.arc.holdHazards(true)")
    tap("#jumpb", 60); page.wait_for_timeout(80)
    check(ev("__FF.arc.rex.state") == "air", "iPad: Skull Island JUMP button jumps")
    page.wait_for_timeout(700); ev("() => __FF.arc.teleport(0, 60)"); x0 = ev("__FF.arc.rex.x")
    b = page.locator("#dpad").bounding_box(); x, y = b["x"] + b["width"] * 0.88, b["y"] + b["height"] / 2
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y, "id": 5}]}); page.wait_for_timeout(700)
    q = ev("[__FF.arc.rex.x, !!__FF.arc.rex.quick]"); page.screenshot(path=OUT + "ipad-skull-island-touch.png")
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []}); page.wait_for_timeout(100)
    check(q[0] > x0 + 10, "iPad: holding the d-pad right runs Rex into the quicksand (%s -> %s, in quicksand %s)" % (x0, q[0], q[1]))
    # Cliffs of Insanity: JUMP skips the intro, JUMP jumps, the d-pad climbs a vine
    ev("""(() => { __FF.reset(); __FF.guest(); Object.assign(__FF.J, { op: 0, stop: 7, level: 1, phase: 'arcade', lives: 3, carry: 0, lastCarry: 0, done: false }); __FF.Progress.save(); __FF.arcadeScreen(); })()""")
    page.wait_for_timeout(900); tap("#jumpb"); page.wait_for_timeout(200)
    check(wait_play(), "iPad: tapping JUMP during the cliffs intro skips to play")
    ev("__FF.arc.holdThrows(true); __FF.arc.clearBalls()"); page.wait_for_timeout(300)
    tap("#jumpb", 60); page.wait_for_timeout(80)
    check(ev("__FF.arc.rex.state") == "air", "iPad: Cliffs JUMP button jumps")
    page.wait_for_timeout(900); ev("() => { const a = __FF.arc, L = a.layout.ladders.find(q => q.a === 0); a.teleport(L.x, 0); }")
    b = page.locator("#dpad").bounding_box(); x, y = b["x"] + b["width"] / 2, b["y"] + b["height"] * 0.12
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y, "id": 6}]}); page.wait_for_timeout(500)
    st = ev("__FF.arc.rex.state"); page.screenshot(path=OUT + "ipad-cliffs-of-insanity-touch.png")
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []}); page.wait_for_timeout(100)
    check(st == "climb", "iPad: holding the d-pad up climbs the vine (%s)" % st)
    # Crystal Caves: the DIG buttons skip the intro line, then dig the dirt
    ev("""(() => { __FF.reset(); __FF.guest(); Object.assign(__FF.J, { op: 0, stop: 8, level: 1, phase: 'arcade', lives: 3, carry: 0, lastCarry: 0, done: false }); __FF.Progress.save(); __FF.arcadeScreen(); })()""")
    page.wait_for_timeout(900)
    check(page.locator("#digl").count() == 1 and page.locator("#digr").count() == 1, "iPad: the Crystal Caves show the two DIG buttons")
    tap("#digr"); page.wait_for_timeout(200)
    check(wait_play(), "iPad: tapping DIG during the gorilla intro skips to play")
    ev("__FF.arc.holdGuards(true)"); page.wait_for_timeout(300)
    tap("#digl"); page.wait_for_timeout(400)
    page.screenshot(path=OUT + "ipad-crystal-caves-touch.png")
    check(len(ev("__FF.arc.holes()")) == 1, "iPad: ◀ DIG digs a hole in the cave dirt")
    # Danger Mountain: JUMP skips the intro, JUMP jumps, the d-pad runs
    ev("""(() => { __FF.reset(); __FF.guest(); Object.assign(__FF.J, { op: 0, stop: 9, level: 1, phase: 'arcade', lives: 3, carry: 0, lastCarry: 0, done: false }); __FF.Progress.save(); __FF.arcadeScreen(); })()""")
    page.wait_for_timeout(900); tap("#jumpb"); page.wait_for_timeout(200)
    check(wait_play(), "iPad: tapping JUMP during the Danger Mountain intro skips to play")
    ev("__FF.arc.holdHazards(true)"); page.wait_for_timeout(300)
    tap("#jumpb", 60); page.wait_for_timeout(80)
    check(ev("__FF.arc.rex.state") == "air", "iPad: Danger Mountain JUMP button jumps")
    page.wait_for_timeout(700); ev("() => __FF.arc.teleport(0, 30)"); x0 = ev("__FF.arc.rex.x")
    b = page.locator("#dpad").bounding_box(); x, y = b["x"] + b["width"] * 0.88, b["y"] + b["height"] / 2
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y, "id": 7}]}); page.wait_for_timeout(600)
    x1 = ev("__FF.arc.rex.x"); page.screenshot(path=OUT + "ipad-danger-mountain-touch.png")
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []}); page.wait_for_timeout(100)
    check(x1 > x0 + 10, "iPad: holding the d-pad right runs Rex down the trail (%s -> %s)" % (x0, x1))
    # Shark Lagoon: HOP skips the intro, then hops Rex up onto the lily pads
    ev("""(() => { __FF.reset(); __FF.guest(); Object.assign(__FF.J, { op: 0, stop: 10, level: 1, phase: 'arcade', lives: 3, carry: 0, lastCarry: 0, done: false }); __FF.Progress.save(); __FF.arcadeScreen(); })()""")
    page.wait_for_timeout(900); tap("#jumpb"); page.wait_for_timeout(200)
    check(wait_play(), "iPad: tapping HOP during READY starts play (no lagoon intro now; a crossing's first tap also hops)")
    ev("() => { const a = __FF.arc; a.rex.inv = 99; a.teleportX(a.rex.x, 12); a.steps(30); }")
    ev("() => { const a = __FF.arc; let c = a.clock(); for (let k = 0; k < 3000; k++) if (a.items(11, c + k).some(x => Math.abs(x + 15 - a.rex.x) < 2)) { a.setClock(c + k); break; } }")
    tap("#jumpb", 60); page.wait_for_timeout(400)
    r10 = ev("[__FF.arc.rex.row, __FF.arc.S.mode]"); page.screenshot(path=OUT + "ipad-shark-lagoon-touch.png")
    check(r10 == [11, "play"], "iPad: HOP hops Rex onto a lily pad (%s)" % r10)
    check(not errs, "no page/console errors (%s)" % errs[:3])
    br.close()
print("\nFAILED: %d" % len(fails) if fails else "\nALL OK")
sys.exit(1 if fails else 0)
