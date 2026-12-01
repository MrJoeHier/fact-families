# The Black Factor looks like a pirate ship everywhere it appears: python3 qa/pirate-ship.test.py [base_url]   screenshots -> $OUT
# Every scene the ship is in (Port Town Chase L4, Aboard the Black Factor 1-4, the Treasure Hold, the Crow's Nest Climb, and the
# port / deck / hold / storm backdrops) flies a Jolly Roger; its sails are dark (not white) and bigger than the old ones.
import sys, os, io, base64, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18601/"
OUT = os.environ.get("OUT", "/tmp/ffqa/")
fails = []
def check(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
SPY = """() => { const K = ArcadeKit; if (K.__spy) { K.__spy.j = 0; K.__spy.s = []; return; } const j0 = K.jollyRoger, s0 = K.pirateSail; K.__spy = { j: 0, s: [] };
  K.jollyRoger = function () { K.__spy.j++; return j0.apply(this, arguments); };
  K.pirateSail = function (c, x, y, w, h, b, pal) { K.__spy.s.push([Math.round(w), Math.round(h), (pal || K.SAIL).sail]); return s0.apply(this, arguments); }; }"""
LUM = lambda hx: (lambda v: 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2])([int(hx[i:i + 2], 16) / 255 for i in (1, 3, 5)])
with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    page = br.new_page(viewport={"width": 1280, "height": 800}); errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.add_init_script("localStorage.setItem('ff.intro.v1', '1')")
    page.goto(BASE); page.wait_for_timeout(900); ev = page.evaluate
    ev(SPY)
    check(ev("typeof ArcadeKit.jollyRoger === 'function' && typeof ArcadeKit.pirateSail === 'function'"), "kit: Jolly Roger + pirate sail helpers")
    check(LUM(ev("ArcadeKit.SAIL.sail")) < 0.3, "kit sails are dark weathered canvas (%s)" % ev("ArcadeKit.SAIL.sail"))
    jr = ev("ArcadeKit.JOLLY.join('')"); check(jr.count("W") > 40 and "." in jr, "the Jolly Roger is a skull over crossed bones (15x15 pattern)")
    ev("() => { __FF.reset(); __FF.guest(); __FF.setAnim(0); }")
    # (stop, level, name, needs sails)
    for st, lv, nm, sails in [(1, 4, "Port Town Chase L4 (the ship at the far side)", 2), (2, 1, "Aboard L1 (stern)", 1), (2, 2, "Aboard L2", 1), (2, 3, "Aboard L3 (mast)", 1), (2, 4, "Aboard L4 (bow)", 1),
                              (3, 1, "The Treasure Hold", 0), (4, 1, "Crow's Nest Climb", 0)]:
        ev(SPY); ev("__FF.arcTestMenu()"); page.wait_for_timeout(200)
        page.locator('.arclev[data-stop="%d"][data-level="%d"]' % (st, lv)).click(); page.wait_for_timeout(700)
        sp = ev("ArcadeKit.__spy")
        check(sp["j"] >= 1, "%s: Jolly Roger flying (%d)" % (nm, sp["j"]))
        if sails:
            dark = all(LUM(s[2]) < 0.3 for s in sp["s"]); big = max((s[0] * s[1] for s in sp["s"]), default=0)
            check(len(sp["s"]) >= sails and dark, "%s: %d dark pirate sails" % (nm, len(sp["s"])))
            check(big > (35 * 15 if st == 1 else 64 * 36 * 0.7), "%s: sails bigger than before (largest %d px)" % (nm, big))
        if st == 1:
            u = ev("document.getElementById('arcv').toDataURL('image/png')"); open(OUT + "pirate-ship-port-town-l4.png", "wb").write(base64.b64decode(u.split(",")[1]))
        if st == 4:
            sk = ev("__FF.arc.layout.skin"); 
            check("48,40,34" in sk["sail"] and LUM(sk["loose"]) < 0.65, "Crow's Nest sails: dark canvas, weathered-tan loose sails (%s / %s)" % (sk["sail"], sk["loose"]))
    ev("__FF.arcCleanup ? __FF.arcCleanup() : 0")
    for i, nm in [(1, "port"), (2, "deck"), (3, "hold"), (4, "storm")]:
        ev(SPY)
        ev("i => { const cv = document.createElement('canvas'); cv.width = 480; cv.height = 270; __FF.Scenes.paint(cv, i); }", i)
        sp = ev("ArcadeKit.__spy")
        check(sp["j"] >= 1, "%s backdrop: Jolly Roger (%d)" % (nm, sp["j"]))
        if nm in ("port", "deck"): check(len(sp["s"]) >= 4 and all(LUM(s[2]) < 0.3 for s in sp["s"]), "%s backdrop: %d big dark sails" % (nm, len(sp["s"])))
    # the title and the arcade lose screen show the new pirate-ship art
    art = ev("""async () => { const html = await (await fetch('index.html', { cache: 'no-store' })).text(); const ok = async u => (await fetch(u, { cache: 'no-store' })).ok;
      return [html.includes('assets/title-pirate-ship.jpg'), html.includes('assets/lose-arcade-pirate-ship.jpg'), await ok('assets/title-pirate-ship.jpg'), await ok('assets/lose-arcade-pirate-ship.jpg'), html.includes('title-young-rex.jpg')]; }""")
    check(art == [True, True, True, True, False], "title + lose art: the Black Factor with dark sails and a Jolly Roger (%s)" % art)
    check(not errs, "no page errors %s" % errs[:3])
    br.close()
print("\nFAILED: %d" % len(fails) if fails else "\nALL OK"); sys.exit(1 if fails else 0)
