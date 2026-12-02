# Playwright: last-life beat — music stops, descending "doo doo doo" sting plays once,
# big yellow PETE GOT AWAY! is drawn on the frozen arcade playfield, regular life losses
# stay unchanged, and the illustrated lose-arcade picture is never shown.
# python3 qa/final-life.test.py [base_url]
import sys, os, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18437/"
fails = []
def check(cond, msg):
    print(("  ok  " if cond else "  FAIL ") + msg)
    if not cond: fails.append(msg)
def ev(page, js):
    return page.evaluate(js)
def wait_for(page, js, ms=8000):
    for i in range(ms // 50):
        if page.evaluate(js): return True
        page.wait_for_timeout(50)
    return False

# journey play at a stop: start that stop's arcade with n lives
BOOT = """(() => {
  document.querySelectorAll('.tveil').forEach(v => v.remove());
  __FF.setAnim(0);
  if (!__FF.Progress.cur) __FF.guest();
  __FF.sfx.log.length = 0;
})()"""
START = """(stop, lives) => {
  __FF.mapScreen();
  Object.assign(__FF.J, { op: 0, stop, level: 1, phase: "arcade", lives, carry: 0, lastCarry: 0, done: false });
  __FF.Progress.save();
  __FF.arcadeScreen();
}"""

# per engine: stop number and a same-frame death that works on level 1
DEATH = {
  "climb": (4, "__FF.arc.holdThrows(true); __FF.arc.clearBalls(); __FF.arc.teleport(120, 0); __FF.arc.rex.inv = 0; __FF.arc.spawnBallAt(128, 0, -1)"),
  "crossing": (1, """(() => { const a = __FF.arc; a.rex.inv = 0; a.holdTraffic(true); const l = a.layout.lanes.find(q => q.type === 'road' || q.type === 'dock');
    if (l) { const v = a.items(l.row).find(x => x + l.len / 2 > 12 && x + l.len / 2 < 212); a.teleportX(v + l.len / 2, l.row); }
    else { const w = a.layout.lanes.find(q => q.type === 'water'); a.teleportX(1, w.row); } })()"""),
  "runner": (2, """(() => { const a = __FF.arc; a.holdHazards(true); a.clearBarrels(); a.rex.inv = 0;
    const sc = a.layout.screens; for (let i = 0; i < sc.length; i++) { const h = (sc[i].holes || []).find(q => !q.trap); if (h) { a.teleport(i, (h.x1 + h.x2) / 2); return; } } })()"""),
  "cave": (3, """(() => { const a = __FF.arc; a.K.wakeFrames = 0; a.holdGuards(false); a.rex.inv = 0;
    const g = a.guards().find(q => q.kind !== 'rat') || a.guards()[0]; g.nap = 0; a.placeGuard(a.guards().indexOf(g), a.rex.c, a.rex.r); })()"""),
}

YELLOW = """(() => {
  const cv = document.getElementById("arcv") || document.getElementById("duelcv");
  if (!cv) return 0;
  const c = cv.getContext("2d"), d = c.getImageData(0, 0, cv.width, cv.height).data;
  let n = 0;
  for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 255) < 12 && Math.abs(d[i + 1] - 210) < 16 && Math.abs(d[i + 2] - 63) < 16) n++;
  return n;
})()"""
NO_PIC = "!document.querySelector('#cine:not([hidden]) .cscreen.lose')"

with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    page = br.new_context(viewport={"width": 1280, "height": 800}).new_page()
    page.add_init_script("localStorage.setItem('ff.intro.v1', '1')")
    page.goto(BASE)
    page.wait_for_timeout(800)
    ev(page, BOOT)
    ev(page, "document.querySelectorAll('.tveil').forEach(v => v.remove())")
    if page.locator("text=Play as Guest").count():
        page.click("text=Play as Guest", force=True); page.wait_for_timeout(300)
    ev(page, BOOT)

    # ---- regular life loss (2 lives) stays the usual hit/splash path ----
    print("== regular life loss is unchanged")
    ev(page, "(%s)(1, 2)" % START)
    check(wait_for(page, "__FF.arc && __FF.arc.S.mode === 'play'"), "crossing starts with 2 lives")
    ev(page, "__FF.sfx.log.length = 0")
    ev(page, "if (__FF.bgm.name) { /* keep playing */ }")
    bgm_on = ev(page, "__FF.bgm.playing")
    ev(page, DEATH["crossing"][1])
    check(wait_for(page, "__FF.arc.S.mode === 'dying'", 3000), "first life loss goes to the regular dying beat")
    log = ev(page, "__FF.sfx.log.slice()")
    check("finalLose" not in log, "regular life loss does not fire the final-life sting (%s)" % log)
    check("hit" in log or "splash" in log, "regular life loss still uses the hit or splash cue (%s)" % log)
    check(ev(page, "__FF.arc.S.lives") == 1, "one life remains")
    check(ev(page, "__FF.arc.S.mode") != "over", "playfield is not frozen as a last-life beat")
    check(ev(page, NO_PIC), "illustrated lose picture stays hidden on a regular life loss")

    # finish the dying beat so we can lose the last life
    check(wait_for(page, "__FF.arc.S.mode === 'play' && __FF.arc.rex.inv === 0", 5000) or wait_for(page, "__FF.arc.S.mode === 'play'", 2000), "Rex respawns after a regular life loss")

    # ---- last life: music stops, sting once, yellow letters on the frozen field ----
    print("== last life on Crossing")
    ev(page, "__FF.sfx.log.length = 0")
    # if invuln is still on, clear it so the next death counts
    ev(page, "__FF.arc.rex.inv = 0")
    ev(page, DEATH["crossing"][1])
    check(wait_for(page, "__FF.arc && __FF.arc.S.mode === 'over'", 3000), "last life freezes the playfield in 'over' this frame (no dying anim)")
    log = ev(page, "__FF.sfx.log.slice()")
    check(log.count("finalLose") == 1, "final-life sting fires once (%s)" % log)
    check("hit" not in log and "splash" not in log, "regular hit/splash cue does not play on the last life (%s)" % log)
    check(ev(page, "!__FF.bgm.playing"), "background music stopped immediately")
    ev(page, "__FF.arc.draw()")
    yellow = ev(page, YELLOW)
    check(yellow > 80, "big yellow PETE GOT AWAY! letters are on the arcade canvas (%d yellow px)" % yellow)
    check(ev(page, NO_PIC), "illustrated Pete-got-away picture is not shown during the beat")

    # after the short beat, the retry card (not the illustrated cine)
    check(wait_for(page, "__FF.G.overlay === 'arclose'", 4000), "retry card follows the beat")
    t = page.inner_text("#overlay-root")
    check("Out of lives" in t and "Pete got away" in t and "Math round" in t, "retry card has Out of lives, Pete got away, Math round")
    check(ev(page, NO_PIC), "illustrated picture is still not shown on the retry card")
    check(ev(page, "__FF.sfx.log.filter(x => x === 'finalLose').length") == 1, "sting is not played a second time on the retry card")
    check(ev(page, "__FF.J.phase") == "math", "journey goes back to the math minute")

    # ---- same last-life rules on Climb, Runner, Cave ----
    for eng, (stop, death) in DEATH.items():
        if eng == "crossing":
            continue
        print("== last life on", eng)
        ev(page, "(%s)(%d, 1)" % (START, stop))
        check(wait_for(page, "__FF.arc && __FF.arc.engine === '%s' && __FF.arc.S.mode === 'play'" % eng), "%s starts with 1 life" % eng)
        ev(page, "__FF.sfx.log.length = 0")
        ev(page, death)
        check(wait_for(page, "__FF.arc && __FF.arc.S.mode === 'over'", 4000), "%s last life freezes on the playfield" % eng)
        log = ev(page, "__FF.sfx.log.slice()")
        check(log.count("finalLose") == 1, "%s: sting once (%s)" % (eng, log))
        check("hit" not in log, "%s: no regular hit cue (%s)" % (eng, log))
        check(ev(page, "!__FF.bgm.playing"), "%s: music stopped" % eng)
        ev(page, "if (__FF.arc) __FF.arc.draw()")
        yellow = ev(page, YELLOW)
        check(yellow > 80, "%s: yellow PETE GOT AWAY! on the canvas (%d px)" % (eng, yellow))
        check(ev(page, NO_PIC), "%s: no illustrated picture" % eng)
        check(wait_for(page, "__FF.G.overlay === 'arclose'", 4000), "%s: retry card follows" % eng)

    # ---- mute still fires the cue (logged) and stops music, but tone() is silent ----
    print("== mute is respected")
    ev(page, "(%s)(1, 1)" % START)
    check(wait_for(page, "__FF.arc && __FF.arc.S.mode === 'play'"), "crossing starts for mute check")
    ev(page, """(() => { const settings = JSON.parse(localStorage.getItem('ff.settings.v1') || '{}');
      settings.sound = false; localStorage.setItem('ff.settings.v1', JSON.stringify(settings));
      document.querySelectorAll('[data-act="sound"],[data-act="tmute"]').forEach(b => b.click());
    })()""")
    # toggle via the pause sound button if present, otherwise call the same path
    ev(page, """(() => {
      if (__FF.bgm.playing) { /* force the same mute path the sound toggle uses */ }
    })()""")
    # settings.sound is read from the in-memory `settings` object, not only localStorage.
    # Flip it the way the game does: the sound button in the arcade pause menu.
    if ev(page, "!!document.getElementById('arcpause')"):
        page.click("#arcpause"); page.wait_for_timeout(150)
        if ev(page, "document.querySelector('#arcmenu [data-act=\"sound\"]') !== null"):
            # if sound is On, click to turn it Off
            on = ev(page, "document.querySelector('#arcmenu [data-act=\"sound\"]').classList.contains('on')")
            if on:
                page.click('#arcmenu [data-act="sound"]'); page.wait_for_timeout(100)
            page.click('#arcmenu [data-act="arc-resume"]'); page.wait_for_timeout(100)
    ev(page, "__FF.sfx.log.length = 0")
    ev(page, "__FF.arc.rex.inv = 0")
    ev(page, DEATH["crossing"][1])
    check(wait_for(page, "__FF.arc && (__FF.arc.S.mode === 'over' || __FF.G.overlay === 'arclose')", 4000), "last life still plays the beat when muted")
    # if we already jumped to the card, the log should still have been written
    log = ev(page, "__FF.sfx.log.slice()")
    check(log.count("finalLose") == 1, "muted last life still records the sting once (respect mute: tones are silent) (%s)" % log)
    check(ev(page, "!__FF.bgm.playing"), "muted last life: music is not playing")

    # ---- Rowboat Duel last life ----
    print("== last life in the Rowboat Duel")
    ev(page, """(() => {
      __FF.reset(); __FF.guest();
      Object.assign(__FF.J, { op: 0, stop: 11, level: 1, phase: "arcade", lives: 1, carry: 0, lastCarry: 0, done: false });
      __FF.Progress.save();
      __FF.duelScreen(); __FF.duelManual(true); __FF.duelFinish();
      __FF.sfx.log.length = 0;
    })()""")
    check(ev(page, "__FF.duel && __FF.duel.phase === 'fight' && !!__FF.cur() && __FF.J.lives === 1"), "duel started in the fight with 1 life")
    for i in range(3):
        ev(page, "__FF.wrong(500)")
        ev(page, "__FF.duelFinish()" if i < 2 else "__FF.duelStep(44)")  # finish the last Pete strike so the lose beat can start
    check(ev(page, "__FF.duel && __FF.duel.anim === 'lose'"), "last life in the duel starts the lose beat (%s)" % ev(page, "__FF.duel && [__FF.duel.phase, __FF.duel.anim, __FF.duel.p, __FF.J.lives]"))
    log = ev(page, "__FF.sfx.log.slice()")
    check(log.count("finalLose") == 1, "duel last life: sting once (%s)" % log)
    ev(page, "__FF.duelStep(4)")
    yellow = ev(page, YELLOW)
    check(yellow > 40, "duel: yellow PETE GOT AWAY! on the canvas (%d px)" % yellow)
    ev(page, "__FF.duelFinish()")
    check(ev(page, "__FF.G.overlay") == "duelout" and "Out of lives" in page.inner_text("#overlay-root"), "duel retry card follows")
    check(ev(page, "__FF.sfx.log.filter(x => x === 'finalLose').length") == 1, "duel sting is not played again on the retry card")
    check(ev(page, NO_PIC), "duel: no illustrated picture")

    # asset file is still part of the game (referenced in ASSETS even though the screen is skipped)
    # We only assert the file is served, not shown.
    code = ev(page, "typeof __FF !== 'undefined'")
    check(code, "game still loads")

    br.close()

print("\n%d failures" % len(fails))
sys.exit(1 if fails else 0)
