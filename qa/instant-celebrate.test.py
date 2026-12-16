# Instant mastery celebrations (Joe t557u): python3 qa/instant-celebrate.test.py [base_url]   screenshots -> $OUT
# The moment the last fact of an operation is mastered the game freezes, plays the celebration (back to back if several are due),
# then puts the player back right where they were. Checked in the duel, a math minute and an arcade run, with a normal fake guest.
# env ONLY=desktop,ipad,iphone to run a subset
import os, sys
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18437/"
OUT = os.environ.get("OUT", "/tmp/ffqa/"); os.makedirs(OUT, exist_ok=True)
SIZES_ALL = [("ipad", 1024, 768, True), ("iphone", 844, 390, True), ("desktop", 1280, 800, False)]
SIZES = [x for x in SIZES_ALL if not os.environ.get("ONLY") or x[0] in os.environ["ONLY"].split(",")]
fails = []
def check(cond, msg):
    print(("  ok  " if cond else "  FAIL ") + msg)
    if not cond: fails.append(msg)

MARK = """([ops, all]) => { const P = __FF.Progress, E = __FF.E;
  ops.forEach(op => { const st = P.opState(op); (all ? E.opMasteryPool(op) : E.firstWayPool(op)).forEach(f => { st.done[f.id] = 1; delete st.m[f.id]; }); }); P.save(); }"""
UNMARK = """([op, id]) => { const st = __FF.Progress.opState(op); delete st.done[id]; st.m[id] = 2; __FF.Progress.save(); }"""

def new_page(b, w, h, touch):
    ctx = b.new_context(viewport={"width": w, "height": h}, has_touch=touch)
    pg = ctx.new_page(); errs = []
    pg.add_init_script("localStorage.setItem('ff.intro.v1','1')")
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(BASE); pg.wait_for_timeout(700)
    pg.evaluate("localStorage.removeItem('ff.guest.v2')"); pg.reload(); pg.wait_for_timeout(1000)
    pg.evaluate("__FF.guest(); __FF.setAnim(1)")
    return pg, errs

def finish_opm(pg):
    """click Continue on every celebration in the chain; returns the kinds seen in order"""
    seen = []
    for i in range(12):
        o = pg.evaluate("__FF.opm && { op: __FF.opm.op, kind: __FF.opm.kind }")
        if not o: break
        seen.append(o["op"] + ":" + o["kind"])
        pg.wait_for_function("__FF.opm && __FF.opm.ready", timeout=4000)
        pg.click(".opmgo"); pg.wait_for_timeout(120)
    return seen

