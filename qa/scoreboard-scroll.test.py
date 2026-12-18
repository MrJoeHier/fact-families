# Playwright QA (Joe t605u): "make this scoreboard scrollable on iPhone. Right now you can only see the top part of each screen."
# The trophy scoreboard (HIGH SCORES, 10 rows a page) is taller than a short iPhone screen, so the lower rows were cut off.
# Checks, with mocked board rows only (fake names, every Firebase/Google request blocked): on iPhone landscape 844x390, small iPhone 667x375,
# iPad 1024x768 and desktop 1280x800, for the student board (page 1 and page 2), the "Level passed!" board and the teacher (manage) board:
#   - when the list is taller than the screen it scrolls (scrollHeight > clientHeight), and every row can be brought fully into view
#     above the CONTINUE button, programmatically and by a real touch drag (CDP touch events), and back to the top;
#   - a swipe does not turn the page, a tap on the list still turns the page, CONTINUE still closes the board;
#   - where everything fits (iPad, desktop) nothing scrolls and the layout is unchanged.
# python3 qa/scoreboard-scroll.test.py [base_url]   (OUT=/dir for screenshots)
import sys, os, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:19655/"
OUT = os.environ.get("OUT", "/tmp/ffqa/"); os.makedirs(OUT, exist_ok=True)
fails = []
def check(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)

MOCK = """(() => { const C = __FF.FFCloud; C.boardVisible = () => true; C.ready = true; C.watchBoard = () => () => {}; const b = {};
 const names = ['Qa Alpha','Qa Bravo','Qa Charlie','Qa Delta','Qa Echo','Qa Fox','Qa Golf','Qa Hotel','Qa India','Qa Juliet','Qa Kilo','Qa Lima','Qa Mike','Qa November','Qa Oscar','Qa Papa','Qa Quebec','Qa Romeo','Qa Sierra','Qa Tango','Qa Uniform','Qa Victor','Qa Whiskey','Qa Xray'];
 names.forEach((n,i) => b['u'+i] = { uid:'u'+i, name:n, stop: 10 - Math.floor(i/3), level: 4 - (i%4), done: i<2, points: 50000 - i*1700, facts: 100-i, reach: i+1, hidden: false });
 C.board = b; })()"""

INFO = """(() => { const s = document.querySelector('.sb .tscores'); if (!s) return null; const pr = document.querySelector('.sb .tprompt').getBoundingClientRect();
  const rows = [...s.querySelectorAll('.tsr')]; const sb = s.getBoundingClientRect();
  return { st: s.scrollTop, max: s.scrollHeight - s.clientHeight, rows: rows.length, ranks: rows.map(r => r.querySelector('.rk').textContent).join(','),
    first: rows[0].querySelector('.rk').textContent, promptTop: pr.top, promptBottom: pr.bottom, boxTop: sb.top, H: innerHeight,
    ov: getComputedStyle(s).overflowY, ta: getComputedStyle(s).touchAction,
    lastBottom: rows[rows.length-1].getBoundingClientRect().bottom, firstTop: rows[0].getBoundingClientRect().top,
    headTop: s.querySelector('.tsh').getBoundingClientRect().top }; })()"""

def swipe(pg, x, y0, y1, steps=14):
    cdp = pg.context.new_cdp_session(pg)
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y0}]})
    for i in range(1, steps + 1):
        cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": x, "y": y0 + (y1 - y0) * i / steps}]})
        pg.wait_for_timeout(16)
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    pg.wait_for_timeout(1500)
    cdp.detach()

def open_board(pg, opts=""):
    pg.evaluate("void __FF.showBoard(%s)" % opts); pg.wait_for_timeout(700)

SIZES = [("iphone-landscape", 844, 390, True), ("iphone-small-landscape", 667, 375, True), ("ipad", 1024, 768, True), ("desktop", 1280, 800, False)]
BOARDS = [("student page 1", "", False), ("Level passed!", "{cue:'Level passed!'}", False), ("teacher manage", "{manage:true}", True)]

