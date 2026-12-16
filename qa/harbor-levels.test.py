# Harbor levels 46-49 (Smoldering Docks) QA (Joe t592u, 2026-12-15).
#   46 unchanged (far pier with open berths instead of rope ladders) | 47 = the old level-49 speed + DOCK rows (gaps you row through; planks just stop the boat)
#   48 = moving SHIPS (gaps open and close), cannonballs, rough water | 49 = hardest, the ONLY level with the boarding rope ladder, Reginald climbs aboard.
# python3 qa/harbor-levels.test.py [base_url]    screenshots -> $OUT (default /tmp/ff-harbor/); iPad shots also copied to $SHOTS if set
# Three viewports: iPad 1024x768, iPhone landscape 844x390, desktop 1280x800. Guest saves only; never touches Firebase.
import sys, os, io, functools, base64
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18591/index.html?debug=1"
OUT = os.environ.get("OUT", "/tmp/ff-harbor/"); SHOTS = os.environ.get("SHOTS", "")
os.makedirs(OUT, exist_ok=True)
HERE = os.path.dirname(os.path.abspath(__file__))
SIM = open(os.path.join(HERE, "harbor-sim.js")).read()
fails = []
def check(cond, msg):
    print(("  ok  " if cond else "  FAIL ") + msg)
    if not cond: fails.append(msg)
SIG46 = "12:0:barrel/1/3/90/0.405/1/10 11:0:debris/2/2/140/0.495/-1/40 10:0:skiff/2/2/150/0.63/1/0 9:0: 8:0:barrel/2/3/100/0.54/-1/30 7:0:debris/3/2/170/0.45/1/80 6:0:skiff/2/2/130/0.765/-1/10 5:0: 4:0:debris/2/3/110/0.585/1/0 3:0:barrel/1/4/70/0.72/-1/20 2:0:skiff/3/2/160/0.54/1/60 1:0:"
OPEN = "(lv) => { __FF.arcCleanup && __FF.arcCleanup(); __FF.p2.p2PlayTest(1, lv - 45); const a = __FF.arc; a.pause(); let n = 0; while (a.S.mode !== 'play' && n++ < 400) a.stepOnly(1); return a.S.mode; }"
# the ladder rope colour (#d8b27a) painted in the goal band of the canvas (rows above the first lane)
LADDER_PX = """() => { const a = __FF.arc, was = a.S.paused; a.S.paused = false; a.draw(); a.S.paused = was; const c = document.getElementById('arcv'), g = c.getContext('2d'), k = c.width / 224;
  const d = g.getImageData(0, Math.round(21 * k), c.width, Math.round(19 * k)).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] === 216 && d[i + 1] === 178 && d[i + 2] === 122) n++; return n; }"""
