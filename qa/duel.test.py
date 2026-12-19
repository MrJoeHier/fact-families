# Final Duel (round 11, 4 levels: flat rock, fallen log, hilltop, rowboat) QA: python3 qa/duel.test.py [base_url]   screenshots -> $OUT
# Timing tiers, 3 back / 5 forward, unmastered facts only, mastery from fast answers, the loss / win scenes, out of lives ->
# math minute -> duel again, pause, teacher tools, and real iPad touch on the keypad.
import sys, os, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from ffqa import skip_score_flash, skip_ending, wait_contains
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18601/"
OUT = os.environ.get("OUT", "/tmp/ffqa/")
fails = []
def check(cond, msg):
    print(("  ok  " if cond else "  FAIL ") + msg)
    if not cond: fails.append(msg)
START = """(lives) => { __FF.reset(); __FF.guest(); Object.assign(__FF.J, { op: 0, stop: 11, level: 1, phase: 'arcade', lives, carry: 0, lastCarry: 0, done: false }); __FF.Progress.save(); __FF.duelScreen(); __FF.duelManual(true); __FF.duelFinish(); }"""
with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    ctx = br.new_context(viewport={"width": 1180, "height": 820}, has_touch=True, device_scale_factor=2)
    page = ctx.new_page(); page.add_init_script("localStorage.setItem('ff.intro.v1', '1')"); errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    page.goto(BASE); page.wait_for_timeout(1200)
    ev = page.evaluate
    def shot(name): page.screenshot(path=OUT + name)
    def canvas(name):   # the duel scene alone, scaled up crisp
        import base64, io
        from PIL import Image
        u = ev("document.getElementById('duelcv').toDataURL('image/png')")
        Image.open(io.BytesIO(base64.b64decode(u.split(",")[1]))).convert("RGB").resize((672, 288), Image.NEAREST).save(OUT + name, optimize=True)
    def until_t(kind, t): ev("([k, t]) => { let n = 0; while (__FF.G.D && __FF.G.D.anim && __FF.G.D.anim.kind === k && __FF.G.D.anim.t < t && n++ < 3000) __FF.duelStep(1); }", [kind, t])

    print("== the tiers (pure rule)")
    T = ev("""() => { const m = __FF.duelMoveFor; return { wrong: m(0.5, false, []), spin: m(0.6, true, [0.6]), rex: m(1.5, true, [1.5]), clash: m(2.5, true, [2.5]), slow: m(3.4, true, [3.4]),
      flip: m(1.9, true, [1.2, 1.4, 1.9]), noflip: m(1.9, true, [1.9, 1.9, 1.9]), two: m(0.5, true, [0.5, 0.5]) }; }""")
    check(T == {"wrong": "pete", "spin": "spin", "rex": "rex", "clash": "clash", "slow": "pete", "flip": "flip", "noflip": "rex", "two": "spin"},
          "wrong/3 s+ -> Pete strikes, 2-3 s clash, 1-2 s strike, under 1 s spin, 3 right in a row under 5 s -> flip (%s)" % T)
    check(ev("[__FF.DUEL.BACK_LOSE, __FF.DUEL.FWD_WIN, __FF.duelX(0) < (__FF.duelX(-3) + __FF.duelX(8)) / 2]") == [3, 5, True], "3 steps back loses (the base config), and the fight starts nearer Rex's end")

    print("== four levels, faster each time (lightning round)")
    L = ev("__FF.DUEL_LEVELS.map(l => [l.key, l.SPIN_SECS, l.STRIKE_SECS, l.CLASH_SECS, l.FLIP_SECS, l.FWD_WIN])")
    print("  levels:", L)
    check([l[0] for l in L] == ["rock", "log", "hill", "boat"], "level order: flat rock, fallen log, hilltop, rowboat (%s)" % [l[0] for l in L])
    check(all(L[i + 1][k] < L[i][k] for i in range(3) for k in (1, 2, 3, 4)), "every timing (spin, strike, Pete's strike, flip) is faster each level")
    check([l[5] for l in L] == [6, 6, 6, 6] and L[0][1:5] == [1, 2, 3, 5], "level 1 keeps the old timings; pushes needed 6 on every level (Dec 2 pm t193u, was 3, 4, 4, 5) (%s)" % [l[5] for l in L])
    check([l[1:5] for l in L] == [[1, 2, 3, 5], [0.85, 1.65, 2.5, 4.2], [0.7, 1.3, 2, 3.4], [0.55, 1.0, 1.6, 2.8]] and [l[0] for l in L] == ["rock", "log", "hill", "boat"], "timings spin / strike / Pete strikes / flip: L1 1/2/3/5, L2 .85/1.65/2.5/4.2, L3 .7/1.3/2/3.4, L4 .55/1/1.6/2.8")
    check(ev("__FF.DUEL_LEVELS.map(l => l.ANIM)") == [1, 0.9, 0.8, 0.7], "animation speeds stay 100 / 90 / 80 / 70 %")
    # the arena does not grow: each level's track still ends where it used to (rock 144, log 160, hill 160, boat 176) so Pete's last spot stays on the rock / log / hill / boat, with smaller steps
    tr = ev("__FF.DUEL_LEVELS.map((l, i) => { const xs = []; for (let p = -3; p <= l.FWD_WIN; p++) xs.push(__FF.duelX(p, i + 1)); return [xs[0], xs[xs.length - 1], Math.min(...xs.slice(1).map((x, k) => x - xs[k])), xs.length]; })")
    check([t[0] for t in tr] == [48] * 4 and [round(t[1]) for t in tr] == [144, 160, 160, 176], "Rex's edge stays at x=48 and Pete's last spot at 144 / 160 / 160 / 176 on levels 1-4 (%s)" % [[round(t[0]), round(t[1])] for t in tr])
    check(all(t[2] >= 10 and t[3] == l[5] + 4 for t, l in zip(tr, L)), "steps are still at least 10 px wide (%s) so the fighters never overlap or leave the screen" % [round(t[2], 1) for t in tr])
    HUDW = ev("__FF.DUEL_LEVELS.map(l => { const n = 3 + l.FWD_WIN + 1, sw = n > 10 ? 7 : 9; return 224 - 4 - n * sw; })")
    check(all(h > 121 for h in HUDW), "the push-back track in the HUD starts right of the level pips for every level (x = %s)" % HUDW)
    T4 = ev("""() => { const m = __FF.duelMoveFor, c = __FF.duelCfgFor(4); return { spin: m(0.5, true, [0.5], c), rex: m(0.8, true, [0.8], c), clash: m(1.3, true, [1.3], c), slow: m(1.7, true, [1.7], c),
      flip: m(0.9, true, [0.8, 0.9, 0.9], c), noflip: m(0.95, true, [0.95, 0.95, 0.95], c), old: m(1.5, true, [1.5], __FF.duelCfgFor(1)) }; }""")
    check(T4 == {"spin": "spin", "rex": "rex", "clash": "clash", "slow": "pete", "flip": "flip", "noflip": "rex", "old": "rex"},
          "level 4: under 0.55 s spin, under 1.0 s strike, 1.0-1.6 s clash, 1.6 s+ Pete strikes, flip needs 3 in under 2.8 s (%s)" % T4)

    print("== moves in the boat")
    ev(START, 3); canvas("duel-0-swords-up.png")
    check(ev("[__FF.duel.phase, __FF.duel.p, !!__FF.cur()]") == ["fight", 0, True], "after 'Avast! Swords up!' the first fact is up and the fight is at spot 0")
    steps = []
    for ms, nm in ((500, "spin"), (1500, "rex"), (2500, "clash")):
        ev(START, 3); ev("(ms) => __FF.solve(ms)", ms); a = ev("__FF.duel.anim"); ev("__FF.duelStep(26)"); canvas("duel-move-%s.png" % nm); ev("__FF.duelFinish()"); steps.append((a, ev("__FF.duel.p")))
    ev(START, 3); ev("__FF.wrong(500)"); a = ev("__FF.duel.anim"); ev("__FF.duelStep(18)"); canvas("duel-move-pete-strikes.png"); ev("__FF.duelFinish()"); steps.append((a, ev("__FF.duel.p")))
    check(steps == [("spin", 1), ("rex", 1), ("clash", 0), ("pete", -1)], "spin and strike push Pete back, a clash moves nobody, a wrong answer pushes Rex back (%s)" % steps)
    ev(START, 3); ev("__FF.G.D.p = -1")
    for ms in (900, 1500, 1800): ev("(ms) => __FF.solve(ms)", ms); a = ev("__FF.duel.anim"); (ev("__FF.duelStep(30)") if ms == 1800 else None); (canvas("duel-move-flip.png") if ms == 1800 else None); ev("__FF.duelFinish()")
    check(a == "flip" and ev("__FF.duel.p") == 2 and ev("__FF.duel.stats.flips") == 1, "3 right in a row in under 5 s -> Rex flips (and that 3rd answer counts once): spot %s" % ev("__FF.duel.p"))
    # no answer in 3 s: Pete strikes, the fact keeps its color
    ev(START, 3)
    r = ev("""async () => { const id = __FF.cur().id, op = id.split(':')[0], st = __FF.Progress.opState(op), m0 = st.m[id] || 0; __FF.advance(3200); await new Promise(r => setTimeout(r, 350));
      const anim = __FF.duel.anim; __FF.duelFinish(); return { anim, p: __FF.duel.p, same: (st.m[id] || 0) === m0, timeouts: __FF.duel.stats.timeouts }; }""")
    check(r == {"anim": "timeout", "p": -1, "same": True, "timeouts": 1}, "no answer in 3 seconds -> 'Too slow!', Pete strikes, the fact keeps its color (%s)" % r)

    print("== which facts")
    r = ev("""() => { __FF.reset(); __FF.guest(); const E = __FF.E, keep = new Set(['add:A:3,4', 'mul:B0:7,8', 'div:A:56,7']);
      E.OP_ORDER.forEach(op => { const st = __FF.Progress.opState(op); E.poolFor(op, 10).forEach(f => { if (!keep.has(f.id)) st.done[f.id] = 1; }); }); __FF.Progress.save();
      Object.assign(__FF.J, { op: 0, stop: 11, level: 1, phase: 'arcade', lives: 3, carry: 0, lastCarry: 0, done: false }); __FF.duelScreen(); __FF.duelManual(true); __FF.duelFinish();
      const seen = new Set(); for (let i = 0; i < 9; i++) { seen.add(__FF.cur().id); __FF.solve(2500); __FF.duelFinish(); } return [...seen].sort(); }""")
    check(r == ["add:A:3,4", "div:A:56,7", "mul:B0:7,8"], "only facts Rex hasn't mastered come up, and with only a few left they repeat (%s)" % r)
    r = ev("""() => { __FF.reset(); __FF.guest(); const E = __FF.E; E.OP_ORDER.forEach(op => { const st = __FF.Progress.opState(op); E.poolFor(op, 10).forEach(f => { st.done[f.id] = 1; }); }); __FF.Progress.save();
      Object.assign(__FF.J, { op: 0, stop: 11, level: 1, phase: 'arcade', lives: 3, carry: 0, lastCarry: 0, done: false }); __FF.duelScreen(); __FF.duelManual(true); __FF.duelFinish();
      const ops = new Set(); let rev = true; for (let i = 0; i < 16; i++) { const c = __FF.cur(); rev = rev && c.review; ops.add(c.op); __FF.solve(2500); __FF.duelFinish(); } return { rev, ops: ops.size }; }""")
    check(r["rev"] and r["ops"] >= 3, "all facts mastered -> a mixed review of all facts (%s)" % r)
    # fast answers count toward mastery, and the 3rd one explodes the fact
    ev(START, 3)
    r = ev("""() => { const c = __FF.cur(), st = __FF.Progress.opState(c.op); __FF.solve(600); const step = st.m[c.id]; __FF.duelFinish();
      const d = __FF.cur(), sd = __FF.Progress.opState(d.op); sd.m[d.id] = 2; __FF.solve(600); const boom = !!sd.done[d.id], n = __FF.duel.stats.conquered; __FF.duelFinish(); return { step, boom, n }; }""")
    check(r == {"step": 1, "boom": True, "n": 1}, "a fast answer is a mastery step, and the 3rd one explodes the fact like in a math minute (%s)" % r)
    page.wait_for_timeout(900)

    print("== losing: over the side, a life, the duel restarts; out of lives -> math minute -> duel again")
    ev(START, 2); ev("__FF.duelLevel(2); __FF.duelFinish()")   # on level 2 (the fallen log): a fall replays level 2, and so does the last life after the math minute (Joe t612u)
    for i in range(2): ev("__FF.wrong(500)"); ev("__FF.duelFinish()")
    ev("__FF.wrong(500)"); ev("__FF.duelStep(44)")
    check(ev("__FF.duel.anim") == "lose" and ev("__FF.duel.p") == -3, "3 steps back -> Rex goes over the side")
    for t, nm in ((26, "1-over-the-side"), (60, "2-big-splash"), (110, "3-pete-ha-ha-better-luck-next-time"), (200, "4-rex-climbs-back-dripping")):
        until_t("lose", t); canvas("duel-lose-%s.png" % nm)
    ev("__FF.duelFinish()")
    check(ev("[__FF.duel.lv, __FF.duel.phase, __FF.duel.p, __FF.J.lives]") == [2, "fight", 0, 1], "Rex climbs back in dripping wet, loses a life, and replays the SAME level (2), not level 1 (%s)" % ev("[__FF.duel.phase, __FF.duel.p, __FF.J.lives]"))
    shot("duel-lose-5-swords-up-again.png")
    for i in range(3): ev("__FF.wrong(500)"); ev("__FF.duelFinish()")
    t = page.inner_text("#overlay-root")
    check(ev("__FF.G.overlay") == "duelout" and "Out of lives" in t and ev("__FF.J.phase") == "math", "out of lives -> 'a math minute earns more lives'")
    shot("duel-out-of-lives.png")
    page.click('[data-act="stop"]'); page.wait_for_timeout(300)
    t = page.inner_text("#overlay-root")
    check("landmark 11" in t.lower() and "get the same fact three times quickly." in t.lower(), "the math minute card is for landmark 11 (the duel) and shows the two rule lines (%s)" % t.replace("\n", " | ")[:160])
    page.click("text=Go!"); page.wait_for_timeout(300)
    for i in range(40):
        if ev("!__FF.G.R || __FF.G.R.over"): break
        for k in range(60):
            if ev("!__FF.G.busy"): break
            page.wait_for_timeout(50)
        ev("__FF.solve(1000)")
    page.wait_for_timeout(900)
    t = page.inner_text("#overlay-root")
    check("To Face off" in t, "math minute passed -> 'To Face off'")
    page.click('[data-act="arcade"]'); page.wait_for_timeout(300); ev("__FF.duelManual(true); __FF.duelFinish()")
    check(ev("[__FF.duel.phase, __FF.duel.p, __FF.J.lives > 0, __FF.duel.lv]") == ["fight", 0, True, 2], "-> out of lives on level 2, then after the math minute the duel goes back to the SAME level 2 with the new lives (Joe t612u: 41-44 save progress per level)")

    print("== a loss on a later level (lives left): a life, and the SAME level again")
    ev(START, 3); ev("__FF.duelLevel(3); __FF.duelFinish()")
    check(ev("[__FF.duel.lv, __FF.duel.phase, __FF.duel.p]") == [3, "fight", 0], "QA hook: jump to level 3 (the hilltop)")
    for i in range(2): ev("__FF.wrong(500)"); ev("__FF.duelFinish()")
    ev("__FF.wrong(500)"); ev("__FF.duelStep(36)")
    check(ev("__FF.duel.anim") == "lose", "hilltop: 3 steps back -> Rex tumbles down the hill")
    for t, nm in ((30, "1-knocked-off"), (80, "2-tumbles-down-the-hill"), (130, "3-dazed-in-the-bush"), (200, "4-climbs-back-up")):
        until_t("lose", t); canvas("duel-hill-lose-%s.png" % nm)
    until_t("lose", 229); ev("__FF.duelStep(2)"); canvas("duel-hill-lose-5-same-level-again.png")
    ev("__FF.duelFinish()")
    check(ev("[__FF.duel.lv, __FF.duel.p, __FF.duel.phase, __FF.J.lives, __FF.duel.stats.restarts]") == [3, 0, "fight", 2, 1], "a loss on level 3 (with lives left) costs a life and replays level 3 (%s)" % ev("[__FF.duel.lv, __FF.duel.p, __FF.J.lives]"))
    check(ev("__FF.duel.cfg.CLASH_SECS") == 2.0 and ev("__FF.duel.cfg.lv") == 3, "and the timings are still level 3's")

    print("== the pushes really needed: 6 on every level")
    need = []
    for lv in (1, 2, 3, 4):
        ev(START, 3); ev("(n) => { __FF.duelLevel(n); __FF.duelFinish(); __FF.duelManual(true); }", lv); n = 0
        for i in range(30):
            if ev("!__FF.G.D || __FF.G.D.lv !== %d || __FF.G.D.phase !== 'fight' && __FF.G.D.phase !== 'enter' && __FF.G.D.phase !== 'intro'" % lv) or (lv == 4 and ev("__FF.G.D && __FF.G.D.phase") in ("win", "done")): break
            if ev("!!__FF.cur()"): ev("__FF.solve(900)"); n += 1
            ev("() => { let k = 0; while (__FF.G.D && __FF.G.D.anim && k++ < 3000 && __FF.G.D.anim.kind !== 'runoff' && __FF.G.D.anim.kind !== 'win') __FF.duelStep(1); }")
            if ev("__FF.G.D && __FF.G.D.anim && (__FF.G.D.anim.kind === 'runoff' || __FF.G.D.anim.kind === 'win')") : break
        need.append(n)
    check(need == [6, 6, 6, 6], "answering fast (0.9 s) pushes Pete back one spot per answer, so it takes %s answers to win levels 1-4" % need)
    print("== level 4 is a lightning round: Pete strikes after 2 s")
    ev(START, 3); ev("__FF.duelLevel(4); __FF.duelFinish(); __FF.duelManual(true)")
    r = ev("""async () => { __FF.advance(2100); await new Promise(r => setTimeout(r, 350)); const a = __FF.duel.anim; __FF.duelFinish(); return [a, __FF.duel.p]; }""")
    check(r == ["timeout", -1], "level 4: no answer in 2 s -> Too slow, Pete strikes (%s)" % r)

    print("== the chase: Rex knocks Pete off the terrain (no splash), Pete runs off RIGHT, Rex follows; the next level opens with Pete entering from the LEFT")
    for lv in (1, 2, 3):
        ev(START, 3); ev("(n) => { __FF.duelLevel(n); __FF.duelFinish(); }", lv); ev("__FF.sfx.log.length = 0")
        ev("() => { __FF.G.D.p = __FF.duel.cfg.FWD_WIN - 1; __FF.G.D.run = []; }"); ev("__FF.solve(1200)")
        ev("() => { let n = 0; while (__FF.G.D.anim && __FF.G.D.anim.kind !== 'runoff' && n++ < 500) __FF.duelStep(1); }")
        S = []
        for i in range(200):
            d = ev("__FF.duel"); 
            if d["anim"] != "runoff": break
            g = d["dbg"]; S.append((g["peteX"], g["rexX"], g["peteShow"], g["rexShow"])); ev("__FF.duelStep(2)")
        px = [x[0] for x in S[20:] if x[2]]; rx = [x[1] for x in S[44:] if x[3]]
        check(all(a <= b + 0.01 for a, b in zip(px, px[1:])) and px[-1] > 200 and not S[-1][2], "level %d: Pete is knocked off to the right, lands, gets up and runs off the right edge (x %.0f..%.0f)" % (lv, px[0], px[-1]))
        check(all(a <= b + 0.01 for a, b in zip(rx, rx[1:])) and not S[-1][3] and all(x[1] < x[0] for x in S if x[2] and x[3] and x[1] > 150), "level %d: Rex follows him to the right, always behind him" % lv)
        check("splash" not in ev("__FF.sfx.log"), "level %d: no splash when Pete loses (he recovers himself)" % lv)
        E2 = []
        for i in range(200):
            d = ev("__FF.duel")
            if d["anim"] != "enter": break
            g = d["dbg"]; E2.append((g["peteX"], g["rexX"], g["peteFlip"])); ev("__FF.duelStep(2)")
        check(E2[0][0] < 0 and E2[0][1] < 0 and E2[0][2] is False, "level %d opens: Pete enters from the LEFT edge, facing right (x %.0f)" % (lv + 1, E2[0][0]))
        check(all(a[0] <= b[0] + 0.01 and a[1] <= b[1] + 0.01 for a, b in zip(E2, E2[1:])) and all(e[1] <= e[0] + 0.01 for e in E2), "Pete runs right and Rex follows right behind him; Pete then turns to face Rex (%s)" % [round(E2[-1][0]), round(E2[-1][1]), E2[-1][2]])
        check(ev("[__FF.duel.lv, __FF.duel.phase]") == [lv + 1, "fight"], "level %d: swords up" % (lv + 1))
    ev(START, 3); ev("__FF.duelLevel(4); __FF.duelFinish(); __FF.sfx.log.length = 0; __FF.G.D.p = 5; __FF.G.D.run = []"); ev("__FF.solve(800)"); ev("__FF.duelStep(90)")
    check("splash" in ev("__FF.sfx.log") and ev("__FF.duel.anim") == "win", "only level 4 ends with Pete's splash into the drink")

    print("== winning: four levels, Pete runs off three times, then into the lagoon at level 4; Mom's ending")
    ev(START, 3)
    seen = []; pts0 = ev("__FF.points"); paid_early = False
    for i in range(80):
        d = ev("__FF.duel && [__FF.duel.lv, __FF.duel.p, __FF.duel.phase]")
        if d[2] != "fight": break
        if d[0] == 4 and d[1] == 5: break
        ev("__FF.solve(800)")
        a = ev("""() => { const D = __FF.G.D; if (D.lv >= 4 || D.p < __FF.duel.cfg.FWD_WIN) return D.anim && D.anim.kind; let n = 0; while (D.anim && D.anim.kind !== 'runoff' && n++ < 500) __FF.duelStep(1); return D.anim && D.anim.kind; }""")
        if a == "runoff":
            lv = ev("__FF.duel.lv"); seen.append(lv)
            if lv == 1:
                for t, nm in ((12, "1-pete-knocked-down"), (50, "2-pete-dazed"), (80, "3-ye-cant-catch-me"), (120, "4-pete-runs-off"), (150, "5-rex-chases"), (190, "6-wipe")):
                    until_t("runoff", t); canvas("duel-runoff-%s.png" % nm)
                until_t("runoff", 999)
                for t, nm in ((10, "7-wipe-opens"), (50, "8-level-2-the-fallen-log"), (90, "9-pete-taunts"), (130, "10-swords-up")):
                    until_t("enter", t); canvas("duel-runoff-%s.png" % nm)
            paid_early = paid_early or bool(ev("__FF.Progress.cur && __FF.Progress.cur.points && __FF.Progress.cur.points.paid && __FF.Progress.cur.points.paid.duel"))
        ev("__FF.duelFinish()")
    check(seen == [1, 2, 3], "Pete runs off after levels 1, 2 and 3 (%s)" % seen)
    check(ev("[__FF.duel.lv, __FF.duel.p]") == [4, 5], "then it's level 4, the rowboat, one push from the win (%s)" % ev("[__FF.duel.lv, __FF.duel.p]"))
    before = ev("__FF.points")
    ev("() => { __FF.G.D.run = []; }"); ev("__FF.solve(800)"); ev("__FF.duelStep(31)")
    check(ev("__FF.duel.anim") == "win" and ev("__FF.duel.p") == 6, "6 steps forward on level 4 -> Pete goes over the side")
    for t, nm in ((28, "1-pete-goes-over"), (100, "2-blast-and-barnacles"), (230, "3-i-got-the-ruby-treasure"), (300, "4-rowing-home")):
        until_t("win", t); canvas("duel-win-%s.png" % nm)
    _src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "index.html"), encoding="utf-8").read()
    check("BLAST AND BARNACLES!" in _src and "YE WIN THIS" not in _src and "WIN THIS\\nTIME" not in _src, "Pete dumped in the sea says BLAST AND BARNACLES! (Joe t195u→t196u), not 'you win this time' (text-only bubble; no recorded voice for it)")
    check(not paid_early, "nothing paid while Pete runs off on levels 1-3")
    check(ev("__FF.points") == before + 500, "nothing else is paid at the moment Pete goes over (the old 1000 is gone): just the 500 for the winning strike (%d)" % (ev("__FF.points") - before))
    ev("__FF.duelFinish()"); page.wait_for_function("__FF.msn && __FF.msn.ready", timeout=8000)
    d = ev("__FF.points") - before
    check(200500 <= d < 200800, "the final win pays 200,000 in total (the mission bonus replaces the old 1000): winning strike 500 + 200000, maybe an exploded fact's 300 (%d)" % d)
    mt = page.inner_text(".msn")
    check("MISSION ACCOMPLISHED!" in mt and "+200,000" in mt and ev("__FF.G.overlay") is None, "the Mission Accomplished screen comes first, with +200,000 (%s)" % mt.replace("\n", " | ")[:100])
    shot("duel-win-4b-mission-accomplished.png")
    page.click('[data-act="msn-go"]'); page.wait_for_timeout(500)
    check(ev("__FF.G.screen") == "intro" and ev("__FF.intro.kind") == "ending" and ev("__FF.G.overlay") is None and page.locator(".msn").count() == 0, "Continue goes straight to Mom's ending (no 'Rowboat Duel won!' card in between)")
    shot("duel-win-5-ending.png")
    page.click(".iskip"); page.wait_for_function("__FF.intro && __FF.intro.phase === 'theend'", timeout=5000)
    check(page.locator(".iproceed").is_visible() and page.inner_text(".iproceed") == "Next adventure?" and ev("__FF.G.screen") == "intro", "Skip lands on the THE END frame with 'Next adventure?' (it does not jump away)")
    shot("duel-win-6-the-end.png")
    page.wait_for_timeout(1500); check(ev("__FF.G.screen") == "intro", "THE END holds: no auto-advance to the scores / map")
    page.click(".iproceed"); skip_score_flash(page)
    check(ev("__FF.J.done") is True and ev("__FF.G.D") is None, "after the ending: quest complete")
    print("== the 200,000 pays once ever: win the duel a second time -> no new points")
    pts1 = ev("__FF.points")
    ev("""() => { Object.assign(__FF.J, { op: 0, stop: 11, level: 1, phase: 'arcade', lives: 3, carry: 0, lastCarry: 0, done: false, tp: 0 }); __FF.Progress.save(); __FF.duelScreen({ lv: 4 }); __FF.duelManual(true); __FF.duelFinish(); __FF.G.D.p = 5; __FF.G.D.run = []; }""")
    ev("__FF.solve(800)"); ev("__FF.duelFinish()"); page.wait_for_function("__FF.msn && __FF.msn.ready", timeout=8000)
    mt = page.inner_text(".msn")
    check(ev("__FF.points") - pts1 < 400 and ev("__FF.msn.got") == 0 and "already collected" in mt and "+0" in mt, "second win: the mission screen shows +0 'already collected' and no 200,000 is paid (%d)" % (ev("__FF.points") - pts1))
    ev("__FF.closeMission()")
    print("== the mission screen: preview hook (no points), mute, reduced motion, Continue unlocks")
    pts2 = ev("__FF.points"); ev("__FF.previewMission()"); page.wait_for_timeout(300)
    check(ev("!!__FF.msn") and ev("__FF.msn.preview") and "Preview: no points awarded." in page.inner_text(".msn"), "QA hook __FF.previewMission() opens it with +200,000 and no points")
    check(page.locator(".msngo").is_disabled(), "Continue unlocks only after a short beat (a stray tap can't skip it)")
    page.wait_for_function("__FF.msn && __FF.msn.ready", timeout=8000)
    sg = ev("__FF.msnSong()"); check(17 <= sg["len"] <= 20 and len(sg["notes"]) > 80, "the victory song plays twice and builds to the final hit: about 18.6 s (%.1f s, %d notes)" % (sg["len"], len(sg["notes"])))
    jj = ev("JSON.stringify(__FF.J)")
    page.click('[data-act="msn-go"]'); page.wait_for_timeout(300)
    check(ev("__FF.msn") is None and page.locator(".msn").count() == 0 and ev("__FF.points") == pts2 and ev("__FF.G.screen") == "intro" and ev("__FF.intro.kind") == "ending", "preview: Continue goes into the mom ending; a preview never changes points")
    page.click(".iskip"); page.wait_for_function("__FF.intro && __FF.intro.phase === 'theend'", timeout=5000); page.click(".iproceed"); page.wait_for_timeout(500)
    check(ev("__FF.G.screen") == "map" and ev("JSON.stringify(__FF.J)") == jj and ev("__FF.points") == pts2, "preview ending: Proceed leaves to the map; journey and points untouched (nothing saved)")
    ev("__FF.settings.sound = false; __FF.previewMission()"); page.wait_for_timeout(200)
    check(ev("!!__FF.msn") and ev("__FF.msn") is not None, "muted: the screen still shows (the song is silent via the mute switch)")
    ev("__FF.closeMission(); __FF.settings.sound = true")

    print("== pause, teacher tools, map entry")
    ev(START, 3); ev("__FF.duelManual(false)"); page.wait_for_timeout(200)
    check(not page.locator("#btn-pause").is_visible(), "duel has no pause button (Joe t479u)")
    for k in ("Escape", "p"):
        page.keyboard.press(k); page.wait_for_timeout(200)
        check(ev("__FF.G.overlay") is None and ev("__FF.duel.phase") == "fight", "duel: %s does not pause" % k)
    t0 = ev("__FF.gnow()"); page.wait_for_timeout(300); t1 = ev("__FF.gnow()")
    check(t1 - t0 > 200, "duel clock keeps running")
    # the facts counter in the duel is a simple progress bar: no numbers
    bar = ev("""() => { const el = document.getElementById('conq'), f = document.getElementById('dfill'), r = el.getBoundingClientRect();
      return { cls: el.className, digits: /\\d/.test(el.textContent), role: el.getAttribute('role'), now: +el.getAttribute('aria-valuenow'), max: +el.getAttribute('aria-valuemax'), w: f ? parseFloat(f.style.width) : -1, vis: r.width > 80 && r.height > 8 }; }""")
    check("dbar" in bar["cls"] and not bar["digits"] and bar["role"] == "progressbar" and bar["vis"] and bar["max"] > 0 and abs(bar["w"] - bar["now"] / bar["max"] * 100) < 0.01,
          "duel: 'Facts conquered' is a slim progress bar with no numbers (%s)" % bar)
    ev("() => { __FF.reset(); __FF.guest(); Object.assign(__FF.J, { op: 0, stop: 11, level: 1, phase: 'math', lives: 0, carry: 2, lastCarry: 0, done: false }); __FF.Progress.save(); __FF.mapScreen(10); }"); page.wait_for_timeout(600)
    check(ev("[__FF.J.phase, __FF.J.lives, __FF.J.carry]") == ["math", 0, 2] and page.locator('[data-act="duel"]').count() == 0 and page.locator('[data-act="stop"]').count() == 1,
          "arriving from Shark Lagoon: 2 lives carried, the duel still starts with its math minute")
    ev("__FF.duelScreen()"); page.wait_for_timeout(300)
    check(ev("__FF.duel") is None and ev("__FF.J.phase") == "math" and ev("__FF.J.carry") == 2, "the duel can't start at 0 lives (back to the map's math minute); carry is kept")
    page.click('[data-act="stop"]'); page.wait_for_timeout(400)
    check("Carried over: 2" in page.inner_text("#overlay-root"), "start card shows the 2 carried lives")
    page.click("text=Go!"); page.wait_for_timeout(300)
    for i in range(40):
        if ev("!__FF.G.R || __FF.G.R.over"): break
        for k in range(60):
            if ev("!__FF.G.busy"): break
            page.wait_for_timeout(50)
        ev("__FF.solve(1000)")
    page.wait_for_timeout(900)
    won = ev("[__FF.G.overlay, __FF.J.phase, __FF.J.lives, __FF.G.R && __FF.G.R.lives && __FF.G.R.lives.total]")
    check(won[0] == "win" and won[1] == "arcade" and won[2] == won[3] + 2 and "2 carried +" in ev("document.getElementById('overlay-root').innerText"), "the duel's math minute adds earned lives to the 2 carried (%s)" % won)
    page.click("text=To Face off"); page.wait_for_timeout(500)
    check(ev("__FF.duel") is not None and ev("__FF.duel.lives") == won[2], "then the duel opens with carried + earned lives")
    ev("__FF.mapScreen()"); page.wait_for_timeout(200)
    ev("__FF.G.tp = { op: 0, stop: 11, level: 1 }; __FF.teacherPanel()"); page.wait_for_timeout(200)
    check("sword fight" in page.inner_text("#overlay-root"), "teacher tools describe the duel")
    page.click('[data-act="tp-arcade"]'); page.wait_for_timeout(500)
    check(ev("[!!__FF.duel, __FF.J.lives, __FF.duel.lv]") == [True, 3, 1], "teacher 'Play arcade for this landmark' at 11 -> the duel with 3 lives, level 1")
    ev("__FF.mapScreen()"); page.wait_for_timeout(200)
    ev("__FF.G.tp = { op: 0, stop: 11, level: 3 }; __FF.teacherPanel()"); page.wait_for_timeout(200)
    page.click('[data-act="tp-arcade"]'); page.wait_for_timeout(500)
    check(ev("[!!__FF.duel, __FF.duel.lv, __FF.noPoints]") == [True, 3, True], "teacher Level 3 + Play arcade at 11 -> duel level 3 (the hilltop), no points")
    # QA preview URL: ?debug=1&duel=N
    pg2 = ctx.new_page(); pg2.add_init_script("localStorage.setItem('ff.intro.v1', '1')"); pg2.goto(BASE + "?debug=1&duel=2"); pg2.wait_for_timeout(1500)
    check(pg2.evaluate("__FF.duel && [__FF.duel.lv, __FF.noPoints]") == [2, True], "?debug=1&duel=2 opens a test duel at level 2 (the fallen log), no points")
    pg2.close()

    print("== iPad touch on the keypad")
    ev(START, 3); ev("__FF.duelManual(false)"); page.wait_for_timeout(100)
    cdp = ctx.new_cdp_session(page)
    ans = str(ev("__FF.cur().answer"))
    for d in ans:
        bb = page.locator('.key[data-key="%s"]' % d).bounding_box()
        cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": bb["x"] + bb["width"] / 2, "y": bb["y"] + bb["height"] / 2, "id": 1}]})
        cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []}); page.wait_for_timeout(60)
    page.wait_for_timeout(150); a = ev("__FF.duel.anim"); shot("ipad-rowboat-duel-touch.png")
    check(a in ("spin", "rex", "flip"), "iPad: tapping the answer on the keypad makes Rex's move (%s)" % a)
    check(not errs, "no page/console errors (%s)" % errs[:3])
    br.close()
print("\nFAILED: %d" % len(fails) if fails else "\nALL OK")
sys.exit(1 if fails else 0)