def duel_scenario(pg, name, size):
    print("-- duel")
    pg.evaluate(MARK, [["add"], False])
    pg.evaluate(UNMARK, ["add", "add:A:13,13"])
    pg.evaluate("""() => { const P = __FF.Progress; Object.assign(P.J, { op: 0, stop: __FF.E.END_STOP, level: 1, phase: 'arcade', lives: 3, carry: 0, lastCarry: 0, done: false }); delete P.J.tp; P.save(); __FF.duelScreen({ lv: 1 }); }""")
    check(pg.evaluate("!__FF.noPoints"), "normal guest (points on, not a teacher save)")
    got = None
    for i in range(300):
        pg.evaluate("__FF.duelFinish()")
        ph = pg.evaluate("__FF.G.D.phase + ':' + (__FF.G.D.anim ? 1 : 0)")
        if ph != "fight:0" or not pg.evaluate("!!__FF.G.cur") or pg.evaluate("__FF.G.busy"): pg.wait_for_timeout(20); continue
        c = pg.evaluate("__FF.G.cur.f.id")
        if c != "add:A:13,13" and not pg.evaluate("__FF.Progress.opState('add').done['add:A:13,13']"):
            pg.evaluate("__FF.G.st.bag.push('add:A:13,13')")
        if c == "add:A:13,13":
            pre = pg.evaluate("({ lives: __FF.Progress.J.lives, pts: __FF.points, lv: __FF.G.D.lv, p: __FF.G.D.p })")
            r = pg.evaluate("__FF.answer(__FF.E.answerOf(__FF.G.cur.f, __FF.G.cur.pos), 500)")
            if r and r.get("exploded"): got = (pre, r); break
        else:
            pg.evaluate("__FF.answer(__FF.E.answerOf(__FF.G.cur.f, __FF.G.cur.pos), 2500)")
    check(got is not None, "the last first-way addition fact exploded in the duel")
    if not got: return
    pre, r = got
    # INSTANT: the celebration is up in the same breath as the answer
    s0 = pg.evaluate("({ opm: __FF.opm && __FF.opm.op + ':' + __FF.opm.kind, shown: !!document.querySelector('.opm'), frozen: __FF.holds.has('pause'), pend: __FF.pendingOpMastery.length, f: __FF.G.D.f, t: __FF.G.D.anim && __FF.G.D.anim.t, p: __FF.G.D.p, gn: __FF.gnow(), pts: __FF.points })")
    check(s0["opm"] == "add:first" and s0["shown"], "ADDITION FACTS MASTERED! is on screen right after the answer (%s)" % s0["opm"])
    check(s0["frozen"] and s0["pend"] == 0, "the duel is frozen under it and nothing is left queued")
    pg.wait_for_timeout(900)
    s1 = pg.evaluate("({ f: __FF.G.D.f, t: __FF.G.D.anim && __FF.G.D.anim.t, p: __FF.G.D.p, gn: __FF.gnow(), pts: __FF.points, lives: __FF.Progress.J.lives, ph: __FF.G.D.phase, lv: __FF.G.D.lv })")
    check(s1["f"] == s0["f"] and s1["t"] == s0["t"] and s1["gn"] == s0["gn"], "duel frames, move animation and answer clock did not move while it played")
    check(s1["lives"] == pre["lives"] and s1["lv"] == pre["lv"] and s1["p"] == s0["p"], "same lives (%s), same level, same position" % s1["lives"])
    pg.screenshot(path=OUT + ("instant-celebrate-duel.png" if name == "desktop" else "instant-celebrate-duel-%s.png" % name))
    seen = finish_opm(pg)
    check(seen == ["add:first"], "one celebration, then Continue (%s)" % seen)
    pg.wait_for_timeout(250)
    s2 = pg.evaluate("({ opm: !!__FF.opm, el: !!document.querySelector('.opm'), frozen: __FF.holds.has('pause'), f: __FF.G.D.f, p: __FF.G.D.p, lives: __FF.Progress.J.lives, lv: __FF.G.D.lv, pts: __FF.points, again: __FF.noteOpMastery().length, ctx: __FF.audioState().ctx })")
    check(not s2["opm"] and not s2["el"] and not s2["frozen"], "celebration gone and the duel is unfrozen")
    check(s2["f"] > s1["f"] and s2["lives"] == pre["lives"] and s2["lv"] == pre["lv"] and s2["p"] == s1["p"], "back in the fight: frames run again, same lives, level and position")
    check(s2["pts"] == s1["pts"] and s2["pts"] - pre["pts"] >= 20000 and s2["pts"] - pre["pts"] < 21500 and s2["again"] == 0, "the +20,000 was paid once (+%s), asking again pays nothing" % (s2["pts"] - pre["pts"]))
    m = pg.evaluate("(() => { const el = document.querySelector('#h-mast'); const t = (el && !el.hidden && el.textContent) || ''; const n = t.match(/(\d+)\s*\/\s*(\d+)/); return { t, got: n && +n[1], tot: n && +n[2] }; })()")
    check(m["tot"] and m["got"] < m["tot"], "the celebration was tied to addition alone: the combined All Facts meter was nowhere near full (%s) and it re-rendered after the celebration" % m["t"])
    check(s2["ctx"] in (None, "running"), "audio is still running (%s)" % s2["ctx"])
    pg.screenshot(path=OUT + ("instant-celebrate-return.png" if name == "desktop" else "instant-celebrate-return-%s.png" % name))
    # keep fighting: the next answers work
    for i in range(40):
        pg.evaluate("__FF.duelFinish()")
        if pg.evaluate("__FF.G.D.phase == 'fight' && !!__FF.G.cur && !__FF.G.busy && !__FF.G.D.anim"): break
        pg.wait_for_timeout(20)
    a = pg.evaluate("__FF.G.D.stats.answers"); pg.evaluate("__FF.solve(2500)")
    check(pg.evaluate("__FF.G.D.stats.answers") == a + 1, "the next duel answer counts normally")

def math_start(pg):
    pg.evaluate("document.querySelectorAll('.tveil').forEach(v => v.remove())")
    pg.evaluate("__FF.jump(0, 1)"); pg.wait_for_timeout(250)
    if pg.locator("text=Go to Landmark 1").count(): pg.click("text=Go to Landmark 1"); pg.wait_for_timeout(250)
    if pg.locator("text=Go!").count(): pg.click("text=Go!"); pg.wait_for_timeout(300)
    if pg.evaluate("__FF.G.screen") != "play": pg.evaluate("__FF.startRound()"); pg.wait_for_timeout(250)
    for i in range(100):
        if pg.evaluate("!__FF.G.busy && !!__FF.cur()"): break
        pg.wait_for_timeout(50)

