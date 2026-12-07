# Rex's Outfit Shop (King's Closet round 1 = Red, Emerald, Copper Knight + Crystal Emperor + Sapphire Sovereign, Joe t428u): python3 qa/shop.test.py [base_url]  screenshots -> $OUT
# map shop button, round 1: 5 collections x 5 cards in one row each (Explorer Basics starts with Classic Explorer), round 2 outfits never shown (Joe t423u-t426u), sticky unlocks at each collection's price (Joe t408u), wallet-only spending,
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
        setup(ev, 105, 63, ["jungle", "sailor", "snorkel"], "snorkel", [1, 2, 3])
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
        check(ev("document.querySelectorAll('.shop .row.r1 .item').length") == 5 and ev("document.querySelector('.shop .row.r1 .item .nm').textContent") == "Classic Explorer", "Explorer Basics: Classic Explorer + 4 = 5 cards")
        tops = ev("[...document.querySelectorAll('.shop .row.r1 .item')].map(e => Math.round(e.getBoundingClientRect().top))")
        check(len(set(tops)) == 1, "Explorer Basics sits on one row of 5 (%s)" % sorted(set(tops)))
        tops = ev("[...document.querySelectorAll('.shop .row')].map(r => new Set([...r.querySelectorAll('.item, .door')].map(e => Math.round(e.getBoundingClientRect().top))).size)")
        check(tops == [1]*5, "every collection (open or locked) is one row (%s)" % tops)
        check(ev("[...document.querySelectorAll('.shop .row.locked')].map(r => r.querySelectorAll('.door').length).join()") == "5,5", "locked collections show 5 closed doors")
        mx = ev("(() => { const r = document.getElementById('shoprows'); return r.scrollHeight - r.clientHeight; })()")
        for nmx, f in [("top", 0), ("middle", 0.5), ("bottom", 1)]:
            ev("v => document.getElementById('shoprows').scrollTop = v", int(mx * f)); pg.wait_for_timeout(150)
            pg.screenshot(path=O + nm + "-store-" + nmx + ".png")
        # buy Admiral Rex (45 > 42: greyed) then Lighthouse Keeper (25)
        check(ev("!!document.querySelector('.item[data-id=admiral] .act.need')"), "unaffordable price is greyed")
        ev("document.querySelector('.item[data-id=ranger] [data-act=shop-buy]').click()"); pg.wait_for_timeout(200)
        check(ev("document.getElementById('shopwallet').textContent") == "17" and ev("__FF.Progress.cur.treasure") == 105 and ev("__FF.Progress.points") == 0, "buying spends the wallet only (treasure/points untouched)")
        check(ev("document.querySelectorAll('.shop .row:not(.locked)').length") == 3, "spending below a collection's price keeps it open")
        check(ev("JSON.parse(localStorage.getItem('ff.guest.v2')).shop.wearing") == "ranger", "purchase + wearing saved in guest progress")
        # Joe t408u: a collection opens at its own price (no separate unlock amount), with the map glow the first time
        for t, want_open in [(44, "1,2"), (45, "1,2,3"), (69, "1,2,3"), (70, "1,2,3,4"), (99, "1,2,3,4"), (100, "1,2,3,4,5")]:
            setup(ev, t, 0, [], "classic", [1])
            ev(GOMAP); pg.wait_for_timeout(700)
            check(ev("__FF.Progress.cur.shop.open.join()") == want_open, "a fresh guest with %d coins has collections %s open" % (t, want_open))
        setup(ev, 44, 0, [], "classic", [1, 2]); ev("__FF.Progress.cur.shop.seen = [1, 2]; __FF.Progress.save()")
        ev(GOMAP); pg.wait_for_timeout(700)
        check(not ev("__FF.shopHasNew()") and ev("document.querySelectorAll('.mapsvg .mshop.canbuy').length") == 0, "44 coins (rows 1-2 already seen): no glow, Captain's Collection still locked")
        ev("__FF.Progress.addTreasure(1)"); ev(GOMAP); pg.wait_for_timeout(700)
        check(ev("__FF.Progress.cur.shop.open.join()") == "1,2,3" and ev("__FF.shopAffordableRows().join()") == "1,2,3", "one more coin (45): Captain's Collection opens for good")
        check(ev("__FF.shopHasNew()") and ev("document.querySelectorAll('.mapsvg .mshop.canbuy').length") == 1, "...and the map shop glows for it")
        pg.click(".mapsvg .mshop image", force=True); pg.wait_for_timeout(400)
        check(ev("document.querySelectorAll('.shop .row.r3:not(.locked) [data-act=shop-buy]').length") == 5, "Captain's Collection: all 5 outfits buyable at 45")
        ev("document.querySelector('.item[data-id=admiral] [data-act=shop-buy]').click()"); pg.wait_for_timeout(200)
        check(ev("__FF.shopWallet()") == 0 and ev("__FF.Progress.cur.shop.open.join()") == "1,2,3" and ev("__FF.Progress.cur.shop.seen.join()") == "1,2,3", "after buying (wallet 0) it stays open and won't glow again")
        ev(GOMAP); pg.wait_for_timeout(500)
        check(ev("document.querySelectorAll('.mapsvg .mshop.canbuy').length") == 0, "no glow once seen")
        # Joe t410u: an existing save with 33 coins and the old unlock state (only Explorer Basics open, seen) opens First Mate on load
        ev("""() => { localStorage.setItem('ff.guest.v2', JSON.stringify(Object.assign(JSON.parse(localStorage.getItem('ff.guest.v2')), { treasure: 33, shop: { spent: 0, owned: [], open: [1], seen: [1], wearing: 'classic' } }))); }""")
        pg.reload(); pg.wait_for_timeout(1200); ev("__FF.guest(); __FF.setAnim(0)"); ev(GOMAP); pg.wait_for_timeout(800)
        check(ev("__FF.Progress.cur.shop.open.join()") == "1,2" and ev("JSON.parse(localStorage.getItem('ff.guest.v2')).shop.open.join()") == "1,2", "33-coin save from before: First Mate (25) opens on load and is saved, no new coin needed")
        check(ev("document.querySelectorAll('.mapsvg .mshop.canbuy').length") == 1, "...and the map shop glows for it")
        pg.click(".mapsvg .mshop image", force=True); pg.wait_for_timeout(400)
        check(ev("document.querySelectorAll('.shop .row.r2:not(.locked)').length") == 1 and ev("document.querySelectorAll('.shop .row.locked').length") == 3, "the shop shows First Mate open, 45/70/100 locked")
        ev(GOMAP); pg.wait_for_timeout(500)
        check(ev("document.querySelectorAll('.mapsvg .mshop.canbuy').length") == 0, "the glow was one-time (gone after visiting the shop)")
        # Joe t411u: it unlocks the moment the wallet reaches the price mid-level (coin pickup), saved at once, no popup
        if nm == "desktop":
            ev("""() => { __FF.reset(); __FF.guest(); const r = __FF.Progress.cur; r.treasure = 24; r.shop = { spent: 0, owned: [], open: [1], seen: [1], wearing: 'classic' };
              Object.assign(__FF.J, { op: 0, stop: 4, level: 1, phase: 'arcade', lives: 3, carry: 0, lastCarry: 0, done: false }); __FF.Progress.save(); __FF.arcadeScreen(); }""")
            pg.wait_for_timeout(600)
            ev("(() => { const a = __FF.arc; let n = 0; while (a.S.mode === 'ready' && n < 400) { a.steps(1); n++; } })()")
            check(ev("JSON.parse(localStorage.getItem('ff.guest.v2')).shop.open.join()") == "1", "level starts at 24 coins: First Mate locked")
            ev("__FF.arc.holdThrows(true); __FF.arc.clearBalls(); __FF.arc.teleport(216, 1); __FF.arc.steps(2)")
            saved = ev("JSON.parse(localStorage.getItem('ff.guest.v2'))")
            check(saved["treasure"] == 25 and saved["shop"]["open"] == [1, 2] and ev("__FF.arc.S.mode") == "play", "grab 1 coin mid-level: 25 coins, First Mate unlocked and saved while the level is still playing")
            check(ev("__FF.G.overlay") in (None, "", False) and not ev("!!document.getElementById('shop')"), "no popup or interruption in the level")
            ev("__FF.arcCleanup()")
        # migration: open what the wallet covers or what holds an owned outfit; keep anything already open
        mig = ev("""() => [__FF.shopNorm({ spent: 0, owned: [], open: [1] }, 45).open.join(),
                           __FF.shopNorm({ spent: 0, owned: ['sea_home'], open: [1] }, 3).open.join(),
                           __FF.shopNorm({ spent: 10, owned: [], open: [1, 4] }, 30).open.join(),
                           __FF.shopNorm({}, 0).open.join()]""")
        check(mig == ["1,2,3", "1,5", "1,4", "1"], "migration: wallet covers the price / owned outfit / already open stay open (%s)" % mig)
        # all open
        setup(ev, 400, 0, ["redknight", "sea_home"], "redknight")
        ev(GOMAP); pg.wait_for_timeout(1000); pg.click(".mapsvg .mshop image", force=True); pg.wait_for_timeout(400)
        check(ev("document.querySelectorAll('.shop .row.locked').length") == 0, "all collections open at 100+")
        check(ev("__FF.Progress.cur.shop.open.join()") == "1,2,3,4,5", "unlock flags saved")
        for r, lab in [(4, "kings-closet"), (5, "legends")]:
            ev("n => { const r = document.getElementById('shoprows'); r.scrollTop = r.querySelector('.row.r' + n).offsetTop - r.offsetTop - 6; }", r); pg.wait_for_timeout(150)
            pg.screenshot(path=O + nm + "-store-allopen-" + lab + ".png")
        ev("document.getElementById('shoprows').scrollTop = 0"); pg.wait_for_timeout(100); pg.screenshot(path=O + nm + "-store-allopen-top.png")
        counts = ev("[1,2,3,4,5].map(n => document.querySelectorAll('.shop .row.r' + n + ' .item').length)")
        check(counts == [5]*5, "5 collections x 5 cards = 25 (%s)" % counts)
        names = ev("[...document.querySelectorAll('.shop .row')].map(r => [...r.querySelectorAll('.item .nm')].map(e=>e.textContent).join(',')).join('|')")
        check(names == "Classic Explorer,Jungle Scout,Sunset Trekker,Beach Breeze,Desert Ranger|Sailor Stripes,Treasure Hunter,Rainforest Ranger,Tropic Poncho,Snorkel Scout|Harbor Captain,Star Navigator,Admiral Rex,Top Hat Skipper,Flag Commodore|Red Knight,Emerald Knight,Copper Knight,Crystal Emperor,Sapphire Sovereign|Seahawks Home,Seahawks Wolf Grey,Mariners Teal,Kraken Home,Tide Breaker", "round 1 lineup in each collection (%s)" % names)
        check(ev("['blackknight','goldknight','whiteknight'].map(id => __FF.Wardrobe.inShop(id)).join()") == "false,false,false" and ev("['redknight','rosegold','rainbow'].map(id => __FF.Wardrobe.inShop(id)).join()") == "true,true,true", "King's Closet swap (Joe t428u): Red, Emerald, Copper in round 1; Black, Gold, White wait for round 2")
        r2 = ev("__FF.Wardrobe.OUTFITS.filter(o => o.round === 2).map(o => o.name)")
        check(len(r2) == 25 and len(ev("__FF.Wardrobe.SHOP")) == 24, "25 round 2 outfits kept in the code, 24 + Classic sold")
        page_txt = ev("document.body.innerText + ' ' + [...document.querySelectorAll('[title],[aria-label],[alt]')].map(e => (e.title||'') + (e.getAttribute('aria-label')||'') + (e.alt||'')).join(' ')")
        check(not [n for n in r2 if n in page_txt] and all(x not in page_txt.lower() for x in ["round 2", "round two", "coming soon", "more coming", " of 10"]), "no round 2 names or hints anywhere on the shop")
        # Joe t426u: an older save that bought and wears a round 2 outfit keeps it on, quietly; it cannot be bought now
        setup(ev, 400, 25, ["storm"], "storm", [1, 2, 3, 4, 5])
        ev(GOMAP); pg.wait_for_timeout(600)
        check(ev("__FF.Progress.cur.shop.owned.join()") == "storm" and ev("__FF.rexOutfit()") == "storm" and ev("__FF.Wardrobe.current") == "storm", "older save: still owns and wears its round 2 outfit (not reset to Classic)")
        check(ev("__FF.shopAffordableRows().join()") == "1,2,3,4,5", "glow counts round 1 outfits only")
        pg.click(".mapsvg .mshop image", force=True); pg.wait_for_timeout(400)
        check(ev("[1,2,3,4,5].map(n => document.querySelectorAll('.shop .row.r' + n + ' .item').length).join()") == "5,5,5,5,5" and not ev("!!document.querySelector('.item[data-id=storm]')"), "older save: still 5 cards per collection, no round 2 card")
        ev("__FF.shopBuy('moon')"); pg.wait_for_timeout(100)
        check(ev("__FF.Progress.cur.shop.owned.join()") == "storm" and ev("__FF.shopWallet()") == 375, "a round 2 outfit cannot be bought")
        check(ev("JSON.parse(localStorage.getItem('ff.guest.v2')).shop.wearing") == "storm", "older save keeps the round 2 outfit on after a reload save")
        if nm == "desktop":
            print(ev("[...document.querySelectorAll('.shop .row')].map(r => r.querySelector('.rn').textContent + ': ' + [...r.querySelectorAll('.item .nm')].map(e=>e.textContent).join(', ')).join('\\n')"))
            # map marker in the knight
            ev(GOMAP); pg.wait_for_timeout(1000)
            pg.screenshot(path=O + "map-rex-knight.png")
            for oid in ["redknight", "sea_home", "sea_away", "kra_home", "moon", "dragon"]:
                ev("id => { __FF.Progress.cur.shop.owned.push(id); __FF.Progress.cur.shop.wearing = id; }", oid)
                for stop, lab in [(1, "crossing"), (2, "runner"), (4, "climb"), (3, "cave")]:
                    if oid not in ("redknight", "sea_home", "sea_away") and stop != 2: continue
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
            check(ev("__FF.rexIconSrc('default') !== __FF.rexIconSrc('redknight')"), "scoreboard icon can show an outfit")
        pg.close()
    print("errors:", errs); check(not errs, "no page errors")
    br.close()
print("FAILS:", fails)
sys.exit(1 if fails else 0)
