# Part 2 out-of-lives copy (Joe, voice call Dec 20): no "Bart got away" on levels where Bart is not seen, and each landmark
# gets its own short story line. python3 qa/p2-lost-lines.test.py [base_url]   (guest only; Firebase blocked)
import sys, os, time, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:39315/index.html?debug=1"
SHOTS = os.environ.get("SHOTS", "/workspace/ff-bart-qa/shots"); os.makedirs(SHOTS, exist_ok=True)
fails = []
def check(cond, msg):
    print(("  ok  " if cond else "  FAIL ") + msg)
    if not cond: fails.append(msg)
WANT = {1: "Those harbor waters got rough!", 2: "Bart's barrels pushed you back!", 3: "Those icy floes got the best of you!",
        4: "The snowstorm caught up on the ridge!", 5: "Bart's vault guards cornered you!", 6: "The storm blew you back down the lighthouse!",
        7: "Those glowing wisps led you astray in the marsh!", 8: "The canyon ledge gave way!", 9: "The dungeon guards blocked the hall!",
        10: "So close to the tower window!"}
RAIL = "Bart slipped down the rail with Rosabella!"
DUEL = ["Bart dodged across the Great Hall!", "Bart scrambled up the staircase!", "Bart slipped along the castle wall!", "Bart bolted toward the drawbridge!"]
BANNER = {1: ["ROUGH", "WATERS!"], 2: ["BART'S", "BARRELS!"], 3: ["ICY", "FLOES!"], 4: ["SNOWSTORM!"], 5: ["VAULT", "GUARDS!"],
          6: ["STORM", "WINDS!"], 7: ["LOST IN", "THE MARSH!"], 8: ["LEDGE", "GAVE WAY!"], 9: ["DUNGEON", "GUARDS!"], 10: ["SO", "CLOSE!"]}
RUN = """() => { const A = __FF.arc; let n = 0; while (A.S.mode !== 'play' && n++ < 600) A.steps(1);
  let k = 0; while (A.S.mode !== 'over' && A.S.lives > 0 && k++ < 12000) { A.steps(1); if (A.S.mode === 'dying') A.steps(120); }
  A.steps(30); return [A.layout.title, A.S.mode, A.layout.awayLines]; }"""
