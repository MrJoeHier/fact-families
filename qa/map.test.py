# The 8-bit pixel journey map: python3 qa/map.test.py [base_url]   screenshots -> $OUT
# Pixel art (crisp, pixel font, no photo), no duel name on the map, exactly two rule lines, the old instruction texts gone.
# Joe 2026-12-01: numbers only (no name plaques), 5 in open water (no raft), 8 on the crystal cave, 9 on the mountain's downslope,
# the dotted trail and green checks kept, and one landscape map (portrait iPads get "turn sideways").
# Joe 2026-12-01 (later): no '?' badges; Skull Rock is the front face of a mountain range, 7 on top of the skull, 8 down in the ruby crystal cave,
# 9 back up on the peak, 10 on the lagoon edge (zigzag 6-7-8-9-10), and a checkered flag across the lagoon on the spit by the lagoon mouth ends the trail.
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
        check(ev("document.querySelectorAll('.mapsvg .stop[data-stop=\"11\"] rect[fill=\"#ffffff\"]').length") >= 5 and ev("document.querySelectorAll('.mapsvg .stop[data-stop=\"11\"] rect').length") >= 26 and ev("document.querySelectorAll('.mapsvg g[fill=\"#e0245e\"]').length") == 0, "the end of the trail is a checkered flag (no red X)")
        check("?" not in ev("document.querySelector('.mapsvg').textContent") and ev("document.querySelectorAll('.mapsvg .sq').length") == 0, "no question-mark badges beside the numbers")
        check(ev("document.querySelector('.mapsvg').getAttribute('viewBox')") == "0 0 1600 900", "one landscape map (no separate portrait map), whatever the window shape")
        check(all(s[4] >= 28 for s in st), "stop badges are big enough to tap (min %d px)" % min(s[4] for s in st))
        xs = [(s[0] + s[2]) / 2 for s in st]; ys = [(s[1] + s[3]) / 2 for s in st]
        check(all(xs[i + 1] > xs[i] for i in range(10) if i != 2) and xs[2] > xs[1] and xs[2] - xs[3] < 40, "the route still runs left to right (3 sits in the bow, so 4 up the mast is allowed to step back a little)")
        check(ys[6] < ys[5] and ys[7] > ys[6] and ys[8] < ys[7] and ys[9] > ys[8], "the trail zigzags: 6 up to 7, down to 8, up to 9, down to 10 (y %s)" % [round(v) for v in ys[5:10]])
        check(ys[8] == min(ys[5:10]) or ys[8] < ys[6] + 20, "9 is back up at the mountain top (higher than 8 and 10)")
        if nm == "desktop":
            u = ev(UNDER)
            blue = lambda c: c[4] > c[2] + 40 and c[4] > 150   # sea blues (#2160b8, #2f8fd8, #59c5ec ...)
            check(blue(u[4]), "landmark 5 sits in open water (map colour %s)" % (u[4][2:],))
            check(u[7][2] < 140 and u[7][4] > u[7][3] + 20 or u[7][2] + u[7][3] + u[7][4] < 120, "landmark 8 sits on the crystal cave (map colour %s)" % (u[7][2:],))
            check(u[8][1] < u[7][1] and u[8][0] > u[7][0], "landmark 9 is up and to the right of the cave, high on the mountain")
            ART = r"""() => new Promise(res => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
              const px = (x, y) => Array.from(g.getImageData(Math.round(x), Math.round(y), 1, 1).data), cnt = (x0, y0, x1, y1, f) => { let n = 0; for (let y = y0; y < y1; y += 4) for (let x = x0; x < x1; x += 4) if (f(px(x, y))) n++; return n; };
              const sv = [...document.querySelectorAll('.mapsvg .stop')].map(s => { const m = /translate\(([\d.]+) ([\d.]+)\)/.exec(s.getAttribute('transform')); return [+m[1], +m[2]]; });
              const ruby = cnt(sv[7][0] - 160, sv[7][1] - 100, sv[7][0] + 100, sv[7][1] + 100, d => d[0] > 200 && d[1] < 70 && d[2] > 60 && d[2] < 120);
              const lag = cnt(sv[9][0] - 40, sv[9][1] - 40, sv[9][0] + 40, sv[9][1] + 60, d => d[1] > 170 && d[2] > 150 && d[0] < 200 && d[2] > d[0] + 40);
              const skull = cnt(sv[6][0] - 60, sv[6][1], sv[6][0] + 60, sv[6][1] + 120, d => d[0] > 150 && d[0] < 215 && Math.abs(d[0] - d[2]) < 40 && d[1] > 150);
              const dark = cnt(sv[6][0] - 20, sv[6][1] + 100, sv[6][0] + 20, sv[6][1] + 190, d => d[0] < 30 && d[1] < 30 && d[2] < 50);
              const snow = cnt(sv[8][0] - 40, sv[8][1] - 60, sv[8][0] + 40, sv[8][1] + 30, d => d[0] > 230 && d[1] > 230 && d[2] > 230);
              const sand = px(sv[10][0], sv[10][1] + 4);
              res({ ruby, lag, skull, dark, snow, sand, sv }); }; im.src = document.querySelector('.mapsvg image').getAttribute('href'); })"""
            a = ev(ART)
            check(a["ruby"] >= 6, "a ruby treasure graphic is drawn in the cave at 8 (%s ruby-red samples)" % a["ruby"])
            check(a["skull"] >= 20, "Skull Rock is drawn under 7 (%s skull-grey samples)" % a["skull"])
            check(a["dark"] >= 8, "the skull's mouth is a dark opening (%s near-black samples)" % a["dark"])
            check(a["snow"] >= 10, "9 sits on the snowy mountain top (%s snow samples)" % a["snow"])
            check(a["lag"] >= 40, "10 is on the edge of the lagoon (%s lagoon samples nearby)" % a["lag"])
            sd = a["sand"]
            check(sd[0] > 180 and sd[2] < 200 and sd[0] > sd[2] + 40, "the checkered flag stands on the sandy spit across the lagoon (map colour %s)" % sd[:3])
            sv = a["sv"]
            check(sv[10][0] > sv[9][0] and sv[10][1] > sv[9][1] + 40 and sv[10][1] > 190, "the flag is far across the lagoon from 10, down on the spit by the lagoon mouth")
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
