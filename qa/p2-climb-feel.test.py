# Part 2 climb feel + Barnacle Barge overhaul QA (Joe, voice call): natural jump / ladder feel on all 12 Part 2 climb
# levels, rolling barrels + deck crabs (+ swaying cargo hooks) on Barnacle Barge +5..+8, no top-row hazard pileup.
# Guest accounts only; live Firebase is blocked.  python3 qa/p2-climb-feel.test.py [base_url]
import sys, os, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:39214/index.html?debug=1"
SHOTS = os.environ.get("SHOTS_DIR", "")
fails = []
def check(cond, msg):
    print(("  ok  " if cond else "  FAIL ") + msg)
    if not cond:
        fails.append(msg)

def save_jpg(page, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    page.screenshot(path=path, type="jpeg", quality=78)
    sz = os.path.getsize(path)
    check(sz < 250 * 1024, "screenshot %s is compact (%d bytes < 250 KB)" % (os.path.basename(path), sz))

# NOTE: getFlames() hands back the live array; the engine replaces it every frame (filter), so always re-read it.
SETUP = """([stop, lv, clear]) => { __FF.arcCleanup && __FF.arcCleanup(); __FF.p2.p2PlayTest(stop, lv); const A = __FF.arc; A.pause();
  let n = 0; while (A.S.mode !== 'play' && n++ < 300) A.steps(1);
  const L = A.layout; if (L.__fs === undefined) { L.__fs = L.flameSpawn; L.__hk = (L.hooks || []).slice(); }
  L.flameSpawn = L.__fs; L.hooks = L.__hk.slice();
  if (clear) { A.getFlames().splice(0); L.flameSpawn = null; L.hooks = []; } }"""

with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    for name, w, h in [("ipad", 1024, 768), ("iphone", 844, 390), ("desktop", 1280, 800)]:
        print("== " + name)
        ctx = br.new_context(viewport={"width": w, "height": h}, has_touch=(name != "desktop"), is_mobile=(name != "desktop"))
        ctx.route(lambda u: any(k in u for k in ("firebaseio", "googleapis", "gstatic")), lambda r: r.abort())
        page = ctx.new_page()
        page.add_init_script("localStorage.setItem('ff.intro.v1', '1')")
        errs = []
        page.on("pageerror", lambda e: errs.append("PAGEERR " + str(e)))
        page.on("console", lambda m: errs.append(m.text) if m.type == "error" and "Failed to load resource" not in m.text else None)
        page.goto(BASE)
        page.wait_for_function("() => !!window.__FF && !!__FF.p2", timeout=15000)
        page.wait_for_timeout(800)
        ev = page.evaluate
        ev("() => { document.querySelectorAll('.tveil').forEach(v => v.remove()); __FF.reset(); __FF.guest(); }")

        # knobs: new jump arc, same springs / fall limit; Barge hazards
        kn = ev("() => { const K = __FF.ARCADE_LAYOUTS.p2climb.p2s2l1.knobs; return K; }")
        lays = ev("""() => { const o = {}; [2,6,10].forEach(s => [1,2,3,4].forEach(l => { const L = __FF.ARCADE_LAYOUTS.p2climb['p2s'+s+'l'+l]; o[s+'-'+l] = { crabs: L.crabs, hooks: (L.hooks||[]).length, scene: L.skin.scene }; })); return o; }""")
        check(all(len(lays["2-%d" % l]["crabs"]) == 2 for l in (1, 2, 3, 4)), "Barnacle Barge +5..+8 each have 2 deck crabs")
        check(lays["2-2"]["hooks"] == 1 and lays["2-4"]["hooks"] == 1, "Cargo hook on +6 Pulley Crates and +8 Bart's Rail")
        check(all(lays["%d-%d" % (s, l)]["crabs"] == [] for s in (6, 10) for l in (1, 2, 3, 4)), "Lighthouse / Spire keep their lantern flames (no crabs)")

        # 1. jump arc height on every climb level
        peaks = []
        for s in (2, 6, 10):
            for l in (1, 2, 3, 4):
                ev(SETUP, [s, l, True])
                pk = ev("""() => { const A = __FF.arc, r = A.rex; r.x = 60; r.y = 240; r.state = 'ground'; r.plat = 'f' + A.layout.floors.findIndex(f => f[0] === 240 && f[1] <= 60 && f[2] >= 60); A.steps(1); const y0 = r.y; A.pressJump(); let m = y0; for (let i = 0; i < 60; i++) { A.steps(1); m = Math.min(m, r.y); } return y0 - m; }""")
                peaks.append(round(pk, 1))
        check(all(19.5 <= x <= 23.5 for x in peaks), "jump arc ~20-23 px on all 12 climb levels (%s)" % peaks)
        check(all(x < 42 - 16 for x in peaks), "jump stays below the next deck (floor spacing 42)")

        # 2. midair steering from a standstill
        ev(SETUP, [2, 1, True])
        st = ev("""() => { const A = __FF.arc, r = A.rex; const out = {};
          for (const dir of ['right', 'left']) { r.x = 110; r.vx = 0; A.pressJump(); A.input[dir] = true; for (let i = 0; i < 60 && !(i > 3 && r.state === 'ground'); i++) A.steps(1); A.input[dir] = false; out[dir] = r.x - 110; A.steps(5); }
          r.x = 110; r.vx = 0; A.pressJump(); for (let i = 0; i < 60 && !(i > 3 && r.state === 'ground'); i++) A.steps(1); out.none = r.x - 110; return out; }""")
        check(st["right"] > 6 and st["left"] < -6 and abs(st["none"]) < 0.5, "midair steering from a standstill: right %+.1f, left %+.1f, no input %+.1f" % (st["right"], st["left"], st["none"]))

        # 3. coyote time: walk off a ledge on +6 (deck at y=198 ends at x=96) and jump a few frames later
        coy = {}
        for d in (2, 4, 7):
            ev(SETUP, [2, 2, True])
            coy[d] = ev("""(d) => { const A = __FF.arc, r = A.rex; r.x = 80; r.y = 198; r.state = 'ground'; r.plat = 'f' + A.layout.floors.findIndex(f => f[0] === 198 && f[1] === 0);
              A.input.right = true; let k = 0; while (r.state !== 'air' && k++ < 60) A.steps(1);
              for (let i = 0; i < d; i++) A.steps(1);
              const yb = r.y; A.pressJump(); let m = yb; for (let i = 0; i < 14; i++) { A.steps(1); m = Math.min(m, r.y); } A.input.right = false;
              return { rose: yb - m, vy: r.vy }; }""", d)
        check(coy[2]["rose"] > 8 and coy[4]["rose"] > 5, "coyote time: jump 2 and 4 frames after walking off a ledge works (rose %.1f, %.1f)" % (coy[2]["rose"], coy[4]["rose"]))
        check(coy[7]["rose"] <= 0.5, "coyote time ends after ~6 frames (7 frames later: rose %.1f)" % coy[7]["rose"])

        # 3b. jump buffering: press jump shortly before landing -> jumps on touchdown
        ev(SETUP, [2, 1, True])
        buf = ev("""() => { const A = __FF.arc, r = A.rex; A.pressJump(); let k = 0; while (r.state !== 'air' && k++ < 5) A.steps(1);
          while (r.vy <= 0) A.steps(1);
          let f = 0; const ys = []; while (r.state === 'air' && f < 40) { A.steps(1); f++; }
          // second try: press 3 frames before landing
          A.pressJump(); k = 0; while (r.state !== 'air' && k++ < 5) A.steps(1); while (r.vy <= 0) A.steps(1);
          for (let i = 0; i < f - 3; i++) A.steps(1);
          A.pressJump(); let landed = false, jumpedAgain = false;
          for (let i = 0; i < 12; i++) { A.steps(1); if (r.state === 'ground') landed = true; if (landed && r.state === 'air' && r.vy < 0) jumpedAgain = true; }
          return { f, jumpedAgain }; }""")
        check(buf["jumpedAgain"], "jump buffering: a jump pressed 3 frames before landing fires on touchdown")

        # 4. jumping over an oncoming barrel / crab clears it; walking into it still gets caught
        for kind in ("barrel", "crab"):
            res = {}
            for jump in (False, True):
                bad = 0
                for lead in range(20, 49, 4):
                    ev(SETUP, [2, 1, True])
                    died = ev("""([kind, lead, jump]) => { const A = __FF.arc, r = A.rex; r.x = 60; r.y = 240; r.state = 'ground'; r.plat = 'f0'; r.inv = 0;
                      A.getFlames().push({ x: 60 + lead, y: 240, dir: -1, st: 'walk', cool: 9999, kind });
                      A.input.right = true; let jumped = false;
                      for (let i = 0; i < 90; i++) { const F = A.getFlames(), hz = F[0];
                        if (jump && hz && !jumped && hz.x - r.x <= 24 && hz.x > r.x) { A.pressJump(); jumped = true; }
                        A.steps(1); if (A.S.deaths > 0) { A.input.right = false; return true; }
                        const h2 = A.getFlames()[0]; if (h2 && h2.x < r.x - 14) break; }
                      A.input.right = false; return false; }""", [kind, lead, jump])
                    if died: bad += 1
                res[jump] = bad
            check(res[False] == 8, "%s: walking into it without jumping gets caught (8/8 starts)" % kind)
            check(res[True] == 0, "%s: jumping over it clears cleanly (caught %d/8)" % (kind, res[True]))

        # 5. ladder grab at +-7 px
        for off in (-7, -5, 5, 7, 10):
            ev(SETUP, [2, 1, True])
            g = ev("""(off) => { const A = __FF.arc, r = A.rex; const ld = A.layout.ladders.find(l => l.y2 === 240); r.x = ld.x + off; r.y = 240; r.state = 'ground'; r.plat = 'f0';
              A.input.up = true; A.steps(6); A.input.up = false; return { state: r.state, snapped: Math.abs(r.x - ld.x) < 0.01 }; }""", off)
            if abs(off) <= 7:
                check(g["state"] == "climb" and g["snapped"], "ladder grab works %+.0f px off ladder centre" % off)
            else:
                check(g["state"] == "ground", "ladder grab does not reach 10 px away (still fair)")
        # top of a ladder: Down grabs it too
        ev(SETUP, [2, 1, True])
        g = ev("""() => { const A = __FF.arc, r = A.rex; const ld = A.layout.ladders.find(l => l.y2 === 240); r.x = ld.x + 7; r.y = 198; r.state = 'ground'; r.plat = 'f' + A.layout.floors.findIndex(f => f[0] === 198);
          A.input.down = true; A.steps(6); A.input.down = false; return r.state; }""")
        check(g == "climb", "ladder grab with Down from the top deck at +7 px")

        # 6. Barge +5 and +7: barrels reach the lower decks, no 3-4 deep pileup on the top two rows
        for lv, lab in ((1, "+5 Barnacle Hull"), (3, "+7 Rigging Nets")):
            ev(SETUP, [2, lv, False])
            stat = ev("""() => { const A = __FF.arc; let low = false, worstTop = 0, kinds = {};
              for (let i = 0; i < 1500; i++) { A.steps(1); if (A.S.mode !== 'play') { let m = 0; while (A.S.mode !== 'play' && m++ < 400) A.steps(1); }
                const F = A.getFlames(); F.forEach(f => { kinds[f.kind] = 1; if (f.kind === 'barrel' && f.y >= 156) low = true; });
                if (i > 400) { const top = F.filter(f => f.y <= 72.5).length; worstTop = Math.max(worstTop, top); } }
              return { low, worstTop, kinds: Object.keys(kinds) }; }""")
            check(stat["low"], "%s: rolling barrels travel down to the lower decks (y >= 156)" % lab)
            check(stat["worstTop"] <= 2, "%s: at most %d hazards on the top two rows after 400 frames (no pileup)" % (lab, stat["worstTop"]))
            check("barrel" in stat["kinds"] and "crab" in stat["kinds"] and "flame" not in stat["kinds"], "%s: barrels + crabs, no lantern flames (%s)" % (lab, stat["kinds"]))
            if SHOTS and name == "ipad":
                ev("() => { __FF.arc.resume(); document.querySelectorAll('button,div,span').forEach(e => { if (/Tap for sound/.test(e.textContent) && e.offsetHeight < 80) e.style.display = 'none'; }); }")
                page.wait_for_timeout(150)
                save_jpg(page, os.path.join(SHOTS, "barge-hull-barrels.jpg" if lv == 1 else "barge-rigging-nets.jpg"))

        # lighthouse / spire anti-clumping: flames never pile 4+ on the top rows
        for s, lab in ((6, "Lighthouse +21"), (10, "Spire +37")):
            ev(SETUP, [s, 1, False])
            worst = ev("""() => { const A = __FF.arc; let worst = 0; for (let i = 0; i < 1500; i++) { A.steps(1); if (A.S.mode !== 'play') { let m = 0; while (A.S.mode !== 'play' && m++ < 400) A.steps(1); }
                if (i > 400) { const C = {}; A.getFlames().filter(f => f.kind !== 'barrel' && f.st === 'walk').forEach(f => { const k = Math.round(f.y); C[k] = (C[k] || 0) + 1; }); worst = Math.max(worst, 0, ...Object.values(C)); } } return worst; }""")
            check(worst <= 2, "%s: most patrolling flames on any one floor: %d" % (lab, worst))

        check(not errs, "no console/page errors (%s)" % errs[:3])
        ctx.close()
    br.close()
print("FAILURES: %d" % len(fails))
for f in fails: print("  - " + f)
sys.exit(1 if fails else 0)
