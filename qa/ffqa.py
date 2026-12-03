# Shared QA helpers for Fact Families Playwright tests.
def skip_score_flash(page, ms=8000):
    """Dismiss the 5 s high-score flash that follows a landmark or beating Pete."""
    for _ in range(max(1, ms // 50)):
        try:
            if page.evaluate("!!document.getElementById('attractflash')"):
                page.keyboard.press("Space")
                for _ in range(40):
                    try:
                        if not page.evaluate("!!document.getElementById('attractflash')"):
                            return True
                    except Exception:
                        pass
                    page.wait_for_timeout(50)
                return True
        except Exception:
            pass
        page.wait_for_timeout(50)
    return False

def wait_contains(page, sel, needle, ms=15000):
    """Wait until selector text includes needle (typed banners, etc.)."""
    for _ in range(max(1, ms // 50)):
        try:
            if page.evaluate(
                "([sel, n]) => { const e = document.querySelector(sel); return !!(e && (e.innerText || e.textContent || '').includes(n)); }",
                [sel, needle],
            ):
                return True
        except Exception:
            pass
        page.wait_for_timeout(50)
    return False


def skip_ending(page, ms=8000):
    """Skip the mom ending: Skip lands on the held THE END frame; the 'Proceed to Episode II' button leaves it (t272u)."""
    page.click(".iskip")
    page.wait_for_function("__FF.intro && __FF.intro.phase === 'theend'", timeout=ms)
    page.click(".iproceed")
