# Joe's Dec 2 morning notes QA: python3 qa/dec2-morning.test.py [base_url]   screenshots -> $OUT
# 1 Crow's Nest tip: Rex runs along the mast   2 last crab row doubled (Shipwreck Reef)   3 LM6.3 coconut obeys gravity, monkey + birds kept
# 4 Cliffs: no sky above the rock on L1-3, L4 shows the waterfall's source   6 duel: thrust + hop back (the point never reaches), timeout move,
# spin/flip sounds, the problem board sits right above the fighters   9/10 Mission Accomplished: no title flash, Pete slides out left, Rex's last line
# 11 Arcade Test auto-advances to the next level / landmark
import sys, os, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18601/"
OUT = os.environ.get("OUT", "/tmp/ffqa/"); os.makedirs(OUT, exist_ok=True)
fails = []
def check(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
START_ARC = "([s, l]) => { __FF.Progress.cur || __FF.Progress.loginGuest(); __FF.arcCleanup(); const b = __FF.arcLevel(s, l); __FF.arcTest(b.engine, b.layout); __FF.arc.destroy(); let n = 0; while (__FF.arc.S.mode !== 'play' && n++ < 800) __FF.arc.steps(1); }"
# pixel of the arcade field at engine coords (x, y)
PIX = "([x, y]) => { const c = document.getElementById('arcv'), k = c.width / 224, d = c.getContext('2d').getImageData(Math.floor((x + .5) * k), Math.floor((y + .5) * k), 1, 1).data; return [d[0], d[1], d[2]]; }"
with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    ctx = br.new_context(viewport={"width": 1280, "height": 800}, device_scale_factor=1)
    page = ctx.new_page(); page.add_init_script("localStorage.setItem('ff.intro.v1', '1')"); errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(BASE + "?debug=1"); page.wait_for_timeout(1200); ev = page.evaluate
    ev("__FF.reset(); __FF.guest()")

    print("== 1 Crow's Nest level 4 ending: as the ship tips, Rex runs along the mast")
    ev("""(() => { __FF.reset(); __FF.guest(); Object.assign(__FF.J, { op: 0, stop: 4, level: 4, phase: 'arcade', lives: 3, carry: 0, lastCarry: 0, done: false }); __FF.Progress.save(); __FF.arcadeScreen(); })()""")
    page.wait_for_timeout(300); ev("__FF.arc.destroy()")
    ev("""() => { const a = __FF.arc; let n = 0; while (a.S.mode !== 'play' && n++ < 400) a.steps(1); a.holdThrows(true); a.clearBalls(); a.teleport(66, 6); a.rex.inv = 999; a.input.up = true; let k = 0; while (a.S.mode === 'play' && k++ < 400) a.steps(1); a.input.up = false; }""")
    tr = ev("""() => { const a = __FF.arc, out = []; while (a.S.t < 470 && !a.S.ended) { a.steps(1); if (a.S.tipRex) out.push([a.S.t, a.S.tipRex.x, a.S.tipRex.y, a.S.tipRex.rot, a.S.tipRex.onMast, a.S.tipRex.run, a.S.tipRex.ly, a.S.tipRex.flip]); } return out; }""")
    onm = [r for r in tr if r[4]]; runs = [r for r in onm if r[5]]
    check(len(tr) > 100 and len(onm) > 40 and len(runs) > 20, "Rex is drawn on his own through the tip and spends it running on the mast (%d frames, %d on the mast, %d running)" % (len(tr), len(onm), len(runs)))
    check(onm and abs(onm[-1][3]) < 0.12 and abs(onm[-1][1] - onm[0][1]) + abs(onm[-1][2] - onm[0][2]) > 20, "he ends upright on the now-flat mast, well along it from where he started (%s -> %s)" % (onm and onm[0][1:4], onm and onm[-1][1:4]))
    rr = [r for r in runs if r[6] is not None]; sp = [abs(rr[i + 1][6] - rr[i][6]) for i in range(len(rr) - 1)]
    check(rr and rr[-1][6] < rr[0][6] - 30 and all(rr[i + 1][6] <= rr[i][6] + 1e-6 for i in range(len(rr) - 1)), "he runs UP the mast toward its far end (which points right once she is on her side), never back toward the hull (%.0f -> %.0f)" % (rr[0][6], rr[-1][6]))
    check(sp and max(sp) < 1.95 and all(not r[7] for r in rr), "a third slower than before: at most %.2f px/frame along the mast (it was 2.8), facing right" % max(sp))
    check(runs[-1][1] > runs[0][1] + 15, "on screen he moves well to the right while running (%.0f -> %.0f)" % (runs[0][1], runs[-1][1]))
    ev("__FF.arc.draw()"); page.screenshot(path=OUT + "dec2-crow-tip-end.png")

    print("== 2 Shipwreck Reef: the last crab row (just before the beach) is doubled")
    lanes = ev("""() => ['reefWreckage', 'reefTideFlats', 'reefWreckField', 'reefSurf'].map(k => { const cr = __FF.ARCADE_LAYOUTS.crossing[k].lanes.filter(l => l.kind === 'crab').sort((a, b) => a.row - b.row)[0]; return cr ? [cr.row, cr.count] : null; })""")
    check(lanes == [None, None, [1, 6], [1, 4]], "crab row nearest the beach (row, count) per level: L1 and L2 are all sea now (Dec 2 pm, no crabs), L3 1/6 (was 3), L4 1/4 (was 2): %s" % lanes)
    check(ev("Object.keys(__FF.ARCADE_LAYOUTS.crossing).filter(k => k.startsWith('lagoon')).every(k => !__FF.ARCADE_LAYOUTS.crossing[k].lanes.some(l => l.kind === 'crab'))"), "Shark Lagoon (landmark 10) has no crabs, so the note is about Shipwreck Reef")

    print("== 3 LM6.2 Rope Bridges (was 6.3): the monkey and the birds stay; the coconut just obeys gravity")
    lay = ev("(() => { const b = __FF.arcLevel(6, 2), L = __FF.ARCADE_LAYOUTS[b.engine][b.layout]; return L.screens.map(s => [(s.monkeys || []).length, (s.barrels || {}).kind || '']); })()")
    check(lay[0] == [2, "coconut"] and lay[2][1] == "bird" and lay[5][1] == "bird", "screen 1 has the coconut monkey, the bridge screens have birds (%s)" % lay)
    ev(START_ARC, [6, 2]); ev("__FF.arc.rex.inv = 1e9")
    log = ev("""() => { const a = __FF.arc, out = []; for (let i = 0; i < 520; i++) { a.steps(1); const b = a.barrelList()[0]; out.push(b && b.live ? [b.x, b.y, b.vx || 0, b.vy, b.rest || 0, a.rex.x] : null); } return out; }""")
    live = []
    for r in log:   # the first coconut only (the monkey throws more later)
        if r: live.append(r)
        elif live: break
    check(len(live) > 30 and live[0][2] != 0, "(Dec 2 pm) it is THROWN sideways from the monkey (vx %.2f at the start), then bounces and rolls" % live[0][2])
    rolling = [r for r in live if r[2] != 0]
    sg = set(1 if r[2] > 0 else -1 for r in rolling)
    dec = all(abs(rolling[i + 1][2]) <= abs(rolling[i][2]) + 1e-9 for i in range(len(rolling) - 1))
    check(rolling and len(sg) == 1 and dec, "after its bounce it rolls one way and only slows down (friction), never steering toward Rex (%d rolling frames)" % len(rolling))
    check(any(r[4] > 0 for r in live) or live[-1][0] < 0 or live[-1][0] > 224, "(Dec 2 pm: it rolls fast) it rolls on until it comes to rest or leaves the screen, then goes away")
    ev("() => { const a = __FF.arc; a.teleport(1, 10); a.clearBarrels(); a.dropCoconutAt(107, 100); a.dropCoconutAt(60, 150, 0.6); }")
    gap = ev("""() => { const a = __FF.arc, out = []; for (let i = 0; i < 160; i++) { a.steps(1); out.push(a.barrelList().map(b => [b.live, Math.round(b.x), Math.round(b.y)])); } return out; }""")
    a0 = [g[0] for g in gap]; a1 = [g[1] for g in gap]
    check(all(x[1] == 107 for x in a0[:100]) and not a0[100][0] and max(x[2] for x in a0[:100]) > 250, "let go over the bridge gap, it falls straight through the gap and out of the picture")
    check(not a1[-1][0] and any(98 < x[1] < 116 and x[2] > 230 for x in a1), "rolling along the bridge, it drops into the gap instead of hopping across")

    print("== 4 Cliffs of Insanity: rock to the top on levels 1-3; level 4 shows where the waterfall starts")
    for lv in (1, 2, 3):
        ev(START_ARC, [7, lv]); ev("__FF.arc.draw()")
        px = [ev(PIX, [x, 14]) for x in range(80, 196, 8)]
        grey = all(max(c) - min(c) < 40 for c in px)
        check(grey, "LM7.%d: the strip just under the HUD (y 14) is rock all the way across x 80-196, no sky (%s)" % (lv, px[:3]))
        page.screenshot(path=OUT + "dec2-lm7-%d.png" % lv)
    ev(START_ARC, [7, 4]); ev("__FF.arc.draw()")
    fall = ev("(() => { const h = __FF.arc.layout.skin.fall; return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; })()")
    near = lambda c: sum(abs(c[i] - fall[i]) for i in range(3)) < 40
    top = [ev(PIX, [x, y]) for y in (16, 24, 32, 40) for x in (204, 208, 214)]
    low = [ev(PIX, [x, 120]) for x in (201, 206, 215)]
    check(not any(near(c) for c in top) and any(near(c) for c in low), "LM7.4: no waterfall water above its spring (y 16-40), water lower down")
    page.screenshot(path=OUT + "dec2-lm7-4.png")

    print("== 6 the duel: thrust and hop back, the point never reaches; Pete's timeout move; spin/flip sounds; the board above the fighters")
    START = "(n)=>{__FF.reset();__FF.guest();__FF.mapScreen();__FF.duelLevel(n);__FF.duelManual(true);__FF.duelFinish();}"
    worst = 99; kinds = {}
    for lv in (1, 2, 3, 4):
        C = ev("(n) => __FF.duelCfgFor(n)", lv)
        for mv, how in (("rex", "s:%d" % int((C["SPIN_SECS"] + C["STRIKE_SECS"]) * 500)), ("spin", "s:200"), ("clash", "s:%d" % int((C["STRIKE_SECS"] + C["CLASH_SECS"]) * 500)), ("pete", "w"), ("timeout", "t")):
            ev(START, lv); ev("__FF.G.D.p = 0; __FF.sfx.log.length = 0")
            if how == "w": ev("__FF.wrong(800)")
            elif how == "t": ev("async () => { __FF.advance(5000); await new Promise(r => setTimeout(r, 350)); }")
            else: ev("(ms) => __FF.solve(ms)", int(how[2:]))
            r = ev("""() => { const D = __FF.G.D, a = D.anim && D.anim.kind; let w = 99, lift = 0; for (let i = 0; i < 200 && D.anim; i++) { __FF.duelStep(1); const d = D.dbg;
                if (d.rexTip != null) w = Math.min(w, d.peteBody - d.rexTip); if (d.peteTip != null) w = Math.min(w, d.peteTip - d.rexBody); lift = Math.max(lift, 66 - d.peteY); } return { a, w, lift, log: __FF.sfx.log.slice() }; }""")
            kinds[(lv, mv)] = r; worst = min(worst, r["w"])
    check(all(kinds[(lv, m)]["a"] == m for lv in (1, 2, 3, 4) for m in ("rex", "spin", "clash", "pete", "timeout")), "every move plays on every level")
    check(worst >= 2, "no thrust's point ever reaches the other fighter: the closest is %s px short" % worst)
    check(all(kinds[(lv, "timeout")]["lift"] >= 10 and kinds[(lv, "pete")]["lift"] < 4 for lv in (1, 2, 3, 4)), "time out: Pete's leaping lunge (he leaves the ground), not his normal strike")
    check(all("spin" in kinds[(lv, "spin")]["log"] for lv in (1, 2, 3, 4)) and all("lunge" in kinds[(lv, "timeout")]["log"] for lv in (1, 2, 3, 4)), "the spin has its own sound, and so does Pete's lunge")
    ev(START, 1); ev("__FF.G.D.p = -1; __FF.sfx.log.length = 0")
    for ms in (900, 1500): ev("(ms) => __FF.solve(ms)", ms); ev("__FF.duelFinish()")
    ev("__FF.solve(1800)"); ev("__FF.duelStep(3)")
    check(ev("__FF.G.D.anim && __FF.G.D.anim.kind") == "flip" and "flip" in ev("__FF.sfx.log"), "the flip has its own sound")
    for name, w, h, touch in (("desktop", 1280, 800, False), ("ipad-landscape", 1180, 820, True), ("ipad-landscape-small", 1024, 768, True)):
        c2 = br.new_context(viewport={"width": w, "height": h}, has_touch=touch, device_scale_factor=1); pg = c2.new_page(); pg.add_init_script("localStorage.setItem('ff.intro.v1', '1')")
        pg.goto(BASE + "?debug=1"); pg.wait_for_timeout(900); pg.evaluate(START, 2); pg.evaluate("__FF.duelStep(2)"); pg.wait_for_timeout(500)
        g = pg.evaluate("""() => { const c = document.getElementById('duelcv').getBoundingClientRect(), b = document.getElementById('plaque').getBoundingClientRect(), k = c.height / 96, d = __FF.G.D.dbg, fs = parseFloat(getComputedStyle(document.getElementById('eq')).fontSize);
            return { inside: b.left >= c.left - 1 && b.right <= c.right + 1 && b.top >= c.top && b.bottom <= c.bottom, above: b.bottom <= c.top + (d.peteY - 23) * k + 2, gap: c.top + (d.peteY - 23) * k - b.bottom, fs, vis: getComputedStyle(document.getElementById('plaque')).visibility,
              mid: (b.left + b.right) / 2 - (c.left + (d.rexX + d.peteX) / 2 * c.width / 224), pad: document.querySelector('.pad').getBoundingClientRect().width }; }""")
        check(g["inside"] and g["above"] and g["vis"] == "visible" and g["fs"] >= 34 and abs(g["mid"]) < c2.pages[0].viewport_size["width"] * 0.12 and g["pad"] > 200, "%s: the problem sits in the scene just above the fighters' heads (%.0f px above), centred on the fight, %.0f px numbers, keypad still there (%s)" % (name, g["gap"], g["fs"], g))
        pg.screenshot(path=OUT + "dec2-duel-board-%s.png" % name)
        pg.evaluate("__FF.wrong(800)"); pg.evaluate("__FF.duelFinish()")
        c2.close()

    print("== 9/10 Mission Accomplished: no title flash; Pete slides out left; Rex's last line; +20,000")
    c3 = br.new_context(viewport={"width": 1280, "height": 800}); pg = c3.new_page()
    pg.add_init_script("""localStorage.setItem('ff.intro.v1', '1'); window.__seen = []; new MutationObserver(() => { const t = !!document.querySelector('.cscreen.title'), m = !!document.querySelector('.msn');
      const k = (t ? 'T' : '') + (m ? 'M' : ''); if (window.__seen[window.__seen.length - 1] !== k) window.__seen.push(k); }).observe(document, { childList: true, subtree: true });
      window.__frames = []; const f = () => { window.__frames.push((document.querySelector('.cscreen.title') ? 'T' : '') + (document.querySelector('.msn') ? 'M' : '')); if (window.__frames.length < 40) requestAnimationFrame(f); }; requestAnimationFrame(f);""")
    pg.goto(BASE + "?debug=1&mission=1"); pg.wait_for_timeout(1500)
    fr = pg.evaluate("window.__frames")
    check(fr and all("M" in x for x in fr if x), "?debug=1&mission=1: every painted frame already has the Mission screen on top, the title never shows on its own (%s)" % "".join(x or "." for x in fr[:20]))
    check(pg.evaluate("getComputedStyle(document.querySelector('.msn')).animationName") == "none" and pg.evaluate("getComputedStyle(document.querySelector('.msn')).backgroundColor") != "rgba(0, 0, 0, 0)", "the Mission screen is opaque from its first frame (no fade-in to see through)")
    pg.wait_for_timeout(3600)
    check("+20,000" in pg.inner_text(".msn"), "it counts up to +20,000")
    says = pg.evaluate("__FF.MSN_REX_SAYS")
    check(says[-1][2].replace("\n", " ") == "HOMEWARD BOUND WITH THE RUBY TREASURE!" and says[-1][1] >= 99, "Rex's last line: Homeward bound with the ruby treasure! (stays up to the end)")
    red = pg.evaluate("""(t) => { const c = document.createElement('canvas'); c.width = 160; c.height = 90; const g = __FF.ArcadeKit ? null : null; const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
        const out = []; for (const tt of t) { __FF.msnDraw(window.ArcadeKit ? ArcadeKit.pixelFont(x) : x, tt, null); const d = x.getImageData(0, 0, 80, 90).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] === 192 && d[i + 1] === 57 && d[i + 2] === 43) n++; out.push(n); } return out; }""", [3, 6, 9.6, 10.2])
    check(red[0] > 10 and red[1] > 10 and red[2] == 0 and red[3] == 0, "Pete thrashes in the water, then slides out of the picture to the left by the end (Pete's red sleeves in the left half by time: %s)" % red)
    pg.wait_for_timeout(5500)
    for vw, vh in ((1280, 800), (1024, 768), (844, 390)):
        pg.set_viewport_size({"width": vw, "height": vh}); pg.wait_for_timeout(300)
        r = pg.evaluate("""() => { const sb = document.getElementById('msnsay'), q = sb.getBoundingClientRect(), aw = document.getElementById('msnaward').getBoundingClientRect(), k = Math.max(innerWidth / 160, innerHeight / 90), oy = (innerHeight - 90 * k) / 2;
          return { shown: !sb.hidden && getComputedStyle(sb).display !== 'none', top: q.top, awardBottom: aw.bottom, bottom: q.bottom, rexHead: oy + 37 * k, left: q.left, right: q.right, vw: innerWidth, txt: sb.textContent }; }""")
        check(r["shown"] and r["txt"] == "HOMEWARD BOUND WITH THE RUBY TREASURE!" and r["top"] >= r["awardBottom"] - 1 and r["left"] >= 0 and r["right"] <= r["vw"] and r["bottom"] <= r["rexHead"] + 4, "%dx%d: Rex's last line sits under the +20,000, inside the screen and above his head (%s)" % (vw, vh, {k: (round(v) if isinstance(v, (int, float)) else v) for k, v in r.items() if k != "txt"}))
    pg.set_viewport_size({"width": 1280, "height": 800}); pg.wait_for_timeout(200)
    pg.screenshot(path=OUT + "dec2-mission-end.png")
    c3.close()

    print("== 11 Arcade Test: passing a level starts the next one, through to the next landmark")
    page.reload(); page.wait_for_timeout(1000)
    ev("__FF.reset(); __FF.guest(); __FF.titleScreen()"); J0 = ev("JSON.stringify(__FF.J)"); p0 = ev("__FF.points")
    ST = "{ coins: 0, coinsTotal: 4, score: 0 }"
    ev("__FF.arcTestStop(6, 2)"); ev("__FF.arcCleanup(); __FF.arcTestEnd(true, %s)" % ST)
    check(ev("__FF.G.overlay") == "arctestend" and "Next up: LM6.3" in page.inner_text("#overlay-root"), "LM6.2 cleared: the card says Next up: LM6.3")
    page.wait_for_timeout(ev("__FF.ARC_TEST_NEXT_MS") + 500)
    check(ev("__FF.arc && [__FF.arc.layout.stop, __FF.arc.layout.level]") == [6, 3] and ev("__FF.G.overlay") is None, "...and LM6.3 starts by itself, no tap")
    page.screenshot(path=OUT + "dec2-arctest-next-level.png")
    ev("__FF.arcTestStop(6, 4)"); ev("__FF.arcCleanup(); __FF.arcTestEnd(true, %s)" % ST); page.wait_for_timeout(300); page.screenshot(path=OUT + "dec2-arctest-card-next-landmark.png")
    page.wait_for_timeout(ev("__FF.ARC_TEST_NEXT_MS") + 500)
    check(ev("__FF.arc && [__FF.arc.layout.stop, __FF.arc.layout.level]") == [7, 1], "LM6.4 cleared -> LM7.1, the next landmark")
    page.screenshot(path=OUT + "dec2-arctest-next-landmark.png")
    ev("__FF.arcTestStop(7, 1)"); ev("__FF.arcCleanup(); __FF.arcTestEnd(false, %s)" % ST); page.wait_for_timeout(ev("__FF.ARC_TEST_NEXT_MS") + 600)
    check(ev("__FF.G.overlay") == "arctestend" and "Out of lives" in page.inner_text("#overlay-root") and not ev("!!__FF.arc"), "out of lives never advances: the retry / menu card stays")
    ev("__FF.arcTestStop(8, 1)"); ev("__FF.arcCleanup(); __FF.arcTestEnd(true, %s)" % ST); page.click('[data-act="arctest-stay"]'); page.wait_for_timeout(ev("__FF.ARC_TEST_NEXT_MS") + 600)
    check(ev("__FF.G.overlay") == "arctestend" and "Auto-advance stopped" in page.inner_text("#overlay-root"), "Stay here stops the auto-advance")
    ev("__FF.arcTestStop(10, 4)"); ev("__FF.arcCleanup(); __FF.arcTestEnd(true, %s)" % ST); page.wait_for_timeout(ev("__FF.ARC_TEST_NEXT_MS") + 600)
    check(ev("__FF.G.overlay") is None and ev("!!__FF.G.D") and ev("__FF.duel.lv") == 1, "after LM10.4 it goes on to the duel, level 1 (Dec 2 pm) (%s)" % ev("__FF.G.overlay"))
    ev("__FF.duelStop()")   # leaving the Arcade Test duel puts the real save back exactly
    check(ev("JSON.stringify(__FF.J)") == J0 and ev("__FF.points") == p0, "test runs leave the journey and the points alone")
    print("== 12 map walk: soft footsteps while Rex slides along the trail")
    page.reload(); page.wait_for_timeout(1000)
    ev("document.querySelectorAll('.tveil').forEach(v => v.remove()); __FF.reset(); __FF.guest(); __FF.setAnim(1)")
    ev("Object.assign(__FF.J, { op: 0, stop: 2, level: 1, phase: 'math', lives: 0, carry: 0, lastCarry: 0, done: false }); __FF.Progress.save()")
    ev("__FF.sfx.log.length = 0; __FF.mapScreen()"); page.wait_for_timeout(1900)
    check(ev("__FF.sfx.log.filter(x => x === 'mapStep').length") == 0, "the map opening with no walk is silent")
    ev("__FF.sfx.log.length = 0; __FF.mapScreen(1)"); page.wait_for_timeout(2600)
    n = ev("__FF.sfx.log.filter(x => x === 'mapStep').length")
    check(5 <= n <= 9, "Rex's walk plays %d footsteps over the ~1.4 s slide (5-9 expected)" % n)
    page.wait_for_timeout(800); check(ev("__FF.sfx.log.filter(x => x === 'mapStep').length") == n, "the steps stop when he arrives")
    ev("__FF.sfx.log.length = 0; __FF.mapScreen(1); __FF.mapScreen()"); page.wait_for_timeout(1800)
    check(ev("__FF.sfx.log.filter(x => x === 'mapStep').length") <= 1, "leaving the map mid-walk silences the steps")
    ev("__FF.setAnim(0)"); ev("__FF.sfx.log.length = 0; __FF.mapScreen(1)"); page.wait_for_timeout(1800); ev("__FF.setAnim(1)")
    check(ev("__FF.sfx.log.filter(x => x === 'mapStep').length") == 0, "no animation (reduced motion) = no walk = no steps")
    ev("__FF.titleScreen()"); page.wait_for_timeout(300); page.click('[data-act=tmute]')
    ev("__FF.sfx.log.length = 0; __FF.mapScreen(1)"); page.wait_for_timeout(2000)
    check(ev("__FF.sfx.log.filter(x => x === 'mapStep').length") == 0, "muted = no footsteps")
    ev("__FF.titleScreen()"); page.wait_for_timeout(300); page.click('[data-act=tmute]')
    ev("__FF.sfx.log.length = 0; __FF.mapScreen(1)"); page.wait_for_timeout(2000)
    check(ev("__FF.sfx.log.filter(x => x === 'mapStep').length") >= 5, "sound back on = footsteps are back")
    check(not errs, "no page errors (%s)" % errs[:3])
    br.close()
print("FAILS %d" % len(fails))
sys.exit(1 if fails else 0)
