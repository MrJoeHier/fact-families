# Part 2 difficulty pass QA (levels 46-85): verifies tuned climb flames, runner restart/length/chaser,
# Frostbite & Marsh crossings, cave guards/speeds, and Harbor 46 unchanged / 47-49 light bump.
# python3 qa/p2-difficulty.test.py [base_url]
import sys, os, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:39214/index.html?debug=1"
SHOTS = os.environ.get("SHOTS_DIR", "")
SIG46 = "12:0:barrel/1/3/90/0.405/1/10 11:0:debris/2/2/140/0.495/-1/40 10:0:skiff/2/2/150/0.63/1/0 9:0: 8:0:barrel/2/3/100/0.54/-1/30 7:0:debris/3/2/170/0.45/1/80 6:0:skiff/2/2/130/0.765/-1/10 5:0: 4:0:debris/2/3/110/0.585/1/0 3:0:barrel/1/4/70/0.72/-1/20 2:0:skiff/3/2/160/0.54/1/60 1:0:"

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

        # 1. Harbor 46 unchanged, 47-49 bumped
        sig46 = ev("() => __FF.ARCADE_LAYOUTS.p2crossing.p2s1l1.lanes.map(l => l.row + ':' + (l.current||0) + ':' + l.items.map(i => [i.type, i.len, i.count, i.gap, +i.speed.toFixed(4), i.dir, i.offset].join('/')).join('+')).join(' ')")
        h46 = ev("() => ({ tl: __FF.ARCADE_LAYOUTS.p2crossing.p2s1l1.knobs.timeLimit, sm: __FF.ARCADE_LAYOUTS.p2crossing.p2s1l1.knobs.speedMul || 1, cols: __FF.ARCADE_LAYOUTS.p2crossing.p2s1l1.goal.cols })")
        check(sig46 == SIG46 and h46["tl"] == 72 and h46["sm"] == 1 and h46["cols"] == [2, 7, 11], "Harbor 46 completely unchanged")
        h47_49 = ev("() => [2,3,4].map(l => { const L = __FF.ARCADE_LAYOUTS.p2crossing['p2s1l'+l]; return { tl: L.knobs.timeLimit, sm: L.knobs.speedMul || 1, s12: +(L.lanes[0].items[0].speed).toFixed(4) }; })")
        check(h47_49[0]["tl"] == 58 and abs(h47_49[0]["s12"] - 0.5445) < 0.001, "Harbor 47 bumped (tl=58, row12 speed=0.5445): %s" % h47_49[0])
        check(h47_49[1]["tl"] == 61 and h47_49[1]["sm"] == 1.1, "Harbor 48 bumped (tl=61, speedMul=1.1): %s" % h47_49[1])
        check(h47_49[2]["tl"] == 58 and h47_49[2]["sm"] == 1.1, "Harbor 49 bumped (tl=58, speedMul=1.1): %s" % h47_49[2])

        # 2. Climb flames (50-53, 66-69, 82-85)
        cl = ev("""() => {
          const get = s => [1,2,3,4].map(l => __FF.ARCADE_LAYOUTS.p2climb['p2s'+s+'l'+l].knobs);
          return { barge: get(2), light: get(6), spire: get(10) };
        }""")
        check([k["maxFlames"] for k in cl["barge"]] == [3, 4, 4, 5], "Barge maxFlames = [3,4,4,5]")
        check([k["flameSpeed"] for k in cl["barge"]] == [0.6, 0.64, 0.68, 0.72], "Barge flameSpeed = [0.6..0.72]")
        check(all(k["flameEvery"] == 240 and k["flameFirst"] == 60 for k in cl["barge"]), "Barge flameEvery=240, flameFirst=60")
        check([k["timeLimit"] for k in cl["barge"]] == [120, 113, 107, 100], "Barge timeLimit = [120..100]")
        check([k["maxFlames"] for k in cl["light"]] == [4, 4, 5, 5] and all(k["flameEvery"] == 210 for k in cl["light"]), "Lighthouse maxFlames=[4,4,5,5], flameEvery=210")
        check([k["maxFlames"] for k in cl["spire"]] == [5, 5, 5, 5] and all(k["flameEvery"] == 190 for k in cl["spire"]), "Spire maxFlames=[5,5,5,5], flameEvery=190")
        check([k["timeLimit"] for k in cl["light"]] == [120, 113, 107, 100] and [k["timeLimit"] for k in cl["spire"]] == [120, 113, 107, 100], "Lighthouse & Spire timeLimit = [120..100]")

        # Runtime check on Barge 50: flames spawn quickly
        ev("() => { __FF.arcCleanup && __FF.arcCleanup(); __FF.p2.p2PlayTest(2, 1); __FF.arc.pause(); let n=0; while (__FF.arc.S.mode !== 'play' && n++ < 300) __FF.arc.steps(1); __FF.arc.steps(320); }")
        fl_cnt = ev("() => __FF.arc.getFlames().length")
        check(fl_cnt >= 2, "Barge 50 spawns >=2 flames within 320 frames (%d)" % fl_cnt)
        if name == "ipad" and SHOTS:
            ev("() => { __FF.arc.resume(); document.querySelectorAll('button,div,span').forEach(e => { if (/Tap for sound/.test(e.textContent) && e.offsetHeight < 80) e.style.display = 'none'; }); }")
            page.wait_for_timeout(120)
            save_jpg(page, os.path.join(SHOTS, "barge-climb-harder.jpg"))
            ev("() => __FF.arc.pause()")

        # 3. Runner (58-61, 74-77): screen count, chaser, clocks, death restarts at screen 0
        rn = ev("""() => {
          const get = s => [1,2,3,4].map(l => { const L = __FF.ARCADE_LAYOUTS.p2runner['p2s'+s+'l'+l]; return { sc: L.screens.length, tl: L.knobs.timeLimit, cs: L.knobs.chaserSpeed || null }; });
          return { glacier: get(4), canyon: get(8) };
        }""")
        check(all(x["sc"] >= 5 for x in rn["glacier"]) and all(x["sc"] >= 5 for x in rn["canyon"]), "All 8 runner levels have >=5 screens (%s, %s)" % ([x["sc"] for x in rn["glacier"]], [x["sc"] for x in rn["canyon"]]))
        check([x["tl"] for x in rn["glacier"]] == [65, 72, 78, 85], "Glacier runner clocks = [65,72,78,85]")
        check([x["tl"] for x in rn["canyon"]] == [68, 75, 82, 85], "Canyon runner clocks = [68,75,82,85]")
        check(rn["glacier"][2]["cs"] == 0.8 and rn["glacier"][3]["cs"] == 0.85 and rn["canyon"][3]["cs"] == 0.85, "Runner chaserSpeed 0.8 / 0.85")

        # Runtime check: Runner death on screen 2 restarts at screen 0 (level start) + chaser knobs
        ev("() => { __FF.arcCleanup && __FF.arcCleanup(); __FF.p2.p2PlayTest(4, 3); __FF.arc.pause(); let n=0; while (__FF.arc.S.mode !== 'play' && n++ < 300) __FF.arc.steps(1); }")
        rk = ev("() => ({ gap: __FF.arc.K.chaserGap, wait: __FF.arc.K.chaserWait, spd: __FF.arc.K.chaserSpeed })")
        check(rk["gap"] == 80 and rk["wait"] == 60 and rk["spd"] == 0.8, "Runner runtime chaser knobs (gap=80, wait=60, spd=0.8): %s" % rk)
        res_scr = ev("""() => {
          const a = __FF.arc;
          a.place(1, 70);
          let n = 0; while (a.S.mode === 'play' && n++ < 200) a.steps(1);
          const diedMode = a.S.mode;
          n = 0; while (a.S.mode !== 'play' && n++ < 400) a.steps(1);
          return { diedMode, scr: a.rex.scr, x: a.rex.x, mode: a.S.mode };
        }""")
        check(res_scr["diedMode"] == "dying" and res_scr["scr"] == 0 and res_scr["x"] == 14 and res_scr["mode"] == "play", "Runner death on screen 1 restarts at screen 0 (level start): %s" % res_scr)

        # 4. Frostbite (54-57) & Marsh (70-73) crossings
        cr = ev("""() => {
          const get = s => [1,2,3,4].map(l => {
            const L = __FF.ARCADE_LAYOUTS.p2crossing['p2s'+s+'l'+l];
            const safe = L.lanes.filter(x => x.kind === 'safe').map(x => x.row);
            const r8 = L.lanes.find(x => x.row === 8);
            const r11 = L.lanes.find(x => x.row === 11);
            return { tl: L.knobs.timeLimit, safe, r8Active: !!(r8 && r8.items && r8.items.length), r11Slip: !!(r11 && r11.slip), s12: +(L.lanes.find(x => x.row === 12).items[0].speed).toFixed(4) };
          });
          return { frost: get(3), marsh: get(7) };
        }""")
        check(all(len(x["safe"]) == 2 and x["r8Active"] for x in cr["frost"]), "Frostbite has 2 safe rows and active row 8 (%s)" % [x["safe"] for x in cr["frost"]])
        check(all(len(x["safe"]) == 2 and x["r8Active"] for x in cr["marsh"]), "Marsh has 2 safe rows and active row 8 (%s)" % [x["safe"] for x in cr["marsh"]])
        check([x["tl"] for x in cr["frost"]] == [60, 57, 53, 50], "Frostbite clocks = [60,57,53,50]")
        check([x["tl"] for x in cr["marsh"]] == [70, 66, 62, 58], "Marsh clocks = [70,66,62,58]")
        check(cr["frost"][0]["r11Slip"], "Slippery floes active on Level 54")
        check(cr["frost"][0]["s12"] > 0.56 and cr["marsh"][0]["s12"] > 0.41, "Frostbite & Marsh speeds boosted (%s, %s)" % (cr["frost"][0]["s12"], cr["marsh"][0]["s12"]))

        # 5. Caves 62-65, 78-81
        ev("() => { __FF.arcCleanup && __FF.arcCleanup(); __FF.p2.p2PlayTest(5, 1); __FF.arc.pause(); let n=0; while (__FF.arc.S.mode !== 'play' && n++ < 300) __FF.arc.steps(1); }")
        cv62 = ev("() => ({ guards: __FF.arc.guards.length, row14: __FF.arc.layout.map[14], gf: __FF.arc.K.guardFrames, cd: __FF.arc.K.carryDrop, tl: __FF.arc.K.timeLimit })")
        check(cv62["guards"] == 2, "Level 62 has 2 guards (%d)" % cv62["guards"])
        check(cv62["row14"] == "######=#######", "Level 62 bottom row ######=####### intact")
        check(cv62["gf"] == 11 and cv62["cd"] == 1500 and cv62["tl"] == 140, "Cave knobs: guardFrames=11, carryDrop=1500, timeLimit=140 (%s)" % cv62)
        if name == "ipad" and SHOTS:
            ev("() => { __FF.arc.resume(); document.querySelectorAll('button,div,span').forEach(e => { if (/Tap for sound/.test(e.textContent) && e.offsetHeight < 80) e.style.display = 'none'; }); }")
            page.wait_for_timeout(120)
            save_jpg(page, os.path.join(SHOTS, "level62-two-guards.jpg"))
            ev("() => __FF.arc.pause()")

        cv64g = ev("() => __FF.ARCADE_LAYOUTS.p2cave.p2s5l3.map.join('').split('G').length - 1")
        check(cv64g == 2, "Level 64 has 2 guards (%d)" % cv64g)

        check(not errs, "zero console/page errors on %s (%s)" % (name, errs[:3]))
        ctx.close()
    br.close()

print("\n%d failure(s)" % len(fails))
for f in fails:
    print("  - " + f)
sys.exit(1 if fails else 0)
