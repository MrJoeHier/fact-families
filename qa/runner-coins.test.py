# Playwright: Runner coins take a jump (or a rope swing); none are collectable by running the deck.
# python3 qa/runner-coins.test.py [base_url]
import sys, os, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18437/"
fails = []
def check(cond, msg):
    print(("  ok  " if cond else "  FAIL ") + msg)
    if not cond: fails.append(msg)
def ev(page, js, arg=None):
    return page.evaluate(js, arg) if arg is not None else page.evaluate(js)
def wait_for(page, js, ms=8000):
    for _ in range(ms // 50):
        if ev(page, js): return True
        page.wait_for_timeout(50)
    return False

def boot(page):
    page.add_init_script("localStorage.setItem('ff.intro.v1', '1')")
    page.goto(BASE); page.wait_for_timeout(800)
    ev(page, "document.querySelectorAll('.tveil').forEach(v => v.remove())")
    ev(page, "__FF.setAnim(0)")
    if ev(page, "!__FF.Progress.cur"): ev(page, "__FF.guest()")

def play_ready(page):
    ev(page, "(() => { const a = __FF.arc; if (!a) return; let n = 0; while (a.S.mode === 'ready' && n < 400) { a.steps(1); n++; } })()")
    check(ev(page, "__FF.arc && __FF.arc.S.mode === 'play'"), "READY -> play")

def start_test_runner(page):
    ev(page, "__FF.guest(); __FF.arcTest('runner')")
    wait_for(page, "__FF.arc && __FF.arc.engine === 'runner'", 4000)
    play_ready(page)
    ev(page, "(__FF.arc.holdHazards(true), __FF.arc.clearBarrels(), __FF.arc.setTime(120), true)")

def start_journey_runner(page, stop, level):
    ev(page, """(([s, lv]) => {
      __FF.reset(); __FF.guest();
      Object.assign(__FF.J, { op: 0, stop: s, level: lv, phase: "arcade", lives: 3, carry: 0, lastCarry: 0, done: false });
      __FF.Progress.save(); __FF.arcadeScreen();
    })""", [stop, level])
    wait_for(page, "__FF.arc && __FF.arc.engine === 'runner'", 4000)
    play_ready(page)
    ev(page, "(__FF.arc.holdHazards(true), __FF.arc.clearBarrels(), __FF.arc.setTime(120), true)")

WALK = """(() => {
  const a = __FF.arc, lay = a.layout, DECK = a.DECK;
  a.holdHazards(true); a.clearBarrels();
  a.coinList.forEach(c => { c.got = false; }); a.S.coins = 0;
  const overHole = (sc, x) => (sc.holes || []).some(h => x > h.x1 && x < h.x2);
  for (let s = 0; s < lay.screens.length; s++) {
    const sc = lay.screens[s];
    const capX = sc.captain && sc.captain.x;
    for (let x = 8; x <= 220; x += 2) {
      if (overHole(sc, x)) continue;
      if (capX && x >= capX - 20) break;   // don't walk into Pete — that wins the level
      a.teleport(s, x); a.rex.y = DECK; a.rex.state = "ground"; a.rex.vy = 0; a.steps(1);
    }
    (sc.crates || []).forEach(k => {
      if (overHole(sc, k.x + k.w / 2)) return;
      a.teleport(s, k.x + k.w / 2); a.rex.y = DECK - k.h; a.rex.state = "ground"; a.rex.vy = 0; a.steps(2);
    });
  }
  return a.coinList.filter(c => c.got).map(c => ({ scr: c.scr, x: c.x, y: c.y }));
})()"""

REACH = """(() => {
  const a = __FF.arc, lay = a.layout, DECK = a.DECK, missed = [];
  a.holdHazards(true); a.clearBarrels(); a.S.lives = 99;
  if (a.S.mode === "win" || a.S.mode === "over" || a.S.mode === "dying") a.S.mode = "play";
  a.coinList.forEach(c => { c.got = false; }); a.S.coins = 0;
  const overHole = (sc, x) => (sc.holes || []).some(h => x > h.x1 && x < h.x2);
  a.coinList.forEach((c, i) => {
    a.coinList.forEach(q => { q.got = false; }); a.S.coins = 0;
    if (a.S.mode !== "play") a.S.mode = "play";
    const sc = lay.screens[c.scr];
    const rope = (sc.ropes || [])[0];
    const useRope = rope && Math.abs(c.x - 70) < 20;   // the mid-gap swing coin
    if (useRope) {
      a.teleport(c.scr, 40);
      a.hangOn(0);
      for (let n = 0; n < (rope.period || 170) + 4 && !c.got; n++) a.steps(1);
    }
    if (!c.got) {
      // jump from solid ground beside the coin (or from the hole edge, running toward it)
      let x0 = c.x;
      if (overHole(sc, c.x)) {
        const h = (sc.holes || []).find(hh => c.x > hh.x1 && c.x < hh.x2);
        x0 = h.x1 - 4;
        a.teleport(c.scr, x0); a.rex.y = DECK; a.rex.state = "ground"; a.rex.vy = 0;
        a.input.right = true; a.pressJump();
        for (let n = 0; n < 40 && !c.got; n++) a.steps(1);
        a.input.right = false;
      } else {
        a.teleport(c.scr, x0); a.rex.y = DECK; a.rex.state = "ground"; a.rex.vy = 0;
        a.pressJump();
        for (let n = 0; n < 40 && !c.got; n++) a.steps(1);
      }
    }
    if (!c.got) missed.push({ i, scr: c.scr, x: c.x, y: c.y });
  });
  return missed;
})()"""

with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    ctx = br.new_context(viewport={"width": 1280, "height": 800})
    page = ctx.new_page(); boot(page)
    print("== Arcade Test Deck Chase")
    start_test_runner(page)
    walked = ev(page, WALK)
    check(walked == [], "walking the deck and standing on crates collects no coins " + str(walked))
    missed = ev(page, REACH)
    check(missed == [], "every coin is reachable with a jump or a rope swing " + str(missed))
    n = ev(page, "__FF.arc.coinList.length")
    check(n >= 6, "level has several coins (%d)" % n)

    for stop, level in [(2, 1), (2, 2), (2, 3), (2, 4)]:   # Skull Island (6) and Danger Mountain (9) coins are checked by a search bot in landmarks.test.py
        print("== journey landmark %d level %d" % (stop, level))
        start_journey_runner(page, stop, level)
        walked = ev(page, WALK)
        check(walked == [], "landmark %d level %d: running collects none %s" % (stop, level, walked))
        missed = ev(page, REACH)
        check(missed == [], "landmark %d level %d: each coin reachable %s" % (stop, level, missed))
    ctx.close(); br.close()
print("\n%d failures" % len(fails)); sys.exit(1 if fails else 0)
