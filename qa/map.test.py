# The 8-bit pixel journey map: python3 qa/map.test.py [base_url]   screenshots -> $OUT
# Pixel art (crisp, pixel font, no photo), no duel name on the map, one connected set of voyage directions, exactly two rule lines,
# plaques that never overlap a stop badge or each other, a smooth left-to-right route on the wide map and the old instruction texts gone.
import sys, os, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18601/"
OUT = os.environ.get("OUT", "/tmp/ffqa/"); os.makedirs(OUT, exist_ok=True)
fails = []
def check(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
LEG = ["Sneak across the harbor", "Board the Black Factor", "Creep below deck", "Climb to the crow's nest", "Swim to the wreck", "Follow the island trail", "Scale Skull Rock", "Dig through the crystal caves", "Race down Danger Mountain", "Hop across the lagoon"]
RULES = ["Get the same fact three times quickly.", "Mastered facts will eventually explode."]
BOXES = """() => [...document.querySelectorAll('.mapsvg .slp')].map(r => { const b = r.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; })"""
STOPS = """() => [...document.querySelectorAll('.mapsvg .stop')].map(g => { const b = g.querySelector('path:not(.ring)').getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom, b.width]; })"""
def hit(a, b): return a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]
with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"]); errs = []
    for nm, vp, kw in [("desktop", {"width": 1440, "height": 900}, {}), ("ipad-landscape", {"width": 1180, "height": 820}, {"has_touch": True, "is_mobile": True, "device_scale_factor": 2}), ("ipad-portrait", {"width": 820, "height": 1180}, {"has_touch": True, "is_mobile": True, "device_scale_factor": 2})]:
        print("== " + nm)
        page = br.new_page(viewport=vp, **kw); page.on("pageerror", lambda e: errs.append(str(e)))
        page.add_init_script("localStorage.setItem('ff.intro.v1', '1')"); page.goto(BASE); page.wait_for_timeout(900); ev = page.evaluate
        ev("__FF.reset(); __FF.guest(); __FF.setAnim(0)")
        for stop in (1, 5, 9, 11):
            ev("s => __FF.jump(0, s)", stop); page.wait_for_timeout(1500)
            t = page.inner_text("#cine"); svg = ev("document.querySelector('.mapsvg').textContent")
            if stop in (5, 9): page.screenshot(path=OUT + "map-%s-stop%d.png" % (nm, stop))
            check("RoboDuel" not in t + svg and "Robo Duel" not in t + svg and "Rowboat" not in t + svg, "stop %d: no duel name anywhere on the map screen" % stop)
            check(all(r in t for r in RULES) and t.count("Get the same fact") == 1, "stop %d: the two rule lines are shown once" % stop)
            check(all(x not in t for x in ("Fact Run", "in one minute", "in 1 minute", "equal sign", "2 + 3", "change color", "turns yellow")), "stop %d: the old instruction texts are gone" % stop)
            check(ev("document.querySelector('.mrules') && getComputedStyle(document.querySelector('.mrules')).fontFamily") .startswith('"Arcade MVM"') and ev("document.querySelector('.mrules').innerText.split('\\n').length") == 2, "stop %d: exactly two rule lines in the pixel arcade font" % stop)
            check(ev("document.querySelectorAll('.cscreen.map img, .cscreen.map .rexpic').length") == 0 and ev("document.querySelectorAll('.mapsvg image').length") >= 2, "stop %d: no photo of Rex on the map (only pixel sprites)" % stop)
        ev("__FF.jump(0, 5)"); page.wait_for_timeout(1500)
        check(ev("getComputedStyle(document.querySelector('.mapsvg image')).imageRendering") == "pixelated" and ev("document.querySelector('.mapsvg').getAttribute('shape-rendering')") == "crispEdges", "pixel art stays crisp (pixelated + crispEdges)")
        check(ev("getComputedStyle(document.querySelector('.slbl')).fontFamily").startswith('"Arcade MVM"'), "labels use the pixel font")
        labs = ev("[...document.querySelectorAll('.slbl')].map(e => [...e.querySelectorAll('tspan')].map(t => t.textContent.trim()).join(' '))")
        check(labs == LEG, "the 10 direction lines tell one story in landmark order (%s)" % labs)
        bx, st = ev(BOXES), ev(STOPS)
        check(len(bx) == 10 and len(st) == 11, "10 plaques, 11 stops")
        check(not any(hit(bx[i], bx[j]) for i in range(len(bx)) for j in range(i + 1, len(bx))), "no two plaques overlap")
        check(not any(hit(b, s[:4]) and k != i for i, b in enumerate(bx) for k, s in enumerate(st)), "no plaque covers a stop badge")
        check(all(s[4] >= 28 for s in st), "stop badges are big enough to tap (min %d px)" % min(s[4] for s in st))
        if nm != "ipad-portrait":
            xs = [(s[0] + s[2]) / 2 for s in st]
            check(all(xs[i + 1] > xs[i] for i in range(10)), "wide route runs left to right with no backtracking")
        else:
            ys = [(s[1] + s[3]) / 2 for s in st]
            check(all(ys[i + 1] < ys[i] + 1 for i in range(10) if i != 1), "tall route climbs the map with no backtracking (the hold sits just under the deck)")
        ev("__FF.jump(0, 3)"); page.wait_for_timeout(1200)
        page.click('[data-act="mstart"], [data-act="stop"]'); page.wait_for_timeout(900)
        page.screenshot(path=OUT + "round-%s.png" % nm)
        ev("__FF.G.R && (__FF.G.R.over = true)"); ev("__FF.goStop()"); page.wait_for_timeout(500)
        ct = page.inner_text("#overlay-root")
        check(all(r in ct for r in RULES) and "Go!" in ct and "Fact Run" not in ct and "minute" not in ct.lower(), "start card: the two rule lines + Go!, nothing else instructional")
        page.screenshot(path=OUT + "startcard-%s.png" % nm)
        page.close()
    check(not errs, "no page errors %s" % errs[:2]); br.close()
print("FAILED: %d" % len(fails)); sys.exit(1 if fails else 0)
