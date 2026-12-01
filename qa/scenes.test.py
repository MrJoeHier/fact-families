# Landmark backdrops behind the math minute + the story map: python3 qa/scenes.test.py [base_url]   screenshots -> $OUT
# Each stop 1-10 and the duel (11) gets its own scene; the fact board stays opaque and every text keeps its contrast
# (board text >= 3:1 for the huge digits, pill text >= 4.5:1); desktop, iPad landscape and portrait (touch).
# Map: old torn parchment with a compass rose; inked ship (Jolly Rogers, BLACK FACTOR), reef, Skull Island, Skull Rock, mountain and lagoon art; 11 stops in story order; labels never overlap each other.
import sys, os, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18601/"
OUT = os.environ.get("OUT", "/tmp/ffqa/")
fails = []
def check(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
NAMES = ["port", "deck", "hold", "storm", "reef", "jungle", "cliffs", "crystal", "mountain", "lagoon", "rowboat"]
CONTRAST = r"""() => {
  const lum = c => { const m = c.match(/[\d.]+/g).map(Number); const v = m.slice(0, 3).map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return [0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2], m[3] == null ? 1 : m[3]]; };
  const ratio = (a, b) => { const x = lum(a)[0], y = lum(b)[0]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const BOARD_LIGHT = 'rgb(52,70,58)';   // lightest stop of the board gradient (#34463a)
  const eq = document.getElementById('eq'), cs = getComputedStyle(eq), out = { board: getComputedStyle(document.getElementById('plaque')).backgroundImage.includes('radial-gradient') };
  out.digits = ['m0', 'm1', 'm2'].map(k => { const o = eq.className; eq.className = k; const c = getComputedStyle(eq).color; eq.className = o; return +ratio(c, BOARD_LIGHT).toFixed(2); });
  const bl = eq.querySelector('.blank'); out.entry = bl ? +ratio(getComputedStyle(bl).color, BOARD_LIGHT).toFixed(2) : null;
  const pill = el => { const s = getComputedStyle(el); return { bgA: lum(s.backgroundColor)[1], r: +ratio(s.color, s.backgroundColor).toFixed(2) }; };
  out.conq = pill(document.getElementById('conq')); out.pips = pill(document.getElementById('pips'));
  const msg = document.getElementById('msg'), o = [msg.className, msg.textContent]; out.msg = {};
  ['', 'good', 'bad', 'quick'].forEach(k => { msg.className = k; msg.textContent = 'Quick! 0.8 s'; out.msg[k || 'plain'] = pill(msg); }); msg.className = o[0]; msg.textContent = o[1];
  return out; }"""
with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    for size, w, h, touch in (("desktop", 1280, 800, False), ("ipad-landscape", 1180, 820, True), ("ipad-portrait", 820, 1180, True)):
        print("==", size)
        ctx = br.new_context(viewport={"width": w, "height": h}, has_touch=touch, device_scale_factor=1)
        page = ctx.new_page(); page.add_init_script("localStorage.setItem('ff.intro.v1', '1')"); errs = []
        page.on("pageerror", lambda e: errs.append(str(e)))
        page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        page.goto(BASE); page.wait_for_timeout(1200); ev = page.evaluate
        ev("__FF.reset(); __FF.guest(); __FF.setAnim(0)")
        seen = []
        for stop in range(1, 12):
            if stop == 11:
                ev("() => { Object.assign(__FF.J, { op: 0, stop: 11, level: 1, phase: 'math', lives: 0, carry: 0, lastCarry: 0, done: false }); __FF.Progress.save(); __FF.mapScreen(); }"); page.wait_for_timeout(300)
            else:
                ev("(s) => __FF.jump(0, s)", stop); page.wait_for_timeout(300)
            page.locator('[data-act="stop"]').first.click(); page.wait_for_timeout(300)
            if touch: page.locator("text=Go!").tap()
            else: page.locator("text=Go!").click()
            page.wait_for_timeout(350)
            sc = ev("(() => { const c = document.getElementById('scenecv'), r = c && c.getBoundingClientRect(), wk = document.getElementById('work').getBoundingClientRect(); return c && { name: c.dataset.scene, w: c.width, h: c.height, cover: Math.abs(r.width - wk.width) < 2 && Math.abs(r.height - wk.height) < 2, under: +getComputedStyle(c).zIndex < +getComputedStyle(document.getElementById('stage')).zIndex }; })()")
            seen.append(sc and sc["name"])
            check(sc and sc["name"] == NAMES[stop - 1] and sc["cover"] and sc["under"], "%s stop %d: '%s' backdrop fills the work area behind the board (%s)" % (size, stop, NAMES[stop - 1], sc))
            # a first digit typed so the answer blank shows its color too
            ev("() => { const c = __FF.G.cur; if (c) { c.entry = String(__FF.cur().answer).slice(0, 1); } }"); page.keyboard.press("Backspace"); page.keyboard.type(str(ev("__FF.cur().answer"))[:1]); page.wait_for_timeout(80)
            r = ev(CONTRAST)
            ok = r["board"] and min(r["digits"]) >= 3 and (r["entry"] is None or r["entry"] >= 4.5) and r["conq"]["bgA"] >= 0.9 and r["conq"]["r"] >= 4.5 and r["pips"]["bgA"] >= 0.9 and all(v["bgA"] >= 0.9 and v["r"] >= 4.5 for v in r["msg"].values())
            if stop in (1, 3, 8) or not ok: check(ok, "%s stop %d contrast: board opaque, digits %s (white/yellow/orange vs lightest board), entry %s, pills %s / %s / msg %s" % (size, stop, r["digits"], r["entry"], r["conq"], r["pips"], r["msg"]))
            page.screenshot(path=OUT + "scene-%s-%02d-%s.png" % (size, stop, NAMES[stop - 1]))
            page.keyboard.press("Escape"); page.wait_for_timeout(150)
            q = page.locator("text=Quit to map")
            if q.count(): q.first.click(); page.wait_for_timeout(250)
        check(seen == NAMES, "%s: 11 different scenes in story order" % size)
        # the duel itself sits on the rowboat scene
        ev("() => { Object.assign(__FF.J, { op: 0, stop: 11, level: 1, phase: 'arcade', lives: 3, carry: 0, lastCarry: 0, done: false }); __FF.Progress.save(); __FF.duelScreen(); }"); page.wait_for_timeout(2600)
        check(ev("document.getElementById('scenecv').dataset.scene") == "rowboat", "%s: the Rowboat Duel plays over the sunset rowboat scene" % size)
        page.screenshot(path=OUT + "scene-%s-11-duel.png" % size)
        # map
        ev("__FF.mapScreen()"); ev("(s) => __FF.jump(0, s)", 6); page.wait_for_timeout(2600)
        m = ev("""() => { const svg = document.querySelector('.mapsvg'), vb = svg.viewBox.baseVal;
          const lab = [...svg.querySelectorAll('.stop .slbl')].map(t => t.getBoundingClientRect()), over = [];
          for (let i = 0; i < lab.length; i++) for (let j = i + 1; j < lab.length; j++) { const a = lab[i], b = lab[j]; if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) over.push([i + 1, j + 1]); }
          const stops = [...svg.querySelectorAll('.stop')].map(g => g.getBoundingClientRect()), sv = svg.getBoundingClientRect();
          const inside = stops.every(r => r.left >= sv.left - 1 && r.right <= sv.right + 1 && r.top >= sv.top - 1 && r.bottom <= sv.bottom + 1);
          return { n: stops.length, over, inside, ship: !!svg.querySelector('.mship'), skull: !!svg.querySelector('.mskull'), lagoon: svg.querySelectorAll('ellipse').length >= 4, houses: svg.innerHTML.split('#b8432f').length - 1, names: svg.textContent,
            torn: !!svg.querySelector('#parch path') && svg.querySelector('#parch path').getAttribute('d').split('L').length > 80, compass: !!svg.querySelector('.mcompass'),
            jolly: svg.querySelectorAll('.mship .mjolly').length, hull: svg.querySelector('.mship').textContent.includes('BLACK FACTOR'), serpent: !!svg.querySelector('.mserpent'),
            tap: [...svg.querySelectorAll('.stop')].every(g => { const r = g.getBoundingClientRect(); return r.width >= 44 && r.height >= 44; }) }; }""")
        check(m["n"] == 11 and not m["over"] and m["inside"], "%s map: 11 stops inside the map, no two labels overlap (%s)" % (size, m["over"]))
        check(m["ship"] and m["skull"] and m["lagoon"] and m["houses"] >= 5, "%s map art: Port Town houses, the Black Factor, Skull Rock, Shark Lagoon" % size)
        check(m["torn"] and m["compass"] and m["serpent"], "%s map: torn parchment edge, compass rose, inked sea serpent" % size)
        check(m["jolly"] >= 2 and m["hull"], "%s map: the Black Factor flies %d Jolly Rogers, BLACK FACTOR on the hull" % (size, m["jolly"]))
        check(m["tap"], "%s map: every stop is still a big tap target (>= 44 px)" % size)
        page.screenshot(path=OUT + "map-story-%s.png" % size)
        check(not errs, "%s: no page/console errors %s" % (size, errs[:3]))
        ctx.close()
    br.close()
print("\nFAILED: %d" % len(fails) if fails else "\nALL OK"); sys.exit(1 if fails else 0)
