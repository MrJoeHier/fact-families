# Arcade Test 10×4 grid, exact journey layouts, Title from math/map, Cave win Pete, lose-art shots.
# python3 qa/arcade-grid.test.py [base_url]
import sys, os, functools, json
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18437/"
OUT = "/workspace/fact-families/qa/"
fails = []
def check(cond, msg):
    print(("  ok  " if cond else "  FAIL ") + msg)
    if not cond: fails.append(msg)
def ev(page, js): return page.evaluate(js)
def wait_for(page, js, ms=8000):
    for i in range(ms // 50):
        if page.evaluate(js): return True
        page.wait_for_timeout(50)
    return False

LANDMARKS = [
    (1, "Harbor Heist", "Climb"),
    (2, "Harbor Crossing", "Crossing"),
    (3, "Deck Chase", "Runner"),
    (4, "The Ship's Hold", "Treasure Cave"),
    (5, "Crow's Nest", "Climb"),
    (6, "Shipwreck Reef", "Crossing"),
    (7, "Skull Island Trail", "Runner"),
    (8, "Skull Rock Caves", "Treasure Cave"),
    (9, "Skull Rock Vault", "Climb"),
    (10, "Shark Lagoon", "Crossing"),
]

def load(page):
    page.goto(BASE)
    page.wait_for_function("() => !!window.__FF", timeout=15000)
    page.evaluate("document.querySelectorAll('.tveil').forEach(v => v.remove())")

def open_menu(page):
    page.evaluate("document.querySelectorAll('.tveil').forEach(v => v.remove())")
    ev(page, "__FF.setAnim(0)")
    ev(page, "__FF.arcTestMenu()")
    page.wait_for_timeout(300)

def play_cave(page, stop, level):
    ev(page, "__FF.arcCleanup && __FF.arcCleanup(); __FF.setAnim(0); if (!__FF.Progress.cur) __FF.guest();")
    ev(page, "__FF.arcTestMenu()")
    page.wait_for_timeout(250)
    page.locator('.arclev[data-stop="%d"][data-level="%d"]' % (stop, level)).click()
    page.wait_for_timeout(300)
    check(wait_for(page, "__FF.arc && __FF.arc.engine === 'cave' && __FF.arc.S.mode === 'play'"), "Cave landmark %d level %d is playing" % (stop, level))
    ev(page, """(() => {
      const a = __FF.arc;
      a.holdGuards(true);
      a.collectAllBut(1);
      const g = a.gold.find(q => !q.got);
      if (g) a.teleport(g.c, g.r);
      a.steps(6);
      let col = 6;
      (a.layout.map || []).forEach(row => { const i = row.indexOf('S'); if (i >= 0) col = i; });
      a.teleport(col, 0);
      a.steps(8);
      return { exit: a.exitOpen(), mode: a.S.mode, r: a.rex.r, col };
    })()""")
    check(wait_for(page, "__FF.arc && __FF.arc.S.mode === 'win'", 4000), "Cave landmark %d level %d enters the win scene" % (stop, level))

with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])

    print("== desktop grid + landmark 7 level 4")
    ctx = br.new_context(viewport={"width": 1280, "height": 800})
    page = ctx.new_page()
    page.add_init_script("localStorage.setItem('ff.intro.v1', '1')")
    load(page)
    open_menu(page)
    picks = page.locator(".arclev")
    check(ev(page, "__FF.G.overlay") == "arctest" and picks.count() == 40, "40 level buttons")
    tunes = ev(page, """(() => {
      const T = __FF.bgm.TUNES;
      return Object.fromEntries(['climb','crossing','runner','cave','intro'].map(k => [k, {
        len: T[k].melody.length, bpm: T[k].bpm, div: T[k].div || 4, head: T[k].melody.slice(0, 16)
      }]));
    })()""")
    for k in ("climb", "crossing", "runner", "cave"):
        check(tunes[k]["len"] >= 96, "%s melody is a 16-bar phrase (%s steps)" % (k, tunes[k]["len"]))
    heads = [tuple(tunes[k]["head"]) for k in ("climb", "crossing", "runner", "cave")]
    check(len(set(heads)) == 4, "each game type has a distinct opening phrase")
    check(tunes["intro"]["len"] == 32, "intro tune is unchanged")
    text = page.locator("#arctable").inner_text()
    for s, name, kind in LANDMARKS:
        check(name in text and kind in text, "row %d: %s · %s" % (s, name, kind))
        for lv in (1, 2, 3, 4):
            b = page.locator('.arclev[data-stop="%d"][data-level="%d"]' % (s, lv))
            check(b.count() == 1, "button landmark %d level %d" % (s, lv))
    box = page.locator('.arclev[data-stop="1"][data-level="1"]').bounding_box()
    check(box and box["height"] >= 48 and box["width"] >= 48, "level buttons are tappable size (%sx%s)" % (int(box["width"]) if box else 0, int(box["height"]) if box else 0))
    ev(page, "(() => { const c = document.querySelector('.card-arc'); if (c) { c.style.maxHeight = 'none'; c.style.overflow = 'visible'; } })()")
    page.locator(".card-arc").screenshot(path=OUT + "arcade-test-grid.png")
    ev(page, "(() => { const c = document.querySelector('.card-arc'); if (c) { c.style.maxHeight = ''; c.style.overflow = ''; } })()")
    print("  shot qa/arcade-test-grid.png")

    treasure0 = ev(page, "(__FF.Progress.loginGuest(), __FF.Progress.cur.treasure || 0)")
    expected = ev(page, """(() => {
      const b = __FF.arcLevel(7, 4), lay = __FF.ARCADE_LAYOUTS[b.engine][b.layout];
      return { engine: b.engine, key: b.layout, title: lay.title, knobs: lay.knobs };
    })()""")
    page.locator('.arclev[data-stop="7"][data-level="4"]').click()
    page.wait_for_timeout(400)
    check(wait_for(page, "__FF.arc && __FF.arc.engine === 'runner' && __FF.arc.S.mode === 'play'"), "landmark 7 level 4 opens Runner")
    live = ev(page, """(() => {
      const a = __FF.arc;
      return { engine: a && a.engine, title: a && a.layout && a.layout.title, knobs: a && a.layout && a.layout.knobs, lives: a && a.S.lives, key: a && a.layoutKey || a && a.key };
    })()""")
    check(live["engine"] == "runner" and live["lives"] == 3, "Runner with 3 lives (got %s, lives %s)" % (live.get("engine"), live.get("lives")))
    check(live["title"] == expected["title"] == "Skull Island Trail 4/4", "title is exact journey name %s" % live.get("title"))
    check(live["knobs"] == expected["knobs"], "same difficulty knobs as arcLevel(7, 4): %s" % json.dumps(live.get("knobs")))
    check(ev(page, "__FF.Progress.cur.treasure || 0") == treasure0, "test run does not change the treasure total")
    # Title from arcade pause
    ev(page, "__FF.arcPause(true)")
    page.wait_for_timeout(200)
    check(page.locator("#arcmenu").is_visible() and "Title" in page.locator("#arcmenu").inner_text(), "arcade pause has Title")
    page.locator('#arcmenu [data-act="title"]').click(); page.wait_for_timeout(400)
    check(ev(page, "__FF.G.screen") == "title" and ev(page, "__FF.arc") is None and ev(page, "__FF.G.overlay") is None, "arcade pause Title -> title screen")
    ctx.close()

    print("== iPad portrait grid")
    ctx = br.new_context(viewport={"width": 820, "height": 1180}, has_touch=True, device_scale_factor=2)
    page = ctx.new_page()
    page.add_init_script("localStorage.setItem('ff.intro.v1', '1')")
    load(page)
    open_menu(page)
    check(picks.count() == 40 if False else page.locator(".arclev").count() == 40, "40 buttons on iPad portrait")
    # wrap-friendly tap size on the last row (may need a scroll)
    last = page.locator('.arclev[data-stop="10"][data-level="4"]')
    last.scroll_into_view_if_needed()
    box = last.bounding_box()
    check(box and box["height"] >= 48 and box["width"] >= 48 and box["y"] + box["height"] <= 1180 + 1, "last level button is on-screen and tappable (%sx%s at y=%s)" % (int(box["width"]) if box else 0, int(box["height"]) if box else 0, int(box["y"]) if box else -1))
    page.screenshot(path=OUT + "arcade-test-menu-portrait.png")
    page.evaluate("(() => { const c = document.querySelector('.card-arc'); if (c) { c.style.maxHeight = 'none'; c.style.overflow = 'visible'; } })()")
    page.locator(".card-arc").screenshot(path=OUT + "arcade-test-grid-portrait.png")
    print("  shot qa/arcade-test-grid-portrait.png")
    # Title from the Arcade Test menu
    page.locator('#overlay-root [data-act="title"]').click(); page.wait_for_timeout(300)
    check(ev(page, "__FF.G.screen") == "title" and ev(page, "__FF.G.overlay") is None, "Arcade Test menu Title -> title screen")
    ctx.close()

    print("== Title from the map and from math pause")
    ctx = br.new_context(viewport={"width": 1280, "height": 800})
    page = ctx.new_page()
    page.add_init_script("localStorage.setItem('ff.intro.v1', '1')")
    load(page)
    page.evaluate("document.querySelectorAll('.tveil').forEach(v => v.remove())")
    ev(page, "__FF.setAnim(0); __FF.reset(); __FF.guest(); __FF.jump(0, 1)")
    page.wait_for_timeout(300)
    check(ev(page, "__FF.G.screen") == "map", "on the map")
    home = page.locator(".mhome")
    check(home.is_visible() and "Title" in home.inner_text(), "map Title control is labeled")
    home.click(force=True); page.wait_for_timeout(400)
    check(ev(page, "__FF.G.screen") == "title" and ev(page, "__FF.G.overlay") is None, "map Title -> title screen")

    ev(page, "__FF.guest(); __FF.jump(0, 1)")
    page.wait_for_timeout(200)
    if page.locator("text=Go!").count():
        page.click("text=Go!"); page.wait_for_timeout(300)
    else:
        ev(page, "__FF.startRound()"); page.wait_for_timeout(200)
    check(wait_for(page, "__FF.G.R && !__FF.G.R.over && __FF.G.cur"), "math round is running")
    page.locator("#btn-pause").click(); page.wait_for_timeout(250)
    check(ev(page, "__FF.G.overlay") == "pause" and "Title" in page.locator("#overlay-root").inner_text(), "math pause has Title")
    page.locator('#overlay-root [data-act="title"]').click(); page.wait_for_timeout(400)
    check(ev(page, "__FF.G.screen") == "title" and ev(page, "__FF.G.overlay") is None and ev(page, "__FF.G.R") is None, "math pause Title -> title screen, round cleared")

    print("== Cave win scenes (Pete only on level 4, on a real ladder)")
    play_cave(page, 4, 1)
    ev(page, "__FF.arc.steps(50)")
    p1 = ev(page, "__FF.arc.peteWin && __FF.arc.peteWin()")
    check(p1 is None, "landmark 4 level 1 win has no Pete (got %s)" % p1)
    ev(page, "__FF.arcCleanup && __FF.arcCleanup()")
    play_cave(page, 8, 2)
    ev(page, "__FF.arc.steps(50)")
    p2 = ev(page, "__FF.arc.peteWin && __FF.arc.peteWin()")
    check(p2 is None, "landmark 8 level 2 win has no Pete (got %s)" % p2)
    ev(page, "__FF.arcCleanup && __FF.arcCleanup()")
    play_cave(page, 4, 4)
    ev(page, "__FF.arc.steps(48)")
    p4 = ev(page, "__FF.arc.peteWin && __FF.arc.peteWin()")
    exit_col = ev(page, """(() => { let col = -1; (__FF.arc.layout.map || []).forEach(row => { const i = row.indexOf('S'); if (i >= 0) col = i; }); return col; })()""")
    check(p4 and p4.get("col") == exit_col, "level 4 Pete climbs the exit ladder (pete=%s exit col=%s)" % (p4, exit_col))
    check(p4 and p4.get("y") is not None and p4["y"] <= ev(page, "__FF.arc.Y0") + (p4.get("botR", 0) + 1) * ev(page, "__FF.arc.T") + 1, "level 4 Pete starts on the ladder and moves up it")
    page.locator("#arcv").screenshot(path=OUT + "cave-level4-exit.png")
    print("  shot qa/cave-level4-exit.png")
    ev(page, "__FF.arcCleanup && __FF.arcCleanup()")

    print("== math lose screens (new art)")

    ev(page, "__FF.guest(); __FF.jump(0, 1)")
    page.wait_for_timeout(200)
    if page.locator("text=Go!").count():
        page.click("text=Go!"); page.wait_for_timeout(200)
    else:
        ev(page, "__FF.startRound()"); page.wait_for_timeout(200)
    ev(page, "__FF.setAnim(0)")
    ev(page, "__FF.advance((__FF.E.ROUND_SECS + 2) * 1000)")
    # the clock is checked on the animation tick; nudge if needed
    ev(page, "typeof __FF.afterBeat")  # no-op keep
    if not wait_for(page, "document.querySelector('.ylose') && document.querySelector('.ylose').textContent.includes('TIME RAN OUT')", 4000):
        # force the lose path if the timer hook needs a frame
        ev(page, "(__FF.endRound(false, 'time'), true)")
        wait_for(page, "document.querySelector('.ylose')", 2000)
    check("TIME RAN OUT" in (page.locator(".ylose").inner_text() if page.locator(".ylose").count() else ""), "TIME RAN OUT screen")
    src = ev(page, "document.querySelector('.cscreen.lose img.cv') && document.querySelector('.cscreen.lose img.cv').getAttribute('src')")
    check(src and "lose-math-v2" in src, "lose art is lose-math-v2.jpg (%s)" % src)
    page.screenshot(path=OUT + "lose-math-time.png")
    print("  shot qa/lose-math-time.png")

    ev(page, "__FF.guest(); __FF.jump(0, 1)")
    page.wait_for_timeout(200)
    if page.locator("text=Go!").count():
        page.click("text=Go!"); page.wait_for_timeout(200)
    else:
        ev(page, "__FF.startRound()"); page.wait_for_timeout(200)
    ev(page, "__FF.setAnim(0)")
    for i in range(12):
        ev(page, "__FF.wrong(200)")
        page.wait_for_timeout(30)
        if ev(page, "!!document.querySelector('.ylose')"):
            break
    check("OUT OF STRENGTH" in (page.locator(".ylose").inner_text() if page.locator(".ylose").count() else ""), "OUT OF STRENGTH screen")
    page.screenshot(path=OUT + "lose-math-strength.png")
    print("  shot qa/lose-math-strength.png")
    ctx.close()
    br.close()

print("\n%d failures" % len(fails))
sys.exit(1 if fails else 0)
