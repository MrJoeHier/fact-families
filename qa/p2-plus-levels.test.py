# Part 2 levels renumbered +1..+44 (Joe t635u/t636u) and the scoreboard ruby + +N (Joe t637u/t638u). Guest only, Firebase blocked.
# python3 qa/p2-plus-levels.test.py [base_url]   OUT=/dir for JPG screenshots
import sys, os, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
from PIL import Image
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:39142/index.html?debug=1"
OUT = os.environ.get("OUT", "/workspace/ff-live-shots/p2-plus-levels/"); os.makedirs(OUT, exist_ok=True)
fails = []
def check(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
def jpg(page, name):
    tmp = "/tmp/" + name + ".png"; page.screenshot(path=tmp)
    im = Image.open(tmp).convert("RGB"); q = 88
    p = os.path.join(OUT, name + ".jpg")
    while True:
        im.save(p, "JPEG", quality=q, optimize=True)
        if os.path.getsize(p) < 250000 or q < 40: break
        q -= 8
    print("  shot", p, os.path.getsize(p))
SETUP = """(p2) => { __FF.reset(); __FF.guest(); const c = __FF.Progress.cur, j = c.journey;
  Object.assign(j, { done: true, stop: 11, level: 4, op: 0 }); j.best = { stop: 11, level: 4, done: true };
  const P = __FF.p2.p2J(c); P.bike = true; P.here = 2;
  if (p2) Object.assign(P, { stop: p2[0], level: p2[1], phase: 'math' });
  P.best = { stop: P.stop, level: P.level, done: false }; __FF.Progress.save(); }"""
BOARD = """() => { const C = __FF.FFCloud; C.boardVisible = () => true;
  const row = (uid, name, stop, level, done, points, outfit) => ({ uid, name, stop, level, done, points, facts: 10, reach: 1, hidden: false, outfit });
  C.board = {
    a: row('a', 'Qa Pete', 11, 4, true, 900000, 'default-w00'),
    b: row('b', 'Qa Reg', 11, 4, true, 850000, 'r_steelers-w01'),
    c: row('c', 'Qa Ruby', 11, 4, true, 800000, 'r_classic-w15'),
    d: row('d', 'Qa Bart', 11, 4, true, 700000, 'r_viking-w44'),
    e: row('e', 'Qa Rex', 5, 2, false, 600000, 'sea_home'),
    f: row('f', 'Qa Old', 11, 4, true, 500000, 'default'),
    g: row('g', 'Qa Kid', 9, 1, false, 400000, 'default') };
  if (__FF.attract) __FF.attract.boardState = 'ok'; }"""
ROWS = "[...document.querySelectorAll('.tscores .tsr:not(.empty)')].map(r => [r.querySelector('.nmt').childNodes[0].textContent.trim(), r.querySelector('.wh').textContent.trim(), !!r.querySelector('.wh .rubyic'), r.querySelector('.trex') ? r.querySelector('.trex').dataset.outfit : ''])"
with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    for name, w, h in [("ipad", 1024, 768), ("iphone", 844, 390), ("desktop", 1280, 800)]:
        print("== " + name)
        ctx = br.new_context(viewport={"width": w, "height": h}, has_touch=name != "desktop", is_mobile=name != "desktop")
        ctx.route(lambda u: any(k in u for k in ("firebaseio", "googleapis", "gstatic", "firebase")), lambda r: r.abort())
        page = ctx.new_page(); page.add_init_script("localStorage.setItem('ff.intro.v1', '1')"); errs = []
        page.on("pageerror", lambda e: errs.append("PAGEERR " + str(e)))
        page.on("console", lambda m: errs.append(m.text) if m.type == "error" and "Failed to load resource" not in m.text else None)
        ev = page.evaluate
        page.goto(BASE); page.wait_for_function("() => !!window.__FF && !!__FF.p2", timeout=15000); page.wait_for_timeout(800)
        ev("document.querySelectorAll('.tveil').forEach(v => v.remove()); __FF.setAnim(0)")
        ev(SETUP, None); ev("__FF.p2.p2Enter(); __FF.p2.mapScreen()"); page.wait_for_timeout(700)
        badges = ev("[...document.querySelectorAll('.p2map .stop[data-stop]')].map(g => { const t = g.querySelector('text'); return [g.dataset.stop, t ? t.textContent : '(done)', g.getAttribute('aria-label')]; })")
        want = ["+%d-+%d" % (4 * i + 1, 4 * i + 4) for i in range(11)]
        got = [b[1] for b in badges]
        check(got == want, "West map badges %s" % got)
        fit = ev("""[...document.querySelectorAll('.p2map .stop[data-stop]')].map(g => { const t = g.querySelector('text'); if (!t) return null; const tb = t.getBBox(), c = g.querySelector('.scirc').getBBox(); return [t.textContent, +(tb.width / c.width).toFixed(2), tb.x >= c.x - 0.5 && tb.x + tb.width <= c.x + c.width + 0.5]; }).filter(Boolean)""")
        check(all(f[2] for f in fit), "badge text inside the circles %s" % fit)
        bar = ev("document.querySelector('.mbar').innerText")
        check("Level +1" in bar, "West map bar: %s" % bar.replace("\n", " | ")[:80])
        jpg(page, "west-map-plus" + ("" if name == "ipad" else "-" + name))
        ev("""document.querySelector('.p2map .stop[data-stop="1"]').dispatchEvent(new MouseEvent('click', {bubbles: true}))"""); page.wait_for_timeout(400)
        pk = ev("document.querySelector('.lvpick') ? document.querySelector('.lvpick').innerText : ''")
        check("+1" in pk and "46" not in pk, "West map level picker: %s" % pk.replace("\n", " | ")[:80])
        ev("__FF.p2.arcTestMenu()"); page.wait_for_timeout(400)
        menu = ev("[...document.querySelectorAll('.arcrow.p2row')].map(r => r.innerText.replace(/\\n/g, ' ')).join(' || ')")
        head = ev("document.querySelector('#overlay-root .card h2').textContent")
        btns = ev("[...document.querySelectorAll('.arclev[data-act=p2-arctest]')].map(b => b.textContent)")
        check("+1-+4" in menu and "+41-+44" in menu and "Bike Hill" in menu, "Arcade Test Part 2 rows: %s" % menu[:200])
        check(btns[0] == "Bike" and btns[1:] == ["+%d" % i for i in range(1, 45)], "Arcade Test Part 2 buttons: %s" % btns)
        check(head == "Levels 1-44 and +1-+44", "Arcade Test heading: %s" % head)
        page.locator('.arclev[data-act="p2-arctest"][data-stop="1"][data-level="1"]').first.click(force=True); page.wait_for_timeout(2500)
        t = ev("__FF.arc && __FF.arc.layout.title")
        check(t == "Level +1: Burning Harbor", "level title %s" % t)
        jpg(page, "level-hud-plus" + ("" if name == "ipad" else "-" + name))
        page.goto(BASE); page.wait_for_function("() => !!window.__FF && !!__FF.p2", timeout=15000); page.wait_for_timeout(800)
        ev("document.querySelectorAll('.tveil').forEach(v => v.remove()); __FF.setAnim(0)")
        ev(SETUP, [5, 1]); ev("__FF.p2.p2Enter(); __FF.p2.mapScreen()"); page.wait_for_timeout(500)
        mine = ev("(() => { const r = __FF.FFCloud.rowOf(__FF.Progress.cur, 'You'); return [r.outfit, r.done]; })()")
        check(mine[0].endswith("-w16") and mine[1] is True, "own row carries Part 2 won 16 (%s)" % mine)
        ev(BOARD); ev("void __FF.showBoard()"); page.wait_for_timeout(900)
        rows = ev(ROWS)
        m = {r[0]: r[1:] for r in rows}
        print("  rows", rows)
        check(m.get("Qa Pete", [None])[0] == "44" and m["Qa Pete"][1], "ruby recovered, no Part 2 level beaten: ruby + 44")
        check(m.get("Qa Reg", [None])[0] == "+1" and m["Qa Reg"][1] and m["Qa Reg"][2] == "r_steelers", "Part 2 +1 with ruby, outfit r_steelers kept")
        check(m.get("Qa Ruby", [None])[0] == "+15" and m["Qa Ruby"][1], "Part 2 +15 with ruby")
        check(m.get("Qa Bart", [None])[0] == "+44" and m["Qa Bart"][1], "Part 2 finished: ruby +44")
        check(m.get("Qa Rex", [None])[0] == "17" and not m["Qa Rex"][1], "Part 1 player unchanged: 17, no ruby")
        check(m.get("Qa Kid", [None])[0] == "32" and not m["Qa Kid"][1], "Part 1 player unchanged: 32, no ruby")
        check(m.get("Qa Old", [None])[0] == "44" and m["Qa Old"][1], "older row that beat Pete (no tag yet): ruby + 44")
        you = [r for r in rows if r[0].startswith("You")]
        check(you and you[0][1] == "+16" and you[0][2], "own guest row shows ruby +16 (%s)" % you)
        clip = ev("""[...document.querySelectorAll('.tscores .tsr:not(.empty) .wh')].map(e => [e.textContent.trim(), e.scrollWidth <= e.clientWidth + 1])""")
        check(all(c[1] for c in clip), "LEVEL WON cells not clipped %s" % clip)
        jpg(page, "scoreboard-ruby-plus" + ("" if name == "ipad" else "-" + name))
        check(not errs, "no console/page errors %s" % errs[:3])
        ctx.close()
    br.close()
print("FAILURES:", len(fails)); [print(" -", f) for f in fails]
sys.exit(1 if fails else 0)