def math_scenario(pg, name, size, many):
    print("-- math minute" + (" (every operation at once: the grand finale)" if many else " (two operations at once)"))
    pg.evaluate("localStorage.removeItem('ff.guest.v2')"); pg.reload(); pg.wait_for_timeout(900); pg.evaluate("__FF.guest(); __FF.setAnim(1)")
    math_start(pg)
    check(pg.evaluate("__FF.G.screen") == "play" and pg.evaluate("!!__FF.cur()"), "in a math minute")
    cur = pg.evaluate("__FF.cur()")
    if many:
        pg.evaluate(MARK, [["add", "sub", "mul", "div"], True])
        pg.evaluate("""() => { const E = __FF.E; E.OP_ORDER.forEach(op => { const st = __FF.Progress.opState(op); E.opMasteryPool(op).forEach(f => { st.done[f.id] = 1; }); }); __FF.Progress.save(); }""")
        # leave exactly the current fact (and its form A) un-mastered in add so one quick answer finishes everything
    else:
        pg.evaluate(MARK, [["add", "sub"], False])
    pg.evaluate(UNMARK, [cur["op"], cur["id"]])
    if many: pg.evaluate("() => { const st = __FF.Progress.opState('%s'); delete st.done['%s']; st.m['%s'] = 2; }" % (cur["op"], cur["id"], cur["id"]))
    pre = pg.evaluate("({ solved: __FF.G.R.solved, strength: __FF.G.R.strength, mist: __FF.G.R.mistakes, left: __FF.timeLeft(), lives: __FF.Progress.J.lives, pts: __FF.points, id: __FF.cur().id })")
    r = pg.evaluate("__FF.answer(__FF.E.answerOf(__FF.G.cur.f, __FF.G.cur.pos), 500)")
    check(r and r.get("exploded"), "the answer mastered the last fact (%s)" % (r and r.get("kind")))
    s0 = pg.evaluate("({ shown: !!document.querySelector('.opm'), op: __FF.opm && __FF.opm.op + ':' + __FF.opm.kind, frozen: __FF.holds.has('pause'), left: __FF.timeLeft(), over: __FF.G.R.over })")
    check(s0["shown"] and not s0["over"] and s0["frozen"], "celebration is up at once, the round did not end (%s)" % s0["op"])
    pg.wait_for_timeout(1700)
    s1 = pg.evaluate("({ left: __FF.timeLeft(), busy: __FF.G.busy, id: __FF.cur() && __FF.cur().id })")
    check(abs(s1["left"] - s0["left"]) < 0.06, "the math-minute clock is stopped (%.2f s -> %.2f s over 1.7 s)" % (s0["left"], s1["left"]))
    if name == "desktop" or True: pg.screenshot(path=OUT + "instant-celebrate-math-%s%s.png" % (name, "-grand" if many else ""))
    seen = finish_opm(pg)
    want = (["add:first", "add:family", "sub:first", "sub:family", "mul:first", "mul:family", "div:first", "div:grand"] if many else ["add:first", "sub:first"])
    if many: check(len(seen) == 8 and seen[-1] == "div:grand" and set(seen) >= {"add:first", "sub:first", "mul:first", "div:first", "div:grand"}, "all of them played back to back, the grand finale last (%s)" % ", ".join(seen))
    else: check(seen == want, "two at once play back to back, in order (%s)" % ", ".join(seen))
    left_end = pg.evaluate("__FF.timeLeft()")
    check(abs(left_end - s0["left"]) < 0.5, "clock still where it was after the whole chain (%.2f -> %.2f)" % (s0["left"], left_end))
    check(not pg.evaluate("__FF.holds.has('pause')") and not pg.evaluate("__FF.instantNow"), "unfrozen")
    pg.wait_for_function("!__FF.G.busy && !!__FF.cur()", timeout=5000)
    after = pg.evaluate("({ solved: __FF.G.R.solved, strength: __FF.G.R.strength, mist: __FF.G.R.mistakes, over: __FF.G.R.over, lives: __FF.Progress.J.lives, pts: __FF.points, left: __FF.timeLeft(), again: __FF.noteOpMastery().length, screen: __FF.G.screen })")
    check(after["solved"] == pre["solved"] + 1 and after["strength"] == pre["strength"] and after["mist"] == pre["mist"] and not after["over"] and after["screen"] == "play", "back in the minute: same strength and mistakes, the answered problem counted once")
    check(after["lives"] == pre["lives"] and after["again"] == 0, "same lives, nothing left to pay")
    bonus = after["pts"] - pre["pts"]
    per = {"add": 20000, "sub": 20000, "mul": 25000, "div": 30000}; fam = {"add": 35000, "sub": 35000, "mul": 40000}
    exp = (20000 + 35000 + 20000 + 35000 + 25000 + 40000 + 30000 + 45000 + 100000) if many else 40000
    check(exp <= bonus < exp + 2000, "bonuses paid exactly once (+%s, expected about +%s)" % (bonus, exp))
    n = pg.evaluate("__FF.G.R.solved"); pg.evaluate("__FF.solve(2500)")
    check(pg.evaluate("__FF.G.R.solved") == n + 1 or pg.evaluate("__FF.G.R.over"), "play carries on with the next problem")

