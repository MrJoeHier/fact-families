# Rex's Outfit Shop: python3 qa/shop.test.py [base_url]  screenshots -> $OUT
# map shop button, 5 collections x 10 cards, Explorer Basics 2 rows with Classic Explorer, sticky unlocks, wallet-only spending,
# no scoring/unlock text, worn outfit in the arcade, map marker and duel.
import sys, os
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18601/"
O = os.environ.get("OUT", "/tmp/ffqa/shop/"); os.makedirs(O, exist_ok=True)
fails=[]
def check(c,m):
    print(("  ok  " if c else "  FAIL ")+m)
    if not c: fails.append(m)
GOMAP = "(() => { const b = document.createElement('button'); b.dataset.act = 'map'; document.body.appendChild(b); b.click(); b.remove(); })()"
def setup(ev, treasure, spent=0, owned=(), wearing="classic", opened=None):
    ev("__FF.reset(); __FF.guest(); __FF.setAnim(0)")
    ev("""([t, sp, ow, we, op]) => { const r = __FF.Progress.cur; r.treasure = t; r.shop = { spent: sp, owned: ow, wearing: we, open: op || [1] }; __FF.Progress.save(); }""", [treasure, spent, list(owned), wearing, opened])
with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"]); errs=[]
    for nm, vp, kw in [("desktop", {"width": 1280, "height": 800}, {}), ("ipad", {"width": 1180, "height": 820}, {"has_touch": True, "is_mobile": True, "device_scale_factor": 2}), ("ipad-mini", {"width": 1024, "height": 768}, {"has_touch": True, "is_mobile": True, "device_scale_factor": 2})]:
        print("==", nm)
        pg = br.new_page(viewport=vp, **kw); pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.add_init_script("localStorage.setItem('ff.intro.v1', '1')"); pg.goto(BASE); pg.wait_for_timeout(900); ev = pg.evaluate
        # a kid with 52 coins found, spent 10 on Jungle Scout; once had 95 in the wallet so rows 1-3 stayed open
        setup(ev, 105, 63, ["jungle", "sailor", "storm"], "storm", [1, 2, 3])
        ev(GOMAP); pg.wait_for_timeout(1200)
        check(ev("!!document.querySelector('.mapsvg .mshop[data-act=shop]')"), "the map shows a clickable Outfit Shop")
        sb = ev("(() => { const r = document.querySelector('.mapsvg .mshop image').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()")
        check(sb[2] >= 50, "shop on the map is big enough to tap (%dx%d px)" % (sb[2], sb[3]))
        pg.screenshot(path=O + nm + "-map-shop.png")
        if nm == "ipad": pg.tap(".mapsvg .mshop image")
        else: pg.click(".mapsvg .mshop image")
        pg.wait_for_timeout(500)
        check(ev("__FF.G ? true : true") and ev("!!document.getElementById('shop')"), "clicking the shop opens the store")
        txt = pg.inner_text("#shop")
        check(all(x not in txt.lower() for x in ["found", "opens at", "to go", "need ", "score", "points"]), "no scoring / unlock talk on the store")
        check(ev("document.getElementById('shopwallet').textContent") == "42", "wallet = coins found - spent (42)")
        check(ev("document.querySelectorAll('.shop .row:not(.locked)').length") == 3 and ev("document.querySelectorAll('.shop .row.locked').length") == 2, "rows 1-3 open (sticky), 4-5 locked at 42")
        check(ev("[...document.querySelectorAll('.shop .row.locked .rn')].map(e=>e.textContent).join('|')") == "King's Closet|Legends of the Sea", "locked rows still show their names")
        check(ev("[...document.querySelectorAll('.shop .row.locked .rp')].map(e=>e.textContent.trim()).join('|')") == "🔒  70 each|🔒  100 each", "locked rows show their price in the header (Joe t406u)")
        check(ev("[...document.querySelectorAll('.shop .row.locked .door .dprice')].map(e=>e.textContent.replace(/\\D/g,'')).join(',')") == ",".join(["70"]*5 + ["100"]*5), "each closed door shows its price (Joe t406u)")
        check(ev("document.querySelectorAll('.shop .row.locked [data-act]').length") == 0, "nothing in a locked row can be bought or tapped")
        ov = ev("(() => { const d = document.querySelector('.shop .row.locked .door'), q = d.querySelector('.q').getBoundingClientRect(), t = d.querySelector('.dprice').getBoundingClientRect(), b = d.getBoundingClientRect(); return [q.bottom <= t.top + 1, t.left >= b.left, t.right <= b.right]; })()")
        check(all(ov), "door price tag fits inside the door, below the question mark (%s)" % ov)
        check(ev("document.querySelectorAll('.shop .row.r1 .item').length") == 10 and ev("document.querySelector('.shop .row.r1 .item .nm').textContent") == "Classic Explorer", "Explorer Basics: Classic Explorer + 9 = 10 cards")
        tops = ev("[...document.querySelectorAll('.shop .row.r1 .item')].map(e => Math.round(e.getBoundingClientRect().top))")
        check(len(set(tops)) == 2, "Explorer Basics sits on two rows of 5 (%s)" % sorted(set(tops)))
        mx = ev("(() => { const r = document.getElementById('shoprows'); return r.scrollHeight - r.clientHeight; })()")
        for nmx, f in [("top", 0), ("middle", 0.5), ("bottom", 1)]:
            ev("v => document.getElementById('shoprows').scrollTop = v", int(mx * f)); pg.wait_for_timeout(150)
            pg.screenshot(path=O + nm + "-store-" + nmx + ".png")
        # buy Admiral Rex (45 > 42: greyed) then Lighthouse Keeper (25)
        check(ev("!!document.querySelector('.item[data-id=admiral] .act.need')"), "unaffordable price is greyed")
        ev("document.querySelector('.item[data-id=keeper] [data-act=shop-buy]').click()"); pg.wait_for_timeout(200)
        check(ev("document.getElementById('shopwallet').textContent") == "17" and ev("__FF.Progress.cur.treasure") == 105 and ev("__FF.Progress.points") == 0, "buying spends the wallet only (treasure/points untouched)")
        check(ev("document.querySelectorAll('.shop .row:not(.locked)').length") == 3, "spending below an unlock amount keeps rows open")
        check(ev("JSON.parse(localStorage.getItem('ff.guest.v2')).shop.wearing") == "keeper", "purchase + wearing saved in guest progress")
        # all open
        setup(ev, 400, 0, ["blackknight", "sea_home"], "blackknight")
        ev(GOMAP); pg.wait_for_timeout(1000); pg.click(".mapsvg .mshop image", force=True); pg.wait_for_timeout(400)
        check(ev("document.querySelectorAll('.shop .row.locked').length") == 0, "all collections open at 180+")
        check(ev("__FF.Progress.cur.shop.open.join()") == "1,2,3,4,5", "unlock flags saved")
        for r, lab in [(4, "kings-closet"), (5, "legends")]:
            ev("n => { const r = document.getElementById('shoprows'); r.scrollTop = r.querySelector('.row.r' + n).offsetTop - r.offsetTop - 6; }", r); pg.wait_for_timeout(150)
            pg.screenshot(path=O + nm + "-store-allopen-" + lab + ".png")
        ev("document.getElementById('shoprows').scrollTop = 0"); pg.wait_for_timeout(100); pg.screenshot(path=O + nm + "-store-allopen-top.png")
        counts = ev("[1,2,3,4,5].map(n => document.querySelectorAll('.shop .row.r' + n + ' .item').length)")
        check(counts == [10]*5, "5 collections x 10 cards = 50 (%s)" % counts)
        if nm == "desktop":
            print(ev("[...document.querySelectorAll('.shop .row')].map(r => r.querySelector('.rn').textContent + ': ' + [...r.querySelectorAll('.item .nm')].map(e=>e.textContent).join(', ')).join('\\n')"))
            # map marker in the knight
            ev(GOMAP); pg.wait_for_timeout(1000)
            pg.screenshot(path=O + "map-rex-knight.png")
            for oid in ["blackknight", "sea_home", "kra_home", "moon", "dragon"]:
                ev("id => { __FF.Progress.cur.shop.owned.push(id); __FF.Progress.cur.shop.wearing = id; }", oid)
                for stop, lab in [(1, "crossing"), (2, "runner"), (4, "climb"), (3, "cave")]:
                    if oid not in ("blackknight", "sea_home") and stop != 2: continue
                    ev("([s]) => __FF.arcTestStop(s, 1)", [stop]); pg.wait_for_timeout(2600)
                    pg.keyboard.down("ArrowRight" if stop != 4 else "ArrowRight"); pg.wait_for_timeout(500); pg.keyboard.up("ArrowRight")
                    if stop in (1,): pg.keyboard.press("ArrowUp"); pg.wait_for_timeout(120)
                    pg.wait_for_timeout(150)
                    pg.locator("#arcv").screenshot(path=O + "play-%s-%s.png" % (oid, lab))
                    ev("(() => { const b = document.createElement('button'); b.dataset.act = 'title'; document.body.appendChild(b); b.click(); b.remove(); })()"); pg.wait_for_timeout(300)
            ev("id => { __FF.Progress.cur.shop.wearing = id; }", "whiteknight")
            ev("__FF.duelLevel(1)"); pg.wait_for_timeout(5000)
            pg.screenshot(path=O + "duel-whiteknight.png")
            ev("(() => { const b = document.createElement('button'); b.dataset.act = 'title'; document.body.appendChild(b); b.click(); b.remove(); })()"); pg.wait_for_timeout(300)
            check(ev("__FF.rexIconSrc('default') !== __FF.rexIconSrc('goldknight')"), "scoreboard icon can show an outfit")
        pg.close()
    print("errors:", errs); check(not errs, "no page errors")
    br.close()
print("FAILS:", fails)
sys.exit(1 if fails else 0)
