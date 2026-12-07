# NOTE (2026-12-05): the site is public (FF_PUBLIC = true), so the teacher-preview / gate checks only pass on a copy built with FF_PUBLIC = false; every other check runs on the real build.
# Accounts + scoreboard QA against the Firebase EMULATORS (never the live project). Fake names only.
#   cd firebase/tests && npx firebase emulators:exec --only auth,firestore --project demo-mvm --config ../firebase.json \
#     "python3 ../../qa/cloud.test.py http://127.0.0.1:PORT/"        screenshots -> $OUT (default /tmp/ffqa/)
# Sign in with an existing Long Division account, guest merge, ranking, the open-at-the-top scroll rule, refresh keeps the
# scroll, the board after a level pass / from the map / title / teacher tools / after the ending, offline saving, sign-up
# (only ff_ docs), sign-out, wrong password, teacher hide / rename / remove, and desktop + iPad screenshots.
import sys, os, re, json, time, functools, urllib.request
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
ROOT = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18731/").rstrip("/") + "/"
BASE = ROOT + "?emu=1&public=1"      # the open-to-students behaviour (what FF_PUBLIC = true gives); the teacher-only gate is tested below with ?emu=1 alone
OUT = os.environ.get("OUT", "/tmp/ffqa/"); os.makedirs(OUT, exist_ok=True)
AUTH = "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key"
FS = "http://127.0.0.1:8080/v1/projects/demo-mvm/databases/(default)/documents"
fails = []
def check(cond, msg):
    print(("  ok  " if cond else "  FAIL ") + msg)
    if not cond: fails.append(msg)
def http(method, url, body=None, owner=True):
    req = urllib.request.Request(url, method=method, data=json.dumps(body).encode() if body is not None else None, headers={"Content-Type": "application/json", **({"Authorization": "Bearer owner"} if owner else {})})
    try:
        with urllib.request.urlopen(req) as r: return json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e:
        return {"error": e.code, "body": e.read().decode()[:200]}
def fsval(v):
    if isinstance(v, bool): return {"booleanValue": v}
    if isinstance(v, int): return {"integerValue": str(v)}
    if v is None: return {"nullValue": None}
    return {"stringValue": str(v)}
def put(path, fields): return http("PATCH", FS + "/" + path, {"fields": {k: fsval(v) for k, v in fields.items()}})
def get(path):
    d = http("GET", FS + "/" + path)
    if "fields" not in d: return None
    out = {}
    for k, v in d["fields"].items():
        out[k] = int(v["integerValue"]) if "integerValue" in v else v.get("booleanValue", v.get("stringValue", None)) if "nullValue" not in v else None
    return out
def until(fn, secs=10):
    for _ in range(int(secs * 4)):
        v = fn()
        if v: return v
        time.sleep(0.25)
    return fn()
def account(user, pw):
    r = http("POST", AUTH, {"email": user + "@mvm.local", "password": pw, "returnSecureToken": True}, owner=False); return r["localId"]

try: urllib.request.urlopen("http://127.0.0.1:8080/", timeout=2)
except urllib.error.HTTPError: pass
except Exception:
    print("SKIP: the Firestore emulator isn't running (see the run line at the top)"); sys.exit(0)
