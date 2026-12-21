# Part 2 facts-mastered celebrations show bearded Reginald in his equipped Part 2 outfit (Joe pt660u):
#   python3 qa/p2-mastery-icon.test.py [base_url]      (guest only; no account, no cloud writes)
import os, sys
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18818/"
fails = []
def check(cond, msg):
    print(("  ok  " if cond else "  FAIL ") + msg, flush=True)
    if not cond: fails.append(msg)

SETUP = """([po, pw, pt]) => { __FF.reset(); __FF.guest(); __FF.setAnim(0); const r = __FF.Progress.cur;
 r.journey.done = true; r.journey.stop = 11; r.journey.best = { stop: 11, level: 4, done: true };
 r.shop = { spent: 0, owned: ['sea_home'], wearing: 'sea_home', open: [1,2,3,4,5], seen: [1,2,3,4,5] };
 r.shop2 = { owned: po, wearing: pw, open: [1,2,3,4,5], seen: [1,2,3,4,5] };
 r.p2 = { v: 3, op: 0, stop: 3, level: 2, phase: 'math', lives: 3, carry: 0, done: false, bike: true, here: pt === 2, seen: {}, best: { stop: 3, level: 2, done: false } };
 if (pt === 2) __FF.p2.p2Enter(); else __FF.p2.p2Leave(); __FF.Progress.save(); }"""

# pixel counts of the still dance canvas (reduced motion: the arms-up victory pose), plus a hash of the hero's pixels
PIX = """() => { const c = document.querySelector('.opmrex'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
 const want = { beard: [107,66,38], band: [192,57,43], blue: [47,95,154], navy: [19,36,72], yellow: [242,196,46], skin: [241,194,125] }, n = {};
 for (const k in want) n[k] = 0; let h = 0;
 for (let i = 0; i < d.length; i += 4) { if (!d[i+3]) continue; h = (h * 31 + d[i] * 7 + d[i+1] * 3 + d[i+2] + i) >>> 0;
   for (const k in want) { const w = want[k]; if (d[i] === w[0] && d[i+1] === w[1] && d[i+2] === w[2]) n[k]++; } }
 n.hash = h; n.label = c.getAttribute('aria-label'); n.head = document.getElementById('opmhead').textContent;
 n.text = document.querySelector('.opm').innerText; n.part = __FF.p2.G.part; return n; }"""

KINDS = [("add", "first", "ADDITION FACTS MASTERED!"), ("sub", "family", "ADVANCED SUBTRACTION FACTS MASTERED!"), ("div", "grand", "ALL FACTS MASTERED!")]
P2_WEARS = ["r_classic", "r_yankees", "r_beacon"]

