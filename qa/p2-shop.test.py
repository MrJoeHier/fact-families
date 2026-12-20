# Part 2 Reginald Outfit Shop + West Map Shop/Trophy + Mixed Rex/Reginald Scoreboard (Joe t613u-t618u)
# python3 qa/p2-shop.test.py [base_url]   local guest data only; Firebase/Google blocked.
import sys, os
from playwright.sync_api import sync_playwright
from PIL import Image

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18741/"
SHOT_DIR = os.environ.get("SHOT_DIR", "/workspace/ff-live-shots/p2-shop")
os.makedirs(SHOT_DIR, exist_ok=True)
fails = []

def check(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c:
        fails.append(m)

def rects_overlap(a, b, pad=0):
    return not (a["right"] + pad <= b["left"] or b["right"] + pad <= a["left"] or a["bottom"] + pad <= b["top"] or b["bottom"] + pad <= a["top"])

def save_jpg(png_path, jpg_path, max_w=1200, quality=84):
    im = Image.open(png_path).convert("RGB")
    if im.width > max_w:
        im = im.resize((max_w, int(im.height * max_w / im.width)), Image.LANCZOS)
    im.save(jpg_path, "JPEG", quality=quality, optimize=True)
    # ensure < 250 KB
    q = quality
    while os.path.getsize(jpg_path) > 240_000 and q > 55:
        q -= 6
        im.save(jpg_path, "JPEG", quality=q, optimize=True)
    try:
        os.remove(png_path)
    except OSError:
        pass
    print("  shot:", jpg_path, f"({os.path.getsize(jpg_path)//1024} KB)")

GOMAP = "(() => { const b = document.createElement('button'); b.dataset.act = 'map'; document.body.appendChild(b); b.click(); b.remove(); })()"

def setup_both_maps(ev, treasure=450, rex_owned=("sea_home",), rex_wear="sea_home", p2_owned=(), p2_wear="r_classic", part=2):
    ev("__FF.reset(); __FF.guest(); __FF.setAnim(0)")
    ev("""([t, ro, rw, po, pw, pt]) => {
        const r = __FF.Progress.cur;
        r.treasure = t;
        r.journey.done = true;
        r.journey.stop = 11;
        r.journey.best = { stop: 11, level: 4, done: true };
        r.shop = { spent: 0, owned: ro, wearing: rw, open: [1,2,3,4,5], seen: [1,2,3,4,5] };
        r.shop2 = { owned: po, wearing: pw, open: [1,2,3,4,5], seen: [1,2,3,4,5] };
        r.p2 = { v: 3, op: 0, stop: 3, level: 2, phase: "math", lives: 3, carry: 0, done: false, bike: true, here: pt === 2, seen: {}, best: { stop: 3, level: 2, done: false } };
        if (pt === 2) __FF.p2.p2Enter(); else __FF.p2.p2Leave();
        __FF.Progress.save();
    }""", [treasure, list(rex_owned), rex_wear, list(p2_owned), p2_wear, part])

WANT_R4 = ["r_steelers", "r_packers", "r_yankees", "r_dodgers", "r_niners"]
WANT_R5 = ["r_sea_throw", "r_sea_green", "r_mar_home", "r_mar_cream", "r_kra_winter"]

with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    for nm, vp, kw in [
        ("ipad", {"width": 1024, "height": 768}, {"has_touch": True, "is_mobile": True, "device_scale_factor": 2}),
        ("iphone", {"width": 844, "height": 390}, {"has_touch": True, "is_mobile": True, "device_scale_factor": 2}),
        ("desktop", {"width": 1280, "height": 800}, {}),
    ]:
        print("==", nm)
        errs = []
        ctx = br.new_context(viewport=vp, **kw)
        ctx.route("**/*googleapis.com/**", lambda r: r.abort())
        ctx.route("**/*firebaseio.com/**", lambda r: r.abort())
        ctx.route("**/*firebasedatabase.app/**", lambda r: r.abort())
        ctx.route("**/*gstatic.com/**", lambda r: r.abort())
        pg = ctx.new_page()
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.add_init_script("localStorage.setItem('ff.intro.v1', '1')")
        pg.goto(BASE)
        pg.wait_for_timeout(900)
        ev = pg.evaluate
        tap = (lambda s: pg.tap(s, force=True)) if kw else (lambda s: pg.click(s, force=True))

        # 1. West map shows Shop and Trophy cleanly without overlap
        setup_both_maps(ev, treasure=450, rex_owned=("sea_home",), rex_wear="sea_home", part=2)
        ev(GOMAP)
        pg.wait_for_timeout(700)
        check(ev("!!document.querySelector('.cscreen.map.p2')"), "West map opens")
        check(ev("!!document.querySelector('.mapsvg .mshop[data-act=shop]')"), "West map has Shop button")
        check(ev("!!document.querySelector('.mapsvg .mtroph[data-act=board]')"), "West map has Trophy button")

        boxes = ev("""() => {
            const box = sel => {
                const el = document.querySelector(sel);
                if (!el) return null;
                const r = el.getBoundingClientRect();
                return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
            };
            const stops = [...document.querySelectorAll('.mapsvg .stop .scirc')].map(el => {
                const r = el.getBoundingClientRect();
                return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
            });
            return { shop: box('.mapsvg .mshop image'), trophy: box('.mapsvg .mtroph'), east: box('.p2arrow.toEast'), header: box('.mtop'), stops };
        }""")
        check(boxes["shop"] and boxes["shop"]["width"] > 20 and boxes["shop"]["height"] > 15, "West map Shop has visible size")
        check(boxes["trophy"] and boxes["trophy"]["width"] > 20 and boxes["trophy"]["height"] > 15, "West map Trophy has visible size")
        check(not rects_overlap(boxes["shop"], boxes["trophy"]), "Shop and Trophy do not overlap")
        check(not rects_overlap(boxes["shop"], boxes["east"]), "Shop and EAST arrow do not overlap")
        check(not rects_overlap(boxes["trophy"], boxes["east"]), "Trophy and EAST arrow do not overlap")
        check(not rects_overlap(boxes["shop"], boxes["header"]), "Shop does not overlap header")
        check(not rects_overlap(boxes["trophy"], boxes["header"]), "Trophy does not overlap header")
        check(all(not rects_overlap(boxes["shop"], st) for st in boxes["stops"]), "Shop does not overlap any West map stop")
        check(all(not rects_overlap(boxes["trophy"], st) for st in boxes["stops"]), "Trophy does not overlap any West map stop")

        # 2. Opening Shop on West map shows Reginald's 5-row shop with all 25 outfits
        tap(".mapsvg .mshop image")
        pg.wait_for_timeout(500)
        check(ev("document.getElementById('shop')?.dataset.hero") == "reginald", "West map opens Reginald's shop")
        check("Reginald" in ev("document.querySelector('#shop .ttl').textContent"), "Shop title names Reginald")
        check(ev("[1,2,3,4,5].map(n => document.querySelectorAll('.shop .row.r' + n + ' .item').length)") == [5]*5, "5 rows x 5 outfits (25 total)")
        names = ev("[1,2,3,4,5].map(n => document.querySelector('.shop .row.r' + n + ' .rn').textContent)")
        want_names = ["West Sea Basics", "West Sea Essentials", "Royal Closet", "Pro Legends", "Legends of the Sea"]
        check(names == want_names, f"Reginald row titles (Joe t627u) {names}")
        rex_names = ev("Wardrobe.ROWS.map(R => R.name)")
        check(rex_names == ["Explorer Basics", "First Mate Essentials", "Captain's Collection", "King's Closet", "Legends of the Sea"], f"Rex Part 1 row titles unchanged {rex_names}")
        r4 = ev("[...document.querySelectorAll('.shop .row.r4 .item')].map(e => e.dataset.id)")
        r5 = ev("[...document.querySelectorAll('.shop .row.r5 .item')].map(e => e.dataset.id)")
        check(r4 == WANT_R4, f"Row 4 classic sports ids {r4}")
        check(r5 == WANT_R5, f"Row 5 Legends of the Sea ids {r5}")
        shop_txt = ev("document.getElementById('shop').innerText")
        check("Sonics" not in shop_txt, "No Sonics in Reginald's shop")
        for team in ["Steelers", "Packers", "Yankees", "Dodgers", "49ers", "Seahawks Throwback", "Seahawks Action Green", "Mariners Home White", "Mariners Sunday Cream", "Kraken Winter Classic"]:
            check(team in shop_txt, f"Shop lists {team}")

        # 3. Buying and equipping a Reginald outfit spends from shared wallet, updates map & gameplay, persists across reload
        w0 = ev("__FF.shopWallet()")
        ev("() => { const r = document.getElementById('shoprows'); const row = r.querySelector('.row.r4'); r.scrollTop = Math.max(0, row.offsetTop - r.offsetTop - 6); }")
        pg.wait_for_timeout(200)
        tap(".item[data-id=r_steelers] [data-act=shop-buy]")
        pg.wait_for_timeout(400)
        check(ev("__FF.shopWallet()") == w0 - 70, f"Buying Steelers spent 70 from shared wallet ({w0} -> {ev('__FF.shopWallet()')})")
        check(ev("__FF.reginaldOutfit()") == "r_steelers", "Reginald is wearing r_steelers")
        check(ev("__FF.rexOutfit()") == "sea_home", "Rex's equipped outfit (sea_home) is untouched")
        check(ev("document.getElementById('shopwearing').textContent") == "Pittsburgh Steelers", "Mirror shows Pittsburgh Steelers")

        # Also buy Seahawks Throwback in Row 5
        ev("() => { const r = document.getElementById('shoprows'); const row = r.querySelector('.row.r5'); r.scrollTop = Math.max(0, row.offsetTop - r.offsetTop - 6); }")
        pg.wait_for_timeout(200)
        tap(".item[data-id=r_sea_throw] [data-act=shop-buy]")
        pg.wait_for_timeout(400)
        check(ev("__FF.shopWallet()") == w0 - 170, "Buying Seahawks Throwback spent 100 more from shared wallet")
        check(ev("__FF.reginaldOutfit()") == "r_sea_throw", "Reginald is wearing r_sea_throw")

        # Check West map marker updated & differs from classic
        ev(GOMAP)
        pg.wait_for_timeout(600)
        mark_throw = ev("document.querySelector('#rexm image').getAttribute('href')")
        check(bool(mark_throw and mark_throw.startswith("data:image/png")), "West map marker renders PNG for Reginald")
        if nm == "ipad":
            tmp_png = "/tmp/west-map-shop-ipad.png"
            pg.screenshot(path=tmp_png)
            save_jpg(tmp_png, os.path.join(SHOT_DIR, "west-map-shop-ipad.jpg"))

        # Check Part 2 gameplay rendering (P2Art.hero draws non-identical pixels for r_sea_throw vs r_classic)
        diff_px = ev("""() => {
            const draw = id => {
                const cv = document.createElement('canvas'); cv.width = 24; cv.height = 24;
                const c = cv.getContext('2d');
                __FF.p2.P2Art.hero(c, 'stand', 6, 4, false, { outfit: id });
                return cv.toDataURL();
            };
            return draw('r_classic') !== draw('r_sea_throw') && draw('r_classic') !== draw('r_steelers');
        }""")
        check(diff_px, "P2Art.hero renders equipped outfits distinctly in Part 2 gameplay")

        # Check reload persistence
        pg.reload()
        pg.wait_for_timeout(900)
        ev("__FF.guest(); __FF.setAnim(0)")
        check(ev("__FF.reginaldOutfit()") == "r_sea_throw", "Reginald outfit persists after reload")
        check(ev("__FF.rexOutfit()") == "sea_home", "Rex outfit persists after reload")
        check(ev("__FF.shopWallet()") == w0 - 170, "Shared wallet persists after reload")
        check(ev("__FF.FFCloud.outfitOf(__FF.Progress.cur)") == "r_sea_throw", "Cloud board row outfitOf returns r_sea_throw when on Part 2")

        # 4. Switching back to East map shows Rex's shop & untouched Rex wardrobe
        ev("__FF.p2.p2SlideTo(1)")
        pg.wait_for_timeout(500)
        check(ev("__FF.FFCloud.outfitOf(__FF.Progress.cur)") == "sea_home", "Cloud board row outfitOf switches to Rex's sea_home when back on Part 1")
        tap(".mapsvg .mshop image")
        pg.wait_for_timeout(500)
        check(ev("document.getElementById('shop')?.dataset.hero") == "rex", "East map opens Rex's shop")
        check(ev("document.getElementById('shopwearing').textContent") == "Seahawks Home", "Rex is still wearing Seahawks Home")
        check(ev("parseInt(document.getElementById('shopwallet').textContent, 10)") == w0 - 170, "Rex's shop shows the same shared wallet")

        # 5. Scoreboard renders a mix of Rex (Part 1) and Reginald (Part 2) players
        ev("""() => {
            __FF.FFCloud.board = {
                u1: { name: 'Maya', stop: 11, level: 4, done: true, points: 98500, facts: 900, ts: 100, hidden: false, outfit: 'r_sea_throw' },
                u2: { name: 'Liam', stop: 11, level: 4, done: true, points: 91200, facts: 880, ts: 101, hidden: false, outfit: 'r_steelers' },
                u3: { name: 'Noah', stop: 11, level: 3, done: false, points: 84100, facts: 810, ts: 102, hidden: false, outfit: 'sea_home' },
                u4: { name: 'Chloe', stop: 10, level: 4, done: false, points: 79300, facts: 760, ts: 103, hidden: false, outfit: 'r_kra_winter' },
                u5: { name: 'Ethan', stop: 9, level: 2, done: false, points: 71500, facts: 680, ts: 104, hidden: false, outfit: 'mar_teal' },
                u6: { name: 'Zoe', stop: 8, level: 3, done: false, points: 65200, facts: 610, ts: 105, hidden: false, outfit: 'r_packers' },
                u7: { name: 'Lucas', stop: 6, level: 1, done: false, points: 52100, facts: 490, ts: 106, hidden: false, outfit: 'kra_away' },
                u8: { name: 'Ava', stop: 4, level: 2, done: false, points: 38400, facts: 350, ts: 107, hidden: false, outfit: 'default' }
            };
            __FF.showBoard();
        }""")
        pg.wait_for_timeout(600)
        heroes = ev("[...document.querySelectorAll('.sb .tsr:not(.empty) img.trex')].map(i => ({ hero: i.dataset.hero, outfit: i.dataset.outfit, ok: i.src.startsWith('data:image/png') }))")
        check(len(heroes) == 9, f"Scoreboard rendered 9 mixed rows (8 cloud + 1 guest: {len(heroes)})")
        check(sum(1 for h in heroes if h["hero"] == "reginald") == 4, "4 Reginald rows on mixed scoreboard")
        check(sum(1 for h in heroes if h["hero"] == "rex") == 5, "5 Rex rows on mixed scoreboard (4 cloud + 1 Part 1 guest)")
        check(all(h["ok"] for h in heroes), "All scoreboard hero sprites rendered cleanly")
        if nm == "ipad":
            tmp_sb = "/tmp/scoreboard-mixed.png"
            pg.screenshot(path=tmp_sb)
            save_jpg(tmp_sb, os.path.join(SHOT_DIR, "scoreboard-mixed.jpg"))

            # Also render the crisp 5-row Reginald outfit preview sheet!
            sheet_url = ev("""() => {
                const W = __FF.ReginaldWardrobe;
                const CW = 160, CH = 150, PAD = 16, HEAD = 58, ROWH = 34;
                const width = PAD * 2 + CW * 5;
                const height = HEAD + PAD + 5 * (ROWH + CH + 12);
                const cv = document.createElement('canvas'); cv.width = width; cv.height = height;
                const c = cv.getContext('2d'); c.imageSmoothingEnabled = false;
                c.fillStyle = '#23160c'; c.fillRect(0, 0, width, height);
                c.fillStyle = '#ffd23f'; c.font = 'bold 24px system-ui, sans-serif';
                c.fillText("Reginald's Part 2 Outfit Shop — All 25 Outfits", PAD, 34);
                c.fillStyle = '#e8d8b8'; c.font = '13px system-ui, sans-serif';
                c.fillText("West Sea Outfitters · Every outfit keeps Reginald's brown hair; a profile beard (Yankees: mustache only)", PAD, 52);
                W.ROWS.forEach((R, ri) => {
                    const y0 = HEAD + ri * (ROWH + CH + 12);
                    c.fillStyle = '#3a2414'; c.fillRect(PAD, y0, CW * 5, ROWH - 4);
                    c.fillStyle = '#ffd23f'; c.font = 'bold 15px system-ui, sans-serif';
                    c.fillText('ROW ' + R.n + ' · ' + R.name + '  (' + R.price + ' coins' + (R.n === 1 ? ', #1 Free' : '') + ')', PAD + 10, y0 + 21);
                    const list = (R.n === 1 ? [W.CLASSIC] : []).concat(W.OUTFITS.filter(o => o.row === R.n));
                    list.forEach((o, ci) => {
                        const x = PAD + ci * CW, y = y0 + ROWH;
                        c.fillStyle = '#2f1e12'; c.fillRect(x + 3, y, CW - 6, CH);
                        c.strokeStyle = '#7a5634'; c.lineWidth = 2; c.strokeRect(x + 3, y, CW - 6, CH);
                        const tmp = document.createElement('canvas');
                        W.drawCard(tmp, o, 4);
                        c.imageSmoothingEnabled = false;
                        c.drawImage(tmp, x + Math.round((CW - tmp.width) / 2), y + 8);
                        c.fillStyle = '#fff3d6'; c.font = 'bold 12px system-ui, sans-serif'; c.textAlign = 'center';
                        c.fillText(o.name, x + CW / 2, y + CH - 12);
                        c.textAlign = 'left';
                    });
                });
                return cv.toDataURL('image/png');
            }""")
            import base64
            tmp_sheet = "/tmp/reginald-shop-rows.png"
            with open(tmp_sheet, "wb") as f:
                f.write(base64.b64decode(sheet_url.split(",", 1)[1]))
            save_jpg(tmp_sheet, os.path.join(SHOT_DIR, "reginald-shop-rows.jpg"), max_w=1000, quality=85)

        check(not errs, f"no page errors ({errs[:3]})")
        ctx.close()