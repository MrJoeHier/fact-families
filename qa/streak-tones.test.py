# Playwright: correct-answer tones — C major C4–C5 (notes 1–8), then chromatic to C6 at note 20; hold C6 after that.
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

    NAMES = ["C4","D4","E4","F4","G4","A4","B4","C5","C#5","D5","D#5","E5","F5","F#5","G5","G#5","A5","A#5","B5","C6"]
    MIDIS = [60,62,64,65,67,69,71,72,73,74,75,76,77,78,79,80,81,82,83,84]
    def hz(m): return 440 * (2 ** ((m - 69) / 12.0))
    expected = [hz(m) for m in MIDIS]
    freqs = page.evaluate("[...Array(25)].map((_, i) => __FF.streakFreq(i + 1))")
    print("frequencies for 25 streak tones (21–25 should hold at C6):")
    for i, f in enumerate(freqs, 1):
        name = NAMES[i-1] if i <= 20 else "C6 (hold)"
        print("  %2d  %-10s %8.2f Hz" % (i, name, f))
    check(len(freqs) == 25, "logged 25 frequencies")
    for i in range(20):
        check(abs(freqs[i] - expected[i]) < 0.4, "note %d is %s (%.2f Hz), got %.2f" % (i+1, NAMES[i], expected[i], freqs[i]))
    check(abs(freqs[7] - hz(72)) < 0.4, "note 8 is C5 (523.25 Hz)")
    check(abs(freqs[19] - hz(84)) < 0.4, "note 20 is C6 (1046.50 Hz)")
    check(all(freqs[i] > freqs[i-1] for i in range(1, 20)), "notes 1–20 strictly ascend")
    check(all(abs(freqs[i] - hz(84)) < 0.4 for i in range(20, 25)), "notes 21–25 hold at C6")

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
