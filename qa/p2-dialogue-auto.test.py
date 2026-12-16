# Playwright QA (Joe t584u): Part 2 story dialogue goes on BY ITSELF - no key press between speakers, about a 1.5 s pause after each line is typed.
# Covers every p2Cine scene set: the cabin + raid (after the Part 2 title), each landmark transition, and the ending. A tap still skips ahead.
# python3 qa/p2-dialogue-auto.test.py [base_url]   (env OUT=/dir for screenshots; ONLY=ipad to run one size)
import sys, os, functools, json
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18437/"
OUT = os.environ.get("OUT", "/tmp/ffqa/"); os.makedirs(OUT, exist_ok=True)
SIZES = [("ipad", 1024, 768, True, "-ipad"), ("iphone", 844, 390, True, "-iphone"), ("desktop", 1280, 800, False, "")]
if os.environ.get("ONLY"): SIZES = [s for s in SIZES if s[0] == os.environ["ONLY"]]
fails = []
def check(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
def ev(page, js): return page.evaluate(js)
def wait_for(page, js, ms=8000):
    for i in range(ms // 50):
        try:
            if page.evaluate(js): return True
        except Exception: pass
        page.wait_for_timeout(50)
    return False
# in-page logger: every frame, note when a line becomes fully typed and when the next line starts (real ms, performance.now)
LOGGER = """(() => { const log = window.__dlg = []; let key = null, full = false;
  const f = () => { const C = __FF.p2.cine; if (C) { const sc = C.scenes[C.si], L = sc && sc.lines[C.li], k = C.si + ':' + C.li;
      if (k !== key) { key = k; full = false; log.push({ ev: 'start', k, name: L ? (L.name || '') : '', text: L ? L.text : '', beat: L && L.beat != null ? L.beat : null, box: !document.getElementById('p2box').hidden, t: performance.now() }); }
      if (L && !full && C.n >= L.text.length) { full = true; log.push({ ev: 'typed', k, t: performance.now() }); } }
    else if (key !== 'done') { key = 'done'; log.push({ ev: 'done', t: performance.now() }); }
    window.__dlgRaf = requestAnimationFrame(f); };
  cancelAnimationFrame(window.__dlgRaf || 0); window.__dlgRaf = requestAnimationFrame(f); })()"""
def gaps(log):   # (line key, seconds from "fully typed" to the next line, expected seconds: 1.5 for a spoken line, beat/60 for a silent beat)
    out = []; beats = {e["k"]: e["beat"] for e in log if e["ev"] == "start"}
    for i, e in enumerate(log):
        if e["ev"] == "typed":
            nxt = next((x for x in log[i + 1:] if x["ev"] in ("start", "done")), None)
            if nxt: out.append((e["k"], (nxt["t"] - e["t"]) / 1000.0, (beats.get(e["k"]) or 90) / 60.0))
    return out
def gap_ok(g): return all(abs(s - want) <= 0.35 for _, s, want in g)
def gap_txt(g): return ", ".join(("%.2f" % s) + ("" if abs(want - 1.5) < 0.01 else "/beat %.1f" % want) for _, s, want in g)
def run_auto(page, label, start_js, n_lines, timeout_s):
    ev(page, "window.__done = 0"); ev(page, LOGGER); ev(page, start_js)
    ok = wait_for(page, "window.__done === 1", int(timeout_s * 1000))
    page.wait_for_timeout(150)   # let the logger see the end
    log = ev(page, "window.__dlg")
    g = gaps(log); starts = [e for e in log if e["ev"] == "start"]
    check(ok, "%s: plays to the end and goes on to what comes next with NO input" % label)
    check(len(starts) == n_lines, "%s: all %d lines / beats played (%d)" % (label, n_lines, len(starts)))
    check(len(g) == n_lines and gap_ok(g), "%s: ~1.5 s after each spoken line, beats run their length (%s)" % (label, gap_txt(g)))
    check(all(e["box"] == (e["beat"] is None) for e in starts), "%s: text box only for spoken lines (beats show just the picture)" % label)
    return log
with sync_playwright() as p:
    br = p.chromium.launch(args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"])
    for size, w, h, touch, sfx in SIZES:
        print("==", size)
        ctx = br.new_context(viewport={"width": w, "height": h}, has_touch=touch, device_scale_factor=2 if touch else 1)
        page = ctx.new_page(); errs = []; keys = []
        page.on("pageerror", lambda e: errs.append(str(e)))
        page.route("**/*firebase*", lambda r: r.abort()); page.route("**/*gstatic*", lambda r: r.abort()); page.route("**/*googleapis*", lambda r: r.abort())
        page.goto(BASE); page.wait_for_timeout(900)
        check(ev(page, "__FF.p2.P2_LINE_GAP") == 90, "line gap is 90 frames (1.5 s)")
        # 1) the Part 2 title -> Continue -> the cabin with Grandpa Reginald -> the village raid, untouched
        ev(page, "window.__done = 0; window.__FF.p2.p2GoTitle({ test: false, then: () => { window.__done = 1; } })")
        wait_for(page, "document.getElementById('p2tsaytext') && document.getElementById('p2tsaytext').textContent.length > 0", 9000)
        ev(page, "window.__FF.p2.p2TitleFinish()"); wait_for(page, "!!document.querySelector('.tcont')", 2000)
        ev(page, LOGGER)
        (page.locator(".tcont").tap(force=True) if touch else page.locator(".tcont").click(force=True))
        # count keydown / pointer input from here on: there must be none
        ev(page, "window.__inputs = 0; ['keydown','pointerdown','touchstart','mousedown'].forEach(t => document.addEventListener(t, () => window.__inputs++, true))")
        n_cab = ev(page, "__FF.p2.P2_SCENES.cabin.reduce((a, s) => a + s.lines.length, 0)"); n_raid = ev(page, "__FF.p2.P2_SCENES.raid.reduce((a, s) => a + s.lines.length, 0)")
        shot = False
        for _ in range(int(240 * 20)):
            if ev(page, "window.__done === 1"): break
            if not shot and ev(page, "document.getElementById('p2text') && document.getElementById('p2text').textContent.indexOf('young lad') >= 0"):
                page.wait_for_timeout(200); page.screenshot(path=OUT + "p2-cabin-chair" + sfx + ".png")
                if size == "ipad":
                    bb = page.locator("#p2cv").bounding_box()
                    page.screenshot(path=OUT + "p2-chair-closeup-ipad.png", clip={"x": bb["x"] + bb["width"] * 0.22, "y": bb["y"] + bb["height"] * 0.12, "width": bb["width"] * 0.30, "height": bb["height"] * 0.66})
                shot = True
            page.wait_for_timeout(50)
        page.wait_for_timeout(150); log = ev(page, "window.__dlg"); g = gaps(log); starts = [e for e in log if e["ev"] == "start"]
        check(ev(page, "window.__done === 1"), "cabin + raid: plays through and calls what comes next with no input")
        check(ev(page, "window.__inputs") == 0, "no key press or tap was sent during the scenes")
        check(len(starts) == n_cab + n_raid, "cabin + raid: all %d lines / beats played (%d)" % (n_cab + n_raid, len(starts)))
        cab = [x for x in g if x[0].startswith("0:")]
        check(len(cab) == n_cab and all(1.3 <= s <= 1.9 for _, s, _w in cab), "cabin (Rex <-> Grandpa Reginald): ~1.5 s between speakers (%s)" % gap_txt(cab))
        check(gap_ok(g), "raid: Bart's lines ~1.5 s, the silent beats run their length (%s)" % gap_txt([x for x in g if not x[0].startswith("0:")]))
        spoken = [e["text"] for e in starts if e["beat"] is None]
        check(not [t for t in spoken if any(w in t for w in ("carried her away", "swarmed into", "gangplank", "Stop! Bring back", "Somebody help me", "Let go of me", "sailed west"))], "raid: no caption lines and no box copies of the in-picture bubbles")
        check(sum(1 for t in spoken if t.startswith("HAR HAR") or t.startswith("Har har")) == 2, "raid: both of Bart's lines kept")
        names = [e["name"] for e in starts[:n_cab]]
        check(names == ["REX", "GRANDPA REGINALD"] * 3, "speakers alternate Rex / Grandpa Reginald")
        check(any(e["text"] == "Well done, my boy. That reminds me of an adventure I had when I was a young lad..." for e in starts), "Reginald: '...an adventure I had when I was a young lad...'")
        check(shot, "screenshot of the cabin with the rocking chair taken")
        # 2) every landmark transition and the ending
        for stop in range(1, 10):
            ok = ev(page, "(() => { try { return __FF.p2.p2TransScene(%d).length > 0; } catch (e) { return false; } })()" % stop)
            if not ok: continue
            n = ev(page, "__FF.p2.p2TransScene(%d).reduce((a, s) => a + s.lines.length, 0)" % stop)
            run_auto(page, "transition after landmark %d" % stop, "__FF.p2.p2Cine(__FF.p2.p2TransScene(%d), () => { window.__done = 1; })" % stop, n, 20 + n * 9)
        n_end = ev(page, "__FF.p2.P2_SCENES.ending.reduce((a, s) => a + s.lines.length, 0)")
        run_auto(page, "ending", "__FF.p2.p2Cine(__FF.p2.P2_SCENES.ending, () => { window.__done = 1; })", n_end, 20 + n_end * 9)
        # 3) a tap still skips ahead (finish typing, then the next line right away)
        ev(page, "window.__done = 0; __FF.p2.p2Cine(__FF.p2.P2_SCENES.cabin, () => { window.__done = 1; })")
        wait_for(page, "__FF.p2.cine && __FF.p2.cine.n > 2", 6000)
        (page.locator("#p2cv").tap(force=True) if touch else page.locator("#p2cv").click(force=True))
        check(ev(page, "__FF.p2.cine.n === __FF.p2.cine.scenes[0].lines[0].text.length && __FF.p2.cine.li === 0"), "tap during typing shows the whole line")
        (page.locator("#p2cv").tap(force=True) if touch else page.locator("#p2cv").click(force=True))
        check(ev(page, "__FF.p2.cine.li === 1"), "a second tap skips straight to the next speaker (no waiting)")
        hint = ev(page, "document.querySelector('#p2cine .ihint').textContent")
        check("go on" not in hint and not any(c.isdigit() for c in hint), "hint no longer asks for a tap and shows no timing (%r)" % hint)
        ev(page, "__FF.p2.p2CineFinish()")
        check(not errs, "no page errors %s" % errs[:2])
        ctx.close()
    br.close()
print("FAILS: %d" % len(fails)); [print(" -", f) for f in fails]; sys.exit(1 if fails else 0)
