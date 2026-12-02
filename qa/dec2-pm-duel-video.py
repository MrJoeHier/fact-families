# records short mp4s of a duel spin and flip (frame by frame from the duel canvas): python3 qa/dec2-pm-duel-video.py [base_url]   -> $OUT (default /workspace/ff-dec2-pm/duel/)
import sys, os, base64, io, subprocess, shutil
from playwright.sync_api import sync_playwright
from PIL import Image
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18711/"
OUT = os.environ.get("OUT", "/workspace/ff-dec2-pm/duel/"); os.makedirs(OUT, exist_ok=True)
START = """(lv) => { __FF.reset(); __FF.guest(); Object.assign(__FF.J, { op: 0, stop: 11, level: 1, phase: 'arcade', lives: 3, carry: 0, lastCarry: 0, done: false, tp: 1 }); __FF.Progress.save(); __FF.duelScreen({ lv }); __FF.duelManual(true); let n = 0; while (__FF.duel.phase !== 'fight' && n++ < 800) __FF.duelStep(1); }"""
with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    page = br.new_context(viewport={"width": 1180, "height": 820}).new_page(); page.add_init_script("localStorage.setItem('ff.intro.v1', '1')")
    page.goto(BASE + "?debug=1"); page.wait_for_timeout(1000); ev = page.evaluate
    for lv in (1, 4):
        for kind, ms in (("spin", 500), ("flip", None)):
            ev(START, lv)
            if kind == "flip": ev("__FF.G.D.run = [0.9, 1.2]")
            ev("(ms) => __FF.solve(ms)", 500 if kind == "spin" else 300)
            a = ev("__FF.duel.anim"); assert a == kind, (kind, a)
            d = "/tmp/duelfr/%s%d" % (kind, lv); shutil.rmtree(d, ignore_errors=True); os.makedirs(d); i = 0
            while ev("__FF.duel && __FF.duel.anim === '%s'" % kind):
                u = ev("document.getElementById('duelcv').toDataURL('image/png')")
                Image.open(io.BytesIO(base64.b64decode(u.split(",")[1]))).convert("RGB").resize((896, 384), Image.NEAREST).save("%s/%04d.png" % (d, i)); i += 1
                ev("__FF.duelStep(1)")
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-framerate", "30", "-i", d + "/%04d.png", "-vf", "setpts=2*PTS", "-pix_fmt", "yuv420p", OUT + "duel-%s-L%d.mp4" % (kind, lv)], check=True)
            # a contact sheet of 8 frames
            fr = sorted(os.listdir(d)); pick = [fr[int(k * (len(fr) - 1) / 7)] for k in range(8)]
            sheet = Image.new("RGB", (448 * 4, 192 * 2))
            for k, f in enumerate(pick): sheet.paste(Image.open(d + "/" + f).resize((448, 192), Image.NEAREST), ((k % 4) * 448, (k // 4) * 192))
            sheet.save(OUT + "duel-%s-L%d-frames.png" % (kind, lv)); print(kind, lv, i, "frames")
    br.close()
