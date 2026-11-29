# Playwright: correct-answer tones strictly rise for a long streak (C major from C4).
# python3 qa/streak-tones.test.py [base_url]
import sys, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18437/"
fails = []
def check(cond, msg):
    print(("  ok  " if cond else "  FAIL ") + msg)
    if not cond: fails.append(msg)

with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    page = br.new_context(viewport={"width": 1280, "height": 800}).new_page()
    page.add_init_script("localStorage.setItem('ff.intro.v1', '1')")
    page.goto(BASE)
    page.wait_for_timeout(800)
    page.evaluate("document.querySelectorAll('.tveil').forEach(v => v.remove())")
    page.evaluate("__FF.setAnim(0); if (!__FF.Progress.cur) __FF.guest();")

    freqs = page.evaluate("[...Array(25)].map((_, i) => __FF.streakFreq(i + 1))")
    print("frequencies for 25 straight correct answers:")
    names = []
    for i, f in enumerate(freqs, 1):
        print("  %2d  %8.2f Hz" % (i, f))
    check(len(freqs) == 25, "logged 25 frequencies")
    check(abs(freqs[0] - 261.6256) < 0.5, "note 1 is C4 (261.63 Hz), got %.2f" % freqs[0])
    check(abs(freqs[19] - 1760.0) < 0.5, "note 20 is A6 (1760 Hz), got %.2f" % freqs[19])
    check(all(freqs[i] > freqs[i - 1] for i in range(1, 25)),
          "each of the 25 frequencies is strictly higher than the one before")
    drops = [i + 1 for i in range(1, 25) if freqs[i] <= freqs[i - 1]]
    check(drops == [], "no wrap or drop at notes %s" % drops)

    # a miss (or a new round) returns to the starting note
    page.evaluate("__FF.reset(); __FF.guest(); __FF.setAnim(0); __FF.jump(0, 1)")
    page.wait_for_timeout(200)
    if page.locator("text=Go to Landmark 1").count():
        page.click("text=Go to Landmark 1"); page.wait_for_timeout(200)
    if page.locator("text=Go!").count():
        page.click("text=Go!"); page.wait_for_timeout(200)
    check(page.evaluate("__FF.G && __FF.G.R && __FF.G.R.streak === 0"), "new round starts with streak 0")
    # 5 correct, then a miss, then one correct
    for _ in range(5):
        page.evaluate("__FF.solve(400)"); page.wait_for_timeout(20)
    check(page.evaluate("__FF.G.R.streak") == 5, "five correct -> streak 5")
    f5 = page.evaluate("__FF.streakFreq(__FF.G.R.streak)")
    check(abs(f5 - freqs[4]) < 0.01, "fifth correct uses note 5 (%.2f Hz)" % f5)
    page.evaluate("__FF.wrong(400)"); page.wait_for_timeout(20)
    check(page.evaluate("__FF.G.R.streak") == 0, "a miss resets the streak")
    page.evaluate("__FF.solve(400)"); page.wait_for_timeout(20)
    check(page.evaluate("__FF.G.R.streak") == 1, "next correct after a miss is streak 1")
    check(abs(page.evaluate("__FF.streakFreq(__FF.G.R.streak)") - freqs[0]) < 0.01,
          "after a miss, the tone returns to C4")

    br.close()
print("\n%d failures" % len(fails)); sys.exit(1 if fails else 0)
