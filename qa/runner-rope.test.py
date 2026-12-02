# Playwright regression: letting go of the Runner rope must work every time.
# python3 qa/runner-rope.test.py [base_url]   (env ONLY=desktop or ONLY=ipad-landscape)
import sys, os, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18437/"
SIZES = [("desktop", 1280, 800, False), ("ipad-landscape", 1180, 820, True)]
if os.environ.get("ONLY"):
    SIZES = [s for s in SIZES if s[0] == os.environ["ONLY"]]
fails = []
def check(cond, msg):
    print(("  ok  " if cond else "  FAIL ") + msg)
    if not cond: fails.append(msg)
def ev(page, js, arg=None):
    return page.evaluate(js, arg) if arg is not None else page.evaluate(js)

def start_runner(page):
    page.evaluate("document.querySelectorAll('.tveil').forEach(v => v.remove())")
    ev(page, "__FF.setAnim(0)")
    if ev(page, "__FF.G.overlay") != "arctest":
        if ev(page, "!!document.querySelector('.tarc')"):
            page.locator(".tarc").first.click(force=True)
            page.wait_for_timeout(300)
        else:
            ev(page, "__FF.arcTestMenu && __FF.arcTestMenu()")
            page.wait_for_timeout(300)
    page.locator('.arclev[data-eng="runner"][data-stop="2"][data-level="2"]').first.click(force=True)   # level 2 = The Main Mast (ropes)
    page.wait_for_timeout(400)
    for _ in range(40):
        if ev(page, "__FF.arc && __FF.arc.engine === 'runner' && __FF.arc.S.mode === 'play'"):
            break
        page.wait_for_timeout(50)
    ev(page, "(__FF.arc.holdHazards(true), __FF.arc.clearBarrels(), __FF.arc.setTime(120), true)")
    ev(page, "__FF.arc.teleport(2, 40)")  # rope screen
    check(ev(page, "__FF.arc.screen()") == 2 and ev(page, "__FF.arc.ropeCount()") >= 1, "teleport to the rope screen")

def settle(page):
    ev(page, """(() => {
      const a = __FF.arc;
      a.input.jump = false; a.input.jumpTap = false; a.input.jumpQ = 0;
      a.input.left = a.input.right = a.input.up = a.input.down = false;
      if (a.rex.needJumpUp) a.rex.needJumpUp = false;
    })()""")

def hang(page, phase=0):
    settle(page)
    ev(page, "__FF.arc.hangOn(0)")
    if phase:
        ev(page, "__FF.arc.steps(%d)" % phase)
    return ev(page, "__FF.arc.rex.state") == "hang"

def after_press(page, steps=2):
    ev(page, "__FF.arc.steps(%d)" % steps)
    return ev(page, "__FF.arc.rex.state")

def key_down(page, key, repeat=False):
    ev(page, """(arg) => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: arg.key, code: arg.code, bubbles: true, cancelable: true, repeat: arg.repeat }));
    }""", {"key": key, "code": "Space" if key == " " else key, "repeat": repeat})

def key_up(page, key):
    ev(page, """(key) => {
      document.dispatchEvent(new KeyboardEvent("keyup", { key, bubbles: true, cancelable: true }));
    }""", key)

def pointer_jump(page, pointer_id=1, down=True):
    ev(page, """(arg) => {
      const b = document.getElementById("jumpb");
      if (!b) return;
      const r = b.getBoundingClientRect();
      const evName = arg.down ? "pointerdown" : "pointerup";
      b.dispatchEvent(new PointerEvent(evName, {
        bubbles: true, cancelable: true, pointerId: arg.id, pointerType: "touch",
        isPrimary: arg.id === 1, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2
      }));
    }""", {"id": pointer_id, "down": down})

PHASES = [0, 20, 40, 60, 85, 105, 128, 150]  # around the 170-frame swing

