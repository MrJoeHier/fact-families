# The 8-bit pixel journey map: python3 qa/map.test.py [base_url]   screenshots -> $OUT
# Pixel art (crisp, pixel font, no photo), no duel name on the map, exactly two rule lines, the old instruction texts gone.
# Joe 2026-12-01: numbers only (no name plaques), 5 in open water (no raft), 8 on the crystal cave, 9 on the mountain's downslope,
# an X marks the spot at the end, the dotted trail and green checks kept, and one landscape map (portrait iPads get "turn sideways").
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
# map-art colour under each stop centre (and the elevation band), read from the pixel-art image the SVG shows
UNDER = r"""() => new Promise(res => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
  res([...document.querySelectorAll('.mapsvg .stop')].map(s => { const m = /translate\(([\d.]+) ([\d.]+)\)/.exec(s.getAttribute('transform')), x = +m[1], y = +m[2], d = g.getImageData(Math.round(x), Math.round(y), 1, 1).data; return [x, y, d[0], d[1], d[2]]; })); };
  im.src = document.querySelector('.mapsvg image').getAttribute('href'); })"""
STOPS = """() => [...document.querySelectorAll('.mapsvg .stop')].map(g => { const b = g.querySelector('path:not(.ring)').getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom, b.width]; })"""
def hit(a, b): return a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]
with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"]); errs = []
    for nm, vp, kw in [("desktop", {"width": 1440, "height": 900}, {}), ("ipad-landscape", {"width": 1180, "height": 820}, {"has_touch": True, "is_mobile": True, "device_scale_factor": 2}), ("desktop-tall-window", {"width": 800, "height": 1100}, {})]:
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
        st = ev(STOPS)
        check(ev("document.querySelectorAll('.mapsvg .slp, .mapsvg .slbl').length") == 0 and not any(l in svg for l in LEG), "numbers only: no name plaques on the map")
        check(len(st) == 11 and ev("[...document.querySelectorAll('.mapsvg .snum')].map(t => t.textContent).join(',')") == "5,6,7,8,9,10", "11 stops; the stops ahead show just their numbers")
        check(ev("document.querySelectorAll('.mapsvg .stop.passed').length") == 4 and ev("document.querySelectorAll('.mapsvg .stop.passed path[fill=\"#3fb04c\"]').length") == 4, "passed stops keep their green check circles")
        check(ev("document.querySelectorAll('.mapsvg > rect').length") > 40, "the dotted trail is kept")
        check(ev("document.querySelectorAll('.mapsvg .stop[data-stop=\"11\"] g[fill=\"#e0245e\"] rect').length") >= 18, "the end of the trail is a big red X (X marks the spot)")
        check(ev("document.querySelector('.mapsvg').getAttribute('viewBox')") == "0 0 1600 900", "one landscape map (no separate portrait map), whatever the window shape")
        check(all(s[4] >= 28 for s in st), "stop badges are big enough to tap (min %d px)" % min(s[4] for s in st))
        xs = [(s[0] + s[2]) / 2 for s in st]
        check(all(xs[i + 1] > xs[i] for i in range(10)), "the route runs left to right with no backtracking")
        if nm == "desktop":
            u = ev(UNDER)
            blue = lambda c: c[4] > c[2] + 40 and c[4] > 150   # sea blues (#2160b8, #2f8fd8, #59c5ec ...)
            check(blue(u[4]), "landmark 5 sits in open water (map colour %s)" % (u[4][2:],))
            check(u[7][2] < 140 and u[7][4] > u[7][3] + 20 or u[7][2] + u[7][3] + u[7][4] < 120, "landmark 8 sits on the crystal cave (map colour %s)" % (u[7][2:],))
            check(u[8][1] < u[7][1] and u[8][0] > u[7][0], "landmark 9 is up and to the right of the cave, on Danger Mountain's slope")
        check(not ev("!document.getElementById('rotate').hidden"), "%s: no 'turn sideways' cover (only touch devices held upright get it)" % nm)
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