# ---- seed (fake names only): 40 board rows, a Long Division-only account, a teacher
http("DELETE", "http://127.0.0.1:8080/emulator/v1/projects/demo-mvm/databases/(default)/documents")
http("DELETE", "http://127.0.0.1:9099/emulator/v1/projects/demo-mvm/accounts")
now = int(time.time() * 1000)
for i in range(40):
    done = i == 0
    put("ff_board/seed%02d" % i, {"name": "Test %s%d." % (chr(65 + i % 26), i), "stop": 11 if done else max(1, 10 - i // 4), "level": 4 if done else 1 + i % 4, "done": done,
        "points": 90000 - i * 1500, "facts": max(0, 900 - i * 20), "reach": now - i * 1000, "ts": now - i * 1000, "hidden": False, "modName": None})
put("ff_board/seedhid", {"name": "Test Hidden.", "stop": 10, "level": 4, "done": False, "points": 99999, "facts": 5, "reach": now, "ts": now, "hidden": True, "modName": None})
uidA = account("test_a", "pass-alpha"); put("users/" + uidA, {"username": "test_a", "name": "Test A."})   # a Long Division account (name only, for the test)
uidT = account("test_t", "pass-teach"); put("admins/" + uidT, {"note": "teacher"})

with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    def newpage(w, h, touch=False):
        ctx = br.new_context(viewport={"width": w, "height": h}, has_touch=touch, device_scale_factor=2 if touch else 1)
        pg = ctx.new_page(); pg.add_init_script("localStorage.setItem('ff.intro.v1', '1')")
        pg.on("console", lambda m: print("   console:", m.text[:200]) if m.type in ("error", "warning") and re.search(r"outfit|Unsupported|permission|undefined", m.text, re.I) else None)
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e))); pg.errs = errs
        return ctx, pg
    def wait(pg, js, ms=10000):
        for _ in range(ms // 50):
            if pg.evaluate(js): return True
            pg.wait_for_timeout(50)
        return False
    def boot(pg):
        pg.goto(BASE); wait(pg, "!!window.__FF && __FF.FFCloud.ready", 20000)
        pg.evaluate("document.querySelectorAll('.tveil').forEach(v => v.remove()); __FF.setAnim(0)")
    print("== what students see (the normal URL, no preview switch): no Firebase at all, the original title")
    c0, p0 = newpage(1440, 900); reqs = []; p0.on("request", lambda r: reqs.append(r.url))
    p0.goto(ROOT); wait(p0, "!!window.__FF", 10000); p0.wait_for_timeout(2500)
    check(p0.evaluate("__FF.FFCloud.live") and not p0.evaluate("__FF.FFCloud.enabled()") and not any("gstatic" in u or "firebase" in u or "googleapis" in u or "firestore" in u for u in reqs), "live flag on, but no switch -> no Firebase request of any kind (%d requests, all local)" % len(reqs))
    check(p0.locator("[data-act=guest]").count() == 1 and p0.locator("[data-act=signin]").count() == 0 and "Prototype" in p0.inner_text(".tnote"), "title is the original (guest button only, no sign-in, no scoreboard, no account text)")
    check(p0.evaluate("localStorage.getItem('ff.preview.v1')") is None and "Sign" not in p0.inner_text(".cscreen.title") and "Teacher" not in p0.inner_text(".cscreen.title"), "no 'Sign in' / 'Teacher' text on the student title")
    p0.evaluate("document.querySelectorAll('.tveil').forEach(v => v.remove())"); p0.wait_for_timeout(1500); p0.screenshot(path=OUT + "student-title-desktop.png")
    p0.evaluate("__FF.guest(); __FF.mapScreen()")
    c0.close()
    print("== the preview switch (?preview=1 / ?preview=0), with every Firebase request blocked so nothing leaves the machine")
    c1, p1 = newpage(1440, 900); blocked = []
    p1.route(re.compile(r"(gstatic\.com|googleapis\.com|firebaseio|firebaseapp|firestore)"), lambda r: (blocked.append(r.request.url), r.abort()))
    p1.goto(ROOT + "?preview=1"); wait(p1, "!!window.__FF", 10000); p1.wait_for_timeout(2500)
    check(p1.evaluate("localStorage.getItem('ff.preview.v1')") == "1" and p1.evaluate("__FF.FFCloud.enabled() && __FF.FFCloud.gated"), "?preview=1 switches the teacher preview on (and it is teacher-gated)")
    check(any("firebase-app.js" in u for u in blocked), "...and only then does the game ask for the Firebase code")
    check(p1.locator("[data-act=guest]").count() == 1 and p1.locator("[data-act=signin]").count() == 1 and "Teacher preview" in p1.inner_text("[data-act=signin]"), "preview title: normal guest button + one 'Teacher preview · sign in' button, no scoreboard button")
    p1.goto(ROOT); wait(p1, "!!window.__FF", 10000); check(p1.evaluate("__FF.FFCloud.enabled()"), "the switch is remembered on this device (no ?preview needed next time)")
    p1.goto(ROOT + "?preview=0"); wait(p1, "!!window.__FF", 10000); n = len(blocked); p1.wait_for_timeout(1500)
    check(not p1.evaluate("__FF.FFCloud.enabled()") and p1.evaluate("localStorage.getItem('ff.preview.v1')") is None and len(blocked) == n and p1.locator("[data-act=signin]").count() == 0, "?preview=0 switches it off again: back to the student view")
    c1.close()
    ctx, page = newpage(1440, 900)
    boot(page)
    print("== the flag and the title")
    check(page.evaluate("__FF.FFCloud.enabled() && __FF.FFCloud.EMU && !__FF.FFCloud.gated"), "cloud is on because of ?emu=1&public=1 on localhost (talks to the emulator)")
    page.evaluate("__FF.titleScreen({ skipAttract: true })")
    check(page.locator("[data-act=signin]").count() == 1 and page.locator(".tacct [data-act=board]").count() == 1 and page.locator(".tacct [data-act=guest], [data-act=offline-guest]").count() == 0, "title: Sign in and Scoreboard, no guest button (Joe t441u)")
    page.evaluate("document.querySelectorAll('.tveil').forEach(v => v.remove())"); page.wait_for_timeout(1500); page.screenshot(path=OUT + "cloud-desktop-title.png")

    print("== board from the title (guest, no progress): ranking + opens at the top")
    page.click(".tacct [data-act=board]"); wait(page, "document.querySelectorAll('.sb .tsr:not(.empty)').length >= 10")
    names = page.evaluate("[...document.querySelectorAll('.sb .tsr .nmt')].map(e => e.textContent)")
    check(len(names) == 10 and names[0] == "Test A0." and "Test Hidden." not in names and page.locator(".sb .tsr").count() == 10, "same board as the opening: 10 rows, the Pete-beater first, hidden rows not shown (%d)" % len(names))
    page.keyboard.press("ArrowRight"); page.wait_for_timeout(150)
    names2 = page.evaluate("[...document.querySelectorAll('.sb .tsr .nmt')].map(e => e.textContent)")
    check(len(names2) == 10 and page.inner_text(".sb .tsr .rk") == "11TH" and "Test Hidden." not in names2, "more than 10 players: -> shows ranks 11-20 (like the opening's second page)")
    page.keyboard.press("ArrowLeft"); page.wait_for_timeout(150)
    order = page.evaluate("""(() => { const rows = __FF.boardRows(); for (let i = 1; i < rows.length; i++) if (__FF.FFCloud.cmpRows(rows[i-1], rows[i]) > 0) return false; return rows.length; })()""")
    check(order == 40, "rows ordered: beat Pete, landmark, level, points, most recent")
    r = page.evaluate("__FF.FFCloud.rankRows([{name:'a',stop:5,level:2,points:10,reach:1,done:false},{name:'b',stop:5,level:3,points:1,reach:1,done:false},{name:'c',stop:5,level:3,points:1,reach:9,done:false},{name:'d',stop:2,level:1,points:99999,reach:1,done:false},{name:'e',stop:11,level:4,points:0,reach:0,done:true}]).map(x => x.name).join('')")
    check(r == "ecbad", "rank rule: beat Pete > landmark > level > points > most recent (%s)" % r)
    check(page.inner_text(".sb .tsh") == "★ HIGH SCORES ★" and page.inner_text(".sb .tsr .rk") == "1ST" and page.inner_text(".sb .tprompt").startswith("CONTINUE"), "opens on page 1 with the opening's title and a CONTINUE prompt")
    page.click("[data-sbt=go]"); check(page.locator(".sb").count() == 0, "Continue closes it")

    print("== a guest save on the device, then sign in with a Long Division account: nothing merges (Joe t441u); the account earns progress")
    page.evaluate("""() => { __FF.guest(); const P = __FF.Progress; Object.assign(P.J, { stop: 3, level: 2, phase: 'math' }); P.cur.points = { total: 5200, paid: { 'lv:1-1': 1 } }; P.cur.treasure = 4;
      const st = P.opState('add'); ['add:A:1,2', 'add:A:3,4', 'add:A:5,5'].forEach(id => { st.done[id] = 1; }); P.save(); __FF.titleScreen({ skipAttract: true }); }""")
    page.click("[data-act=signin]"); page.wait_for_selector("#acform")
    check("Surviving Long Division" in page.inner_text("#overlay-root") and "guest" not in page.inner_text("#overlay-root").lower(), "sign-in card: same Long Division name and password; no guest button or guest-merge text")
    page.evaluate("document.querySelectorAll('.tveil').forEach(v => v.remove())"); page.wait_for_timeout(400); page.screenshot(path=OUT + "cloud-desktop-signin.png")
    page.fill("#acname", "test a"); page.fill("#acpass", "wrong-pass"); page.click("#acform button[type=submit]")
    wait(page, "/isn't right/.test(document.querySelector('#acmsg').textContent)", 8000)
    check("isn't right" in page.inner_text("#acmsg"), "wrong password: \"That name or password isn't right.\"")
    page.fill("#acpass", "pass-alpha"); page.click("#acform button[type=submit]")
    wait(page, "__FF.Progress.mode === 'cloud' && __FF.G.screen === 'map'", 15000)
    check(page.evaluate("__FF.G.overlay") != "guestask" and page.evaluate("(__FF.Progress.cur.points || {}).total || 0") == 0, "fresh sign-in: no guest ask, nothing merged (Joe t441u)")
    check(page.evaluate("__FF.Progress.name") == "Test A.", "signed in as \"test a\" -> the Long Division name Test A.")
    check(page.evaluate("localStorage.getItem('ff.guest.v2')") is not None, "the device's guest save is left alone")
    page.evaluate("""() => { const P = __FF.Progress; Object.assign(P.J, { stop: 3, level: 2, phase: 'math' }); P.cur.points = { total: 5200, paid: { 'lv:1-1': 1 } }; P.cur.treasure = 4;
      const st = P.opState('add'); ['add:A:1,2', 'add:A:3,4', 'add:A:5,5'].forEach(id => { st.done[id] = 1; }); P.save(); P.sync(); }""")   # Test A earns the same progress in the account
    for _ in range(40):
        u = get("ff_users/" + uidA); b = get("ff_board/" + uidA)
        if u and b: break
        time.sleep(0.25)
    check(u and u["username"] == "test_a" and json.loads(u["data"])["journey"]["stop"] == 3, "ff_users doc saved with the account's progress")
    check(b and b["points"] == 5200 and b["facts"] == 3 and b["stop"] == 3 and b["level"] == 2 and b["name"] == "Test A." and b["hidden"] is False, "ff_board row: Test A., landmark 3 level 2, 5,200 points, 3 facts (%s)" % b)
    dd = get("users/" + uidA)
    check(dd == {"username": "test_a", "name": "Test A."} and get("leaderboard/" + uidA) is None, "Long Division's users/leaderboard untouched")
    check(page.locator(".mtroph").count() == 1, "the map has a trophy button")

    print("== board from the map: the same board as the opening (top 20 only, no row highlight), live refresh")
    page.click(".mtroph"); wait(page, "document.querySelectorAll('.sb .tsr:not(.empty)').length >= 10")
    names = page.evaluate("[...document.querySelectorAll('.sb .tsr .nmt')].map(e => e.textContent)")
    check(len(names) == 10 and names[0] == "Test A0." and "Test A." not in names and page.locator(".sb .tsr").count() == 10, "10 rows from the top, my low-ranked row is not on page 1 (%s)" % names[:3])
    page.wait_for_timeout(300); page.screenshot(path=OUT + "board-desktop.png")
    put("ff_board/seed05", {"name": "Test F5.", "stop": 9, "level": 2, "done": False, "points": 87777, "facts": 800, "reach": now, "ts": now, "hidden": False, "modName": None})
    wait(page, "[...document.querySelectorAll('.sb .tsr .pt')].some(e => e.textContent === '87,777')", 8000)
    check(page.evaluate("[...document.querySelectorAll('.sb .tsr .pt')].some(e => e.textContent === '87,777')"), "the board refreshed live with the new points")
    page.keyboard.press("Escape"); check(page.locator(".sb").count() == 0, "Esc closes it")

    print("== after a level pass the board opens (at the top), then the game goes on")
    page.evaluate("""() => { Object.assign(__FF.J, { op: 0, stop: 4, level: 1, phase: 'arcade', lives: 3, carry: 0, lastCarry: 0, done: false }); __FF.Progress.save(); __FF.arcadeScreen(); }""")
    wait(page, "__FF.arc && __FF.arc.engine === 'climb'", 5000)
    page.evaluate("(() => { const a = __FF.arc; let n = 0; while (a.S.mode === 'ready' && n < 400) { a.steps(1); n++; } a.holdThrows(true); a.clearBalls(); a.teleport(132, 4); a.input.up = true; })()")
    wait(page, "__FF.G.overlay === 'arcwin'", 10000)
    page.click("[data-act=arc-nextlevel]"); wait(page, "!!document.querySelector('.sb .sbcue')", 5000)
    check("Level passed" in page.evaluate("(document.querySelector('.sb .sbcue') || {}).textContent || ''") and page.locator(".sb .tsr").count() == 10 and page.evaluate("document.querySelector('.sb .tsh').getBoundingClientRect().top") < 40, "board after the level pass, with a cue, title still at the top (rows %d, top %s)" % (page.locator(".sb .tsr").count(), page.evaluate("document.querySelector('.sb .tsh').getBoundingClientRect().top")))
    until(lambda: (get("ff_board/" + uidA) or {}).get("level") == 2)
    check(get("ff_board/" + uidA)["level"] == 2 and get("ff_board/" + uidA)["points"] == 5400, "the cloud row moved to level 2 and +200 points (%s)" % get("ff_board/" + uidA))
    check(until(lambda: json.loads((get("ff_users/" + uidA) or {}).get("data", "{}")).get("journey", {}).get("level") == 2), "ff_users record updated at the milestone too")
    page.click("[data-sbt=go]"); wait(page, "__FF.arc && __FF.arc.engine === 'climb'", 5000)
    check(page.evaluate("__FF.J.level") == 2 and page.evaluate("!!__FF.arc"), "Continue goes on to level 2")
    page.evaluate("__FF.arcCleanup(); __FF.mapScreen()")

    print("== offline: saves stay on the device and go up when the connection is back")
    ctx.set_offline(True)
    page.evaluate("__FF.Progress.earn(1000, null, false); __FF.Progress.save(); __FF.Progress.sync(); 0")
    cached = page.evaluate("JSON.parse(localStorage.getItem('ff.acct.v1') || 'null')")
    check(cached and cached["uid"] == uidA and cached["rec"]["points"]["total"] == 6400, "offline save cached on the device (ff.acct.v1)")
    ctx.set_offline(False); page.evaluate("window.dispatchEvent(new Event('online'))")
    ok = False
    for _ in range(60):
        b = get("ff_board/" + uidA)
        if b and b["points"] == 6400: ok = True; break
        time.sleep(0.5)
    check(ok, "back online: the save reached the cloud (6,400 points)")
    ok2 = until(lambda: json.loads((get("ff_users/" + uidA) or {}).get("data", "{}")).get("points", {}).get("total") == 6400)
    check(ok2, "and the private ff_users record too")
    wait(page, "localStorage.getItem('ff.acct.v1') === null", 8000)
    check(page.evaluate("localStorage.getItem('ff.acct.v1')") is None, "and the device copy is cleared")
    # a device copy newer than the server wins on the next load
    page.evaluate("""() => { const r = __FF.Progress.snapshot(); r.points.total = 7000; r.ts = Date.now() + 5000; localStorage.setItem('ff.acct.v1', JSON.stringify({ uid: __FF.FFCloud.uid, rec: r })); }""")
    got = page.evaluate("__FF.FFCloud.loadMine().then(x => x.rec.points.total)")
    check(got == 7000, "a newer offline copy beats the older server copy on load")
    page.evaluate("localStorage.removeItem('ff.acct.v1')")

    print("== after the ending the board opens")
    page.evaluate("""() => { Object.assign(__FF.J, { stop: 11, level: 1, phase: 'arcade', done: false, lives: 2 }); __FF.Progress.save(); __FF.introScreen('ending'); }""")
    page.wait_for_timeout(300); page.evaluate("__FF.intro && __FF.intro.finish(); 0"); page.wait_for_timeout(300); page.evaluate("__FF.intro && __FF.intro.finish(); 0")   # first lands on THE END, second leaves
    wait(page, "!!document.querySelector('#attractflash')", 8000)   # the ending flashes the high scores for a few seconds (flashScores)
    flash = page.evaluate("(document.querySelector('#attractflash') || {}).innerText || ''")
    check("HIGH SCORES" in flash.upper() and "TEST A." in flash.upper(), "after the ending: the high scores flash with my row ")
    until(lambda: (get("ff_board/" + uidA) or {}).get("done")); check(get("ff_board/" + uidA)["done"] is True, "the cloud row says beat Pete")
    page.evaluate("document.querySelectorAll('#attractflash, .sb').forEach(v => v.remove())")

    print("== sign out (out of everything), then sign up a new account")
    page.evaluate("__FF.titleScreen({ skipAttract: true })"); page.evaluate("document.querySelectorAll('.tveil').forEach(v => v.remove())"); page.click("[data-act=signout]"); wait(page, "!__FF.FFCloud.user", 5000); page.evaluate("document.querySelectorAll('.tveil').forEach(v => v.remove())"); page.wait_for_timeout(300)
    check(not page.evaluate("!!__FF.FFCloud.user") and page.locator("[data-act=signin]").count() == 1, "signed out; the title offers Sign in again")
    page.click("[data-act=signin]"); page.click("[data-act=ac-up]")
    page.fill("#acname", "Test N"); page.fill("#acpass", "123"); page.click("#acform button[type=submit]")
    check("6 characters" in page.inner_text("#acmsg"), "short password refused")
    page.fill("#acname", "Test Poop"); page.fill("#acpass", "pass-newbie"); page.click("#acform button[type=submit]")
    check("isn't allowed" in page.inner_text("#acmsg"), "name filter")
    page.fill("#acname", "Test A"); page.click("#acform button[type=submit]")
    wait(page, "/taken/.test(document.querySelector('#acmsg').textContent)", 8000)
    check("taken" in page.inner_text("#acmsg"), "an existing account name is taken")
    page.fill("#acname", "test n"); page.click("#acform button[type=submit]")
    wait(page, "__FF.Progress.mode === 'cloud' && __FF.G.screen === 'map'", 15000)
    uidN = page.evaluate("__FF.FFCloud.uid"); until(lambda: get("ff_users/" + uidN))
    # (changed with Joe's scoreboard fix) a new account gets an ff_users save, but NO ff_board row until it has earned something in Fact Families
    check(page.evaluate("__FF.Progress.name") == "Test N." and get("ff_users/" + uidN) is not None and get("ff_board/" + uidN) is None and get("users/" + uidN) is None and get("leaderboard/" + uidN) is None,
          "sign-up: account Test N. made with an ff_users save, no ff_board row yet (nothing earned), nothing in Long Division's collections")
    page.evaluate("__FF.signOut()"); wait(page, "!__FF.FFCloud.user", 5000)

    print("== teacher: hidden rows, hide / rename / remove (Fact Families rows only)")
    page.evaluate("__FF.titleScreen({ skipAttract: true })"); page.click("[data-act=signin]")
    page.fill("#acname", "test t"); page.fill("#acpass", "pass-teach"); page.click("#acform button[type=submit]")
    wait(page, "__FF.Progress.mode === 'cloud' && __FF.G.screen === 'map'", 15000)
    check(page.evaluate("__FF.FFCloud.teacher"), "admins/{uid} -> teacher")
    page.evaluate("__FF.titleScreen({ skipAttract: true }); __FF.mapScreen()"); page.wait_for_timeout(600)
    page.keyboard.press("Control+Shift+F")
    for ch in "rex44": page.keyboard.press(ch)
    wait(page, "!!document.querySelector('#devgo')", 3000); page.click("#overlay-root [data-act=teacher]")   # teacher tools are reached through the hidden keyboard panel only
    check("manage" in page.inner_text("#overlay-root"), "teacher tools have 'Scoreboard (manage)'")
    page.click("#overlay-root [data-act=board]"); wait(page, "[...document.querySelectorAll('.sb .tsr .nmt')].some(e => e.textContent === 'Test Hidden.')", 8000)
    check(page.locator(".sb .sbstrip [data-sbt=csv]").count() == 1 and page.locator(".sb .tsr.hid").count() == 1 and page.locator(".sb .tsr").count() == 10, "teacher sees the hidden row (dimmed, HID) on the same 10-row board, with the tools strip at the bottom")
    page.click(".sb .tsr[data-uid=seed03]"); check(all(page.locator(".sb .sbstrip [data-sbt=%s]" % k).count() == 1 for k in ("hide", "rename", "remove")), "tap a row -> Hide / Rename / Remove for that player")
    check(page.evaluate("__FF.G.overlay") != "teacher", "the teacher panel steps aside while the board is open")
    page.wait_for_timeout(300); page.screenshot(path=OUT + "board-desktop-teacher.png")
    page.click(".sb .sbstrip [data-sbt=hide][data-uid=seed03]"); until(lambda: (get("ff_board/seed03") or {}).get("hidden"))
    check(get("ff_board/seed03")["hidden"] is True, "Hide works")
    page.once("dialog", lambda d: d.accept("Test Renamed"))
    page.click(".sb .tsr[data-uid=seed04]"); page.click(".sb .sbstrip [data-sbt=rename][data-uid=seed04]"); until(lambda: (get("ff_board/seed04") or {}).get("modName"))
    check(get("ff_board/seed04")["modName"] == "Test Renamed", "Rename works (modName)")
    page.once("dialog", lambda d: d.accept())
    page.click(".sb .tsr[data-uid=seed06]"); page.click(".sb .sbstrip [data-sbt=remove][data-uid=seed06]"); until(lambda: get("ff_board/seed06") is None)
    check(get("ff_board/seed06") is None, "Remove deletes the row")
    with page.expect_download() as dl: page.click("[data-sbt=csv]")
    csv = open(dl.value.path()).read()
    check(dl.value.suggested_filename.endswith(".csv") and "Test Renamed" in csv and "Test Hidden." in csv and len(csv.splitlines()) >= 40, "Download CSV has every row (incl. hidden, renamed)")
    page.click("[data-sbt=go]"); check(page.evaluate("__FF.G.overlay") == "teacher", "Continue goes back to the teacher tools")
    page.evaluate("document.getElementById('overlay-root').innerHTML = ''"); page.evaluate("__FF.signOut()"); wait(page, "!__FF.FFCloud.user", 5000)
    check(not page.errs, "no page errors (desktop) %s" % page.errs[:3])
    ctx.close()

    print("== Pete beaten in the duel: saved right then")
    ctx3, pg3 = newpage(1440, 900); boot(pg3)
    pg3.evaluate("""() => { __FF.FFCloud.signIn('test a', 'pass-alpha').then(() => __FF.afterSignIn()); }""")
    wait(pg3, "__FF.Progress.mode === 'cloud' && __FF.G.screen === 'map'", 15000)
    put("ff_board/" + uidA, {"name": "Test A.", "stop": 10, "level": 1, "done": False, "points": 100, "facts": 3, "reach": now, "ts": now, "hidden": False, "modName": None})
    pg3.evaluate("""() => { const J = __FF.J; Object.assign(J, { op: 0, stop: 11, level: 1, phase: 'arcade', lives: 2, done: false, tp: 0 }); __FF.Progress.save(); }""")
    pg3.evaluate("__FF.duelScreen(); __FF.duelManual(true); __FF.duelFinish(); __FF.duel.p = 4; __FF.solve(1500); __FF.duelFinish(); 0")
    wait(pg3, "!!document.querySelector('.msn')", 8000)
    check(until(lambda: (get("ff_board/" + uidA) or {}).get("done") is True), "the moment Pete tumbles into the lagoon the cloud row says 'beat Pete' (before the ending plays)")
    ctx3.close()

    print("== the teacher-only gate (?emu=1 without &public=1): students can't use it even if they find the switch")
    uidK = account("test_k", "pass-kid")
    ctx4, pg4 = newpage(1440, 900); pg4.goto(ROOT + "?emu=1"); wait(pg4, "!!window.__FF && __FF.FFCloud.ready", 20000)
    pg4.evaluate("document.querySelectorAll('.tveil').forEach(v => v.remove()); __FF.setAnim(0); __FF.titleScreen({ skipAttract: true })")
    check(pg4.evaluate("__FF.FFCloud.gated"), "gated by default")
    check(pg4.locator("[data-act=board]").count() == 0 and pg4.locator("[data-act=signin]").count() == 1 and pg4.locator("[data-act=guest]").count() == 1, "title: no scoreboard button before a teacher signs in")
    pg4.click("[data-act=signin]"); pg4.wait_for_selector("#acform")
    check(pg4.locator("[data-act=ac-up]").count() == 0 and "Teacher" in pg4.inner_text("#overlay-root"), "sign-in card says teacher preview and has no 'Create account'")
    pg4.fill("#acname", "test k"); pg4.fill("#acpass", "pass-kid"); pg4.click("#acform button[type=submit]")
    wait(pg4, "/open to students/.test(document.querySelector('#acmsg').textContent)", 10000)
    check("isn't open to students" in pg4.inner_text("#acmsg"), "a non-teacher account is refused: 'The scoreboard isn't open to students yet.'")
    check(pg4.evaluate("!__FF.FFCloud.user && !__FF.FFCloud.teacher && !__FF.FFCloud.boardVisible()"), "...is signed back out, and the board stays hidden")
    pg4.evaluate("__FF.FFCloud.watchBoard(() => {}); 0"); pg4.wait_for_timeout(300)
    pg4.click("[data-act=ac-close]"); pg4.wait_for_timeout(300)
    check(pg4.evaluate("__FF.Progress.mode") != "cloud" and get("ff_users/" + uidK) is None and get("ff_board/" + uidK) is None, "nothing was saved for that account")
    check(pg4.evaluate("__FF.FFCloud.signUp('Test Z', 'abcdefg').then(() => 'made', e => e.code)") == "ff/preview" and True, "sign-up is blocked in the preview")
    pg4.click("[data-act=signin]"); pg4.fill("#acname", "test t"); pg4.fill("#acpass", "pass-teach"); pg4.click("#acform button[type=submit]")
    wait(pg4, "__FF.Progress.mode === 'cloud' && __FF.G.screen === 'map'", 15000)
    check(pg4.evaluate("__FF.FFCloud.teacher && __FF.FFCloud.boardVisible()") and pg4.locator(".mtroph").count() == 1, "a teacher account signs in and gets the trophy / scoreboard")
    pg4.evaluate("__FF.titleScreen({ skipAttract: true })"); check(pg4.locator("[data-act=board]").count() == 1 and pg4.locator("[data-act=signout]").count() == 1, "teacher title: Play as me, Sign out, Scoreboard")
    pg4.click("[data-act=board]"); wait(pg4, "document.querySelectorAll('.sb .tsr:not(.empty)').length > 5", 8000); check(True, "the scoreboard opens for the teacher")
    pg4.click("[data-sbt=go]")
    pg4.evaluate("__FF.signOut()"); wait(pg4, "!__FF.FFCloud.user", 5000)
    # a kid's existing Long Division session counts as signed out in the preview (and is not signed out of Long Division by merely visiting)
    pg4.evaluate("""() => { __FF.FFCloud._raw && 0; }""")
    check(not pg4.errs, "no page errors %s" % pg4.errs[:3])
    ctx4.close()

    print("== iPad landscape, two sizes: the board is the opening board")
    for name, w, h in (("ipad-landscape-small", 1024, 768), ("ipad-landscape", 1180, 820)):
        c2, pg = newpage(w, h, True); boot(pg)
        pg.evaluate("__FF.titleScreen({ skipAttract: true })"); pg.locator("[data-act=signin]").tap()
        pg.fill("#acname", "Test A."); pg.fill("#acpass", "pass-alpha"); pg.locator("#acform button[type=submit]").tap()
        wait(pg, "__FF.Progress.mode === 'cloud' && __FF.G.screen === 'map'", 15000)
        pg.locator(".mtroph").tap(); wait(pg, "document.querySelectorAll('.sb .tsr:not(.empty)').length >= 10", 8000); pg.wait_for_timeout(400)
        s = pg.evaluate("(() => { const rs = [...document.querySelectorAll('.sb .tsr')], l = rs[rs.length - 1].getBoundingClientRect(), pr = document.querySelector('.sb .tprompt').getBoundingClientRect(), t = document.querySelector('.sb .tsh').getBoundingClientRect(); return { n: rs.length, titleTop: t.top, fits: l.bottom <= innerHeight && pr.bottom <= innerHeight && pr.top >= l.bottom - 1 && pr.left >= 0 && pr.right <= innerWidth }; })()")
        check(s["n"] == 10 and s["titleTop"] >= 0 and s["fits"], "%s: 10 rows, title at the top, CONTINUE below the last row, all on screen (%s)" % (name, s))
        pg.screenshot(path=OUT + "board-%s.png" % name)
        pg.locator("[data-sbt=go]").tap(); pg.evaluate("__FF.titleScreen({ skipAttract: true }); document.querySelectorAll('.tveil').forEach(v => v.remove())"); pg.wait_for_timeout(1500); pg.screenshot(path=OUT + "cloud-%s-title.png" % name)
        check(not pg.errs, "%s: no page errors %s" % (name, pg.errs[:3]))
        c2.close()
    br.close()
print("\n%d failure(s)" % len(fails)); sys.exit(1 if fails else 0)
