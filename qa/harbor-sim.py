# Harbor (levels 46-49) difficulty simulation on the REAL engine: a simulated rower at four skill levels plays each level with 3 lives.
# python3 qa/harbor-sim.py [base_url] [trials]    -> a table: win %, lives lost per try, seconds to finish (back-end numbers, never shown to kids)
import sys, os, json, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18591/index.html?debug=1"
N = int(sys.argv[2]) if len(sys.argv) > 2 else 30
SIM = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "harbor-sim.js")).read()
LEVELS = [int(x) for x in (sys.argv[3] if len(sys.argv) > 3 else "46,47,48,49").split(",")]; SKILLS = (sys.argv[4] if len(sys.argv) > 4 else "expert,good,average,slow,novice").split(",")
def run(page, lv, skill, n):
    return page.evaluate("""([lv, skill, n, sim]) => {
      window.__HS = window.__HS || eval(sim); const out = [];
      for (let i = 0; i < n; i++) {
        __FF.arcCleanup && __FF.arcCleanup(); __FF.p2.p2PlayTest(1, lv - 45); const a = __FF.arc; a.pause();
        out.push(__HS.trial(skill, 1000 + i * 7 + lv, {}));
      }
      __FF.arcCleanup && __FF.arcCleanup(); return out; }""", [lv, skill, n, SIM])
if __name__ == "__main__":
    with sync_playwright() as p:
        br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
        page = br.new_context(viewport={"width": 1024, "height": 768}).new_page(); page.add_init_script("localStorage.setItem('ff.intro.v1', '1')")
        page.goto(BASE); page.wait_for_function("() => !!window.__FF && !!__FF.p2", timeout=15000); page.wait_for_timeout(800)
        page.evaluate("() => { __FF.reset(); __FF.guest(); }")
        print("level skill   win%%  lives-lost/try(wins)  avg-secs(wins)   (N=%d, 3 lives)" % N)
        for lv in LEVELS:
            for sk in SKILLS:
                r = run(page, lv, sk, N); w = [x for x in r if x["won"]]
                lost = sum(x["deaths"] for x in r) / len(r)
                print("%d  %-8s %3d%%   %.2f (all tries)   %s" % (lv, sk, round(100 * len(w) / len(r)), lost, ("%.1f" % (sum(x["secs"] for x in w) / len(w))) if w else "-"))
        br.close()
