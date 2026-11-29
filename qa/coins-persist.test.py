# Playwright: collected arcade coins stay collected on retry, replay, and reload.
# Arcade Test keeps coins fresh. Teacher Reset clears them. Cave gold already taken opens the exit.
# python3 qa/coins-persist.test.py [base_url]
import sys, functools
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
def play_ready(page):
    ev(page, "(() => { const a = __FF.arc; if (!a) return; let n = 0; while (a.S.mode === 'ready' && n < 200) { a.steps(1); n++; } })()")

def boot(page):
    page.add_init_script("localStorage.setItem('ff.intro.v1', '1')")
    page.goto(BASE); page.wait_for_timeout(800)
    ev(page, "document.querySelectorAll('.tveil').forEach(v => v.remove())")
    ev(page, "__FF.setAnim(0); if (!__FF.Progress.cur) __FF.guest();")

def start_journey(page, eng, stop, level=1):
    ev(page, """(([e, s, lv]) => {
      __FF.reset(); __FF.guest();
      Object.assign(__FF.J, { op: 0, stop: s, level: lv, phase: "arcade", lives: 3, carry: 0, lastCarry: 0, done: false });
      __FF.Progress.save(); __FF.arcadeScreen();
    })""", [eng, stop, level])
    wait_for(page, "__FF.arc && __FF.arc.engine === '%s'" % eng, 4000)
    play_ready(page)

def coin_list_js():
    return """(() => {
      const a = __FF.arc;
      const list = a.coinList || (a.S && a.S.coinList) || a.gold || [];
      return { coins: a.S.coins, total: a.stats().coinsTotal, got: list.map((c, i) => c.got ? i : -1).filter(i => i >= 0), n: list.length, exit: a.exitOpen ? a.exitOpen() : null };
    })()"""