with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    for size, w, h, touch in SIZES:
        print("==", size)
        ctx = br.new_context(viewport={"width": w, "height": h}, has_touch=touch, device_scale_factor=2 if touch else 1)
        page = ctx.new_page()
        page.add_init_script("localStorage.setItem('ff.intro.v1', '1')")
        errs = []
        page.on("pageerror", lambda e: errs.append(str(e)))
        page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        page.goto(BASE); page.wait_for_timeout(800)
        start_runner(page)
        check(ev(page, "__FF.arc.S.mode") == "play", "Runner in play")

        # --- many releases at different swing phases (API pressJump = same path as Space/JUMP) ---
        released = 0
        for ph in PHASES:
            check(hang(page, ph), "hang at phase %s" % ph)
            ev(page, "__FF.arc.pressJump()")
            st = after_press(page)
            if st != "hang":
                released += 1
            else:
                check(False, "pressJump let go at phase %s (state=%s)" % (ph, st))
        check(released == len(PHASES), "let go at all %s swing phases" % len(PHASES))

        # --- Space ---
        check(hang(page, 30), "hang for Space")
        key_down(page, " "); after_press(page); key_up(page, " ")
        check(ev(page, "__FF.arc.rex.state") != "hang", "Space lets go of the rope")

        # --- W and ArrowUp (previously only moved, never jumped) ---
        for key in ("w", "ArrowUp"):
            check(hang(page, 50), "hang for %s" % key)
            key_down(page, key); after_press(page); key_up(page, key)
            check(ev(page, "__FF.arc.rex.state") != "hang", "%s lets go of the rope" % key)

        # --- JUMP still held from the jump that grabbed the rope: must stay on the rope, then a new press / repeat lets go ---
        check(hang(page, 10), "hang with JUMP held")
        ev(page, "__FF.arc.input.jump = true")
        ev(page, "__FF.arc.steps(12)")
        check(ev(page, "__FF.arc.rex.state") == "hang", "holding JUMP from the grab does not instantly let go")
        key_down(page, " ", repeat=True); after_press(page)
        check(ev(page, "__FF.arc.rex.state") != "hang", "held-key auto-repeat lets go while hanging")
        key_up(page, " ")

        # --- press during the grab frame: jumpTap must not be swallowed ---
        settle(page)
        ev(page, """(() => {
          const a = __FF.arc;
          a.teleport(2, 40);
          a.hangOn(0);
          // drop to air just below the rope, then press and step so grab + press happen together
          a.rex.state = "air"; a.rex.rope = null; a.rex.noGrab = null; a.rex.regrab = 0; a.rex.needJumpUp = false;
          a.rex.vx = 0; a.rex.vy = 0.4;
        })()""")
        ev(page, "__FF.arc.pressJump()")
        ev(page, "__FF.arc.steps(4)")
        st = ev(page, "__FF.arc.rex.state")
        # either never stuck hanging, or grabbed and immediately released
        check(st != "hang", "press during the grab frame is not swallowed (state=%s)" % st)

        # --- JUMP button ---
        check(hang(page, 70), "hang for JUMP button")
        pointer_jump(page, 1, True); after_press(page)
        check(ev(page, "__FF.arc.rex.state") != "hang", "iPad JUMP button lets go")
        pointer_jump(page, 1, False)
        # multi-touch: one finger already held (no new press), a second finger on JUMP lets go
        check(hang(page, 90), "hang for multi-touch")
        ev(page, "__FF.arc.input.jump = true")
        ev(page, "__FF.arc.steps(3)")
        check(ev(page, "__FF.arc.rex.state") == "hang", "holding JUMP without a new press, still hanging")
        pointer_jump(page, 2, True); after_press(page)
        check(ev(page, "__FF.arc.rex.state") != "hang", "second JUMP finger lets go (multi-touch)")
        pointer_jump(page, 2, False)

        # --- grab the swinging rope in mid-air, then Space lets go ---
        settle(page)
        grabbed = ev(page, """(() => {
          const a = __FF.arc;
          a.teleport(2, 116);
          const e = a.ropeEnd(0);
          a.rex.state = "air"; a.rex.rope = null; a.rex.noGrab = null; a.rex.regrab = 0; a.rex.needJumpUp = false;
          a.rex.x = e.x; a.rex.y = e.y + 10; a.rex.vx = 0; a.rex.vy = 0.25;
          for (let i = 0; i < 20; i++) { a.steps(1); if (a.rex.state === "hang") return true; }
          return a.rex.state === "hang";
        })()""")
        check(grabbed, "can grab the rope in mid-air")
        if grabbed:
            key_down(page, " "); after_press(page, 3); key_up(page, " ")
            check(ev(page, "__FF.arc.rex.state") != "hang", "Space lets go after a real grab")

        ev(page, "__FF.arcCleanup && __FF.arcCleanup()")
        check(not errs, "no page errors: " + "; ".join(errs[:3]))
        ctx.close()
    br.close()

print("FAILS", len(fails))
if fails:
    for f in fails: print(" -", f)
    sys.exit(1)
print("runner rope tests passed")
