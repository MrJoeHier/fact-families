# Cave levels (Cargo Maze, the Treasure Hold's 4 levels, the Crystal Caves' 4 levels): every gold piece can be reached from the start and Rex
# can always get out again afterwards (no one-block pit, no dead-end alcove): python3 qa/cave-gold.test.py [base_url]
# Joe 2026-12-02 (t182u): Cargo Maze's gold next to the trapdoor sat over a pit Rex could not leave.
import sys, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18601/"
fails = []
def check(c, m):
    print(("  ok  " if c else "  FAIL ") + m)
    if not c: fails.append(m)
JS = r"""([stop, lv]) => {
  __FF.Progress.cur || __FF.Progress.loginGuest(); __FF.arcCleanup && __FF.arcCleanup();
  const b = __FF.arcLevel(stop, lv); __FF.arcTest(b.engine, b.layout); __FF.arc.destroy();
  const a = __FF.arc, R = a.rules, rows = R.ROWS, cols = R.COLS, title = a.layout.title;
  const key = (c, r) => c + "," + r; const SC = new Set(); a.layout.map.forEach((row, r) => { for (let c = 0; c < row.length; c++) if (row[c] === 'S') SC.add(c + ',' + r); }); const LAD = (c, r) => R.isLadder(c, r) || R.tile(c, r) === 'U' || SC.has(c + ',' + r);   // U = the ruby chamber's ladders, open once the ruby is taken
  const fall = (c, r) => { while (r + 1 < rows && !R.supported(c, r) && !SOL(c, r + 1)) r++; return r; };
  let OPEN = false;   // true once the ruby is taken: the crystal steps (U) are solid no more
  const SOL = (c, r) => (OPEN && R.tile(c, r) === 'U') ? false : R.isSolid(c, r);
  const edges = (c, r) => {
    const out = [];
    if (!R.supported(c, r) && !SOL(c, r + 1)) return [[c, r + 1]];
    for (const d of [-1, 1]) if (!SOL(c + d, r) && c + d >= 0 && c + d < cols) out.push([c + d, r]);
    if (LAD(c, r) && !SOL(c, r - 1) && r > 0) out.push([c, r - 1]);
    if (LAD(c, r + 1) && !SOL(c, r + 1) || (!SOL(c, r + 1) && R.tile(c, r + 1) !== "." && r + 1 < rows)) out.push([c, r + 1]);
    if (R.isRope(c, r) && !SOL(c, r + 1) && r + 1 < rows) out.push([c, r + 1]);   // let go of a rope
    if (R.tile(c, r + 1) === "T") out.push([c, fall(c, r + 2)]);   // a trapdoor drops Rex to the floor below
    for (const d of [-1, 1]) if (R.diggable(c + d, r + 1) && !SOL(c + d, r) && !R.isLadder(c + d, r) && !R.isRope(c, r)) out.push([c + d, r + 1]);   // dig, then drop in
    return out.filter(([x, y]) => x >= 0 && y >= 0 && x < cols && y < rows);
  };
  const sc = a.rex.c, sr = a.rex.r, seen = new Set([key(sc, sr)]), q = [[sc, sr]], adj = new Map();
  while (q.length) { const [c, r] = q.shift(); const e = edges(c, r); adj.set(key(c, r), e); for (const [x, y] of e) if (!seen.has(key(x, y))) { seen.add(key(x, y)); q.push([x, y]); } }
  const fwd = seen; OPEN = true; const adj2 = new Map(), seen2 = new Set(seen), q2 = [...seen]; while (q2.length) { const k = q2.shift(), [c, r] = k.split(',').map(Number); const e = edges(c, r); adj2.set(k, e); for (const [x, y] of e) if (!seen2.has(key(x, y))) { seen2.add(key(x, y)); q2.push(key(x, y)); } }
  // cells from which the exit (the S ladder up out of the level / the top row) is reachable
  const rev = new Map(); for (const [k, es] of adj2) for (const [x, y] of es) { const kk = key(x, y); (rev.get(kk) || rev.set(kk, []).get(kk)).push(k); }
  const good = new Set(), st = []; for (const k of seen2) { const [kc, kr] = k.split(",").map(Number); if (kr <= 0 || SC.has(k)) { good.add(k); st.push(k); } }
  while (st.length) { const k = st.pop(); for (const p of rev.get(k) || []) if (!good.has(p)) { good.add(p); st.push(p); } }
  const gold = a.gold.map(g => ({ c: g.c, r: g.r, reach: seen.has(key(g.c, g.r)), out: good.has(key(g.c, g.r)) }));
  return { title, n: gold.length, unreachable: gold.filter(g => !g.reach), stuck: gold.filter(g => g.reach && !g.out) };
}"""
with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    pg = br.new_page(viewport={"width": 1000, "height": 800}); pg.add_init_script("localStorage.setItem('ff.intro.v1','1')"); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(BASE + "?debug=1"); pg.wait_for_timeout(900)
    for stop in (3, 8):
        for lv in (1, 2, 3, 4):
            r = pg.evaluate(JS, [stop, lv])
            check(r["n"] > 0 and not r["unreachable"] and not r["stuck"], "LM%d.%d %s: all %d gold reachable and Rex can always leave (unreachable %s, trapped %s)" % (stop, lv, r["title"], r["n"], r["unreachable"], r["stuck"]))
    check(not errs, "no page errors (%s)" % errs[:2])
    br.close()
print("FAILS %d" % len(fails)); sys.exit(1 if fails else 0)
