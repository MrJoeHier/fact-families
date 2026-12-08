# Playwright QA (Joe t453u): an outfit bought or put on by one player shows on OTHER players' scoreboards.
#   cd firebase/tests && PATH=<firebase-tools>/node_modules/.bin:$PATH firebase emulators:exec --only auth,firestore --project demo-mvm --config ../firebase.json \
#     "python3 ../../qa/outfit-sync.test.py http://127.0.0.1:PORT/"
# Runs against the Firebase EMULATORS only (never the live project). Fake names only. Round 1 outfits only (Wardrobe.SHOP).
#  - two separate browser contexts (two devices): QA Alpha buys / puts on an outfit, QA Bravo's board shows it (live and on reopen)
#  - the ff_board row gets outfit; points, level and stop are unchanged by buying or putting on
#  - fail safe: with the OLD rules (no outfit key) loaded in the emulator, points still save (the row is resent without outfit)
#  - outfitOf: anything outside [A-Za-z0-9_-]{1,32} is sent as "default"
import sys, os, json, time, functools, subprocess, urllib.request
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
ROOT = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:19531/").rstrip("/") + "/"
BASE = ROOT + "?emu=1&public=1"
AUTH = "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key"
FS = "http://127.0.0.1:8080/v1/projects/demo-mvm/databases/(default)/documents"
OUT = os.environ.get("OUT", "/tmp/ffoutfit/"); os.makedirs(OUT, exist_ok=True)
HERE = os.path.dirname(os.path.abspath(__file__))
fails = []
def check(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
def http(method, url, body=None):
    req = urllib.request.Request(url, method=method, data=json.dumps(body).encode() if body is not None else None, headers={"Content-Type": "application/json", "Authorization": "Bearer owner"})
    try:
        with urllib.request.urlopen(req, timeout=10) as r: t = r.read().decode(); return json.loads(t) if t else {}
    except urllib.error.HTTPError as e:
        return {"_error": e.code, "_body": e.read().decode()[:300]}
def fsval(v):
    if v is None: return {"nullValue": None}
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
def account(user, pw):
    r = urllib.request.Request(AUTH, method="POST", data=json.dumps({"email": user + "@mvm.local", "password": pw, "returnSecureToken": True}).encode(), headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(r, timeout=10) as rr: return json.loads(rr.read().decode())["localId"]
def set_rules(text):
    r = http("PUT", "http://127.0.0.1:8080/emulator/v1/projects/demo-mvm:securityRules", {"rules": {"files": [{"name": "firestore.rules", "content": text}]}})
    return "_error" not in r
def wait(page, js, ms=15000):
    for _ in range(ms // 100):
        try:
            if page.evaluate(js): return True
        except Exception: pass
        page.wait_for_timeout(100)
    return False
def wait_row(uid, pred, s=8):
    for _ in range(int(s * 4)):
        b = get("ff_board/" + uid)
        if b and pred(b): return b
        time.sleep(0.25)
    return get("ff_board/" + uid)
def signin(page, name, pw):
    page.goto(BASE); wait(page, "!!window.__FF && __FF.FFCloud.ready", 15000)
    page.evaluate("__FF.titleScreen({ skipAttract: true })"); page.evaluate("document.querySelectorAll('.tveil').forEach(v => v.remove())")
    page.locator("[data-act=signin]").first.click(force=True)
    wait(page, "!!document.getElementById('acform')", 8000)
    page.fill("#acname", name); page.fill("#acpass", pw); page.click("#acform button[type=submit]")
    return wait(page, "__FF.Progress.mode === 'cloud' && !!__FF.FFCloud.user && __FF.G.screen === 'map'", 15000)
ICON_OF = "(n => { const r = [...document.querySelectorAll('.sb .tsr')].find(x => x.querySelector('.nmt') && x.querySelector('.nmt').textContent.indexOf(n) === 0); return r ? r.querySelector('img.trex').getAttribute('src') : null; })"
ICON_JS = "(() => %s('QA Alpha'))" % ICON_OF
ME_JS = "%s('QA Bravo')" % ICON_OF
def own_icon(page):   # the icon a device draws for its own row (from its own save): the reference for "the outfit he is wearing"
    page.evaluate("__FF.showBoard(); 0"); wait(page, "!!%s('QA Alpha')" % ICON_OF, 10000); page.wait_for_timeout(300)
    src = page.evaluate("%s('QA Alpha')" % ICON_OF); page.keyboard.press("Escape"); page.wait_for_timeout(300); return src

try: urllib.request.urlopen("http://127.0.0.1:8080/", timeout=2)
except urllib.error.HTTPError: pass
except Exception:
    print("SKIP: the Firestore emulator isn't running"); sys.exit(0)
NEW_RULES = open(os.path.join(HERE, "..", "firebase", "firestore.rules")).read()
OLD_RULES = NEW_RULES.replace("d.keys().hasOnly(ffRowKeys().concat(['outfit']))", "d.keys().hasOnly(ffRowKeys())")
assert OLD_RULES != NEW_RULES
set_rules(NEW_RULES)
http("DELETE", "http://127.0.0.1:8080/emulator/v1/projects/demo-mvm/databases/(default)/documents")
http("DELETE", "http://127.0.0.1:9099/emulator/v1/projects/demo-mvm/accounts")
uidA = account("qa_alpha", "pass-alpha"); uidB = account("qa_bravo", "pass-bravo")
put("users/" + uidA, {"username": "qa_alpha", "name": "QA Alpha"})
put("users/" + uidB, {"username": "qa_bravo", "name": "QA Bravo"})

with sync_playwright() as p:
    br = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    VP = {"viewport": {"width": 1180, "height": 820}, "has_touch": True}
    ca = br.new_context(**VP); cb = br.new_context(**VP)   # two devices: nothing shared
    for c in (ca, cb): c.add_init_script("try { localStorage.setItem('ff.intro.v1', '1'); } catch (e) {}")   # intro already seen
    A = ca.new_page(); B = cb.new_page(); errs = []
    for pg in (A, B): pg.on("pageerror", lambda e: errs.append(str(e)))

    print("== unit: outfitOf")
    r = A.goto(BASE) and A.evaluate("""(() => { const F = __FF.FFCloud; return [F.outfitOf(null), F.outfitOf({}), F.outfitOf({shop:{wearing:'redknight'}}), F.outfitOf({shop:{wearing:'bad id!'}}),
      F.outfitOf({shop:{wearing:'x'.repeat(33)}}), F.outfitOf({shop:{wearing:7}}), F.rowOf({shop:{wearing:'redknight'}}, 'Zed').outfit, F.rowOf({}, 'Zed').outfit]; })()""")
    check(r == ["default", "default", "redknight", "default", "default", "default", "redknight", "default"], "outfitOf falls back to 'default' for anything outside the rule (%s)" % r)

    print("== QA Alpha (device A) earns something; QA Bravo (device B) too")
    check(signin(A, "qa alpha", "pass-alpha"), "QA Alpha signs in on device A")
    shop = A.evaluate("(() => { const s = Wardrobe.SHOP.filter(o => o.id !== 'classic'); const row = Math.min(...s.map(o => o.row)); return s.filter(o => o.row === row).slice(0, 2).map(o => ({ id: o.id, name: o.name, price: Wardrobe.priceOf(o.id), round: o.round || 1 })); })()")
    print("   round 1 picks:", shop)
    check(len(shop) == 2 and all(o["round"] == 1 for o in shop), "two round 1 outfits from the shop's first collection")
    A.evaluate("__FF.Progress.earn(1200, null, false); __FF.Progress.addTreasure(%d); __FF.Progress.sync(); 0" % (shop[0]["price"] + shop[1]["price"] + 5))
    rowA0 = wait_row(uidA, lambda b: b.get("points") == 1200)
    check(rowA0 is not None and rowA0.get("outfit") in ("classic", "default"), "A's row is written with the classic outfit (%s)" % rowA0)
    check(signin(B, "qa bravo", "pass-bravo"), "QA Bravo signs in on device B")
    B.evaluate("__FF.Progress.earn(600, null, false); __FF.Progress.sync(); 0")
    wait_row(uidB, lambda b: b.get("points") == 600)

    print("== B opens the board: A shows the classic look")
    B.evaluate("__FF.showBoard(); 0")
    check(wait(B, "!!document.querySelector('.sb .tsr .nmt')", 10000), "B's board is up")
    defIcon = B.evaluate(ME_JS)   # B wears the classic look
    check(wait(B, "(%s)() === %r" % (ICON_JS, defIcon), 8000), "B sees A in the classic look before the purchase")
    B.screenshot(path=OUT + "outfitsync-1-before.png")

    print("== A buys %s" % shop[0]["name"])
    A.evaluate("__FF.shopBuy(%r)" % shop[0]["id"])
    buyIcon = own_icon(A); check(buyIcon and buyIcon != defIcon, "device A draws its own row in the new outfit")
    rowA1 = wait_row(uidA, lambda b: b.get("outfit") == shop[0]["id"])
    check(rowA1 and rowA1.get("outfit") == shop[0]["id"], "A's ff_board row now has outfit %r" % shop[0]["id"])
    same = rowA1 and all(rowA1.get(k) == rowA0.get(k) for k in ("points", "facts", "stop", "level", "done", "reach", "hidden", "name"))
    check(same, "points, facts, stop, level, reach, name unchanged by the purchase (%s)" % ({k: (rowA0.get(k), rowA1.get(k)) for k in ("points", "stop", "level", "reach")} if rowA1 else None))
    check(wait(B, "(%s)() === %r" % (ICON_JS, buyIcon), 10000), "B's open board shows A's new outfit (live)")
    B.wait_for_timeout(400); B.screenshot(path=OUT + "outfitsync-2-after-buy.png")
    B.keyboard.press("Escape"); B.wait_for_timeout(300)

    print("== A puts on %s (bought), B reopens the board" % shop[1]["name"])
    A.evaluate("__FF.shopBuy(%r)" % shop[1]["id"]); wait_row(uidA, lambda b: b.get("outfit") == shop[1]["id"])
    A.evaluate("__FF.shopWear(%r)" % shop[0]["id"])
    rowA2 = wait_row(uidA, lambda b: b.get("outfit") == shop[0]["id"])
    check(rowA2 and rowA2.get("outfit") == shop[0]["id"] and rowA2.get("points") == 1200, "putting on an owned outfit updates the row, points stay 1200 (%s)" % rowA2)
    A.evaluate("__FF.shopWear(%r)" % shop[1]["id"]); wait_row(uidA, lambda b: b.get("outfit") == shop[1]["id"])
    wearIcon = own_icon(A); check(wearIcon and wearIcon not in (buyIcon, defIcon), "device A draws its own row in the outfit just put on")
    B.evaluate("__FF.showBoard(); 0")
    check(wait(B, "(%s)() === %r" % (ICON_JS, wearIcon), 10000), "B reopens the board: A in the outfit he just put on")
    B.wait_for_timeout(400); B.screenshot(path=OUT + "outfitsync-3-reopen-after-wear.png")
    B.keyboard.press("Escape")
    # a fresh device C (no sign-in) sees the outfit on the public board too
    cc = br.new_context(**VP); C = cc.new_page(); C.goto(BASE); wait(C, "!!window.__FF && __FF.FFCloud.ready", 15000)
    C.evaluate("__FF.showBoard(); 0")
    check(wait(C, "(%s)() === %r" % (ICON_JS, wearIcon), 10000), "a third device (signed out) sees A's outfit on the public board")
    cc.close()

    print("== fail safe: old rules (no outfit key) -> points still save")
    put("ff_board/" + uidA, {k: v for k, v in rowA2.items() if k != "outfit"})   # like a live row from before the outfit field
    check("outfit" not in (get("ff_board/" + uidA) or {"outfit": 1}), "A's row has no outfit field (like the live rows today)")
    check(set_rules(OLD_RULES), "emulator now runs the OLD rules")
    time.sleep(1)
    A.evaluate("__FF.Progress.earn(300, null, false); __FF.Progress.sync(); 0")
    rowA3 = wait_row(uidA, lambda b: b.get("points") == 1500, 10)
    check(rowA3 and rowA3.get("points") == 1500, "with the old rules A's points still reach the board (%s)" % rowA3)
    set_rules(NEW_RULES)
    check(not errs, "no page errors (%s)" % errs[:3])
    br.close()

print("\n%d failure(s)" % len(fails))
for f in fails: print("  -", f)
sys.exit(1 if fails else 0)
