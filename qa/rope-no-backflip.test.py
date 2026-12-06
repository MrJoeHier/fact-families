# Rope swings never carry Rex back to the previous screen (Joe t407u). Every runner level, every rope, let go at every 3rd frame of the swing
# with no key / LEFT / RIGHT held; the screen number must never go down before he lands.  python3 qa/rope-no-backflip.test.py [base_url]
import sys, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18593/"
SWEEP = r"""
() => {
  const a = __FF.arc, out = [];
  a.holdHazards(true); a.clearBarrels(); a.setTime(999);
  const n = a.layout.screens.length; const base = a.snapshot();
  for (let s = 0; s < n; s++) {
    a.teleport(s, 20); const rc = a.ropeCount();
    for (let ri = 0; ri < rc; ri++) {
      const per = a.layout.screens[s].ropes[ri].period;
      for (const keys of [[], ["left"], ["right"]]) for (let ph = 0; ph < per; ph += 3) {
        a.restore(base); a.teleport(s, 20); a.clearBarrels(); a.setTime(999);
        a.input.left = a.input.right = a.input.jump = false; a.input.jumpTap = false; a.input.jumpQ = 0; a.rex.needJumpUp = false; a.rex.regrab = 0;
        if (!a.hangOn(ri)) continue;
        a.steps(ph);
        a.input.left = keys.includes("left"); a.input.right = keys.includes("right");
        const x0 = a.rex.x; a.pressJump();
        let minS = s;
        for (let k = 0; k < 120; k++) { a.steps(1); minS = Math.min(minS, a.screen()); if (a.S.mode !== "play") break; if (a.rex.state === "ground") break; }
        if (minS < s) out.push({ s, ri, keys: keys.join("+") || "none", ph, x0: Math.round(x0) });
        a.input.left = a.input.right = false;

      }
    }
  }
  return { out, n };
}
"""
def start(page, stop, lv):
    page.evaluate("document.querySelectorAll('.tveil').forEach(v => v.remove())")
    page.evaluate("__FF.setAnim(0)")
    if page.evaluate("__FF.G.overlay") != "arctest":
        page.evaluate("__FF.arcTestMenu()")
        page.wait_for_timeout(300)
    page.locator('.arclev[data-eng="runner"][data-stop="%d"][data-level="%d"]' % (stop, lv)).first.click(force=True)
    for _ in range(200):
        if page.evaluate("__FF.arc && __FF.arc.engine === 'runner' && __FF.arc.S.mode === 'play'"): return True
        page.wait_for_timeout(50)
    return False
bad = 0
with sync_playwright() as p:
    br = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--autoplay-policy=no-user-gesture-required"])
    for stop in (2, 6, 9):
        for lv in (1, 2, 3, 4):
            page = br.new_page(viewport={"width": 1280, "height": 800})
            page.goto(BASE); page.wait_for_timeout(800)
            if not start(page, stop, lv): print("could not start", stop, lv); bad += 1; page.close(); continue
            name = page.evaluate("__FF.arc.layout.title")
            r = page.evaluate(SWEEP)
            outs = r["out"]
            ropes = page.evaluate("__FF.arc.layout.screens.map(s => (s.ropes||[]).length)")
            print("stop %d L%d %-16s ropes/screen %s -> back-flips %d %s" % (stop, lv, name, ropes, len(outs), r.get("err", "")))
            by = {}
            for o in outs: by.setdefault((o["s"], o["ri"], o["keys"]), []).append(o["x0"])
            for k, v in by.items(): print("    screen %d rope %d keys %s: %d releases, x %d..%d" % (k[0], k[1], k[2], len(v), min(v), max(v)))
            bad += len(outs) + (1 if r.get("err") else 0)
            page.close()
    br.close()
print("TOTAL back-flips:", bad); sys.exit(1 if bad else 0)
