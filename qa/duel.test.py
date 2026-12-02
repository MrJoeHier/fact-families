# Rowboat Duel (round 11) QA: python3 qa/duel.test.py [base_url]   screenshots -> $OUT
# Timing tiers, 3 back / 5 forward, unmastered facts only, mastery from fast answers, the loss / win scenes, out of lives ->
# math minute -> duel again, pause, teacher tools, and real iPad touch on the keypad.
import sys, os, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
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
    check(ev("[__FF.DUEL.BACK_LOSE, __FF.DUEL.FWD_WIN, __FF.duelX(0) < (__FF.duelX(-3) + __FF.duelX(5)) / 2]") == [3, 5, True], "3 steps back loses, 5 forward wins, and the fight starts nearer Rex's end")

    print("== moves in the boat")
    ev(START, 3); canvas("duel-0-swords-up.png")
    check(ev("[__FF.duel.phase, __FF.duel.p, !!__FF.cur()]") == ["fight", 0, True], "after 'Avast! Swords up!' the first fact is up and the fight is at spot 0")
    steps = []
    for ms, nm in ((500, "spin"), (1500, "rex"), (2500, "clash")):
        ev(START, 3); ev("(ms) => __FF.solve(ms)", ms); a = ev("__FF.duel.anim"); ev("__FF.duelStep(26)"); canvas("duel-move-%s.png" % nm); ev("__FF.duelFinish()"); steps.append((a, ev("__FF.duel.p")))
    ev(START, 3); ev("__FF.wrong(500)"); a = ev("__FF.duel.anim"); ev("__FF.duelStep(18)"); canvas("duel-move-pete-strikes.png"); ev("__FF.duelFinish()"); steps.append((a, ev("__FF.duel.p")))
    check(steps == [("spin", 1), ("rex", 1), ("clash", 0), ("pete", -1)], "spin and strike push Pete back, a clash moves nobody, a wrong answer pushes Rex back (%s)" % steps)
    ev(START, 3)
    for ms in (900, 1500, 1800): ev("(ms) => __FF.solve(ms)", ms); a = ev("__FF.duel.anim"); (ev("__FF.duelStep(30)") if ms == 1800 else None); (canvas("duel-move-flip.png") if ms == 1800 else None); ev("__FF.duelFinish()")
    check(a == "flip" and ev("__FF.duel.p") == 3 and ev("__FF.duel.stats.flips") == 1, "3 right in a row in under 5 s -> Rex flips (and that 3rd answer counts once): spot %s" % ev("__FF.duel.p"))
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
    ev(START, 2)
    for i in range(2): ev("__FF.wrong(500)"); ev("__FF.duelFinish()")
    ev("__FF.wrong(500)"); ev("__FF.duelStep(44)")
    check(ev("__FF.duel.anim") == "lose" and ev("__FF.duel.p") == -3, "3 steps back -> Rex goes over the side")
    for t, nm in ((26, "1-over-the-side"), (60, "2-big-splash"), (110, "3-pete-ha-ha-better-luck-next-time"), (200, "4-rex-climbs-back-dripping")):
        until_t("lose", t); canvas("duel-lose-%s.png" % nm)
    ev("__FF.duelFinish()")
    check(ev("[__FF.duel.phase, __FF.duel.p, __FF.J.lives]") == ["fight", 0, 1], "Rex climbs back in dripping wet, loses a life, and the duel restarts (%s)" % ev("[__FF.duel.phase, __FF.duel.p, __FF.J.lives]"))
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
    check("To the Rowboat Duel" in t, "math minute passed -> 'To the Rowboat Duel'")
    page.click('[data-act="arcade"]'); page.wait_for_timeout(300); ev("__FF.duelManual(true); __FF.duelFinish()")
    check(ev("[__FF.duel.phase, __FF.duel.p, __FF.J.lives > 0]") == ["fight", 0, True], "-> the duel starts over with the new lives")

    print("== winning: Pete tumbles into the lagoon, Rex rows home, Mom's ending")
    ev(START, 3)
    for i in range(4): ev("__FF.solve(1500)"); ev("__FF.duelFinish()")
    ev("__FF.solve(1500)"); ev("__FF.duelStep(44)")
    check(ev("__FF.duel.anim") == "win" and ev("__FF.duel.p") == 5, "5 steps forward -> Pete goes over the side")
    for t, nm in ((28, "1-pete-goes-over"), (100, "2-blast-ye-win-this-time"), (230, "3-i-got-the-ruby-treasure"), (300, "4-rowing-home")):
        until_t("win", t); canvas("duel-win-%s.png" % nm)
    ev("__FF.duelFinish()"); page.wait_for_timeout(300)
    t = page.inner_text("#overlay-root")
    check(ev("__FF.G.overlay") == "duelwin" and "Rowboat Duel won" in t and "ruby treasure" in t, "win card: Rowboat Duel won, Rex rows home with the ruby treasure")
    shot("duel-win-5-card.png")
    page.click('[data-act="duel-home"]'); page.wait_for_timeout(500)
    check(ev("__FF.G.screen") == "intro" and ev("__FF.intro.kind") == "ending", "-> Mom's apple strudel ending")
    page.click(".iskip"); page.wait_for_timeout(500)
    check(ev("__FF.J.done") is True and ev("__FF.G.D") is None, "after the ending: quest complete")

    print("== pause, teacher tools, map entry")
    ev(START, 3); ev("__FF.duelManual(false)"); page.wait_for_timeout(200)
    page.click("#btn-pause"); page.wait_for_timeout(200)
    t0 = ev("__FF.gnow()"); page.wait_for_timeout(600); t1 = ev("__FF.gnow()")
    check(ev("__FF.G.overlay") == "pause" and t1 - t0 < 5, "pause holds the duel clock")
    page.click('[data-act="duel-resume"]'); page.wait_for_timeout(200)
    check(ev("__FF.G.overlay") is None and ev("__FF.duel.phase") == "fight", "resume goes back to the fight")
    # the facts counter in the duel is a simple progress bar: no numbers
    bar = ev("""() => { const el = document.getElementById('conq'), f = document.getElementById('dfill'), r = el.getBoundingClientRect();
      return { cls: el.className, digits: /\d/.test(el.textContent), role: el.getAttribute('role'), now: +el.getAttribute('aria-valuenow'), max: +el.getAttribute('aria-valuemax'), w: f ? parseFloat(f.style.width) : -1, vis: r.width > 80 && r.height > 8 }; }""")
    check("dbar" in bar["cls"] and not bar["digits"] and bar["role"] == "progressbar" and bar["vis"] and bar["max"] > 0 and abs(bar["w"] - bar["now"] / bar["max"] * 100) < 0.01,
          "duel: 'Facts conquered' is a slim progress bar with no numbers (%s)" % bar)
    ev("() => { __FF.reset(); __FF.guest(); Object.assign(__FF.J, { op: 0, stop: 11, level: 1, phase: 'math', lives: 0, carry: 2, lastCarry: 0, done: false }); __FF.Progress.save(); __FF.mapScreen(10); }"); page.wait_for_timeout(600)
    check(ev("[__FF.J.phase, __FF.J.lives, __FF.J.carry]") == ["math", 0, 0] and page.locator('[data-act="duel"]').count() == 0 and page.locator('[data-act="stop"]').count() == 1,
          "arriving from Shark Lagoon: lives reset to 0 (no carry), the duel starts with its math minute")
    ev("__FF.duelScreen()"); page.wait_for_timeout(300)
    check(ev("__FF.duel") is None and ev("__FF.J.phase") == "math", "the duel can't start at 0 lives (back to the map's math minute)")
    page.click('[data-act="stop"]'); page.wait_for_timeout(400); page.click("text=Go!"); page.wait_for_timeout(300)
    for i in range(40):
        if ev("!__FF.G.R || __FF.G.R.over"): break
        for k in range(60):
            if ev("!__FF.G.busy"): break
            page.wait_for_timeout(50)
        ev("__FF.solve(1000)")
    page.wait_for_timeout(900)
    won = ev("[__FF.G.overlay, __FF.J.phase, __FF.J.lives]")
    check(won[0] == "win" and won[1] == "arcade" and won[2] >= 1, "the duel's math minute earns its lives (%s)" % won)
    page.click("text=To the Rowboat Duel"); page.wait_for_timeout(500)
    check(ev("__FF.duel") is not None and ev("__FF.duel.lives") == won[2], "then the duel opens with exactly those lives")
    ev("__FF.mapScreen()"); page.wait_for_timeout(200)
    ev("__FF.G.tp = { op: 0, stop: 11, level: 1 }; __FF.teacherPanel()"); page.wait_for_timeout(200)
    check("sword fight" in page.inner_text("#overlay-root"), "teacher tools describe the duel")
    page.click('[data-act="tp-arcade"]'); page.wait_for_timeout(500)
    check(ev("[!!__FF.duel, __FF.J.lives]") == [True, 3], "teacher 'Play arcade for this landmark' at 11 -> the duel with 3 lives")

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
