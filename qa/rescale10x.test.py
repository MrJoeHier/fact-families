# Playwright QA (Joe t463u): the one-time 10x top-up on real load paths. Run (guest part works without Firebase):
#   cd firebase/tests && PATH=/workspace/ff-scoreboard-plan/emu-tools/node_modules/.bin:$PATH firebase emulators:exec --only auth,firestore --project demo-mvm --config ../firebase.json \
#     "python3 ../../qa/rescale10x.test.py http://127.0.0.1:PORT/"
# Emulators only (never the live project). Fake names only.
#  - guest: an old-format save is topped up once on load; reload / second load never adds again; the flag is saved; brand-new saves never get a top-up
#  - merge: two old copies merged -> no double; old + new copy -> no double
#  - no "Points update" message is shown for the top-up (Joe t476u: silent)
#  - signed in (emulator): an old ff_users save is topped up, the board row follows (rules accept), a second device / re-sign-in adds nothing
import sys, os, json, time, functools, urllib.request
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
ROOT = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:19541/").rstrip("/") + "/"
BASE = ROOT + "?emu=1&public=1"
AUTH = "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key"
FS = "http://127.0.0.1:8080/v1/projects/demo-mvm/databases/(default)/documents"
OUT = os.environ.get("OUT", "/tmp/ffrescale/"); os.makedirs(OUT, exist_ok=True)
fails = []
def check(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
def http(method, url, body=None):
    req = urllib.request.Request(url, method=method, data=json.dumps(body).encode() if body is not None else None, headers={"Content-Type": "application/json", "Authorization": "Bearer owner"})
    try:
        with urllib.request.urlopen(req, timeout=10) as r: t = r.read().decode(); return json.loads(t) if t else {}
    except urllib.error.HTTPError as e: return {"_error": e.code, "_body": e.read().decode()[:300]}
def fsval(v):
    if v is None: return {"nullValue": None}
    if isinstance(v, bool): return {"booleanValue": v}
    if isinstance(v, int): return {"integerValue": str(v)}
    return {"stringValue": str(v)}
def put(path, fields): return http("PATCH", FS + "/" + path, {"fields": {k: fsval(v) for k, v in fields.items()}})
def get(path):
    r = http("GET", FS + "/" + path)
    if "_error" in r or "fields" not in r: return None
    return {k: (int(v["integerValue"]) if "integerValue" in v else (None if "nullValue" in v else v.get("booleanValue", v.get("stringValue")))) for k, v in r["fields"].items()}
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

NOW = int(time.time() * 1000)
def old_rec(name="Old Test"):   # a save as the game wrote it BEFORE the change: 9 levels, 12 coins, mission not done
    paid = {}
    for s in (1, 2):
        for l in (1, 2, 3, 4): paid["lv:%d-%d" % (s, l)] = 1
    paid["lv:3-1"] = 1
    coins = {"1-1": [0, 1, 2], "1-2": [0, 1], "2-1": [0, 1, 2, 3], "3-1": [5, 6, 7]}
    base = 2 * (200 + 400 + 600 + 800) + 200 + 12 * 150
    return {"id": "x", "name": name, "v": 3, "map": 2, "pools": {}, "stats": {}, "coins": coins, "treasure": 12, "ts": NOW, "reach": NOW,
            "journey": {"v": 3, "op": 0, "stop": 3, "level": 2, "phase": "math", "lives": 0, "carry": 0, "lastCarry": 0, "done": False},
            "points": {"total": base + 9000, "paid": paid}}   # + 9000 of math points
EXTRA = 2 * (1800 + 3600 + 5400 + 7200) + 1800 + 12 * 350   # 42,000
OLD_TOTAL = 2 * 2000 + 200 + 1800 + 9000 + 0   # computed below instead
rec0 = old_rec(); OLD_TOTAL = rec0["points"]["total"]

try: urllib.request.urlopen("http://127.0.0.1:8080/", timeout=2)
except urllib.error.HTTPError: pass
except Exception: print("SKIP: the Firestore emulator isn't running"); sys.exit(0)
http("DELETE", "http://127.0.0.1:8080/emulator/v1/projects/demo-mvm/databases/(default)/documents")
http("DELETE", "http://127.0.0.1:9099/emulator/v1/projects/demo-mvm/accounts")

with sync_playwright() as p:
    br = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    VP = {"viewport": {"width": 1180, "height": 820}, "has_touch": True}
    errs = []
    print("== guest: old save topped up once")
    c = br.new_context(**VP); c.add_init_script("try { localStorage.setItem('ff.intro.v1', '1'); } catch (e) {}")
    pg = c.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(ROOT); pg.evaluate("localStorage.setItem('ff.guest.v2', %s)" % json.dumps(json.dumps(rec0)))
    pg.reload(); pg.wait_for_timeout(700); pg.evaluate("document.querySelectorAll('.tveil').forEach(v => v.remove()); __FF.setAnim(0); __FF.guest();")
    pts = pg.evaluate("__FF.points")
    check(pts == OLD_TOTAL + EXTRA, "9 levels + 12 coins: %d -> %d (+%d expected %d)" % (OLD_TOTAL, pts, pts - OLD_TOTAL, EXTRA))
    pg.wait_for_timeout(1500); check("Points update" not in pg.evaluate("document.body.innerText"), "the top-up is silent: no 'Points update' message (Joe t476u)")
    saved = pg.evaluate("JSON.parse(localStorage.getItem('ff.guest.v2')).points")
    check(saved["paid"].get("rescale10x") == 1 and saved["total"] == pts, "the flag and the new total are saved on the device")
    pg.evaluate("__FF.guest(); __FF.guest()"); check(pg.evaluate("__FF.points") == pts, "loading the save again in the same page adds nothing")
    pg.reload(); pg.wait_for_timeout(700); pg.evaluate("__FF.setAnim(0); __FF.guest();")
    check(pg.evaluate("__FF.points") == pts, "after a reload the total is the same (no second top-up)")
    pg.reload(); pg.wait_for_timeout(500); pg.evaluate("__FF.setAnim(0); __FF.guest(); __FF.Progress.earn(100, null, false); __FF.guest()")
    check(pg.evaluate("__FF.points") == pts + 100, "playing after the top-up works normally (+100) and is kept")
    c.close()

    print("== guest: a brand-new save is born flagged and is never topped up")
    c = br.new_context(**VP); c.add_init_script("try { localStorage.setItem('ff.intro.v1', '1'); } catch (e) {}")
    pg = c.new_page(); pg.goto(ROOT); pg.wait_for_timeout(600); pg.evaluate("document.querySelectorAll('.tveil').forEach(v => v.remove()); __FF.setAnim(0); __FF.reset(); __FF.guest();")
    check(pg.evaluate("__FF.Progress.cur.points.paid.rescale10x") == 1 and pg.evaluate("__FF.points") == 0, "fresh save: flag set at creation, 0 points")
    pg.evaluate("__FF.Progress.markCoin(1, 1, 0); __FF.Progress.earn(500, null, false); __FF.Progress.save(); __FF.guest()")
    check(pg.evaluate("__FF.points") == 500, "coin paid at the new 500, and a reload of the save adds no top-up (500 stays 500)")
    pg.evaluate("localStorage.setItem('ff.guest.v2', JSON.stringify({ name:'Guest', pools:{}, stats:{}, coins:{'1-1':[0,1]}, journey:null, ts: Date.now() }))")
    pg.reload(); pg.wait_for_timeout(600); pg.evaluate("__FF.setAnim(0); __FF.guest();")
    check(pg.evaluate("__FF.points") == 0, "an old save that never had points (coins only) gets the flag but no top-up (nothing was paid at the old amounts)")
    c.close()

    print("== teacher test / jump play never earns (unchanged)")
    c = br.new_context(**VP); c.add_init_script("try { localStorage.setItem('ff.intro.v1', '1'); } catch (e) {}")
    pg = c.new_page(); pg.goto(ROOT); pg.wait_for_timeout(600); pg.evaluate("document.querySelectorAll('.tveil').forEach(v => v.remove()); __FF.setAnim(0); __FF.reset(); __FF.guest(); Object.assign(__FF.J, { tp: 1 })")
    check(pg.evaluate("__FF.noPoints") and pg.evaluate("__FF.Progress.earn(500, null, false)") == 0, "a teacher-jump journey earns 0")
    c.close()

    print("== merge: no double top-up")
    c = br.new_context(**VP); c.add_init_script("try { localStorage.setItem('ff.intro.v1', '1'); } catch (e) {}")
    pg = c.new_page(); pg.goto(BASE); wait(pg, "!!window.__FF && !!__FF.FFCloud", 10000)
    r = pg.evaluate("""([a, b]) => { const F = __FF.FFCloud, A = JSON.parse(JSON.stringify(a)), B = JSON.parse(JSON.stringify(b)); B.coins = {}; B.points = { total: 3000, paid: { 'lv:1-1': 1 } };
      const m1 = F.mergeRecs(A, B); const m2 = F.mergeRecs(JSON.parse(JSON.stringify(m1)), B);
      const done = JSON.parse(JSON.stringify(a)); __FF.E.rescale10x(done);
      const m3 = F.mergeRecs(JSON.parse(JSON.stringify(done)), JSON.parse(JSON.stringify(a)));
      const m4 = F.mergeRecs(JSON.parse(JSON.stringify(done)), { coins: {}, points: { total: 1000, paid: { rescale10x: 1 } } });
      return { m1: m1.points.total, m1f: m1.points.paid.rescale10x, m2: m2.points.total, m3: m3.points.total, m4: m4.points.total, done: done.points.total }; }""", [rec0, rec0])
    top = OLD_TOTAL + EXTRA
    check(r["done"] == top and r["m1"] == top and r["m1f"] == 1, "old account copy + old guest copy: result is the topped-up total once (%s)" % r)
    check(r["m2"] == top, "merging the result again adds nothing")
    check(r["m3"] == top, "topped-up copy + untouched old copy of the same save: still the same total, not doubled (%s)" % r["m3"])
    check(r["m4"] == top, "topped-up copy + a new-scale guest copy: the larger total, nothing added")
    c.close()

    print("== signed in (emulator): old ff_users save is topped up once; board row follows")
    uid = account("qa_oldsave", "pass-old")
    put("users/" + uid, {"username": "qa_oldsave", "name": "QA Old"})
    rec = old_rec("QA Old"); rec["id"] = uid; rec["created"] = NOW - 1000
    put("ff_users/" + uid, {"username": "qa_oldsave", "name": "QA Old", "data": json.dumps(rec), "ts": NOW, "created": NOW - 1000})
    put("ff_board/" + uid, {"name": "QA Old", "stop": 3, "level": 2, "done": False, "points": OLD_TOTAL, "facts": 0, "reach": NOW, "ts": NOW, "hidden": False, "modName": None})
    def signin(page):
        page.goto(BASE); wait(page, "!!window.__FF && __FF.FFCloud.ready", 15000)
        page.evaluate("__FF.titleScreen({ skipAttract: true })"); page.evaluate("document.querySelectorAll('.tveil').forEach(v => v.remove())")
        page.locator("[data-act=signin]").first.click(force=True); wait(page, "!!document.getElementById('acform')", 8000)
        page.fill("#acname", "qa oldsave"); page.fill("#acpass", "pass-old"); page.click("#acform button[type=submit]")
        return wait(page, "__FF.Progress.mode === 'cloud' && !!__FF.FFCloud.user && __FF.G.screen === 'map'", 15000)
    c1 = br.new_context(**VP); c1.add_init_script("try { localStorage.setItem('ff.intro.v1', '1'); } catch (e) {}")
    d1 = c1.new_page(); d1.on("pageerror", lambda e: errs.append(str(e)))
    check(signin(d1), "QA Old signs in on device 1")
    check(d1.evaluate("__FF.points") == OLD_TOTAL + EXTRA, "points topped up to %d (+%d)" % (OLD_TOTAL + EXTRA, EXTRA))
    d1.wait_for_timeout(1500); check("Points update" not in d1.evaluate("document.body.innerText"), "signed in: the top-up is silent, no 'Points update' message (Joe t476u)")
    d1.evaluate("__FF.Progress.sync(); 0")
    t0 = time.time(); row = None
    while time.time() - t0 < 8:
        row = get("ff_board/" + uid)
        if row and row["points"] == OLD_TOTAL + EXTRA: break
        time.sleep(0.25)
    check(row and row["points"] == OLD_TOTAL + EXTRA, "the board row was raised and the emulator rules accepted it (%s)" % (row and row["points"]))
    sd = {}
    for _ in range(40):
        saved = get("ff_users/" + uid); sd = json.loads(saved["data"]) if saved else {}
        if sd.get("points", {}).get("paid", {}).get("rescale10x") == 1: break
        time.sleep(0.25)
    check(sd.get("points", {}).get("paid", {}).get("rescale10x") == 1 and sd["points"]["total"] == OLD_TOTAL + EXTRA, "the cloud save carries the flag and the new total")
    d1.screenshot(path=OUT + "rescale-map-after-topup.png")
    c1.close()
    c2 = br.new_context(**VP); c2.add_init_script("try { localStorage.setItem('ff.intro.v1', '1'); } catch (e) {}")
    d2 = c2.new_page(); check(signin(d2), "same account signs in on device 2 (fresh browser)")
    check(d2.evaluate("__FF.points") == OLD_TOTAL + EXTRA, "device 2: same total, no second top-up (%s)" % d2.evaluate("__FF.points"))
    d2.evaluate("__FF.Progress.sync(); 0"); time.sleep(1)
    d2.reload(); d2.wait_for_timeout(1500)
    check((get("ff_board/" + uid) or {}).get("points") == OLD_TOTAL + EXTRA, "board row unchanged after another sync")
    c2.close()
    check(not errs, "no page errors %s" % errs[:2])
    br.close()
print("\n%d failure(s)" % len(fails)); sys.exit(1 if fails else 0)