def arcade_scenario(pg, name, size):
    print("-- arcade run")
    pg.evaluate("localStorage.removeItem('ff.guest.v2')"); pg.reload(); pg.wait_for_timeout(900); pg.evaluate("__FF.guest(); __FF.setAnim(1)")
    pg.evaluate("document.querySelectorAll('.tveil').forEach(v => v.remove())")
    pg.evaluate("__FF.climb(3)"); pg.wait_for_timeout(1500)
    check(pg.evaluate("!!__FF.arc && !__FF.arc.S.ended && !__FF.arc.S.paused"), "an arcade run is going")
    pg.evaluate("window.__snap = () => { const S = __FF.arc.S, o = {}; for (const k in S) if (typeof S[k] === 'number' || typeof S[k] === 'boolean' || typeof S[k] === 'string') o[k] = S[k]; return JSON.stringify(o); }")
    bgm0 = pg.evaluate("__FF.bgm.playing")
    pre = pg.evaluate("({ lives: __FF.arc.S.lives, jl: __FF.Progress.J.lives, pts: __FF.points })")
    # a mastery celebration comes due while the arcade is on screen (e.g. facts merged in): it still interrupts at once
    pg.evaluate(MARK, [["sub"], False]); got = pg.evaluate("__FF.noteOpMastery().length")
    check(got == 1, "a celebration came due (%s)" % got)
    check(pg.evaluate("__FF.instantOpm()"), "it interrupts the arcade run")
    pg.wait_for_timeout(200)
    a = pg.evaluate("__snap()"); pg.wait_for_timeout(1200); b = pg.evaluate("__snap()")
    check(pg.evaluate("__FF.arc.S.paused") and a == b, "arcade world frozen while it plays (no movement, timers or enemies)")
    check(bgm0 and not pg.evaluate("__FF.bgm.playing"), "arcade music paused (was playing: %s)" % bgm0)
    pg.screenshot(path=OUT + "instant-celebrate-arcade-%s.png" % name)
    seen = finish_opm(pg)
    check(seen == ["sub:first"], "Subtraction celebration played (%s)" % seen)
    pg.wait_for_timeout(500)
    c = pg.evaluate("__snap()"); pg.wait_for_timeout(500); d = pg.evaluate("__snap()")
    check(not pg.evaluate("__FF.arc.S.paused") and c != d, "arcade running again")
    check(pg.evaluate("__FF.arc.S.lives") == pre["lives"] and pg.evaluate("__FF.Progress.J.lives") == pre["jl"], "same lives")
    check(bool(bgm0) == bool(pg.evaluate("__FF.bgm.playing")), "arcade music back on")
    check(pg.evaluate("__FF.noteOpMastery().length") == 0 and pg.evaluate("__FF.points") - pre["pts"] >= 20000 and pg.evaluate("__FF.points") - pre["pts"] < 20500, "+20,000 paid once")

def fallback_scenario(pg):
    print("-- fallback: nothing playing")
    pg.evaluate("localStorage.removeItem('ff.guest.v2')"); pg.reload(); pg.wait_for_timeout(900); pg.evaluate("__FF.guest(); __FF.setAnim(1)")
    pg.evaluate(MARK, [["mul"], False]); pg.evaluate("__FF.noteOpMastery()")
    check(pg.evaluate("__FF.instantOpm()") is False and pg.evaluate("__FF.pendingOpMastery.length") == 1, "on a menu it stays queued (old behavior: plays when the map opens)")

with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"])
    for name, w, h, touch in SIZES:
        print("==", name, w, h)
        for scen in ("duel", "math2", "grand", "arcade"):
            pg, errs = new_page(b, w, h, touch)
            try:
                if scen == "duel": duel_scenario(pg, name, (w, h))
                elif scen == "math2": math_scenario(pg, name, (w, h), False)
                elif scen == "grand": math_scenario(pg, name, (w, h), True)
                else: arcade_scenario(pg, name, (w, h)); fallback_scenario(pg)
            except Exception as e:
                check(False, "%s scenario crashed: %s" % (scen, str(e)[:300]))
            check(not errs, "no page errors (%s)" % (errs[:2],))
            pg.context.close()
    b.close()
print("\nFAILS:", len(fails)); [print("  -", f) for f in fails]
sys.exit(1 if fails else 0)
