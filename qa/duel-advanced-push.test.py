# Advanced facts push Pete back two spaces in duels, as two separate pushes "boom, boom" (Joe t607u / t608u, 2026-12-17).
# python3 qa/duel-advanced-push.test.py [base_url]   iPad 1024x768, iPhone 844x390, desktop 1280x800. Guest saves only; Firebase blocked.
import sys, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18691/index.html?debug=1"
fails = []
def check(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)

# put a fact of the wanted kind on the plaque: A = first way, B0 = 2nd way, B1 = 3rd way, tri = three-number
SET = """(kind) => { const F = __FF, E = F.E; let f;
  if (kind === 'tri') f = E.triItem('add', Math.random);
  else { const pool = E.poolFor('add', 10); f = pool.find(x => kind === 'A' ? x.form === 'A' : x.id.indexOf(':' + kind + ':') > 0); }
  const c = F.G.cur; c.f = f; c.pos = f.pos; c.entry = ''; c.fixed = null; c.review = !!f.review; c.t0 = F.gnow();
  return f.id; }"""
# answer (ok or wrong, taking ms) and step the duel frame by frame, recording every change of (anim, spot, dbl)
RUN = """([ok, ms]) => { const F = __FF, D = F.G.D, p0 = D.p, lv0 = D.lv; F.SFX && 0;
  const seq = []; let last = null, frames = 0, dblFrames = 0;
  const snap = () => { const d = F.G.D; if (!d) { const s = 'gone'; if (s !== last) { seq.push({ a: s }); last = s; } return; }
    const key = [d.anim && d.anim.kind, d.p, d.dbl || 0, d.lv, d.phase].join('|');
    if (key !== last) { seq.push({ a: d.anim && d.anim.kind, p: d.p, dbl: d.dbl || 0, lv: d.lv, phase: d.phase, busy: F.G.busy, cur: F.cur() && F.cur().id }); last = key; } };
  const L = (__FF.SFX && __FF.SFX.log) || (typeof SFX !== 'undefined' && SFX.log) || null; if (L) L.length = 0;
  if (ok) F.solve(ms); else F.wrong(ms);
  const msg = document.getElementById('msg') ? document.getElementById('msg').textContent : '';
  snap();
  while (F.G.D && F.G.D.anim && frames++ < 3000) { F.duelStep(1); if (F.G.D && F.G.D.dbl === 2) dblFrames++; snap(); }
  const d = F.G.D;
  return { p0, lv0, seq, msg, frames, p: d && d.p, lv: d && d.lv, phase: d && d.phase, busy: F.G.busy, dblFrames,
           fresh: !!(F.cur() && !F.G.cur.fixed), nextT0: F.G.cur && F.G.cur.t0, snd: L ? L.filter(x => /swish|spin|flip|clang|bump|lunge/.test(x)) : null }; }"""
SND = "() => { const L = __FF.SFX.log; return L ? L.slice() : null; }"

def spots(r):
    out = [r["p0"]]
    for s in r["seq"]:
        if "p" in s and (not out or out[-1] != s["p"]): out.append(s["p"])
    return out

