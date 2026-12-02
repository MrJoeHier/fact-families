# renders each duel sound to a WAV (OfflineAudioContext standing in for the game's AudioContext): python3 qa/dec2-pm-duel-audio.py [base_url]  -> $OUT (default /workspace/ff-dec2-pm/duel/)
import sys, os, base64
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18711/"
OUT = os.environ.get("OUT", "/workspace/ff-dec2-pm/duel/"); os.makedirs(OUT, exist_ok=True)
INIT = """(() => { localStorage.setItem('ff.intro.v1', '1'); const RealOff = window.OfflineAudioContext; window.__oac = null;
  window.AudioContext = function () { window.__oac = new RealOff(1, 48000 * 2.6, 48000); return window.__oac; }; })()"""
with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    for name in ("clang", "swish", "bump", "spin", "flip", "lunge"):
        page = br.new_context().new_page(); page.add_init_script(INIT)
        page.goto(BASE + "?debug=1"); page.wait_for_timeout(800)
        b64 = page.evaluate("""async (n) => { __FF.sfx[n](); const buf = await __oac.startRendering(); const d = buf.getChannelData(0); let last = 0; for (let i = 0; i < d.length; i++) if (Math.abs(d[i]) > 0.002) last = i;
          const len = Math.min(d.length, last + 4800), pcm = new Int16Array(len); for (let i = 0; i < len; i++) pcm[i] = Math.max(-1, Math.min(1, d[i] * 1.8)) * 32767;
          const hd = new DataView(new ArrayBuffer(44)), w = (o, s) => { for (let i = 0; i < s.length; i++) hd.setUint8(o + i, s.charCodeAt(i)); };
          w(0, 'RIFF'); hd.setUint32(4, 36 + len * 2, true); w(8, 'WAVEfmt '); hd.setUint32(16, 16, true); hd.setUint16(20, 1, true); hd.setUint16(22, 1, true); hd.setUint32(24, 48000, true); hd.setUint32(28, 96000, true); hd.setUint16(32, 2, true); hd.setUint16(34, 16, true); w(36, 'data'); hd.setUint32(40, len * 2, true);
          const all = new Uint8Array(44 + len * 2); all.set(new Uint8Array(hd.buffer), 0); all.set(new Uint8Array(pcm.buffer), 44); let s = ''; for (let i = 0; i < all.length; i += 8192) s += String.fromCharCode.apply(null, all.subarray(i, i + 8192)); return btoa(s); }""", name)
        open(OUT + "duel-sound-%s.wav" % name, "wb").write(base64.b64decode(b64)); print(name, len(b64))
        page.close()
    br.close()
