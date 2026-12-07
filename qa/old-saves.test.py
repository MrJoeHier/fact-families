# Playwright QA (Joe t446u-t448u): device saves from before Joe's score clear are removed once, and never pushed back up.
# Runs against the Firebase EMULATORS only (never the live project). Fake names only.
#   firebase emulators:start --only auth,firestore --project demo-mvm --config firebase/firebase.json ; python3 qa/old-saves.test.py http://127.0.0.1:PORT/
import sys, json, time, functools, urllib.request
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
ROOT = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:19531/").rstrip("/") + "/"
BASE = ROOT + "?emu=1&public=1"
AUTH = "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key"
FS = "http://127.0.0.1:8080/v1/projects/demo-mvm/databases/(default)/documents"
fails = []
def check(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
def http(method, url, body=None):
    req = urllib.request.Request(url, method=method, data=json.dumps(body).encode() if body is not None else None, headers={"Content-Type": "application/json", "Authorization": "Bearer owner"})
    try:
        with urllib.request.urlopen(req, timeout=10) as r: t = r.read().decode(); return json.loads(t) if t else {}
    except urllib.error.HTTPError as e: return {"_error": e.code}
def get(path):
    r = http("GET", FS + "/" + path)
    return None if ("_error" in r or "fields" not in r) else r["fields"]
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
uidA = account("qa_oldsave", "pass-oldsave")
http("PATCH", FS + "/users/" + uidA, {"fields": {"username": {"stringValue": "qa_oldsave"}, "name": {"stringValue": "QA Oldsave"}}})
REC = lambda ts, pts: "{id:%s,name:'QA Oldsave',v:3,map:2,pools:{},journey:Object.assign(__FF.E.newJourney(),{stop:4,level:2}),stats:{},ts:%s,treasure:9,points:{total:%d,paid:{}}}" % ("'%s'" % uidA, ts, pts)
CUT = "__FF.FFCloud.SAVE_CUTOFF"
MVM = "localStorage.getItem('mvm.guest.v1') === 'LD-guest' && localStorage.getItem('mvm.acct.v1') === 'LD-acct' && localStorage.getItem('mvm.players.v1') === 'LD-players'"
with sync_playwright() as p:
    br = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    ctx = br.new_context(viewport={"width": 1280, "height": 800}); page = ctx.new_page(); errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(BASE); wait(page, "!!window.__FF && __FF.FFCloud.ready")
    cutoff = page.evaluate(CUT); print("   cutoff", cutoff)
    print("== a device holding saves from the ~11 AM session (before the cutoff)")
    old = cutoff - 3 * 3600 * 1000
    page.evaluate("""() => { localStorage.removeItem('ff.purge.v1');
      localStorage.setItem('ff.acct.v1', JSON.stringify({ uid: '%s', rec: %s }));
      localStorage.setItem('ff.guest.v2', JSON.stringify(%s));
      localStorage.setItem('mvm.guest.v1', 'LD-guest'); localStorage.setItem('mvm.acct.v1', 'LD-acct'); localStorage.setItem('mvm.players.v1', 'LD-players');
      localStorage.setItem('ff.settings.v1', JSON.stringify({ sound: false })); localStorage.setItem('ff.intro.v1', '1'); }""" % (uidA, REC(old, 5200), REC(old, 4000)))
    page.goto(BASE); wait(page, "!!window.__FF && __FF.FFCloud.ready")
    st = page.evaluate("({acct: localStorage.getItem('ff.acct.v1'), guest: localStorage.getItem('ff.guest.v2'), flag: localStorage.getItem('ff.purge.v1'), purged: __FF.FFCloud.PURGED, settings: localStorage.getItem('ff.settings.v1'), intro: localStorage.getItem('ff.intro.v1')})")
    check(st["acct"] is None and st["guest"] is None, "old ff.acct.v1 and ff.guest.v2 removed on load (%s)" % st["purged"])
    check(st["flag"] == str(cutoff), "one-time flag ff.purge.v1 set to the cutoff")
    check(page.evaluate(MVM), "Long Division's mvm.* keys untouched")
    check(st["settings"] and st["intro"] == "1", "ff.settings.v1 / ff.intro.v1 untouched")
    print("== signing in on that device: the old points are not pushed back up")
    page.evaluate("__FF.titleScreen({ skipAttract: true })"); page.evaluate("document.querySelectorAll('.tveil').forEach(v => v.remove())")
    page.locator("[data-act=signin]").first.click(force=True); wait(page, "!!document.getElementById('acform')", 8000)
    page.fill("#acname", "qa oldsave"); page.fill("#acpass", "pass-oldsave"); page.click("#acform button[type=submit]")
    check(wait(page, "__FF.Progress.mode === 'cloud' && __FF.G.screen === 'map'", 15000), "signed in -> map")
    check(page.evaluate("(__FF.Progress.cur.points || {}).total || 0") == 0 and page.evaluate("__FF.J.stop") == 1, "starts fresh: 0 points, landmark 1")
    page.evaluate("__FF.Progress.sync()"); time.sleep(2.5)
    u = get("ff_users/" + uidA); b = get("ff_board/" + uidA)
    pts = json.loads(u["data"]["stringValue"]).get("points", {}).get("total", 0) if u else None
    check(b is None and (u is None or pts == 0), "nothing old in the cloud: no ff_board row, ff_users has 0 points (%s)" % pts)
    print("== the Firebase sign-in survives a clean-up (remembered sign-in, old offline copy)")
    page.evaluate("""() => { localStorage.removeItem('ff.purge.v1'); localStorage.setItem('ff.acct.v1', JSON.stringify({ uid: '%s', rec: %s })); }""" % (uidA, REC(old, 7000)))
    page.goto(BASE); wait(page, "!!window.__FF && __FF.FFCloud.ready")
    signed = wait(page, "!!__FF.FFCloud.user", 8000); cache = page.evaluate("localStorage.getItem('ff.acct.v1')")
    check(signed and (cache is None or json.loads(cache)["rec"]["ts"] >= cutoff), "still signed in after the clean-up; the old offline copy is gone (signed=%s cache=%s)" % (signed, (cache or "")[:80]))
    got = page.evaluate("__FF.FFCloud.loadMine().then(g => ((g && g.rec && g.rec.points) || {}).total || 0)")
    check(got == 0, "loadMine: the account's cloud save (0 points), not the old 7,000 (%s)" % got)
    print("== a fresh save made after the cutoff survives")
    page.evaluate("""() => { localStorage.removeItem('ff.purge.v1'); const n = Date.now();
      localStorage.setItem('ff.acct.v1', JSON.stringify({ uid: '%s', rec: Object.assign(%s, { ts: n }) }));
      localStorage.setItem('ff.guest.v2', JSON.stringify(Object.assign(%s, { ts: n }))); }""" % (uidA, REC(0, 300), REC(0, 200)))
    page.goto(BASE); wait(page, "!!window.__FF && __FF.FFCloud.ready")
    check(page.evaluate("localStorage.getItem('ff.acct.v1') !== null && localStorage.getItem('ff.guest.v2') !== null"), "post-cutoff ff.acct.v1 and ff.guest.v2 kept")
    got = page.evaluate("__FF.FFCloud.loadMine().then(g => ((g && g.rec && g.rec.points) || {}).total || 0)")
    check(got == 300, "a post-cutoff offline copy still wins over an older cloud save (%s)" % got)
    print("== no timestamp = discarded; and the clean-up runs only once")
    page.evaluate("""() => { localStorage.removeItem('ff.purge.v1'); localStorage.setItem('ff.guest.v2', JSON.stringify({ id: 'guest', v: 3, points: { total: 999 } })); }""")
    page.goto(BASE); wait(page, "!!window.__FF && __FF.FFCloud.ready")
    check(page.evaluate("localStorage.getItem('ff.guest.v2')") is None, "a guest save with no time on it is removed")
    page.evaluate("localStorage.setItem('ff.guest.v2', JSON.stringify(%s))" % REC(old, 50))
    page.goto(BASE); wait(page, "!!window.__FF && __FF.FFCloud.ready")
    check(page.evaluate("localStorage.getItem('ff.guest.v2')") is not None, "flag set: the clean-up does not run again on this device")
    check(page.evaluate(MVM), "mvm.* still untouched")
    check(not errs, "no page errors %s" % errs[:3])
    br.close()
print("FAILS:", len(fails)); [print(" -", f) for f in fails]
sys.exit(1 if fails else 0)
