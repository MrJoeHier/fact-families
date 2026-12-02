# Replay QA (Joe-approved 2026-12-02): python3 qa/replay.test.py [base_url]   screenshots -> $OUT
# Tap a passed landmark on the map -> its math minute (full points) -> its 4 arcade levels (re-pass = 10% of level points: 20/40/60/80, first-time stays once-only,
# missed coins pay 150 once, collected coins stay collected). The real journey (stop/level/phase/lives/carry) never changes; lives do not carry in or out.
import sys, os, json, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8830/"
OUT = os.environ.get("OUT", "/tmp/ffqa/"); os.makedirs(OUT, exist_ok=True)
fails = []
def check(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
def wait_for(pg, js, ms=8000):
    for _ in range(ms // 50):
        if pg.evaluate(js): return True
        pg.wait_for_timeout(50)
    return False
CAL = "__FF.arc.holdTraffic(true)"
COIN = "(() => { const a = __FF.arc, c = a.coinList.find(q => q.lane == null && !q.got); if (c) a.teleportX(c.x, c.row); })()"
WIN = "(() => { const a = __FF.arc, l = a.laneAt(1); for (let c = 1; c < 13; c++) { const x = c * 16 + 8; if (a.groundOk(0, x) !== 'ok') continue; if (l.type === 'water' ? (a.platformAt(1, x) && !a.platformAt(1, x).head) : (a.hazardAt(1, x) == null)) { a.teleport(c, 1); a.input.up = true; return c; } } })()"
SETUP = """(() => { __FF.reset(); __FF.guest(); __FF.setAnim(0); const R = __FF.Progress.cur; delete R.journey.tp;
  Object.assign(R.journey, { op: 0, stop: 5, level: 2, phase: 'arcade', lives: 2, carry: 0, lastCarry: 0, done: false });
  R.points = { total: 5000, paid: { 'lv:1-1': 1, 'lv:1-2': 1, 'lv:1-3': 1 } };   // L4 of landmark 1 was never paid
  R.coins = { '1-1': [0] }; R.treasure = 7; __FF.Progress.save(); __FF.mapScreen(); })()"""
def snap(pg): return pg.evaluate("JSON.stringify(__FF.Progress.cur.journey)")
def pts(pg): return pg.evaluate("__FF.points")
with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    ctx = br.new_context(viewport={"width": 1280, "height": 800}); pg = ctx.new_page(); errs = []
    pg.add_init_script("localStorage.setItem('ff.intro.v1', '1')")
    pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.goto(BASE + "?debug=1"); pg.wait_for_timeout(1000); ev = pg.evaluate
    ev("document.querySelectorAll('.tveil').forEach(v => v.remove())")
    ev(SETUP); pg.wait_for_timeout(400)

    print("== the map: passed landmarks are tappable, the current and future ones are not")
    check(ev("[...document.querySelectorAll('.mapsvg .stop.passed')].map(e => +e.dataset.stop)") == [1, 2, 3, 4], "landmarks 1-4 are marked passed/tappable (journey is at 5)")
    check(ev("[...document.querySelectorAll('.mapsvg .stop.passed')].every(e => e.getAttribute('role') === 'button' && /again/.test(e.getAttribute('aria-label')))"), "they are buttons with a label for screen readers")
    check("play it again" in ev("document.querySelector('.mhint').textContent"), "the map says how: 'Tap a green landmark to play it again'")
    pg.screenshot(path=OUT + "replay-map-tappable.png")
    for n in (5, 6, 11):
        ev("(n) => document.querySelector('.mapsvg .stop[data-stop=\"' + n + '\"]').dispatchEvent(new MouseEvent('click', { bubbles: true }))", n)
    check(ev("!__FF.replay") and ev("__FF.G.screen") == "map", "tapping the current / future landmark or the flag does nothing")
    J0 = snap(pg); T0 = ev("__FF.Progress.cur.treasure"); C0 = ev("JSON.stringify(__FF.Progress.cur.coins)"); P0 = pts(pg)

    print("== tap landmark 1 -> a replay: starts at the math minute, and the real place on the map stays")
    pg.locator('.mapsvg .stop[data-stop="1"] .hit').click(force=True); pg.wait_for_timeout(500)
    check(ev("__FF.replay && __FF.replay.stop") == 1 and ev("__FF.G.overlay") == "start" and "play again" in pg.inner_text("#overlay-root").lower(), "the round card opens, labelled 'Play again', for landmark 1")
    pg.screenshot(path=OUT + "replay-start-card.png")
    check(ev("[__FF.J.stop, __FF.J.level, __FF.J.phase, __FF.J.lives, __FF.J.carry]") == [1, 1, "math", 0, 0] and snap(pg) == J0, "the replay has its own journey (landmark 1, level 1, math, no lives, no carry); the real one is untouched")
    pg.click('[data-act="go"]'); wait_for(pg, "__FF.G.screen === 'play' && !!__FF.cur()", 3000)
    check(ev("__FF.G.op") == "add" and ev("__FF.G.stop") == 1, "the math minute uses landmark 1's facts (addition)")
    for i in range(25):
        wait_for(pg, "!__FF.G.busy && !!__FF.cur() && !__FF.cur().entry", 3000)
        if not ev("__FF.G.R && !__FF.G.R.over"): break
        ev("__FF.G.st.m[__FF.cur().id] = 0; __FF.solve(400)")
    check(wait_for(pg, "__FF.G.overlay === 'win'", 6000), "20 right answers -> the round-passed card")
    rp = ev("__FF.roundPts"); left = ev("__FF.G.R.leftAtEnd")
    check(rp["answers"] == 2000 and rp["perfect"] == 1000 and rp["time"] == ev("(s) => __FF.E.timeBonus(s)", left) and rp["time"] > 1000, "a replay's math minute pays in full: answers 2000, time bonus at 1 per 1/30 s, perfect round 1000 (%s)" % rp)
    check(pts(pg) - P0 == rp["answers"] + rp["explode"] + rp["time"] + rp["perfect"], "the total grew by exactly the round's points")
    check("play again" in pg.inner_text("#overlay-root").lower(), "the card says Play again")
    check(ev("[__FF.J.phase, __FF.J.lives, __FF.J.carry]") [0] == "arcade" and ev("__FF.J.lives") == ev("__FF.G.R.lives.total") and ev("__FF.J.carry") == 0, "replay lives come from this minute only (%s) with nothing carried in" % ev("__FF.J.lives"))
    check(snap(pg) == J0, "the real journey is still exactly as it was (2 lives, stop 5 level 2, arcade)")
    P1 = pts(pg)

    print("== the 4 arcade levels of landmark 1")
    pg.click('[data-act="arcade"]')
    exp = [("L1", 20, 150), ("L2", 40, 0), ("L3", 60, 0)]
    for k, (nm, rep, coin) in enumerate(exp):
        lv = k + 1
        check(wait_for(pg, "__FF.arc && __FF.arc.S.mode === 'play'", 10000) and ev("[__FF.arc.layout.stop, __FF.arc.layout.level]") == [1, lv], "%s: the arcade level plays" % nm)
        ev(CAL); before = pts(pg)
        if lv == 1:   # coin 0 was already collected (stays collected: not on the field); another one is missed -> pays 150 once
            check(0 in ev("__FF.Progress.coinsTaken(1, 1)") and ev("__FF.arc.coinList.filter(c => c.got).length") >= 1, "a coin collected before stays collected in the replay")
            ev(COIN); pg.wait_for_timeout(900); c1 = pts(pg) - before
            check(c1 == 150, "a missed coin pays 150 once (%d)" % c1)
            ev(CAL); ev(COIN); pg.wait_for_timeout(700)   # a second missed coin
        before = pts(pg); ev(CAL); ev(WIN)
        check(wait_for(pg, "__FF.G.overlay === 'arcwin'", 14000), "%s: win card" % nm)
        gain = pts(pg) - before
        txt = pg.inner_text("#overlay-root")
        check(gain == rep and ("%d re-pass points" % rep) in txt, "%s re-pass pays %d (10%% of the level) and says '%d re-pass points' (+%d)" % (nm, rep, rep, gain))
        check(ev("(() => { const e = document.querySelector('.repass'); return e ? getComputedStyle(e).color : ''; })()") == 'rgb(31, 107, 42)', "the re-pass line is dark green and readable on the card (%s)" % ev("(() => { const e = document.querySelector('.repass'); return e ? getComputedStyle(e).color + ' ' + getComputedStyle(e).opacity : ''; })()"))
        if lv == 2:
            pg.wait_for_timeout(1500); check(ev("document.querySelectorAll('.ptpop').length") <= 1, "one +40 pop-up, not a pile (%d)" % ev("document.querySelectorAll('.ptpop').length")); pg.screenshot(path=OUT + "replay-repass-card.png")
        check(snap(pg) == J0, "%s: the real journey is unchanged" % nm)
        pg.click('[data-act="arc-nextlevel"]')
    check(wait_for(pg, "__FF.arc && __FF.arc.S.mode === 'play'", 10000) and ev("[__FF.arc.layout.stop, __FF.arc.layout.level]") == [1, 4], "L4 plays")
    ev(CAL); before = pts(pg); ev(WIN)
    check(wait_for(pg, "__FF.G.overlay === 'arcwin'", 14000), "L4 win card")
    check(pts(pg) - before == 800 and "re-pass" not in pg.inner_text("#overlay-root"), "L4 had never been paid: it pays the full 800 once (first-time points stay once-only)")
    txt = pg.inner_text("#overlay-root"); check("Back to the map" in txt and "played again" in txt, "after level 4 the card goes back to the map")
    pg.screenshot(path=OUT + "replay-done-card.png")
    check(snap(pg) == J0 and ev("__FF.Progress.cur.treasure") == T0 + 2, "the real journey is unchanged after all 4 levels; treasure +1 per newly collected coin (2 missed coins picked up: %s)" % ev("__FF.Progress.cur.treasure"))
    pg.click('[data-act="map"]'); pg.wait_for_timeout(500)
    check(ev("__FF.G.screen") == "map" and not ev("__FF.replay") and ev("__FF.J.stop") == 5 and snap(pg) == J0, "Back to the map: Rex is still at landmark 5, the replay is gone")
    check(sorted(ev("__FF.Progress.cur.coins['1-1']")) [0] == 0 and len(ev("__FF.Progress.cur.coins['1-1']")) >= 3, "coins: the old one is still collected, the new one is added")

    print("== replaying again: the L4 pass is now 10% (80), levels are re-payable each time")
    check(ev("[1, 2, 3, 4].map(__FF.replayPts)") == [20, 40, 60, 80], "re-pass points are 20 / 40 / 60 / 80")
    ev("__FF.startReplay(1); __FF.J.phase = 'arcade'; __FF.J.lives = 3; __FF.J.level = 4; __FF.arcadeScreen()")
    check(wait_for(pg, "__FF.arc && __FF.arc.S.mode === 'play'", 10000), "replay L4 again")
    ev(CAL); before = pts(pg); ev(WIN)
    check(wait_for(pg, "__FF.G.overlay === 'arcwin'", 14000) and pts(pg) - before == 80 and "80 re-pass points" in pg.inner_text("#overlay-root"), "L4 again pays 80, labelled '80 re-pass points'")
    ev("__FF.mapScreen()")

    print("== out of lives inside a replay: back to ITS math minute, the real journey never moves")
    ev("__FF.startReplay(1); __FF.J.phase = 'arcade'; __FF.J.lives = 1; __FF.arcadeScreen()")
    check(wait_for(pg, "__FF.arc && __FF.arc.S.mode === 'play'", 10000), "replay level plays with 1 life")
    ev("__FF.arc.rex.inv = 0"); pg.wait_for_timeout(300); ev("(() => { const a = __FF.arc; a.rex.inv = 0; a.holdTraffic(true); const l = a.layout.lanes.find(q => q.type === 'road' || q.type === 'dock'); if (l) { const v = a.items(l.row).find(x => x + l.len / 2 > 12 && x + l.len / 2 < 212); a.teleportX(v + l.len / 2, l.row); return l.row; } return -1; })()")
    check(wait_for(pg, "__FF.G.overlay === 'arclose'", 12000), "out of lives -> the retry card")
    check(snap(pg) == J0 and ev("!!__FF.replay") and ev("__FF.J.phase") == "math" and ev("__FF.J.lives") == 0, "the replay goes back to its math minute (0 lives); the real journey (2 lives, arcade) is untouched")
    pg.click('[data-act="stop"]'); pg.wait_for_timeout(400)
    check("play again" in pg.inner_text("#overlay-root").lower() and ev("__FF.replay.stop") == 1, "'Math round' returns to the replay's round card")
    ev("__FF.mapScreen()")

    print("== leaving a replay, the title, and the teacher / Arcade Test rules")
    ev("__FF.startReplay(2)"); pg.wait_for_timeout(300)
    check(ev("!!__FF.replay") and "landmark 2" in pg.inner_text("#overlay-root").lower(), "landmark 2 replay starts (subtraction)")
    pg.click('[data-act="map"]'); pg.wait_for_timeout(400)
    check(not ev("__FF.replay") and snap(pg) == J0, "Map button leaves the replay; the journey is untouched")
    ev("__FF.startReplay(3)"); pg.wait_for_timeout(200); ev("__FF.titleScreen()")
    check(not ev("__FF.replay") and snap(pg) == J0, "going to the title also ends it")
    ev("__FF.mapScreen()")
    check(ev("[1, 4, 5, 6, 10, 11, 0, 99].map(n => __FF.replayable(n))") == [True, True, False, False, False, False, False, False], "replayable: only stops 1-4 (before the journey's stop 5)")
    ev("__FF.Progress.cur.journey.done = true; __FF.mapScreen()"); pg.wait_for_timeout(300)
    check(ev("[...document.querySelectorAll('.mapsvg .stop.passed')].length") == 10 and ev("[1, 10, 11].map(n => __FF.replayable(n))") == [True, True, False], "once the quest is done, all 10 landmarks are replayable (not the duel flag)")
    pg.screenshot(path=OUT + "replay-map-all-passed.png")
    ev("__FF.Progress.cur.journey.done = false; __FF.Progress.cur.journey.tp = 1; __FF.mapScreen()")
    ev("__FF.startReplay(1)"); b = pts(pg)
    check(ev("__FF.noPoints") and ev("__FF.Progress.earn(500, null, false)") == 0 and pts(pg) == b, "a teacher-jump journey earns 0 in a replay too")
    ev("delete __FF.Progress.cur.journey.tp; __FF.mapScreen()")
    b = pts(pg); ev("__FF.arcTestStop(1, 1)"); ev("__FF.arcCleanup(); __FF.arcTestEnd(true, { coins: 0, coinsTotal: 4, score: 0 })")
    check(pts(pg) == b, "Arcade Test earns 0")
    check(not errs, "no page errors (%s)" % errs[:3])
    br.close()
print("FAILS %d" % len(fails)); sys.exit(1 if fails else 0)