with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    for nm, vp, kw in [
        ("ipad", {"width": 1024, "height": 768}, {"has_touch": True, "is_mobile": True, "device_scale_factor": 2}),
        ("iphone", {"width": 844, "height": 390}, {"has_touch": True, "is_mobile": True, "device_scale_factor": 2}),
        ("desktop", {"width": 1280, "height": 800}, {}),
    ]:
        print("==", nm, flush=True)
        p1 = {}
        for part, wear in [(1, "r_classic")] + [(2, w) for w in P2_WEARS]:
            ctx = br.new_context(viewport=vp, **kw)
            for pat in ["**/*googleapis.com/**", "**/*firebaseio.com/**", "**/*firebasedatabase.app/**", "**/*gstatic.com/**"]:
                ctx.route(pat, lambda r: r.abort())
            pg = ctx.new_page(); errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)))
            pg.on("console", lambda m: errs.append(m.text) if m.type == "error" and "Failed to load resource" not in m.text else None)
            pg.add_init_script("localStorage.setItem('ff.intro.v1','1')")
            pg.goto(BASE); pg.wait_for_timeout(1200)
            pg.evaluate(SETUP, [["r_yankees", "r_beacon"], wear, part]); pg.wait_for_timeout(500)
            check(pg.evaluate("__FF.p2.G.part") == part, "%s %s: in Part %d" % (nm, wear, part))
            for op, kind, title in KINDS:
                pg.evaluate("([op, k]) => __FF.previewOpMastery(op, null, k)", [op, kind]); pg.wait_for_timeout(1900)
                r = pg.evaluate(PIX)
                who = "Part %d %s %s" % (part, wear, kind)
                check(r["head"] == title, "%s %s: title %s" % (nm, who, r["head"]))
                check("Rex" not in r["text"], "%s %s: no 'Rex' in the celebration text" % (nm, who))
                if part == 1:
                    check(r["label"] == "Pixel Rex doing a victory dance" and r["beard"] == 0, "%s %s: Part 1 still dances Rex (%s, beard px %d)" % (nm, who, r["label"], r["beard"]))
                    p1[kind] = r["hash"]
                else:
                    check(r["label"] == "Pixel Reginald doing a victory dance", "%s %s: labelled Reginald (%s)" % (nm, who, r["label"]))
                    check(r["hash"] != p1.get(kind), "%s %s: not the Part 1 Rex picture" % (nm, who))
                    if wear == "r_classic":
                        check(r["beard"] > 5 and r["band"] > 3 and r["blue"] > 10, "%s %s: Classic Reginald, brown beard + red bandana + blue shirt (%d/%d/%d)" % (nm, who, r["beard"], r["band"], r["blue"]))
                    elif wear == "r_yankees":
                        check(r["navy"] > 20 and r["beard"] > 0 and r["skin"] > 3, "%s %s: Yankees outfit, mustache only with clean chin (%d navy, %d brown, %d skin)" % (nm, who, r["navy"], r["beard"], r["skin"]))
                    else:
                        check(r["yellow"] > 20 and r["beard"] > 5, "%s %s: Lighthouse Keeper yellow coat + beard (%d/%d)" % (nm, who, r["yellow"], r["beard"]))
                pg.evaluate("__FF.closeOpMastery()"); pg.wait_for_timeout(300)
            if part == 2 and wear == "r_beacon":
                # the real thing: mastering the last first-way addition fact mid Part 2 math minute pops the celebration instantly,
                # freezes play under it, and the dancer is Reginald in his equipped outfit
                pg.evaluate("""() => { const st = __FF.Progress.opState('add'), pool = __FF.E.opMasteryPool('add').filter(f => f.form === 'A'), last = pool[pool.length - 1];
                  pool.slice(0, -1).forEach(f => { st.done[f.id] = 1; }); st.m[last.id] = 2;
                  const J = __FF.p2.p2J(); Object.assign(J, { op: 0, stop: 1, level: 1, phase: 'math', lives: 3 }); __FF.Progress.save();
                  __FF.p2.mapScreen(); }""")
                pg.wait_for_timeout(600)
                if pg.locator("text=Go!").count(): pg.click("text=Go!")
                else: pg.evaluate("__FF.startRound()")
                pg.wait_for_timeout(800)
                ok = pg.evaluate("!!(__FF.G.R && !__FF.G.R.over)")
                check(ok and pg.evaluate("__FF.p2.G.part") == 2, "%s: Part 2 math minute running" % nm)
                pg.evaluate("""() => { const st = __FF.Progress.opState('add'), pool = __FF.E.opMasteryPool('add').filter(f => f.form === 'A'), f = pool[pool.length - 1];
                  __FF.G.cur = { f, pos: f.pos, t0: __FF.gnow() - 500, entry: '', graded: false, wrongs: 0, step: 2, fixed: null, review: false }; }""")
                pg.evaluate("__FF.solve(500)"); pg.wait_for_timeout(700)
                s0 = pg.evaluate("({ shown: !!document.querySelector('.opm'), frozen: __FF.holds.has('pause'), head: (document.getElementById('opmhead') || {}).textContent })")
                check(s0["shown"] and s0["frozen"], "%s: real mastery mid Part 2 math minute: celebration shows instantly and play is frozen under it (%s)" % (nm, s0))
                if s0["shown"]:
                    lab = pg.get_attribute(".opmrex", "aria-label")
                    check(lab == "Pixel Reginald doing a victory dance", "%s: real Part 2 mastery dancer labelled Reginald (%s)" % (nm, lab))
                    pg.evaluate("__FF.setAnim(0)"); pg.evaluate("__FF.closeOpMastery()"); pg.wait_for_timeout(200)
                    pg.evaluate("__FF.previewOpMastery('add', null, 'first')"); pg.wait_for_timeout(1900)
                    r = pg.evaluate(PIX)
                    check(r["yellow"] > 20 and r["beard"] > 5, "%s: real Part 2 mastery dancer is bearded Reginald in the Lighthouse Keeper outfit" % nm)
                    pg.evaluate("__FF.closeOpMastery()"); pg.wait_for_timeout(300)
                    check(not pg.evaluate("__FF.holds.has('pause')"), "%s: play unfreezes after Continue" % nm)
            check(not errs, "%s Part %d %s: 0 console/page errors %s" % (nm, part, wear, errs[:3]))
            ctx.close()
    br.close()
print("\nFAILS:", len(fails))
for f in fails: print("  -", f)
sys.exit(1 if fails else 0)
