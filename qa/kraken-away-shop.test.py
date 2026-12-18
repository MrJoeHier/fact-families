# FF-105 (Joe t609u/t610u): Legends of the Sea sells Kraken Away instead of Tide Breaker.
# python3 qa/kraken-away-shop.test.py [base_url]   local guest data only; Firebase/Google blocked.
import sys, os
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18741/"
O = os.environ.get("OUT", "/tmp/ffqa/kraken/"); os.makedirs(O, exist_ok=True)
SHOT = os.environ.get("SHOT", "")
fails = []
def check(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
GOMAP = "(() => { const b = document.createElement('button'); b.dataset.act = 'map'; document.body.appendChild(b); b.click(); b.remove(); })()"
def setup(ev, treasure, owned=(), wearing="classic"):
    ev("__FF.reset(); __FF.guest(); __FF.setAnim(0)")
    ev("""([t, ow, we]) => { const r = __FF.Progress.cur; r.treasure = t; r.shop = { spent: 0, owned: ow, wearing: we, open: [1,2,3,4,5] }; __FF.Progress.save(); }""", [treasure, list(owned), wearing])
WANT = ["sea_home", "sea_grey", "mar_teal", "kra_home", "kra_away"]
with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    for nm, vp, kw in [("ipad", {"width": 1024, "height": 768}, {"has_touch": True, "is_mobile": True, "device_scale_factor": 2}),
                       ("iphone", {"width": 844, "height": 390}, {"has_touch": True, "is_mobile": True, "device_scale_factor": 2}),
                       ("desktop", {"width": 1280, "height": 800}, {})]:
        print("==", nm); errs = []; blocked = []
        ctx = br.new_context(viewport=vp, **kw)
        def block(route):
            blocked.append(route.request.url); route.abort()
        ctx.route("**/*googleapis.com/**", block); ctx.route("**/*firebaseio.com/**", block); ctx.route("**/*firebasedatabase.app/**", block); ctx.route("**/*gstatic.com/**", block)
        pg = ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.add_init_script("localStorage.setItem('ff.intro.v1', '1')"); pg.goto(BASE); pg.wait_for_timeout(1000); ev = pg.evaluate
        tap = (lambda s: pg.tap(s, force=True)) if kw else (lambda s: pg.click(s, force=True))
        setup(ev, 400)
        ev(GOMAP); pg.wait_for_timeout(1000); tap(".mapsvg .mshop image"); pg.wait_for_timeout(500)
        check(ev("!!document.getElementById('shop')"), "shop opens")
        ids = ev("[...document.querySelectorAll('.shop .row.r5 .item')].map(e => e.dataset.id)")
        names = ev("[...document.querySelectorAll('.shop .row.r5 .item .nm')].map(e => e.textContent)")
        codes = ev("[...document.querySelectorAll('.shop .row.r5 .item')].map(e => (e.querySelector('.code')||{}).textContent || '')")
        check(ids == WANT, "Legends of the Sea lineup ids %s" % ids)
        check(names == ["Seahawks Home", "Seahawks Wolf Grey", "Mariners Teal", "Kraken Home", "Kraken Away"], "Legends of the Sea names %s" % names)
        print("   card codes:", codes)
        check(not ev("!!document.querySelector('.item[data-id=tidal]')"), "Tide Breaker is not shown")
        txt = ev("document.body.innerText")
        check("Tide Breaker" not in txt and "round 2" not in txt.lower(), "no Tide Breaker / hidden-set text on the page")
        check(ev("[1,2,3,4,5].map(n => document.querySelectorAll('.shop .row.r' + n + ' .item').length)") == [5]*5, "5 cards in every collection")
        # shop row 5 into view and capture
        ev("() => { const r = document.getElementById('shoprows'); const row = r.querySelector('.row.r5'); r.scrollTop = Math.max(0, row.offsetTop - r.offsetTop - 6); }"); pg.wait_for_timeout(400)
        pg.screenshot(path=O + nm + "-shop-row5.png")
        if SHOT and nm == "ipad":
            row = pg.locator(".shop .row.r5"); row.scroll_into_view_if_needed(); pg.wait_for_timeout(300)
            pg.screenshot(path=O + "ipad-row5-element.png")
        # buy Kraken Away
        w0 = ev("__FF.shopWallet()")
        btn = ".item[data-id=kra_away] [data-act=shop-buy]"
        check(ev("!!document.querySelector('%s')" % btn), "Kraken Away has a buy button")
        tap(btn); pg.wait_for_timeout(500)
        check(ev("__FF.Progress.cur.shop.owned.indexOf('kra_away')") >= 0, "Kraken Away bought")
        check(ev("__FF.Progress.cur.shop.wearing") == "kra_away" and ev("__FF.rexOutfit()") == "kra_away", "buying puts Kraken Away on")
        check(ev("__FF.shopWallet()") == w0 - 100, "wallet went down by 100 (%s -> %s)" % (w0, ev("__FF.shopWallet()")))
        check(ev("document.getElementById('shopwearing').textContent") == "Kraken Away", "mirror label says Kraken Away")
        check(ev("JSON.parse(localStorage.getItem('ff.guest.v2')).shop.wearing") == "kra_away", "saved in guest progress")
        ev("document.getElementById('shoprows').scrollTop = document.getElementById('shoprows').scrollHeight"); pg.wait_for_timeout(300)
        pg.screenshot(path=O + nm + "-shop-wearing-kra.png")
        mir = pg.locator("#shopmirror")
        mir.screenshot(path=O + nm + "-mirror-kra_away.png")
        # compare mirror with Kraken Home to be sure it is a different uniform
        # switch back to classic then wear Kraken Away again
        ev("__FF.shopWear('classic')"); pg.wait_for_timeout(200)
        check(ev("__FF.Progress.cur.shop.wearing") == "classic", "can change back to Classic")
        ev("__FF.shopWear('kra_away')"); pg.wait_for_timeout(200)
        check(ev("__FF.Progress.cur.shop.wearing") == "kra_away" and ev("__FF.rexOutfit()") == "kra_away", "can put Kraken Away back on")
        # Tide Breaker cannot be bought now
        ev("__FF.shopBuy('tidal')"); pg.wait_for_timeout(100)
        check(ev("__FF.Progress.cur.shop.owned.indexOf('tidal')") < 0, "Tide Breaker cannot be bought")
        # Rex drawn in the arcade with Kraken Away
        ev(GOMAP); pg.wait_for_timeout(1000)
        check(ev("__FF.rexOutfit()") == "kra_away", "map keeps Kraken Away on")
        pg.screenshot(path=O + nm + "-map-kra_away.png")
        # reload: still wearing
        pg.reload(); pg.wait_for_timeout(1200); ev("__FF.guest(); __FF.setAnim(0)")
        check(ev("__FF.Progress.cur.shop.wearing") == "kra_away", "still wearing Kraken Away after reload")
        # older save that bought and wears Tide Breaker keeps it
        setup(ev, 300, ["tidal"], "tidal")
        ev(GOMAP); pg.wait_for_timeout(900)
        check(ev("__FF.Progress.cur.shop.owned.indexOf('tidal')") >= 0 and ev("__FF.rexOutfit()") == "tidal", "older save that owns and wears Tide Breaker keeps it on")
        tap(".mapsvg .mshop image"); pg.wait_for_timeout(500)
        ids = ev("[...document.querySelectorAll('.shop .row.r5 .item')].map(e => e.dataset.id)")
        check(ids == WANT, "older Tide Breaker save still sees the new lineup %s" % ids)
        check(ev("document.getElementById('shopwearing').textContent") == "Tide Breaker", "older save's mirror still names Tide Breaker")
        check(not errs, "no page errors (%s)" % errs[:3])
        ctx.close()
    br.close()
print("FAILS:", len(fails))
for f in fails: print("  -", f)
sys.exit(1 if fails else 0)