with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    ctx = br.new_context(viewport={"width": 1280, "height": 800})
    page = ctx.new_page(); boot(page)

    print("== Climb: collect, retry, reload")
    start_journey(page, "climb", 1, 1)
    t0 = ev(page, "__FF.Progress.cur.treasure || 0")
    ev(page, "__FF.arc.holdThrows(true); __FF.arc.clearBalls(); __FF.arc.teleport(216, 1); __FF.arc.steps(2)")
    st = ev(page, coin_list_js())
    taken = ev(page, "__FF.Progress.coinsTaken(1, 1)")
    check(st["coins"] == 1 and 0 in st["got"] and st["total"] == st["n"], "HUD 1/%d after collecting coin 0" % st["total"])
    check(taken == [0], "coin 0 saved on the guest record %s" % taken)
    check(ev(page, "__FF.Progress.cur.treasure") == t0 + 1, "treasure increases once")
    rec = ev(page, "JSON.parse(localStorage.getItem('ff.guest.v2')).coins")
    check(rec.get("1-1") == [0], "coins bag in localStorage: %s" % rec)

    # retry the same level (fresh engine, same save)
    ev(page, "__FF.arcadeScreen()")
    wait_for(page, "__FF.arc && __FF.arc.engine === 'climb'", 4000)
    play_ready(page)
    st = ev(page, coin_list_js())
    check(st["coins"] == 1 and 0 in st["got"], "replaying the level: coin 0 still collected, HUD %d/%d" % (st["coins"], st["total"]))
    check(ev(page, "!__FF.arc.S.coinList[0] || __FF.arc.S.coinList[0].got"), "collected coin is not waiting to be picked up again")
    t1 = ev(page, "__FF.Progress.cur.treasure")
    ev(page, "__FF.arc.teleport(216, 1); __FF.arc.steps(4)")
    check(ev(page, "__FF.Progress.cur.treasure") == t1, "touching an already-taken coin does not add treasure again")

    # lose a life and respawn in-place: still got
    ev(page, "__FF.arc.S.lives = 3; __FF.arc.rex.inv = 0")
    # just confirm applyCollected after a remake following death-to-math is covered by reload below

    # reload from localStorage
    ev(page, """(() => {
      __FF.Progress.cur = null; __FF.guest();
      Object.assign(__FF.J, { op: 0, stop: 1, level: 1, phase: "arcade", lives: 3, carry: 0, lastCarry: 0, done: false });
      __FF.arcadeScreen();
    })()""")
    wait_for(page, "__FF.arc && __FF.arc.engine === 'climb'", 4000)
    play_ready(page)
    st = ev(page, coin_list_js())
    check(st["coins"] == 1 and ev(page, "__FF.Progress.coinsTaken(1, 1)") == [0], "after reload, coin 0 is still collected")

    print("== Arcade Test keeps coins fresh")
    saved = ev(page, "__FF.Progress.coinsTaken(1, 1)")
    ev(page, "__FF.arcTest('climb')")
    wait_for(page, "__FF.arc && __FF.arc.engine === 'climb'", 4000)
    play_ready(page)
    st = ev(page, coin_list_js())
    check(st["coins"] == 0 and st["got"] == [], "Arcade Test starts with every coin in place")
    ev(page, "__FF.arc.holdThrows(true); __FF.arc.clearBalls(); __FF.arc.teleport(216, 1); __FF.arc.steps(2)")
    check(ev(page, "__FF.arc.S.coins") == 1, "Arcade Test can still collect coins")
    check(ev(page, "__FF.Progress.coinsTaken(1, 1)") == saved, "Arcade Test does not write collected coins to the guest save")
    check(ev(page, "__FF.Progress.cur.treasure") == t1, "Arcade Test does not change the treasure total")

    print("== Teacher Reset clears coins")
    ev(page, "__FF.reset()")
    check(ev(page, "JSON.stringify((__FF.Progress.cur.coins || {}))") in ("{}",), "Reset all progress clears the coins bag")
    ev(page, """(() => {
      Object.assign(__FF.J, { op: 0, stop: 1, level: 1, phase: "arcade", lives: 3, carry: 0, lastCarry: 0, done: false });
      __FF.Progress.save(); __FF.arcadeScreen();
    })()""")
    wait_for(page, "__FF.arc && __FF.arc.engine === 'climb'", 4000)
    play_ready(page)
    st = ev(page, coin_list_js())
    check(st["coins"] == 0 and st["got"] == [], "after Reset, the Climb coins are fresh")

    print("== Cave: already-collected gold counts toward the exit")
    start_journey(page, "cave", 4, 1)
    n = ev(page, "__FF.arc.gold.length")
    ev(page, """(() => {
      const n = __FF.arc.gold.length;
      for (let i = 0; i < n; i++) __FF.Progress.markCoin(4, 1, i);
    })()""")
    ev(page, "__FF.arcadeScreen()")
    wait_for(page, "__FF.arc && __FF.arc.engine === 'cave'", 4000)
    play_ready(page)
    st = ev(page, coin_list_js())
    check(st["coins"] == n and st["got"] == list(range(n)) and st["exit"] is True,
          "all %d gold already taken: HUD %d/%d and exit open" % (n, st["coins"], st["total"]))
    # a leftover gold still needed should not open the exit
    ev(page, "__FF.reset(); __FF.guest();")
    ev(page, """(() => {
      Object.assign(__FF.J, { op: 0, stop: 4, level: 1, phase: "arcade", lives: 3, carry: 0, lastCarry: 0, done: false });
      __FF.Progress.markCoin(4, 1, 0);
      __FF.Progress.save(); __FF.arcadeScreen();
    })()""")
    wait_for(page, "__FF.arc && __FF.arc.engine === 'cave'", 4000)
    play_ready(page)
    st = ev(page, coin_list_js())
    check(st["coins"] == 1 and 0 in st["got"] and st["exit"] is False,
          "one gold already taken: HUD 1/%d, exit still closed" % st["total"])

    print("== Runner + Crossing persistence too")
    start_journey(page, "runner", 3, 1)
    ev(page, "(__FF.arc.holdHazards(true), __FF.arc.clearBarrels())")
    ev(page, """(() => {
      const c = __FF.arc.coinList[0];
      __FF.arc.teleport(c.scr, c.x); __FF.arc.rex.y = c.y + 8; __FF.arc.rex.state = "air"; __FF.arc.steps(2);
    })()""")
    check(ev(page, "__FF.Progress.coinsTaken(3, 1).indexOf(0) >= 0"), "Runner coin 0 saved")
    ev(page, "__FF.arcadeScreen()")
    wait_for(page, "__FF.arc && __FF.arc.engine === 'runner'", 4000)
    play_ready(page)
    check(ev(page, "__FF.arc.coinList[0].got && __FF.arc.S.coins >= 1"), "Runner coin 0 still gone on replay")

    start_journey(page, "crossing", 2, 1)
    ev(page, "(__FF.arc.holdTraffic(true), __FF.arc.setTime(60))")
    ev(page, """(() => {
      const c = __FF.arc.coinList[0];
      const x = __FF.arc.coinPos(0);
      // standing coins have a row + x; hop-free collect when rex is on that row
      const col = Math.round((x - 8) / __FF.arc.T);
      __FF.arc.teleport(col, c.row); __FF.arc.steps(2);
    })()""")
    check(ev(page, "__FF.Progress.coinsTaken(2, 1).indexOf(0) >= 0 && __FF.arc.coinList[0].got"), "Crossing coin 0 saved")
    ev(page, "__FF.arcadeScreen()")
    wait_for(page, "__FF.arc && __FF.arc.engine === 'crossing'", 4000)
    play_ready(page)
    check(ev(page, "__FF.arc.coinList[0].got && __FF.arc.S.coins >= 1"), "Crossing coin 0 still gone on replay")

    ctx.close(); br.close()
print("\n%d failures" % len(fails)); sys.exit(1 if fails else 0)