with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    for vname, w, h, touch, mobile in [("ipad", 1024, 768, True, True), ("iphone", 844, 390, True, True), ("desktop", 1280, 800, False, False)]:
        print("== " + vname)
        ctx = br.new_context(viewport={"width": w, "height": h}, has_touch=touch, is_mobile=mobile)
        page = ctx.new_page(); page.add_init_script("localStorage.setItem('ff.intro.v1', '1')"); errs = []
        page.on("pageerror", lambda e: errs.append("PAGEERR " + str(e)))
        page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        page.goto(BASE); page.wait_for_function("() => !!window.__FF && !!__FF.p2", timeout=15000); page.wait_for_timeout(800)
        ev = page.evaluate
        ev("() => { __FF.reset(); __FF.guest(); }")
        # ---- layouts ----
        LAY = ev("""() => [1, 2, 3, 4].map(lv => { const L = __FF.ARCADE_LAYOUTS.p2crossing['p2s1l' + lv];
          const it = L.lanes.reduce((a, l) => a.concat(l.items || []), []);
          return { title: L.title, ladders: !!(L.goal && L.goal.ladders), goal: L.goal.cols, docks: L.lanes.filter(l => l.dock).map(l => [l.row, l.dock.gaps]), ships: it.filter(i => i.type === 'ship').length, shipLanes: L.lanes.filter(l => (l.items || []).some(i => i.type === 'ship')).map(l => l.row),
            balls: it.filter(i => i.type === 'cannonball').length, tl: L.knobs.timeLimit, maxCur: Math.max.apply(null, L.lanes.map(l => Math.abs(l.current || 0))) }; })""")
        L46, L47, L48, L49 = LAY
        sig = ev("() => __FF.ARCADE_LAYOUTS.p2crossing.p2s1l1.lanes.map(l => l.row + ':' + (l.current||0) + ':' + l.items.map(i => [i.type, i.len, i.count, i.gap, +i.speed.toFixed(4), i.dir, i.offset].join('/')).join('+')).join(' ')")
        check(sig == SIG46 and L46["goal"] == [2, 7, 11] and L46["tl"] == 72, "46: lanes, speeds, berths and time limit are exactly what they were")
        check(not any(x["ladders"] for x in (L46, L47, L48)) and L49["ladders"], "ladders only on level 49 (46, 47, 48: none)")
        check(not L46["docks"] and not L46["ships"] and not L46["balls"], "46: open harbor (no dock rows, ships or cannonballs)")
        check(len(L47["docks"]) == 2 and not L47["ships"] and not L47["balls"] and L47["docks"][0][0] != L47["docks"][1][0] and L47["docks"][0][1] != L47["docks"][1][1], "47: two dock rows with staggered gaps %s" % L47["docks"])
        check(not L48["docks"] and L48["ships"] >= 4 and len(L48["shipLanes"]) == 4 and L48["balls"] >= 2, "48: four lanes of moving ships (%s) + cannonballs, no rope ladders" % L48["shipLanes"])
        check(len(L49["docks"]) == 2 and len(L49["shipLanes"]) >= 4 and L49["balls"] > L48["balls"] and L49["maxCur"] >= L48["maxCur"] - 0.05, "49: docks AND ships, more cannonballs than 48, rough water")
        # ---- the goal art: ladder rope pixels only on 49 ----
        for lv, want in ((46, False), (47, False), (48, False), (49, True)):
            ev(OPEN, lv); n = ev(LADDER_PX)
            check((n > 20) == want, "level %d goal paints %s rope ladders (%d rope pixels)" % (lv, "the" if want else "no", n))
        # ---- docks block the boat (47): no life lost, no hop; the gap lets it through ----
        ev(OPEN, 47); a = "__FF.arc"
        r = ev("""() => { const a = __FF.arc, out = {}; a.place(0, 10); a.hopTo(0, -1); out.plankHop = a.rex.hop; out.plankRow = a.rex.row; out.lives = a.S.lives; out.bump = a.bumping();
          const gp = a.layout.lanes.find(l => l.row === 9).dock.gaps[1]; a.place(gp, 10); a.hopTo(0, -1); out.gapHop = a.rex.hop > 0; a.stepOnly(10); out.gapRow = a.rex.row; out.mode = a.S.mode;
          const g0 = Math.min.apply(null, a.layout.lanes.find(l => l.row === 9).dock.gaps); a.place(g0, 9); a.hopTo(-1, 0); out.sideHop = a.rex.hop; out.sideX = a.rex.x; out.g0 = g0; a.place(g0 + 1, 9); a.hopTo(0, -1); a.stepOnly(10); out.upRow = a.rex.row; out.lives2 = a.S.lives; return out; }""")
        check(r["plankHop"] == 0 and r["plankRow"] == 10 and r["lives"] == 3 and r["bump"], "47: rowing into dock planks just stops the boat (no hop, no life lost, a little bump)")
        check(r["gapHop"] and r["gapRow"] == 9 and r["mode"] == "play", "47: the boat passes through the gap")
        check(r["sideHop"] == 0 and r["sideX"] == r["g0"] * 16 + 8, "47: planks beside the gap stop a sideways row too")
        check(r["upRow"] == 8 and r["lives2"] == 3, "47: and out the top of the gap into open water")
        # ---- 48: ships: hull in the way blocks the hop, the gap lets it pass, the gaps move, a ship on top of the boat is a crash ----
        ev(OPEN, 48)
        r = ev("""() => { const a = __FF.arc, out = {}, row = %d; let hull = null, n = 0;
          // find a moment when a hull is centred over a cell and a clear cell exists
          while (n++ < 900) { const its = a.laneItemsAt(row, a.now() + 8); hull = its.find(i => i.type === 'ship' && i.x > 40 && i.x + i.len < 190); if (hull) break; a.stepOnly(1); }
          const cx = hull.x + hull.len / 2, col = Math.round((cx - 8) / 16); a.place(col, row + 1); a.hopTo(0, -1); out.blockedHop = a.rex.hop; out.blockedRow = a.rex.row; out.lives = a.S.lives;
          let gapCol = -1; for (let c = 0; c < 14; c++) if (!a.hopBlockedAt(row, c * 16 + 8, a.now() + 8)) { gapCol = c; break; }
          out.gapCol = gapCol; a.place(gapCol, row + 1); a.hopTo(0, -1); out.gapHop = a.rex.hop > 0;
          // the gaps move: the same lane a second later
          const x0 = a.laneItemsAt(row, a.now()).map(i => Math.round(i.x)), x1 = a.laneItemsAt(row, a.now() + 60).map(i => Math.round(i.x)); out.moved = JSON.stringify(x0) !== JSON.stringify(x1);
          const dirs = [row, row - 1].map(r => Math.sign(a.laneItemsAt(r, 0)[0] ? a.laneItemsAt(r, 61)[0].vx : 0)); out.opposite = dirs[0] * dirs[1] < 0;
          return out; }""" % L48["shipLanes"][0])
        check(r["blockedHop"] == 0 and r["blockedRow"] == r["blockedRow"] and r["lives"] == 3, "48: rowing into a ship's hull stops the boat (no life lost)")
        check(r["gapCol"] >= 0 and r["gapHop"], "48: the gap between two ships lets the boat in (col %s)" % r["gapCol"])
        check(r["moved"], "48: the ships (and so the gaps) slide across the lane")
        check(r["opposite"], "48: neighbouring ship lanes sail opposite ways (gaps open and close against each other)")
        ev(OPEN, 48)
        r = ev("""() => { const a = __FF.arc, row = %d; let n = 0, hull = null; while (n++ < 900) { hull = a.laneItemsAt(row, a.now() + 1).find(i => i.x > 30 && i.x + i.len < 195 && i.len > 40); if (hull) break; a.stepOnly(1); }
          a.place(Math.round((hull.x + hull.len / 2 - 8) / 16), row); const l0 = a.S.lives; a.stepOnly(2); return [l0, a.S.lives, a.S.dieText, a.S.dieKind]; }""" % L48["shipLanes"][0])
        check(r[1] == r[0] - 1 and r[3] == "hit" and r[2] == "CRASH!", "48: a ship sliding into the boat costs one life with a cartoon CRASH! (%s)" % r[2])
        # a cannonball: hit = BOINK, one life
        r = ev("""() => { const a = __FF.arc; __FF.p2.p2PlayTest(1, 3); const b = __FF.arc; b.pause(); let n = 0; while (b.S.mode !== 'play' && n++ < 400) b.stepOnly(1); const row = %d; n = 0; let ball = null;
          while (n++ < 900) { ball = b.laneItemsAt(row, b.now() + 1).find(i => i.type === 'cannonball' && i.x > 30 && i.x < 190); if (ball) break; b.stepOnly(1); }
          b.place(Math.round((ball.x + ball.len / 2 - 8) / 16), row); const l0 = b.S.lives; b.stepOnly(2); return [l0, b.S.lives, b.S.dieText]; }""" % ev("""() => __FF.ARCADE_LAYOUTS.p2crossing.p2s1l3.lanes.find(l => (l.items || []).some(i => i.type === 'cannonball')).row"""))
        check(r[1] == r[0] - 1 and r[2] == "BOINK!", "48: a cannonball hit costs one life with a cartoon BOINK! (%s)" % r[2])
        # ---- far side: only the berths (no ladders) take the boat on 46-48; ladder cols on 49 ----
        for lv in (46, 47, 48, 49):
            ev(OPEN, lv)
            r = ev("""() => { const a = __FF.arc, out = {}; const L = a.layout; a.place(L.goal.cols[0] === 5 ? 6 : 5, 1); a.hopTo(0, -1); out.wrongHop = a.rex.hop; out.wrongRow = a.rex.row;
              a.place(L.goal.cols[0], 1); a.hopTo(0, -1); out.rightHop = a.rex.hop > 0; a.stepOnly(10); out.mode = a.S.mode; return out; }""")
            check(r["wrongHop"] == 0 and r["wrongRow"] == 1 and r["rightHop"] and r["mode"] == "win", "level %d: the far side only takes the boat at its %s, then STAGE CLEAR" % (lv, "ladder" if lv == 49 else "berth"))
        # ---- 49 boarding: Reginald climbs the rope ladder (not just a flat win) ----
        ev(OPEN, 49)
        r = ev("""() => { const a = __FF.arc; a.place(3, 1); a.input.tap = 'up'; a.stepOnly(1); a.stepOnly(10); const out = {}; const px = () => { const was = a.S.paused; a.S.paused = false; a.draw(); a.S.paused = was; return document.getElementById('arcv').toDataURL(); };
          out.t0 = a.S.t; const f0 = px(); a.stepOnly(50); const f1 = px(); a.stepOnly(40); const f2 = px(); a.stepOnly(70); const f3 = px(); out.differ = f0 !== f1 && f1 !== f2 && f2 !== f3; a.stepOnly(200); out.ended = a.S.ended; return out; }""")
        check(r["differ"], "49: the scene scrolls and Reginald climbs aboard over the win animation")
        # ---- the sim: beatable + difficulty ----
        ev("() => { window.__HS = window.__HS || eval(%s); }" % repr(SIM) if False else "(sim) => { window.__HS = eval(sim); }", SIM)
        res = {}
        for lv in (46, 47, 48, 49):
            for sk, n in (("expert", 6), ("average", 80)):
                out = ev("""([lv, sk, n]) => { const o = []; for (let i = 0; i < n; i++) { __FF.arcCleanup && __FF.arcCleanup(); __FF.p2.p2PlayTest(1, lv - 45); __FF.arc.pause(); o.push(__HS.trial(sk, 5000 + i * 11 + lv, {})); } __FF.arcCleanup && __FF.arcCleanup(); return o; }""", [lv, sk, n])
                res[(lv, sk)] = (sum(x["won"] for x in out) / n, sum(x["deaths"] for x in out) / n)
        for lv in (46, 47, 48, 49):
            check(res[(lv, "expert")][0] == 1.0 and res[(lv, "expert")][1] <= 0.5, "level %d is beatable: the careful simulated rower wins %d%% of tries with %.2f lives lost per try" % (lv, res[(lv, "expert")][0] * 100, res[(lv, "expert")][1]))
        av_lost = [res[(lv, "average")][1] for lv in (46, 47, 48, 49)]
        check(av_lost[1] >= av_lost[0] - 0.05 and av_lost[1] < av_lost[2] < av_lost[3] and av_lost[0] < av_lost[2], "difficulty climbs 46 <= 47 < 48 < 49 (average rower, lives lost per try: %s)" % ["%.2f" % x for x in av_lost])
        check(res[(49, "average")][0] > 0.1, "49 is very hard but still beatable by an average rower (%d%% wins)" % (res[(49, "average")][0] * 100))
        # ---- fits + screenshots ----
        for lv in (47, 48, 49):
            ev("(lv) => { __FF.arcCleanup && __FF.arcCleanup(); __FF.p2.p2PlayTest(1, lv - 45); }", lv)
            page.wait_for_function("() => __FF.arc && __FF.arc.S.mode === 'play'", timeout=8000); page.wait_for_timeout(500)
            o = ev("[document.documentElement.scrollWidth <= innerWidth, document.documentElement.scrollHeight <= innerHeight, (() => { const r = document.getElementById('arcv').getBoundingClientRect(); return r.width > 100 && r.height > 100 && r.bottom <= innerHeight + 1; })()]")
            check(all(o), "level %d fits the %s screen (no scroll, canvas fully visible)" % (lv, vname))
            fn = OUT + "harbor-L%d-%s.png" % (lv, vname); page.screenshot(path=fn)
            if vname == "ipad" and SHOTS: os.makedirs(SHOTS, exist_ok=True); page.screenshot(path=os.path.join(SHOTS, "harbor-L%d-ipad.png" % lv))
        # boarding on the real clock (RAF running), a frame mid-climb
        ev("() => { __FF.arcCleanup && __FF.arcCleanup(); __FF.p2.p2PlayTest(1, 4); }"); page.wait_for_function("() => __FF.arc && __FF.arc.S.mode === 'play'", timeout=8000)
        ev("() => { const a = __FF.arc; a.place(3, 1); a.input.tap = 'up'; }"); page.wait_for_function("() => __FF.arc.S.mode === 'win' && __FF.arc.S.t >= 100", timeout=8000)
        page.screenshot(path=OUT + "harbor-L49-board-%s.png" % vname)
        if vname == "ipad" and SHOTS: page.screenshot(path=os.path.join(SHOTS, "harbor-L49-boarding-ipad.png"))
        check(not errs, "no console errors (%s)" % errs[:2])
        ctx.close()
    br.close()
print("\n%d failure(s)" % len(fails)); [print("  - " + f) for f in fails]
sys.exit(1 if fails else 0)