with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    for vname, w, h, touch in [("ipad", 1024, 768, True), ("iphone", 844, 390, True), ("desktop", 1280, 800, False)]:
        print("== " + vname)
        ctx = br.new_context(viewport={"width": w, "height": h}, has_touch=touch, is_mobile=touch, device_scale_factor=1)
        ctx.route("**/*", lambda r: r.abort() if any(k in r.request.url for k in ["firebase", "googleapis", "gstatic"]) else r.continue_())
        page = ctx.new_page(); page.add_init_script("localStorage.setItem('ff.intro.v1', '1')"); errs = []
        page.on("pageerror", lambda e: errs.append("PAGEERR " + str(e)))
        page.goto(BASE); page.wait_for_function("() => !!window.__FF && !!__FF.G", timeout=15000); page.wait_for_timeout(1000)
        ev = page.evaluate
        def start(lv=1):
            ev("""(lv) => { __FF.duelStop(); __FF.reset(); __FF.guest(); Object.assign(__FF.J, { op: 0, stop: 11, level: 1, phase: 'arcade', lives: 3, carry: 0, lastCarry: 0, done: false });
               __FF.Progress.save(); __FF.duelScreen({ lv }); __FF.duelManual(true); __FF.duelFinish(); }""", lv)
        def play(kind, ok=True, ms=1500, p=None, lv=1, fresh=True):
            if fresh: start(lv)
            ev("__FF.G.D.run = []")
            if p is not None: ev("(p) => { __FF.G.D.p = p; __FF.G.D.from = p; }", p)
            fid = ev(SET, kind)
            r = ev(RUN, [ok, ms]); r["fid"] = fid
            return r
        C = ev("__FF.duelCfgFor(1)"); strike = int(C["STRIKE_SECS"] * 1000 * 0.75); clash = int((C["STRIKE_SECS"] + C["CLASH_SECS"]) * 500); spin = int(C["SPIN_SECS"] * 1000 * 0.5)

        # 1. first-way fact: exactly 1 space, one animation
        r = play("A", ms=strike)
        check(r["fid"].split(":")[1] == "A" and r["p"] == r["p0"] + 1, "first-way %s, strike in time: Pete goes back exactly 1 space (%d -> %d)" % (r["fid"], r["p0"], r["p"]))
        check([s["a"] for s in r["seq"] if s.get("a")] == ["rex"] and not any(s.get("dbl") for s in r["seq"]), "first-way: one strike animation only (%s)" % [s.get("a") for s in r["seq"]])
        check("Strike! Pete steps back." in r["msg"] and "Double" not in r["msg"], "first-way message unchanged: %r" % r["msg"])

        # 2. advanced facts: 2 spaces, as two separate steps
        for kind, name in [("B0", "2nd way"), ("B1", "3rd way")]:
            r = play(kind, ms=strike)
            sp = spots(r)
            check(r["p"] == r["p0"] + 2, "%s %s, strike in time: Pete goes back exactly 2 spaces (%d -> %d)" % (name, r["fid"], r["p0"], r["p"]))
            check(sp == [r["p0"], r["p0"] + 1, r["p0"] + 2], "%s: two separate steps, middle spot reached first (%s)" % (name, sp))
            anims = [(s.get("a"), s.get("dbl")) for s in r["seq"] if s.get("a")]
            check(anims[:2] == [("rex", 1), ("rex", 2)], "%s: first strike, then the second quick strike 'boom, boom' (%s)" % (name, anims))
            check("Double strike! Boom, boom! Pete steps back twice." in r["msg"], "%s message: %r" % (name, r["msg"]))
            check(r["fresh"] and not r["busy"] and r["phase"] == "fight", "%s: after the second push the next fact is up and playable" % name)
        # spin and flip on advanced facts also push twice
        r = play("B0", ms=spin)
        check(r["seq"][0].get("a") == "spin" and r["p"] == r["p0"] + 2 and spots(r) == [r["p0"], r["p0"] + 1, r["p0"] + 2], "2nd way, spin move: two steps (%s)" % spots(r))
        start(1); ev("(p) => { __FF.G.D.p = p; __FF.G.D.run = []; }", -1)
        for i in range(2): ev(SET, "A"); ev("(ms) => __FF.solve(ms)", strike); ev("__FF.duelFinish()")
        ev(SET, "B1"); pb = ev("__FF.G.D.p"); r = ev(RUN, [True, strike])
        check(r["seq"][0].get("a") == "flip" and r["p"] == pb + 2 and spots(r) == [pb, pb + 1, pb + 2], "3rd way, flip: two steps (%s -> %s, %s)" % (pb, r["p"], r["seq"][0].get("a")))

        r = play("A", ms=strike)
        # 3. edge: Pete 1 space from losing -> first push wins the level cleanly, no phantom second push
        FW = ev("__FF.duelCfgFor(1).FWD_WIN")
        r = play("B0", ms=strike, p=FW - 1)
        anims = [s.get("a") for s in r["seq"]]
        check(not any(s.get("dbl") == 2 for s in r["seq"]), "Pete 1 from the edge, advanced strike: no second push (%s)" % anims)
        check("runoff" in anims and r["lv"] == 2 and r["p"] == 0, "and the level is won cleanly: Pete runs off, level 2 opens at spot 0 (level %s, spot %s, %s)" % (r["lv"], r["p"], anims))
        check(max([s["p"] for s in r["seq"] if "p" in s and s.get("lv") == 1] or [0]) <= FW, "never past the winning spot (%s)" % [s.get("p") for s in r["seq"]])
        check("twice" not in r["msg"], "edge message doesn't promise two steps: %r" % r["msg"])
        r = play("B1", ms=strike, p=FW - 2)
        check(spots(r)[:3] == [FW - 2, FW - 1, FW] and "runoff" in [s.get("a") for s in r["seq"]] and r["lv"] == 2, "Pete 2 from the edge, advanced strike: boom, boom to the edge and the level is won (%s)" % spots(r))
        FW4 = ev("__FF.duelCfgFor(4).FWD_WIN")
        r = play("B0", ms=int(ev("__FF.duelCfgFor(4).STRIKE_SECS") * 750), p=FW4 - 1, lv=4)
        check(r["lv"] == 4 and ("win" in [s.get("a") for s in r["seq"]] or r["phase"] in ("win", "done")) and not any(s.get("dbl") == 2 for s in r["seq"]), "level 4, Pete 1 from the edge: the duel is won, no second push (%s, %s)" % ([s.get("a") for s in r["seq"]], r["phase"]))

        # 4. clashes, wrong and slow answers unchanged, even on advanced facts
        r = play("B0", ms=clash)
        check(r["seq"][0].get("a") == "clash" and r["p"] == r["p0"] and len(spots(r)) == 1, "2nd way, clash: nobody moves (%d -> %d)" % (r["p0"], r["p"]))
        r = play("B1", ok=False, ms=500)
        check(r["seq"][0].get("a") == "pete" and r["p"] == r["p0"] - 1, "3rd way, wrong answer: Pete pushes Rex back 1 (%d -> %d)" % (r["p0"], r["p"]))
        r = play("B0", ms=int(C["CLASH_SECS"] * 1000) + 50)
        check(r["seq"][0].get("a") == "pete" and r["p"] == r["p0"] - 1, "2nd way, answer too slow for a clash: Pete pushes Rex back 1 (%d -> %d, %s)" % (r["p0"], r["p"], r["seq"][0].get("a")))
        r = play("A", ok=False, ms=500)
        check(r["p"] == r["p0"] - 1, "first way, wrong answer: unchanged (%d -> %d)" % (r["p0"], r["p"]))

        # 5. Part 2 castle duel (Barnacle Bart, same engine): advanced facts and three-number problems push twice
        def castle(tri=False):
            ev("() => { __FF.duelStop(); __FF.reset(); __FF.guest(); }")
            if tri:
                ev("""() => { __FF.E.OP_ORDER.forEach(op => { const st = __FF.Progress.opState(op); __FF.E.poolFor(op, 10).forEach(f => st.done[f.id] = 1); }); }""")
            ev("() => { __FF.p2.p2Enter(); Object.assign(__FF.p2.p2J(), { stop: 11, level: 1, phase: 'arcade', lives: 3, done: false, bike: true }); __FF.Progress.save(); __FF.p2.duelScreen({ lv: 1 }); __FF.duelManual(true); __FF.duelFinish(); }")
        castle()
        check(ev("!!(__FF.G.D && __FF.G.D.p2 && !__FF.G.D.bk)"), "castle duel running")
        st4 = int(ev("__FF.duelCfgFor(1).STRIKE_SECS") * 750)
        for kind in ["A", "B0", "B1"]:
            r = play(kind, ms=st4, fresh=False)
            want = 1 if kind == "A" else 2
            check(r["p"] == r["p0"] + want, "castle, %s %s: Bart goes back %d (%d -> %d)" % (kind, r["fid"], want, r["p0"], r["p"]))
            if kind != "A": check("Bart" in r["msg"] and "twice" in r["msg"], "castle message in Part 2 words: %r" % r["msg"])
            ev("__FF.G.D.p = 0")
        castle(tri=True)
        r = play("tri", ms=int(ev("__FF.duelCfgFor(1).STRIKE_SECS") * 750), fresh=False)
        check(r["fid"].startswith("tri:") and r["p"] == r["p0"] + 2 and spots(r) == [r["p0"], r["p0"] + 1, r["p0"] + 2], "castle, three-number %s: Bart goes back 2 in two steps (%s)" % (r["fid"], spots(r)))

        # 6. Bike Hill is not a sword duel (hill physics, no spaces): unchanged
        check(not errs, "no page errors %s" % errs[:2]); ctx.close()
    br.close()
print("FAILED: %d" % len(fails)); sys.exit(1 if fails else 0)
