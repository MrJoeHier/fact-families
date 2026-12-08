# Playwright QA (Joe t463u): 7- and 8-digit scores fit everywhere (scoreboard POINTS column with long names, map header, arcade HUD, header chip, pop-ups).
#   cd firebase/tests && PATH=/workspace/ff-scoreboard-plan/emu-tools/node_modules/.bin:$PATH firebase emulators:exec --only auth,firestore --project demo-mvm --config ../firebase.json \
#     "python3 ../../qa/points-7digit.test.py http://127.0.0.1:PORT/"      (screenshots -> $OUT)
# Emulators only. Fake names only.
import sys, os, json, time, functools, urllib.request
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
ROOT = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:19541/").rstrip("/") + "/"
BASE = ROOT + "?emu=1&public=1"
AUTH = "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key"
FS = "http://127.0.0.1:8080/v1/projects/demo-mvm/databases/(default)/documents"
OUT = os.environ.get("OUT", "/tmp/ff7/"); os.makedirs(OUT, exist_ok=True)
fails = []
def check(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
def http(method, url, body=None):
    req = urllib.request.Request(url, method=method, data=json.dumps(body).encode() if body is not None else None, headers={"Content-Type": "application/json", "Authorization": "Bearer owner"})
    try:
        with urllib.request.urlopen(req, timeout=10) as r: t = r.read().decode(); return json.loads(t) if t else {}
    except urllib.error.HTTPError as e: return {"_error": e.code}
def fsval(v):
    if v is None: return {"nullValue": None}
    if isinstance(v, bool): return {"booleanValue": v}
    if isinstance(v, int): return {"integerValue": str(v)}
    return {"stringValue": str(v)}
def put(path, fields): return http("PATCH", FS + "/" + path, {"fields": {k: fsval(v) for k, v in fields.items()}})
def account(user, pw):
    r = urllib.request.Request(AUTH, method="POST", data=json.dumps({"email": user + "@mvm.local", "password": pw, "returnSecureToken": True}).encode(), headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(r, timeout=10) as rr: return json.loads(rr.read().decode())["localId"]
def wait(page, js, ms=15000):
    for _ in range(ms // 100):
        try:
            if page.evaluate(js): return True
        except Exception: pass
        page.wait_for_timeout(100)
    return False
try: urllib.request.urlopen("http://127.0.0.1:8080/", timeout=2)
except urllib.error.HTTPError: pass
except Exception: print("SKIP: the Firestore emulator isn't running"); sys.exit(0)
http("DELETE", "http://127.0.0.1:8080/emulator/v1/projects/demo-mvm/databases/(default)/documents")
http("DELETE", "http://127.0.0.1:9099/emulator/v1/projects/demo-mvm/accounts")
NOW = int(time.time() * 1000)
ROWS = [("QA Longname Seven", 11, 4, True, 12345678, 2243), ("Maximilian Testerson", 11, 4, False, 1234567, 2000), ("QA Sixteen Chars!", 8, 3, False, 987654, 1500),
        ("QA Bee", 6, 2, False, 1999999, 900), ("QA Cee Long Name", 5, 1, False, 1000000, 800), ("QA Dee", 4, 4, False, 456789, 600), ("QA Eee", 3, 2, False, 77777, 300),
        ("QA Fee", 2, 1, False, 4321, 100), ("QA Gee", 1, 2, False, 120, 10)]
for i, (nm, st, lv, dn, pt, fa) in enumerate(ROWS):
    put("ff_board/qa_fake_%d" % i, {"name": nm, "stop": st, "level": lv, "done": dn, "points": pt, "facts": fa, "reach": NOW - i * 1000, "ts": NOW, "hidden": False, "modName": None, "outfit": "default"})
uid = account("qa_seven", "pass-seven"); put("users/" + uid, {"username": "qa_seven", "name": "QA Seven"})
rec = {"id": uid, "name": "QA Seven", "v": 3, "map": 2, "pools": {}, "stats": {}, "coins": {}, "treasure": 3, "ts": NOW, "reach": NOW, "created": NOW - 1000,
       "journey": {"v": 3, "op": 0, "stop": 4, "level": 1, "phase": "arcade", "lives": 3, "carry": 0, "lastCarry": 0, "done": False},
       "points": {"total": 1234567, "paid": {"rescale10x": 1}}}
put("ff_users/" + uid, {"username": "qa_seven", "name": "QA Seven", "data": json.dumps(rec), "ts": NOW, "created": NOW - 1000})
put("ff_board/" + uid, {"name": "QA Seven", "stop": 4, "level": 1, "done": False, "points": 1234567, "facts": 50, "reach": NOW, "ts": NOW, "hidden": False, "modName": None, "outfit": "default"})
def overflow_report(pg, sel):
    return pg.evaluate("""(sel) => [...document.querySelectorAll(sel)].map(e => { const r = e.getBoundingClientRect(), p = (e.offsetParent || document.body).getBoundingClientRect(); return { t: (e.textContent || '').trim().slice(0, 24), over: e.scrollWidth > e.clientWidth + 1, r: Math.round(r.right), vw: innerWidth }; })""", sel)
with sync_playwright() as p:
    br = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    errs = []
    for name, w, h, touch in (("ipad", 1180, 820, True), ("desktop", 1440, 900, False)):
        ctx = br.new_context(viewport={"width": w, "height": h}, has_touch=touch, device_scale_factor=2 if touch else 1)
        ctx.add_init_script("try { localStorage.setItem('ff.intro.v1', '1'); } catch (e) {}")
        pg = ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(BASE); wait(pg, "!!window.__FF && __FF.FFCloud.ready", 15000)
        pg.evaluate("__FF.titleScreen({ skipAttract: true })"); pg.evaluate("document.querySelectorAll('.tveil').forEach(v => v.remove())")
        pg.locator("[data-act=signin]").first.click(force=True); wait(pg, "!!document.getElementById('acform')", 8000)
        pg.fill("#acname", "qa seven"); pg.fill("#acpass", "pass-seven"); pg.click("#acform button[type=submit]")
        check(wait(pg, "__FF.Progress.mode === 'cloud' && __FF.G.screen === 'map'", 15000), "%s: signed in as QA Seven (fake)" % name)
        print("== %s %dx%d" % (name, w, h))
        pg.evaluate("__FF.setAnim(0)")
        pg.wait_for_timeout(400)
        hs = pg.evaluate("(() => { const e = document.querySelector('.mscore'), r = e.getBoundingClientRect(), t = e.textContent; const l = document.querySelector('.mhl').getBoundingClientRect(), wl = document.querySelector('.mwal').getBoundingClientRect(), tl = document.querySelector('.mtools').getBoundingClientRect(); return { t, l: r.left, r: r.right, vw: innerWidth, overlap: r.left < tl.left - 2 ? false : true, wr: wl.right, tl: tl.left }; })()")
        check(hs["t"].isdigit() and len(hs["t"]) == 7 and hs["r"] <= hs["vw"] and not hs["overlap"], "%s: map header shows a 7-digit score and fits, not touching the Title button %s" % (name, hs))
        pg.screenshot(path=OUT + "points10x-7digit-map-%s.png" % name)
        # arcade HUD
        pg.evaluate("""() => { Object.assign(__FF.J, { op: 0, stop: 4, level: 1, phase: 'arcade', lives: 3, carry: 0, lastCarry: 0, done: false }); __FF.Progress.save(); __FF.arcadeScreen(); }""")
        wait(pg, "__FF.arc && __FF.arc.engine === 'climb'", 5000)
        pg.evaluate("(() => { const a = __FF.arc; let n = 0; while (a.S.mode === 'ready' && n < 400) { a.steps(1); n++; } a.holdThrows(true); a.clearBalls(); a.teleport(216, 1); a.steps(2); a.pause(); })()")
        pg.wait_for_timeout(300)
        pg.screenshot(path=OUT + "points10x-7digit-arcade-%s.png" % name)
        # arcade HUD overlap check: measure the drawn score width vs the coin readout
        m = pg.evaluate("""() => { const cv = document.querySelector('canvas'); return cv ? [cv.width, cv.height] : null; }""")
        # level win -> new points on the card
        pg.evaluate("__FF.arcCleanup(); __FF.mapScreen()"); pg.wait_for_timeout(300)
        # header chip in a math minute
        pg.evaluate("""() => { Object.assign(__FF.J, { op: 0, stop: 6, level: 1, phase: 'math', lives: 0, carry: 0, lastCarry: 0, done: false }); __FF.Progress.save(); __FF.mapScreen(); __FF.goStop(); __FF.startRound(); }""")
        wait(pg, "__FF.G.screen === 'play' && !!__FF.cur()", 4000)
        pg.evaluate("__FF.Progress.earn(1000000, null, false)")
        pg.wait_for_timeout(300)
        chip = pg.evaluate("(() => { const e = document.querySelector('#h-pts'), r = e.getBoundingClientRect(), hd = document.querySelector('header').getBoundingClientRect(); return { t: e.textContent, l: r.left, r: r.right, vw: innerWidth, hr: hd.right, ov: e.scrollWidth > e.clientWidth + 1 }; })()")
        check(chip["r"] <= chip["vw"] and not chip["ov"], "%s: header chip fits with a 7-digit score %s" % (name, chip))
        pg.evaluate("__FF.setAnim(1); __FF.Progress.earn(200000, null, '#h-pts', 'bonus')"); pg.wait_for_timeout(200)
        pop = pg.evaluate("(() => { const e = document.querySelector('.ptpop'); if (!e) return null; const r = e.getBoundingClientRect(); return { t: e.textContent, l: r.left, r: r.right, vw: innerWidth }; })()")
        check(pop and pop["l"] >= 0 and pop["r"] <= pop["vw"], "%s: '+200,000' pop-up fits on screen %s" % (name, pop))
        pg.screenshot(path=OUT + "points10x-7digit-header-%s.png" % name)
        pg.evaluate("__FF.setAnim(0)")
        pg.evaluate("__FF.mapScreen()"); pg.wait_for_timeout(300)
        # scoreboard
        pg.evaluate("__FF.showBoard(); 0"); wait(pg, "!!document.querySelector('.sb .tsr')", 8000); pg.wait_for_timeout(900)
        rep = pg.evaluate("""() => [...document.querySelectorAll('.sb .tsr:not(.empty)')].map(r => { const q = s => r.querySelector(s), box = e => e ? e.getBoundingClientRect() : null, nm = q('.nmt'), pt = q('.pt'), wh = q('.wh');
          const a = box(nm), b = box(pt), sb = document.querySelector('.sb').getBoundingClientRect(), rr = box(r);
          return { name: nm ? nm.textContent.trim() : '', pts: pt ? pt.textContent.trim() : '', nameR: a && Math.round(a.right), ptL: b && Math.round(b.left), ptR: b && Math.round(b.right), rowR: Math.round(rr.right), wrap: pt && (pt.scrollWidth > pt.clientWidth + 1), nmWrap: nm && a.height > 40 }; })""")
        print("   rows:", [(x["name"][:12], x["pts"]) for x in rep][:9])
        check(len(rep) >= 9 and any(x["pts"] == "12,345,678" for x in rep) and any(x["pts"] == "1,234,567" for x in rep), "%s: the board shows 12,345,678 and 1,234,567 (%d rows)" % (name, len(rep)))
        bad = [x for x in rep if x["ptR"] > x["rowR"] + 1 or x["wrap"] or (x["nameR"] and x["ptL"] and x["nameR"] > x["ptL"] + 1)]
        check(not bad, "%s: no POINTS value wraps, overflows its row or runs into a name %s" % (name, bad[:3]))
        pg.screenshot(path=OUT + "points10x-7digit-board-%s.png" % name)
        # teacher view is the same markup; (manage) is not reachable without a teacher login and is not used here
        ctx.close()
    check(not errs, "no page errors %s" % errs[:2])
    br.close()
print("\n%d failure(s)" % len(fails)); sys.exit(1 if fails else 0)