with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    for size, w, h, touch in SIZES:
        print("==", size)
        ctx = br.new_context(viewport={"width": w, "height": h}, has_touch=touch, is_mobile=touch)
        pg = ctx.new_page(); errs = []; blocked = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.route("**/*", lambda r: (blocked.append(r.request.url), r.abort()) if any(k in r.request.url for k in ["gstatic", "googleapis", "firebase"]) else r.continue_())
        pg.goto(BASE); pg.wait_for_function("!!window.__FF", timeout=15000)
        pg.evaluate(MOCK)
        for label, opts, teach in BOARDS:
            if teach: pg.evaluate("__FF.FFCloud.teacher = true")
            open_board(pg, opts)
            tag = "%s / %s" % (size, label)
            i0 = pg.evaluate(INFO)
            check(i0 is not None and i0["rows"] == 10, tag + ": board open with 10 rows")
            if i0 is None: continue
            short = size.startswith("iphone")
            if not short:
                check(i0["max"] <= 1, tag + ": everything fits, no scrolling needed (overflow %d px)" % i0["max"])
                check(i0["lastBottom"] <= i0["promptTop"] + 1, tag + ": 10th row sits above CONTINUE (%d <= %d)" % (i0["lastBottom"], i0["promptTop"]))
            else:
                check(i0["max"] > 20, tag + ": list is taller than the screen and scrollable (%d px to scroll)" % i0["max"])
                check(i0["ov"] == "auto" and i0["ta"] == "pan-y", tag + ": overflow-y auto, touch-action pan-y (%s, %s)" % (i0["ov"], i0["ta"]))
                pg.screenshot(path=OUT + "sb-%s-%s-top.png" % (size, label.split()[0]))
                # programmatic: bottom, then top
                pg.evaluate("document.querySelector('.sb .tscores').scrollTop = 99999"); pg.wait_for_timeout(150)
                ib = pg.evaluate(INFO)
                check(ib["st"] >= ib["max"] - 1 and ib["st"] > 0, tag + ": scrolls to the bottom (%d of %d)" % (ib["st"], ib["max"]))
                check(ib["lastBottom"] <= ib["promptTop"] + 1, tag + ": at the bottom the last row is fully above CONTINUE (%d <= %d)" % (ib["lastBottom"], ib["promptTop"]))
                pg.screenshot(path=OUT + "sb-%s-%s-bottom.png" % (size, label.split()[0]))
                pg.evaluate("document.querySelector('.sb .tscores').scrollTop = 0"); pg.wait_for_timeout(150)
                it = pg.evaluate(INFO)
                check(it["st"] == 0 and it["headTop"] >= -1, tag + ": scrolls back to the top, HIGH SCORES title in view")
                if touch:
                    # real touch drag up -> down
                    swipe(pg, w * 0.5, h * 0.72, h * 0.18)
                    iu = pg.evaluate(INFO)
                    check(iu["st"] > 20, tag + ": touch swipe up scrolls the list down (scrollTop %d)" % iu["st"])
                    check(iu["first"] == i0["first"], tag + ": the swipe did not turn the page (%s)" % iu["first"])
                    for _ in range(3):
                        if pg.evaluate(INFO)["st"] >= iu["max"] - 1: break
                        swipe(pg, w * 0.5, h * 0.72, h * 0.18)
                    iu = pg.evaluate(INFO)
                    check(iu["st"] >= iu["max"] - 1, tag + ": touch swipes reach the bottom (%d of %d)" % (iu["st"], iu["max"]))
                    check(iu["lastBottom"] <= iu["promptTop"] + 1, tag + ": after touch swipes the last row is fully above CONTINUE")
                    for _ in range(4):
                        if pg.evaluate(INFO)["st"] <= 0: break
                        swipe(pg, w * 0.5, h * 0.2, h * 0.75)
                    idn = pg.evaluate(INFO)
                    check(idn["st"] == 0, tag + ": touch swipes back to the top (scrollTop %d)" % idn["st"])
            if not teach:
                # page 2 (rows 11-20): tap on the list turns the page, and page 2 scrolls the same way
                pg.touchscreen.tap(w * 0.75, h * 0.45) if touch else pg.mouse.click(w * 0.75, h * 0.45)
                pg.wait_for_timeout(300)
                i2 = pg.evaluate(INFO)
                check(i2 and i2["first"] == "11TH", tag + ": a tap on the list turns to page 2 (%s)" % (i2 and i2["first"]))
                if short and i2:
                    check(i2["max"] > 20, tag + " page 2: scrollable (%d px)" % i2["max"])
                    if touch:
                        for _ in range(4):
                            if pg.evaluate(INFO)["st"] >= i2["max"] - 1: break
                            swipe(pg, w * 0.5, h * 0.72, h * 0.18)
                    else:
                        pg.evaluate("document.querySelector('.sb .tscores').scrollTop = 99999")
                    i2b = pg.evaluate(INFO)
                    check(i2b["st"] >= i2b["max"] - 1 and i2b["lastBottom"] <= i2b["promptTop"] + 1 and i2b["first"] == "11TH", tag + " page 2: reaches the bottom row above CONTINUE, still page 2 (%s)" % {k: i2b[k] for k in ("st", "max", "lastBottom", "promptTop", "first")})
            # CONTINUE stays usable (visible, inside the screen) and closes the board
            ic = pg.evaluate(INFO)
            check(ic["promptTop"] >= 0 and ic["promptBottom"] <= h + 1, tag + ": CONTINUE is on screen")
            pr = pg.evaluate("(() => { const r = document.querySelector('.sb .tprompt').getBoundingClientRect(); return [r.left + r.width/2, r.top + r.height/2]; })()")
            hit = pg.evaluate("(() => { const r = document.querySelector('.sb .tprompt').getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width/2, r.top + r.height/2); return !!(e && e.closest('.sb .tprompt')); })()")
            check(hit, tag + ": CONTINUE is not covered by anything")
            if touch: pg.touchscreen.tap(pr[0], pr[1])
            else: pg.mouse.click(pr[0], pr[1])
            pg.wait_for_timeout(300)
            check(pg.evaluate("!document.querySelector('.sb')"), tag + ": CONTINUE closes the board")
            if teach: pg.evaluate("__FF.FFCloud.teacher = false")
        check(not errs, size + ": no page errors %s" % errs[:3])
        ctx.close()
    br.close()
print("\n%d failure(s)" % len(fails)); sys.exit(1 if fails else 0)
