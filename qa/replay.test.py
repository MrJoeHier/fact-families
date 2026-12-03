# Replay QA v2 (Joe 2026-12-02, t184u): python3 qa/replay.test.py [base_url]   screenshots -> $OUT
# Tap a landmark already reached -> Rex moves there (his CURRENT spot) and its math minute starts. Lives work like any level (earned in the math minute, used in the
# arcade, leftovers carry on, out of lives = back to that landmark's math minute). journey.best = the furthest reached (never decreases) drives which landmarks are
# tappable, the scoreboard row/rank and the beat-Pete flag. Re-passing an already-paid level pays 10% (20/40/60/80, "re-pass points"); first-time points, coins, explosions stay once-only.
import sys, os, json, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from ffqa import skip_score_flash, wait_contains
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8840/"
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
def best(pg): return pg.evaluate("JSON.stringify(__FF.Progress.cur.journey.best)")
def pts(pg): return pg.evaluate("__FF.points")
with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    ctx = br.new_context(viewport={"width": 1280, "height": 800}); pg = ctx.new_page(); errs = []
    pg.add_init_script("localStorage.setItem('ff.intro.v1', '1')")
    pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.goto(BASE + "?debug=1"); pg.wait_for_timeout(1000); ev = pg.evaluate
    ev("document.querySelectorAll('.tveil').forEach(v => v.remove())")
    ev(SETUP); pg.wait_for_timeout(400)

    print("== migration + best")
    check(best(pg) == '{"stop":5,"level":2,"done":false}', "an existing save gets best = where Rex stands (%s)" % best(pg))
    check(ev("JSON.stringify(__FF.E.upgradeJourney({ v: 3, op: 0, stop: 4, level: 3, phase: 'math', lives: 0, carry: 1, done: false }).best)") == '{"stop":4,"level":3,"done":false}', "upgradeJourney migrates an old journey: best = current")
    check(ev("JSON.stringify(__FF.E.upgradeJourney({ v: 3, op: 0, stop: 11, level: 1, phase: 'math', lives: 0, carry: 0, done: true }).best)") == '{"stop":11,"level":4,"done":true}', "an old finished journey migrates to best.done")

    print("== the map: reached landmarks are tappable; the one Rex stands on and future ones are not")
    check(ev("[...document.querySelectorAll('.mapsvg .stop.passed')].map(e => +e.dataset.stop)") == [1, 2, 3, 4], "landmarks 1-4 are tappable (Rex is at 5, best is 5)")
    check(ev("[...document.querySelectorAll('.mapsvg .stop.passed')].every(e => e.getAttribute('role') === 'button' && /landmark/.test(e.getAttribute('aria-label')))"), "they are buttons with a label for screen readers")
    check("play it again" in ev("document.querySelector('.mhint').textContent"), "the map says how: 'Tap a green landmark to play it again'")
    pg.screenshot(path=OUT + "v2-1-map-at-best.png")
    for n in (5, 6, 11):
        ev("(n) => document.querySelector('.mapsvg .stop[data-stop=\"' + n + '\"]').dispatchEvent(new MouseEvent('click', { bubbles: true }))", n)
    J0 = snap(pg); T0 = ev("__FF.Progress.cur.treasure"); P0 = pts(pg)
    check(ev("__FF.G.screen") == "map" and snap(pg) == J0, "tapping the current / a further landmark does nothing")
    check(ev("[1, 4, 5, 6, 10, 11, 0, 99].map(n => __FF.canMove(n))") == [True, True, False, False, False, False, False, False], "canMove: 1-4 only (not where Rex is, never past best)")
    ROWJS = "(() => { const r = __FF.FFCloud.rowOf(__FF.Progress.cur, 'Z'); return [r.stop, r.level, r.done]; })()"
    row0 = ev(ROWJS)

    print("== tap landmark 1: Rex's current spot moves there and its math minute starts")
    pg.locator('.mapsvg .stop[data-stop="1"] .hit').click(force=True); pg.wait_for_timeout(500)
    check(ev("[__FF.J.stop, __FF.J.level, __FF.J.phase, __FF.J.lives, __FF.J.carry]") == [1, 1, "math", 0, 2], "Rex is now at landmark 1, level 1, math minute; the 2 lives he was holding carry on (%s)" % snap(pg))
    check(best(pg) == '{"stop":5,"level":2,"done":false}', "best is untouched (still landmark 5, level 2)")
    txt0 = pg.inner_text("#overlay-root")
    check(ev("__FF.G.overlay") == "start" and "You've been here before! Now's a chance to master more facts, collect any coins you missed, and earn some bonus points..." in txt0, "the round card uses Joe's been-here line, not re-pass amounts")
    check("20 / 40 / 60 / 80" not in txt0 and "re-pass points" not in txt0, "the start card does not explain re-pass point amounts")
    check(ev("!document.querySelector('.rexav')"), "the start card has no high-res Rex portrait")
    check("2 lives" in pg.inner_text("#overlay-root") and "Carried over" in pg.inner_text("#overlay-root"), "it shows the carried lives like normal play")
    pg.screenshot(path=OUT + "v2-2-start-card.png")
    pg.click('[data-act="go"]'); wait_for(pg, "__FF.G.screen === 'play' && !!__FF.cur()", 3000)
    check(ev("__FF.G.op") == "add" and ev("__FF.G.stop") == 1, "the math minute uses landmark 1's facts (addition)")
    for i in range(25):
        wait_for(pg, "!__FF.G.busy && !!__FF.cur() && !__FF.cur().entry", 3000)
        if not ev("__FF.G.R && !__FF.G.R.over"): break
        ev("__FF.G.st.m[__FF.cur().id] = 0; __FF.solve(400)")
    check(wait_for(pg, "__FF.G.overlay === 'win'", 6000), "20 right answers -> the round-passed card")
    rp = ev("__FF.roundPts")
    check(rp["answers"] == 2000 and rp["perfect"] == 1000 and rp["time"] > 1000, "the math minute pays in full (answers 2000, perfect 1000, time bonus)")
    check(pts(pg) - P0 == rp["answers"] + rp["explode"] + rp["time"] + rp["perfect"], "the total grew by exactly the round's points")
    earned = ev("__FF.G.R.lives.total")
    check(ev("[__FF.J.phase, __FF.J.lives, __FF.J.carry]") == ["arcade", earned + 2, 0], "lives = earned in the minute (%d) + the 2 carried = %s, as in normal play" % (earned, ev("__FF.J.lives")))
    L0 = ev("__FF.J.lives")

    print("== arcade levels 1-4 of landmark 1: 10% re-pass on paid levels, the unpaid L4 pays in full")
    pg.click('[data-act="arcade"]')
    for lv, rep in ((1, 20), (2, 40), (3, 60)):
        check(wait_for(pg, "__FF.arc && __FF.arc.S.mode === 'play'", 10000) and ev("[__FF.arc.layout.stop, __FF.arc.layout.level]") == [1, lv], "L%d plays" % lv)
        ev(CAL)
        if lv == 1:
            check(0 in ev("__FF.Progress.coinsTaken(1, 1)"), "a coin collected before stays collected")
            before = pts(pg); ev(COIN); pg.wait_for_timeout(900); check(pts(pg) - before == 150, "a missed coin pays 150 once (%d)" % (pts(pg) - before))
            ev(CAL)
        before = pts(pg); ev(WIN)
        check(wait_for(pg, "__FF.G.overlay === 'arcwin'", 14000), "L%d win card" % lv)
        txt = pg.inner_text("#overlay-root")
        check(pts(pg) - before == rep and ("%d re-pass points" % rep) in txt, "L%d re-pass pays %d and is labelled '%d re-pass points' (+%d)" % (lv, rep, rep, pts(pg) - before))
        check(ev("getComputedStyle(document.querySelector('.repass')).color") == 'rgb(31, 107, 42)', "the re-pass label is dark green and readable")
        if lv == 2:
            pg.wait_for_timeout(1500); check(ev("document.querySelectorAll('.ptpop').length") <= 1, "one +40 pop-up, not a pile"); pg.screenshot(path=OUT + "v2-3-repass-card.png")
        check(ev("[__FF.J.stop, __FF.J.level, __FF.J.lives]") == [1, lv + 1, L0] and best(pg) == '{"stop":5,"level":2,"done":false}', "passing a level advances Rex to the next one (stop 1 level %d, lives kept); best unchanged" % (lv + 1))
        pg.click('[data-act="arc-nextlevel"]')
    check(wait_for(pg, "__FF.arc && __FF.arc.S.mode === 'play'", 10000) and ev("[__FF.arc.layout.stop, __FF.arc.layout.level]") == [1, 4], "L4 plays")
    ev(CAL); before = pts(pg); ev(WIN)
    check(wait_for(pg, "__FF.G.overlay === 'arcwin'", 14000) and pts(pg) - before == 800 and "re-pass" not in pg.inner_text("#overlay-root"), "L4 had never been paid: it pays the full 800 once")
    check(ev("[__FF.J.stop, __FF.J.level, __FF.J.phase, __FF.J.lives, __FF.J.carry]") == [2, 1, "math", 0, L0] and best(pg) == '{"stop":5,"level":2,"done":false}', "after L4 Rex is at landmark 2's math minute, leftover lives (%d) carry on; best unchanged" % L0)
    check(ev("__FF.Progress.cur.treasure") == T0 + 1, "treasure +1 for the one newly collected coin (%s)" % ev("__FF.Progress.cur.treasure"))
    pg.screenshot(path=OUT + "v2-4-done-card.png")
    pg.click('[data-act="arc-next"]'); pg.wait_for_timeout(500)
    skip_score_flash(pg)
    check(ev("__FF.G.screen") == "map" and ev("__FF.J.stop") == 2, "back on the map Rex stands at landmark 2 (where he is now), not at 5")
    check(ev("[...document.querySelectorAll('.mapsvg .stop.passed')].map(e => +e.dataset.stop)") == [1, 3, 4, 5], "tappable now: 1, 3, 4 and 5 (best) - everything reached except where Rex stands")
    check(ev("document.querySelector('.mapsvg .stop.cur').dataset.stop") == "2", "the gold current marker is on landmark 2")
    pg.screenshot(path=OUT + "v2-5-map-rewound.png")
    check(ev(ROWJS) == row0 == [5, 2, False], "the scoreboard row is exactly as before (landmark 5, level 2): going back did not lower the rank")
    check(ev("__FF.FFCloud.posOf(__FF.Progress.cur)") == 52, "posOf (ranking) uses best (52)")

    print("== moving ahead: another tap, within best only")
    ev("__FF.Progress.cur.journey.phase='math'"); 
    check(ev("__FF.moveToLandmark(5)") and ev("[__FF.J.stop, __FF.J.level, __FF.J.phase]") == [5, 1, "math"], "tapping landmark 5 (best) moves Rex there at its math minute")
    check(ev("[__FF.J.carry]") == [L0], "the carried lives stay with him")
    check(ev("__FF.canMove(6)") is False and ev("__FF.moveToLandmark(6)") is False and ev("__FF.J.stop") == 5, "landmark 6 is further than best: refused")
    ev("__FF.mapScreen()")

    print("== playing forward past best raises best; a rewound player's rank never drops")
    ev("Object.assign(__FF.J, { phase: 'arcade', level: 2, lives: 2 }); __FF.arcadeScreen()")
    check(wait_for(pg, "__FF.arc && __FF.arc.S.mode === 'play'", 10000), "landmark 5 level 2 plays")
    ev(CAL); ev(WIN)
    check(wait_for(pg, "__FF.G.overlay === 'arcwin'", 14000), "level 2 passed (first time)")
    check(best(pg) == '{"stop":5,"level":3,"done":false}' and ev("__FF.FFCloud.posOf(__FF.Progress.cur)") == 53, "best moved up to landmark 5, level 3 (%s)" % best(pg))
    ev("__FF.mapScreen()")
    # lives out inside a replayed landmark
    ev("__FF.moveToLandmark(1); Object.assign(__FF.J, { phase: 'arcade', level: 1, lives: 1, carry: 0 }); __FF.arcadeScreen()")
    check(wait_for(pg, "__FF.arc && __FF.arc.S.mode === 'play'", 10000), "landmark 1 level 1 plays with 1 life")
    ev("__FF.arc.rex.inv = 0"); pg.wait_for_timeout(300); ev("(() => { const a = __FF.arc; a.rex.inv = 0; a.holdTraffic(true); const l = a.layout.lanes.find(q => q.type === 'road' || q.type === 'dock'); if (l) { const v = a.items(l.row).find(x => x + l.len / 2 > 12 && x + l.len / 2 < 212); a.teleportX(v + l.len / 2, l.row); return l.row; } return -1; })()")
    check(wait_for(pg, "__FF.G.overlay === 'arclose'", 12000), "out of lives -> the retry card")
    check(ev("[__FF.J.stop, __FF.J.phase, __FF.J.lives]") == [1, "math", 0] and best(pg) == '{"stop":5,"level":3,"done":false}', "running out sends him back to landmark 1's math minute (0 lives); best is untouched")
    pg.click('[data-act="stop"]'); pg.wait_for_timeout(400)
    check(ev("__FF.G.overlay") == "start" and ev("__FF.J.stop") == 1, "'Math round' returns to that landmark's round card")
    ev("__FF.mapScreen()")

    print("== beating Pete is sticky; teacher / Arcade Test earn 0; tp never raises best")
    ev("Object.assign(__FF.J, { stop: 11, level: 1, phase: 'math', done: true, lives: 0, carry: 0 }); __FF.Progress.save(); __FF.mapScreen()"); pg.wait_for_timeout(300)
    check(best(pg) == '{"stop":11,"level":4,"done":true}' and ev("[...document.querySelectorAll('.mapsvg .stop.passed')].length") == 10, "done -> best.done; all 10 other landmarks are tappable")
    pg.screenshot(path=OUT + "v2-6-map-all-reached.png")
    check(ev("__FF.moveToLandmark(3)") and ev("[__FF.J.stop, __FF.J.done, __FF.J.phase]") == [3, False, "math"], "from the finished quest, tapping landmark 3 puts Rex there (not done there)")
    check(ev("JSON.parse(__FF.Progress.cur.journey && JSON.stringify(__FF.FFCloud.rowOf(__FF.Progress.cur, 'Z'))).done") is True and ev("__FF.FFCloud.posOf(__FF.Progress.cur)") == 1000, "the scoreboard still shows Beat Pete (done) after going back")
    check(ev("__FF.canMove(11)") is True and ev("__FF.canMove(3)") is False, "the duel landmark is reachable again; the current one is not")
    ev("__FF.mapScreen()")
    rows = ev("__FF.FFCloud.rankRows([Object.assign(__FF.FFCloud.rowOf(__FF.Progress.cur, 'A'), {}), { name: 'B', stop: 8, level: 4, done: false, points: 9e6, facts: 1, reach: 1, ts: 1 }]).map(r => r.name)")
    check(rows == ["A", "B"], "ranking: the rewound finisher still beats a player at landmark 8")
    ev("__FF.Progress.cur.journey.tp = 1; __FF.Progress.cur.journey.stop = 9; __FF.Progress.save()")
    check(ev("__FF.Progress.cur.journey.best.stop") == 11 and ev("__FF.noPoints"), "a teacher-jump journey does not move best and earns nothing")
    ev("delete __FF.Progress.cur.journey.tp; __FF.Progress.cur.journey.stop = 3; __FF.mapScreen()")
    b = pts(pg); ev("__FF.arcTestStop(1, 1)"); ev("__FF.arcCleanup(); __FF.arcTestEnd(true, { coins: 0, coinsTotal: 4, score: 0 })")
    check(pts(pg) == b, "Arcade Test earns 0")

    print("== guest merge / cloud merge take the max best")
    m = ev("""(() => { const F = __FF.FFCloud, mk = (stop, level, bs, bl, done) => ({ journey: { v: 3, op: 0, stop, level, phase: 'math', lives: 0, carry: 0, done: !!done, best: { stop: bs, level: bl, done: !!done } }, pools: {}, coins: {}, stats: {}, points: { total: 1, paid: {} } });
      const a = mk(2, 1, 6, 3), g = mk(4, 1, 4, 1), m1 = F.mergeRecs(a, g), m2 = F.mergeRecs(mk(1, 1, 3, 1), mk(7, 2, 7, 2)), m3 = F.mergeRecs(mk(3, 1, 9, 1, true), mk(5, 1, 6, 1));
      const m4 = F.mergeRecs(mk(1, 1, 5, 2), mk(2, 1, 8, 4));
      return [m1.journey.best, m1.journey.stop, m2.journey.best, m2.journey.stop, m3.journey.best.done, m4.journey.best, m4.journey.stop]; })()""")
    check(m[0] == {"stop": 6, "level": 3, "done": False} and m[1] == 2, "merge: account at best 6.3 (Rex at 2) + guest at 4 -> best 6.3 stays, Rex stays at the account's spot")
    check(m[2] == {"stop": 7, "level": 2, "done": False} and m[3] == 7, "merge: guest further than the account -> best 7.2")
    check(m[4] is True, "merge: beat-Pete in either side is kept")
    check(m[5] == {"stop": 8, "level": 4, "done": False}, "merge: best = the max of both (8.4) (%s)" % m[5])
    check(not errs, "no page errors (%s)" % errs[:3])
    br.close()
print("FAILS %d" % len(fails)); sys.exit(1 if fails else 0)
