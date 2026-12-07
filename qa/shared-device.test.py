# Playwright QA (Joe t433u / scoreboard bug / t435u): shared computers and iPads.
#   cd firebase/tests && PATH=<firebase-tools>/node_modules/.bin:$PATH firebase emulators:exec --only auth,firestore --project demo-mvm --config ../firebase.json \
#     "python3 ../../qa/shared-device.test.py http://127.0.0.1:PORT/"
# Runs against the Firebase EMULATORS only (never the live project). Fake names only.
#  - the opening ends on the Who's playing card, also for a remembered sign-in ("Play as <name>?")
#  - (b) a remembered sign-in never swallows the device's guest save (t441u: no merge at all, guest saves are left alone)
#  - t441u-t443u: no student guest buttons; the remembered card has only two buttons; Not you? -> sign-in box (Sign in + Create account);
#    offline fallback 'Play offline on this device'; teacher tools 'Play as guest on this device'
#  - (c) no ff_board row until the student has earned something in Fact Families
#  - player A then "Not you? Sign out" then player B: B sees neither A's coins nor A's name (badge)
#  - the name badge on the map, shop and level screens; tapping it opens Who's playing
#  - teacher "Clear all Fact Families scores": teacher only, type CLEAR, deletes ff_board + ff_users only
import sys, os, json, time, functools, urllib.request
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
ROOT = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:19531/").rstrip("/") + "/"
BASE = ROOT + "?emu=1&public=1"
AUTH = "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key"
OUT = os.environ.get("OUT", "/tmp/ffwp/")
FS = "http://127.0.0.1:8080/v1/projects/demo-mvm/databases/(default)/documents"
fails = []
def check(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
def http(method, url, body=None):
    req = urllib.request.Request(url, method=method, data=json.dumps(body).encode() if body is not None else None, headers={"Content-Type": "application/json", "Authorization": "Bearer owner"})
    try:
        with urllib.request.urlopen(req, timeout=10) as r: t = r.read().decode(); return json.loads(t) if t else {}
    except urllib.error.HTTPError as e:
        return {"_error": e.code}
def fsval(v):
    if isinstance(v, bool): return {"booleanValue": v}
    if isinstance(v, int): return {"integerValue": str(v)}
    return {"stringValue": str(v)}
def put(path, fields): return http("PATCH", FS + "/" + path, {"fields": {k: fsval(v) for k, v in fields.items()}})
def get(path):
    r = http("GET", FS + "/" + path)
    if "_error" in r or "fields" not in r: return None
    out = {}
    for k, v in r["fields"].items():
        out[k] = int(v["integerValue"]) if "integerValue" in v else (None if "nullValue" in v else v.get("booleanValue", v.get("stringValue")))
    return out
def listcol(col):
    r = http("GET", FS + "/" + col + "?pageSize=300")
    return sorted(d["name"].split("/")[-1] for d in r.get("documents", []))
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
def tap(page, sel, touch=False):
    l = page.locator(sel).first
    l.tap(force=True) if touch else l.click(force=True)
def opening(page, touch=False):
    page.wait_for_timeout(1500)
    tap(page, ".tveil", touch)
    wait(page, "!!document.querySelector('.tcont')", 30000); page.wait_for_timeout(300)
    tap(page, ".tcont", touch)
    wait(page, "!!document.querySelector('.iskip')", 8000); page.wait_for_timeout(600)
    tap(page, ".iskip", touch)
def signin_form(page, name, pw):
    wait(page, "!!document.getElementById('acform')", 8000)
    page.fill("#acname", name); page.fill("#acpass", pw); page.click("#acform button[type=submit]")
GUEST_SAVE = "{id:'guest',name:'Guest',v:3,map:2,pools:{},journey:Object.assign(__FF.E.newJourney(),{stop:3,level:2}),stats:{},ts:1,treasure:9,points:{total:5200,paid:{}}}"
try: urllib.request.urlopen("http://127.0.0.1:8080/", timeout=2)
except urllib.error.HTTPError: pass
except Exception:
    print("SKIP: the Firestore emulator isn't running"); sys.exit(0)
http("DELETE", "http://127.0.0.1:8080/emulator/v1/projects/demo-mvm/databases/(default)/documents")
http("DELETE", "http://127.0.0.1:9099/emulator/v1/projects/demo-mvm/accounts")
uidA = account("qa_alpha", "pass-alpha"); uidB = account("qa_bravo", "pass-bravo"); uidT = account("qa_teach", "pass-teach")
put("users/" + uidA, {"username": "qa_alpha", "name": "QA Alpha"})
put("users/" + uidB, {"username": "qa_bravo", "name": "QA Bravo"})
put("admins/" + uidT, {"teacher": True})

with sync_playwright() as p:
    br = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    # ---------- 1. remembered sign-in + guest save on the device: no silent continue, no auto-merge ----------
    print("== remembered sign-in (QA Alpha) with a guest save on the device")
    ctx = br.new_context(viewport={"width": 1280, "height": 800})
    page = ctx.new_page(); errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(BASE); wait(page, "!!window.__FF && __FF.FFCloud.ready", 15000)
    page.evaluate("__FF.titleScreen({ skipAttract: true })"); page.evaluate("document.querySelectorAll('.tveil').forEach(v => v.remove())")
    tap(page, "[data-act=signin]"); signin_form(page, "qa alpha", "pass-alpha")
    check(wait(page, "__FF.Progress.mode === 'cloud' && !!__FF.FFCloud.user", 15000), "QA Alpha signs in with a password (fresh sign-in, no guest save yet)")
    page.evaluate("localStorage.setItem('ff.guest.v2', JSON.stringify(%s))" % GUEST_SAVE)
    page.goto(BASE); opening(page)
    check(wait(page, "!!document.getElementById('whocard')", 10000), "opening ends on the Who's playing card")
    txt = page.inner_text("#whocard") if page.locator("#whocard").count() else ""
    check("Play as QA Alpha?" in txt.replace("qa alpha", "QA Alpha") and "That's me, keep going" in txt and "Not you? Sign out" in txt, "'Play as QA Alpha?' with That's me, keep going / Not you? Sign out (%r)" % txt.replace("\n", " | "))
    tap(page, ".whome")
    check(wait(page, "!!document.querySelector('.mapsvg') && __FF.Progress.mode === 'cloud'", 10000), "That's me, keep going -> map as QA Alpha")
    check(page.evaluate("(__FF.Progress.cur.points || {}).total || 0") == 0 and page.evaluate("(__FF.Progress.cur.treasure || 0)") == 0, "(b) remembered sign-in did NOT take the guest's 5,200 points / 9 coins")
    check(page.evaluate("localStorage.getItem('ff.guest.v2')") is not None, "(b) the guest save is still on the device (not deleted)")
    page.evaluate("__FF.Progress.sync()")
    time.sleep(2.5)
    check(get("ff_board/" + uidA) is None, "(c) no ff_board row for QA Alpha: nothing earned in Fact Families yet")
    badge = page.evaluate("(() => { const b = document.getElementById('whobadge'); return b && !b.hidden ? b.textContent.trim() : null; })()")
    check(badge == "QA Alpha", "name badge on the map shows QA Alpha (%r)" % badge)
    # earn something -> row appears
    page.evaluate("__FF.Progress.earn(300, null, false); __FF.Progress.sync(); 0")
    ok = False
    for _ in range(30):
        b = get("ff_board/" + uidA)
        if b and b.get("points") == 300: ok = True; break
        time.sleep(0.25)
    check(ok, "(c) after earning 300 points the ff_board row is written")

    # ---------- 2. badge tap -> Who's playing (paused), Not you? Sign out -> sign-in box, then player B ----------
    print("== name badge -> Not you? Sign out -> sign-in box -> QA Bravo")
    tap(page, "#whobadge"); page.wait_for_timeout(400)
    check(page.evaluate("__FF.G.overlay") == "who" and "Play as QA Alpha?" in page.inner_text("#whocard"), "tapping the badge opens Who's playing: Play as QA Alpha?")
    btns = page.evaluate("[...document.querySelectorAll('#whocard button')].map(b => b.textContent.trim())")
    check(len(btns) == 2 and "That's me" in btns[0] and btns[1] == "Not you? Sign out" and "OR" not in page.inner_text("#whocard").upper().split(), "(t442u) remembered card has only That's me / Not you? Sign out (%s)" % btns)
    tap(page, ".whoswitch")
    check(wait(page, "__FF.G.overlay === 'account' && !!document.getElementById('acform') && !__FF.FFCloud.user", 10000), "(t442u) 'Not you? Sign out' signs out and opens the sign-in box")
    check(page.locator("[data-act=ac-in]").count() == 1 and page.locator("[data-act=ac-up]").count() == 1, "(t443u) the sign-in box offers Sign in and Create account")
    check(page.locator("#overlay-root [data-act=guest], .acguest").count() == 0, "(t441u) no guest button on the sign-in box")
    check(page.evaluate("localStorage.getItem('ff.guest.v2')") is not None, "(t441u) the device's guest save is left alone (not deleted)")
    signin_form(page, "qa bravo", "pass-bravo")
    check(wait(page, "__FF.Progress.mode === 'cloud' && __FF.Progress.name === 'QA Bravo' && __FF.G.screen === 'map'", 15000), "QA Bravo signs in -> map")
    check(page.evaluate("__FF.G.overlay") != "guestask", "(t441u) no guest-add ask")
    st = page.evaluate("({pts: __FF.Progress.points, wallet: __FF.shopWallet(), badge: (document.getElementById('whobadge')||{}).textContent.trim()})")
    check(st["pts"] == 0 and st["wallet"] == 0 and st["badge"] == "QA Bravo", "player B sees 0 points, 0 coins and the badge 'QA Bravo' (%s)" % st)
    check(page.evaluate("localStorage.getItem('ff.guest.v2')") is not None, "(t441u) guest save still on the device, not merged into QA Bravo")
    page.evaluate("__FF.Progress.sync()"); time.sleep(2)
    check(get("ff_board/" + uidB) is None, "(c) no ff_board row for QA Bravo (nothing earned)")

    # ---------- 3. create a new account from the box Not you? opens ----------
    print("== Not you? Sign out -> Create account (new student)")
    tap(page, "#whobadge"); page.wait_for_timeout(400); tap(page, ".whoswitch")
    wait(page, "__FF.G.overlay === 'account' && !__FF.FFCloud.user", 10000); page.wait_for_timeout(500)
    tap(page, "[data-act=ac-up]"); wait(page, "!!document.getElementById('acform')", 5000)
    page.fill("#acname", "QA C"); page.fill("#acpass", "pass-charlie"); page.click("#acform button[type=submit]")
    check(wait(page, "__FF.Progress.mode === 'cloud' && __FF.G.screen === 'map' && !!__FF.FFCloud.user", 15000), "Create account -> map as the new student")
    uidC = page.evaluate("__FF.FFCloud.uid"); time.sleep(2.5)
    check(get("ff_users/" + uidC) is not None and get("ff_board/" + uidC) is None, "(c) the new account has its ff_users save but no ff_board row yet")
    check(page.evaluate("(__FF.Progress.cur.points || {}).total || 0") == 0 and page.evaluate("localStorage.getItem('ff.guest.v2')") is not None, "new account starts empty; the guest save is not merged")
    check(not errs, "no page errors %s" % errs[:3])
    ctx.close()

    # ---------- 4. iPad: no student guest anywhere; offline fallback; teacher guest option ----------
    print("== iPad: no guest for students, offline fallback, teacher 'Play as guest on this device'")
    ctx = br.new_context(viewport={"width": 1180, "height": 820}, has_touch=True)
    pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(BASE); wait(pg, "!!window.__FF && __FF.FFCloud.ready", 15000)
    pg.evaluate("localStorage.setItem('ff.guest.v2', JSON.stringify(%s))" % GUEST_SAVE)
    pg.goto(BASE); opening(pg, True)
    check(wait(pg, "!!document.getElementById('whocard')", 10000), "fresh device (guest save on it): the opening ends on Who's playing")
    txt = pg.inner_text("#whocard")
    check(pg.locator("#whocard .whosignin").count() == 1 and pg.locator("#whocard .whocreate").count() == 1 and "Guest" not in txt and "guest" not in txt, "(t441u) nobody remembered: Sign in + Create account, no guest (%r)" % txt.replace("\n", " | "))
    pg.wait_for_timeout(300); pg.screenshot(path=OUT + "whos-playing-noguest-ipad.png")
    tap(pg, "#whocard .whocreate", True)
    check(wait(pg, "__FF.G.overlay === 'account' && !!document.querySelector('[data-act=ac-up].sel')", 5000), "Create account on the card opens the Create account tab")
    pg.evaluate("__FF.titleScreen({ skipAttract: true })"); pg.evaluate("document.querySelectorAll('.tveil').forEach(v => v.remove())"); pg.wait_for_timeout(300)
    check(pg.locator(".cscreen.title [data-act=guest], .cscreen.title [data-act=offline-guest]").count() == 0, "(t441u) title menu: no guest button while the scoreboard is reachable")
    tap(pg, ".cscreen.title [data-act=signin]", True); wait(pg, "!!document.getElementById('acform')", 5000)
    check(pg.locator("#overlay-root [data-act=guest], .acguest").count() == 0, "(t441u) sign-in box: no guest button")
    pg.evaluate("__FF.G.overlay && document.querySelector('[data-act=ac-close]').click()")
    # offline fallback: the scoreboard can't be reached
    pg.evaluate("__FF.FFCloud.down = true; __FF.titleScreen({ skipAttract: true })"); pg.evaluate("document.querySelectorAll('.tveil').forEach(v => v.remove())"); pg.wait_for_timeout(300)
    check(pg.locator(".cscreen.title [data-act=offline-guest]").count() == 1, "offline: the title offers 'Play offline on this device' (nobody stranded)")
    tap(pg, ".cscreen.title [data-act=offline-guest]", True)
    check(wait(pg, "!!document.querySelector('.mapsvg') && __FF.Progress.mode === 'guest'", 8000), "offline: Play offline -> map as Guest")
    check(pg.evaluate("(document.getElementById('whobadge')||{}).textContent.trim()") == "Guest", "offline: badge says Guest")
    pg.evaluate("__FF.FFCloud.down = false; __FF.titleScreen({ skipAttract: true })"); pg.evaluate("document.querySelectorAll('.tveil').forEach(v => v.remove())"); pg.wait_for_timeout(300)
    # teacher tools (hidden keyboard panel): Play as guest on this device
    pg.keyboard.press("Control+Shift+F")
    for ch in "rex44": pg.keyboard.press(ch)
    wait(pg, "!!document.querySelector('#devgo')", 3000); tap(pg, "#overlay-root [data-act=teacher]", True); pg.wait_for_timeout(400)
    check(pg.locator("[data-act=tp-guest]").count() == 1 and "Play as guest on this device" in pg.inner_text("[data-act=tp-guest]"), "teacher tools: 'Play as guest on this device'")
    pg.screenshot(path=OUT + "teacher-guest-option-ipad.png")
    tap(pg, "[data-act=tp-guest]", True)
    check(wait(pg, "!!document.querySelector('.mapsvg') && __FF.Progress.mode === 'guest' && !__FF.FFCloud.user", 8000), "teacher guest -> map as Guest")
    check(pg.evaluate("(document.getElementById('whobadge')||{}).textContent.trim()") == "Guest" and pg.evaluate("(__FF.Progress.cur.points || {}).total || 0") == 5200, "teacher guest plays this device's guest save (left alone: 5,200 points), badge Guest")
    check(not errs, "no page errors %s" % errs[:3])
    ctx.close()

    # ---------- 4b. iPad remembered card (screenshot) ----------
    ctx = br.new_context(viewport={"width": 1180, "height": 820}, has_touch=True)
    pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(BASE); wait(pg, "!!window.__FF && __FF.FFCloud.ready", 15000)
    pg.evaluate("__FF.titleScreen({ skipAttract: true })"); pg.evaluate("document.querySelectorAll('.tveil').forEach(v => v.remove())")
    tap(pg, "[data-act=signin]", True); signin_form(pg, "qa alpha", "pass-alpha")
    wait(pg, "__FF.Progress.mode === 'cloud' && !!__FF.FFCloud.user", 15000)
    pg.goto(BASE); opening(pg, True)
    check(wait(pg, "!!document.getElementById('whocard') && !!document.querySelector('.whome')", 10000) and pg.locator("#whocard button").count() == 2, "iPad: remembered card has exactly two buttons")
    pg.wait_for_timeout(400); pg.screenshot(path=OUT + "whos-playing-remembered-ipad.png")
    check(not errs, "no page errors %s" % errs[:3])
    ctx.close()

    # ---------- 5. teacher Clear all Fact Families scores ----------
    print("== teacher: Clear all Fact Families scores")
    now = int(time.time() * 1000)
    for i, (uid, nm) in enumerate([(uidA, "QA Alpha"), (uidB, "QA Bravo")]):
        put("ff_board/" + uid, {"name": nm, "stop": 2, "level": 1, "points": 100 * (i + 1), "facts": 0, "reach": now, "ts": now, "hidden": False})
        put("ff_users/" + uid, {"username": nm.lower().replace(" ", "_"), "name": nm, "data": "{}", "ts": now, "created": now})
    put("ff_board/qa-hidden", {"name": "QA Hiddenrow", "stop": 4, "level": 1, "points": 999, "facts": 7, "reach": now, "ts": now, "hidden": True})
    put("ff_users/qa-orphan", {"username": "qa_orphan", "name": "QA Orphan", "data": "{}", "ts": now, "created": now})
    put("leaderboard/" + uidA, {"name": "QA Alpha", "levels": 3})
    ctx = br.new_context(viewport={"width": 1280, "height": 800})
    pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(BASE); wait(pg, "!!window.__FF && __FF.FFCloud.ready", 15000)
    pg.evaluate("__FF.guest(); __FF.teacherPanel()"); pg.wait_for_timeout(400)
    check(pg.locator("[data-act=tp-clearall]").count() == 0, "not a teacher: no Clear all button")
    pg.evaluate("__FF.titleScreen({ skipAttract: true })"); pg.evaluate("document.querySelectorAll('.tveil').forEach(v => v.remove())")
    tap(pg, "[data-act=signin]"); signin_form(pg, "qa teach", "pass-teach")
    wait(pg, "__FF.FFCloud.teacher === true", 15000); pg.wait_for_timeout(1500)
    if pg.evaluate("__FF.G.overlay") == "who": tap(pg, ".whome")
    # Joe t445u: a signed-in teacher sees the normal board like everyone else; hidden rows + tools only in Scoreboard (manage)
    pg.evaluate("__FF.titleScreen({ skipAttract: true })"); pg.evaluate("document.querySelectorAll('.tveil').forEach(v => v.remove())"); pg.wait_for_timeout(300)
    tap(pg, ".tacct [data-act=board]"); wait(pg, "document.querySelectorAll('.sb .tsr:not(.empty)').length >= 2", 8000); pg.wait_for_timeout(500)
    pub = pg.evaluate("({names: [...document.querySelectorAll('.sb .tsr .nmt')].map(e => e.textContent), hid: document.querySelectorAll('.sb .tsr.hid').length, strip: document.querySelectorAll('.sb .sbstrip').length, teach: document.querySelector('.sb').classList.contains('teach')})")
    check("QA Hiddenrow" not in pub["names"] and pub["hid"] == 0 and pub["strip"] == 0 and not pub["teach"] and "QA Alpha" in pub["names"], "(t445u) teacher signed in: the normal scoreboard hides hidden rows and has no teacher strip (%s)" % pub)
    pg.screenshot(path=OUT + "teacher-public-board.png")
    pg.evaluate("__FF.SB && __FF.SB.close()"); pg.wait_for_timeout(300)
    pg.evaluate("__FF.mapScreen()"); pg.wait_for_timeout(500)
    if pg.locator(".mtroph").count():
        tap(pg, ".mtroph"); wait(pg, "document.querySelectorAll('.sb .tsr:not(.empty)').length >= 2", 8000); pg.wait_for_timeout(400)
        mp = pg.evaluate("({names: [...document.querySelectorAll('.sb .tsr .nmt')].map(e => e.textContent), strip: document.querySelectorAll('.sb .sbstrip').length})")
        check("QA Hiddenrow" not in mp["names"] and mp["strip"] == 0, "(t445u) map scoreboard for the teacher: no hidden rows, no strip (%s)" % mp)
        pg.evaluate("__FF.SB && __FF.SB.close()"); pg.wait_for_timeout(300)
    pg.evaluate("__FF.teacherPanel()"); pg.wait_for_timeout(400)
    tap(pg, "#overlay-root [data-act=board]"); wait(pg, "[...document.querySelectorAll('.sb .tsr .nmt')].some(e => e.textContent === 'QA Hiddenrow')", 8000)
    mg = pg.evaluate("({hid: document.querySelectorAll('.sb .tsr.hid').length, strip: document.querySelectorAll('.sb .sbstrip').length})")
    check(mg["hid"] == 1 and mg["strip"] == 1, "(t445u) Teacher tools > Scoreboard (manage) shows the hidden row (HID) and the tools strip (%s)" % mg)
    pg.evaluate("__FF.SB && __FF.SB.close()"); pg.wait_for_timeout(500)
    pg.evaluate("__FF.teacherPanel()"); pg.wait_for_timeout(500)
    check(pg.locator("[data-act=tp-clearall]").count() == 1, "signed-in teacher: Clear all Fact Families scores button in Teacher tools")
    tap(pg, "[data-act=tp-clearall]"); pg.wait_for_timeout(400)
    check(pg.evaluate("__FF.G.overlay") == "clearall" and pg.evaluate("document.querySelector('.clearallgo').disabled"), "confirm card opens; Clear button disabled until CLEAR is typed")
    pg.fill("#clearword", "clea"); check(pg.evaluate("document.querySelector('.clearallgo').disabled"), "wrong word keeps it disabled")
    pg.fill("#clearword", "CLEAR"); check(not pg.evaluate("document.querySelector('.clearallgo').disabled"), "typing CLEAR enables it")
    tap(pg, ".clearallgo")
    ok = False
    for _ in range(40):
        if not listcol("ff_board") and not listcol("ff_users"): ok = True; break
        time.sleep(0.25)
    check(ok, "every ff_board row and ff_users save deleted (board=%s users=%s)" % (listcol("ff_board"), listcol("ff_users")))
    check(get("leaderboard/" + uidA) is not None and get("users/" + uidA) is not None and get("users/" + uidB) is not None, "Long Division's leaderboard and users untouched")
    check(not errs, "no page errors %s" % errs[:3])
    ctx.close()
    br.close()
print("FAILS:", len(fails)); [print(" -", f) for f in fails]
sys.exit(1 if fails else 0)