FALL = """() => { const F = __FF; for (let i = 0; i < 3; i++) { F.wrong(2500); F.duelFinish(); } F.duelFinish(); return F.G.D ? [F.G.D.lv, F.G.D.p] : null; }"""
with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    for name, w, h in [("ipad", 1024, 768), ("iphone", 844, 390), ("desktop", 1280, 800)]:
        print("== " + name)
        touch = name != "desktop"
        ctx = br.new_context(viewport={"width": w, "height": h}, has_touch=touch, is_mobile=touch)
        ctx.route(lambda u: any(k in u for k in ("firebaseio", "firestore", "googleapis", "gstatic")), lambda r: r.abort())
        page = ctx.new_page(); page.add_init_script("localStorage.setItem('ff.intro.v1', '1')")
        errs = []
        page.on("pageerror", lambda e: errs.append("PAGEERR " + str(e)))
        page.on("console", lambda m: errs.append(m.text) if m.type == "error" and "Failed to load resource" not in m.text else None)
        page.goto(BASE); page.wait_for_function("() => !!window.__FF && !!__FF.p2", timeout=20000); page.wait_for_timeout(800)
        ev = page.evaluate
        ev("() => { document.querySelectorAll('.tveil').forEach(v => v.remove()); __FF.reset(); __FF.guest(); const j = __FF.Progress.cur.journey; Object.assign(j, { done: true, stop: 11, level: 4, op: 0 }); j.best = { stop: 11, level: 4, done: true }; __FF.Progress.save(); __FF.p2.p2Enter(); }")
        for s in range(1, 11):
            for l in range(1, 5):
                ev("([s,l]) => { __FF.arcCleanup && __FF.arcCleanup(); Object.assign(__FF.p2.p2J(), { stop: s, level: l, phase: 'arcade', lives: 1, done: false, bike: true }); __FF.Progress.save(); __FF.arcadeScreen(); }", [s, l])
                page.wait_for_timeout(250)
                title, mode, banner = ev(RUN)
                t0 = time.time()
                while time.time() - t0 < 8 and ev("__FF.G.overlay") != "arclose": page.wait_for_timeout(100)
                txt = page.inner_text("#overlay-root") if ev("__FF.G.overlay") else ""
                want = RAIL if (s == 2 and l == 4) else WANT[s]
                wb = ["BART", "SLIPPED!"] if (s == 2 and l == 4) else BANNER[s]
                ok = ev("__FF.G.overlay") == "arclose" and want in txt and "got away" not in txt.lower() and "Back to your math for Level +" in txt and banner == wb
                check(ok, "%s: card %r, banner %s" % (title, " ".join(txt.split())[:150], banner))
                if (s, l) in [(1, 1), (2, 4), (6, 1)]:
                    pass
                o = ev("[document.documentElement.scrollWidth, document.documentElement.scrollHeight, innerWidth, innerHeight]")
                if not (o[0] <= o[2] and o[1] <= o[3]): check(False, "%s: overlay overflows %s" % (title, o))
                if (s, l) in [(1, 1), (2, 1), (2, 4)]:
                    page.screenshot(path="%s/%s-lost-s%dl%d-card.jpg" % (SHOTS, name, s, l), type="jpeg", quality=75)
        # banner screenshots: lose the last life and catch the frozen playfield before the card
        for s, l in [(1, 1), (2, 1), (2, 4)]:
            ev("([s,l]) => { __FF.arcCleanup && __FF.arcCleanup(); Object.assign(__FF.p2.p2J(), { stop: s, level: l, phase: 'arcade', lives: 1, done: false, bike: true }); __FF.Progress.save(); __FF.arcadeScreen(); }", [s, l])
            page.wait_for_timeout(250); ev(RUN)
            page.screenshot(path="%s/%s-lost-s%dl%d-banner.jpg" % (SHOTS, name, s, l), type="jpeg", quality=75)
        # Castle Duel +41..+44
        for lv in range(1, 5):
            ev("() => { __FF.duelStop && __FF.duelStop(); }")
            ev("(lv) => { __FF.p2.p2Enter(); Object.assign(__FF.p2.p2J(), { stop: 11, level: lv, phase: 'arcade', lives: 1, done: false, bike: true }); __FF.Progress.save(); __FF.p2.duelScreen({ lv: lv }); __FF.duelManual(true); __FF.duelFinish(); }", lv)
            ev(FALL); page.wait_for_timeout(300)
            msg = ev("() => (document.querySelector('#msg') || {}).textContent || ''")
            page.screenshot(path="%s/%s-duel-lost-%d-banner.jpg" % (SHOTS, name, lv), type="jpeg", quality=75)
            t0 = time.time()
            while time.time() - t0 < 8 and ev("__FF.G.overlay") != "duelout": page.wait_for_timeout(100)
            txt = page.inner_text("#overlay-root") if ev("__FF.G.overlay") == "duelout" else ""
            check(DUEL[lv - 1] in txt and "got away" not in txt.lower() and "starts over at Level +41" in txt,
                  "Castle Duel level %d: card %r (status line %r)" % (lv, " ".join(txt.split())[:170], msg))
            if lv == 2: page.screenshot(path="%s/%s-duel-lost-2-card.jpg" % (SHOTS, name, ), type="jpeg", quality=75)
        # Part 1 unchanged: Pete got away
        ev("() => { __FF.duelStop && __FF.duelStop(); __FF.reset(); __FF.guest(); }")
        p1 = ev("() => Object.values(__FF.ARCADE_LAYOUTS).flatMap(e => Object.values(e)).filter(L => !L.p2).every(L => !L.awayLines)")
        check(p1, "Part 1 arcade layouts keep the default PETE GOT AWAY! banner (no awayLines override)")
        check(not errs, "%s: zero console/page errors (%s)" % (name, errs[:3]))
        ctx.close()
    br.close()
print("\n%d failure(s)" % len(fails))
for f in fails: print("  - " + f)
sys.exit(1 if fails else 0)
