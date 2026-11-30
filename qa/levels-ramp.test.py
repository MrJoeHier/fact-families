# Climb (Crow's Nest Climb + Cliffs of Insanity) + Runner (Black Factor, Skull Island, Danger Mountain): every level of every landmark is beaten by a search bot (rewindable snapshots, seeded rng),
# then the found inputs are replayed on a fresh copy of the level from its start (must win with no lives lost).
# Also checks the rope fix (no re-grab of the rope you just let go) and saves one small canvas shot per level.
# python3 qa/levels-ramp.test.py [base_url]     env OUT=dir for shots (default /workspace/fact-families/qa/), ONLY=climb|runner
import sys, os, io, base64, functools
print = functools.partial(print, flush=True)
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18462/"
import os
OUT = os.environ.get("OUT", "/tmp/ffqa/")
fails = []
def check(cond, msg):
    print(("  ok  " if cond else "  FAIL ") + msg)
    if not cond: fails.append(msg)

BOT_JS = r"""
({ beamW, seg, maxSegs }) => {
  const a = __FF.arc, eng = a.engine, rs = window.__rs;
  const snap = () => ({ g: a.snapshot(), r: rs.s });
  const load = sn => { a.restore(sn.g); rs.s = sn.r; };
  let h;
  if (eng === "runner") {
    const n = a.layout.screens.length;
    h = () => a.screen() * 240 + a.rex.x + (a.rex.state === "hang" ? 20 : 0);
  } else {
    // distance to the goal over the ladder / gap graph (broken ladders don't count)
    const F = a.floors, Ls = a.layout.ladders.filter(L => !L.broken), goal = a.layout.goalFloor, pts = [];
    Ls.forEach(L => { pts.push({ f: L.a, x: L.x, to: { f: L.b, x: L.x }, c: F[L.a].y(L.x) - F[L.b].y(L.x) }); });
    F.forEach((f, i) => F.forEach((g, j) => { if (i !== j && Math.abs(f.x2 - g.x1) <= 26 && Math.abs(f.y(f.x2) - g.y(g.x1)) < 8) { pts.push({ f: i, x: f.x2, to: { f: j, x: g.x1 }, c: 20 }); pts.push({ f: j, x: g.x1, to: { f: i, x: f.x2 }, c: 20 }); } }));
    const memo = {};
    const D = (f, x, depth) => { if (f === goal) return 0; if (depth > 12) return 1e6; let best = 1e6;
      pts.forEach(p => { if (p.f === f) best = Math.min(best, Math.abs(x - p.x) + p.c + D(p.to.f, p.to.x, depth + 1)); }); return best; };
    h = () => { const r = a.rex; if (r.state === "climb") { const L = r.ladder; return -(F[L.a].y(L.x) - r.y >= 0 ? (r.y - F[L.b].y(L.x)) + D(L.b, L.x, 0) : D(L.a, L.x, 0)); } return -D(r.floor, r.x, 0); };
  }
  const ACTS = eng === "runner" ? [[], ["right"], ["left"], ["right", "jump"], ["jump"], ["left", "jump"]]
    : [[], ["right"], ["left"], ["up"], ["down"], ["jump"], ["right", "jump"], ["left", "jump"]];
  const deaths0 = a.S.deaths;
  let beam = [{ sn: snap(), acts: [] }];
  for (let k = 0; k < maxSegs; k++) {
    const next = [], seen = new Set();
    for (const st of beam) for (let ai = 0; ai < ACTS.length; ai++) {
      load(st.sn); const act = ACTS[ai];
      a.input.left = act.includes("left"); a.input.right = act.includes("right"); a.input.up = act.includes("up"); a.input.down = act.includes("down"); a.input.jump = false;
      if (act.includes("jump")) a.pressJump();
      a.tick(seg);
      if (a.S.deaths > deaths0 || a.S.mode === "dying" || a.S.mode === "over") continue;
      const acts = st.acts.concat([ai]);
      if (a.S.mode === "win") return { acts, segs: k + 1 };
      const r = a.rex, key = (eng === "runner" ? a.screen() + "|" : r.floor + "|") + Math.round(r.x / 2) + "|" + Math.round(r.y / 2) + "|" + r.state + "|" + (r.vy > 0 ? 1 : r.vy < 0 ? -1 : 0);
      if (seen.has(key)) continue; seen.add(key);
      next.push({ sn: snap(), acts, h: h() });
    }
    if (!next.length) return { acts: null, segs: k, stuck: true };
    next.sort((p, q) => q.h - p.h); beam = next.slice(0, beamW);
  }
  return { acts: null, segs: maxSegs };
}
"""
REPLAY_JS = r"""
({ acts, seg, start }) => {
  const a = __FF.arc, eng = a.engine;
  const ACTS = eng === "runner" ? [[], ["right"], ["left"], ["right", "jump"], ["jump"], ["left", "jump"]]
    : [[], ["right"], ["left"], ["up"], ["down"], ["jump"], ["right", "jump"], ["left", "jump"]];
  a.restore(start.g); window.__rs.s = start.r;
  for (const ai of acts) { const act = ACTS[ai];
    a.input.left = act.includes("left"); a.input.right = act.includes("right"); a.input.up = act.includes("up"); a.input.down = act.includes("down"); a.input.jump = false;
    if (act.includes("jump")) a.pressJump();
    a.steps(seg); if (a.S.mode !== "play") break; }
  return [a.S.mode, a.S.deaths, a.S.coins];
}
"""
NAMES = {"climb": ["lower-rigging", "broken-ratlines", "yardarm-gaps", "crows-nest"], "runner": ["stern", "main-mast", "cargo-deck", "bow"]}
with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    page = br.new_page(viewport={"width": 1180, "height": 820}); errs = []
    page.add_init_script("localStorage.setItem('ff.intro.v1', '1')")
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(BASE); page.wait_for_timeout(1200)
    page.evaluate("window.__rs = { s: 12345 }; __FF.setRng(() => { __rs.s = (__rs.s * 1664525 + 1013904223) >>> 0; return __rs.s / 4294967296; })")
    def open_level(stop, level):
        page.evaluate("([s, l]) => { __FF.Progress.cur || __FF.Progress.loginGuest(); const b = __FF.arcLevel(s, l); __FF.arcTest(b.engine, b.layout); }", [stop, level])
        page.wait_for_timeout(200); page.evaluate("__FF.arc.pause()")
        page.evaluate("() => { const a = __FF.arc; let n = 0; while (a.S.mode !== 'play' && n++ < 300) a.steps(1); }")
    def snap(name):
        from PIL import Image
        url = page.evaluate("(() => { const a = __FF.arc, was = a.S.paused; a.S.paused = false; a.draw(); const u = document.getElementById('arcv').toDataURL('image/png'); a.S.paused = was; return u; })()")
        im = Image.open(io.BytesIO(base64.b64decode(url.split(",")[1]))).convert("RGB").resize((224, 256), Image.NEAREST)
        im.save(OUT + name, optimize=True)
    engines = [("climb", (4, 7)), ("runner", (2, 6, 9))]
    if os.environ.get("ONLY"): engines = [e for e in engines if e[0] == os.environ["ONLY"]]
    for eng, stops in engines:
        print("==", eng)
        for stop in stops:
            for lv in (1, 2, 3, 4):
                open_level(stop, lv)
                info = page.evaluate("() => { const a = __FF.arc; return [a.engine, a.layout.title, a.layout.hint || '', JSON.stringify(a.K.ballSpeed != null ? [a.K.ballSpeed, a.K.throwEvery, a.K.maxBalls] : [a.K.speedMul, a.K.timeLimit, a.K.barrelGap])]; }")
                if stop == stops[0]:
                    if eng == "runner": page.evaluate("(sc) => { const a = __FF.arc; a.teleport(sc, 20); a.tick(90); }", [1, 2, 0, 2][lv - 1])
                    else: page.evaluate("() => __FF.arc.tick(200)")
                    snap("%s-L%d-%s.png" % (eng, lv, NAMES[eng][lv - 1]))
                    open_level(stop, lv)
                start = page.evaluate("({ g: __FF.arc.snapshot(), r: window.__rs.s })")
                res = page.evaluate(BOT_JS, {"beamW": 70, "seg": 6, "maxSegs": 1300 if eng == "runner" else 900})
                if not res["acts"]:
                    check(False, "stop %d L%d %s: bot found a win (%s)" % (stop, lv, info[1], {k: v for k, v in res.items() if k != "acts"})); continue
                rp = page.evaluate(REPLAY_JS, {"acts": res["acts"], "seg": 6, "start": start})
                check(rp[0] == "win" and rp[1] == 0, "stop %d L%d %s [%s] %s: won in %.1f s, replayed from the start -> %s, lives lost %d" % (stop, lv, info[1], info[2], info[3], res["segs"] * 6 / 60, rp[0], rp[1]))
    # ---- rope: after letting go, the same rope never catches Rex again; a tap while hanging always lets go ----
    if not os.environ.get("ONLY") or os.environ["ONLY"] == "runner":
        open_level(2, 2)
        r = page.evaluate("""() => { const a = __FF.arc; a.holdHazards(true); a.teleport(1, 30); a.hangOn(0); a.rex.inv = 999; const s0 = a.snapshot(), out = { trials: 0, regrab: 0, stuck: 0, ex: [] };
          for (let w = 0; w < 170; w += 2) for (const hold of [0, 1, 3, 8, 30]) {
            a.restore(s0); a.tick(w);
            a.pressJump(); a.input.jump = hold > 0; let left = false, regrab = false, landed = false;
            for (let k = 0; k < 150; k++) { if (k === hold) a.input.jump = false; a.tick(1); if (a.rex.state === 'ground') landed = true;
              if (a.rex.state !== 'hang') left = true; else if (left) { regrab = !landed; break; } if (a.S.mode !== 'play') break; }
            out.trials++; if (regrab) { out.regrab++; out.ex.push([w, hold]); } if (!left) out.stuck++;
          } return out; }""")
        check(r["regrab"] == 0 and r["stuck"] == 0, "rope: %d let-go taps/holds at every point of the swing: never stuck, never re-caught by the same rope (%s)" % (r["trials"], r))
        open_level(2, 2)
        r = page.evaluate("""() => { const a = __FF.arc; a.holdHazards(true); a.teleport(1, 30); a.hangOn(0); a.tick(30); a.pressJump(); a.tick(1);
          const st1 = a.rex.state; a.tick(40); return { st1, jumpTap: a.input.jumpTap, jumpQ: a.input.jumpQ }; }""")
        check(r["st1"] == "air" and not r["jumpTap"] and r["jumpQ"] == 0, "rope: a tap while hanging lets go on the next frame, and nothing lingers in the buffer (%s)" % r)
        open_level(2, 2)
        r = page.evaluate("""() => { const a = __FF.arc; a.holdHazards(true); a.teleport(1, 30); a.tick(1); const e = a.ropeEnd(0);
          // (a) a press 3 frames before catching the rope: Rex grabs and lets go at once (never swallowed)
          a.rex.state = 'air'; a.rex.vy = 0; a.rex.vx = 0; a.rex.regrab = 0; a.pressJump(); for (let k = 0; k < 3; k++) { a.rex.vy = 0; a.rex.y = 120; a.tick(1); } const e2 = a.ropeEnd(0); a.rex.x = e2.x; a.rex.y = e2.y + 14; a.rex.vy = 0; a.tick(2);
          const fresh = a.rex.state; a.teleport(1, 30); a.tick(1);
          // (b) a press 20 frames before catching the rope is stale: Rex grabs and stays on
          a.rex.state = 'air'; a.rex.vy = 0; a.rex.vx = 0; a.rex.regrab = 0; a.pressJump(); for (let k = 0; k < 20; k++) { a.rex.vy = 0; a.rex.y = 120; a.tick(1); }
          const e3 = a.ropeEnd(0); a.rex.x = e3.x; a.rex.y = e3.y + 14; a.rex.vy = 0; a.tick(1); const stale = a.rex.state; a.tick(10);
          return { fresh, stale, staleStill: a.rex.state }; }""")
        check(r["fresh"] != "hang" and r["stale"] == "hang" and r["staleStill"] == "hang", "rope: a press just before the grab still lets go; a stale press can't drop Rex off later (%s)" % r)
    check(not errs, "no page errors (%s)" % errs[:3])
    br.close()
print("\nFAILED: %d" % len(fails) if fails else "\nALL OK")
sys.exit(1 if fails else 0)
