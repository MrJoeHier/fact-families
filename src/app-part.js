(function () {
const $ = s => document.querySelector(s), $$ = s => Array.from(document.querySelectorAll(s));
const E = FFEngine;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const lget = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
const lset = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const LK = { guest: "ff.guest.v2", settings: "ff.settings.v1", intro: "ff.intro.v1" };
const settings = Object.assign({ sound: true, haptics: true }, lget(LK.settings, {}));
const ASSETS = { rex: "assets/rex-young-avatar.jpg", title: "assets/title-pirate-ship.jpg", lose: "assets/lose-math-v3.jpg", loseArcade: "assets/lose-arcade-pirate-ship.jpg" }; // single place so the one-file build inlines each image once
document.documentElement.style.setProperty("--rex", 'url("' + ASSETS.rex + '")');
const DEBUG = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && /[?&]debug=1/.test(location.search);   // test helpers only on a local test server, never on the live site
let MSIM = null;   // Joe 12/15: a teacher "Meter buildup test" run: { snap: the real save as JSON, op, adv, save0, sync0 }; nothing is saved while it runs, the save comes back when it ends
let DUELT = null;   // an Arcade Test duel (LM11): { snap: the real save as JSON, lv }; nothing is saved while it runs and the save is put back when it ends
let ANIM = 1; // 0 in tests to skip animations

/* ================= audio + haptics (copied synth from long division) ================= */
let AC = null, master = null, toneOut = null;   // toneOut: a temporary bus (the mastery song) that tone()/noise() feed instead of master
/* Audio that keeps working (Joe t536u: on his MacBook Air the sound sometimes died until a reload, and sometimes the title music never
   started while the footsteps did). One shared AudioContext for the whole game. It can stop at any time: Safari "interrupted" / "suspended"
   after sleep or a lid close, an AirPods / Bluetooth switch, another app taking the sound, a hidden tab; or it can die ("closed") or freeze
   (says "running" but its clock stops). So:
   - every tap / key (pointerdown, pointerup, touchend, click, keydown) and every return to the page (visible, focus, pageshow) resumes it;
   - a closed or frozen context is replaced by a fresh one, made inside a tap so Safari lets it start;
   - when it is running again, audioRevive() restarts the music that should be playing (BGM.revive, IntroTheme.revive). The "wanted" music is
     what the players already track: BGM playing && !paused, IntroTheme want; celebration songs are one-shots that carry on after a resume;
   - the title theme waits for a running context instead of starting into a stopped one (where it was lost), and starts the moment one runs;
   - if the context is still stuck after a tap, a small "Tap for sound" pill shows until it runs. Mute (settings.sound) is honored throughout. */
const AUD = { made: 0, recreated: 0, resumes: 0, revived: 0, stalls: 0, resyncs: 0, bad: false, why: "", madeAt: 0, chk: 0, dev: 0, hb: { ct: -1, wall: 0 } };
const isOfflineAC = ac => typeof OfflineAudioContext !== "undefined" && ac instanceof OfflineAudioContext;   // the QA song render swaps one in
function makeAC() {
  const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
  let ac = null; try { ac = new C(); } catch (e) { return null; }
  const old = AC; AC = ac; master = ac.createGain(); master.gain.value = 0.55; master.connect(ac.destination);
  AUD.made++; AUD.bad = false; AUD.madeAt = performance.now(); AUD.hb.ct = -1;
  ac.onstatechange = () => audioStateChanged(ac);
  if (old && !isOfflineAC(old)) { try { old.onstatechange = null; if (old.state !== "closed") { const p = old.close(); if (p && p.catch) p.catch(() => {}); } } catch (e) {} }
  return ac;
}
function tryResume() {
  const ac = AC; if (!ac || isOfflineAC(ac) || ac.state === "running" || ac.state === "closed") return;   // "suspended" before the first tap, "interrupted" on Safari after sleep / a call / another app
  AUD.resumes++;
  try { const p = ac.resume(); if (p && p.then) p.then(() => { if (ac === AC && ac.state === "running") audioRevive("resume"); }, () => {}); } catch (e) {}
}
function audio() {
  if (!settings.sound) return null;
  try {
    if (AC && isOfflineAC(AC)) return AC;
    if (!AC || AC.state === "closed") { if (!makeAC()) return null; }   // never reuse a closed context
    if (AC.state !== "running") tryResume();
  } catch (e) { return null; }
  return AC;
}
function audioStateChanged(ac) {
  if (ac !== AC) return;
  if (ac.state === "running") { AUD.bad = false; soundHint(false); audioRevive("statechange"); }
  else if (ac.state !== "closed" && settings.sound && !document.hidden) tryResume();   // Chrome lets it back on by itself once the page has had a tap; Safari waits for the next tap
}
// the music that should be playing starts again (after a resume, a fresh context, or a return to the page)
function audioRevive(why) {
  if (!settings.sound || !AC || isOfflineAC(AC) || AC.state !== "running") return;
  AUD.revived++; AUD.why = why || "";
  try { BGM.revive(); } catch (e) {}
  try { IntroTheme.revive(); } catch (e) {}
}
// a quiet "Tap for sound" pill, only while the context is stuck after a tap (never with sound off)
function soundHint(on) {
  let el = document.getElementById("sndhint");
  if (!on || !settings.sound) { if (el) el.hidden = true; return; }
  if (!el) {
    el = document.createElement("div"); el.id = "sndhint"; el.setAttribute("role", "status"); el.textContent = "🔇 Tap for sound";
    el.style.cssText = "position:fixed;left:50%;bottom:calc(14px + env(safe-area-inset-bottom));transform:translateX(-50%);background:#3b2a1a;color:#f6e7c4;padding:8px 16px;border-radius:999px;font-weight:700;font-size:15px;z-index:300;pointer-events:none;box-shadow:0 2px 8px rgba(0,0,0,.35)";
    document.body.appendChild(el);
  }
  el.hidden = false;
}
// a moment after a tap or a return: still not running, or "running" with a frozen clock, means this context is stuck
function audioCheckSoon(ms, fromTap) {
  const ac = AC; if (!ac || isOfflineAC(ac)) return;
  clearTimeout(AUD.chk); const ct0 = ac.currentTime;
  AUD.chk = setTimeout(() => {
    if (ac !== AC || !settings.sound || document.hidden) { if (!settings.sound) soundHint(false); return; }
    if (ac.state === "running" && ac.currentTime - ct0 < 0.05) { AUD.stalls++; AUD.bad = true; soundHint(true); }   // frozen: the next tap makes a fresh one
    else if (ac.state !== "running") { if (fromTap) AUD.bad = true; soundHint(fromTap); }
    else soundHint(false);
  }, ms);
}
/* iPad / iPhone / Mac Safari unlock (Joe t375u). Safari only lets a context start from a real tap or key, not from a timer, so on EVERY
   gesture: replace a dead or frozen context, resume, play one silent sample (the classic unlock), and give the title theme a nudge. */
let audioUnlocked = false;
function unlockAudio(e) {
  if (!settings.sound) { soundHint(false); return; }
  if (e && e.type === "keydown" && e.repeat) return;
  if (AC && !isOfflineAC(AC) && (AC.state === "closed" || AUD.bad) && performance.now() - AUD.madeAt > 1500) { AUD.recreated++; makeAC(); }
  const ac = audio(); if (!ac || isOfflineAC(ac)) return;
  if (ac.state !== "running" || !audioUnlocked) { try { const b = ac.createBuffer(1, 1, 22050), s = ac.createBufferSource(); s.buffer = b; s.connect(ac.destination); s.start(0); } catch (e2) {} }
  if (ac.state === "running") audioUnlocked = true;
  try { IntroTheme.kick(); } catch (e2) {}
  audioCheckSoon(700, true);
}
["pointerdown", "pointerup", "touchend", "click", "keydown"].forEach(ev => document.addEventListener(ev, unlockAudio, true));
// back to the page (tab shown again, window focused, back/forward cache, wake from sleep): resume and restart the wanted music
function audioWake(why) {
  if (!settings.sound || !AC || isOfflineAC(AC) || document.hidden) return;
  if (AC.state === "closed") makeAC();
  if (AC.state !== "running") tryResume(); else audioRevive(why);
  audioCheckSoon(900, false);
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) audioWake("visible"); });
window.addEventListener("focus", () => audioWake("focus"));
window.addEventListener("pageshow", () => audioWake("pageshow"));
// output device change (AirPods / Bluetooth / headphones in or out): Chrome on a Mac can keep the old context "running" but silent, so
// build a fresh one and carry the music over. Chrome lets a page that has had a tap start it without a new tap; Safari gets the pill.
function audioDeviceChanged() {
  clearTimeout(AUD.dev); AUD.dev = setTimeout(() => {   // one change often fires several events
    if (!settings.sound || !AC || isOfflineAC(AC)) return;
    const active = audioUnlocked || !!(navigator.userActivation && navigator.userActivation.hasBeenActive);
    if (active && AC.state !== "closed") { AUD.recreated++; makeAC(); }
    audioWake("device");
  }, 500);
}
try { if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) navigator.mediaDevices.addEventListener("devicechange", audioDeviceChanged); } catch (e) {}
// heartbeat: notice a sleep (a long gap in the timer) and a frozen clock while music should be playing
setInterval(() => {
  const now = performance.now(), hb = AUD.hb, gap = hb.wall ? now - hb.wall : 0; hb.wall = now;
  if (document.hidden || !settings.sound || !AC || isOfflineAC(AC)) { hb.ct = -1; return; }
  if (gap > 15000) { hb.ct = -1; audioWake("sleep"); return; }
  let wanted = false; try { wanted = BGM.playing || IntroTheme.playing; } catch (e) {}
  if (AC.state !== "running" || !wanted) { hb.ct = -1; return; }
  if (hb.ct >= 0 && gap > 1500 && AC.currentTime - hb.ct < 0.1) { AUD.stalls++; AUD.bad = true; soundHint(true); }
  hb.ct = AC.currentTime;
}, 2000);

function tone(f, t0, dur, type, g, f2) {
  const ac = audio(); if (!ac) return;
  const t = ac.currentTime + t0, o = ac.createOscillator(), gn = ac.createGain();
  o.type = type || "sine"; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(g || 0.2, t + 0.012); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(gn); gn.connect(toneOut || master); o.start(t); o.stop(t + dur + 0.05);
}
function noise(t0, dur, g, freq) {
  const ac = audio(); if (!ac) return;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur)), buf = ac.createBuffer(1, len, ac.sampleRate), data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource(), bp = ac.createBiquadFilter(), gn = ac.createGain();
  src.buffer = buf; bp.type = "bandpass"; bp.frequency.value = freq || 2500; bp.Q.value = 0.8; gn.gain.value = g || 0.1;
  src.connect(bp); bp.connect(gn); gn.connect(toneOut || master); src.start(ac.currentTime + t0);
}
// a band of noise whose center sweeps f0 -> f1 (a swish / whoosh); 8-bit style, same graph as noise()
function noiseSweep(t0, dur, g, f0, f1, q) {
  const ac = audio(); if (!ac) return;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur)), buf = ac.createBuffer(1, len, ac.sampleRate), data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1);
  const src = ac.createBufferSource(), bp = ac.createBiquadFilter(), gn = ac.createGain(), t = ac.currentTime + t0;
  src.buffer = buf; bp.type = "bandpass"; bp.Q.value = q || 1.4; bp.frequency.setValueAtTime(f0, t); bp.frequency.exponentialRampToValueAtTime(f1, t + dur);
  gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(g, t + dur * 0.35); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(bp); bp.connect(gn); gn.connect(toneOut || master); src.start(t);
}
// Streak tones: C major from middle C4 up to C5 (notes 1–8), then chromatic half-steps from C5 to C6 (notes 8–20). Note 20 is C6. Past 20 the tone holds on C6, the resolving note — it does not wrap or drop. Same triangle timbre and gain throughout.
const MAJOR8 = [0, 2, 4, 5, 7, 9, 11, 12];   // C D E F G A B C
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);   // exact equal temperament (A4 = 440 Hz); the jingles below use it too instead of rounded whole-Hz numbers
function streakFreq(n) {
  const k = Math.max(1, n | 0);
  let midi;
  if (k <= 8) midi = 60 + MAJOR8[k - 1];           // C4 … C5
  else if (k >= 20) midi = 84;                     // C6 and hold
  else midi = 72 + (k - 8);                        // C#5 … B5 (notes 9–19)
  return mtof(midi);
}
/* ---- operation-mastery songs: about 10 s each, one character per operation ----
   add: warm, rising build (C, F, G, Ab-Bb, then a run up to a big C chord)
   sub: cool, peeling-away descending lines (A minor, G, F, E), then a bright turn to A major
   mul: bold chord stabs that multiply (1, 2, 3, then 4 hits a beat), then big hits and a held chord
   div: heroic anthem, one falling hook three times, stepping up D, E, F# major, then the biggest finish of the four
   Returns { notes: [[Hz, t0, dur, type, gain]], drums: [[t0, dur, gain, bandpass Hz]], len, bpm }. */
function nHz(nm) { const m = /^([A-G])([#b]?)(\d)$/.exec(nm), k = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0);
  return Math.round(440 * Math.pow(2, (k + (+m[3] + 1) * 12 - 69) / 12) * 100) / 100; }
const OPM_SONG = {};
function opmSong(op) {
  if (OPM_SONG[op]) return OPM_SONG[op];
  const N = [], D = [], r3 = x => Math.round(x * 1000) / 1000;
  const n = (nm, t, d, type, g) => N.push([nHz(nm), r3(t), r3(d), type, g]), dr = (t, d, g, f) => D.push([r3(t), r3(d), g, f]);
  const chord = (nms, t, d, type, g) => nms.split(" ").forEach(x => n(x, t, d, type, g));
  // an 8-bit tremolo roll so a final chord rings to the end of the song instead of dying away (re-struck every 0.14 s, fading)
  const roll = (nms, t, d, type, g) => { const steps = Math.floor(d / 0.14); for (let k = 0; k < steps; k++) chord(nms, t + k * 0.14, 0.2, type, g * (1 - 0.75 * k / steps)); };
  let bpm, b, len, hit = 0;
  if (op === "sub") {
    bpm = 126; b = 60 / bpm;
    const runs = [["E5 D5 C5 B4 A4 G4 A4", "A2"], ["D5 C5 B4 A4 G4 F4 G4", "G2"], ["C5 B4 A4 G4 F4 E4 F4", "F2"], ["B4 A4 G#4 F#4 E4 D4 E4 G#4", "E2"]];
    runs.forEach(([line, root], bar) => { const t0 = bar * 4 * b;
      line.split(" ").forEach((x, i) => { n(x, t0 + i * b / 2, b * 0.5, "triangle", 0.09); n(x.replace(/\d$/, d => +d + 1), t0 + i * b / 2 + b / 4, b * 0.4, "sine", 0.025); });   // cool echo an octave up
      n(root, t0, b * 1.9, "triangle", 0.1); n(root, t0 + 2 * b, b * 1.9, "triangle", 0.09);
      for (let k = 0; k < 8; k++) dr(t0 + k * b / 2, 0.03, 0.025, 9000);
      dr(t0 + b, 0.09, 0.06, 1800); dr(t0 + 3 * b, 0.09, 0.06, 1800); });
    const T = 16 * b; ["A4", "C#5", "E5", "A5"].forEach((x, i) => n(x, T + i * b / 2, b * 0.55, "triangle", 0.11 + i * 0.01));
    const H = T + 2 * b; chord("A3 E4 A4 C#5 E5", H, 1.55, "triangle", 0.075); roll("A4 C#5 E5", H + 0.3, 1.25, "triangle", 0.045); n("A2", H, 1.6, "triangle", 0.1);
    ["A5", "C#6", "E6", "A6"].forEach((x, i) => n(x, H + 0.1 + i * 0.12, 0.5, "sine", 0.045)); dr(H, 1.0, 0.09, 6500);
    len = H + 1.6;
  } else if (op === "mul") {
    bpm = 144; b = 60 / bpm;
    const bars = [["C4 G4 C5", "C2", 1], ["Eb4 Bb4 Eb5", "Eb2", 2], ["F4 C5 F5", "F2", 3], ["G4 D5 G5", "G2", 4]];
    bars.forEach(([ch, root, per], bar) => { const t0 = bar * 4 * b, step = b / per;
      for (let k = 0; k < 4 * per; k++) chord(ch, t0 + k * step, Math.min(0.13, step * 0.8), "square", 0.03 + bar * 0.006);
      for (let k = 0; k < 8; k++) n(k % 2 ? root.replace(/\d$/, d => +d + 1) : root, t0 + k * b / 2, b * 0.45, "triangle", 0.11);   // octave-jumping bass
      for (let k = 0; k < 4; k++) dr(t0 + k * b, 0.1, 0.14, 120);
      dr(t0 + b, 0.1, 0.07, 1500); dr(t0 + 3 * b, 0.1, 0.07, 1500); });
    const T = 16 * b;
    chord("C4 G4 C5 E5", T, 0.3, "square", 0.04); n("C2", T, 0.35, "triangle", 0.13); dr(T, 0.25, 0.1, 5000);
    chord("E4 C5 E5 G5", T + 0.42, 0.3, "square", 0.04); n("E2", T + 0.42, 0.35, "triangle", 0.13); dr(T + 0.42, 0.25, 0.1, 5000);
    const H = T + 0.84; chord("C4 E4 G4 C5 E5 G5", H, 2.2, "square", 0.033); roll("C4 G4 C5 E5", H + 0.3, 1.9, "square", 0.022); n("C2", H, 2.3, "triangle", 0.13); n("C3", H, 2.2, "triangle", 0.08);
    ["C6", "E6", "G6", "C7", "G6", "C7"].forEach((x, i) => n(x, H + 0.15 + i * 0.16, 0.4, "sine", 0.045)); dr(H, 1.4, 0.11, 6000);
    len = H + 2.3;
  } else if (op === "div") {
    // Joe t549u picked option A of three (t546u): a heroic anthem, 160 BPM, ~11.6 s. One falling hook (D5 down to D4) plays three times, stepping up
    // a whole tone each time, D -> E -> F# major, with a chromatic lift into each new key (pass 2 adds a third below, a 16th arpeggio and the full kit;
    // pass 3 adds octave + fifth doubling and 16th hats), then a bigger finish than Multiplication: an 8-note F# major hit, long roll, sub bass, cymbal wash, sparkle run.
    const MAJ = [0, 2, 4, 5, 7, 9, 11];
    const hz = k => Math.round(440 * Math.pow(2, (k - 69) / 12) * 100) / 100, nk = (k, t, d, type, g) => N.push([hz(k), r3(t), r3(d), type, g]);
    const dg = (sc, ton, d) => ton + Math.floor(d / 7) * 12 + sc[((d % 7) + 7) % 7];   // scale degree d (0 = tonic, 7 = octave) in a major scale
    const seq = (str, t0, step, cb) => { const tk = str.split(" "); tk.forEach((x, i) => { if (x === "-" || x === "r") return; let d = 1; while (tk[i + d] === "-") d++; cb(+x, t0 + i * step, d * step, i); }); };
    const kick = (t, g) => dr(t, 0.1, g || 0.14, 120), snare = (t, g) => dr(t, 0.09, g || 0.08, 1600), hat = (t, g) => dr(t, 0.02, g || 0.026, 9000);
    const fill = (t0, beats, g0, g1) => { for (let k = 0; k < 8; k++) dr(t0 + k * b * beats / 8, 0.06, g0 + (g1 - g0) * k / 7, 1700 + k * 150); };
    const crash = (t, g) => { dr(t, 1.0, g, 6500); dr(t, 0.3, g * 1.3, 110); };
    const rollK = (ks, t, d, type, g) => { const steps = Math.floor(d / 0.14); for (let k = 0; k < steps; k++) ks.forEach(x => nk(x, t + k * 0.14, 0.2, type, g * (1 - 0.75 * k / steps))); };
    // the big finish: an 8-note chord, a long fading roll, deep bass + sub, a rising/falling sparkle run, a cymbal wash and a kick boom
    const finale = (H, bass, ks, hi, gs) => { hit = H;
      ks.forEach(k => nk(k, H, 2.4, "square", gs)); ks.forEach(k => nk(k + 12 > 100 ? k : k + 12, H, 1.2, "triangle", gs * 0.7)); rollK(ks.slice(1, 6), H + 0.3, 2.0, "square", gs * 0.8);
      nk(bass, H, 2.5, "triangle", 0.2); nk(bass + 12, H, 2.4, "triangle", 0.14); nk(bass + 7, H, 2.2, "triangle", 0.07); nk(bass - 12 + 12, H, 0.5, "sine", 0.18);
      hi.forEach((k, i) => nk(k, H + 0.1 + i * 0.12, 0.55, "sine", 0.07));
      dr(H, 0.45, 0.3, 110); dr(H, 0.2, 0.18, 1600); dr(H, 2.0, 0.2, 6000); dr(H + 0.02, 0.8, 0.14, 3000); len = H + 2.6; };
    bpm = 160; b = 60 / bpm; const e8 = b / 2, s16 = b / 4, TON = [62, 64, 66], HOOK = "7 - 7 6 5 - 4 2 4 - 3 2 1 - 0 -", ROOT = [0, 0, 3, 0];
    // three passes of one falling hook, D -> E -> F# major (a whole step up each time, with a chromatic lift into the new key)
    for (let p = 0; p < 3; p++) { const T0 = p * 8 * b, ton = TON[p], d = x => dg(MAJ, ton, x), hook = p < 2 ? HOOK.replace(/0 -$/, "0 r") : HOOK, g = [0.05, 0.056, 0.062][p];
      seq(hook, T0, e8, (x, t, du) => { nk(d(x), t, du * 0.93, "square", g);
        if (p >= 1) nk(d(x - 2), t, du * 0.9, "sine", 0.045);                        // a third below
        if (p === 2) { nk(d(x + 7), t, du * 0.9, "square", 0.026); nk(d(x - 4), t, du * 0.9, "triangle", 0.04); } });   // octave above and fifth below
      if (p < 2) { const s = dg(MAJ, TON[p + 1], 7); nk(s - 2, T0 + 15 * e8, s16 * 0.9, "square", g + 0.01); nk(s - 1, T0 + 15 * e8 + s16, s16 * 0.9, "square", g + 0.01); }
      ROOT.forEach((r, h) => { const tc = T0 + h * 2 * b, tri = [r, r + 2, r + 4];
        if (p === 0) [0, 1].forEach(k => nk(d(r - 7), tc + k * b, b * 0.85, "triangle", 0.12));
        else for (let k = 0; k < 4; k++) nk(d(r - 7 + (k % 2 ? 7 : 0)), tc + k * e8, e8 * 0.85, "triangle", 0.11);
        if (p >= 1) for (let k = 0; k < 8; k++) nk(d(tri[[0, 1, 2, 1][k % 4]] + 7), tc + k * s16, s16 * 0.85, "triangle", p === 2 ? 0.026 : 0.02);
        [0, 1].forEach(k => { tri.forEach(x => nk(d(x), tc + k * b + e8, 0.12, "square", 0.017)); if (p >= 1) nk(d(r + 7), tc + k * b + e8, 0.12, "square", 0.017); });
        if (p) snare(tc + b, 0.08);
        [0, 1].forEach(k => { kick(tc + k * b, 0.13 + p * 0.01); hat(tc + k * b + e8, 0.026);
          if (p === 2) { hat(tc + k * b + s16, 0.016); hat(tc + k * b + s16 * 3, 0.016); hat(tc + k * b, 0.016); } });
        if (p) kick(tc + 1.5 * b, 0.07); });
      if (p < 2) fill(T0 + 7 * b, 1, 0.04, 0.12); else fill(T0 + 6 * b, 2, 0.04, 0.15);
      if (p) crash(T0, 0.07 + p * 0.02); }
    finale(24 * b, 42, [54, 58, 61, 66, 70, 73, 78], [90, 94, 97, 102, 97, 102, 106], 0.056);
    N.forEach(x => { if (x[1] < hit - 0.01) x[4] = Math.round(x[4] * 1.15 * 1000) / 1000; });   // the body a touch louder (the finish is still the loudest moment)
  } else {   // add
    bpm = 138; b = 60 / bpm;
    const bars = [["C4 E4 G4 C5 E4 G4 C5 E5", "C3"], ["F4 A4 C5 F5 A4 C5 F5 A5", "F3"], ["G4 B4 D5 G5 B4 D5 G5 B5", "G3"], ["Ab4 C5 Eb5 Ab5 Bb4 D5 F5 Bb5", "Ab2 Bb2"]];
    bars.forEach(([arp, roots], bar) => { const t0 = bar * 4 * b, rs = roots.split(" ");
      arp.split(" ").forEach((x, i) => n(x, t0 + i * b / 2, b * 0.48, "triangle", 0.075 + bar * 0.008));
      for (let k = 0; k < 4; k++) n(rs[rs.length > 1 ? k >> 1 : 0], t0 + k * b, b * 0.85, "triangle", 0.1);
      for (let k = 0; k < 4; k++) { dr(t0 + k * b, 0.1, 0.12, 110); dr(t0 + k * b + b / 2, 0.035, 0.035 + bar * 0.008, 8000); }
      if (bar === 3) for (let k = 0; k < 8; k++) dr(t0 + 2 * b + k * b / 4, 0.05, 0.03 + k * 0.008, 1800); });
    const T = 16 * b; ["C5", "D5", "E5", "F5", "G5", "A5", "B5", "C6"].forEach((x, i) => n(x, T + i * b / 4, b * 0.3, "triangle", 0.09 + i * 0.006));
    const H = T + 2 * b; chord("C4 E4 G4 C5 E5 G5", H, 2.1, "triangle", 0.07); roll("C4 E4 G4 C5", H + 0.3, 1.8, "triangle", 0.045); n("C3", H, 2.2, "triangle", 0.11);
    ["C6", "E6", "G6", "C7"].forEach((x, i) => n(x, H + 0.12 + i * 0.13, 0.5, "sine", 0.05)); dr(H, 1.3, 0.1, 6000);
    len = H + 2.2;
  }
  return (OPM_SONG[op] = { notes: N, drums: D, len: r3(len), bpm, hit: r3(hit || Math.max(0, len - 2.2)) });
}
const SFX = {
  log: [],
  key() { tone(700, 0, 0.05, "triangle", 0.08); },
  // Joe 2026-12-02 pm: the top streak note sounded slightly flat. Every note is the exact equal-tempered pitch (QA reads the oscillators, 0 cents, no detune);
  // a short note this high on a fast-decaying triangle can still read as flat, so from note 20 on the same exact pitch also gets a quiet pure sine under it and a slightly longer ring, which lets the ear lock onto the pitch.
  tick(n) { const f = streakFreq(n); tone(f, 0, n >= 20 ? 0.2 : 0.13, "triangle", 0.16); if (n >= 20) tone(f, 0, 0.26, "sine", 0.07); },
  quick(n) { SFX.tick(n); },
  buzz() { tone(150, 0, 0.3, "sawtooth", 0.16, 85); tone(156, 0, 0.3, "square", 0.07, 90); },
  boom() { noise(0, 0.5, 0.35, 500); noise(0, 0.25, 0.2, 2400); tone(220, 0, 0.45, "sine", 0.25, 50); [84, 88, 91].map(mtof).forEach((f, i) => tone(f, 0.12 + i * 0.06, 0.2, "triangle", 0.09)); },
  win() { [72, 76, 79, 84].map(mtof).forEach((f, i) => tone(f, i * 0.09, 0.32, "triangle", 0.17)); tone(mtof(91), 0.38, 0.45, "sine", 0.07); },
  level() { [72, 76, 79, 76, 79, 84].map(mtof).forEach((f, i) => tone(f, i * 0.12, 0.28, "triangle", 0.17)); tone(mtof(84), 0.72, 0.7, "sine", 0.1); tone(mtof(88), 0.72, 0.7, "sine", 0.07); },
  mapStep(alt) { SFX.log.push("mapStep"); tone(150 + alt * 30, 0, 0.04, "triangle", 0.045); noise(0, 0.03, 0.012, 1400); },   // Joe 2026-12-02: soft footsteps while Rex walks the map trail (same alternating pitch as the intro footsteps, quieter)
  lose() { SFX.log.push("lose"); [392, 330, 392, 523].forEach((f, i) => tone(f, i * 0.12, 0.22, "triangle", 0.09)); },   // a little "oh well" that ends up, not a scary descent
  // last-life arcade sting: classic descending 8-bit "doo doo doo" wah-wah, clearly not the regular hit cue
  finalLose() {
    SFX.log.push("finalLose");
    [[392, 277], [311, 220], [247, 165]].forEach((pair, i) => {
      const t0 = i * 0.2;
      tone(pair[0], t0, 0.26, "square", 0.18, pair[1]);
      tone(pair[0] / 2, t0, 0.26, "triangle", 0.08, pair[1] / 2);
    });
    tone(147, 0.62, 0.38, "square", 0.12, 98);
  },
  fanfare() { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.26, "triangle", 0.16)); tone(1319, 0.36, 0.32, "sine", 0.08); tone(1568, 0.44, 0.4, "sine", 0.07); },
  // Unique ~10 s 8-bit songs for each operation-mastery celebration (Joe 2026-12-01; built in opmSong below). Mute is honored
  // via tone()/noise()/audio(). The notes are data (opmSong) so QA renders exactly what the game plays. Continue cuts the song off.
  opMasterySong(op) { return opmSong(op); },
  opMastery(op) {
    SFX.opMasteryStop(); const ac = audio(); if (!ac) return null;
    const sng = opmSong(op), bus = ac.createGain(); bus.gain.value = 1; bus.connect(master); toneOut = bus;
    try { sng.notes.forEach(n => tone(n[0], n[1], n[2], n[3], n[4])); sng.drums.forEach(d => noise(d[0], d[1], d[2], d[3])); } finally { toneOut = null; }
    SFX.opmBus = bus; return sng.len;
  },
  opMasteryStop() {
    const bus = SFX.opmBus; SFX.opmBus = null; if (!bus) return;
    try { const t = bus.context.currentTime; bus.gain.cancelScheduledValues(t); bus.gain.setValueAtTime(bus.gain.value, t); bus.gain.linearRampToValueAtTime(0.0001, t + 0.25); } catch (e) {}
    setTimeout(() => { try { bus.disconnect(); } catch (e) {} }, 320);
  },
  step() { tone(440, 0, 0.08, "triangle", 0.14); tone(659, 0.06, 0.13, "triangle", 0.14); },
  jump() { tone(330, 0, 0.12, "square", 0.06, 660); },
  bonus() { tone(988, 0, 0.07, "square", 0.05); tone(1319, 0.06, 0.09, "square", 0.05); },
  coin() { tone(1319, 0, 0.06, "square", 0.07); tone(1760, 0.06, 0.16, "square", 0.07); },
  hit() { SFX.log.push("hit"); tone(523, 0, 0.12, "square", 0.08, 262); tone(392, 0.12, 0.12, "square", 0.08, 196); tone(262, 0.24, 0.3, "square", 0.08, 98); },
  throw() { noise(0, 0.12, 0.08, 700); tone(120, 0, 0.12, "sine", 0.12, 70); },
  hop() { tone(520, 0, 0.06, "square", 0.05, 780); },
  splash() { SFX.log.push("splash"); noise(0, 0.35, 0.12, 900); tone(300, 0, 0.25, "sine", 0.08, 90); },
  squawk() { tone(880, 0, 0.07, "square", 0.07, 1320); tone(1568, 0.08, 0.06, "square", 0.06, 980); tone(1174, 0.14, 0.1, "square", 0.05, 700); },  // Pete's parrot, playful
  tock() { tone(880, 0, 0.04, "square", 0.05); tone(1320, 0.03, 0.05, "sine", 0.04); },  // last-seconds clock tick (Crossing)
  clockTick(urgent) { // the countdown tick (math minute + arcade timers): a punchy click, ~2.2x louder than before (Joe 2026-12-01; earlier 0.12/0.10, last 5 s 0.16/0.15); master gain .55 so it never clips
    if (urgent) { noise(0, 0.016, 0.34, 2800); tone(1320, 0, 0.03, "square", 0.32); }
    else { noise(0, 0.014, 0.26, 2400); tone(1100, 0, 0.026, "square", 0.22); }
  },

  grab() { tone(392, 0, 0.06, "triangle", 0.1); tone(523, 0.05, 0.08, "triangle", 0.1); },
  dig() { noise(0, 0.1, 0.07, 2200); noise(0.1, 0.1, 0.06, 1800); },
  trap() { tone(660, 0, 0.08, "square", 0.05); tone(440, 0.08, 0.12, "square", 0.05); },
  exit() { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.08, 0.14, "square", 0.05)); },
  bump() { tone(140, 0, 0.06, "square", 0.05); },
  // duel moves (Joe 2026-12-02 "add sound to the spins and flips"): a rising whoosh for the spin, a boing-up-and-land for the flip,
  // and a heavy downward whoosh for Pete's leaping lunge when the timer runs out. tone()/noise() stay silent when sound is off.
  // Joe 2026-12-02 pm (t190u): the duel has its own 8-bit sounds and never plays the math streak tones.
  // clash: two bright metallic clangs (noise + inharmonic square partials); swish: Rex's strike (a fast noise sweep up); Rex pushed back: the plain bump;
  // spin: a rising whirl (triangle + noise sweep up) ending in a sparkle; flip: a boing, a quick square arpeggio up, then a falling whoosh and a thud on landing.
  clang() { SFX.log.push("clang"); [0, 0.12].forEach((t, i) => { noise(t, 0.2, 0.12, 6200); noise(t, 0.09, 0.1, 3800); tone(1760 - i * 120, t, 0.16, "square", 0.05); tone(2637 - i * 160, t, 0.12, "square", 0.04); tone(3322, t, 0.08, "triangle", 0.05); }); },
  swish() { SFX.log.push("swish"); noiseSweep(0, 0.22, 0.34, 700, 5200, 1.6); tone(1400, 0, 0.12, "triangle", 0.05, 2600); },
  spin() { SFX.log.push("spin"); noiseSweep(0, 0.85, 0.24, 500, 4600, 1.2); tone(260, 0, 0.85, "triangle", 0.11, 1500); tone(390, 0.1, 0.75, "square", 0.025, 2200);
    [2093, 2637, 3136, 4186].forEach((f, i) => tone(f, 0.86 + i * 0.045, 0.1, "square", 0.05)); },
  flip() { SFX.log.push("flip"); tone(180, 0, 0.2, "triangle", 0.16, 640); tone(360, 0, 0.12, "square", 0.04, 900);
    [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, 0.12 + i * 0.07, 0.09, "square", 0.05));
    noiseSweep(0.6, 0.5, 0.13, 4200, 400, 1.1); tone(1568, 0.58, 0.55, "triangle", 0.05, 220); tone(120, 1.12, 0.1, "square", 0.08, 70); noise(1.12, 0.06, 0.06, 500); },
  lunge() { SFX.log.push("lunge"); noise(0, 0.22, 0.08, 1400); tone(520, 0, 0.26, "sawtooth", 0.045, 150); tone(110, 0.24, 0.12, "square", 0.06); },
  clomp() { tone(110, 0, 0.09, "triangle", 0.2, 70); noise(0, 0.06, 0.08, 400); },   // Pete's boots on the ladder (heard, not seen)
  whack() { noise(0, 0.08, 0.09, 3000); tone(700, 0, 0.08, "triangle", 0.07, 1100); },   // the mop swishes a barrel away
  crash() { noise(0, 0.9, 0.4, 300); noise(0.05, 0.5, 0.25, 1400); tone(90, 0, 0.8, "sine", 0.3, 40); tone(140, 0.1, 0.5, "square", 0.06, 60); }   // the Black Factor hits the reef
};
/* Looping 8-bit arcade music: one pirate-flavored chiptune per game, quieter than the sound effects.
   Starts after a tap (the AudioContext is already unlocked). Fades on pause, win and lose. Mute uses the existing sound toggle. */
const BGM = (() => {
  let gain = null, timer = 0, name = null, rate = 1, step = 0, origin = 0, paused = false, playing = false, vol = 0.28;
  const midi = n => 440 * Math.pow(2, (n - 69) / 12);
  // Phrase-form chiptunes (AABA, 16 bars): square lead, triangle bass, noise hats. Major or mixolydian.
  // climb: G major sea-shanty in 6/8 (div=3, bpm = dotted quarter). Catchy fifth-leap "up we go" hook, whistleable skip down, brighter B phrase.
  // crossing: C major playful hopping tune in 4/4. Singable rising hook, an octave pop, and a bouncing landing on C.
  // runner: F major driving adventure theme in 4/4. Rising fanfare call, answering run, soaring B phrase.
  // cave: A mixolydian sneaky tiptoe treasure-hunt (playful, not scary). Sparse hook, peek-up B phrase.
  const TUNES = {
    climb: { bpm: 108, div: 3, melody: [79,0,0,74,0,71,72,74,76,74,0,0,79,0,81,79,76,74,71,72,74,67,0,0,79,0,0,74,0,71,72,74,76,74,0,0,79,0,81,79,76,74,71,72,74,67,0,0,84,0,81,79,0,76,74,76,79,76,0,0,81,0,79,76,74,72,74,71,72,67,0,0,79,0,0,74,0,71,72,74,76,74,0,0,79,0,81,79,76,74,71,72,74,67,0,0],
      bass: [43,0,0,50,0,0,43,0,0,50,0,43,48,0,0,43,0,0,50,0,0,43,0,0,43,0,0,50,0,0,43,0,0,50,0,43,48,0,0,43,0,0,50,0,0,43,0,0,48,0,0,55,0,0,50,0,0,47,0,0,48,0,0,55,0,0,50,0,0,43,0,0,43,0,0,50,0,0,43,0,0,50,0,43,48,0,0,43,0,0,50,0,0,43,0,0],
      hat:  [1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1] },
    crossing: { bpm: 136, div: 2, melody: [72,76,79,81,79,0,76,0,74,76,77,79,76,74,72,0,72,76,79,84,83,81,79,0,76,79,76,72,74,71,72,0,72,76,79,81,79,0,76,0,74,76,77,79,76,74,72,0,72,76,79,84,83,81,79,0,76,79,76,72,74,71,72,0,77,81,84,86,84,0,81,0,76,79,83,84,83,79,76,0,74,77,81,84,81,79,76,74,72,76,79,84,79,76,72,0,72,76,79,81,79,0,76,0,74,76,77,79,76,74,72,0,72,76,79,84,83,81,79,0,76,79,76,72,74,71,72,0],
      bass: [36,0,43,0,36,0,48,0,38,0,45,0,38,0,50,0,40,0,47,0,36,0,43,0,43,0,38,0,36,0,43,0,36,0,43,0,36,0,48,0,38,0,45,0,38,0,50,0,40,0,47,0,36,0,43,0,43,0,38,0,36,0,43,0,41,0,48,0,41,0,53,0,40,0,47,0,40,0,52,0,38,0,45,0,38,0,50,0,36,0,43,0,36,0,48,0,36,0,43,0,36,0,48,0,38,0,45,0,38,0,50,0,40,0,47,0,36,0,43,0,43,0,38,0,36,0,43,0],
      hat:  [1,0,1,1,1,0,1,0,1,0,1,1,1,0,1,0,1,0,1,1,1,0,1,0,1,0,1,1,1,0,1,0,1,0,1,1,1,0,1,0,1,0,1,1,1,0,1,0,1,0,1,1,1,0,1,0,1,0,1,1,1,0,1,0,1,0,1,1,1,0,1,0,1,0,1,1,1,0,1,0,1,0,1,1,1,0,1,0,1,0,1,1,1,0,1,0,1,0,1,1,1,0,1,0,1,0,1,1,1,0,1,0,1,0,1,1,1,0,1,0,1,0,1,1,1,0,1,0] },
    runner: { bpm: 144, div: 2, melody: [77,0,77,79,81,0,77,0,72,0,74,76,77,0,0,0,81,0,81,79,77,74,72,0,69,72,74,77,79,77,0,0,77,0,77,79,81,0,77,0,72,0,74,76,77,0,0,0,81,0,81,79,77,74,72,0,69,72,74,77,79,77,0,0,84,0,81,0,79,81,77,0,79,0,76,0,74,76,72,0,74,77,81,84,81,77,74,0,72,74,77,79,77,0,0,0,77,0,77,79,81,0,77,0,72,0,74,76,77,0,0,0,81,0,81,79,77,74,72,0,69,72,74,77,79,77,0,0],
      bass: [41,41,0,41,41,0,48,0,41,41,0,41,36,0,41,0,41,41,0,41,41,0,48,0,38,0,36,0,41,0,41,0,41,41,0,41,41,0,48,0,41,41,0,41,36,0,41,0,41,41,0,41,41,0,48,0,38,0,36,0,41,0,41,0,36,36,0,36,36,0,43,0,40,40,0,40,40,0,47,0,38,38,0,38,38,0,45,0,41,0,48,0,41,0,41,0,41,41,0,41,41,0,48,0,41,41,0,41,36,0,41,0,41,41,0,41,41,0,48,0,38,0,36,0,41,0,41,0],
      hat:  [1,0,1,0,1,1,1,0,1,0,1,0,1,1,1,0,1,0,1,0,1,1,1,0,1,0,1,0,1,1,1,0,1,0,1,0,1,1,1,0,1,0,1,0,1,1,1,0,1,0,1,0,1,1,1,0,1,0,1,0,1,1,1,0,1,0,1,0,1,1,1,0,1,0,1,0,1,1,1,0,1,0,1,0,1,1,1,0,1,0,1,0,1,1,1,0,1,0,1,0,1,1,1,0,1,0,1,0,1,1,1,0,1,0,1,0,1,1,1,0,1,0,1,0,1,1,1,0] },
    cave: { bpm: 104, div: 2, melody: [69,0,0,73,76,0,73,0,69,0,71,0,73,0,0,0,64,0,69,0,73,76,73,0,69,0,0,0,64,69,0,0,69,0,0,73,76,0,73,0,69,0,71,0,73,0,0,0,64,0,69,0,73,76,73,0,69,0,0,0,64,69,0,0,74,0,0,78,81,0,78,0,76,0,74,0,73,0,0,0,71,0,73,0,74,78,76,0,73,0,69,0,64,69,0,0,69,0,0,73,76,0,73,0,69,0,71,0,73,0,0,0,64,0,69,0,73,76,73,0,69,0,0,0,64,69,0,0],
      bass: [45,0,0,0,45,0,52,0,45,0,0,0,40,0,45,0,45,0,0,0,45,0,52,0,38,0,40,0,45,0,45,0,45,0,0,0,45,0,52,0,45,0,0,0,40,0,45,0,45,0,0,0,45,0,52,0,38,0,40,0,45,0,45,0,50,0,0,0,50,0,57,0,45,0,0,0,42,0,45,0,47,0,0,0,50,0,45,0,45,0,40,0,45,0,45,0,45,0,0,0,45,0,52,0,45,0,0,0,40,0,45,0,45,0,0,0,45,0,52,0,38,0,40,0,45,0,45,0],
      hat:  [0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,0] },
    // warm, bright walk-home tune under the intro (louder than before, still well under the voices)
    intro: { bpm: 104, vol: 0.34, melody: [72,0,76,0,79,76,79,0,81,0,79,0,76,74,72,0,74,0,76,0,79,76,72,0,67,69,71,72,74,76,79,0],
      bass: [48,0,0,0,48,0,52,0,45,0,0,0,45,0,47,0,48,0,0,0,48,0,52,0,43,0,45,0,48,0,48,0],
      hat:  [1,0,0,1,1,0,1,0,1,0,0,1,1,0,1,0,1,0,0,1,1,0,1,0,1,0,1,0,1,0,0,1] }
  };
  function bus() {
    const ac = audio(); if (!ac) return null;
    if (!gain || gain.context !== ac) { gain = ac.createGain(); gain.gain.value = playing && !paused ? vol : 0.0001; gain.connect(master); }   // a fresh context gets a fresh bus
    return ac;
  }
  function blip(f, t, dur, type, g) {
    const ac = bus(); if (!ac || !f) return;
    const o = ac.createOscillator(), gn = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(g, t + 0.008); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(gn); gn.connect(gain); o.start(t); o.stop(t + dur + 0.02);
  }
  function tick(t, g) {
    const ac = bus(); if (!ac) return;
    const n = Math.max(1, Math.floor(ac.sampleRate * 0.03)), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = ac.createBufferSource(), gn = ac.createGain(); gn.gain.value = g; src.buffer = buf; src.connect(gn); gn.connect(gain); src.start(t);
  }
  function schedule() {
    if (!playing || paused) return;
    const ac = bus(); if (!ac) { timer = setTimeout(schedule, 200); return; }
    try {
      const tune = TUNES[name] || TUNES.climb, div = tune.div || 4, len = tune.melody.length;
      const stepDur = (60 / (tune.bpm * rate)) / div, now = ac.currentTime, horizon = now + 0.3, due = origin + step * stepDur;
      // stale clock (timers slowed in a hidden tab, a long suspend, or a fresh context whose clock starts at 0): pick up from here,
      // never a burst of late notes and never a long silence while the clock catches up
      if (due < now - 0.25 || due > now + 1.5) { origin = now + 0.06 - step * stepDur; AUD.resyncs++; }
      while (origin + step * stepDur < horizon) {
        const t = origin + step * stepDur, i = step % len, m = tune.melody[i], b = tune.bass[i];
        if (m) blip(midi(m), t, stepDur * 0.9, "square", 0.07);
        if (b) blip(midi(b), t, stepDur * 1.1, "triangle", 0.05);
        if (tune.hat[i]) tick(t, 0.025);
        step++;
      }
    } catch (e) {}
    timer = setTimeout(schedule, 70);   // always re-armed, so the loop can't die
  }
  function start(n, spd) {
    stop(0);
    if (!settings.sound) return;
    const ac = bus(); if (!ac) return;
    name = n; rate = Math.max(0.85, Math.min(1.4, spd || 1)); step = 0; origin = ac.currentTime + 0.06; paused = false; playing = true;
    vol = (TUNES[n] && TUNES[n].vol) || 0.28;
    gain.gain.cancelScheduledValues(ac.currentTime); gain.gain.setValueAtTime(0.0001, ac.currentTime); gain.gain.linearRampToValueAtTime(vol, ac.currentTime + 0.25);
    schedule();
  }
  function stop(fade) {
    playing = false; paused = false; clearTimeout(timer); timer = 0;
    if (gain && fade) { const ac = gain.context, t = ac.currentTime; gain.gain.cancelScheduledValues(t); gain.gain.setValueAtTime(gain.gain.value, t); gain.gain.linearRampToValueAtTime(0.0001, t + fade / 1000); }
    else if (gain) { try { gain.gain.cancelScheduledValues(0); gain.gain.value = 0.0001; } catch (e) {} }
  }
  function pause() { if (!playing || paused) return; paused = true; clearTimeout(timer); timer = 0; if (gain) { const ac = gain.context, t = ac.currentTime; gain.gain.cancelScheduledValues(t); gain.gain.setValueAtTime(gain.gain.value, t); gain.gain.linearRampToValueAtTime(0.0001, t + 0.12); } }
  function resume() {
    if (!settings.sound) return;
    if (!playing) { if (name && ((ARC && !ARC.S.ended) || (typeof G !== "undefined" && G.screen === "intro" && INTRO && !INTRO.done))) start(name, rate); return; }
    if (!paused) return;
    const ac = bus(); if (!ac) return;
    const tn = TUNES[name] || TUNES.climb;
    paused = false; origin = ac.currentTime + 0.05 - step * ((60 / (tn.bpm * rate)) / (tn.div || 4));
    gain.gain.cancelScheduledValues(ac.currentTime); gain.gain.setValueAtTime(0.0001, ac.currentTime); gain.gain.linearRampToValueAtTime(vol, ac.currentTime + 0.15);
    schedule();
  }
  // the context came back (or is a fresh one): carry on from the current step at the right volume
  function revive() {
    if (!playing || paused || !settings.sound) return;
    const ac = bus(); if (!ac) return;
    try { const t = ac.currentTime; gain.gain.cancelScheduledValues(t); gain.gain.setValueAtTime(0.0001, t); gain.gain.linearRampToValueAtTime(vol, t + 0.15); } catch (e) {}
    clearTimeout(timer); schedule();
  }
  return { start, stop, pause, resume, revive, TUNES, get name() { return name; }, get playing() { return playing && !paused; }, get rate() { return rate; } };
})();

const canVibrate = typeof navigator !== "undefined" && !!navigator.vibrate;
function haptic(p) { if (settings.haptics && canVibrate) { try { navigator.vibrate(p); } catch (e) {} } }

/* ================= game clock (pausable) ================= */
// Per-question timing (answer speed, duel clash) uses gnow(): it stops while any "hold" is on (pause menu, app hidden, feedback/explosion animations).
// The math-minute clock uses cnow() below instead: it only stops for a true pause (pause menu, tab hidden, menus).
let pausedAt = null, pausedTotal = 0, skew = 0, lastClockBeat = null, mathClockTicks = 0; const holds = new Set();
const rawNow = () => performance.now() + skew;
const gnow = () => (pausedAt != null ? pausedAt : rawNow()) - pausedTotal;
function hold(r, on) {
  if (on) holds.add(r); else holds.delete(r);
  if (holds.size && pausedAt == null) pausedAt = rawNow();
  else if (!holds.size && pausedAt != null) { pausedTotal += rawNow() - pausedAt; pausedAt = null; }
  // the math-minute clock (cnow) ignores the "fx" hold (answer feedback, Rex reactions): only a real pause stops it.
  // Joe t604u: an exploding (conquered) fact adds a "boom" hold, which DOES stop it, so the red-orange beat + burst cost no math time
  const stop = [...holds].some(h => h !== "fx");
  if (stop && cPausedAt == null) cPausedAt = rawNow(); else if (!stop && cPausedAt != null) { cPausedTotal += rawNow() - cPausedAt; cPausedAt = null; }
}
let cPausedAt = null, cPausedTotal = 0;
const cnow = () => (cPausedAt != null ? cPausedAt : rawNow()) - cPausedTotal;

/* ================= progress: guest (this device) now; cloud later =================
   Same shape as the long-division game's Progress module (local / guest / cloud modes). Only "guest" exists in
   this prototype. To add Firebase later (same man-vs-math project), add a CloudDB adapter with load()/save() that
   reads/writes users/{uid}.facts (or a namespaced facts_users/{uid}) and a public facts_leaderboard/{uid} row, then
   set Progress.mode = "cloud" after sign-in and merge guest progress like mergeRecs() does in game 1.
   Record v2: { id, name, pools: { add|sub|mul|div: <engine item state, shared by all stops> },
                journey: { v: 3, op: 0, stop, level (1-4), phase, lives, carry, done }, treasure, coins: { "stop-level": [indices] }, stats: { "add-3": {rounds, wins, losses} }, ts } */
const LocalDB = {
  kind: "local",
  load() { return lget(LK.guest, null); },
  save(rec) { lset(LK.guest, rec); }
};
// signed in: the record lives in memory, every save is cached on this device (ff.acct.v1), and milestones go to the cloud
const CloudStore = { kind: "cloud", load() { return null; }, save(rec) { FFCloud.cacheSet(rec); } };
const newRec = () => ({ id: "guest", name: "Guest", v: 2, map: 2, pools: {}, journey: E.newJourney(), stats: {}, ts: 0, points: { total: 0, paid: { [E.RESCALE_KEY]: 1 } } });   // new saves are born with the 10x top-up flag set (Joe t463u): they are never topped up
// points a save was just topped up by (cleared after load; the top-up is silent, Joe t476u)
let TOPUP_NOTE = 0;
function topUpToast() { TOPUP_NOTE = 0; }   // Joe t476u: the top-up stays, but it is silent (no pop-up message for students)
function normRec(r) {
  r.pools = r.pools || {}; r.stats = r.stats || {}; r.coins = r.coins || {}; r.journey = E.upgradeJourney(r.journey); r.v = 3;
  { const up = E.rescale10x(r); if (up > 0) TOPUP_NOTE += up; }   // Joe t463u: ONE-TIME top-up of an older save to the 10x scale (guarded by points.paid.rescale10x; a save with no points gets the flag only)
  r.shop = shopNorm(r.shop, r.treasure);
  r.shop2 = shop2Norm(r.shop2, r.treasure != null ? Math.max(0, Math.floor(+r.treasure || 0) - r.shop.spent) : null);
  // map v2 (final story plan, 2026-11-30): same 10 stops and the same math at each stop, but most stops changed game, so the
  // per-level collected-coin lists (indices into the old game's coins) are cleared. Stop, level, lives, treasure and facts all stay.
  if ((r.map || 1) < 2) { r.coins = {}; r.map = 2; r.ts = Date.now(); }
  return r;
}
/* ---- Outfit Shop save (inside the record, so a signed-in player's ff_users.data JSON carries it; guests keep it on this device) ----
   shop: { spent, owned: [ids], open: [collection numbers], wearing }. Coins to spend = coins found (treasure) - spent.
   Spending never touches points or treasure. A collection opens when coins to spend reach its price (Joe t408u) and stays open. */
function shopNorm(sh, treasure) {
  sh = sh && typeof sh === "object" ? sh : {};
  const ok = id => !!Wardrobe.byId[id];
  const out = { spent: Math.max(0, Math.floor(+sh.spent || 0)), owned: Array.isArray(sh.owned) ? sh.owned.filter((id, i, a) => ok(id) && id !== "classic" && a.indexOf(id) === i) : [],
    open: Array.isArray(sh.open) ? sh.open.filter((n, i, a) => n >= 1 && n <= 5 && a.indexOf(n) === i).sort() : [1], wearing: ok(sh.wearing) ? sh.wearing : "classic",
    seen: Array.isArray(sh.seen) ? sh.seen.filter((n, i, a) => n >= 1 && n <= 5 && a.indexOf(n) === i).sort() : [] };   // collections already glowed on the map (opened in the shop)
  // Joe t398u: collections unlock for good. Also open the starting one, any collection with an outfit already owned, and (when the
  // coins found are known) any collection whose price the wallet covers right now (Joe t408u); already-open collections stay open.
  const w = Math.max(0, Math.floor(+treasure || 0) - out.spent), add = n => { if (out.open.indexOf(n) < 0) out.open.push(n); };
  add(1); out.owned.forEach(id => add(Wardrobe.byId[id].row)); if (treasure != null) Wardrobe.ROWS.forEach(R => { if (w >= R.price) add(R.n); });
  out.open.sort(); return out;
}
function shop2Norm(sh, wallet) {
  sh = sh && typeof sh === "object" ? sh : {};
  const ok = id => typeof ReginaldWardrobe !== "undefined" && !!ReginaldWardrobe.byId[id];
  const out = { owned: Array.isArray(sh.owned) ? sh.owned.filter((id, i, a) => ok(id) && id !== "r_classic" && a.indexOf(id) === i) : [],
    open: Array.isArray(sh.open) ? sh.open.filter((n, i, a) => n >= 1 && n <= 5 && a.indexOf(n) === i).sort() : [1], wearing: ok(sh.wearing) ? sh.wearing : "r_classic",
    seen: Array.isArray(sh.seen) ? sh.seen.filter((n, i, a) => n >= 1 && n <= 5 && a.indexOf(n) === i).sort() : [] };
  const add = n => { if (out.open.indexOf(n) < 0) out.open.push(n); };
  add(1); out.owned.forEach(id => add(ReginaldWardrobe.byId[id].row)); if (wallet != null) ReginaldWardrobe.ROWS.forEach(R => { if (wallet >= R.price) add(R.n); });
  out.open.sort(); return out;
}
const Progress = {
  cur: null, mode: "guest", db: LocalDB, name: "Guest",
  loginGuest() {
    const raw = LocalDB.load(), mig = !!raw && (raw.map || 1) < 2,
      was = String((raw && raw.shop && Array.isArray(raw.shop.open) && raw.shop.open.slice().sort()) || ""), r = normRec(raw || newRec());   // normRec edits raw in place
    this.db = LocalDB; this.cur = r; this.mode = "guest"; this.name = "Guest"; topUpToast();
    // Joe t410u: open (and save) every collection the wallet already covers on load (normRec opens them in memory; save if that changed)
    shopOpenRows(); if (mig || (raw && String(shopState().open) !== was)) this.save(); return r;
  },
  loginCloud(rec, name) {
    const r = normRec(rec || newRec()); r.id = FFCloud.uid; r.name = name;
    this.db = CloudStore; this.cur = r; this.mode = "cloud"; this.name = name; this.save(); shopOpenRows(); topUpToast(); return r;   // Joe t410u: same for a signed-in save (after the guest merge)
  },
  // a plain copy for saving (mixed.m/w/done are live Proxies onto the real per-operation mastery)
  snapshot() {
    const mx = this.cur.pools && this.cur.pools.mixed, view = mx && mx.__view, hold = view ? { m: mx.m, w: mx.w, done: mx.done } : null;
    if (hold) { mx.m = {}; mx.w = {}; mx.done = {}; }
    const out = JSON.parse(JSON.stringify(this.cur));
    if (hold) { mx.m = hold.m; mx.w = hold.w; mx.done = hold.done; }
    return out;
  },
  // milestone: send a signed-in player's progress + scoreboard row (teacher-jump journeys don't touch the board)
  sync() {
    if (DUELT) return Promise.resolve(false);   // an Arcade Test duel never saves or syncs
    if (this.mode !== "cloud" || !this.cur || !FFCloud.user) return Promise.resolve(false);
    if (!this.cur.created) this.cur.created = Date.now();   // fixed once: the rules refuse a changed 'created'
    const snap = this.snapshot();
    return FFCloud.saveMine(snap, { skipBoard: !!(snap.journey && snap.journey.tp) || !FFCloud.hasProgress(snap) }).then(() => true, e => { console.warn("save queued", e); return false; });   // no scoreboard row until the student has earned something in Fact Families
  },
  get J() { return this.cur.journey; },
  get best() { return E.touchBest(this.cur.journey).best; },   // the furthest spot ever reached (never goes down)
  opState(op) {
    const r = this.cur; if (!r.pools[op]) r.pools[op] = E.newState(op);
    const st = r.pools[op];   // mixed stops: own shuffle bag, mastery read/written in each operation's state
    if (op === "mixed" && !st.__view) { E.mixedState(st, o => this.opState(o)); Object.defineProperty(st, "__view", { value: true }); }
    return st;
  },
  stopStats(op, stop) { const k = op + "-" + stop; return this.cur.stats[k] || (this.cur.stats[k] = { rounds: 0, wins: 0, losses: 0, arcadeWins: 0 }); },
  save() {
    if (!this.cur || DUELT) return;   // (an Arcade Test duel keeps everything in memory only and restores the real save when it ends)
    this.cur.ts = Date.now();
    if (this.cur.journey) E.touchBest(this.cur.journey);
    if (!(this.cur.journey && this.cur.journey.tp)) FFCloud.touchReach(this.cur, this.cur.ts);
    this.db.save(this.snapshot());
  },
  addTreasure(n) { this.cur.treasure = (this.cur.treasure || 0) + n; this.save(); shopOpenRows(); },   // a collection unlocks the moment the wallet reaches it
  // points (separate from coins/treasure; only ever go up). A journey started by the teacher Jump / "Play arcade" tools
  // (journey.tp) and Arcade Test runs earn nothing.
  get points() { return (this.cur && this.cur.points && this.cur.points.total) || 0; },
  get noPoints() { return !this.cur || !!(this.cur.journey && this.cur.journey.tp) || !!ARCT || !!DUELT; },
  earn(n, payKey, at, label) {
    if (this.noPoints) return 0;
    const got = E.addPoints(this.cur, n, payKey); if (!got) return 0;
    this.save(); renderPts(true); if (at !== false) ptsPop(got, at, label); return got;
  },
  coinKey(stop, level) { return (stop || 0) + "-" + (level || 1); },
  coinsTaken(stop, level) { const bag = (this.cur && this.cur.coins) || {}, a = bag[this.coinKey(stop, level)]; return Array.isArray(a) ? a.slice() : []; },
  markCoin(stop, level, i) {
    if (!this.cur || i == null || i < 0) return false;
    if (!this.cur.coins) this.cur.coins = {};
    const k = this.coinKey(stop, level), arr = this.cur.coins[k] || (this.cur.coins[k] = []);
    if (arr.indexOf(i) >= 0) return false;
    arr.push(i); arr.sort((a, b) => a - b); this.save(); return true;
  },
  resetAll() {   // teacher Reset: erases this device's guest progress (a signed-in account's cloud progress is not touched)
    this.cur = null; try { localStorage.removeItem(LK.guest); localStorage.removeItem("ff.acct.v1"); } catch (e) {}
    return this.loginGuest();
  }
};

/* ================= state ================= */
const G = { screen: "title", op: "add", stop: 1, pool: null, poolKey: null, st: null, R: null, cur: null, busy: false, rng: Math.random, overlay: null };
const OP_HINT = { add: ["2 + 3 = ?", "? + 5 = 9"], sub: ["9 − 4 = ?", "9 − ? = 4"], mul: ["6 × 7 = ?", "7 × ? = 42"], div: ["42 ÷ 6 = ?", "? ÷ 6 = 7"], mixed: ["6 × 7 = ?", "9 − ? = 4"] };
// Episodes (Joe-approved design): each operation journey is a themed episode of 10 stops + an end treasure.
// 4 arcade engines are reused at every episode's stops in this order.
// Final story plan (Joe 2026-11-30): 10 landmarks + the Rowboat Duel (stop 11, the end point). Ops: Add, Sub, Mult, Div, Mixed, then Add, Sub, Div, Mult, Mixed (E.STOP_OPS).
// Joe 2026-12-01: 8 = Crystal Caves = division (cave), 9 = Danger Mountain = multiplication (runner), so each op meets two different game types.
const ENGINE_AT_STOP = ["crossing", "runner", "cave", "climb", "crossing", "runner", "climb", "cave", "runner", "crossing"];
const ENGINE_INFO = { climb: { name: "Climb", like: "Donkey Kong style", c1: "#2a3f6b", c2: "#070d1c" }, crossing: { name: "Crossing", like: "Frogger style", c1: "#1d6b6b", c2: "#062020" },
  runner: { name: "Runner", like: "Pitfall style", c1: "#5d7a24", c2: "#141c06" }, cave: { name: "Treasure Cave", like: "Lode Runner style", c1: "#7a5a32", c2: "#1c1206" } };
// ONE quest on ONE map (Joe 2026-11-28): chase Pirate Pete across Pirate Island and get the map and the Ruby Treasure back.
// Stop n: math minute in E.opAtStop(n) (see E.STOP_OPS), then 4 arcade levels of ENGINE_AT_STOP[n-1].
const EPISODES = [
  { op: "quest", name: "Episode I", end: "Face off", endLine: "Rex caught up with Pete in his rowboat. Swords up!",
    stops: ["Port Town Chase", "Aboard the Black Factor", "The Treasure Hold", "Crow's Nest Climb", "Shipwreck Reef", "Skull Island", "Cliffs of Insanity", "Crystal Caves", "Danger Mountain", "Shark Lagoon"],
    // story banners on the map before each stop (story[0] = stop 1 ...), endStory at the end point (the Rowboat Duel)
    story: [
      "Pirate Pete snatched the treasure map! Catch him before he sails away on his ship.",
      "Chase Pete and dodge what he throws at you!",
      "Grab the gold, then find Pirate Pete!",
      "Pete's climbing the mast with the map, and a storm is brewing!",
      "Crash! The Black Factor hit a reef! Hop across the floating wreckage and waves to the beach of Skull Island.",
      "Pirate boot prints lead into the jungle... Let's go! Watch out for the wild boar!",
      "The trail ends at the giant Cliffs of Insanity! Climb the vines and ledges beside the waterfall, and watch out for what Pete rolls down!",
      "Watch out for the Gorilla Guardians! Deep in the glowing crystal caves, collect the gold and find the ruby treasure.",
      "That sneaky parrot gave the rubies to Pete! Got to catch that Pirate Pete! Race down Danger Mountain through the jungle.",
      "Pete is rowing off with the rubies! He's getting away! Hop across Shark Lagoon and jump into his rowboat!"
    ],
    endStory: "Time to have it out with Pirate Pete for the treasure! Catch him and duel him for it!" }
];
// arcade for (stop, level): built from the four hand-made levels with knobs + layout changes (see arcLevel below)
const W_ARC = 224;   // arcade buffer width (ArcadeKit.W)
const ARC_BASE = { climb: "harborHeist", crossing: "harborCrossing", runner: "deckChase", cave: "shipsHold" };
const stopName = (ep, stop) => (EPISODES[0].stops[stop - 1]) || (ENGINE_INFO[ENGINE_AT_STOP[stop - 1]].name + " " + stop);
const endName = ep => EPISODES[ep].end || "Treasure";
const opName = op => E.OP_NAMES[op];
function setStop(op, stop) {
  G.op = op; G.stop = stop; G.st = Progress.opState(op); G.pool = E.poolFor(op, stop); G.poolKey = E.poolKey(op, stop);
}
function syncFromJourney() { const J = Progress.J; setStop(E.opAtStop(J.stop), Math.min(J.stop, E.STOPS)); }

function timeLeft() { const R = G.R; if (!R) return E.ROUND_SECS; if (R.over) return R.leftAtEnd; return Math.max(0, E.ROUND_SECS - (cnow() - R.t0) / 1000); }   // one constant-rate clock from one start timestamp; question changes and feedback never pause it
// Math-round countdown ticks, locked to timeLeft() (the continuous cnow() clock): only the pause menu / a hidden tab stops them.
// 10–6 s: one beat per second (5 ticks). 5–0 s: two beats per second (10 ticks). No tick at 0 (the round is over).
const mathClockBeat = t => ArcadeKit.countdownBeat(t);
function syncMathClock() {
  const R = G.R;
  if (!R || R.over || cPausedAt != null) { if (!R || R.over) lastClockBeat = null; return; }   // only a true pause or a fact explosion ("boom") stops the ticks; feedback ("fx") holds don't
  const t = timeLeft(), beat = mathClockBeat(t);
  if (beat != null && beat !== lastClockBeat) { lastClockBeat = beat; mathClockTicks++; SFX.clockTick(t <= 5); }
  if (t > 10) lastClockBeat = null;
}
/* ================= rendering ================= */
function meterColor(p) { return p > 60 ? "#3d8b3a" : p > 30 ? "#d18f1c" : "#c23b2a"; }
function renderTimer() {
  const el = $("#h-time"), t = timeLeft();
  el.querySelector(".tv").textContent = String(Math.max(0, Math.ceil(t)));   // Joe t364u: seconds beside the pixel clock, like the arcade HUD
  el.style.setProperty("--p", Math.max(0, Math.min(1, t / E.ROUND_SECS)).toFixed(4));
  el.classList.toggle("warn", t < 30 && t >= 15); el.classList.toggle("danger", t < 15);
  el.classList.toggle("paused", holds.has("pause") || holds.has("hidden"));
  el.setAttribute("aria-label", "Time left " + Math.ceil(t) + " seconds");
}
// Joe t363u: the math-page bar shows the same lives / wallet as the map bar (lives banked for the next arcade run, or carried over)
function renderHud() {
  $$("header.hud .hspr").forEach(el => { if (!el.firstChild) el.innerHTML = mapHudSpr(el.dataset.spr); });
  const J = Progress.cur ? Progress.J : null, lives = J ? (J.phase === "arcade" ? (J.lives || 0) : (J.carry || 0)) : 0, w = Progress.cur ? Math.max(0, shopWallet() - (G.coinLag || 0)) : 0;   // coinLag: a perfect-math coin is banked at once but shows when it lands
  const hl = $("#h-lives"), hw = $("#h-wal"); if (!hl || !hw) return;
  hl.querySelector("b").textContent = "x" + lives; hl.setAttribute("aria-label", lives + (lives === 1 ? " life" : " lives"));
  hw.querySelector("b").textContent = w; hw.setAttribute("aria-label", w + " coins in your wallet");
  renderMast();
}
// Joe t507u: the overall total, all three ways across every operation (shown on the math-minute results card)
function mastTotals() {
  const rec = Progress.cur; let got = 0, tot = 0;
  E.OP_ORDER.forEach(op => { const pool = E.opMasteryPool(op), st = rec && rec.pools && rec.pools[op]; tot += pool.length; if (st && st.done) pool.forEach(f => { if (st.done[f.id]) got++; }); });
  return { got, tot };
}
// Joe t507u: the HUD's "next goal" meter. Goals are the two mastery celebrations per operation: first way (E.firstWayPool, pay key opm1)
// then all three ways (E.opMasteryPool, pay key opm), counted from the same done marks the bonuses read, so a full bar is exactly the
// FACTS MASTERED! moment. A goal that is reached but whose celebration is still waiting (pendingOpMastery) stays shown full until it plays.
function opGoal(op) {
  const st = Progress.cur && Progress.cur.pools && Progress.cur.pools[op];
  const count = pool => { let n = 0; if (st && st.done) pool.forEach(f => { if (st.done[f.id]) n++; }); return n; };
  let q = []; try { q = pendingOpMastery; } catch (e) {}   // (declared further down; renderHud can run before that line during start-up)
  const pend = k => q.some(p => p.op === op && (p.kind === k || (k === "family" && p.kind === "grand")));   // the grand finale stands in for the last family screen
  const fw = E.firstWayPool(op), fg = count(fw);
  if (fg < fw.length || pend("first")) return { op, kind: "first", got: fg, tot: fw.length };
  const am = E.opMasteryPool(op).filter(f => f.form !== "A"), ag = count(am);   // Joe 12/15: the Advanced meter counts ONLY the 2nd and 3rd ways (add 392, sub 392, mul 364, div 338; 1,486 together), so it starts at 0 once the first way is done
  if (ag < am.length || pend("family")) return { op, kind: "family", got: ag, tot: am.length };
  return null;
}
// Joe t522u: the overall meter in two stages instead of one 2,000+ count. Stage 1 "All Facts Mastered": the first way (form A) of all four
// operations; stage 2 "All Advanced Facts Mastered": everything else (the second and third ways). There is no all-operations bonus in the
// engine, so filling stage 1 is a meter rollover only: it stays full (burst + power-up) for the rest of that round / duel, then moves on.
let mastAllHold = null;
function allGoal() {
  const rec = Progress.cur; let fg = 0, ft = 0, ag = 0, at = 0;
  E.OP_ORDER.forEach(op => { const st = rec && rec.pools && rec.pools[op], d = st && st.done ? st.done : {};
    E.firstWayPool(op).forEach(f => { ft++; if (d[f.id]) fg++; });
    E.opMasteryPool(op).forEach(f => { if (f.form === "A") return; at++; if (d[f.id]) ag++; }); });
  const round = G.R || G.D || null;
  if (fg < ft) { mastAllHold = { round, armed: true }; return { op: null, kind: "allfirst", got: fg, tot: ft }; }
  if (mastAllHold && mastAllHold.armed && mastAllHold.round === round && round) return { op: null, kind: "allfirst", got: fg, tot: ft };   // just filled: hold it full this round
  mastAllHold = null;
  return { op: null, kind: "alladv", got: ag, tot: at };
}
function hudGoal() {
  if (!Progress.cur || !G.pool) return null;
  if (G.pool.p2tri) return allGoal();   // Part 2 three-number step-up: stage 2 (full once every way is mastered)
  const ops = E.OP_ORDER.filter(op => G.pool.some(f => (f.op || f.id.slice(0, f.id.indexOf(":"))) === op));
  if (ops.length !== 1 || G.op === "mixed" || document.body.classList.contains("duel")) return mixedGoal(ops);
  return opGoal(ops[0]) || allGoal();
}
// Joe (voice call, 12/15): mixed rounds, the sword duel and Part 2's mixed levels show the meter of the CURRENT problem's operation
// ("Addition Facts Mastered 12/196", or its Advanced meter once that first way is done), switching as each new problem appears.
// Between problems (no current problem) it keeps the last operation shown, so it never flickers to another meter.
let mixedOpLast = null;
function mixedGoal(ops) {
  const f = G.cur && G.cur.f, fop = f && !f.tri ? (f.op || (f.id ? f.id.slice(0, f.id.indexOf(":")) : "")) : "";
  let op = E.OP_ORDER.indexOf(fop) >= 0 ? fop : mixedOpLast && mixedOpLast.pool === G.poolKey ? mixedOpLast.op : ops[0];
  if (!op) return allGoal();
  mixedOpLast = { op, pool: G.poolKey };
  const g = opGoal(op);
  if (g) return Object.assign(g, { mixed: true });
  const n = E.opMasteryPool(op).filter(f => f.form !== "A").length;   // every way of this operation is mastered (and celebrated): its Advanced meter, full
  return { op, kind: "family", got: n, tot: n, mixed: true };
}
// Joe t507u: meter sounds, by facts LEFT in the current goal (first way, Advanced, All Facts), once per fact mastered, 100 ms behind the
// explode boom. Same synth, so the sound setting mutes them. Fixed pitch every time, so they never sound like the answers' rising notes:
//   20..11 left: a bright 8-bit bell ding;  10..1 left: the bell plus a quick high shimmer (Joe t522u: start the build-up earlier);  full: a short power-up sweep (the FACTS MASTERED!
//   fanfare comes later, at the end of the round, so they never overlap). All one-shots: nothing loops, so nothing outlives the round.
const MAST_BELL = mtof(88);   // E6
function mastDing() { const D = 0.1, f = MAST_BELL; tone(f, D, 0.4, "square", 0.085); tone(f * 2, D, 0.34, "sine", 0.09); tone(f * 3, D, 0.2, "sine", 0.04); tone(f * 4, D + 0.03, 0.12, "sine", 0.02); }   // Joe 12/15: the 20..11 ding is ~3x louder and rings a bit longer, so it grabs the eye and ear
// Joe 12/15: the last 10 sizzle like a lit fuse / sparkler. k = 0.1 (10 left) .. 1 (1 left): more crackle pops, more high shimmer notes, brighter and louder, a little longer,
// all inside ~0.7 s and all one-shots (they end before the next problem's sounds; nothing loops).
function mastSizzle(k) {
  const D = 0.1, f = MAST_BELL, pops = 3 + Math.round(k * 8), span = 0.22 + 0.4 * k;
  noiseSweep(D, 0.2 + 0.3 * k, 0.02 + 0.08 * k, 2200 + 1500 * k, 7000 + 3500 * k, 2.2);   // a rising hiss, the fuse
  for (let i = 0; i < pops; i++) noise(D + 0.02 + (i + Math.random() * 0.7) * span / pops, 0.022 + Math.random() * 0.03, 0.04 + 0.16 * k, 4200 + Math.random() * 3800 + 2000 * k);   // sparkler crackle pops
  const mult = [2, 3, 4, 3, 4, 6, 4, 6], n = 2 + Math.round(k * 6);
  for (let i = 0; i < n; i++) tone(f * mult[i], D + 0.05 + i * (0.05 - 0.02 * k), 0.09 + 0.04 * k, "triangle", 0.014 + 0.05 * k);   // quick high shimmer notes, climbing as it gets closer
}
function mastChime(k) { k = k == null ? 0.5 : k; mastDing(); const D = 0.1, f = MAST_BELL; tone(f, D, 0.5, "triangle", 0.06); [1.5, 2, 3, 2, 3, 4].forEach((m, i) => tone(f * m, D + 0.06 + i * 0.035, 0.07, "triangle", 0.03)); mastSizzle(k); }
// Joe 12/15 (t578u): the last 3 facts add a quick chime arpeggio that climbs a step higher each time (3 left, 2 left, 1 left), on top of the last-10 chime and sizzle.
const MAST_RISE = [0, 4, 7];   // semitones above the bell: 3 left, 2 left, 1 left
function mastRise(togo) { const n = Math.max(0, Math.min(2, 3 - togo)), f = MAST_BELL * Math.pow(2, MAST_RISE[n] / 12), D = 0.16;
  [1, 1.26, 1.5, 2].forEach((m, i) => { tone(f * m, D + i * 0.055, 0.2, "triangle", 0.055 + 0.012 * n); tone(f * m * 2, D + i * 0.055, 0.12, "sine", 0.018); }); }
// "5 left!" pops out under the meter bar, then fades (aria-hidden, pointer-events none: it never blocks a tap)
function mastPop(el, txt) {
  el.querySelectorAll(".mastpop").forEach(p => p.remove());
  const p = document.createElement("span"), bar = el.querySelector(".mastbar"); p.className = "mastpop"; p.setAttribute("aria-hidden", "true"); p.textContent = txt; el.appendChild(p);
  const er = el.getBoundingClientRect(), br = bar.getBoundingClientRect(); p.style.left = Math.round(br.left - er.left + br.width / 2) + "px";
  setTimeout(() => p.remove(), 1800);
}
// a quick flash around the screen edges in the meter's own color (--gc), a little stronger at 2 and 1 left
function mastEdge(el, togo) {
  let v = document.getElementById("mastedge");
  if (!v) { v = document.createElement("div"); v.id = "mastedge"; v.setAttribute("aria-hidden", "true"); document.body.appendChild(v); }
  v.style.setProperty("--ec", getComputedStyle(el).getPropertyValue("--gc").trim() || "#ffffff"); v.style.setProperty("--ek", ((4 - togo) / 3).toFixed(2));
  v.classList.remove("on"); void v.offsetWidth; v.classList.add("on");
}
function mastCharge() { noiseSweep(0.1, 0.38, 0.06, 300, 6500, 1.4); tone(110, 0.1, 0.38, "square", 0.025, 880); }
let mastPrev = null;
const MAST_NAME = { add: "Addition", sub: "Subtraction", mul: "Multiplication", div: "Division" };
function renderMast() {
  const el = $("#h-mast"); if (!el) return;
  const g = hudGoal(); el.hidden = !g; if (!g) return;
  const pct = g.tot ? Math.max(0, Math.min(100, g.got / g.tot * 100)) : 0, nm = MAST_NAME[g.op] || "";
  // Joe t507u: "Addition Facts Mastered 12/45", then "Advanced Addition Facts Mastered 60/135". Mixed rounds / the duel show the current problem's operation (mixedGoal).
  // The full label always shows; on a narrow top row it shrinks a little, then splits onto two lines (see the end of this function).
  const long = g.kind === "first" ? nm + " Facts Mastered" : g.kind === "family" ? "Advanced " + nm + " Facts Mastered" : g.kind === "alladv" ? "All Advanced Facts Mastered" : "All Facts Mastered";
  el.querySelector(".hmi").textContent = g.op ? E.OPS[g.op] : "💥";
  el.querySelector(".hgl").textContent = long; el.querySelector("b").textContent = g.got + "/" + g.tot;
  // mixed levels: a switch to another operation's meter jumps straight to its fill (no slide that looks like progress) and never bursts
  const swap = !!(g.mixed && mastPrev && mastPrev.uid === Progress.cur && mastPrev.op !== g.op), fill = el.querySelector(".mastfill");
  if (swap) fill.style.transition = "none";
  fill.style.width = pct.toFixed(2) + "%";
  if (swap) { void fill.offsetWidth; fill.style.transition = ""; }
  el.classList.toggle("full", g.got >= g.tot); el.dataset.goal = g.op ? g.op + "-" + g.kind : g.kind === "alladv" ? "alladv" : "all";
  const togo = g.tot - g.got, key = el.dataset.goal;
  if (mastPrev && mastPrev.key === key && mastPrev.uid === Progress.cur && g.got > mastPrev.got && g.got - mastPrev.got <= 3) {
    if (togo <= 0) mastCharge(); else if (togo <= 10) { mastChime((11 - togo) / 10); if (togo <= 3) mastRise(togo); } else if (togo <= 20) mastDing();
    if (togo === 5) mastPop(el, "5 left!");   // Joe 12/15 (t578u): the countdown extras, on every meter (first way, Advanced, All Facts, mixed levels and the duel)
    if (togo >= 1 && togo <= 3) mastEdge(el, togo);
  }
  const quiet = togo <= 0 && (swap || (g.mixed && el.dataset.near === "fullq"));   // a full meter switched back into view: steady glow, no burst
  mastPrev = { key, got: g.got, uid: Progress.cur, op: g.op }; el.dataset.near = togo <= 0 ? (quiet ? "fullq" : "full") : togo <= 3 ? "hot" : togo <= 10 ? "pulse" : togo <= 20 ? "glow" : "";   // Joe 12/15: --k builds from 0.1 (10 left) to 1 (1 left): the swell, glow and speed in the CSS grow with every fact
  el.style.setProperty("--k", togo >= 1 && togo <= 10 ? ((11 - togo) / 10).toFixed(2) : "0");   // by facts left, like the sounds
  el.querySelector(".mastfill").style.setProperty("--mw", (el.querySelector(".mastbar").clientWidth || 80) + "px");   // the All Facts strip spans the whole bar, so its colors don't squash as it fills
  el.setAttribute("aria-valuemax", String(g.tot)); el.setAttribute("aria-valuenow", String(g.got)); el.setAttribute("aria-label", long + ": " + g.got + " of " + g.tot);
  const hd = el.closest("header"), chips = hd && hd.querySelector(".chips"), left = hd && hd.querySelector(".hleft");
  // Joe 12/15: the full label always shows ("ADVANCED ADDITION FACTS MASTERED"), never "Adv. Addition". If the top row would wrap, shrink the label a little first,
  // then split it onto two short lines ("ADVANCED MULTIPLICATION" / "FACTS MASTERED"); the two lines fit inside the row's height, so nothing shifts.
  const gl = el.querySelector(".hgl"); el.style.removeProperty("--gs"); el.classList.remove("two");
  if (hd && chips && left && hd.offsetParent !== null) {
    const wraps = () => chips.offsetTop > left.offsetTop + 6 || hd.scrollWidth > hd.clientWidth + 1;
    // the same style for every Advanced meter at a given screen size (so mixed levels never flip between one line and two): fit-test the longest one
    const probe = g.kind === "first" ? long : "Advanced Multiplication Facts Mastered";
    gl.textContent = probe;
    let mode = 0;
    if (wraps()) { el.style.setProperty("--gs", ".88"); mode = 1; }
    if (wraps()) { el.style.removeProperty("--gs"); mode = 2; }
    el.style.removeProperty("--gs"); gl.textContent = long;
    if (mode === 1) el.style.setProperty("--gs", ".88");
    if (mode === 2) { el.classList.add("two"); gl.textContent = long.replace(/ Facts Mastered$/, "\nFacts Mastered"); }
  }
}
addEventListener("resize", () => { try { renderMast(); } catch (e) {} });
function renderHeader(drain) { syncScene();
  const R = G.R;
  $("#h-lvname").textContent = G.st ? questLevelLabel(G.stop, journeyLevel()) : "";
  renderHud();
  $("#h-level").textContent = "";   // Joe t318u: no operation or landmark in the header
  $("#h-prob").textContent = R ? Math.min(R.solved + 1, E.PROBLEMS_PER_ROUND) + "/" + E.PROBLEMS_PER_ROUND : "";
  const s = R ? R.strength : 100, m = $("#h-meter");
  m.querySelector(".fillbar").style.width = s + "%"; m.querySelector(".fillbar").style.background = meterColor(s);
  m.querySelector(".pct").textContent = s + "%"; m.setAttribute("aria-label", "Accuracy " + s + " percent");   // Joe t364u: players see this meter as Accuracy
  if (drain) { m.classList.remove("drain"); void m.offsetWidth; m.classList.add("drain"); }
  renderPts(); renderTimer();
}
function renderPips() {
  const R = G.R, n = E.PROBLEMS_PER_ROUND; let h = "";
  for (let i = 0; i < n; i++) h += '<i class="' + (R && i < R.solved ? "on" : R && i === R.solved ? "now" : "") + '"></i>';
  $("#pips").innerHTML = h;
}
function renderConq() {
  renderMast();
  if (!G.pool) return;
  const c = E.conquered(G.st, G.pool);
  const el = $("#conq"), duel = document.body.classList.contains("duel");
  el.classList.toggle("dbar", duel); el.hidden = !duel;   // Joe t363u/t359u: no overall "Facts conquered N/M" pill on math rounds (the duel keeps its slim bar)
  if (duel) {   // the duel: just a slim progress bar of facts conquered, no numbers
    const pct = G.pool.length ? Math.max(0, Math.min(100, c / G.pool.length * 100)) : 0;
    el.setAttribute("role", "progressbar"); el.setAttribute("aria-label", "Facts conquered"); el.setAttribute("aria-valuemin", "0"); el.setAttribute("aria-valuemax", String(G.pool.length)); el.setAttribute("aria-valuenow", String(c));
    el.innerHTML = '<span class="dbl">⚔</span><span class="dtrack"><i id="dfill" style="width:' + pct.toFixed(2) + '%"></i></span>'; return;
  }
  ["role", "aria-label", "aria-valuemin", "aria-valuemax", "aria-valuenow"].forEach(k => el.removeAttribute(k));
  el.innerHTML = "Facts conquered <b>" + c + "</b>/" + G.pool.length;
}
function renderEq() {
  const c = G.cur, eq = $("#eq");
  if (!c) { eq.innerHTML = ""; $("#tag").innerHTML = ""; return; }
  const f = c.f, nums = [f.x, f.y, f.z];
  const part = i => i === c.pos ? '<span class="blank' + (c.entry === "" && !c.fixed ? " empty" : "") + (c.fixed ? " fixed" : "") + '" data-pos="' + i + '">' + esc(c.fixed ? c.fixed : c.entry) + "</span>" : '<span class="n">' + nums[i] + "</span>";
  eq.className = "m" + c.step;
  eq.innerHTML = part(0) + '<span class="op">' + E.OPS[f.op] + "</span>" + part(1) + '<span class="op">=</span>' + part(2);
  $("#tag").innerHTML = c.step === 1 ? "<b>●</b> 1 of 3" : c.step === 2 ? "<b class='t2'>●●</b> 2 of 3" : "";
  fitEq();
}
function fitEq() {
  const eq = $("#eq"), pl = $("#plaque"); if (!eq.firstChild) return;
  const w = pl.clientWidth * 0.86, h = pl.clientHeight * 0.62;
  eq.style.fontSize = "100px";
  const sw = eq.scrollWidth || 1;
  eq.style.fontSize = Math.max(18, Math.min(h, 100 * w / sw)) + "px";
}
function setMsg(t, cls) { const m = $("#msg"); m.textContent = t || ""; m.className = cls || ""; }
function flashPlaque(cls) { const p = $("#plaque"); p.classList.remove("ok", "no", "up1", "up2"); void p.offsetWidth; p.classList.add(cls); clearTimeout(flashPlaque.t); flashPlaque.t = setTimeout(() => p.classList.remove("ok", "no", "up1", "up2"), (cls === "up1" || cls === "up2") ? 700 : 450); }
function toast(msg) { const t = document.createElement("div"); t.className = "toast"; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 1800); }
/* ---- points display: the header chip, the map / arcade pills, and "+N" pop-ups ---- */
const fmtPts = n => (Math.max(0, Math.floor(+n || 0))).toLocaleString("en-US");
function renderPts(bump) {
  const shown = Math.max(0, (Progress.points || 0) - (G.ptsLag || 0)), v = fmtPts(shown), off = Progress.noPoints;   // ptsLag: the perfect +1,000 shows when the announcement lands
  $$(".ptsv").forEach(el => { el.textContent = v; });
  $$(".hscore").forEach(el => { el.textContent = String(Math.floor(shown)).padStart(6, "0"); });   // Joe t363u: arcade-style 6-digit score in the math bar
  $$(".ptschip").forEach(el => {
    el.classList.toggle("off", off); el.setAttribute("aria-label", off ? "Teacher test: no points" : v + " points");
    if (bump && !off) { el.classList.remove("bump"); void el.offsetWidth; el.classList.add("bump"); }
  });
}
// a "+N" that floats up from `at` (an element, or a selector) and fades; label = optional small word under it
function ptsPop(n, at, label) {
  const el = typeof at === "string" ? document.querySelector(at) : at;
  const tgt = el && el.getClientRects().length ? el : document.querySelector("#h-pts");
  const r = tgt && tgt.getClientRects().length ? tgt.getBoundingClientRect() : { left: innerWidth / 2, width: 0, top: innerHeight / 3, height: 0 };
  const p = document.createElement("div"); p.className = "ptpop" + (n >= 1000 ? " big" : n >= 300 ? " mid" : "");
  p.innerHTML = "+" + fmtPts(n) + (label ? "<small>" + esc(label) + "</small>" : "");
  p.setAttribute("aria-hidden", "true");
  const stack = (ptsPop.live = (ptsPop.live || 0) + 1) - 1;   // several at once stack upward instead of overlapping
  p.style.left = Math.round(r.left + r.width / 2) + "px"; p.style.top = Math.round(r.top + Math.min(r.height / 2, 60) - (stack % 3) * 52) + "px";
  document.body.appendChild(p);
  { const half = Math.ceil(p.offsetWidth * 0.6) + 8, cx = Math.max(half, Math.min(innerWidth - half, Math.round(r.left + r.width / 2))); p.style.left = cx + "px"; }   // Joe t463u: a long "+200,000" next to the right edge stays on screen
  setTimeout(() => { p.remove(); ptsPop.live = Math.max(0, (ptsPop.live || 1) - 1); }, 1100);
}

/* ================= operation-mastery celebration (Joe 2026-12-01: 10000, unique per operation) =================
   Points are awarded the moment the last fact (all three formats) is mastered. The screen waits for the next
   safe pause — after a math round or arcade/duel level ends — never mid-dodge. Preview does not award points. */
const OPM = { add: { title: "ADDITION FACTS MASTERED!", sub: "Every addition fact, all three ways!", sym: "+" },
  sub: { title: "SUBTRACTION FACTS MASTERED!", sub: "Every subtraction fact, all three ways!", sym: "−" },
  mul: { title: "MULTIPLICATION FACTS MASTERED!", sub: "Every multiplication fact, all three ways!", sym: "×" },
  div: { title: "DIVISION FACTS MASTERED!", sub: "Every division fact, all three ways!", sym: "÷" } };
// Joe 2026-12-02 (he calls the three formats "ways"): two celebrations per operation.
//   "first": every fact mastered in the FIRST WAY only (form A, "2 + 2 = __"), +20,000 add/sub, +25,000 mul, +30,000 div once (pay key opm1:<op>)
//   "family": all three ways, +35,000 add/sub, +40,000 mul, +45,000 div once (pay key opm:<op>), worded "ADVANCED <OP> FACTS MASTERED!" (Joe t532u)
// If both come due together the first way is shown first, then the family. Sample numbers form a real fact family (5 - 2 = 3, 2 x 3 = 6, 6 / 2 = 3).
const OPM_WORD = { add: "ADDITION", sub: "SUBTRACTION", mul: "MULTIPLICATION", div: "DIVISION" };
const OPM_EQ = { add: ["2 + 2 = __", "__ + 2 = 4", "2 + __ = 4"], sub: ["5 − 2 = __", "__ − 2 = 3", "5 − __ = 3"], mul: ["2 × 3 = __", "__ × 3 = 6", "2 × __ = 6"], div: ["6 ÷ 2 = __", "__ ÷ 2 = 3", "6 ÷ __ = 3"] };
function opmMeta(op, kind) {
  const m = OPM[op] || OPM.add, w = OPM_WORD[op] || OPM_WORD.add, eq = OPM_EQ[op] || OPM_EQ.add;
  if (kind === "grand") return { title: "ALL FACTS MASTERED!", label: "Every fact, every operation, all three ways!", eqs: [], sym: "+ − × ÷" };   // Joe t522u grand finale
  // Joe t532u: no sample problems on any celebration and no "First way:" label (the family screen keeps a one-line subtitle)
  return kind === "first" ? { title: w + " FACTS MASTERED!", label: "", eqs: [], sym: m.sym }
    : { title: "ADVANCED " + w + " FACTS MASTERED!", label: m.sub, eqs: [], sym: m.sym };
}
let pendingOpMastery = [], opmOn = null, opmAfter = null;
function reducedMotion() { try { return !ANIM || matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return !ANIM; } }
function noteOpMastery() {
  if (MSIM && Progress.cur) {   // the meter buildup test: when its meter fills, the celebration plays as a preview (no points; the real save is untouched)
    if (!MSIM.celebrated) { const g = opGoal(MSIM.op), full = MSIM.adv ? !g || g.kind !== "family" : !g || g.kind !== "first";
      if (full) { MSIM.celebrated = true; pendingOpMastery.push({ op: MSIM.op, kind: MSIM.adv ? "family" : "first", preview: true }); renderMast(); return [pendingOpMastery[pendingOpMastery.length - 1]]; } }
    return [];
  }
  if (Progress.noPoints || !Progress.cur) return [];
  const got = E.awardDueOpMastery(Progress.cur);
  if (got.length) { pendingOpMastery = pendingOpMastery.concat(got); Progress.save(); renderPts(true); renderMast(); }
  return got;
}
function flushOpMastery(then) {
  const next = then || (() => {});
  if (!pendingOpMastery.length) { next(); return false; }
  showOpMastery(pendingOpMastery.shift(), next, false);
  return true;
}
function afterSafe(then) { noteOpMastery(); if (!flushOpMastery(then)) then(); }
/* Joe t557u: mastery celebrations are INSTANT. The moment the last fact of an operation is mastered (a math minute, the duel, anywhere a fact is
   answered) the game freezes right there, plays the celebration (several back to back if more than one is due), then puts the player back exactly
   where they were. Freezing = the same "pause" hold the pause menu uses: the question clock (gnow), the math-minute clock (cnow), the duel frames
   and timer, the arcade engine and its music all stop, so lives, position, strength and the current problem come back untouched. Timers that were
   already counting down when it started (the explode burst, the beat before the next problem) are held with afterInstantOpm and run on return.
   Only when nothing is being played (no round, no duel, no arcade running, or another card is up) does it fall back to the old queue, which plays at
   the end of the round / duel or when the map opens. Teacher-jump and test runs never queue anything (noteOpMastery), so they never celebrate. */
let INSTM = null, instLater = [];
function afterInstantOpm(fn) { if (INSTM) instLater.push(fn); else fn(); }
function instantOpm() {
  if (INSTM || opmOn || !pendingOpMastery.length) return false;
  const arcLive = !!(ARC && ARC.S && !ARC.S.ended && ARC.S.mode !== "win" && !ARC.S.paused);   // (an arcade run keeps the "menu" hold on all the way through; a paused one has its own menu up)
  const playing = (G.R && !G.R.over) || G.D || arcLive;
  if (!playing || G.overlay || (holds.has("menu") && !arcLive) || document.querySelector(".opm")) return false;   // fallback: the queue plays at the next break
  const s = INSTM = { held: false, arc: false };
  if (!holds.has("pause")) { hold("pause", true); s.held = true; }
  if (ARC && ARC.S && !ARC.S.ended && ARC.S.mode !== "win" && !ARC.S.paused) { ARC.pause(); try { BGM.pause(); } catch (e) {} s.arc = true; }
  if (G.R) renderTimer(); if (G.D) duelTimer();
  showOpMastery(pendingOpMastery.shift(), instantOpmDone, false);   // closeOpMastery plays any others due right after this one, then calls instantOpmDone
  return true;
}
function instantOpmDone() {
  const s = INSTM; if (!s) return; INSTM = null;
  if (s.held) hold("pause", false);
  if (s.arc && ARC && ARC.S && ARC.S.paused) { ARC.resume(); try { BGM.resume(); } catch (e) {} }
  if (G.R) renderTimer(); if (G.D) duelTimer();
  renderMast();   // the HUD goal meter re-reads the current problem's operation (hudGoal) now that the celebration is over
  const q = instLater; instLater = []; q.forEach(fn => { try { fn(); } catch (e) { console.warn(e); } });
  if (settings.sound) audioWake("celebration");
}
function closeOpMastery() {
  const el = document.querySelector(".opm"); if (el) el.remove();
  opmStopShow();
  const after = opmAfter; opmOn = null; opmAfter = null; renderMast();   // the HUD goal meter moves on to the next goal once its celebration has played
  if (pendingOpMastery.length) return showOpMastery(pendingOpMastery.shift(), after, false);
  if (after) after();
}
function showOpMastery(item, then, preview) {
  preview = preview || !!(item && item.preview);   // (the meter buildup test's celebration)
  const op = typeof item === "string" ? item : item.op, kind = (item && item.kind) === "first" ? "first" : (item && item.kind) === "grand" ? "grand" : "family";
  const n = (item && item.n) || (kind === "first" ? E.OP_FIRST_BONUS[op] : kind === "grand" ? (E.OP_MASTERY_BONUS[op] || 0) + E.OP_ALL_BONUS : E.OP_MASTERY_BONUS[op]) || 10000;
  const meta = opmMeta(op, kind), still = reducedMotion();
  opmAfter = then || opmAfter; opmStopShow(); opmOn = { op, n, kind, preview: !!preview, ready: false };
  const old = document.querySelector(".opm"); if (old) old.remove();
  if (!INSTM && typeof BGM !== "undefined" && BGM.stop) BGM.stop(80);   // (an instant interruption paused the arcade music instead; it resumes afterwards)
  const wrap = document.createElement("div");
  wrap.className = "opm " + (kind === "grand" ? "" : "opm-" + op + " ") + "opm-" + kind + (still ? " still" : "");   // the grand finale wears its own colors, not the last operation's
  wrap.setAttribute("role", "dialog"); wrap.setAttribute("aria-labelledby", "opmhead");
  wrap.innerHTML = '<div class="opmfx" aria-hidden="true"></div><div class="opmstage">' +
    '<canvas class="opmrex" width="' + OPM_CV.w + '" height="' + OPM_CV.h + '" role="img" aria-label="Pixel ' + (G.part === 2 ? "Reginald" : "Rex") + ' doing a victory dance"></canvas>' +
    '<div class="opmsym">' + meta.sym + "</div>" +
    '<h1 class="opmhead" id="opmhead">' + esc(meta.title) + "</h1>" +
    (meta.label ? '<p class="opmsub">' + esc(meta.label) + "</p>" : "") +
    '<div class="opmaward" id="opmaward">+' + (still ? fmtPts(n) : "0") + "</div>" +
    '<button class="big primary opmgo" data-act="opm-go" disabled>Continue ▶</button></div>';
  document.body.appendChild(wrap);
  const sop = kind === "grand" ? "div" : op;   // Joe t532u: the grand finale always plays the (new, most epic) Division song
  const me = opmOn, songLen = SFX.opMastery(sop) || opmSong(sop).len;
  if (!still) setTimeout(() => { if (opmOn === me) opmFireworks(wrap, kind === "grand" ? OPM_FW_ALL : OPM_FW[op] || OPM_FW.add, kind === "grand" ? 8 : 5); }, Math.max(3600, opmSong(sop).hit * 1000));   // the song's ending hit   // about 10 s; the dance and the effects run as long as the song
  opmDance(wrap.querySelector(".opmrex"), sop, still ? 0 : songLen);
  if (!still) { opmCountUp(wrap.querySelector("#opmaward"), n, kind === "grand" ? 2600 : 1800, () => { if (opmOn === me) opmFireworks(wrap, kind === "grand" ? OPM_FW_ALL : OPM_FW[op] || OPM_FW.add, kind === "grand" ? 7 : 4); }); opmWaves(kind === "grand" ? "grand" : op, wrap.querySelector(".opmfx"), songLen, me); }
  // Continue unlocks after a short beat (so a stray tap doesn't skip the moment); it always works after that, even mid-song
  const go = wrap.querySelector(".opmgo");
  setTimeout(() => { if (opmOn !== me || !go) return; me.ready = true; go.disabled = false; try { go.focus(); } catch (e) {} }, still ? 250 : OPM_GO_DELAY);
}
const OPM_GO_DELAY = 1500;
// the effects repeat in waves for the length of the song, then stop on their final frame
function opmWaves(op, layer, len, me) {
  const waves = Math.max(1, Math.round(len / 3.3));
  for (let i = 0; i < waves; i++) setTimeout(() => { if (opmOn !== me || !layer.isConnected) return; layer.innerHTML = ""; opmFx(op === "grand" ? E.OP_ORDER[i % 4] : op, layer); }, i * 3300);   // the grand finale cycles all four operations' effects
}
/* ---- pixel Rex's victory dance (the arcade sprite, never the photo), beat-synced to the operation's song ----
   Outfit hook: rexOutfit() is the outfit Rex wears (Progress.cur.shop.wearing, bought in the Outfit Shop; "default" = the classic
   explorer look). REX_OUTFITS maps every outfit id; Wardrobe.dress (outfits-part.js) paints it onto any arcade Rex pose. */
const REX_OUTFITS = { default: {} }; Wardrobe.OUTFITS.forEach(o => { REX_OUTFITS[o.id] = o; });
function rexOutfit() { const sh = Progress.cur && Progress.cur.shop, k = sh && sh.wearing; return REX_OUTFITS[k] ? k : "default"; }
Wardrobe.setCurrent(() => rexOutfit());
const REGINALD_OUTFITS = { r_classic: {} }; if (typeof ReginaldWardrobe !== "undefined") ReginaldWardrobe.OUTFITS.forEach(o => { REGINALD_OUTFITS[o.id] = o; });
function reginaldOutfit() { const sh = Progress.cur && Progress.cur.shop2, k = sh && sh.wearing; return REGINALD_OUTFITS[k] ? k : "r_classic"; }
if (typeof ReginaldWardrobe !== "undefined") ReginaldWardrobe.setCurrent(() => reginaldOutfit());
function activeBoardOutfit() { return G.part === 2 ? reginaldOutfit() : rexOutfit(); }
function paintRexOutfit(c, sprite, x, y, flip, outfit) {   // (x, y) = top-left of a 10-wide, 16-tall body, as ArcadeKit.paintRex
  const K = ArcadeKit, k = REX_OUTFITS[outfit] ? outfit : "default";
  if (sprite === "cheer") K.paintRex(c, opmCheer(), x, y, flip, { outfit: k, sx: -1, sy: -4 }); else K.paintRex(c, K.SPR[sprite], x, y, flip, { outfit: k });
}
// Joe pt660u: Part 2's facts-mastered dance is young bearded Reginald in his equipped Part 2 outfit (same drawing path as the Part 2 games,
// so hair, beard / Yankees mustache-only and the outfit match). The cheer pose is the wide arms-up grid, drawn 1 left and 4 up like Rex's.
function paintReginaldDance(c, sprite, x, y, flip) {
  const K = ArcadeKit, k = reginaldOutfit();
  if (sprite !== "cheer") { P2Art.hero(c, sprite, x, y, flip, { outfit: k }); return; }
  const s = opmCheer();
  if (typeof ReginaldWardrobe !== "undefined" && ReginaldWardrobe.dress(c, s, x, y, flip, { outfit: k, sx: -1, sy: -4 })) return;   // any shop outfit
  K.spr(c, s, x - 1, y - 4, flip, P2Art.HERO_PAL);   // Classic Reginald (the dresser leaves him to P2Art, which doesn't take the cheer offset)
  K.spr(c, P2Art.BANDANA, x - 1 + (flip ? -1 : 0), y - 1, flip, P2Art.BAND_PAL);
  if (typeof ReginaldWardrobe !== "undefined" && ReginaldWardrobe.beard) ReginaldWardrobe.beard(c, x, y, flip, null);
}
const OPM_CV = { w: 44, h: 34 };
const OPM_STAR = { add: "#ffd23f", sub: "#9fe8ff", mul: "#ff8cff", div: "#b8ff7a" };
// the victory pose: the arcade Rex with both arms thrown up above his hat (12 wide, 4 rows taller than "stand"; same head and legs)
let OPM_CHEER = null;
function opmCheer() {
  if (OPM_CHEER) return OPM_CHEER; const T = ArcadeKit.SPR.stand, pad = r => "." + r + ".", rows = ["S..........S", "K..........K", ".K........K.", ".K........K."];
  for (let i = 0; i < 8; i++) { const r = pad(T[i]).split(""); r[1] = "K"; r[10] = "K"; rows.push(r.join("")); }
  rows.push(".KKKKKKKKKK.", "..KKKkKKKK..", "..KKkKKKK...", "...KKkKKK...");
  return (OPM_CHEER = rows.concat(T.slice(12).map(pad)));
}
// 8-beat routine: [sprite, flip, dx, hop]; cheer = both arms up
const OPM_MOVES = [["stand", 0, 0, 0], ["cheer", 0, 0, 2], ["walk", 0, -3, 0], ["walk", 1, 3, 0], ["jump", 0, 0, 5], ["cheer", 1, 0, 1], ["stand", 1, 0, 0], ["cheer", 0, 0, 4]];
let opmDanceRaf = 0;
function opmDance(cv, op, len) {
  if (!cv) return; const c = cv.getContext("2d"), K = ArcadeKit, W = OPM_CV.w, H = OPM_CV.h, outfit = rexOutfit(), bpm = opmSong(op).bpm || 120, star = OPM_STAR[op] || "#ffd23f";
  const floorY = H - 4, t0 = performance.now();
  const frame = (t, done) => {
    c.clearRect(0, 0, W, H);
    // a little stage: spotlight glow and the floor
    c.fillStyle = "rgba(255,255,255,0.08)"; for (let y = 2; y < floorY; y++) { const hw = Math.round(5 + (y - 2) * 0.42); c.fillRect(W / 2 - hw, y, hw * 2, 1); }
    c.fillStyle = "#14101c"; c.fillRect(5, floorY, W - 10, 2); c.fillStyle = star; c.fillRect(6, floorY, W - 12, 1);
    const beat = t * bpm / 60, k = Math.floor(beat), ph = beat - k, mv = done ? ["cheer", 0, 0, 0] : OPM_MOVES[k % OPM_MOVES.length];
    const hop = done ? 0 : Math.round(mv[3] * Math.sin(Math.min(1, ph * 1.4) * Math.PI)), bob = done ? 0 : (ph < 0.5 ? 0 : 1);
    const x = Math.round(W / 2 - 5 + mv[2]), y = floorY - 16 - hop + bob;
    c.fillStyle = "rgba(0,0,0,0.35)"; const sw = Math.max(4, 8 - hop); c.fillRect(W / 2 - sw + mv[2], floorY - 1, sw * 2, 1);   // shadow
    if (G.part === 2 && typeof P2Art !== "undefined") paintReginaldDance(c, mv[0], x, y, !!mv[1]); else paintRexOutfit(c, mv[0], x, y, !!mv[1], outfit);   // Joe pt660u: Part 2 dances bearded Reginald in his equipped outfit
    // sparkles that circle on the beat (or a still burst at the end)
    for (let i = 0; i < 4; i++) { const a = (done ? 0.6 : beat * 0.9) + i * Math.PI / 2, rx = 16, ry = 7, sx = Math.round(W / 2 + Math.cos(a) * rx), sy = Math.round(floorY - 17 + Math.sin(a) * ry);
      if (!done && ((k + i) % 2)) continue; c.fillStyle = star; c.fillRect(sx, sy - 1, 1, 3); c.fillRect(sx - 1, sy, 3, 1); c.fillStyle = "#fff"; c.fillRect(sx, sy, 1, 1); }
  };
  cancelAnimationFrame(opmDanceRaf);
  if (!len) { frame(0, true); return; }   // reduced motion: one still victory pose
  const tick = now => { if (!cv.isConnected) return; const t = Math.max(0, (now - t0) / 1000); frame(t, t >= len); if (t < len) opmDanceRaf = requestAnimationFrame(tick); };
  opmDanceRaf = requestAnimationFrame(tick);
}
function opmStopShow() { cancelAnimationFrame(opmDanceRaf); opmDanceRaf = 0; SFX.opMasteryStop(); }
// Joe t528u: the bonus counts up from 0 on every mastery screen (first way, family, grand finale) with rate-limited coin ticks (one fixed,
// soft pitch, so it never sounds like the answers' rising notes) and a "ching" when it lands. The song is ducked a little while it counts.
// Mute is honored (tone() goes through audio()). Continue removes the screen, which stops the count and the ticks at once.
const OPM_TICK_MS = 70;
function opmTick() { tone(mtof(91), 0, 0.035, "square", 0.018); tone(mtof(103), 0, 0.025, "sine", 0.01); }
function opmChing() { tone(mtof(83), 0, 0.09, "square", 0.05); tone(mtof(88), 0.08, 0.45, "square", 0.05); tone(mtof(100), 0.08, 0.35, "sine", 0.025); }
function opmDuck(on) {
  const bus = SFX.opmBus; if (!bus) return;
  try { const t = bus.context.currentTime; bus.gain.cancelScheduledValues(t); bus.gain.setValueAtTime(bus.gain.value, t); bus.gain.linearRampToValueAtTime(on ? 0.72 : 1, t + 0.15); } catch (e) {}
}
function opmCountUp(el, n, dur, onLand) {
  if (!el) return;
  dur = dur || 1800;
  // Joe t532u: start from a visible +0 once the number has popped in (the opmAward pop is 0.35 s delay + about 0.6 s), then a gentle
  // ease-out (mostly linear) so the low numbers are seen, not a fast curve that looks like it starts near the top.
  const DELAY = 650, t0 = performance.now() + DELAY, bus = SFX.opmBus; let lastTick = -1e9, done = false;
  el.textContent = "+0";
  opmDuck(true);
  const finish = () => { if (done) return; done = true; if (SFX.opmBus === bus) opmDuck(false); };
  const tick = now => {
    if (!document.body.contains(el)) return finish();   // Continue / closed: stop counting and ticking
    if (now < t0) { requestAnimationFrame(tick); return; }
    const p = Math.min(1, (now - t0) / dur), e = 0.85 * p + 0.15 * (1 - Math.pow(1 - p, 2));
    el.textContent = "+" + fmtPts(Math.round(n * e));
    if (p < 1) { if (now - lastTick >= OPM_TICK_MS) { lastTick = now; opmTick(); } requestAnimationFrame(tick); }
    else { opmChing(); finish(); if (onLand) onLand(); }
  };
  requestAnimationFrame(tick);
}
// Joe t532u: 8-bit fireworks when the count lands: a few rockets climb and burst into square pixels in the operation's colors (all four on
// the grand finale), with a quiet pop + crackle (noise(), so mute is honored). Their own layer never takes taps, so Continue always works.
// Reduced motion never gets here (no count-up), so it shows the total with no fireworks.
const OPM_FW = { add: ["#4fd675", "#b8ffc4", "#ffffff"], sub: ["#4f8cff", "#b8d6ff", "#ffffff"], mul: ["#a46bff", "#e0c8ff", "#ffffff"], div: ["#2fc9b9", "#b8fff6", "#ffffff"] };
const OPM_FW_ALL = ["#4fd675", "#4f8cff", "#a46bff", "#2fc9b9", "#ffffff"];
function opmFwPop(t0) { noise(t0, 0.09, 0.05, 900); for (let i = 0; i < 6; i++) noise(t0 + 0.08 + Math.random() * 0.35, 0.025, 0.018, 4500 + Math.random() * 2500); }
function opmFireworks(wrap, colors, count) {
  if (!wrap || !wrap.isConnected) return;
  let layer = wrap.querySelector(".opmfw"); if (!layer) { layer = document.createElement("div"); layer.className = "opmfw"; layer.setAttribute("aria-hidden", "true"); wrap.appendChild(layer); }
  const W = layer.clientWidth || innerWidth, H = layer.clientHeight || innerHeight, px = Math.max(5, Math.round(Math.min(W, H) / 80));
  for (let r = 0; r < count; r++) setTimeout(() => {
    if (!layer.isConnected) return;
    const x = Math.round(W * (0.12 + Math.random() * 0.76)), y = Math.round(H * (0.12 + Math.random() * 0.3)), c = colors[r % colors.length];
    const rk = document.createElement("i"); rk.className = "opmfwr"; rk.style.cssText = "left:" + x + "px;top:" + y + "px;width:" + px + "px;height:" + px + "px;--rise:" + Math.round(H - y) + "px;--c:" + c;
    layer.appendChild(rk);
    setTimeout(() => {
      rk.remove(); if (!layer.isConnected) return;
      opmFwPop(0);
      const n = 20, R = Math.round(Math.min(W, H) * (0.13 + Math.random() * 0.07));
      for (let k = 0; k < n; k++) {
        const a = k / n * Math.PI * 2, d = document.createElement("i"), cc = k % 3 === 0 ? colors[(r + 1) % colors.length] : c;
        d.className = "opmfwp"; d.style.cssText = "left:" + x + "px;top:" + y + "px;width:" + px + "px;height:" + px + "px;--c:" + cc + ";--dx:" + Math.round(Math.cos(a) * R) + "px;--dy:" + Math.round(Math.sin(a) * R + R * 0.25) + "px";
        layer.appendChild(d); setTimeout(() => d.remove(), 1300);
      }
    }, 520);
  }, r * 380);
}
function opmFx(op, layer) {
  if (!layer) return;
  const W = layer.clientWidth || innerWidth, H = layer.clientHeight || innerHeight;
  const add = (cls, style, html) => { const d = document.createElement("div"); d.className = cls; d.style.cssText = style; if (html) d.innerHTML = html; layer.appendChild(d); return d; };
  if (op === "add") {
    // warm coins drop in and stack into two side towers (kept off the +35,000); '+' signs pop
    const narrow = W < 900, cols = narrow ? 3 : 4, rows = narrow ? 5 : 7, bw = 18, gap = 4, tw = cols * (bw + gap) - gap;
    const baseY = H * (narrow ? 0.86 : 0.72), inset = narrow ? 0.03 : 0.14;
    [Math.max(8, W * inset - tw / 2), Math.min(W - tw - 8, W * (1 - inset) - tw / 2)].forEach((baseX, side) => {
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const x = baseX + c * (bw + gap), y = baseY - r * (bw + 2);
        const d = add("opmcoin", "left:" + x + "px;top:" + y + "px;animation:opmDrop " + (0.45 + (rows - r) * 0.06 + c * 0.03) + "s cubic-bezier(.2,1.2,.4,1) both");
        d.style.animationDelay = (0.05 * (rows - r) + c * 0.04 + side * 0.08) + "s";
      }
    });
    for (let i = 0; i < 10; i++) {
      const d = add("opmplus", "left:" + (12 + Math.random() * 76) + "%;top:" + (10 + Math.random() * 55) + "%;color:#ffd23f;font-size:" + (18 + Math.random() * 28) + "px;text-shadow:2px 2px 0 #3b1d00;animation:opmHeadIn .4s " + (0.2 + i * 0.08) + "s both;opacity:.85", "+");
    }
  } else if (op === "sub") {
    // cool peel-away panels reveal the headline; '-' streaks whoosh off
    for (let i = 0; i < 5; i++) {
      const d = add("opmbrick", "left:0;top:" + (i * 20) + "%;width:100%;height:21%;background:linear-gradient(90deg,#9ad4ea,#4a88a8 40%,#1a4058);opacity:.92;animation:opmPeel .7s " + (0.15 + i * 0.12) + "s cubic-bezier(.5,0,.7,1) forwards");
      d.style.setProperty("--r", ((i % 2 ? 1 : -1) * (8 + i * 4)) + "deg");
    }
    for (let i = 0; i < 8; i++) {
      const left = i % 2 === 0;
      const d = add("opmminus", "left:50%;top:" + (18 + i * 8) + "%;width:" + (80 + i * 10) + "px;height:6px;margin-left:-40px;background:#c8f0ff;box-shadow:0 0 8px #8ee;animation:opmWhoosh .7s " + (0.2 + i * 0.07) + "s ease-in forwards");
      d.style.setProperty("--dx", (left ? -1 : 1) * (W * 0.7) + "px");
    }
  } else if (op === "mul") {
    // electric grid multiplies outward; '×' starbursts
    const n = 5, size = 16, gap = 10, tw = n * (size + gap) - gap, ox = (W - tw) / 2, oy = (H - tw) / 2;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const cx = ox + c * (size + gap) + size / 2 - W / 2, cy = oy + r * (size + gap) + size / 2 - H / 2;
      const d = add("opmcell", "left:" + (ox + c * (size + gap)) + "px;top:" + (oy + r * (size + gap)) + "px;animation:opmBurst 1.1s " + ((r + c) * 0.04) + "s cubic-bezier(.15,.8,.3,1) both");
      d.style.setProperty("--dx", (cx * 2.4) + "px"); d.style.setProperty("--dy", (cy * 2.4) + "px");
    }
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2, dist = 80 + (i % 5) * 36;
      const d = add("opmtimes", "left:50%;top:45%;color:#ff9aff;font-size:" + (20 + (i % 4) * 10) + "px;text-shadow:0 0 8px #f0f;animation:opmBurst 1s " + (0.15 + i * 0.04) + "s ease-out both", "×");
      d.style.setProperty("--dx", Math.cos(ang) * dist + "px"); d.style.setProperty("--dy", Math.sin(ang) * dist + "px");
    }
  } else {
    // a treasure pile splits evenly into four groups; '÷' sparkles
    const groups = [[-1, -0.15], [1, -0.15], [-0.6, 0.45], [0.6, 0.45]];
    for (let g = 0; g < 4; g++) for (let k = 0; k < 6; k++) {
      const d = add("opmgem", "left:calc(50% - 7px);top:48%;animation:opmShare .85s " + (0.12 + g * 0.05 + k * 0.02) + "s cubic-bezier(.2,.8,.3,1) forwards");
      d.style.setProperty("--dx", (groups[g][0] * Math.max(140, W * 0.33) + (k % 3) * 16 - 16) + "px");   // groups land outside the text column
      d.style.setProperty("--dy", (groups[g][1] * 160 + Math.floor(k / 3) * 16) + "px");
    }
    for (let i = 0; i < 10; i++) {
      add("opmdivs", "left:" + (10 + Math.random() * 80) + "%;top:" + (8 + Math.random() * 60) + "%;color:#c8ff6a;font-size:" + (18 + Math.random() * 24) + "px;text-shadow:0 0 8px #8f8;animation:opmHeadIn .45s " + (0.2 + i * 0.07) + "s both", "÷");
    }
  }
}
function previewOpMastery(op, then, kind) { showOpMastery({ op, kind: kind === "first" || kind === "grand" ? kind : "family" }, then || opmAfter, true); }

/* ================= MISSION ACCOMPLISHED! (after Rex wins duel level 4) =================
   Joe 2026-12-02: "Winning the final Pete duel needs big celebration screen - Rex up close holding the rubies and rowing off
   waving goodbye to Pete who's thrashing about in the water. 5000 point bonus for mission accomplished!"
   A full-screen pixel scene (arcade Rex in his current outfit, the ruby sack, the rowboat, Pete splashing in the lagoon behind
   him, the parrot flapping), the headline, a +200,000 count-up, confetti, an ~18 s victory song (msnSong, data so QA renders exactly
   what the game plays) and Continue. The +200,000 is paid once ever (20,000 before Joe t463u; 5,000 on 2026-12-02) (pay key "mission", see duelWin); it REPLACES the old 1,000 for Pete
   into the drink (Joe 2026-12-02), so the final win pays that once in total. Mute is honored by tone()/noise(); reduced motion shows one still frame with no confetti. */
let msnOn = null, msnAfter = null, msnRaf = 0, MSN_SONG = null;
const MSN_GO_DELAY = 1500, MSN_CV = { w: 160, h: 90 };
function msnSong() {   // a bright pirate-hornpipe fanfare in C major, 4 bars of 4 beats at 120 bpm, played twice (16 s; the 2nd time with a countermelody and a fuller band), the last quarter building, then a big held chord: about 18.6 s
  if (MSN_SONG) return MSN_SONG;
  const N = [], D = [], r3 = x => Math.round(x * 1000) / 1000, b = 0.5;
  const n = (nm, t, d, type, g) => N.push([nHz(nm), r3(t), r3(d), type, g]), dr = (t, d, g, f) => D.push([r3(t), r3(d), g, f]);
  const chord = (nms, t, d, type, g) => nms.split(" ").forEach(x => n(x, t, d, type, g));
  const mel = [   // [note, beats]
    [["G4", .5], ["C5", .5], ["E5", .5], ["G5", 2.5]],
    [["E5", 1], ["D5", .5], ["E5", .5], ["F5", 1], ["E5", .5], ["D5", .5]],
    [["G5", 1], ["E5", .5], ["G5", .5], ["A5", 1], ["G5", .5], ["F5", .5]],
    [["E5", .5], ["F5", .5], ["G5", .5], ["A5", .5], ["B5", .5], ["A5", .5], ["G5", .5], ["B5", .5]]];
  const bass = [["C3", "C3", "C3", "G2"], ["C3", "C3", "G2", "G2"], ["F2", "F2", "C3", "C3"], ["G2", "G2", "G2", "G2"]];
  const stab = ["C4 E4 G4", "C4 E4 G4", "A3 C4 F4", "G3 B3 D4"];
  // Joe t540u: the tune plays TWICE (about 18 s). Pass 1 is the original hornpipe note for note. Pass 2 repeats it and adds a real
  // countermelody: a sine descant above the tune that moves when the tune holds and holds when the tune runs (bar 4 holds D while the
  // tune climbs), plus fuller 4-note stabs, a 16th arpeggio, an octave-walking bass, busier hats and kick, a snare fill, then the final cadence.
  const CTR = [
    [["C6", 1.5], ["E6", .5], ["D6", .5], ["C6", .5], ["D6", .5], ["E6", .5]],
    [["C6", 2], ["B5", 2]],
    [["C6", 1], ["F6", 1], ["E6", 1], ["D6", 1]],
    [["D6", 3], ["F6", .5], ["D6", .5]]];
  const STAB4 = ["C4 E4 G4 C5", "G3 B3 D4 G4", "F3 A3 C4 F4", "G3 B3 D4 F4"], ARP = ["C5 E5 G5 E5", "C5 E5 G5 D5", "F5 A5 C6 A5", "G5 B5 D6 B5"];
  const pass = (P, big) => mel.forEach((line, bar) => { const t0 = P + bar * 4 * b; let t = t0;
    line.forEach(([nm, bt]) => { n(nm, t, Math.max(0.12, bt * b * 0.92), "square", 0.06); n(nm.replace(/\d$/, d => +d - 1), t, Math.max(0.12, bt * b * 0.9), "triangle", 0.035); t += bt * b; });
    bass[bar].forEach((nm, i) => n(nm, t0 + i * b, b * 0.8, "triangle", 0.12));
    for (let i = 0; i < 4; i++) { chord(stab[bar], t0 + i * b + b / 2, 0.16, "square", 0.018); dr(t0 + i * b, 0.09, 0.15, 120); dr(t0 + i * b + b / 2, 0.03, 0.03, 9000); }
    dr(t0 + b, 0.1, 0.08, 1600); dr(t0 + 3 * b, 0.1, 0.08, 1600);
    if (!big) return;
    let tc = t0; CTR[bar].forEach(([nm, bt]) => { n(nm, tc, Math.max(0.14, bt * b * 0.95), "sine", 0.055); n(nm, tc, Math.max(0.12, bt * b * 0.6), "triangle", 0.02); tc += bt * b; });   // the countermelody
    chord(STAB4[bar], t0 + 2 * b, 0.22, "square", 0.012);
    const ar = ARP[bar].split(" "); for (let k = 0; k < 16; k++) n(ar[k % 4], t0 + k * b / 4, b * 0.2, "triangle", 0.016);   // 16th arpeggio
    bass[bar].forEach((nm, i) => n(nm.replace(/\d$/, d => +d + 1), t0 + i * b + b / 2, b * 0.4, "triangle", 0.07));   // octave-walking bass
    for (let k = 1; k < 16; k += 2) dr(t0 + k * b / 4, 0.02, 0.018, 9000);
    dr(t0 + 2.5 * b, 0.08, 0.1, 120);
    if (bar < 2) return;
    // Joe t547u: the last quarter (12-16 s) builds and keeps building into the final hit. Layers come in one by one:
    // bar 3 (12-14 s): a crash, a harmony a third under the descant, the tune doubled an octave up, offbeat snares, a pulsing 8th bass;
    // bar 4 (14-16 s): another crash, a shimmering tremolo chord, a bass line climbing G up to G, kick on every 8th, a snare roll that
    // speeds up (16ths, then 32nds), a rising noise swell, and a run up into the final chord. Everything also swells louder (see cres below).
    dr(t0, 1.1, bar === 2 ? 0.07 : 0.09, 6500);   // crash
    const HARM = bar === 2 ? [["A5", 1], ["D6", 1], ["C6", 1], ["B5", 1]] : [["B5", 3], ["D6", .5], ["B5", .5]];
    let th = t0; HARM.forEach(([nm, bt]) => { n(nm, th, Math.max(0.14, bt * b * 0.95), "sine", 0.045); th += bt * b; });   // harmony third under the descant
    let to = t0; line.forEach(([nm, bt]) => { n(nm.replace(/\d$/, d => +d + 1), to, Math.max(0.1, bt * b * 0.85), "square", 0.016); to += bt * b; });   // tune doubled an octave up
    for (let k = 0; k < 8; k++) n(bass[bar][k >> 1].replace(/\d$/, d => +d + 1), t0 + k * b / 2, b * 0.4, "square", 0.014);   // pulsing 8th bass
    if (bar === 2) { for (let k = 1; k < 8; k += 2) dr(t0 + k * b / 2, 0.08, 0.06, 1700); return; }
    const RISE = ["G2", "A2", "B2", "C3", "D3", "E3", "F3", "G3"];
    RISE.forEach((nm, k) => n(nm, t0 + k * b / 2, b * 0.48, "triangle", 0.1 + k * 0.006));   // bass climbs G to G
    for (let k = 0; k < 8; k++) dr(t0 + k * b / 2, 0.09, 0.14, 120);   // kick on every 8th
    for (let k = 0; k < 24; k++) chord("B5 D6 G6", t0 + k * b / 8 * 1.333, 0.1, "square", 0.006 + k * 0.0006);   // shimmering tremolo chord, getting louder
    for (let k = 0; k < 12; k++) dr(t0 + k * b / 4, 0.05, 0.03 + k * 0.005, 1700 + k * 60);   // snare roll: 16ths ...
    for (let k = 0; k < 8; k++) dr(t0 + 3 * b + k * b / 8, 0.04, 0.09 + k * 0.006, 2400 + k * 120);   // ... then 32nds into the hit
    for (let k = 0; k < 16; k++) dr(t0 + k * b / 4, 0.14, 0.008 + k * 0.0028, 900 * Math.pow(9, k / 15));   // rising noise swell
    ["G4", "A4", "B4", "C5", "D5", "E5", "F5", "G5"].forEach((nm, k) => n(nm, t0 + 3 * b + k * b / 8, b / 8 * 0.95, "triangle", 0.04 + k * 0.004)); });   // the run up into the final chord
  pass(0, false); pass(16 * b, true);
  const T = 32 * b, C0 = 24 * b, cres = t => t < C0 || t >= T ? 1 : 1 + 0.5 * (t - C0) / (T - C0);   // a steady swell over the last quarter
  N.forEach(x => { x[4] = r3(x[4] * cres(x[1]) * 1000) / 1000; }); D.forEach(x => { x[2] = r3(x[2] * cres(x[0]) * 1000) / 1000; });   // the big finish: a held C major chord with a tremolo roll, a sparkle run, a cymbal wash
  chord("C3 G3 C4 E4 G4", T, 2.55, "triangle", 0.07); chord("C5 E5 G5", T, 0.5, "square", 0.045); chord("C4 E4 G4 C5", T, 0.35, "square", 0.02);
  for (let k = 0; k < 17; k++) chord("E5 G5 C6", T + 0.3 + k * 0.14, 0.2, "square", 0.032 * (1 - k / 19));
  dr(T, 2.2, 0.1, 9000);   // a bigger, longer cymbal wash
  ["C6", "E6", "G6", "C7", "G6", "C7"].forEach((x, i) => n(x, T + 0.1 + i * 0.13, 0.45, "sine", 0.05));
  n("C2", T, 2.6, "triangle", 0.14); dr(T, 1.8, 0.12, 6500); dr(T, 0.25, 0.17, 110);
  n("E6", T, 2.2, "sine", 0.045); n("C6", T, 2.2, "sine", 0.04); n("G3", T, 2.4, "triangle", 0.06); n("G5", T, 2.2, "sine", 0.03);   // the countermelody resolves (F to E, D to C) on the final hit
  return (MSN_SONG = { notes: N, drums: D, len: T + 2.6, bpm: 120 });
}
const msnRowLen = () => msnSong().len;
function msnPlay() {
  msnStopSong(); const ac = audio(); if (!ac) return null;
  const sng = msnSong(), bus = ac.createGain(); bus.gain.value = 1; bus.connect(master); toneOut = bus;
  try { sng.notes.forEach(n => tone(n[0], n[1], n[2], n[3], n[4])); sng.drums.forEach(d => noise(d[0], d[1], d[2], d[3])); } finally { toneOut = null; }
  msnPlay.bus = bus; return sng.len;
}
function msnStopSong() {
  const bus = msnPlay.bus; msnPlay.bus = null; if (!bus) return;
  try { const t = bus.context.currentTime; bus.gain.cancelScheduledValues(t); bus.gain.setValueAtTime(bus.gain.value, t); bus.gain.linearRampToValueAtTime(0.0001, t + 0.25); } catch (e) {}
  setTimeout(() => { try { bus.disconnect(); } catch (e) {} }, 320);
}
function msnBubble(c, text, x, y) {   // a white speech bubble in the scene's own pixels
  const K = ArcadeKit; c.font = K.fontS; const lines = String(text).split("\n"), hh = 4 + 8 * lines.length, w = Math.ceil(Math.max(...lines.map(l => c.measureText(l).width))) + 8;
  const bx = Math.max(16, Math.min(MSN_CV.w - 16 - w, Math.round(x - w / 2))), by = Math.max(2, Math.round(y - hh));   // kept inside the middle 128 px so a squarer iPad screen never crops it
  c.fillStyle = "#fff"; c.fillRect(bx, by, w, hh); c.fillStyle = "#000"; c.fillRect(bx, by, w, 1); c.fillRect(bx, by + hh - 1, w, 1); c.fillRect(bx, by, 1, hh); c.fillRect(bx + w - 1, by, 1, hh);
  lines.forEach((l, i) => c.fillText(l, bx + 4, by + 9 + 8 * i));
}
// Joe 2026-12-02: Rex's last line is "Homeward bound with the ruby treasure!"; Pete slides out of the picture to the left at the end (MSN_PETE_GO), as if the rowboat is pulling away
const MSN_REX_SAYS = [[1.2, 3.8, "SEE YA!"], [4.2, 6.6, "BYE-BYE!"], [7, 99, "HOMEWARD BOUND WITH THE RUBY TREASURE!", "dom"]];
const MSN_PETE_SAYS = [[0.4, 2.4, "GLUB GLUB!"], [2.8, 4.6, "MY RUBIES!"], [5, 6.6, "BLAST IT!"]];
const MSN_PETE_GO = 6.4;   // seconds: from here Pete (and his parrot) slide off to the left, gone by about 9 s
function msnRuby(c, x, y, s) {   // a faceted ruby like the one in the crystal cave on the map; (x, y) is the top-left, s is an integer pixel scale
  const RUBY = ["....XXXXX....", "..XXLLWRRXX..", ".XLLWLRRRRDX.", "XLLLLRRRRRRDX", "XLLRRRRRRRDDX", ".XLRRRRRRDDX.", "..XRRRRRDDX..", "...XRRRDDX...", "....XRRDX....", ".....XDX....."], RC = { X: "#6a0828", L: "#ff9ab8", W: "#ffffff", R: "#e0245e", D: "#a01040" };
  RUBY.forEach((row, ry) => { for (let rx = 0; rx < row.length; rx++) { const ch = row[rx]; if (ch === ".") continue; c.fillStyle = RC[ch]; c.fillRect(x + rx * s, y + ry * s, s, s); } });
  c.fillStyle = "#ffffff"; c.fillRect(x, y + s, s, 3 * s); c.fillRect(x - s, y + 2 * s, 3 * s, s);   // a sparkle at the tip
}
function msnDrawScene(c, t, outfit) {   // one frame of the sunset lagoon at time t (seconds), 160 x 90
  const K = ArcadeKit, S = K.SPR, W = MSN_CV.w, H = MSN_CV.h, R = (col, x, y, w, h) => { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), w, h); };
  const HOR = 46, tt = Math.max(0, t), spd = Math.min(tt, 10.2) + Math.max(0, Math.min(tt, msnRowLen()) - 10.2) * 0.5;   // Joe t540u: the island keeps easing away through the doubled song
  ["#3d2a78", "#62348a", "#8c3f90", "#b94d8a", "#e0665a", "#f3875a", "#f9b05c", "#fcd37a"].forEach((col, i) => R(col, 0, i * 6, W, 6));
  R("#fde6a0", 0, 42, W, 4);
  // the sun, half set behind the sea, with rays
  const sx = 118, sy = 44; for (let r = 15; r > 0; r--) { c.fillStyle = r > 11 ? "rgba(255,230,150,.22)" : r > 8 ? "#ffd86a" : "#fff0b0"; for (let dy = -r; dy <= 0; dy++) { const hw = Math.round(Math.sqrt(r * r - dy * dy)); c.fillRect(sx - hw, sy + dy, hw * 2, 1); } }
  // gulls
  c.fillStyle = "#3a2150"; for (let i = 0; i < 3; i++) { const gx = ((i * 57 + tt * (6 + i * 2)) % (W + 20)) - 10, gy = 14 + i * 7 + Math.sin(tt * 2 + i) * 2, up = Math.sin(tt * 7 + i * 2) > 0 ? 1 : 0; c.fillRect(Math.round(gx) - 3, Math.round(gy) + up, 3, 1); c.fillRect(Math.round(gx), Math.round(gy) + 1 - up, 1, 1); c.fillRect(Math.round(gx) + 1, Math.round(gy) + up, 3, 1); }
  // Skull Island far behind, sliding off to the left as the boat rows away
  const ix = 22 - spd * 1.6; R("#2a1f3a", ix - 2, 40, 40, 6); R("#2a1f3a", ix + 4, 35, 26, 6); R("#2a1f3a", ix + 9, 29, 15, 7); R("#5a3a5a", ix + 12, 31, 3, 3); R("#5a3a5a", ix + 19, 31, 3, 3);
  // the sea
  ["#2a7fa6", "#2570a0", "#1f6194", "#1a5388", "#164679", "#12396a"].forEach((col, i) => R(col, 0, HOR + i * 7.4, W, 8));
  for (let i = 0; i < 9; i++) { const y = HOR + 2 + i * 5, w = 4 + i; c.fillStyle = i < 3 ? "rgba(255,225,150,.55)" : "rgba(180,230,250,.35)"; for (let k = 0; k < 7; k++) { const x = ((k * 31 + i * 11 - tt * (4 + i * 2.6)) % (W + 14) + (W + 14)) % (W + 14) - 7; c.fillRect(Math.round(x), y, w, 1); } }
  c.fillStyle = "rgba(255,230,150,.75)"; for (let y = HOR + 1; y < 66; y += 3) { const w = 12 - (y - HOR) * 0.4 + Math.sin(tt * 4 + y) * 2; c.fillRect(Math.round(sx - w / 2 + Math.sin(tt * 3 + y * 2)), y, Math.max(2, Math.round(w)), 1); }   // sun glitter
  // ---- Pete, in the lagoon far behind: thrashing, arms splashing, with the parrot flapping about ----
  const gone = Math.max(0, tt - MSN_PETE_GO), px = Math.round(34 - spd * 1.3 - gone * gone * 7), wy = 60 + Math.round(Math.sin(tt * 3.4)), ph = tt * 11;
  c.save(); c.beginPath(); c.rect(0, 0, W, wy); c.clip(); K.spr(c, S.cap, px - 7, wy - 10, false); c.restore();
  const arm = (ph0, side) => { const lift = (1 + Math.cos(ph + ph0)) / 2, x1 = px + side * 5, y1 = wy - 3, x2 = x1 + side * (6 + 3 * lift), y2 = wy - 6 - 11 * lift;
    for (let i = 0; i <= 8; i++) R("#c0392b", x1 + (x2 - x1) * i / 8, y1 + (y2 - y1) * i / 8, 3, 3); R("#f1c27d", x2 - 1, y2 - 1, 4, 4); };
  arm(0, -1); arm(2.4, 1);
  if (Math.sin(ph + 1) > 0.15) R("#3a2412", px + 6 + Math.sin(ph) * 2, wy, 6, 3);   // a kicking boot
  c.fillStyle = "rgba(235,250,255,.9)"; const sb = Math.floor(tt * 16);
  for (let i = 0; i < 14; i++) { const q = ((sb * 7 + i * 13) % 17) / 17, ang = -Math.PI * (0.05 + 0.9 * (((i * 5 + sb) % 11) / 11)), d = 8 + q * 12;   // splashes around Pete, not on his face
    c.fillRect(Math.round(px + Math.cos(ang) * d * 1.5), Math.round(wy - 1 + Math.sin(ang) * d), 2 + (q > .7 ? 1 : 0), 2); }
  R("rgba(235,250,255,.9)", px - 14, wy + 1, 28, 2); R("rgba(235,250,255,.7)", px - 20, wy + 4, 40, 1);
  for (let i = 0; i < 4; i++) { const by = wy - 5 - ((tt * 9 + i * 5) % 16); R("rgba(255,255,255,.85)", px + 6 + Math.sin(tt * 4 + i) * 3, by, 2, 2); }   // glub bubbles
  const par = Math.floor(tt * 10) & 1;   // the parrot flaps about, squawking
  K.spr(c, par ? S.parrot : S.parrot2, Math.round(px + 6 + Math.sin(tt * 3.1) * 9), Math.round(wy - 24 + Math.sin(tt * 5.3) * 4), Math.sin(tt * 3.1 + 1.5) > 0);
  const sp = MSN_PETE_SAYS.find(s => tt >= s[0] && tt < s[1]); if (sp) { msnBubble(c, sp[2], px + 20, wy - 20); }
  // ---- the rowboat, Rex up close ----
  const cx = 90, bob = Math.round(Math.sin(tt * 2.3)), G = 68 + bob, row = Math.sin(tt * 3.6);
  // far oar (behind the boat)
  for (let i = 0; i <= 10; i++) R("#c9a05a", cx + 18 + i * 1.0, G + 2 + i * 0.7 + row * 1, 2, 1); R("#8a5426", cx + 28, G + 9 + row, 5, 2);
  // hull
  for (let r = 0; r < 9; r++) { const y = G + r, half = Math.round(36 - r * 1.2), bow = r < 3 ? 5 - r : 0;
    R(r < 2 ? "#d49a56" : r === 8 ? "#4a2a10" : (r === 3 || r === 6) ? "#6b4422" : "#8a5426", cx - half, y, half * 2 + bow, 1); }
  R("#e8fbff", cx - 30, G + 9, 62, 1);
  for (let i = 0; i < 4; i++) { R("rgba(235,250,255,.7)", cx - 38 + i * 24 + ((tt * 14) % 8), G + 10 + (i & 1), 8, 1); }
  // Rex (2x), seated, cut off at the gunwale
  c.save(); c.beginPath(); c.rect(0, 0, W, G + 1); c.clip();
  const rx = cx - 12, ry = G - 27 + (Math.sin(tt * 3.6) > 0.5 ? 1 : 0);
  c.translate(rx, ry); c.scale(2, 2);
  paintRexOutfit(c, "stand", 0, 0, false, outfit);
  // left arm raised, holding the rubies up beside him (the gems are painted after restore, in screen space, so they stay big and faceted like the map ruby)
  R("#c8b273", 0, 9, 2, 3); R("#c8b273", -1, 7, 2, 3); R("#c8b273", -3, 5, 2, 3); R("#c8b273", -5, 4, 3, 2); R("#f1c27d", -8, 2, 5, 4);
  // the waving arm: raised high, hand wagging side to side
  const w = Math.round(Math.sin(tt * 9) * 1.6);
  R("#c8b273", 9, 8, 1, 1); R("#c8b273", 9, 7, 2, 1); R("#c8b273", 10, 5, 1, 2); R("#c8b273", 10 + (w > 0 ? 1 : 0), 4, 1, 1);
  R("#f1c27d", 10 + w, 1, 3, 3); R("#f1c27d", 10 + w + (w >= 0 ? 1 : -1), 2, 1, 1);
  c.restore();
  // the rubies, held up in Rex's left hand: big red faceted gems like the ruby on the map, clearly in front of the sunset
  const hx = rx - 16, hy = ry - 1;   // the raised left hand, to the side so Rex's face stays clear
  c.fillStyle = "rgba(255, 80, 140, .32)"; c.beginPath(); c.ellipse(hx + 8, hy + 10, 13, 11, 0, 0, Math.PI * 2); c.fill();
  msnRuby(c, hx + 2, hy, 1);
  msnRuby(c, hx - 6, hy + 7, 1);
  msnRuby(c, hx + 6, hy + 9, 1);
  for (let i = 0; i < 6; i++) { const on = Math.floor(tt * 6 + i * 2) % 3 === 0; if (!on) continue; const a = tt * 1.7 + i * 1.3, qx = Math.round(hx + 6 + Math.cos(a) * 13), qy = Math.round(hy + 8 + Math.sin(a * 1.3) * 8); R("#fff", qx, qy - 2, 1, 5); R("#fff", qx - 2, qy, 5, 1); R("#ff9ab4", qx, qy, 1, 1); }
  // near oar, in front of the hull, rowing
  const ox = cx - 4, oy = G + 2; for (let i = 0; i <= 14; i++) R("#d9b27a", ox - i * 1.3 - row * 1.5, oy + i * 0.8 + row * 2, 2, 2); R("#a8703a", ox - 20 - row * 3, oy + 12 + row * 2, 6, 3);
  R("#5a3b20", ox - 1, oy - 1, 3, 3);   // the oarlock
  if (row > 0.55) { c.fillStyle = "rgba(235,250,255,.9)"; for (let i = 0; i < 6; i++) c.fillRect(Math.round(ox - 22 - row * 3 - i * 1.5), Math.round(oy + 11 - (i % 3) * 2), 2, 2); }
  // wake behind the boat
  for (let i = 0; i < 6; i++) R("rgba(235,250,255,.6)", cx - 44 - i * 7 - ((tt * 16) % 7), G + 10 + (i % 3), 5 - (i >> 1), 1);
  // Rex's speech
  const rs = MSN_REX_SAYS.find(s => tt >= s[0] && tt < s[1]); if (rs && !rs[3]) msnBubble(c, rs[2], cx + 40, G - 34);   // entries marked "dom" (the long last line) are an HTML bubble under the +200,000 instead: it can't be cropped or cover the count
}
function msnScene(cv, len, still) {
  if (!cv) return; const c = ArcadeKit.pixelFont(cv.getContext("2d")); c.imageSmoothingEnabled = false; const outfit = rexOutfit(), t0 = performance.now();
  cancelAnimationFrame(msnRaf);
  if (still) { msnDrawScene(c, 2.2, outfit); return; }
  msnDrawScene(c, 0, outfit);   // paint the first frame right away so nothing behind the scene ever shows through
  const tick = now => { if (!cv.isConnected) return; const tn = (now - t0) / 1000; msnDrawScene(c, tn, outfit); const mt = cv.parentNode && cv.parentNode.querySelector(".msntext"); if (mt) { const last = MSN_REX_SAYS[MSN_REX_SAYS.length - 1], on = tn >= last[0]; mt.classList.toggle("fin", on); const sb = mt.querySelector(".msnsay"); if (sb) sb.hidden = !on; }   // the big last line needs the room under the headline: the count shrinks a little and the subtitle steps aside
    msnRaf = requestAnimationFrame(tick); };
  msnRaf = requestAnimationFrame(tick);
}
function msnConfetti(layer, me) {
  if (!layer || !layer.isConnected) return; layer.innerHTML = "";
  const cols = ["#ffd23f", "#ff4d6d", "#4dd2ff", "#7dff6a", "#ff9aff", "#fff"];
  for (let i = 0; i < 70; i++) { const d = document.createElement("i"), w = 6 + Math.random() * 8;
    d.className = "msnconf"; d.style.cssText = "left:" + (Math.random() * 100) + "%;width:" + w + "px;height:" + (w * (0.6 + Math.random() * 0.8)) + "px;background:" + cols[i % cols.length] + ";animation-duration:" + (2.4 + Math.random() * 2.6) + "s;animation-delay:" + (Math.random() * 1.2) + "s;--dx:" + Math.round(-80 + Math.random() * 160) + "px;--r:" + Math.round(360 + Math.random() * 720) + "deg";
    layer.appendChild(d); }
  for (let i = 0; i < 14; i++) { const d = document.createElement("b"); d.className = "msnstar"; d.textContent = "✦"; d.style.cssText = "left:" + (6 + Math.random() * 88) + "%;top:" + (6 + Math.random() * 60) + "%;font-size:" + (16 + Math.random() * 30) + "px;animation-delay:" + (Math.random() * 2.4) + "s"; layer.appendChild(d); }
}
function showMission(then, opts) {
  opts = opts || {}; const preview = !!opts.preview, still = reducedMotion();
  const got = opts.got || 0, n = got || (preview || Progress.noPoints ? E.PTS.MISSION : 0);
  const note = got ? "" : preview ? "Preview: no points awarded." : Progress.noPoints ? "Test run: no points." : "Mission bonus already collected.";
  msnAfter = then || msnAfter; msnStopShow(); msnOn = { n, got, preview, ready: false };
  const old = document.querySelector(".msn"); if (old) old.remove();
  if (typeof BGM !== "undefined" && BGM.stop) BGM.stop(80);
  const wrap = document.createElement("div"); wrap.className = "msn" + (still ? " still" : "");
  wrap.setAttribute("role", "dialog"); wrap.setAttribute("aria-labelledby", "msnhead");
  wrap.innerHTML = '<canvas class="msncv" width="' + MSN_CV.w + '" height="' + MSN_CV.h + '" role="img" aria-label="Rex rows away at sunset holding the ruby treasure and waving goodbye while Pete splashes in the water"></canvas>' +
    '<div class="msnfx" aria-hidden="true"></div><div class="msntext">' +
    '<h1 class="msnhead" id="msnhead">MISSION ACCOMPLISHED!</h1><p class="msnsub">Rex beat Pete and rows home with the ruby treasure!</p>' +
    '<div class="msnaward" id="msnaward">+' + (still ? fmtPts(n) : "0") + "</div>" + (note ? '<p class="msnnote">' + esc(note) + "</p>" : "") + '<div class="msnsay" id="msnsay"' + (still ? "" : " hidden") + ">" + esc(MSN_REX_SAYS[MSN_REX_SAYS.length - 1][2]) + "</div></div>" +
    '<div class="msnbtm"><button class="big primary msngo" data-act="msn-go" disabled>Continue ▶</button></div>';
  document.body.appendChild(wrap);
  const me = msnOn; msnPlay();
  msnScene(wrap.querySelector(".msncv"), msnRowLen(), still);
  if (!still) { opmCountUp(wrap.querySelector("#msnaward"), n); const waves = Math.max(1, Math.round(msnRowLen() / 3.3)); for (let i = 0; i < waves; i++) setTimeout(() => { if (msnOn === me) msnConfetti(wrap.querySelector(".msnfx"), me); }, i * 3300); }
  const go = wrap.querySelector(".msngo");
  setTimeout(() => { if (msnOn !== me || !go) return; me.ready = true; go.disabled = false; try { go.focus(); } catch (e) {} }, still ? 250 : MSN_GO_DELAY);
}
function msnStopShow() { cancelAnimationFrame(msnRaf); msnRaf = 0; msnStopSong(); }
function closeMission() {
  const el = document.querySelector(".msn"); if (el) el.remove();
  msnStopShow(); const after = msnAfter; msnOn = null; msnAfter = null; if (after) after();
}
// Joe 2026-12-02 t272u: Continue on Mission Accomplished goes straight into the mom ending (every path: the real duel win, the teacher preview, ?mission=1, Arcade Test).
// A preview / test plays the ending as a test: nothing saved or synced; its Proceed button calls `then` (teacher panel, Arcade Test menu...) or the map.
function previewMission(then) { showMission(() => introScreen("ending", { test: true, then }), { preview: true }); }

/* ================= overlays + full screens ================= */
/* ================= name badge (Joe t433u): who is playing, always on screen =================
   Map and shop: in the middle of the top bar. Math minute / duel: in the top bar before the level name.
   Arcade: in the dark margin above-left of the play field (never over the game or its HUD); if there is no room there it sits just under
   the field's top HUD on the left. Tap = the Who's playing card (the game pauses underneath). */
function playerBadgeName() {
  if (!Progress.cur) return "";
  if (Progress.mode === "cloud" && FFCloud.user) return (Progress.name || FFCloud.name || FFCloud.nameFromUser(FFCloud.username) || "Player").slice(0, 16);
  return "Guest";
}
const WHO_ICON = '<svg class="whoico" viewBox="0 0 10 10" aria-hidden="true"><rect x="3" y="1" width="4" height="4" fill="#ffe08a"/><rect x="1" y="6" width="8" height="3" fill="#ffe08a"/><rect x="2" y="5" width="6" height="1" fill="#ffe08a"/></svg>';
function whoBadgeEl() {
  let b = document.getElementById("whobadge");
  if (!b) { b = document.createElement("button"); b.id = "whobadge"; b.type = "button"; b.className = "whobadge"; b.dataset.act = "who-badge"; b.hidden = true; document.body.appendChild(b); }
  return b;
}
function updateWhoBadge() {
  const b = whoBadgeEl(), name = playerBadgeName();
  const scr = G.screen, cineOn = !$("#cine").hidden;
  let host = null, mode = "";
  if (name && scr === "map" && document.getElementById("mtitle")) { host = document.getElementById("mtitle"); mode = "bar"; }
  else if (name && scr === "shop" && document.querySelector(".shop .shead")) { host = document.querySelector(".shop .shead"); mode = "shop"; }
  else if (name && scr === "climb" && document.getElementById("climbscr")) { host = document.getElementById("climbscr"); mode = "arc"; }
  else if (name && !cineOn && scr === "play") { host = $("header.hud"); mode = "math"; }
  b.classList.toggle("inbar", mode === "bar" || mode === "shop" || mode === "math");
  b.classList.toggle("arc", mode === "arc");
  if (!host) { b.hidden = true; return; }
  const html = WHO_ICON + '<span class="whonm">' + esc(name) + "</span>";
  if (b.innerHTML !== html) b.innerHTML = html;
  b.setAttribute("aria-label", "Playing as " + name + ". Tap to switch player");
  if (mode === "shop") { const chips = host.querySelector(".chips"); if (b.parentNode !== host || b.nextSibling !== chips) host.insertBefore(b, chips); }
  else if (mode === "math") { const brand = host.querySelector(".brand"); if (b.parentNode !== host || b.nextSibling !== brand) host.insertBefore(b, brand); }
  else if (b.parentNode !== host) host.appendChild(b);
  b.hidden = false;
  if (mode === "arc") placeArcBadge(b);
  else { b.style.left = b.style.top = b.style.maxWidth = ""; }
}
function placeArcBadge(b) {
  const cv = document.getElementById("arcv"), scr = document.getElementById("climbscr"); if (!cv || !scr) return;
  const r = cv.getBoundingClientRect(), sr = scr.getBoundingClientRect();
  const left = r.left - sr.left, top = r.top - sr.top;
  b.style.maxWidth = "";
  if (top >= 34) {   // margin above the field
    b.style.left = Math.max(6, left) + "px"; b.style.top = Math.max(4, (top - b.offsetHeight) / 2) + "px"; b.classList.remove("inside");
  } else if (left >= 110) {   // margin left of the field
    b.style.left = "8px"; b.style.top = (top + 8) + "px"; b.style.maxWidth = (left - 16) + "px"; b.classList.remove("inside");
  } else {   // just under the field's 13px HUD strip, left side
    const k = r.height / 256;
    b.style.left = (left + 4) + "px"; b.style.top = (top + 15 * k) + "px"; b.classList.add("inside");
  }
}

/* Teacher: clear all Fact Families scores (Joe t435u). Signed-in teachers only; confirm by typing CLEAR. */
function clearAllScreen(msg, cls) {
  overlay('<div class="kick">Teacher tools</div><h2>Clear all Fact Families scores?</h2>' +
    '<p>This deletes <b>every row on the Fact Families scoreboard</b> and the matching saved progress in each student\'s Fact Families account online. It can\'t be undone.</p>' +
    '<p>It does not touch Surviving Long Division, and it does not delete any accounts. It does not reset saved games on other devices, so shared computers and iPads should also use <b>Reset all progress on this device</b>.</p>' +
    '<label class="acfield" for="clearword"><span>Type <b>CLEAR</b> to confirm</span><input id="clearword" class="acin" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" placeholder="CLEAR"></label>' +
    '<div class="acmsg ' + (cls || "") + '" id="clearmsg" role="status">' + esc(msg || "") + '</div>' +
    '<div class="btnrow"><button class="big secondary" data-act="clearall-cancel">Cancel</button><button class="big danger clearallgo" data-act="clearall-go" disabled>Clear all scores</button></div>', "clearall");
  const inp = document.getElementById("clearword"), go = document.querySelector(".clearallgo");
  inp.addEventListener("input", () => { go.disabled = inp.value.trim().toUpperCase() !== "CLEAR"; });
}
let CLEAR_BUSY = false;
async function clearAllGo() {
  const inp = document.getElementById("clearword"); if (CLEAR_BUSY || !inp || inp.value.trim().toUpperCase() !== "CLEAR") return;
  if (!(FFCloud.teacher && FFCloud.user)) return;
  CLEAR_BUSY = true; const go = document.querySelector(".clearallgo"); go.disabled = true; go.textContent = "Clearing…";
  try {
    const n = await FFCloud.clearAllScores();
    CLEAR_BUSY = false; overlay(null); teacherPanel();
    toast(n ? "Cleared " + n + " Fact Families " + (n === 1 ? "score" : "scores") : "The Fact Families scoreboard was already empty");
  } catch (e) {
    CLEAR_BUSY = false; clearAllScreen("That didn't work: " + ((e && e.code) || (e && e.message) || e), "bad");
  }
}

function overlay(html, type) {
  const root = $("#overlay-root");
  if (!html) { root.innerHTML = ""; G.overlay = null; return; }
  root.innerHTML = '<div class="overlay"><div class="card' + (type === 'arctest' ? ' card-arc' : '') + '">' + html + "</div></div>"; G.overlay = type || "card";
}
// the math-minute backdrop for the landmark Rex is at (11 = the Rowboat Duel)
function sceneStop() { const J = Progress.cur ? Progress.J : null; return J && J.stop === E.END_STOP ? E.END_STOP : Math.max(1, Math.min(E.STOPS, G.stop || 1)); }
function syncScene() { if (typeof Scenes !== "undefined") Scenes.sync(sceneStop()); }
function cine(html, type) {
  const c = $("#cine"); titleSayStop(); openingStop(); introStop();
  if (type !== "title") { attractStop(); attractIdleClear(); }
  if (!html) { c.hidden = true; c.innerHTML = ""; G.screen = "play"; syncScene(); updateWhoBadge(); return; }
  c.innerHTML = html; c.hidden = false; G.screen = type; updateWhoBadge();
  if (typeof BGM !== "undefined") BGM.stop(0);
  if (typeof IntroTheme !== "undefined") IntroTheme.stop(IntroTheme.SKIP_FADE * 1000);   // keep a short fade if Skip already started one
}
/* ================= typed speech (Joe 2026-12-02, t208u): NO voice narration anywhere in the game =================
   Every spoken line (title story, Rex and Mom in the intro and the ending, the map story strip) is typed out in a speech box,
   like an old 8-bit arcade game, with a short soft square-wave blip every 2nd letter (none for spaces), much quieter than the music.
   The old voice clips in assets/audio/ are still in the repo but nothing loads or plays them any more. */
const AUDIO_VER = "20261203a";   // cache-bust so iPad/Safari pick up the new build's theme file
const vsrc = p => p + "?v=" + AUDIO_VER;
const THEME_SRC = vsrc("assets/audio/intro-theme.mp3");   // first 27 s of Long Division main-theme.mp3 (Joe's Man vs. Math theme), 3.5 s fade-out baked in; play once, no loop
const BLIP_VOL = 0.063, BLIP_EVERY = 3, BLIP_DUR = 0.024, BLIP_ATK = 0.004,   // Joe t216u: every 3rd letter, ~30% quieter than 0.09, very short soft envelope
  BLIP_PITCH = { rex: 784, mom: 523, narr: 659, pete: 392 },   // Hz, per speaker; each blip wanders +/- up to 2 semitones
  BLIP_PUNCT = ",.!?";
const BLIPS = { n: 0, last: null, lastF: 0 };   // tests look at these
function blipTone(f, dur, g) {   // own envelope, not the regular tone(): a tiny attack and a quick, soft decay so it never clicks or drones
  const ac = audio(); if (!ac) return;
  const t = ac.currentTime, o = ac.createOscillator(), gn = ac.createGain();
  o.type = "square"; o.frequency.setValueAtTime(f, t);
  gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(Math.max(0.0001, g), t + BLIP_ATK); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(gn); gn.connect(toneOut || master); o.start(t); o.stop(t + dur + 0.02);
}
function blip(who) {   // one short soft 8-bit blip (every BLIP_EVERY-th letter that isn't a space or punctuation)
  BLIPS.n++; BLIPS.last = who || "narr";
  if (!settings.sound) return;
  const base = BLIP_PITCH[who] || BLIP_PITCH.narr, semi = Math.random() * 4 - 2;   // +/- up to 2 semitones, so it isn't one repeating drip
  const f = BLIPS.lastF = base * Math.pow(2, semi / 12);
  blipTone(f, BLIP_DUR, BLIP_VOL);
}
// letters revealed from index a up to b of text: a blip for every BLIP_EVERY-th non-space, non-punctuation letter; c = { n } keeps the count between calls. No blip on punctuation (or during the pause that follows).
function typedBlips(text, a, b, c, who) {
  for (let i = a; i < b; i++) {
    const ch = text[i]; if (!ch || ch === " " || ch === "\n" || ch === "~" || BLIP_PUNCT.indexOf(ch) >= 0) continue;
    if (++c.n % BLIP_EVERY === 0) blip(who);
  }
}
// natural pauses in every typed speech box (Joe 2026-12-02): comma ~250 ms, period/!/? ~600 ms, "..." ~900 ms; blips wait too. "vs." is not a sentence end.
const TYPE_MS = 33, TYPE_PAUSE_COMMA = 250, TYPE_PAUSE_END = 600, TYPE_PAUSE_ELLIPSIS = 900, TYPE_PAUSE_TILDE = 700;   // Joe t287u: "~" in a line = a pause (never shown)
const sayShown = (text, n) => text.slice(0, n).replace(/~/g, "");   // what a typed box shows after n characters
function typePauseMs(text, i) {
  if (i == null || i < 0 || i >= (text || "").length) return TYPE_MS;
  const ch = text[i];
  if (ch === "~") return TYPE_PAUSE_TILDE;
  if (ch === "." && text[i - 1] === "." && text[i - 2] === ".") return TYPE_PAUSE_ELLIPSIS;
  if (ch === "." && (text[i + 1] === "." || text[i - 1] === ".")) return TYPE_MS;
  if (ch === "." && /vs$/i.test(text.slice(Math.max(0, i - 2), i))) return TYPE_MS;
  if (ch === "." || ch === "!" || ch === "?") return TYPE_PAUSE_END;
  if (ch === ",") return TYPE_PAUSE_COMMA;
  return TYPE_MS;
}
/* The Man vs. Math theme under Rex's title narration (Joe 2026-12-01: moved from the Mom scene to the title screen).
   The first tap starts the theme (that tap also unlocks iPad audio); Rex's typed story starts LEAD (1.2 s) into the track.
   No voice any more, so no ducking: the theme stays at VOL the whole time, never loops, and fades when the title is left
   (the intro, the map, a Skip). Never plays in the Mom scene, the ending or the arcade.
   Copied from Long Division assets/music/main-theme.mp3; that repo is never edited. */
const IntroTheme = (() => {
  const VOL = 0.4, LEAD = 1.2, FADE = 1, SKIP_FADE = 0.4;
  let buf = null, loading = null, src = null, gain = null, playing = false, started = false, fading = false, want = false, lineT = 0, tok = 0;
  function load() {
    if (buf) return Promise.resolve(buf);
    if (loading) return loading;
    const ac = audio(); if (!ac || !window.fetch) return Promise.resolve(null);
    return (loading = fetch(THEME_SRC).then(r => r.arrayBuffer()).then(a => new Promise((res, rej) => ac.decodeAudioData(a, res, rej)))
      .then(bf => (buf = bf, bf)).catch(() => { loading = null; return null; }));
  }
  // opts.lead: seconds of theme before opts.onLine runs (Rex's typed story starts); onLine also runs right away if the theme can't play
  let pend = null, el = null;   // pend: the play() call waiting for or running the theme; el: plain <audio> fallback if the file can't be decoded
  function play(opts) {
    opts = opts || {}; const lead = opts.lead == null ? 0 : opts.lead, my = ++tok; let fired = false, begun = false;
    // onStart(true) = the track really began (right after s.start); onStart(false) = it can't play (sound off, no audio, load failed): the caller runs its clock anyway
    const begin = ok => { if (begun || my !== tok) return; begun = true; if (opts.onStart) opts.onStart(ok); };
    const line = () => { if (fired || my !== tok) return; fired = true; clearTimeout(lineT); begin(false); if (opts.onLine) opts.onLine(); };
    if (src) stop();
    killEl();
    if (!settings.sound) return line();
    started = true; want = true; fading = false;
    if (!audio()) { started = false; want = false; return line(); }
    pend = { my, opts, lead, begin, line, tries: 0 };
    load().then(bf => {
      if (my !== tok) return;
      if (!bf || !want || !settings.sound || src) { if (!bf && want && settings.sound && !src) return elPlay(pend); return line(); }
      launch(pend, bf);
    });
  }
  function launch(c, bf) {   // start the decoded theme (also used again by kick() if the first start was blocked)
    if (!c || c.my !== tok || !want || src) return;
    const ac = audio(); if (!ac) return c.line();
    // a stopped context would swallow the start (Joe t536u: no title music, but the footsteps later played): wait until it runs.
    // revive() / kick() launch it the moment it does; meanwhile the caller's clock and Rex's story don't wait more than 1.5 s
    if (ac.state !== "running" && !isOfflineAC(ac)) { if (!c.wt) c.wt = setTimeout(() => { if (!c.begun) c.line(); }, 1500); return; }
    const off = c.resumeAt != null ? c.resumeAt : (c.opts.offset ? Math.max(0, c.opts.offset()) : 0); c.resumeAt = null;   // a file that arrives late joins the track where the caller's clock already is
    if (off > bf.duration - 0.5) return;   // the track would already be over
    gain = ac.createGain(); gain.connect(master || ac.destination);
    const s = src = ac.createBufferSource(); s.buffer = bf; s.loop = false; s.connect(gain);
    s.onended = () => { if (src === s) { try { s.disconnect(); } catch (e) {} src = null; playing = false; want = false; } };
    const t = ac.currentTime, top = VOL;
    gain.gain.setValueAtTime(0.0001, t); gain.gain.linearRampToValueAtTime(top, t + 0.12);
    s.start(t, off); playing = true; c.t0 = t; c.off = off; c.begun = true; c.begin(true);
    if (c.lead > 0) lineT = setTimeout(c.line, c.lead * 1000); else c.line();
  }
  // <audio> fallback: only if the file can't be decoded for Web Audio on this device
  function elPlay(c) {
    if (!c || c.my !== tok || !want || !settings.sound) return;
    try {
      if (!el) { el = new Audio(THEME_SRC); el.preload = "auto"; el.loop = false; }
      el.volume = Math.min(1, VOL * 0.55 * 1.6);
      const p = el.play();
      const ok = () => { if (c.my !== tok || el == null) return; playing = true; c.begin(true); if (c.lead > 0) { clearTimeout(lineT); lineT = setTimeout(c.line, c.lead * 1000); } else c.line(); };
      if (p && p.then) p.then(ok, () => { c.line(); });   // blocked: the story runs without it; the next tap tries again (kick)
      else ok();
    } catch (e) { c.line(); }
  }
  function killEl() { if (el) { try { el.pause(); } catch (e) {} el = null; } }
  // called on every tap / key while the context isn't running: if the theme was meant to play but never started, start it now
  function kick() {
    if (!want || !settings.sound || !pend || pend.my !== tok) return;
    if (el) { if (el.paused && !el.ended) { try { const p = el.play(); if (p && p.catch) p.catch(() => {}); } catch (e) {} } return; }
    if (!src && buf && !fading && (!pend.opts.offset || pend.opts.offset() < buf.duration - 1)) launch(pend, buf);
    else revive();
  }
  // the context runs again: start a theme that was waiting; if the context was replaced, carry the track over at the same spot
  function revive() {
    if (!want || !settings.sound || !pend || pend.my !== tok || fading || el || !buf) return;
    const ac = AC; if (!ac || ac.state !== "running") return;
    if (src && gain && gain.context !== ac) {
      const s = src, oc = gain.context; src = null; playing = false;
      pend.resumeAt = (pend.off || 0) + Math.max(0, oc.currentTime - (pend.t0 || 0));
      try { s.onended = null; s.stop(); s.disconnect(); } catch (e) {}
    }
    if (!src) launch(pend, buf);
  }
  function fadeOut(secs) {
    if (secs == null) secs = FADE;
    want = false; tok++; clearTimeout(lineT);
    if (el) { const e2 = el; el = null; let v = e2.volume; const iv = setInterval(() => { v -= e2.volume / 8 + 0.01; if (v <= 0.02) { clearInterval(iv); try { e2.pause(); } catch (e) {} } else { try { e2.volume = Math.max(0, v); } catch (e) {} } }, Math.max(30, secs * 1000 / 10)); playing = false; fading = false; return; }
    if (!src || !gain) { playing = false; fading = false; return; }
    if (fading) return;
    fading = true;
    const ac = gain.context, t = ac.currentTime, s = src;
    let cur = VOL;
    try { cur = Math.max(0.0001, gain.gain.value); } catch (e) {}
    try { gain.gain.cancelScheduledValues(t); gain.gain.setValueAtTime(cur, t); gain.gain.linearRampToValueAtTime(0.0001, t + Math.max(0.05, secs)); } catch (e) {}
    setTimeout(() => {
      try { if (s) { s.onended = null; s.stop(); s.disconnect(); } } catch (e) {}
      if (src === s) { src = null; playing = false; fading = false; }
    }, Math.max(0.05, secs) * 1000 + 40);
  }
  function stop(ms) {
    if (ms) return fadeOut(ms / 1000);
    want = false; fading = false; playing = false; tok++; clearTimeout(lineT); killEl();
    if (src) { const s = src; src = null; try { s.onended = null; s.stop(); s.disconnect(); } catch (e) {} }
    if (gain) { try { gain.gain.cancelScheduledValues(0); gain.gain.value = 0.0001; } catch (e) {} }
  }
  function reset() { stop(); started = false; fading = false; want = false; }
  return { load, play, kick, revive, fadeOut, stop, reset, VOL, LEAD, FADE, SKIP_FADE,
    get playing() { return !!((src || el) && playing && !fading); },
    get fading() { return fading; },
    get started() { return started; },
    get active() { return !!src || !!el; },
    get usingFallback() { return !!el; },
    get loaded() { return !!buf; },
    get loop() { return false; } };
})();
// Rex's title story, typed out in a speech box over the title art. The theme starts on the tap, the typing LEAD s later.
// Tap the box (or Space / Enter) to finish the line, tap again to go on. When it has been up long enough to read, it goes on by itself.
const TITLE_SAY = "Hi, I'm Rex Ranger, and this is Man vs. Math!~~\nBefore I became a full grown explorer, I was a small boy learning my math fact families.~\nOne day, when I got home...";   // Joe's doc t287u: ~ = a pause, \n = a new line
const TITLE_TYPE_MS = TYPE_MS, TITLE_HOLD_MS = 2600;   // one letter per TYPE_MS, with punctuation pauses; then 2.6 s to finish reading
let TITLESAY = null;
function titleSayStop() { if (TITLESAY) { clearInterval(TITLESAY.timer); clearTimeout(TITLESAY.hold); TITLESAY = null; } }
function titleSayFinish() {   // tap: finish typing; in the old flow a tap once it's all there goes on right away. In the opening (T.manual) only the Continue button leaves.
  const T = TITLESAY; if (!T) return;
  if (T.n < TITLE_SAY.length) { T.n = TITLE_SAY.length; T.draw(); if (T.manual) { clearTimeout(T.timer); T.typed(); } return; }
  if (T.manual) return;
  T.go();
}
// opts.manual: no reading hold and no auto-advance; opts.onTyped() runs when the last letter is out (the opening shows its Continue button then).
// opts.noMusic: the caller already runs the theme (the opening starts it on the press and times this call itself).
function titleNarration(after, opts) {
  opts = opts || {};
  titleSayStop();
  const run = () => {
    const box = document.getElementById("tsay"), tx = document.getElementById("tsaytext");
    if (G.screen !== "title" || G.overlay || !box || !tx) { if (opts.manual && opts.onTyped) opts.onTyped(); return; }
    const T = TITLESAY = { n: 0, c: { n: 0 }, done: false, timer: 0, hold: 0, manual: !!opts.manual, isTyped: false };
    T.draw = () => { tx.textContent = sayShown(TITLE_SAY, T.n); document.getElementById("tsaynext").classList.toggle("show", !T.manual && T.n >= TITLE_SAY.length); };
    T.typed = () => { if (T.isTyped) return; T.isTyped = true; if (opts.onTyped) opts.onTyped(); };
    T.go = () => { if (T.done) return; T.done = true; titleSayStop(); box.classList.add("gone"); if (after) after(); };
    box.hidden = false; box.classList.remove("gone"); T.draw();
    const tick = () => {
      if (TITLESAY !== T) return;
      if (T.n < TITLE_SAY.length) {
        const a = T.n; T.n++; typedBlips(TITLE_SAY, a, T.n, T.c, "rex"); T.draw();
        if (T.manual && T.n >= TITLE_SAY.length) return T.typed();
        T.timer = setTimeout(tick, T.n >= TITLE_SAY.length ? TITLE_HOLD_MS : typePauseMs(TITLE_SAY, a));
      } else if (T.manual) T.typed(); else T.go();
    };
    T.timer = setTimeout(tick, TYPE_MS);
  };
  if (opts.noMusic) return run();
  IntroTheme.play({ lead: IntroTheme.LEAD, onLine: run });
}
document.addEventListener("keydown", e => {   // title story: Space / Enter finishes the typing, then goes on
  if (!TITLESAY || G.screen !== "title" || G.overlay || e.repeat) return;
  if ((e.key === " " || e.key === "Enter") && !(e.target && e.target.closest && e.target.closest("button"))) { e.preventDefault(); titleSayFinish(); }
});
const introSeen = () => !!lget(LK.intro, 0);
let titleStarted = false;
let FRESH_OPEN = true;   // Joe t227u: a new page/web-app load always plays Rex's story then the mom intro
function clearFreshOpen() { FRESH_OPEN = false; }
function afterTitleStory() {   // end of Rex's typed title story
  const fresh = FRESH_OPEN; clearFreshOpen();
  if (attractLive()) attractEnd(false);
  setTimeout(() => {
    if (G.screen !== "title" || G.overlay) return;
    if (fresh) introScreen();                 // fresh open: mom intro even if this device has seen it
    else if (!introSeen()) { if (!playerPicked && accountsOn()) return startChoice(); startGame(); }
    else attractIdleArm();
  }, 400);
}
function titlePlayLabel() {   // saved progress on this device -> "Continue · Landmark 4, level 2"
  const r = lget(LK.guest, null), j = r && r.journey && r.journey.v === 3 ? r.journey : null;
  if (!j || (j.stop === 1 && (j.level || 1) === 1 && j.phase === "math" && !r.treasure)) return "Play as Guest";
  if (j.done || j.stop > E.STOPS) return "Continue · quest complete";
  return "Continue · " + questLevelLabel(j.stop, j.level || 1);
}
function titleScreen(opts) {
  if (MSIM) msimRestore();
  opts = opts || {};
  playerPicked = false;   // Joe t433u: back on the title = the next Start asks who is playing again
  arcCleanup(); hold("menu", true); overlay(null); G.R = null; G.cur = null;
  cine('<div class="cscreen title"><div class="tbgblur" style="background-image:url(' + ASSETS.title + ')"></div><img class="hero" src="' + ASSETS.title + '" alt="Young Rex Ranger on a pirate beach, with Pirate Pete and his parrot on the Black Factor under its Jolly Roger, and a chest of rubies"><div class="tgrad"></div>' +
    (opts.skipAttract ? "" : attractVeil()) +
    '<button class="tmute" data-act="tmute" aria-label="Sound on or off">' + (settings.sound ? "🔊" : "🔇") + "</button>" +
    '<div class="tsay" id="tsay" hidden data-act="tsay"><div class="iname">REX</div><div class="itext" id="tsaytext"></div><div class="inext" id="tsaynext">▼</div></div>' +
    '<div class="tbox"><div class="tlogo"><span class="tl1">MAN <span>vs.</span></span><span class="tl2">MATH</span></div><div class="tsub">Fact Families Adventure</div>' +
    '<div class="tbtns">' + titleBtns() + '</div>' +
    '<div class="tnote">' + titleNote() + '</div></div></div>', "title");
  if (opts.skipAttract) { attractStop(); attractIdleClear(); } else attractBegin();
  if (settings.sound) { audio(); IntroTheme.load(); }   // decode the theme now so the press starts it right away (the press itself unlocks iPad audio)
}
const titleBtns = () => titleMain() + '<div class="trow"><button class="tarc tintro" data-act="intro-replay">🎬 Intro <small>watch it again</small></button></div>';
const titleNote = () => (FFCloud.enabled() && (!FFCloud.gated || FFCloud.user) ? (FFCloud.user ? "Signed in · scores save online" : FFCloud.down ? "Can't reach the scoreboard right now" : "Sign in to save your scores")   /* Joe t441u: no guest wording for students */ : "Prototype · progress saves on this device") + '<br><span style="opacity:.8;font-size:.85em">Best with sound on 🔊</span>';
// title buttons: guest-only while the cloud is off; with accounts: sign in / play as me, guest, scoreboard
function titleMain() {
  const scoreBtn = '<button class="tarc tsmall" data-act="board">🏆 Scoreboard</button>';
  if (!FFCloud.enabled()) return '<button class="tstart" data-act="guest">' + titlePlayLabel() + '</button><div class="trow tacct">' + scoreBtn + "</div>";
  const u = FFCloud.user;
  // teacher preview: guest play, teacher sign-in, and the scoreboard (guests see this device's best, or that the online board opens soon)
  if (FFCloud.gated && !u) return '<button class="tstart" data-act="guest">' + titlePlayLabel() + '</button><div class="trow tacct"><button class="tarc tsmall" data-act="signin">🔑 Teacher preview · sign in' + (FFCloud.down ? " (can't reach it · try again)" : "") + "</button>" + scoreBtn + "</div>";
  const main = u ? '<button class="tstart" data-act="play-acct">▶ Play as ' + esc(FFCloud.name || FFCloud.nameFromUser(FFCloud.username)) + "</button>"
    : '<button class="tstart" data-act="signin">' + (FFCloud.ready ? "Sign in to save your scores" : FFCloud.down ? "Can't reach the scoreboard · Try again" : "Connecting to the scoreboard…") + "</button>";
  // Joe t441u: every student signs in (no guest button). Only if the scoreboard can't be reached: "Play offline on this device" so nobody is stranded
  return main + '<div class="trow tacct">' + (u ? '<button class="tarc tsmall" data-act="signout">Sign out</button>' : FFCloud.down ? '<button class="tarc tsmall" data-act="offline-guest">Play offline on this device</button>' : "") +
    scoreBtn + "</div>";
}
function titleStart() {   // first tap on a fresh open: unlock audio, Rex tells the start of the story, then the mom intro always plays
  attractStop(); titleStarted = true; const v = document.querySelector(".tveil"); if (v) v.remove();
  audio(); IntroTheme.load();
  titleNarration(afterTitleStory);
}
/* ================= attract mode (Joe 2026-12-02): the classic arcade opening =================
   Every time the title is shown (a fresh load, back from the map, after the intro, the Title button) the full-color title art and a
   HIGH SCORES screen take turns under a blinking TAP TO START / PRESS ANY KEY. The first switch to scores is at ATTRACT_FIRST_MS (2 s);
   after that they switch every ATTRACT_MS (5 s). If there are more than 10 scores, a second page (11-20) sits between scores and the title.
   On a fresh page load the first tap or key starts the Man vs. Math theme and Rex's typed title story on the title picture (no scoreboard
   under the story, no voice). When that story ends, the mom intro always plays, even if this device has already seen it; Skip and Space/Enter still work. If the player is idle for
   ATTRACT_IDLE_MS (60 s) with no input (map, math, arcade, or the title menu — not during the intro cutscene), the silent loop returns: mid-game it covers and pauses the running game, and a key puts the player right back; idle on the title menu, a key puts the menu back immediately (no story, no intro). The theme plays only after a user gesture on a fresh-open title. */
const ATTRACT_FIRST_MS = 2000, ATTRACT_MS = 5000, ATTRACT_IDLE_MS = 60000, ATTRACT_FLASH_MS = 5000;
let ATTR = null;
const attractLive = () => { if (ATTR && !ATTR.veil.isConnected) attractStop(); return !!ATTR; };
function attractStop() {
  openingStop();
  if (!ATTR) return;
  clearTimeout(ATTR.t);
  if (ATTR.watching) { try { FFCloud.stopBoard(); } catch (e) {} }
  if (ATTR.cover && ATTR.cover.isConnected) ATTR.cover.remove();
  if (ATTR.weHeldPause) { try { hold("pause", false); } catch (e) {} }
  ATTR = null;
}
let ATTRIDLE = 0;
function attractIdleClear() { clearTimeout(ATTRIDLE); ATTRIDLE = 0; }
function attractIdleBusy() { return G.screen === "intro" || !!(INTRO && !INTRO.done) || !!document.getElementById("attractflash") || attractLive(); }
function attractIdleArm() { attractIdleClear(); if (attractIdleBusy()) return; ATTRIDLE = setTimeout(attractIdleGo, ATTRACT_IDLE_MS); }
function attractIdleGo() {   // 60 s with no input: silent attract loop (title menu, or a cover over the paused game)
  ATTRIDLE = 0;
  if (attractIdleBusy()) return;
  if (G.screen === "title") {
    titleSayStop(); const sb = document.getElementById("tsay"); if (sb) { sb.hidden = true; sb.classList.add("gone"); }
    IntroTheme.stop(IntroTheme.SKIP_FADE * 1000);
    attractBegin({ fromIdle: true }); return;
  }
  attractCover();
}
function attractIdleNudge() { if (attractIdleBusy()) { if (G.screen === "intro" || (INTRO && !INTRO.done) || document.getElementById("attractflash")) attractIdleClear(); return; } attractIdleArm(); }
const attractCoarse = () => { try { return matchMedia("(pointer: coarse)").matches; } catch (e) { return false; } };
const attractPrompt = step => (attractCoarse() ? (step ? "TAP TO PLAY" : "TAP TO START") : (step ? "PRESS ANY KEY TO PLAY" : "PRESS ANY KEY"));
function attractVeil() {
  return '<button class="tveil primary attract" data-act="tveil" data-show="title" aria-label="' + attractPrompt(0) + '">' +
    // while the veil is up the menu buttons stay out of sight; the style goes away with the veil
    '<style>.cscreen.title .tbtns, .cscreen.title .tnote { visibility:hidden; }</style>' +
    '<div class="tscores" aria-hidden="true"></div><span class="tprompt">' + attractPrompt(0) + "</span></button>";
}
function attractRank(i) { const n = i + 1, suf = (n % 100 >= 11 && n % 100 <= 13) ? "TH" : ({ 1: "ST", 2: "ND", 3: "RD" }[n % 10] || "TH"); return n + suf; }
// LEVEL WON is 0-44 = the last level actually beaten (Joe t452u). The row stores the furthest spot REACHED (journey.best: landmark n,
// level l = the level being played now or next), so won = (n-1)*4 + l - 1: a fresh LM1 L1 = 0, LM3 L2 = 9, landmark 10 done (duel L1) = 40.
// Joe t612u: the Rowboat Duel saves each level passed (stop 11, level 2-4), so 41-43 show once beaten; beating Pete (done) = 44, the final level, not one less.
function levelWon(r) {
  if (!r) return 0;
  if (r.done) return 44;
  return Math.max(0, Math.min(43, (Math.max(1, Math.min(11, r.stop | 0 || 1)) - 1) * 4 + Math.max(1, Math.min(4, r.level | 0 || 1)) - 1));
}
// Joe t638u: players who recovered the Ruby Treasure (beat Pete) get a small pixel ruby in LEVEL WON; once they have beaten a Part 2
// level, the number is that Part 2 level with a plus (+1-+44, Joe t637u). Before that they keep 44, with the ruby.
const RUBY_ICON = (() => {
  const RUBY = ["....XXXXX....", "..XXLLWRRXX..", ".XLLWLRRRRDX.", "XLLLLRRRRRRDX", "XLLRRRRRRRDDX", ".XLRRRRRRDDX.", "..XRRRRRDDX..", "...XRRRDDX...", "....XRRDX....", ".....XDX....."], RC = { X: "#6a0828", L: "#ff9ab8", W: "#ffffff", R: "#e0245e", D: "#a01040" };
  let g = ""; RUBY.forEach((row, y) => { for (let x = 0; x < row.length; x++) { const ch = row[x]; if (ch !== ".") g += '<rect x="' + x + '" y="' + y + '" width="1" height="1" fill="' + RC[ch] + '"/>'; } });
  return '<svg class="rubyic" viewBox="0 0 13 10" aria-label="Ruby Treasure" role="img" shape-rendering="crispEdges">' + g + "</svg>";
})();
const levelWonText = r => r && r.done ? ((w => w >= 1 ? "+" + w : "44")(FFCloud.boardP2Won ? FFCloud.boardP2Won(r) : 0)) : String(levelWon(r));
const levelWonLabel = r => (r && r.done ? RUBY_ICON : "") + levelWonText(r);
const rexIconCache = {};
function rexIconSrc(outfit) {
  const isReg = typeof outfit === "string" && /^r_/.test(outfit);
  const k = isReg ? (REGINALD_OUTFITS[outfit] ? outfit : "r_classic") : ((typeof REX_OUTFITS !== "undefined" && REX_OUTFITS[outfit]) ? outfit : "default");
  if (rexIconCache[k]) return rexIconCache[k];
  const cv = document.createElement("canvas"); cv.width = 28; cv.height = 40;
  const c = cv.getContext("2d"); c.imageSmoothingEnabled = false; c.scale(2, 2);
  if (isReg && typeof P2Art !== "undefined") P2Art.hero(c, "stand", 2, 3, false, { outfit: k });
  else paintRexOutfit(c, "stand", 2, 3, false, k);
  return (rexIconCache[k] = cv.toDataURL());
}
function attractRowHTML(r, i, opts) {
  opts = opts || {};
  const me = !!(opts.meId && r && r.uid === opts.meId);
  const rankI = r && r._rank ? r._rank - 1 : i;
  return '<div class="tsr' + (r ? "" : " empty") + (r && !r._you && !r.hidden && rankI < 3 ? [" top", " top2", " top3"][rankI] : "") + (me ? " me" : "") + (r && r._you ? " you" : "") + (r && r.hidden ? " hid" : "") + (r && opts.sel && r.uid === opts.sel ? " sel" : "") + '"' + (r && opts.pick && r.uid && r.uid !== "guest" ? ' data-uid="' + esc(r.uid) + '"' : "") + ">" +
    (() => { const outf = r ? ((r.outfit && FFCloud.boardOutfit ? FFCloud.boardOutfit(r.outfit) : r.outfit) || (me || r._you || r.uid === "guest" || (FFCloud.uid && r.uid === FFCloud.uid) ? activeBoardOutfit() : undefined)) : ""; const hero = typeof outf === "string" && /^r_/.test(outf) ? "reginald" : "rex"; return '<span class="rk">' + (r && r.hidden ? "HID" : attractRank(rankI)) + '</span><span class="tx">' + (r ? '<img class="trex" alt="" data-hero="' + hero + '" data-outfit="' + esc(outf || "default") + '" src="' + rexIconSrc(outf) + '">' : "") + "</span>"; })() +
    '<span class="nm">' + (r ? '<b class="nmt">' + esc(r.name) + (me ? " <em>YOU</em>" : "") + '</b><i class="ld" aria-hidden="true"></i>' : "- - -") + '</span><span class="wh">' + (r ? levelWonLabel(r) : "—") + '</span><span class="pt">' + (r ? fmtPts(r.points) : "0") + "</span></div>";
}
// the high-score rows: the online board when it is open to this device, otherwise this device's own best (or an empty table)
// o.state = the trophy board's own load state; o.teacher = keep hidden rows (marked HID, so the others keep the ranks students see) and no 20-row cap
function attractRows(o) {
  o = o || {}; const bs = o.state !== undefined ? o.state : ATTR && ATTR.boardState;
  if (FFCloud.boardVisible()) {
    let rows;
    if (o.teacher) { let n = 0; rows = boardRows().map(r => (r.hidden ? r : Object.assign({}, r, { _rank: ++n }))); }
    else rows = boardRows().filter(r => !r.hidden).slice(0, 20);
    return { rows, state: rows.length || bs === "ok" ? "ok" : bs === "off" ? "off" : "loading" };
  }
  const g = lget(LK.guest, null);
  return { rows: g && FFCloud.hasProgress(g) ? [Object.assign(FFCloud.rowOf(g, "You (guest)"), { uid: "guest" })] : [], state: "closed" };
}
const attractHasPage2 = () => attractRows().rows.length > 10;
function attractScores(page, opts) {
  opts = opts || {};
  const el = (opts.el || (ATTR && ATTR.veil && ATTR.veil.querySelector(".tscores"))); if (!el) return;
  const { rows, state } = opts.data || attractRows();
  page = Math.max(0, page | 0);
  const slice = rows.slice(page * 10, page * 10 + 10), start = page * 10;
  const sub = state === "closed" ? (rows.length ? "YOUR BEST ON THIS DEVICE" : "THE ONLINE BOARD OPENS SOON") : state === "loading" ? "LOADING THE BOARD…" : state === "off" ? "THE BOARD IS OFFLINE" : rows.length ? "" : "NO TREASURE HUNTERS YET. BE FIRST!";
  const head = "★ HIGH SCORES ★";   // both pages; the rank numbers (11TH, 12TH, …) show which page it is
  let body = "";
  const hid = rows.filter(r => r.hidden).length;   // teacher view only: hidden rows are marked HID and don't use up a rank, so the empty rows keep counting from the last visible rank
  for (let i = 0; i < 10; i++) body += attractRowHTML(slice[i], start + i - (slice[i] ? 0 : hid), opts);
  if (opts.you) body += attractRowHTML(opts.you, (opts.you._rank || 21) - 1, Object.assign({}, opts, { meId: opts.you.uid }));
  el.innerHTML = '<div class="tsh">' + head + '</div>' + (sub ? '<div class="tss">' + sub + '</div>' : "") + '<div class="tst"><span class="rk">RANK</span><span class="tx"></span><span class="nm">NAME</span><span class="wh">LEVEL WON</span><span class="pt">POINTS</span></div>' + body;
}
function attractShow(which, force) {
  if (!attractLive()) return;
  if (ATTR.step === 1 && which !== "title" && !force) which = "title";   // Joe t223u: no scoreboard under the typed story (only the opening itself forces it, for its first 2.5 s: Joe t281u)
  if (which === "scores2" && !attractHasPage2()) which = "title";
  if (which === "scores" || which === "scores2") {
    attractScores(which === "scores2" ? 1 : 0);
    if (!ATTR.watching && FFCloud.boardVisible() && FFCloud.ready) {   // the live board, only while this screen is up
      ATTR.watching = true; ATTR.boardState = "loading";
      FFCloud.watchBoard((b, err) => { if (!attractLive()) return; ATTR.boardState = err ? "off" : "ok"; if (ATTR.show === "scores" || ATTR.show === "scores2") attractScores(ATTR.show === "scores2" ? 1 : 0); });
    }
  }
  if (which !== ATTR.show && (which === "scores" || which === "scores2")) { const b = ATTR.veil.querySelector(".tscores"); if (b) b.scrollTop = 0; }   // Joe t606u: each HIGH SCORES page starts at its top row
  ATTR.veil.dataset.show = which; ATTR.show = which;
}
function attractNext(show) { return show === "title" ? "scores" : show === "scores" && attractHasPage2() ? "scores2" : "title"; }
function attractTick() {
  if (!attractLive() || ATTR.step === 1) return;   // first press: stay on the title picture while the music and Rex's story play
  attractShow(attractNext(ATTR.show));
  ATTR.t = setTimeout(attractTick, ATTRACT_MS);
}
function attractMount() {   // put the veil on the current title screen if it isn't there (idle return, or a fresh titleScreen)
  const screen = document.querySelector(".cscreen.title"); if (!screen) return null;
  let veil = screen.querySelector(".tveil.attract");
  if (!veil) {
    const g = screen.querySelector(".tgrad");
    if (g) g.insertAdjacentHTML("afterend", attractVeil()); else screen.insertAdjacentHTML("afterbegin", attractVeil());
    veil = screen.querySelector(".tveil.attract");
  }
  return veil;
}
function attractBegin(opts) {
  opts = opts || {};
  attractStop(); attractIdleClear();
  const veil = attractMount(); if (!veil) return;
  ATTR = { veil, step: 0, show: "title", t: 0, last: 0, watching: false, boardState: "", fromIdle: !!opts.fromIdle };
  ATTR.t = setTimeout(attractTick, ATTRACT_FIRST_MS);
}
// leave the loop for the normal title menu. clean = stop the music and Rex now (a second press); otherwise they have already finished.
function attractEnd(clean) {
  if (!ATTR) return;
  const veil = ATTR.veil; attractStop();
  if (clean) { titleSayStop(); const sb = document.getElementById("tsay"); if (sb) sb.classList.add("gone"); IntroTheme.stop(IntroTheme.SKIP_FADE * 1000); }
  clearFreshOpen(); titleStarted = true; veil.remove();
  const b = document.querySelector(".cscreen.title .tbtns"), n = document.querySelector(".cscreen.title .tnote");   // refresh the menu in place (the account state may have changed while the loop ran)
  if (b) b.innerHTML = titleBtns(); if (n) n.innerHTML = titleNote();
  attractIdleArm();
}
// the tap or key: fresh open — first press starts the music and Rex on the title picture, then the mom intro; idle-on-title — back to the menu at once

function attractTitleHTML() {
  // Joe t318u: the idle cover shows the same MAN vs. MATH / Fact Families Adventure title as the opening title screen.
  return '<div class="cscreen title"><div class="tbgblur" style="background-image:url(' + ASSETS.title + ')"></div><img class="hero" src="' + ASSETS.title + '" alt=""><div class="tgrad"></div>' +
    '<div class="tbox"><div class="tlogo"><span class="tl1">MAN <span>vs.</span></span><span class="tl2">MATH</span></div><div class="tsub">Fact Families Adventure</div></div>' +
    attractVeil() + "</div>";
}
// mid-game idle: cover the current screen with the silent title/scores loop; the game is paused underneath and a key/tap puts the player right back
function attractCover() {
  if (attractLive() || G.screen === "intro" || G.screen === "title" || document.getElementById("attractcover")) return;
  const under = { weHeldPause: false, arc: false };
  if (typeof holds !== "undefined" && !holds.has("pause")) { hold("pause", true); under.weHeldPause = true; }
  if (ARC && ARC.S && !ARC.S.ended && ARC.S.mode !== "win" && !ARC.S.paused) { ARC.pause(); try { BGM.pause(); } catch (e) {} under.arc = true; }
  const el = document.createElement("div");
  el.id = "attractcover"; el.className = "acover"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "High scores");
  el.innerHTML = attractTitleHTML();
  document.body.appendChild(el);
  const veil = el.querySelector(".tveil.attract");
  ATTR = { veil, step: "cover", show: "title", t: 0, last: 0, watching: false, boardState: "", cover: el, under, weHeldPause: under.weHeldPause };
  ATTR.t = setTimeout(attractTick, ATTRACT_FIRST_MS);
  const go = e => { e.preventDefault(); e.stopPropagation(); attractUncover(); };
  el.addEventListener("click", go);
  // Joe t606u: on the HIGH SCORES list a touch may be the start of a scroll, so wait for the tap (click); anywhere else the cover still leaves at touchstart
  el.addEventListener("touchstart", e => { if (attractListOf(e.target) && e.target.closest('.tveil.attract[data-show^="scores"]')) return; go(e); }, { passive: false });
}
function attractUncover() {
  if (!ATTR || !ATTR.cover) return;
  const under = ATTR.under || {}, el = ATTR.cover, weHeld = ATTR.weHeldPause;
  ATTR.cover = null; ATTR.weHeldPause = false; ATTR.under = null;
  attractStop();
  if (el && el.isConnected) el.remove();
  if (weHeld) hold("pause", false);
  if (under.arc && ARC && ARC.S && ARC.S.paused) { ARC.resume(); try { BGM.resume(); } catch (e) {} }
  attractIdleArm();
}
// after a landmark (all 4 levels) or beating Pete: the high-score table for ATTRACT_FLASH_MS, tap to skip; the player's row blinks; if they are not in the top 20 it is pinned at the bottom with YOU and their rank
function flashScores(opts) {
  opts = opts || {};
  attractIdleClear();
  return new Promise(res => {
    const meId = Progress.cur ? (Progress.mode === "guest" ? "guest" : FFCloud.uid) : null;
    const list = boardRows().filter(r => !r.hidden);
    const myIdx = meId ? list.findIndex(r => r.uid === meId) : -1, myRank = myIdx >= 0 ? myIdx + 1 : 0;
    const inTop = myRank >= 1 && myRank <= 20, page = (myRank > 10 && myRank <= 20) ? 1 : 0;
    const you = (!inTop && myIdx >= 0) ? Object.assign({}, list[myIdx], { _rank: myRank, _you: true }) : null;
    const el = document.createElement("div");
    el.id = "attractflash"; el.className = "acover aflash"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "High scores");
    el.innerHTML = attractTitleHTML();
    document.body.appendChild(el);
    const veil = el.querySelector(".tveil.attract"), box = veil && veil.querySelector(".tscores");
    if (veil) { veil.dataset.show = page ? "scores2" : "scores"; const pr = veil.querySelector(".tprompt"); if (pr) pr.textContent = attractCoarse() ? "TAP TO CONTINUE" : "PRESS ANY KEY"; }
    const savedBoard = FFCloud.board, savedVis = FFCloud.boardVisible;
    try {
      if (!FFCloud.boardVisible()) { FFCloud.boardVisible = () => true; const b = {}; list.forEach(r => { if (r.uid && r.uid !== "guest") b[r.uid] = r; }); FFCloud.board = Object.assign({}, FFCloud.board, b); }
      attractScores(page, { el: box, meId, you });
    } finally { FFCloud.boardVisible = savedVis; FFCloud.board = savedBoard; }
    let done = false;
    const close = () => { if (done) return; done = true; clearTimeout(tm); el.remove(); document.removeEventListener("keydown", onKey, true); attractIdleArm(); res(); };
    const onKey = e => { if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return; if (["Shift", "Control", "Alt", "Meta", "CapsLock", "Tab", "Fn"].includes(e.key)) return; e.preventDefault(); e.stopPropagation(); close(); };
    el.addEventListener("click", close);
    document.addEventListener("keydown", onKey, true);
    const flashTick = () => { const left = ATTR_FINGERS > 0 ? ATTRACT_FLASH_MS : ATTR_HOLD_UNTIL - Date.now(); if (left > 50) { tm = setTimeout(flashTick, ATTR_FINGERS > 0 ? 500 : left); return; } close(); };   // Joe t606u: scrolling the board holds it open
    let tm = setTimeout(flashTick, ATTRACT_FLASH_MS);
  });
}

/* ================= the opening timing (Joe 2026-12-03 t281u) =================
   After PRESS ANY KEY / TAP TO START (also the 🎬 Intro replay), everything is timed from the moment the theme really starts:
     0.0 s  the theme starts from its beginning; the HIGH SCORES board is up (even if the loop was on the title art)
     2.5 s  the board switches to the full-color title picture; the music keeps going
     5.0 s  Rex's typed story starts (music time, not tap time: if the file loads late this still means 5 s into the music)
     done   when the last letter is typed a yellow "Continue ▶" button appears; nothing auto-advances; the music keeps playing
     Continue (tap, or Space / Enter) -> the music fades out (OPEN_FADE_S) while the Rex and Mom scene starts.
   While Rex types, a tap or Space finishes the typing but never leaves; only Continue does. With sound off, or if the theme can't play, the same
   timings run on a clock. The theme is decoded when the title shows (IntroTheme.load), so the press can start it at once.
   OPENLOG keeps performance.now() marks for the QA tests: press, start (music or clock), title, narr, cont, leave. */
const OPEN_SCORES_MS = 2500, OPEN_NARR_MS = 5000, OPEN_LOAD_WAIT_MS = 1500, OPEN_FADE_S = 1;
let OPEN = null, OPENLOG = {};
function openingStop() { if (!OPEN) return; clearTimeout(OPEN.t1); clearTimeout(OPEN.t2); clearTimeout(OPEN.tw); OPEN = null; }
function openingStart(opts) {
  opts = opts || {};
  openingStop();
  const O = OPEN = { t0: 0, t1: 0, t2: 0, tw: 0, ready: false, left: false, replay: !!opts.replay, music: false };
  OPENLOG = {}; const mark = k => { OPENLOG[k] = Math.round(performance.now()); };
  mark("press");
  ATTR.step = 1; titleStarted = true;
  clearTimeout(ATTR.t); ATTR.t = 0;   // stop the silent title/scores loop
  ATTR.veil.classList.add("seq");      // the blinking prompt is hidden until the opening is over (the Continue button takes its place)
  attractShow("scores", true);         // the HIGH SCORES board from the very first moment, even if the loop was on the title art
  audio(); IntroTheme.load();
  const live = () => OPEN === O && attractLive();
  const begin = ok => {   // the theme really started (or can't): from here the clock runs
    if (O.t0 || OPEN !== O) return;
    clearTimeout(O.tw); O.t0 = performance.now(); O.music = !!ok; mark("start"); OPENLOG.music = !!ok;
    O.t1 = setTimeout(() => {   // 2.5 s: the title picture
      if (!live()) return; mark("title");
      attractShow("title");
    }, OPEN_SCORES_MS);
    O.t2 = setTimeout(() => {   // 5.0 s: Rex's story
      if (!live()) return; mark("narr");
      titleNarration(null, { manual: true, noMusic: true, onTyped: () => { if (live()) openingReady(); } });
    }, OPEN_NARR_MS);
  };
  IntroTheme.play({ onStart: ok => { if (O.t0) { if (ok) O.music = true; } else begin(ok); }, offset: () => (O.t0 ? (performance.now() - O.t0) / 1000 : 0) });
  O.tw = setTimeout(() => begin(false), OPEN_LOAD_WAIT_MS);   // the file is very slow: don't hold the picture up, run the clock without it
}
function openingReady() {   // Rex has finished typing: the Continue button
  if (!OPEN || OPEN.ready) return;
  OPEN.ready = true; OPENLOG.cont = Math.round(performance.now());
  const screen = document.querySelector(".cscreen.title"); if (!screen || screen.querySelector(".tcont")) return;
  screen.insertAdjacentHTML("beforeend", '<button class="tcont" data-act="tcont" type="button">Continue ▶</button>');
}
function openingContinue() {   // Continue: the music fades while the Rex and Mom scene starts
  const O = OPEN; if (!O || !O.ready || O.left) return;
  O.left = true; OPENLOG.leave = Math.round(performance.now());
  const fresh = FRESH_OPEN, replay = O.replay; clearFreshOpen();
  IntroTheme.fadeOut(OPEN_FADE_S);
  titleSayStop(); const sb = document.getElementById("tsay"); if (sb) sb.classList.add("gone");
  const b = document.querySelector(".tcont"); if (b) b.remove();
  if (attractLive()) attractEnd(false);
  if (G.screen !== "title" || G.overlay) return;
  if (fresh || replay) introScreen();       // the mom intro always plays on a fresh open and on the replay, even if this device has seen it
  else if (!introSeen()) { if (!playerPicked && accountsOn()) return startChoice(); startGame(); }
  else attractIdleArm();
}
/* Joe t606u: the opening-screen HIGH SCORES list scrolls on a short iPhone. A swipe that scrolls it is not a tap:
   - a press that moves more than 10 px, or that scrolls the list, never reaches the tap handlers (the veil's click, the idle cover's touchstart / click,
     the after-landmark board's click), so it doesn't start, skip or leave the board;
   - while a finger is on the list, or for ATTRACT_MS after the last touch or scroll, the loop (and the after-landmark board's own timer) waits,
     so the board doesn't change while someone is reading the lower rows. A plain tap (no move) works exactly as before. */
const ATTR_SWIPE_PX = 10;
let ATTR_TOUCH = null, ATTR_SWIPED_AT = -1e9, ATTR_HOLD_UNTIL = 0, ATTR_FINGERS = 0;
const attractListOf = t => { const b = t && t.closest && t.closest(".tveil.attract .tscores"); return b && !b.closest(".sb") ? b : null; };
function attractHold() {   // keep the HIGH SCORES board up while it is being scrolled / touched
  ATTR_HOLD_UNTIL = Date.now() + ATTRACT_MS;
  if (!attractLive() || ATTR.step === 1 || !ATTR.t) return;
  if (ATTR.show !== "scores" && ATTR.show !== "scores2") return;
  clearTimeout(ATTR.t); ATTR.t = setTimeout(attractTickHeld, ATTRACT_MS);
}
function attractTickHeld() {
  if (!attractLive()) return;
  const left = ATTR_FINGERS > 0 ? ATTRACT_MS : ATTR_HOLD_UNTIL - Date.now();
  if (left > 50 && (ATTR.show === "scores" || ATTR.show === "scores2")) { ATTR.t = setTimeout(attractTickHeld, ATTR_FINGERS > 0 ? 500 : left); return; }
  attractTick();
}
(() => {
  const opts = { capture: true, passive: true };
  document.addEventListener("pointerdown", e => {
    const b = attractListOf(e.target); if (!b) { ATTR_TOUCH = null; return; }
    ATTR_TOUCH = { id: e.pointerId, x: e.clientX, y: e.clientY, top: b.scrollTop, box: b, moved: false };
    ATTR_FINGERS++; attractHold();
  }, opts);
  document.addEventListener("pointermove", e => {
    const t = ATTR_TOUCH; if (!t || t.id !== e.pointerId) return;
    if (Math.hypot(e.clientX - t.x, e.clientY - t.y) > ATTR_SWIPE_PX) { if (!t.moved) attractHold(); t.moved = true; }
  }, opts);
  const up = e => {
    const t = ATTR_TOUCH; if (!t || t.id !== e.pointerId) return;
    ATTR_FINGERS = Math.max(0, ATTR_FINGERS - 1);
    if (t.moved || t.box.scrollTop !== t.top) { ATTR_SWIPED_AT = performance.now(); attractHold(); }
    else if (ATTR_FINGERS === 0) attractHold();
    ATTR_TOUCH = null;
  };
  document.addEventListener("pointerup", up, opts);
  document.addEventListener("pointercancel", e => { const t = ATTR_TOUCH; if (t && t.id === e.pointerId) { ATTR_FINGERS = Math.max(0, ATTR_FINGERS - 1); if (t.moved || t.box.scrollTop !== t.top) ATTR_SWIPED_AT = performance.now(); attractHold(); ATTR_TOUCH = null; } }, opts);
  document.addEventListener("scroll", e => { if (attractListOf(e.target)) attractHold(); }, opts);
  // the click (or the cover's touchstart) that ends a swipe is swallowed before any tap handler sees it
  const swiped = () => !!ATTR_TOUCH && ATTR_TOUCH.moved || performance.now() - ATTR_SWIPED_AT < 700;
  const swallow = e => { if (!attractListOf(e.target) || !swiped()) return; e.preventDefault(); e.stopPropagation(); if (e.type === "click") ATTR_SWIPED_AT = -1e9; };
  document.addEventListener("click", swallow, true);
  document.addEventListener("touchstart", swallow, { capture: true, passive: false });
})();
function attractPress() {
  if (ATTR && ATTR.cover) return attractUncover();
  if (!attractLive()) return titleStart();
  const now = Date.now(); if (now - ATTR.last < 450) return; ATTR.last = now;   // a double tap or a key's click echo is one press
  if (ATTR.fromIdle) { attractEnd(true); return; }   // Joe t227u: idle on the title menu — back to the menu, no story, no intro
  audio();
  if (ATTR.step === 0) { openingStart(); return; }   // the first press: music + scoreboard 2.5 s, title picture, Rex at 5 s, then Continue (Joe t281u)
  titleSayFinish();   // during Rex's story: finish the typing. It never goes on by itself or by a tap: only the Continue button leaves.
}
document.addEventListener("keydown", e => {   // PRESS ANY KEY (capture, so the Enter-clicks-the-primary-button rule never counts it twice)
  if (!attractLive() || e.repeat) return;
  if (ATTR.cover) { if (e.metaKey || e.ctrlKey || e.altKey || ["Shift", "Control", "Alt", "Meta", "CapsLock", "Tab", "Fn"].includes(e.key)) return; e.preventDefault(); e.stopPropagation(); attractUncover(); return; }
  if (G.screen !== "title" || G.overlay) return;
  if (e.metaKey || e.ctrlKey || e.altKey || ["Shift", "Control", "Alt", "Meta", "CapsLock", "Tab", "Fn"].includes(e.key)) return;
  e.preventDefault(); e.stopPropagation();
  if (ATTR.step === 1 && OPEN && OPEN.ready) { if (e.key === " " || e.key === "Enter") openingContinue(); return; }   // Continue is showing: Space / Enter press it, nothing else leaves
  attractPress();
}, true);
document.addEventListener("pointerdown", attractIdleNudge, true);
document.addEventListener("keydown", attractIdleNudge, true);
/* Joe t417u: after the opening (Rex's story + the mom intro) nobody has picked who is playing yet. Signed in on this device -> straight in
   as them; not signed in -> the sign-in card over the title menu, with Play as Guest beside Back. The account check may still be loading
   on a slow connection: wait up to 4 s, and if it still isn't there (or is offline) the title menu shows (Connecting… / Try again + guest). */
let playerPicked = false;   // Joe t433u: this page visit has confirmed who is playing (set by the Who's playing card / a fresh sign-in; cleared on the title)
let WHO = null;             // the open Who's playing card: { mid, returnTo, fresh }
/* Who's playing? (Joe t433u, shared computers and iPads)
   Every new start (the opening ends, or Start from the title menu) asks who is playing. A remembered player (a signed-in account kept on
   this device, maybe from Surviving Long Division, or guest progress on this device) is shown as "Play as <name>?" with
   "That's me, keep going" (one tap) and "Not you? Sign out", plus the normal Sign in and Play as Guest. Never silent. */
const accountsOn = () => FFCloud.enabled() && !FFCloud.gated;
function rememberedWho() {
  if (FFCloud.user) return { kind: "acct", name: (FFCloud.name || FFCloud.nameFromUser(FFCloud.username) || "Player").slice(0, 16) };
  return null;   // Joe t441u: no student guest play, so a guest save on this device is not offered (and not deleted)
}
async function startChoice() {
  titleStarted = true; clearFreshOpen();
  titleScreen({ skipAttract: true });
  if (!FFCloud.ready && !FFCloud.down) { try { await Promise.race([FFCloud.init(), new Promise(r => setTimeout(r, 4000))]); } catch (e) {} }
  if (G.screen !== "title" || G.overlay || playerPicked) return;   // they already tapped something on the menu
  const b = document.querySelector(".cscreen.title .tbtns"), n = document.querySelector(".cscreen.title .tnote");
  if (b) b.innerHTML = titleBtns(); if (n) n.innerHTML = titleNote();
  whoPlayingScreen();   // Joe t433u: ask every time, even for a remembered sign-in (55c63b0 went straight in as that account)
}
// mid = opened from the name badge during play (the game is paused underneath; "That's me" / Back returns to it)
async function whoPlayingScreen(o) {
  o = o || {};
  if (!o.mid && !FFCloud.ready && !FFCloud.down && accountsOn()) { try { await Promise.race([FFCloud.init(), new Promise(r => setTimeout(r, 2500))]); } catch (e) {} }
  const rem = o.switched ? null : rememberedWho(), canSign = accountsOn();
  let h = '<div class="who" id="whocard"><div class="kick">Man vs. Math</div><h2>Who\'s playing?</h2>';
  if (rem) {   // Joe t442u: only the two buttons
    h += '<p class="whoask">Play as <b class="whoname">' + esc(rem.name) + '</b>?</p><p class="whosub">This device remembers this sign-in.</p>' +
      '<button class="big primary whome" data-act="who-me">That\'s me, keep going ▶</button>' +
      '<button class="big secondary whoswitch" data-act="who-switch">Not you? Sign out</button>';
  } else {     // nobody remembered: sign in or create an account (Joe t441u/t443u: no guest)
    h += '<p class="whosub">Sign in so your scores save.</p>' +
      '<button class="big primary whosignin" data-act="who-signin">🔑 Sign in</button>' +
      (canSign && !FFCloud.down ? '<button class="big secondary whocreate" data-act="who-create">Create account</button>' : "") +
      (FFCloud.down || !canSign ? (FFCloud.down ? '<p class="whosub" style="margin-top:12px">Can\'t reach the scoreboard right now.</p>' : "") + '<button class="big secondary whooffline" data-act="offline-guest">Play offline on this device</button>' : "");
  }
  if (o.mid && !rem) h += '<div class="btnrow"><button class="big secondary whosmall" data-act="who-back">Back to the game</button></div>';
  h += "</div>";
  if (o.mid) whoPause();
  overlay(h, "who"); WHO = { mid: !!o.mid, fresh: !rem };
}
// pause whatever is running under a mid-game Who's playing card
let WHO_PAUSED = null;
function whoPause() {
  WHO_PAUSED = { arc: false, hold: false };
  if (ARC && ARC.S && !ARC.S.paused && !ARC.S.ended && ARC.S.mode !== "win") { ARC.pause(); try { BGM.pause(); } catch (e) {} WHO_PAUSED.arc = true; }
  if (!holds.has("pause") && !holds.has("menu")) { hold("pause", true); WHO_PAUSED.hold = true; }
  if (G.R) renderTimer();
}
function whoUnpause() {
  const w = WHO_PAUSED; WHO_PAUSED = null; if (!w) return;
  if (w.hold) hold("pause", false);
  if (w.arc && ARC && ARC.S && ARC.S.paused) { ARC.resume(); try { BGM.resume(); } catch (e) {} }
  if (G.R) renderTimer();
}
function whoCloseMid() { overlay(null); WHO = null; whoUnpause(); }
// "Not you? Sign out" / "Not me, switch player" and the title's Sign out: the previous student's progress and coins leave this device's view.
// A signed-in account's progress is saved to its account first (offline: kept in its own ff.acct.v1 copy), then the sign-in is ended.
// The device's guest save (ff.guest.v2) is one shared slot with no name on it, so it is cleared.
async function switchPlayer(o) {
  o = o || {};
  if (Progress.mode === "cloud" && Progress.cur) await Promise.race([Progress.sync(), new Promise(r => setTimeout(r, 3000))]);
  if (FFCloud.user) { try { await FFCloud.signOut(); } catch (e) {} }
  Progress.cur = null; Progress.mode = "guest"; Progress.db = LocalDB; Progress.name = "Guest";   // the last student's progress leaves the view (any guest save on the device is left alone: Joe t441u)
  playerPicked = false; WHO = null; WHO_PAUSED = null;
  duelStop(); arcCleanup(); ARCT = null; G.R = null; G.cur = null; hold("pause", false);
  overlay(null); titleScreen({ skipAttract: true }); titleStarted = true;
  accountScreen("in");   // Joe t442u/t443u: straight to the sign-in box (Sign in + Create account)
}
function playAsGuest() {
  playerPicked = true; WHO = null; WHO_PAUSED = null;
  if (FFCloud.user) { try { FFCloud.signOut(); } catch (e) {} }   // a remembered account must not come back as "playing" while a guest plays
  startGame();
}
const guestBtnLabel = () => { const l = titlePlayLabel(); return l === "Play as Guest" ? l : "Continue as Guest"; };
function startGame() { clearFreshOpen(); Progress.loginGuest(); noteOpMastery(); if (!introSeen()) return introScreen(); SFX.step(); mapScreen(); }
/* ================= accounts (same Long Division accounts; OFF until the ff_ rules are published: see FFCloud) ================= */
// After sign-in (or "Play as me"): load the account, save, play (Joe t441u: a guest save on the device is never folded in).
// fresh = right after typing a name + password on the Sign in card (or creating an account). A remembered sign-in (the Who's playing
// card's "That's me") is not fresh. Only a fresh sign-in may be offered the device's guest progress, and only by an explicit ask
// (scoreboard bug: a remembered Long Division sign-in used to swallow the guest save on this device and push it to ff_board).
async function afterSignIn(opts) {
  opts = opts || {};
  hold("menu", true);
  let got = null; try { got = await FFCloud.loadMine(); } catch (e) { got = null; }
  if (!got) { toast("Couldn't load your account. Try again."); return titleScreen(); }
  Progress.loginCloud(got.rec, got.name);
  playerPicked = true; WHO = null;
  titleStarted = true; overlay(null);
  noteOpMastery();
  const go = () => { Progress.sync(); if (!introSeen()) return introScreen(); SFX.step(); mapScreen(); };   // sync: skips the board row until something is earned
  // Joe t441u: guest saves on the device are left alone (not merged), so no "add the guest progress" ask any more
  if (pendingOpMastery.length) return flushOpMastery(go);
  go();
}
let GUEST_ASK_THEN = null;
function askAddGuest(then) {
  GUEST_ASK_THEN = then;
  const g = lget(LK.guest, null) || {}, pts = FFCloud.pointsOf ? FFCloud.pointsOf(g) : ((g.points && g.points.total) || 0), coins = Math.max(0, Math.floor(+g.treasure || 0));
  const bits = []; if (pts) bits.push(fmtPts(pts) + " points"); if (coins) bits.push(coins + (coins === 1 ? " coin" : " coins"));
  overlay('<div class="kick">' + esc(Progress.name || "Your account") + '</div><h2>Add the guest progress on this device?</h2>' +
    '<p>Someone played as a guest on this device' + (bits.length ? " (" + bits.join(", ") + ")" : "") + '. Add it to <b>' + esc(Progress.name || "your account") + '</b> only if it was you.</p>' +
    '<div class="btnrow"><button class="big primary" data-act="guest-add-yes">Yes, add it</button><button class="big secondary" data-act="guest-add-no">No, leave it</button></div>', "guestask");
}
function answerGuestAsk(yes) {
  const then = GUEST_ASK_THEN || (() => mapScreen()); GUEST_ASK_THEN = null; overlay(null);
  const guest = lget(LK.guest, null);
  if (yes && Progress.mode === "cloud" && Progress.cur && FFCloud.hasProgress(guest)) {
    Progress.cur = normRec(FFCloud.mergeRecs(Progress.snapshot(), guest)); Progress.cur.id = FFCloud.uid; Progress.cur.name = Progress.name;
    try { localStorage.removeItem(LK.guest); } catch (e) {}
    Progress.save(); setTimeout(() => toast("The guest progress was added to your account."), 300);
  }
  then();
}
async function signOut() {   // Joe t433u: signing out also clears the device's shared guest save, so the next kid doesn't inherit it
  if (Progress.mode === "cloud" && Progress.cur) await Promise.race([Progress.sync(), new Promise(r => setTimeout(r, 3000))]);   // offline: the device copy keeps it
  await FFCloud.signOut(); Progress.cur = null; Progress.mode = "guest"; Progress.db = LocalDB; Progress.name = "Guest";   // a guest save on the device is left alone (Joe t441u)
  playerPicked = false; overlay(null); titleScreen(); }
function accountScreen(tab) {
  tab = tab || "in"; let busy = false;
  const field = (id, label, attrs) => '<label class="acfield" for="' + id + '"><span>' + label + '</span><input id="' + id + '" class="acin" ' + attrs + "></label>";
  const nameAttrs = 'name="username" autocomplete="username" autocapitalize="words" autocorrect="off" spellcheck="false" maxlength="' + (tab === "in" ? 20 : 16) + '" placeholder="e.g. Sam T."';
  const guestHas = FFCloud.hasProgress(lget(LK.guest, null));
  overlay('<div class="kick">Man vs. Math account</div><h2>' + (tab === "in" ? (FFCloud.gated ? "Teacher sign-in (preview)" : "Sign in") : "Create account") + "</h2>" +
    '<div class="actabs" role="tablist"><button role="tab" data-act="ac-in" class="' + (tab === "in" ? "sel" : "") + '">Sign in</button>' + (FFCloud.gated ? "" : '<button role="tab" data-act="ac-up" class="' + (tab === "up" ? "sel" : "") + '">Create account</button>') + '</div>' +
    '<form id="acform" class="acform" autocomplete="on">' + field("acname", "First name and last initial", nameAttrs) +
    field("acpass", tab === "in" ? "Password" : "Make a password <small>(6+ characters)</small>", 'type="password" name="password" autocomplete="' + (tab === "in" ? "current" : "new") + '-password" maxlength="64" placeholder="' + (tab === "in" ? "Your password" : "At least 6 characters") + '"') +
    '<div class="achint">' + (tab === "in" ? "Use the same name and password as <b>Surviving Long Division</b>." : "This is the name everyone sees on the scoreboard, like <b>Sam T.</b> Write your name and password down somewhere safe. It works in Surviving Long Division too.") + "</div>" +
    '<button class="big primary" type="submit">' + (tab === "in" ? "Sign in ▶" : "Create account ▶") + "</button></form>" +
    '<div class="acmsg" id="acmsg" role="status" aria-live="polite"></div>' +
    '<div class="btnrow"><button class="big secondary" data-act="ac-close">Back</button>' + "</div>", "account");
  const say = (t, cls) => { const m = document.getElementById("acmsg"); if (m) { m.className = "acmsg " + (cls || ""); m.textContent = t; } };
  const f = document.getElementById("acform");
  f.addEventListener("submit", async e => {
    e.preventDefault(); e.stopPropagation(); if (busy) return;
    const raw = document.getElementById("acname").value || "", pw = document.getElementById("acpass").value || "";
    if (tab === "up") {
      const err = FFCloud.checkAccountName(raw); if (err) return say(err, "bad");
      if (pw.length < 6) return say("Passwords need at least 6 characters.", "bad");
    } else if (!FFCloud.accountUserCandidates(raw).length || !pw) return say("Type your first name and last initial, and your password.", "bad");
    busy = true; say(tab === "up" ? "Creating your account…" : "Signing in…", "ok"); f.querySelectorAll("input, button").forEach(x => { x.disabled = true; });
    try {
      await FFCloud.init();
      if (tab === "up") await FFCloud.signUp(raw, pw); else await FFCloud.signIn(raw, pw);
      await afterSignIn({ fresh: true });   // typed name + password: a fresh sign-in
    } catch (err) {
      busy = false; f.querySelectorAll("input, button").forEach(x => { x.disabled = false; });
      say(FFCloud.authErr(err), "bad");
    }
  });
  const n = document.getElementById("acname"); if (n && !matchMedia("(pointer: coarse)").matches) setTimeout(() => n.focus(), 50);
}

/* ================= the scoreboard (Fact Families rows only) =================
   Ranks: beat Pete first, then landmark, then arcade level, then points, then most recent. Facts mastered is shown to teachers, not ranked.
   The trophy-button board is the opening HIGH SCORES screen (see showBoard); no row highlight, no scrolling: 10 rows a page. */
const boardOn = () => FFCloud.boardVisible();
let SB = null;
function boardRows() {
  let rows = Object.values(FFCloud.board || {}).map(v => Object.assign({}, v));
  const c = Progress.cur;
  if (c && Progress.mode === "cloud" && FFCloud.uid && !(c.journey && c.journey.tp) && FFCloud.hasProgress(c)) {   // nothing earned yet: no row, even locally   // my own row straight from this device, so a fresh win shows at once
    const i = rows.findIndex(r => r.uid === FFCloud.uid), mine = Object.assign(FFCloud.rowOf(c, Progress.name), { uid: FFCloud.uid });
    if (i >= 0) rows[i] = Object.assign({}, rows[i], mine, { name: rows[i].name, points: Math.max(rows[i].points || 0, mine.points), facts: Math.max(rows[i].facts || 0, mine.facts) }); else rows.push(Object.assign(mine, { hidden: false }));
  }
  if (c && Progress.mode === "guest" && FFCloud.hasProgress(c)) rows.push(Object.assign(FFCloud.rowOf(c, "You (guest)"), { uid: "guest" }));
  return FFCloud.rankRows(rows);
}
function sbWhere(r) { return r.done ? "🏆 Beat Pete!" : r.stop >= E.END_STOP ? E.END_STOP + " · Face off" : r.stop + " · " + stopName(0, r.stop); }
// The trophy-button scoreboard is the opening HIGH SCORES screen itself (Joe 2026-12-03 t279u): the same title art, .tveil.attract veil, attractScores rows (10 per page, "- - -" padding) and yellow prompt (labelled CONTINUE ▶).
// Students see exactly what the opening loop shows. Teachers also get hidden rows (dimmed, "HID" for the rank) and tap a row to Hide / Rename / Remove it, plus Download CSV, from a slim strip fixed to the bottom edge.
// More than 10 players: the pages (11-20, …) alternate every ATTRACT_MS like the opening loop; tap the board or press ← / → to turn the page yourself.
function showBoard(o) {
  o = o || {};
  if (SB) SB.close();
  return new Promise(async res => {
    try { await FFCloud.init(); } catch (e) {}
    const teach = !!FFCloud.teacher && !!o.manage;   // Joe t445u: the teacher view (hidden rows, tools strip) only from Teacher tools > Scoreboard (manage); everywhere else the teacher sees the students' board
    const el = document.createElement("div"); el.className = "sb" + (teach ? " teach" : ""); el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "High scores");
    el.innerHTML = '<div class="cscreen title"><div class="tbgblur" style="background-image:url(' + ASSETS.title + ')"></div><img class="hero" src="' + ASSETS.title + '" alt=""><div class="tgrad"></div>' +
      '<div class="tveil attract" data-show="scores"><div class="tscores"></div>' + (o.cue ? '<div class="sbcue" role="status">' + esc(o.cue) + "</div>" : "") +
      '<span class="tprompt" role="button" tabindex="0" data-sbt="go"><span class="sbgo" style="min-width:' + attractPrompt(0).length + 'ch">CONTINUE <i>▶</i></span></span></div>' +
      '<button class="tmute" data-act="tmute" aria-label="Sound on or off">' + (settings.sound ? "🔊" : "🔇") + "</button></div>" + (teach ? '<div class="sbstrip"></div>' : "");
    const box = el.querySelector(".tscores"), strip = el.querySelector(".sbstrip");
    let state = FFCloud.ready ? "loading" : "off", page = 0, sel = null, pages = 1, last = null;
    const draw = () => {
      last = attractRows({ state, teacher: teach });
      pages = Math.max(1, Math.ceil(last.rows.length / 10)); if (page >= pages) page = 0;
      if (sel && !last.rows.some(r => r.uid === sel)) sel = null;
      attractScores(page, { el: box, data: last, sel, pick: teach });
      if (strip) {
        const r = sel && last.rows.find(x => x.uid === sel), pg = pages > 1 ? '<button data-sbt="page">PAGE ' + (page + 1) + "/" + pages + " ▶</button>" : "";
        strip.innerHTML = '<button data-sbt="csv">Download CSV</button>' + pg + (r ?
          '<span class="sbsel"><b>' + esc(r.name) + "</b>" + (r.realName && r.realName !== r.name ? " (" + esc(r.realName) + ")" : "") + (r.hidden ? " · HIDDEN" : "") + " · FACTS " + (r.facts || 0) + "/" + FFCloud.FACTS_MAX + "</span>" +
          '<button data-sbt="hide" data-uid="' + esc(r.uid) + '">' + (r.hidden ? "Show" : "Hide") + '</button><button data-sbt="rename" data-uid="' + esc(r.uid) + '">Rename</button><button data-sbt="remove" data-uid="' + esc(r.uid) + '" class="danger">Remove</button>'
          : '<span class="sbhint">Tap a row to hide, rename or remove it</span>');
      }
    };
    document.body.appendChild(el); el.dataset.drawn = "1";
    draw();
    const stop = FFCloud.ready ? FFCloud.watchBoard((b, err) => { state = err ? "off" : "ok"; if (el.isConnected) draw(); }) : () => {};
    const flip = () => { if (pages > 1) { page = (page + 1) % pages; draw(); } };
    const timer = setInterval(() => { if (!el.isConnected) return clearInterval(timer); if (!teach) flip(); }, ATTRACT_MS);   // students: like the opening loop. Teachers turn pages themselves (PAGE button, ← / →) so a row never moves while they aim at it
    const close = () => { if (!el.isConnected) return; clearInterval(timer); stop(); el.remove(); SB = null; document.removeEventListener("keydown", onKey, true); res(); };
    const onKey = e => {
      if (e.key === "Enter" || e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
      else if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && pages > 1) { e.preventDefault(); e.stopPropagation(); page = (page + (e.key === "ArrowRight" ? 1 : pages - 1)) % pages; draw(); }
    };
    document.addEventListener("keydown", onKey, true);
    el.addEventListener("click", async e => {
      const b = e.target.closest("[data-sbt]");
      if (!b) {
        const row = teach && e.target.closest(".tsr[data-uid]");
        if (row) { sel = sel === row.dataset.uid ? null : row.dataset.uid; return draw(); }
        if (!teach && e.target.closest(".tscores")) flip();
        return;
      }
      const k = b.dataset.sbt, uid = b.dataset.uid, row = uid && FFCloud.board[uid];
      if (k === "go") return close();
      if (k === "page") return flip();
      try {
        if (k === "hide" && row) await FFCloud.setMod(uid, { hidden: !row.hidden });
        if (k === "rename" && row) { const v = prompt("New scoreboard name for " + row.realName + " (empty = their own name):", row.modName || ""); if (v === null) return; const n = FFCloud.cleanNick(v); if (n && !FFCloud.okBoardName(n)) return toast("Names: 2-16 letters, numbers, spaces or a period."); await FFCloud.setMod(uid, { modName: n || null }); }
        if (k === "remove" && row) { if (!confirm("Remove " + row.realName + " from the Fact Families scoreboard and erase their Fact Families progress? (Their account and Long Division stay.)")) return; await FFCloud.removeStudent(uid); }
        if (k === "csv") {
          const lines = [["rank", "name", "account name", "level won", "landmark", "level", "beat Pete", "points", "facts mastered", "hidden"].join(",")].concat(boardRows().map((r, i) => [i + 1, r.name, r.realName || r.name, levelWonText(r), r.stop, r.level, r.done ? "yes" : "no", r.points, r.facts, r.hidden ? "yes" : "no"].map(x => '"' + String(x).replace(/"/g, '""') + '"').join(",")));
          const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" })); a.download = "fact-families-scoreboard.csv"; a.click();
        }
      } catch (err) { toast("That didn't work: " + ((err && err.code) || err)); }
    });
    SB = { el, close, draw };
  });
}
function replayIntro() {   // title narration, then the Mom scene — even if the intro was already seen
  titleStarted = true; overlay(null); G.tp = null; titleScreen();   // the title with its veil (the press on the 🎬 button is the gesture): same opening timing as a fresh open (Joe t281u)
  if (attractLive() && ATTR.step === 0) openingStart({ replay: true });
}

/* ================= arcade intro: little Rex walks home, Mom asks about school (typed text, no voices) ================= */
const INTRO_LINES = [
  { who: "mom", v: "mom1", text: "Hi Rex, how was school?" },
  { who: "rex", v: "rex1", text: "School was great, Mom.\nWe're learning our math facts.~\nOn the way home, however,~\na dirty rascal named Pirate Pete stole a map to the ruby treasure and ran off with it!~\nCan I please go chase him down and get the map back?" },
  { who: "mom", v: "mom2", text: "Only after you finish your homework." },
  { who: "rex", v: "rex2", text: "OK Mom, I'm on it!" }
];
// final ending (after the last stop of episode 5): Rex brings the ruby chest home for dinner
const ENDING_LINES = [
  { who: "mom", v: "emom1", text: "Rex, you're late for dinner." },
  { who: "rex", v: "erex1", text: "Mom, I got the ruby treasure, and I brought it home for you!" },
  { who: "mom", v: "emom2", text: "Oh Rex, you're such a good boy!\nThis ruby treasure will keep food on our table for weeks to come!\nWell done, son!" },
  { who: "rex", v: "erex2", text: "Thanks, Mom. All that homework really paid off!" }
];
const INTRO_SPR = {
  chest: ["..eehee...", ".DeeheeeD.", "DDDDYYDDDD", "DddddYdddD", "DddddddddD", "DDDDDDDDDD"],
  dinner: ["..WWWWWW..", ".WggccggW.", "WWWWWWWWWW"],
  hat: ["....cccccc....", "...cccccccc...", "...DDDDDDDD...", "cccccccccccccc", ".cc........cc."],
  // 25px tall (head 9, dress 10, legs 6) ≈ 1.4× Rex's 18px; longer torso and legs, same-size head
  mom: ["...MMMMM....", "..MMMMMMM...", ".MMMMMMMMM..", ".MMSSSSSMM..", ".MSSSSESSM..", ".MSSSSSSSM..", ".MMSSSmSSM..", "..MSSSSSM...", "....SSS.....",
    "..QQQQQQQ...", ".QQQWWWQQQ..", "SQQWWWWWQQS.", "SQQWWWWWQQS.", ".QQWWWWWQQ..", ".QQWWWWWQQ..", ".QQWWWWWQQ..", "QQQQWWWQQQQ.", "QQQQQQQQQQQ.", "QQQQQQQQQQQ.",
    "...SS..SS...", "...SS..SS...", "...SS..SS...", "...SS..SS...", "...SS..SS...", "..OOO..OOO.."],
  momTalk: ["...MMMMM....", "..MMMMMMM...", ".MMMMMMMMM..", ".MMSSSSSMM..", ".MSSSSESSM..", ".MSSSSSSSM..", ".MMSSSmmSM..", "..MSSSSSM...", "....SSS.....",
    "..QQQQQQQ...", ".QQQWWWQQQ..", "SQQWWWWWQQS.", "SQQWWWWWQQS.", ".QQWWWWWQQ..", ".QQWWWWWQQ..", ".QQWWWWWQQ..", "QQQQWWWQQQQ.", "QQQQQQQQQQQ.", "QQQQQQQQQQQ.",
    "...SS..SS...", "...SS..SS...", "...SS..SS...", "...SS..SS...", "...SS..SS...", "..OOO..OOO.."],
  cookie: [".cccc.", "cDcccc", "ccccDc", "cDcccc", ".cccc."], book: ["bbbbbbbb", "bWWWWWWb", "bWbbbbWb", "bWWWWWWb", "bbbbbbbb"]
};
const INTRO_PAL = { M: "#7a3b1e", m: "#c0392b", Q: "#d9577a", W: "#fbf6ea" };
const REX_KID_PAL = Object.assign({}, ArcadeKit.PAL, { B: "#f1c27d" });
let INTRO = null;
function introStop() { if (INTRO) { cancelAnimationFrame(INTRO.raf); INTRO.L.forEach(([t, ev, fn]) => t.removeEventListener(ev, fn)); INTRO = null; } }
// Joe 2026-12-02 t272u: the ending ends on a held THE END frame with a "Next adventure?" button (Episode II is not built: the button only
// leaves the ending, to the place the ending always went: the high-score flash, then the map). Skip / Esc jump to that frame, they no longer leave.
// opts.test (Arcade Test, teacher preview, ?mission=1): nothing is saved or synced; the button calls opts.then (default: the map).
function introScreen(kind, opts) {
  kind = kind === "ending" ? kind : "intro"; opts = opts || {};
  if (kind === "intro") clearFreshOpen();
  const END = kind === "ending", LINES = END ? ENDING_LINES : INTRO_LINES;
  arcCleanup(); hold("menu", true); overlay(null); G.R = null; G.cur = null;
  cine('<div class="cscreen intro" id="introscr"><div class="iwrap"><canvas id="introcv" width="256" height="144" aria-label="' + (END ? "Rex brings the ruby treasure home" : "Rex walks home") + '"></canvas>' +
    '<div class="ibox" id="ibox" hidden><div class="iname" id="iname"></div><div class="itext" id="itext"></div><div class="inext" id="inext">▼</div></div></div>' +
    '<button class="iskip" data-act="intro-skip">Skip ▶▶</button>' + (END ? '<button class="big primary iproceed" data-act="ending-proceed" hidden>Next adventure?</button>' : "") + '<button class="tmute imute" data-act="tmute" aria-label="Sound on or off">' + (settings.sound ? "🔊" : "🔇") + "</button>" +
    '<div class="ihint">Tap or press Space to go on</div></div>', "intro");
  audio();
  const cv = document.getElementById("introcv"), b = cv.getContext("2d"), K = ArcadeKit, W = 256, H = 144;
  const I = INTRO = { kind, phase: "street", t: 0, x: -14, face: 1, inside: false, line: -1, shown: 0, cps: 0.5, bc: { n: 0 }, wait: 0, pause: 0, done: false, raf: 0, L: [], acc: 0, last: performance.now(), door: 0, fade: 0, steps: 0 };
  const on = (t, ev, fn) => { t.addEventListener(ev, fn); I.L.push([t, ev, fn]); };
  const sp = (s, x, y, flip, pal) => K.spr(b, s, x, y, flip, pal || INTRO_PAL);
  function drawRex(x, y, walk, flip, bob, carry) {
    const st = walk ? (((I.t >> 3) & 1) ? K.SPR.walk : K.SPR.stand) : K.SPR.stand, yy = y - 16 - (bob || 0);
    sp(st, x - 5, yy, flip, REX_KID_PAL); sp(INTRO_SPR.hat, x - 7, yy - 2, flip);   // 10-year-old Rex: no beard, big hat
    if (carry) sp(INTRO_SPR.chest, x + (flip ? -9 : -1), yy + 7, false, K.PAL);   // hugging the ruby chest
  }
  function street() {
    const sky = END ? ["#2b2d6b", "#4b3b7f", "#7a4a86", "#b85a72", "#e88a5a", "#f6b25a"] : ["#7cc4f2", "#93d0f3", "#acdcf2", "#c8e6ee", "#f2e3c0", "#ffd9a0"];
    sky.forEach((c, i) => { b.fillStyle = c; b.fillRect(0, i * 17, W, 17); });
    if (END) { b.fillStyle = "#fff6c8"; b.fillRect(40, 10, 8, 8); b.fillStyle = "#2b2d6b"; b.fillRect(43, 9, 7, 7); b.fillStyle = "#fff"; [[90, 8], [130, 20], [200, 6], [236, 16], [16, 28]].forEach(([x, y]) => b.fillRect(x, y, 1, 1)); }
    else { b.fillStyle = "#fff"; [[30, 18], [120, 10], [200, 26]].forEach(([x, y]) => { b.fillRect(x, y, 22, 5); b.fillRect(x + 5, y - 3, 12, 3); }); }
    b.fillStyle = "#9cc3a4"; for (let x = 0; x < W; x += 34) b.fillRect(x, 70 + ((x / 34) % 2) * 6, 28, 34);           // houses far away
    b.fillStyle = "#7fae86"; for (let x = 12; x < W; x += 34) { b.fillRect(x, 64 + ((x / 34) % 3) * 4, 10, 40); }
    b.fillStyle = "#5c9c4a"; b.fillRect(0, 92, W, 12);                                                                     // lawn
    for (let x = 4; x < 140; x += 26) { b.fillStyle = "#3f7f37"; b.fillRect(x, 84, 14, 9); b.fillRect(x + 3, 80, 8, 4); } // bushes
    // Rex's house
    b.fillStyle = "#b8432f"; for (let i = 0; i < 22; i++) b.fillRect(150 - i * 0 + i * 2, 50 - i, 100 - i * 4, 1);       // roof
    b.fillStyle = "#e9d8b0"; b.fillRect(154, 50, 92, 54); b.fillStyle = "#d4bf90"; for (let y = 54; y < 104; y += 6) b.fillRect(154, y, 92, 1);
    b.fillStyle = "#6b4a2a"; b.fillRect(214, 71, 22, 20); b.fillStyle = "#ffe08a"; b.fillRect(216, 73, 8, 7); b.fillRect(226, 73, 8, 7); b.fillRect(216, 82, 8, 7); b.fillRect(226, 82, 8, 7);
    b.fillStyle = "#5a3418"; b.fillRect(169, 70, 18, 34);                                                                  // door ~1.3× Mom (25px)
    if (I.door > 0) { b.fillStyle = "#2a1a0e"; b.fillRect(171, 71, 14, 33); b.fillStyle = "#ffcf7a"; b.fillRect(171, 71, 14, 2); b.fillStyle = "#8a5a2b"; b.fillRect(171, 71, 4, 33); }
    else { b.fillStyle = "#8a5a2b"; b.fillRect(171, 71, 14, 33); b.fillStyle = "#f3c65a"; b.fillRect(181, 88, 2, 2); }
    b.fillStyle = "#c9b48a"; b.fillRect(166, 104, 26, 2);                                                                  // step
    b.fillStyle = "#3a3a46"; b.fillRect(140, 82, 2, 22); b.fillStyle = "#2f6fb0"; b.fillRect(136, 78, 10, 6);           // mailbox
    b.fillStyle = "#b9b4a8"; b.fillRect(0, 104, W, 10); b.fillStyle = "#9d988c"; for (let x = 0; x < W; x += 16) b.fillRect(x, 104, 1, 10);   // sidewalk
    b.fillStyle = "#44464f"; b.fillRect(0, 114, W, 30); b.fillStyle = "#f3d35a"; for (let x = 6; x < W; x += 28) b.fillRect(x, 128, 14, 2); // road
  }
  function room() {
    // Floor at y=104. Mom is 25px (≈1.4× Rex's 18px). Door ≈ 1.3× Mom, window sill at her mid-torso, table at Rex's waist.
    const fl = 104, momH = INTRO_SPR.mom.length, ceil = 56;
    b.fillStyle = "#fbf6ea"; b.fillRect(0, 0, W, ceil);
    b.fillStyle = "#e8d9bc"; b.fillRect(0, ceil - 3, W, 2);
    b.fillStyle = "#c4a070"; b.fillRect(0, ceil - 1, W, 1);
    b.fillStyle = "#f4e3c3"; b.fillRect(0, ceil, W, fl - ceil); b.fillStyle = "#ecd3a8"; for (let x = 0; x < W; x += 12) b.fillRect(x, ceil, 5, fl - ceil);
    b.fillStyle = "#b07a46"; b.fillRect(0, fl - 4, W, 4);
    // hanging lamp, visible in the talk close-up
    b.fillStyle = "#c4a070"; b.fillRect(216, ceil, 2, 6); b.fillStyle = "#f3c65a"; b.fillRect(213, ceil + 5, 8, 5); b.fillStyle = "#ffe9a0"; b.fillRect(215, ceil + 6, 4, 3);
    b.fillStyle = "#8a5a2b"; b.fillRect(0, fl, W, 40); b.fillStyle = "#74481f"; for (let y = 110; y < H; y += 8) b.fillRect(0, y, W, 1);
    // rug so the floor isn't a bare plank
    b.fillStyle = "#a44a3a"; b.fillRect(48, fl - 2, 150, 3); b.fillStyle = "#8a3a2e"; b.fillRect(50, fl - 3, 146, 1);
    const dH = Math.round(momH * 1.3), dW = 15, dX = 10, dY = fl - dH;
    b.fillStyle = "#5a3418"; b.fillRect(dX - 2, dY - 1, dW + 4, dH + 1);
    b.fillStyle = I.door > 0 ? "#ffd98a" : "#8a5a2b"; b.fillRect(dX, dY, dW, dH);
    if (I.door <= 0) { b.fillStyle = "#f3c65a"; b.fillRect(dX + dW - 3, dY + 16, 2, 2); }
    // sill at mid-torso (dress midpoint ≈ 13–14px up); window top lines up with the door
    const wW = 32, sill = fl - 13, wY = dY, wH = sill - wY, wX = 70;
    b.fillStyle = "#6b4a2a"; b.fillRect(wX, wY, wW, wH);
    b.fillStyle = END ? "#2b2d6b" : "#9fd8ff"; b.fillRect(wX + 2, wY + 2, wW - 4, wH - 4);
    b.fillStyle = "#5a3418"; b.fillRect(wX + 15, wY, 2, wH);
    b.fillStyle = END ? "#fff6c8" : "#ffffff"; if (END) b.fillRect(wX + 20, wY + 4, 5, 5); else b.fillRect(wX + 5, wY + 5, 8, 3);
    b.fillStyle = "#c0392b"; b.fillRect(wX - 5, wY - 2, 6, wH + 6); b.fillRect(wX + wW - 1, wY - 2, 6, wH + 6);
    // sideboard + pictures + plant, so the wall between the window and the table isn't empty
    b.fillStyle = "#8a5a2b"; b.fillRect(116, 88, 52, 16); b.fillStyle = "#6b4a2a"; b.fillRect(116, 88, 52, 3); b.fillStyle = "#f3c65a"; b.fillRect(120, 94, 8, 6); b.fillRect(132, 94, 8, 6);
    b.fillStyle = "#6b4a2a"; b.fillRect(120, 61, 22, 18); b.fillStyle = "#3f7f37"; b.fillRect(122, 63, 18, 14); b.fillStyle = "#f3c65a"; b.fillRect(128, 67, 7, 6);
    b.fillStyle = "#5a3418"; b.fillRect(156, 63, 16, 14); b.fillStyle = "#7aa7d4"; b.fillRect(158, 65, 12, 10);
    b.fillStyle = "#3f7f37"; b.fillRect(108, 92, 3, 12); b.fillRect(106, 90, 7, 5); b.fillRect(107, 87, 5, 4); b.fillStyle = "#9c6a3a"; b.fillRect(107, 102, 5, 2);
    const tX = 200, tW = 44, tY = fl - 8;
    b.fillStyle = "#9c6a3a"; b.fillRect(tX, tY, tW, 3); b.fillRect(tX + 4, tY + 3, 3, fl - (tY + 3)); b.fillRect(tX + tW - 7, tY + 3, 3, fl - (tY + 3));
    if (END) { sp(INTRO_SPR.dinner, tX + 4, tY - 3, false, K.PAL); sp(INTRO_SPR.dinner, tX + 24, tY - 3, false, K.PAL); b.fillStyle = "#f3c65a"; b.fillRect(tX + 20, tY - 8, 2, 8); b.fillStyle = "#ffcc55"; b.fillRect(tX + 20, tY - 11, 2, 3); }
    else { sp(INTRO_SPR.book, tX + 5, tY - 5, false, K.PAL); b.fillStyle = "#fff"; b.fillRect(tX + 18, tY - 3, 12, 3); sp(INTRO_SPR.cookie, tX + 22, tY - 5, false, K.PAL); }
  }
  // Joe t540u: on Mom's "Oh Rex, you're such a good boy!" line (emom2) she runs over and hugs Rex (arms around him, a little heart floats up),
  // then steps back to her spot on Rex's next line. Positions come from the line index + frames into the line, so Skip / tapping ahead stay correct.
  const MOM_X = 176, HUG_X = 147, momLegs = (spr, f) => f ? spr.slice(0, 19).concat(["..SS....SS..", "..SS....SS..", ".SS......SS.", ".SS......SS.", ".SS......SS.", "OOO.....OOO."]) : spr;
  function momPose() {
    if (!END || I.phase !== "talk" || I.line < 0) return { x: MOM_X, run: false, hug: false, t: 0 };
    const v = LINES[I.line] && LINES[I.line].v, lt = I.lt || 0;
    if (v === "emom2") { const p = Math.min(1, lt / 26); return { x: Math.round(MOM_X + (HUG_X - MOM_X) * p), run: p < 1, hug: p >= 1, t: lt - 26 }; }
    if (v === "erex2") { const p = Math.min(1, lt / 34); return { x: Math.round(HUG_X + (MOM_X - HUG_X) * p), run: false, hug: lt < 8, t: 999 }; }
    return { x: MOM_X, run: false, hug: false, t: 0 };
  }
  function speakerBob(who) { return I.line >= 0 && LINES[I.line] && LINES[I.line].who === who && I.shown < LINES[I.line].text.length && ((I.t >> 3) & 1) ? 1 : 0; }
  function draw() {
    if (!I.inside) { street(); if (I.phase === "street" || (I.phase === "door" && I.t < 26)) drawRex(I.x, 104, I.phase === "street", false, 0, END); }
    else {
      const close = I.phase === "talk" || I.phase === "cheer" || I.phase === "theend";   // camera cuts to a 2x close-up for the talking
      if (close) b.setTransform(2, 0, 0, 2, -200, -84);
      room(); const talkM = speakerBob("mom"), mp = momPose(), runF = mp.run ? ((I.t >> 2) & 1) : 0;
      sp(momLegs(talkM ? INTRO_SPR.momTalk : INTRO_SPR.mom, runF), mp.x, 104 - INTRO_SPR.mom.length - talkM - runF, true);
      const carry = END && (I.phase === "fadein" || I.phase === "walkin");
      if (END && !carry) sp(INTRO_SPR.chest, 122, 98, false, K.PAL);   // the ruby chest, set down on the floor
      if (I.phase !== "fadein" || I.t > 10) drawRex(I.x, 104, I.phase === "walkin", I.face < 0, (I.phase === "cheer" || I.phase === "theend") ? Math.max(0, 6 - Math.abs((I.t % 24) - 12)) : speakerBob("rex"), carry);
      if (mp.hug) {   // her arms wrap around Rex's back (drawn in front of him), and a little pink heart floats up between them
        b.fillStyle = INTRO_PAL.Q; b.fillRect(140, 94, mp.x - 140 + 2, 2); b.fillStyle = "#f1c27d"; b.fillRect(139, 94, 2, 3);
        if (mp.t >= 0 && mp.t < 150) { const hy = Math.round(78 - mp.t * 0.1), hx = 146;
          b.globalAlpha = mp.t > 110 ? Math.max(0, (150 - mp.t) / 40) : 1; b.fillStyle = "#ff5c8a";
          [".XX.XX.", "XXXXXXX", "XXXXXXX", ".XXXXX.", "..XXX..", "...X..."].forEach((row, ry) => { for (let rx = 0; rx < row.length; rx++) if (row[rx] === "X") b.fillRect(hx + rx, hy + ry, 1, 1); });
          b.fillStyle = "#ffd0de"; b.fillRect(hx + 1, hy + 1, 1, 1); b.globalAlpha = 1; } }
      b.setTransform(1, 0, 0, 1, 0, 0);
      if (END && ((I.phase === "cheer" && I.t > 30) || I.phase === "theend")) { b.font = '16px "Arcade MVM", monospace'; b.textAlign = "center"; b.fillStyle = "#3a2208"; b.fillText("THE END", 130, 34); b.fillStyle = "#ffd23f"; b.fillText("THE END", 128, 32); b.textAlign = "left"; }

    }
    if (I.fade > 0) { b.fillStyle = "rgba(0,0,0," + Math.min(1, I.fade) + ")"; b.fillRect(0, 0, W, H); }
  }
  function footstep() { tone(150 + (I.steps++ % 2) * 30, 0, 0.04, "triangle", 0.05); }
  function startLine(i) {
    I.line = i; I.shown = 0; I.wait = 0; I.pause = 0; I.bc = { n: 0 }; I.lt = 0;
    const L = LINES[i], box = document.getElementById("ibox"); if (!box) return;
    box.hidden = false; box.className = "ibox " + L.who + (L.text.split("\n").length > 3 ? " long" : ""); document.getElementById("iname").textContent = L.who.toUpperCase();
    document.getElementById("itext").textContent = ""; document.getElementById("inext").classList.remove("show");
  }
  function nextLine() {
    if (I.line + 1 < LINES.length) startLine(I.line + 1); else { I.phase = "cheer"; I.t = 0; document.getElementById("ibox").hidden = true; SFX.fanfare(); } }
  function advance() {
    if (I.done || I.phase === "theend") return;
    if (I.line < 0) { I.inside = true; I.phase = "talk"; I.x = 142; I.face = 1; I.fade = 0; I.door = 0; startLine(0); return; }   // tap during the walk: jump to the talking
    const L = LINES[I.line]; if (!L) return;
    if (I.shown < L.text.length) { I.shown = L.text.length; return; }
    nextLine();
  }
  function theEnd(skipped) {   // hold the THE END frame with the Proceed button (the only way out of it)
    if (I.done || I.phase === "theend") return;
    if (skipped) { I.inside = true; I.x = 142; I.face = 1; I.fade = 0; I.door = 0; I.line = LINES.length - 1; I.shown = 1e9; SFX.level(); }
    I.phase = "theend"; I.t = 0; I.fade = 0;
    const bx = document.getElementById("ibox"); if (bx) bx.hidden = true;
    const sk = scr0().querySelector(".iskip"), hn = scr0().querySelector(".ihint"), pb = scr0().querySelector(".iproceed");
    if (sk) sk.hidden = true; if (hn) hn.hidden = true; if (pb) { pb.hidden = false; try { pb.focus(); } catch (e) {} }
  }
  function scr0() { return document.getElementById("introscr"); }
  function finish() {
    if (END && !I.done && I.phase !== "theend" && !opts.forceLeave) return theEnd(true);   // Skip / Esc on the ending: land on THE END, then the button leaves
    if (I.done) return; I.done = true; if (kind === "intro") lset(LK.intro, 1); BGM.stop(180); IntroTheme.fadeOut(IntroTheme.SKIP_FADE); introStop();
    if (END && opts.test) { SFX.step(); const th = opts.then; return th ? th() : mapScreen(); }   // test / preview: nothing saved, nothing synced
    if (!END && !playerPicked && FFCloud.enabled() && !FFCloud.gated) return startChoice();   // Joe t417u/t433u: the first Start asks who is playing   // Joe t417u: the first Start asks sign in or guest (it used to drop everyone onto the map as a guest)
    if (!Progress.cur) Progress.loginGuest();
    if (END) { const J = Progress.J; if (J.stop === E.END_STOP && !J.done) { E.nextJourney(J); Progress.save(); } Progress.sync(); }
    SFX.step();
    if (END) return flashScores({ cue: "Quest complete! Here's where you rank." }).then(() => mapScreen());
    mapScreen();
  }
  I.finish = finish; I.advance = advance;
  function step() {
    I.t++; I.lt = (I.lt || 0) + 1;
    if (I.phase === "street") { I.x += 1.0; if ((I.t & 15) === 0) footstep(); if (I.x >= 179) { I.x = 179; I.phase = "door"; I.t = 0; } }
    else if (I.phase === "door") { if (I.t === 8) { I.door = 1; tone(220, 0, 0.18, "triangle", 0.06, 330); } if (I.t === 40) { I.door = 0; tone(140, 0, 0.08, "square", 0.05); } if (I.t > 44) I.fade = (I.t - 44) / 24; if (I.t >= 70) { I.phase = "fadein"; I.t = 0; I.inside = true; I.x = 19; I.door = 1; } }
    else if (I.phase === "fadein") { I.fade = Math.max(0, 1 - I.t / 24); if (I.t >= 26) { I.phase = "walkin"; I.t = 0; I.fade = 0; } }
    else if (I.phase === "walkin") { I.x += 1.0; if ((I.t & 15) === 0) footstep(); if (I.t === 24) { I.door = 0; tone(140, 0, 0.08, "square", 0.05); } if (I.x >= 142) { I.x = 142; I.phase = "talk"; I.t = 0; startLine(0); } }
    else if (I.phase === "talk") {
      const L = LINES[I.line];
      if (L && I.shown < L.text.length) {   // 30 letters a second, a soft blip every 2nd letter, with punctuation pauses
        if (I.pause > 0) I.pause--;
        else {
          const a = Math.floor(I.shown); I.shown = Math.min(L.text.length, I.shown + I.cps); let b = Math.floor(I.shown);
          for (let i = a; i < b; i++) { const p = typePauseMs(L.text, i); if (p > TYPE_MS) { I.shown = i + 1; b = i + 1; I.pause = Math.max(0, Math.round(p / (1000 / 60)) - 1); break; } }
          typedBlips(L.text, a, b, I.bc, L.who);
        }
      }
      else if (L) { if (++I.wait > 70 + L.text.length * 1.3) nextLine(); }   // all typed: time to read it (about 6 s for the long line), or tap to go on
    }
    else if (I.phase === "cheer") { const t0 = END ? 150 : 70; if (I.t === 30 && END) SFX.level(); if (END) { if (I.t > t0) theEnd(false); } else { if (I.t > t0) I.fade = (I.t - t0) / 24; if (I.t >= t0 + 26) finish(); } }
  }
  function frame(now) {
    if (!INTRO || INTRO !== I) return;
    I.acc += Math.min(100, now - I.last); I.last = now;
    while (I.acc >= 1000 / 60) { I.acc -= 1000 / 60; if (!document.hidden) step(); if (I.done) return; }
    draw();
    const L = LINES[I.line], tx = document.getElementById("itext");
    if (L && tx) { const n = Math.floor(I.shown); if (tx.dataset.n != n) { tx.textContent = sayShown(L.text, n); tx.dataset.n = n; } document.getElementById("inext").classList.toggle("show", n >= L.text.length); }
    I.raf = requestAnimationFrame(frame);
  }
  const scr = document.getElementById("introscr");
  on(scr, "pointerdown", e => { if (e.target.closest("button")) return; e.preventDefault(); audio(); advance(); });
  on(document, "keydown", e => {
    if (G.screen !== "intro" || G.overlay) return;
    if (e.key === " " || e.key === "Enter" || e.key === "ArrowRight") { e.preventDefault(); if (!e.repeat) advance(); }
    else if (e.key === "Escape") { e.preventDefault(); finish(); }
    if (END && I.phase === "theend" && I.t > 40 && (e.key === " " || e.key === "Enter" || e.key === "ArrowRight")) { e.preventDefault(); finish(); }   // keys can proceed too, after a beat (so a story tap can't skip THE END)
  });
  draw(); I.raf = requestAnimationFrame(frame);
}

/* ================= journey map: see map-part.js (8-bit pixel art) ================= */
// Joe 2026-12-02 (t184u): a landmark Rex has already reached can be tapped on the map. That moves Rex there (his current spot) and starts its math minute;
// lives work as in any level and he stays wherever he last played. Never further than Progress.best.
const REPLAY_PCT = 0.1;   // re-passing a level that was already paid pays 10% of its level points: 200 / 400 / 600 / 800 ("re-pass points")
const replayPts = lv => Math.floor(E.levelPoints(lv) * REPLAY_PCT);
function canMove(stop) { return !!Progress.cur && E.canMoveTo(Progress.cur.journey, stop); }
function moveToLandmark(stop) {
  if (!canMove(stop)) return false;
  E.moveTo(Progress.cur.journey, stop); Progress.save(); SFX.step(); syncFromJourney(); goStop(); return true;
}
// footsteps for Rex's walk along the map trail: one soft step every ~0.19 s for the length of the slide, then silence; only when there is a walk (ANIM 0 = none); sound/mute is honoured by tone()
const MAP_STEP_MS = 190;
function mapWalkSteps(m) {
  clearInterval(mapWalkSteps.t); if (!ANIM || !settings.sound) return;
  const t0 = performance.now(), dur = 1400 * ANIM; let n = 0;
  const step = () => { if (document.getElementById("rexm") !== m || performance.now() - t0 > dur - 60) { clearInterval(mapWalkSteps.t); return; } SFX.mapStep(n++ % 2); };
  step(); mapWalkSteps.t = setInterval(step, MAP_STEP_MS * Math.max(0.2, ANIM));
}
function mapPickerOpen(n, byKey) {
  mapPickerClose(false);
  const scr = document.querySelector(".cscreen.map"), g = document.querySelector('.mapsvg .stop[data-stop="' + n + '"]'); if (!scr || !g) return;
  if (g.classList.contains("locked")) {   // Joe t373u: a landmark not reached yet opens nothing, just a tiny shake
    g.classList.remove("nope"); void g.getBoundingClientRect(); g.classList.add("nope"); setTimeout(() => g.classList.remove("nope"), 400); return;
  }
  const best = Progress.best, first = (n - 1) * E.LEVELS + 1, last = n * E.LEVELS;
  // Joe t355u: a light popover. One line per level ("17 Floating Wreckage"), a small check / play / lock on the right.
  const IC = { done: "✓", next: "▶", locked: "🔒" };
  const rows = [1, 2, 3, 4].map(l => {
    const st = mapLvState(n, l, best), label = questLevelLabel(n, l);
    return '<button class="lvrow ' + st + '" ' + (st === "locked" ? 'disabled aria-label="' + esc(label) + ' (locked)"' : 'data-act="pick-level" data-stop="' + n + '" data-level="' + l + '" aria-label="' + esc(label) + (st === "done" ? " (completed)" : "") + '"') +
      ' title="' + esc(label) + '"><b>' + questLevelNo(n, l) + '</b><span class="lvnm">' + esc(questLevelName(n, l)) + '</span><span class="lvic">' + IC[st] + "</span></button>";
  }).join("");
  const box = document.createElement("div"); box.className = "lvpick"; box.dataset.stop = n; box.setAttribute("role", "dialog"); const rangeTxt = G.part === 2 ? mapRangeLabel(n) : first + "-" + last;   // Joe t635u: West map picker says +1-+4 ...
  box.setAttribute("aria-label", "Levels " + rangeTxt);
  box.innerHTML = '<div class="lvhead"><span>Levels ' + rangeTxt + '</span><button class="lvx" data-act="pick-close" aria-label="Close">×</button></div>' + rows + '<i class="lvtail"></i>';
  scr.appendChild(box);
  // beside the marker (right, else left), vertically centred on it and kept on screen; the little arrow points at the marker
  const cs = scr.getBoundingClientRect(), c = (g.querySelector(".scirc") || g).getBoundingClientRect();
  const cx = (c.left + c.right) / 2 - cs.left, cy = (c.top + c.bottom) / 2 - cs.top, half = (c.right - c.left) / 2, bw = box.offsetWidth, bh = box.offsetHeight, gap = 10;
  const right = cx + half + gap + bw <= cs.width - 6, left = right ? cx + half + gap : Math.max(6, cx - half - gap - bw);
  const top = Math.max(48, Math.min(cs.height - bh - 6, cy - bh / 2));
  box.style.left = left + "px"; box.style.top = top + "px"; box.classList.add(right ? "toright" : "toleft");
  box.querySelector(".lvtail").style.top = Math.max(10, Math.min(bh - 10, cy - top)) + "px";
  const f = box.querySelector(".lvrow.next:not([disabled])") || box.querySelector(".lvrow:not([disabled])");
  if (f && byKey) f.focus({ preventScroll: true });
}
// start landmark n at level l the way Replay / Go start today: a math minute first (it earns the lives), then the arcade from level l.
// Only levels already reached can be picked. Saves, coins (each coin pays once) and the 10% re-pass points work exactly as before.
function mapPickLevel(n, l) {
  const J = Progress.J; if (!Progress.cur) return false;
  E.touchBest(J);
  if (!(E.bestPos({ stop: n, level: l }) <= E.bestPos(J.best))) return false;
  if (J.stop === n && !J.done && J.phase === "arcade" && J.lives > 0) J.level = l;   // lives already earned here: straight to the arcade
  else if (J.stop === n) { if (J.done) J.carry = 0; J.done = false; J.level = l; J.phase = "math"; J.lives = 0; J.lastCarry = 0; }
  else { E.moveTo(J, n); J.level = l; }
  mapPickerClose(false); Progress.save(); SFX.step(); syncFromJourney(); goStop(); return true;
}
// the arcade HUD's own heart and coin sprites (ArcadeKit palette), as crisp inline pixel SVGs for the map's top bar
const MAP_HUD_SPR = { clock: ["..aaaaa..", ".aCCCCCa.", "aCCCECCCa", "aCCCECCCa", "aECCEEECa", "aCCCCCCCa", "aCCCCCCCa", ".aCCECCa.", "..aaaaa.."], heart: [".hh.hh.", "hhhhhhh", "hhhhhhh", ".hhhhh.", "..hhh..", "...h..."], coin: [".yyyyy.", "yyYyyyy", "yYyyyyy", "yYyyyyy", "yyyyyyy", "yyyyyoy", ".yyyyy."] };
const MAP_HUD_PAL = { h: "#ff4d6d", y: "#ffd23f", Y: "#f3c65a", o: "#c98a12", a: "#8a8fa0", C: "#fff4d6", E: "#1a1a1a" };   // clock = the arcade HUD's 9x9 clock (hud-wallet-clock patch)
function mapHudSpr(k) {
  const A = MAP_HUD_SPR[k]; let r = "";
  A.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== ".") r += '<rect x="' + x + '" y="' + y + '" width="1" height="1" fill="' + MAP_HUD_PAL[ch] + '"/>'; }));
  return '<svg class="mspr" viewBox="0 0 ' + A[0].length + " " + A.length + '" width="' + (A[0].length * 3) + '" height="' + (A.length * 3) + '" shape-rendering="crispEdges" aria-hidden="true">' + r + "</svg>";
}
function mapScreen(rexFrom) {
  if (pendingOpMastery.length && !opmOn) return flushOpMastery(() => mapScreen(rexFrom));
  if (MSIM) msimRestore();
  duelStop(); arcCleanup(); hold("menu", true); overlay(null); G.R = null; G.cur = null; clearTimeout(loseScreen.t);
  const J = Progress.J; syncFromJourney();
  // a landmark (the duel too) with no lives starts at its math minute; leftover lives stay in carry until that minute is won
  if (!J.done && J.phase === "arcade" && !(J.lives > 0)) { J.phase = "math"; Progress.save(); }
  const tabs = "", unusedTabs = EPISODES.map((ep, i) => '<span class="optab' + (i === J.op && !J.done ? " on" : "") + (i < J.op || (J.done && !ep.soon) ? " done" : "") + (ep.soon ? " soon" : "") + '">' + (i < J.op || (J.done && !ep.soon) ? "✓ " : "") + esc(ep.tab || ep.name) + (ep.soon ? " · soon" : "") + "</span>").join("");
  let info, btn;
  if (J.done) { info = "<b>Quest complete!</b> Rex brought the map and the Ruby Treasure home."; btn = '<button class="big primary" data-act="ending-replay">Watch the ending ▶</button>'; }
  else if (J.stop === E.END_STOP) { const ready = J.phase === "arcade" && J.lives > 0; info = "<b>" + esc(questLevelLabel(E.END_STOP, J.level || 1)) + "</b> · " + (ready ? J.lives + " " + (J.lives === 1 ? "life" : "lives") + " to face off" : "a math minute earns lives to face off" + (J.carry ? ' · <span class="carry">Carried over: ' + J.carry + "</span>" : ""));
    btn = ready ? '<button class="big primary" data-act="duel">Face off ▶</button>' : '<button class="big primary" data-act="stop">Math minute to face off ▶</button>'; }
  else if (J.phase === "arcade") { info = "<b>" + esc(questLevelLabel(J.stop, J.level || 1)) + "</b> · " + J.lives + " " + (J.lives === 1 ? "life" : "lives") + " waiting"; btn = '<button class="big primary" data-act="arcade">Continue to the arcade ▶</button>'; }
  else { info = "<b>" + esc(questLevelLabel(J.stop, J.level || 1)) + "</b>" + (J.carry ? ' · <span class="carry">Carried over: ' + J.carry + "</span>" : ""); btn = '<button class="big primary" data-act="stop">Go ▶</button>'; }
  const conq = "";   // Joe t359u: no "N/M conquered" counter on the map (the math screens still show facts conquered)
  const story = storyFor(J);
  if (story) info = '<div class="mstory"' + (J.stop === E.END_STOP ? "" : ' data-act="mstart" role="button" aria-label="Start landmark ' + J.stop + '"') + '><div class="msk"><span>' + esc(story.head) + (J.carry ? ' <span class="carry">Carried over: ' + J.carry + "</span>" : "") + "</span>" + '</div><p class="mst" id="mstext" aria-label="' + esc(story.text) + '"></p></div>';
  // Joe t351u: a slim one-line header like the arcade HUD (coins in the wallet · Level N: Name · points), no "Fact Families Adventure",
  // no rule/hint lines under the map; the scoreboard trophy is on the map art (mapTrophySvg in map-part.js).
  if (Progress.cur) shopOpenRows();
  const wallet = Progress.cur ? shopWallet() : 0;   // Joe t358u: the level name shows once, in the story box by Go, not in the header
  // Joe t361u: the map's top bar mirrors the arcade HUD: heart x lives and coin + wallet on the left, the 6-digit yellow score on the right (no clock, no level name)
  const lives = J.phase === "arcade" ? (J.lives || 0) : (J.carry || 0), score = String(Math.max(0, Math.floor(Progress.points || 0))).padStart(6, "0");
  cine('<div class="cscreen map"><div class="mtop mhud"><span class="mhl" aria-label="' + lives + (lives === 1 ? " life" : " lives") + '">' + mapHudSpr("heart") + "<b>x" + lives + '</b></span>' +
    '<span class="mwal" aria-label="' + wallet + ' coins in your wallet">' + mapHudSpr("coin") + "<b>" + wallet + "</b></span>" +
    '<div class="mtitle" id="mtitle" aria-hidden="true"></div><span class="mscore" aria-label="' + (Progress.noPoints ? "Teacher test: no points" : fmtPts(Progress.points) + " points") + '">' + score + "</span>" +
    '<span class="mtools"><button class="marc mhome" data-act="title" aria-label="Back to the title">⌂ Title</button></span></div>' +
    '<div class="mwrap">' + mapSvg(J.op, J.done ? E.END_STOP : J.stop, rexFrom, Progress.best.done ? E.END_STOP : Progress.best.stop, Progress.best) + '</div>' + '<div class="mbar' + (story ? " storied" : "") + '">' + (story ? info : '<div class="minfo">' + info + conq + "</div>") + btn + "</div></div>", "map");
  if (story) {
    typeStory(document.getElementById("mstext"), story.text, rexFrom ? 1500 * ANIM : 450);
    // gentle zoom toward Rex's stop
    const svg = document.querySelector(".mapsvg"), vb = svg && svg.viewBox.baseVal, rm = document.getElementById("rexm");
    if (vb && rm && vb.width) { const [x, y] = rm.dataset.to.split(",").map(Number); svg.style.transformOrigin = (x / vb.width * 100).toFixed(1) + "% " + (y / vb.height * 100).toFixed(1) + "%"; requestAnimationFrame(() => requestAnimationFrame(() => svg.classList.add("zoom"))); }
  }
  renderPts();
  const m = document.getElementById("rexm");
  if (m && rexFrom) { const [x, y] = m.dataset.to.split(","); requestAnimationFrame(() => requestAnimationFrame(() => { m.style.transition = "transform " + (1.4 * ANIM) + "s cubic-bezier(.45,.05,.3,1)"; m.style.transform = "translate(" + x + "px," + y + "px)"; mapWalkSteps(m); })); }
}
function msimPanel() {
  const S = G.msim = G.msim || { op: "add", adv: false };
  return '<div class="msimtp" style="border:3px solid #8ff0a0;border-radius:10px;padding:2px 12px 12px;margin:12px 0"><h2 style="margin-top:10px">Meter buildup test</h2>' +
    '<p style="font-size:.82rem;margin:4px 0 6px">Plays a math minute with the Facts Mastered meter set just before a stage, so your next quick answers set it off. Test run: no points, nothing saved.</p>' +
    '<div class="seg">' + E.OP_ORDER.map(op => '<button data-act="tp-msimop" data-op="' + op + '" class="' + (S.op === op ? "sel" : "") + '">' + E.OPS[op] + "<small> " + E.OP_NAMES[op] + "</small></button>").join("") + "</div>" +
    '<div class="seg" style="margin-top:8px"><button data-act="tp-msimkind" data-adv="0" class="' + (S.adv ? "" : "sel") + '">First way</button><button data-act="tp-msimkind" data-adv="1" class="' + (S.adv ? "sel" : "") + '">Advanced</button></div>' +
    '<div class="btnrow">' + MSIM_STAGES.map((st, i) => '<button class="big secondary" data-act="tp-msim" data-left="' + st.left + '">' + (i + 1) + ". " + st.label + "</button>").join("") + "</div></div>";
}
function teacherPanel() {
  const J = Progress.J; G.tp = G.tp || { op: 0, stop: Math.min(J.stop, 10), level: J.level || 1 }; G.tp.level = G.tp.level || 1;
  overlay('<div class="kick">Teacher / test tools</div><h2>Jump to a stop</h2>' +
    '<div class="seg">' + Array.from({ length: 10 }, (_, i) => '<button data-tpstop="' + (i + 1) + '" class="' + (G.tp.stop === i + 1 ? "sel" : "") + '">' + (i + 1) + "<small> " + ({ add: "+", sub: "−", mul: "×", div: "÷", mixed: "mix" })[E.opAtStop(i + 1)] + "</small></button>").join("") +
      '<button data-tpstop="' + E.END_STOP + '" class="' + (G.tp.stop === E.END_STOP ? "sel" : "") + '">' + E.END_STOP + "<small> duel</small></button></div>" +
    '<div class="seg" style="margin-top:8px">' + [1, 2, 3, 4].map(l => '<button data-tplevel="' + l + '" class="' + (G.tp.level === l ? "sel" : "") + '">Level ' + l + "</button>").join("") + "</div>" +
    '<p style="font-size:.85rem;margin:6px 0 0">' + (G.tp.stop === E.END_STOP ? "Landmark " + E.END_STOP + ": " + esc(endName(0)) + " · Mixed · a 4-level sword fight powered by unmastered facts (flat rock, fallen log, hilltop, rowboat; its math minute earns the lives), then the ending. Level picks which duel level Play arcade opens." : "Landmark " + G.tp.stop + ": " + esc(stopName(0, G.tp.stop)) + " · " + opName(E.opAtStop(G.tp.stop)) + " · " + ENGINE_INFO[ENGINE_AT_STOP[G.tp.stop - 1]].name + " level " + G.tp.level) + "</p>" +
    '<div class="btnrow"><button class="big primary" data-act="tp-jump">Jump</button><button class="big secondary" data-act="tp-arcade">Play arcade for this landmark</button><button class="big secondary" data-act="arctest">🕹️ Arcade Test</button><button class="big secondary" data-act="intro-replay">🎬 Play the intro</button><button class="big secondary" data-act="ending-replay">🎬 Play ending</button>' + (FFCloud.boardVisible() ? '<button class="big secondary" data-act="board">🏆 Scoreboard' + (FFCloud.teacher ? " (manage)" : "") + "</button>" : "") + (FFCloud.teacher && FFCloud.user ? '<button class="big secondary danger" data-act="tp-clearall">🧹 Clear all Fact Families scores</button>' : "") + '<button class="big secondary" data-act="tp-guest">👤 Play as guest on this device</button><button class="big secondary" data-act="tp-close">Close</button></div>' +
    '<p style="font-size:.82rem;margin-top:14px">Jumping keeps fact progress; lives and carry-over start at 0. A jump turns points off on this device until Reset.</p>' +
    '<div class="btnrow"><button class="big secondary" data-act="tp-explode">Explode all facts at this landmark (test review)</button></div>' +
    '<p style="font-size:.82rem;margin-top:10px">Preview the first-way celebration (+20,000 / 25,000 / 30,000 by operation, form A only; does not award points):</p>' +
    '<div class="btnrow">' + E.OP_ORDER.map(op => '<button class="big secondary" data-act="tp-opm1" data-op="' + op + '">' + E.OPS[op] + " " + E.OP_NAMES[op] + " · first way</button>").join("") + "</div>" +
    '<p style="font-size:.82rem;margin-top:10px">Preview the Advanced Facts Mastered celebration (all three ways, +35,000 / 40,000 / 45,000 by operation; does not award points):</p>' +
    '<div class="btnrow">' + E.OP_ORDER.map(op => '<button class="big secondary" data-act="tp-opm" data-op="' + op + '">' + E.OPS[op] + " " + E.OP_NAMES[op] + " · advanced</button>").join("") + "</div>" +
    '<p style="font-size:.82rem;margin-top:10px">Preview the grand finale (every fact, all four operations, all three ways: replaces the last Advanced screen, that Advanced bonus + ' + fmtPts(E.OP_ALL_BONUS) + ' once; does not award points):</p>' +
    '<div class="btnrow"><button class="big secondary" data-act="tp-opmall">★ All facts mastered · grand finale</button></div>' +
    msimPanel() +
    '<div class="btnrow"><button class="big secondary" data-act="tp-msn">🏴‍☠️ Mission Accomplished screen</button></div>' +
    '<div class="btnrow"><button class="big secondary danger" data-act="tp-reset">' + (G.tpConfirm ? "Tap again to erase ALL progress" : "Reset all progress on this device") + "</button></div>", "teacher");
}

/* ================= Rex's Outfit Shop (Joe 2026-12-03, t305u-t312u) =================
   Opened from the shop building in Port Town on the journey map. 5 collections of 10 cards (5 wide, 2 rows), Classic Explorer
   free as the first Explorer Basics card. Only coin prices are shown: no scoring talk, no "opens at", no progress bars.
   Joe t406u: locked collections show their price too (in the row header and on each closed door).
   Joe t408u: that price is also the only unlock rule: a collection opens when the wallet covers one of its outfits.
   Joe t423u-t426u: round 1 shows one row of 5 per collection (Wardrobe.SHOP). Round 2 outfits (tagged "round":2) are not sold;
   They are never shown (no names, counts or extra slots). An older save already wearing one keeps wearing it quietly.
   Buying spends coins to spend (treasure - shop.spent); points and treasure never go down. Locked collections show their name,
   a lock, their price and closed doors. */
const SHOP_OK = new WeakSet();   // shop objects already normalized (so callers holding one keep editing the live save)
const SHOP2_OK = new WeakSet();
function shopState() { const r = Progress.cur; if (!r.shop || !SHOP_OK.has(r.shop)) { r.shop = shopNorm(r.shop, r.treasure); SHOP_OK.add(r.shop); } return r.shop; }
function shopWallet() { return Math.max(0, Math.floor(Progress.cur.treasure || 0) - shopState().spent); }
function shop2State() { const r = Progress.cur; if (!r.shop2 || !SHOP2_OK.has(r.shop2)) { r.shop2 = shop2Norm(r.shop2, shopWallet()); SHOP2_OK.add(r.shop2); } return r.shop2; }
const isP2Shop = part => (part != null ? part : G.part) === 2;
const shopWardrobe = part => isP2Shop(part) ? ReginaldWardrobe : Wardrobe;
const activeShopState = part => isP2Shop(part) ? shop2State() : shopState();
function shopOpenRows(part) {   // a collection opens when coins to spend reach its price (Joe t408u), and stays open after spending
  const W = shopWardrobe(part), sh = activeShopState(part), w = shopWallet(); let ch = false;
  W.ROWS.forEach(R => { if (w >= R.price && sh.open.indexOf(R.n) < 0) { sh.open.push(R.n); ch = true; } });
  if (ch) { sh.open.sort(); Progress.save(); Progress.sync(); }   // Joe t398u: unlocked for good, saved the moment it happens
  return sh.open;
}
/* Joe t394u: the shop on the map glows once per collection: the first time a collection is open AND the wallet covers an outfit in
   it that the hero doesn't own yet. Opening the shop adds every such collection to seen (saved with the rest of the shop, local and
   cloud), which stops the glow; a seen collection never makes it glow again. Side-effect free: rows that would open are counted
   without saving. */
function shopAffordableRows(part) {
  const W = shopWardrobe(part), sh = activeShopState(part), w = shopWallet();
  return W.ROWS.filter(R => w >= R.price &&   // Joe t408u: affordable = open (or opening now), since the price is the unlock rule
    W.SHOP.some(o => o.row === R.n && sh.owned.indexOf(o.id) < 0)).map(R => R.n);   // round 1 outfits only (t426u)
}
function shopHasNew(part) { if (!Progress.cur) return false; const seen = activeShopState(part).seen; return shopAffordableRows(part).some(n => seen.indexOf(n) < 0); }
mapShopNew = () => shopHasNew();
function shopMarkSeen(part) {
  const sh = activeShopState(part), add = shopAffordableRows(part).filter(n => sh.seen.indexOf(n) < 0);
  if (add.length) { sh.seen = sh.seen.concat(add).sort(); Progress.save(); Progress.sync(); }
}
function shopOwns(id, part) { const W = shopWardrobe(part); return id === W.CLASSIC.id || activeShopState(part).owned.indexOf(id) >= 0; }
function shopBuy(id) {
  const p2 = isP2Shop(), W = shopWardrobe(), o = W.byId[id]; if (!o || !Progress.cur) return;
  if (shopOwns(id)) return shopWear(id);
  if (!W.inShop(id)) { SFX.bump(); return; }   // round 2 outfits are not for sale yet (Joe t423u)
  const sh = activeShopState(), price = W.priceOf(id);
  if (shopOpenRows().indexOf(o.row) < 0 || shopWallet() < price) { SFX.bump(); return; }
  shopState().spent += price; sh.owned.push(id); sh.wearing = id;   // shared wallet (shop.spent), separate wardrobes; new outfit goes straight on
  Progress.save(); Progress.sync(); SFX.coin(); shopRender();
}
function shopWear(id) {
  const W = shopWardrobe();
  if (!Progress.cur || !W.byId[id] || !shopOwns(id)) return;
  activeShopState().wearing = id; Progress.save(); Progress.sync(); SFX.step(); shopRender();
}
function shopScreen() {
  if (!Progress.cur) return;
  shopOpenRows(); shopMarkSeen();
  overlay(null);
  const p2 = isP2Shop();
  cine('<div class="cscreen shop' + (p2 ? " p2shop" : "") + '" id="shop" data-hero="' + (p2 ? "reginald" : "rex") + '"><div class="shead"><div class="ttl">' + (p2 ? "Reginald's Outfit Shop<small>WEST SEA OUTFITTERS</small>" : "Rex's Outfit Shop<small>PIRATE ISLAND OUTFITTERS</small>") + '</div>' +
    '<div class="chips"><div class="chip"><span class="coin"></span><b id="shopwallet">0</b><span>coins<br>to spend</span></div>' +
    '<button class="shmap" data-act="map" aria-label="Back to map">🗺️<span>Map</span></button></div></div>' +
    '<div class="sbody"><div class="mirror"><div class="stand"><canvas class="spr" id="shopmirror"></canvas><div class="shadow"></div></div>' +
    '<div class="info"><div class="lbl">' + (p2 ? "REGINALD IS WEARING" : "REX IS WEARING") + '</div><div class="now" id="shopwearing"></div></div></div><div class="rows" id="shoprows"></div></div></div>', "shop");
  shopRender();
}
function shopRender() {
  const host = document.getElementById("shoprows"); if (!host || !Progress.cur) return;
  const p2 = isP2Shop(), W = shopWardrobe(), mapOutf = p2 ? REGINALD_OUTFITS : REX_OUTFITS;
  const keep = host.scrollTop, open = shopOpenRows(), sh = activeShopState(), wallet = shopWallet();
  let h = "";
  W.ROWS.forEach(R => {
    if (open.indexOf(R.n) < 0) {
      h += '<div class="row r' + R.n + ' locked" data-row="' + R.n + '"><div class="rh"><span class="rt">ROW ' + R.n + '</span><span class="rn">' + esc(R.name) + '</span><span class="rp">🔒 <span class="coin sm"></span> ' + R.price + ' each</span></div>' +   // Joe t406u: locked collections show their price
        '<div class="items doors">' + ('<div class="door" aria-label="Locked, ' + R.price + ' coins each"><span class="q">?</span><span class="dprice">🔒 <span class="coin sm"></span> ' + R.price + '</span></div>').repeat(5) + "</div></div>";
      return;
    }
    const cards = (R.n === 1 ? [{ o: W.CLASSIC, code: "Free", price: 0 }] : []).concat(W.OUTFITS.filter(o => o.row === R.n && W.inShop(o.id)).map((o, i) => ({ o, code: R.n + "-" + (i + 1), price: R.price })));
    h += '<div class="row r' + R.n + '" data-row="' + R.n + '"><div class="rh"><span class="rt">ROW ' + R.n + '</span><span class="rn">' + esc(R.name) + '</span><span class="rp"><span class="coin sm"></span> ' + R.price + ' each</span></div><div class="items">' +
      cards.map(c => {
        const o = c.o, own = shopOwns(o.id), wear = sh.wearing === o.id || (o.id === W.CLASSIC.id && !mapOutf[sh.wearing]);
        let btn;
        if (wear) btn = '<button class="act wear" disabled>✓ Wearing</button>';
        else if (own) btn = '<button class="act own" data-act="shop-wear" data-id="' + o.id + '">Wear</button>';
        else if (wallet >= c.price) btn = '<button class="act" data-act="shop-buy" data-id="' + o.id + '">Buy <span class="coin sm"></span> ' + c.price + "</button>";
        else btn = '<button class="act need" disabled aria-label="' + c.price + ' coins"><span class="coin sm"></span> ' + c.price + "</button>";
        return '<div class="item' + (wear ? " wearing" : "") + '" data-id="' + o.id + '">' + (own && !wear && o.id !== W.CLASSIC.id ? '<span class="tag">Yours</span>' : "") + '<span class="code">' + c.code + '</span><canvas class="spr"></canvas><div class="nm">' + esc(o.name) + "</div>" + btn + "</div>";
      }).join("") + "</div></div>";
  });
  host.innerHTML = h;
  host.querySelectorAll(".item").forEach(it => W.drawCard(it.querySelector("canvas"), W.byId[it.dataset.id], 4));
  host.scrollTop = keep;
  const w = W.byId[sh.wearing] || W.CLASSIC;
  W.drawCard(document.getElementById("shopmirror"), w, 8);
  document.getElementById("shopwearing").textContent = w.name;
  document.getElementById("shopwallet").textContent = wallet;
}

/* ================= flow ================= */
function goStop() {
  const J = Progress.J; syncFromJourney(); cine(null);
  if (J.phase === "arcade") return arcadeScreen();
  roundStartCard();
}
function roundStartCard() {
  duelStop(); hold("menu", true); cine(null); G.R = null; G.cur = null; renderEq(); renderPips(); renderConq(); renderHeader(); setMsg("");
  // the landmark, the two short rule lines (MAP_RULES), the facts counter and the buttons: no title, goal line, answer-format example or fast-answer/explode explainer
  const carry = Progress.J.carry || 0;
  overlay(   // Joe t363u: the level name is in the top bar now, so no repeat here; no "Facts conquered" line
    (Progress.J.stop < (Progress.best.done ? E.END_STOP : Progress.best.stop) ? "<p class=\"replnote\">You've been here before! Now's a chance to master more facts, collect any coins you missed, and earn some bonus points...</p>" : "") +
    '<p class="pxrule">' + MAP_RULES.map(esc).join("<br>") + "</p>" +
    (carry ? '<div class="carry big-carry">Carried over: ' + carry + " " + (carry === 1 ? "life" : "lives") + "</div>" : "") +
    '<div class="btnrow"><button class="big primary" data-act="go">Go!</button><button class="big secondary" data-act="map">Map</button></div>', "start");
}
function startRound() {
  overlay(null); cine(null); hold("menu", false); hold("pause", false); hold("fx", false); hold("boom", false);
  lastClockBeat = null; mathClockTicks = 0;
  G.R = { t0: cnow(), solved: 0, strength: E.STRENGTH_START, mistakes: 0, quick: 0, conquered: 0, over: false, streak: 0, pts: { answers: 0, explode: 0, time: 0, perfect: 0 } };
  setMsg(""); renderPips(); renderConq(); renderHeader(); nextProblem();
}
function nextProblem() {
  const R = G.R; if (!R || R.over) return;
  if (R.solved >= E.PROBLEMS_PER_ROUND) return endRound(true);
  const f = E.pick(G.st, G.pool, G.rng, G.poolKey);
  G.cur = { f, pos: f.pos, t0: gnow(), entry: "", graded: false, wrongs: 0, step: f.review ? 0 : (G.st.m[f.id] || 0), fixed: null, review: !!f.review };
  renderEq(); renderPips(); renderHeader();
}
function typeDigit(d) {
  const c = G.cur; if (opmOn || !c || G.busy || (!G.R && !G.D) || (G.R && G.R.over) || G.overlay) return;
  if (c.entry.length >= 3) return;
  c.entry = c.entry + d; SFX.key(); renderEq();
  // auto-check: right the moment it matches; full-length but wrong = a mistake (entry cleared)
  if (E.autoCheck(c.entry, E.answerOf(c.f, c.pos)) !== "wait") submit();
}
function backspace() { const c = G.cur; if (!c || G.busy || G.overlay) return; c.entry = c.entry.slice(0, -1); renderEq(); }
function submit() {
  if (G.D) return duelSubmit();
  const c = G.cur, R = G.R; if (!c || !R || R.over || G.busy || G.overlay || c.entry === "") return;
  const v = +c.entry, secs = (gnow() - c.t0) / 1000, ok = E.check(c.f, c.pos, v);
  G.lastSecs = secs;
  if (!ok) {
    // wrong: costs strength, counts as a miss for mastery (once per appearance), same problem stays up
    R.mistakes++; R.strength = Math.max(0, R.strength - E.STRENGTH_PER_MISTAKE); R.streak = 0; c.wrongs++;
    if (!c.graded) { c.graded = true; c.result = E.grade(G.st, c.f.id, false, secs, G.rng); Progress.save(); c.step = c.result.step; }
    c.entry = ""; SFX.buzz(); haptic([30, 40, 30]); flashPlaque("no"); setMsg(c.wrongs > 1 ? "Not yet — keep trying!" : "Not quite — try again!", "bad");
    renderEq(); renderHeader(true);
    if (R.strength <= E.STRENGTH_LOSE_AT) endRound(false, "strength");
    return;
  }
  R.solved++; R.streak++;
  const firstTry = !c.graded;
  let g = c.graded ? { kind: "retry" } : E.grade(G.st, c.f.id, true, secs, G.rng);
  c.graded = true; c.result = g; Progress.save();
  const lastPerfect = R.solved >= E.PROBLEMS_PER_ROUND && R.mistakes === 0;   // Joe t400u: the last answer of a perfect minute adds its points quietly (no "+50"), so the one announcement stands alone
  R.pts.answers += Progress.earn(E.answerPoints(true, firstTry, secs), null, lastPerfect ? false : "#plaque");
  if (g.exploded) R.pts.explode += Progress.earn(E.PTS.EXPLODE, null, lastPerfect ? false : "#plaque", "explode");
  if (g.exploded) noteOpMastery();   // points now; the celebration plays at once (instantOpm below), or at the end of the round if it can't
  if (g.kind === "quick") R.quick++;
  // show the new mastery color on THIS problem so the kid sees it level up (white → yellow-orange → red-orange)
  if (!g.review && (g.kind === "quick" || g.kind === "slow")) c.step = Math.min(2, g.step);
  c.fixed = c.entry; c.entry = ""; renderEq(); renderPips();
  if (g.kind === "quick" && !g.review) { $("#eq").classList.add("levelup"); flashPlaque(g.exploded || g.step >= 2 ? "up2" : "up1"); }
  if (g.exploded) {
    R.conquered++; SFX.boom(); haptic([20, 30, 60]); setMsg("💥 Conquered!", "quick"); renderConq();
    G.busy = true; hold("fx", true); hold("boom", true);   // Joe t604u: the math minute freezes from the conquering answer until the next problem
    instantOpm();   // Joe t557u: the celebration plays right now; the burst and the next problem wait for it (afterInstantOpm)
    const go = () => explode(() => afterInstantOpm(() => { G.busy = false; hold("fx", false); hold("boom", false); nextProblem(); }));
    if (ANIM) setTimeout(() => afterInstantOpm(go), 280); else go();   // a beat of red-orange, then the burst
    return;
  }
  const msgs = { quick: g.review ? "⚡ Still got it!" : g.step === 1 ? "⚡ On your way." : "⚡⚡ Almost mastered!", ok: g.review ? "✓ Still got it" : "✓ Correct",
    slow: g.review ? "✓ Still got it (a bit slow)" : "✓ Correct — but a bit slow, it'll come back more", retry: "✓ Got it! This one will come back." };
  setMsg(msgs[g.kind], g.kind === "quick" ? "quick" : "good"); renderConq();
  if (g.kind === "quick") SFX.quick(R.streak); else SFX.tick(R.streak);
  if (!(g.kind === "quick" && !g.review)) flashPlaque("ok");
  haptic(12);
  G.busy = true; hold("fx", true);
  const holdMs = ANIM ? (R.solved >= E.PROBLEMS_PER_ROUND ? 300 : g.kind === "quick" && !g.review ? 750 : 400) : 0;   // the last answer: a short beat of green, then straight to the result
  setTimeout(() => afterInstantOpm(() => { G.busy = false; hold("fx", false); nextProblem(); }), holdMs);
}
function endRound(win, reason) {
  const R = G.R; if (!R || R.over) return;
  lastClockBeat = null;
  R.leftAtEnd = win ? Math.max(0, E.ROUND_SECS - (cnow() - R.t0) / 1000) : (reason === "time" ? 0 : timeLeft());
  R.over = true; R.win = win; G.busy = false; hold("fx", false); hold("boom", false);
  const earned = E.livesFor(win, R.leftAtEnd, R.strength); R.lives = earned;
  G.st.rounds = (G.st.rounds || 0) + 1; if (win) G.st.wins = (G.st.wins || 0) + 1;
  const s = Progress.stopStats(G.op, G.stop); s.rounds++; if (win) s.wins++; else s.losses++;
  if (win) {
    const b = E.roundBonus(true, R.mistakes, R.leftAtEnd);
    // Joe t400u: a perfect minute gets ONE announcement (PERFECT MATH! with the coin +1 and +1,000), so no separate pops for the perfect
    // bonus or the time bonus there; the score holds them back and ticks up once, together with the wallet, when the coin lands
    if (b.perfect) G.ptsLag = b.time + b.perfect;
    R.pts.time = Progress.earn(b.time, null, b.perfect ? false : "#h-pts", "time bonus");
    if (b.perfect) { R.pts.perfect = Progress.earn(b.perfect, null, false); G.ptsLag = R.pts.time + R.pts.perfect; }
    // Joe t393u: every perfect math minute (no mistakes) finds +1 coin: wallet and lifetime coins found (treasure), every time.
    // No extra points (the perfect bonus already pays 1,000). Test / teacher jumps bank nothing, same as points.
    R.perfectCoin = !!b.perfect;
    if (b.perfect && !Progress.noPoints) { Progress.addTreasure(1); G.coinLag = 1; }
    R.carry = Progress.J.carry || 0;
    E.mathPassed(Progress.J, earned);
  }
  Progress.save(); Progress.sync(); renderHeader();
  const next = () => afterSafe(() => { if (win) winCard(earned); else loseScreen(reason); });
  if (win && R.perfectCoin) perfectCoinFx(() => { G.coinLag = 0; G.ptsLag = 0; renderHud(); renderPts(); if (G.R === R) next(); });
  else next();
}
function livesHtml(l, carry) {   // earned lives plus leftover lives carried from the last landmark
  carry = carry || 0;
  const earned = l.total, total = earned + carry;
  return '<div class="lives"><div><span>Base lives</span><span>' + l.base + '</span></div>' +
    "<div><span>Time bonus<small>" + Math.floor(G.R.leftAtEnd) + " s left · 1 per " + E.SECS_PER_LIFE + " s</small></span><span>+" + l.time + "</span></div>" +
    "<div><span>Perfect bonus<small>No mistakes</small></span><span>+" + l.strength + "</span></div>" +   // Joe 2026-12-02: the line under Perfect bonus reads "No mistakes"
    (carry ? '<div class="carry"><span>Carried over<small>left over from earlier</small></span><span>+' + carry + "</span></div>" : "") +
    '<div class="tot"><span>Total lives' + (carry ? "<small>" + carry + " carried + " + earned + " earned</small>" : "") + "</span><span>" + total + "</span></div></div>";
}
function winCard(l) {
  hold("menu", true); SFX.win(); confetti(innerWidth / 2, innerHeight / 3, 60);
  const R = G.R;
  overlay("<h1>Math minute passed!</h1>" +   // Joe t363u: no level-name repeat (it's in the top bar) and no overall "Facts conquered" line
    '<div class="stats"><span><b>' + R.solved + "/" + E.PROBLEMS_PER_ROUND + "</b>solved</span><span><b>" + R.quick + "</b>quick</span><span><b>" + R.conquered + "</b>💥 conquered</span><span><b>" + R.mistakes + "</b>mistakes</span><span><b>" + (t => t.got + "/" + t.tot)(mastTotals()) + "</b>facts mastered</span></div>" +
    livesHtml(l, R.carry) +   // Joe t384u: no points box on the win card (points still count in the HUD score)
    '<div class="btnrow"><button class="big secondary" data-act="map">Map</button><button class="big primary" data-act="arcade">To ' + esc(questLevelLabel(Progress.J.stop, Progress.J.level || 1)) + ' ▶</button></div>', "win");   // Joe t392u: forward button on the right
}
function arcadeScreen() {
  if (Progress.J.stop === E.END_STOP && !Progress.J.done) return duelScreen();
  hold("menu", true); overlay(null); G.R = null; G.cur = null;
  const J = Progress.J, built = J.stop <= E.STOPS ? arcLevel(J.stop, J.level || 1) : null;
  if (built) return arcScreen(built.engine, built.layout, false);
  mapScreen();   // no arcade here (quest complete)
}
function arcadeLost() {
  // retry card only: the illustrated lose-arcade picture is intentionally skipped (asset stays in the repo).
  // The sting and big yellow "PETE GOT AWAY!" already played on the frozen arcade screen.
  hold("menu", true); cine(null);
  overlay('<div class="kick">' + esc(questLevelLabel(Progress.J.stop, Progress.J.level || 1)) + '</div><h1>Out of lives!</h1>' +
    "<p>Pete got away this time! Back to your math for " + esc(questLevelLabel(Progress.J.stop, Progress.J.level || 1)) + " to earn more lives.</p>" +
    '<div class="btnrow"><button class="big secondary" data-act="map">Map</button><button class="big primary" data-act="stop">Math minute ▶</button></div>', "arclose");
}
function loseScreen(reason) {
  hold("menu", true); G.cur = null; SFX.lose(); haptic([60, 40, 60]);
  const title = reason === "time" ? "TIME RAN OUT!" : "TOO MANY MISTAKES!";
  const why = reason === "time" ? "The minute is up." : "Too many misses.";
  cine('<div class="cscreen lose"><div class="cbg" style="background-image:url(' + ASSETS.lose + ')"></div><img class="cv" src="' + ASSETS.lose + '" alt="Young Rex Ranger at the kitchen table, puzzled over a messy math worksheet">' +
    '<div class="ylose long">' + title + '</div><div class="lreason">' + why + " Facts solved: " + G.R.solved + "/" + E.PROBLEMS_PER_ROUND + ".<br>Try another math minute!</div>" +
    '<button class="again primary" data-act="again">Try again ▶</button><button class="lquit lhome" data-act="title">Title</button><button class="lquit" data-act="map">Map</button></div>', "lose");
  clearTimeout(loseScreen.t);
  loseScreen.t = setTimeout(() => { $$("#cine .again, #cine .lquit").forEach(b => b.classList.add("show")); }, 2000 * ANIM);
}
function pauseMenu() {
  if (!G.R || G.R.over || G.overlay) return;
  hold("pause", true); renderTimer();
  overlay('<h1>Paused</h1><p>The clock is stopped.</p>' +
    '<div class="toggle"><span>Sound</span><button data-act="sound" class="' + (settings.sound ? "on" : "") + '">' + (settings.sound ? "On" : "Off") + "</button></div>" +
    '<div class="btnrow"><button class="big primary" data-act="resume">Resume</button><button class="big secondary" data-act="board">🏆 Scoreboard</button><button class="big secondary" data-act="quit">Quit to map</button><button class="big secondary" data-act="title">Title</button></div>', "pause");
}
function resume() { overlay(null); hold("pause", false); renderTimer(); }
// after an arcade is beaten: back to the map (Rex walks on; the next landmark's story banner shows there)
function afterBeat(from) { mapScreen(from); }
// story banner on the journey map: parchment strip at the bottom, text typed letter by letter
function storyFor(J) {
  const ep = EPISODES[J.op]; if (J.done) return null;
  if (J.stop === E.END_STOP) return ep.endStory ? { head: questLevelLabel(E.END_STOP, J.level || 1), text: ep.endStory } : null;
  if (J.phase !== "math" || !ep.story || !ep.story[J.stop - 1]) return null;
  return { head: questLevelLabel(J.stop, J.level || 1), text: ep.story[J.stop - 1] };
}
function typeStory(el, text, delay) {
  let i = 0, tok = ++typeStory.tok; typeStory.c = { n: 0 }; clearTimeout(typeStory.t); el.textContent = "";
  const tick = () => {
    if (tok !== typeStory.tok || !document.body.contains(el)) return;
    if (i >= text.length) { if (el.parentNode) el.parentNode.classList.add("typed"); return; }
    i++; el.textContent = sayShown(text, i); typedBlips(text, i - 1, i, typeStory.c, "narr");
    typeStory.t = setTimeout(tick, i < text.length ? typePauseMs(text, i - 1) : 0);
  };
  typeStory.t = setTimeout(tick, delay || 0);
}
typeStory.tok = 0;

/* ================= Arcade screens: 4 engines (Climb, Crossing, Runner, Treasure Cave); each = engine + layout data ================= */
let ARC = null, ARCK = null, ARCT = null;   // ARCT = an Arcade Test run (3 lives, no math, journey untouched)
const isTouchUI = () => (navigator.maxTouchPoints || 0) > 0 || "ontouchstart" in window;
const ARCADE_ENGINES = { climb: () => ClimbEngine, crossing: () => CrossingEngine, runner: () => RunnerEngine, cave: () => CaveEngine };
const ARCADE_LAYOUTS = { climb: CLIMB_LAYOUTS, crossing: CROSSING_LAYOUTS, runner: RUNNER_LAYOUTS, cave: CAVE_LAYOUTS };
const ARC_CTRL = {
  climb: { btn: "JUMP", hint: "← → walk · ↑ ↓ ladders · Space jump · P pause" },
  crossing: { hint: "Arrows / WASD hop one square (up = forward) · Space hops forward · P pause" },   // Joe t383u: no HOP button on touch; the arrow pad hops
  runner: { btn: "JUMP", hint: "← → run · Space jump · jump into a rope to grab it, Space to let go · P pause" },
  cave: { dig: true, hint: "Arrows / WASD move · Z or Q dig left · X or E dig right · Space dig ahead · P pause" }
};
const ARC_CARD = {
  climb: "Pirate Pete grabbed the treasure map and swung away. After him, Rex!",
  crossing: "Rex made it across the harbor and climbed aboard Pete's ship!",
  runner: "Pete jumped down a hatch into the ship's hold. Down after him!",
  cave: "Rex grabbed all the pirate gold. Now up to the crow's nest!"
};
function arcSfx(n) {
  if (n === "finalLose") { BGM.stop(0); SFX.finalLose(); haptic([60, 40, 80, 40, 80]); return; }
  const f = { jump: SFX.jump, bonus: SFX.bonus, coin: SFX.coin, hit: SFX.hit, throw: SFX.throw, win: SFX.level, hop: SFX.hop, splash: SFX.splash, squawk: SFX.squawk, tock: () => SFX.clockTick(false), tock2: () => SFX.clockTick(true), grab: SFX.grab, dig: SFX.dig, trap: SFX.trap, exit: SFX.exit, bump: SFX.bump, step: SFX.step, clomp: SFX.clomp, whack: SFX.whack, crash: SFX.crash }[n];
  if (f) f(); if (n === "hit" || n === "splash") haptic([40, 30, 40]);
}
function arcScreen(eng, key, test) {
  hold("menu", true); overlay(null); G.R = null; G.cur = null; arcCleanup();
  const layout = ARCADE_LAYOUTS[eng][key], C = ARC_CTRL[eng], J = Progress.cur ? Progress.J : null;
  ARCT = test ? { eng, key } : null;
  if (!test && !(J.lives > 0)) { J.phase = "math"; Progress.save(); return mapScreen(); }   // no lives yet: the landmark's math minute first
  // Test entry points (Arcade Test, Teacher Jump "Play arcade") play the SAME built level as a student; the only differences are
  // no math round (so 3 lives) and nothing is saved or scored (noPts). The HUD, coin pop-ups and music tempo match real play.
  const lives = test ? 3 : J.lives, noPts = !!test || Progress.noPoints, at = test ? { stop: layout.stop, level: layout.level } : { stop: J.stop, level: J.level || 1 };
  let testPts = 0;   // what the HUD shows in a no-points run: the same +500 per gold/coin a student gets, never saved
  // Joe t390u: the cave has ONE DIG bar (like Space): Rex digs the way he faces; a short left/right arrow tap turns him first
  const act = C.dig ? '<div class="tc actb jumpb digbar" id="jumpb" aria-label="Dig">DIG</div>'
    : C.btn ? '<div class="tc actb jumpb" id="jumpb" aria-label="' + C.btn + '">' + C.btn + "</div>" : "";
  cine('<div class="cscreen climb eng-' + eng + (isTouchUI() ? " touch" : "") + '" id="climbscr"><canvas id="arcv" aria-label="' + esc(layout.title) + ' arcade game"></canvas>' +
    '<div class="tc dpad" id="dpad" aria-label="Move"><span class="kk u" data-k="up">▲</span><span class="kk l" data-k="left">◀</span><span class="kk d" data-k="down">▼</span><span class="kk r" data-k="right">▶</span></div>' + act +
    '<button class="arcpause" id="arcpause" aria-label="Pause">❚❚</button>' +
    '<div class="archint" id="archint">' + C.hint + (test ? " · Arcade Test" : "") + "</div>" +
    '<div class="arcmenu" id="arcmenu" hidden><div class="arcmbox"><div class="ax">PAUSED</div><button class="big primary" data-act="arc-resume">Resume</button>' +
    (test ? '<button class="big secondary" data-act="arctest">Arcade Test menu</button><button class="big secondary" data-act="arctest-map">Map</button>' : '<button class="big secondary" data-act="arc-map">Back to map</button>') +
    '<button class="big secondary" data-act="board">🏆 Scoreboard</button>' +
    '<button class="big secondary" data-act="title">Title</button>' +
    '<div class="toggle"><span>Sound</span><button data-act="sound" class="' + (settings.sound ? "on" : "") + '">' + (settings.sound ? "On" : "Off") + "</button></div>" +
    '<div class="as small">Lives left: <span id="arclives"></span>' + (test ? "" : " · Leaving keeps them") + "</div></div></div></div>", "climb");
  const cv = document.getElementById("arcv");
  ARC = ARCADE_ENGINES[eng]().create(cv, layout, {
    lives, rng: G.rng, sfx: arcSfx,
    // journey play: the arcade's top-right score IS the game's Points total, and coins pop "+500"
    hudScore: noPts ? () => testPts : () => Progress.points, coinPts: E.PTS.COIN,
    // the coin readout is the outfit-shop wallet (Joe t350u). Journey coins are banked on pickup (onCoin), so it counts up live with no
    // end-of-level jump; a test run banks nothing, so it just shows the wallet as it is.
    hudWallet: () => { try { return Progress.cur ? shopWallet() : 0; } catch (e) { return 0; } },
    onCoin: (st, i) => {
      if (noPts) { testPts += E.PTS.COIN; return; }   // test / teacher jump: no points, treasure or saved coins
      if (Progress.markCoin(J.stop, J.level || 1, i)) { Progress.addTreasure(1); Progress.earn(E.PTS.COIN, null, false); }
    },
    onLifeLost: () => { if (!test) { E.arcadeLoseLife(J); Progress.save(); } },
    onOutOfLives: st => { arcCleanup(); if (test) return arcTestEnd(false, st); Progress.sync(); afterSafe(() => arcadeLost()); },
    onWin: st => {
      arcCleanup(); if (test) return arcTestEnd(true, st);
      const from = J.stop, lv = J.level || 1; Progress.stopStats(E.opAtStop(from), from).arcadeWins++;
      const lvPts = Progress.earn(E.levelPoints(lv), "lv:" + from + "-" + lv, false);
      const rePts = !lvPts ? Progress.earn(replayPts(lv), null, false) : 0;   // already paid once: a re-pass pays 10% each time (first-time points stay once-only)
      E.arcadeBeat(J);
      Progress.save(); Progress.sync(); afterSafe(() => arcWinCard(eng, layout, st, from, lvPts, rePts));
    }
  });
  ARC.engine = eng; ARC.layoutKey = key;
  if (!noPts && ARC.applyCollected) ARC.applyCollected(Progress.coinsTaken(J.stop, J.level || 1));
  renderPts();
  arcBindControls(C); arcFit(); ARC.start(); updateWhoBadge();
  const tier = at.stop ? (at.stop >= 6 ? 3 : 0) + ((at.level || 1) - 1) : 0;   // same music tempo ramp as real play
  BGM.start(eng, 1 + 0.05 * tier);
}
function climbScreen(layout) { return arcScreen("climb", Object.keys(CLIMB_LAYOUTS).find(k => CLIMB_LAYOUTS[k] === layout) || "harborHeist", false); }
function arcWinCard(eng, layout, st, from, lvPts, rePts) {
  // Joe t391u: just "LEVEL N CLEARED!", a big pixel Rex in his current outfit with both arms up in a V, and the buttons
  // (Map on the left, the next level on the right). Points and coins still count; the HUD score already shows them.
  hold("menu", true); confetti(innerWidth / 2, innerHeight / 3, 70);
  const J = Progress.J, sameStop = J.stop === from, last = J.stop === E.END_STOP;
  const lvl = sameStop ? J.level - 1 : E.LEVELS;
  overlay('<h1 class="lvclr">LEVEL ' + questLevelNo(from, lvl) + " CLEARED!</h1>" +
    '<canvas class="lvrex" width="' + LVREX_CV.w + '" height="' + LVREX_CV.h + '" role="img" aria-label="Rex with both arms up"></canvas>' +
    '<div class="btnrow lvbtns">' + (sameStop ? '<button class="big secondary" data-act="map">Map</button><button class="big primary" data-act="arc-nextlevel">' + esc(questLevelLabel(from, J.level)) + " ▶</button>"
      : '<button class="big primary" data-act="arc-next" data-from="' + from + '">' + (last ? "To " + esc(questLevelLabel(E.END_STOP, 1)) + " ▶" : "Follow the map ▶") + "</button>") + "</div>", "arcwin");
  lvRexDraw(document.querySelector("#overlay-root .lvrex"));
  const go = document.querySelector("#overlay-root .lvbtns .primary"); if (go) try { go.focus({ preventScroll: true }); } catch (e) {}
}
// the cleared-card Rex: the same cheer pose as the operation dance (opmCheer), in the outfit he wears, with 4 little sparkles
const LVREX_CV = { w: 30, h: 28 };
function lvRexDraw(cv) {
  if (!cv) return; const c = cv.getContext("2d"), W = LVREX_CV.w, H = LVREX_CV.h, floorY = H - 2;
  c.clearRect(0, 0, W, H);
  c.fillStyle = "rgba(0,0,0,0.25)"; c.fillRect(W / 2 - 6, floorY, 12, 1);   // shadow
  paintRexOutfit(c, "cheer", Math.round(W / 2 - 5), floorY - 16, false, rexOutfit());
  [[3, 9], [W - 4, 9], [5, 18], [W - 6, 18]].forEach(([x, y], i) => { c.fillStyle = i % 2 ? "#9fe8ff" : "#ffd23f"; c.fillRect(x, y - 1, 1, 3); c.fillRect(x - 1, y, 3, 1); c.fillStyle = "#fff"; c.fillRect(x, y, 1, 1); });
}
// ---- 40 arcade screens: stop n uses its engine's hand-made level, made harder with knobs and changed layouts per level ----
// tier 0..6: stops 1-5 start at tier 0, stops 6-10 at tier 3; +1 per level.
const arcLevelNo = (stop, level) => (stop - 1) * E.LEVELS + level;   // 1-44 straight through (Joe t286u)
// Joe t318u/t319u: name levels, not landmarks. "Level 2: Harbor Docks". Continuous 1-44. No "(1 of 4)", no Episode I.
function questLevelNo(stop, level) {
  level = Math.max(1, level || 1);
  if (stop >= E.END_STOP) return typeof duelLevelNo === "function" ? duelLevelNo(Math.min(level, DUEL_N)) : (E.STOPS * E.LEVELS + Math.min(level, 4));
  return arcLevelNo(stop, Math.min(level, E.LEVELS));
}
function questLevelName(stop, level) {
  level = Math.max(1, level || 1);
  if (stop >= E.END_STOP) return (DUEL_LEVELS[Math.min(DUEL_N, level) - 1] || {}).name || "The Rowboat";
  const built = arcLevel(stop, Math.min(level, E.LEVELS));
  const lay = ARCADE_LAYOUTS[built.engine] && ARCADE_LAYOUTS[built.engine][built.layout];
  let title = (lay && lay.title) || stopName(0, stop);
  return String(title).replace(/^Level \d+:\s*/, "").replace(/\s*\(\d+ of \d+\)\s*$/, "");
}
function questLevelLabel(stop, level) {
  return "Level " + questLevelNo(stop, level) + ": " + questLevelName(stop, level);
}
function journeyLevel() {
  return (Progress.J && Progress.J.level) || 1;
}
function mapRangeLabel(stop) {
  const a = (stop - 1) * E.LEVELS + 1, b = stop * E.LEVELS;
  return a + "-" + b;
}
function arcLevel(stop, level) {
  const engine = ENGINE_AT_STOP[stop - 1], key = "s" + stop + "l" + level, L = ARCADE_LAYOUTS[engine];
  if (L[key]) return { engine, layout: key };
  // Landmarks 3 to 10 have their own 4 levels (CAVE_BY_LEVEL, CROWS_BY_LEVEL, REEF_BY_LEVEL, SKULL_BY_LEVEL, CLIFF_BY_LEVEL, CRYSTAL_BY_LEVEL, MOUNTAIN_BY_LEVEL, LAGOON_BY_LEVEL).
  const BY_LEVEL = { crossing: stop === 5 ? REEF_BY_LEVEL : stop === 10 ? LAGOON_BY_LEVEL : CROSSING_BY_LEVEL, climb: stop === 4 ? CROWS_BY_LEVEL : stop === 7 ? CLIFF_BY_LEVEL : CLIMB_BY_LEVEL, runner: stop === 6 ? SKULL_BY_LEVEL : stop === 9 ? MOUNTAIN_BY_LEVEL : RUNNER_BY_LEVEL, cave: stop === 3 ? CAVE_BY_LEVEL : stop === 8 ? CRYSTAL_BY_LEVEL : null }[engine];
  const B = L[BY_LEVEL ? BY_LEVEL[level - 1] : ARC_BASE[engine]], t = (stop >= 6 ? 3 : 0) + (level - 1), last = level === E.LEVELS, name = stopName(0, stop);
  const lay = JSON.parse(JSON.stringify(B)); lay.skin = B.skin;   // skins can hold canvases/functions: keep the same object
  lay.knobs = Object.assign({}, B.knobs);
  // Joe t286u: levels are numbered straight through the quest, 1-40 here (41-44 = the duel): "Level 5: The Stern (1 of 4)"
  lay.title = "Level " + arcLevelNo(stop, level) + ": " + (B.title || name); lay.level = level; lay.stop = stop;   // Joe t318u: no "(1 of 4)"
  lay.winLine = B.winLine || "";   // Joe t287u: only the win lines he wrote show under STAGE CLEAR! (the old "ON TO LEVEL N!" lines are gone)
  if (lay.intro === "" && !(engine === "runner" && lay.introKind !== "prints")) { delete lay.intro; delete lay.knobs.introFrames; }   // a story line Joe cleared: no wait for it either
  lay.cardText = ARC_STOP_CARD[stop - 1];
  const K = lay.knobs, flip = level % 2 === 0;
  // later landmarks of the same game run a bit hotter on top of the per-level ramp built into each layout (later = 0, 1, 2: how many earlier stops use this game)
  const later = ENGINE_AT_STOP.slice(0, stop - 1).filter(e => e === engine).length;
  if (engine === "climb") {
    // each level is its own layout (gentle, broken ladders, gap beams, bouncing cannonballs) with its own knobs
    const D = ClimbEngine.DEFAULT_KNOBS, g = k => K[k] != null ? K[k] : D[k];
    // Cliffs of Insanity (stop 7) has its own 4 Skull Rock levels and speeds (CLIFF_BY_LEVEL)
    if (later && stop !== 7) Object.assign(K, { ballSpeed: +(g("ballSpeed") * (1 + 0.08 * later)).toFixed(3), throwEvery: Math.round(g("throwEvery") * (1 - 0.07 * later)), ladderChance: Math.min(0.5, g("ladderChance") + 0.03 * later), maxBalls: g("maxBalls") + later });
    if (B.skin.scene !== "mast" && B.skin.scene !== "cliff") lay.skin = Object.assign({}, B.skin, { sky: CLIMB_SKIES[(stop + level) % CLIMB_SKIES.length] });
  } else if (engine === "crossing") {
    // each level is its own hand-made layout (street, docks, wharf, ship) and its own speed: a steep ramp from L1 to L4.
    // Later landmarks run a little faster again. Stop 6 mirrors the lanes left/right, and from stop 6 the wharf's rowboat lane gets a shark fin too.
    // Port Town Chase (stop 1), Shipwreck Reef (5) and Shark Lagoon (10, LAGOON_BY_LEVEL) have their own layouts and speeds.
    if (stop !== 1 && lay.goal && lay.goal.ship) delete lay.goal.ship.name;
    if (stop !== 5 && stop !== 10) K.speedMul = +((lay.knobs.speedMul || 1) + 0.1 * later - (later === 2 ? 0.05 : 0)).toFixed(2);
    if (later === 1 && stop !== 5 && stop !== 10) {
      lay.lanes.forEach(l => { if (l.dir) l.dir = -l.dir; if (l.fins) l.fins.dir = -l.fins.dir; if (l.spans) l.spans = l.spans.map(s => [W_ARC - s[1], W_ARC - s[0]]).reverse();
        if (l.swing) l.offset = W_ARC - (l.offset || 0) - (l.count - 1) * l.spacing - l.len; });
      lay.coins = lay.coins.map(c => c.lane ? c : Object.assign({}, c, { x: W_ARC - c.x }));
    }
    if (later >= 1 && level === 3 && stop !== 5 && stop !== 10) { const l5 = lay.lanes.find(l => l.row === 5); if (l5 && !l5.fins) l5.fins = { dir: -l5.dir, speed: 0.5, len: 10, count: 1, spacing: 300, offset: 120 }; }
  } else if (engine === "runner") {
    // each level is its own section of the Black Factor (stern, main mast, cargo deck, bow); later landmarks are a bit quicker.
    // The opening chase beat (Pete runs off with the map) and the rope down into the hold belong to Aboard the Black Factor only.
    // Skull Island (stop 6) and Danger Mountain (9) have their own 4 levels with their own intro, speeds and ending (SKULL_BY_LEVEL, MOUNTAIN_BY_LEVEL).
    if (stop !== 2 && stop !== 6 && stop !== 9) { delete lay.intro; delete lay.ropeExit; delete K.introFrames; if (B.ropeExit) { lay.capLine = "YE'LL NEVER FIND ME GOLD!"; K.winFrames = 270; } }
    if (later && stop !== 6 && stop !== 9) Object.assign(K, { speedMul: +(1 + 0.08 * later).toFixed(2), timeLimit: (K.timeLimit || 120) - 8 * later, barrelGap: Math.max(96, (K.barrelGap || 150) - 12 * later) });
  } else if (engine === "cave" && stop !== 3 && stop !== 8) {
    Object.assign(K, { guardFrames: Math.max(9, Math.round(14 - 0.7 * t)), wakeFrames: Math.max(40, 100 - 8 * t), holeFrames: Math.max(240, 330 - 12 * t) });
    if (flip) lay.map = lay.map.map(r => r.split("").reverse().join(""));   // mirrored hold (still solvable: mirror image)
    if (t >= 4) { const r = lay.map[6].split(""), c = flip ? 6 : 7; if (r[c] === ".") { r[c] = "G"; lay.map[6] = r.join(""); } }   // a third deckhand
  }
  L[key] = lay; return { engine, layout: key };
}
const CLIMB_SKIES = [["#07112a", "#0b1a3a", "#10244c", "#17305e", "#1f3d6e"], ["#2b1b4a", "#45255e", "#6b2f63", "#9a3f5c", "#c8604e"], ["#0d2a3a", "#12404f", "#1b5a66", "#2a7a80", "#4a9a94"], ["#1a1030", "#2a1848", "#3a2260", "#4a2c78", "#5a3690"]];
const ARC_STOP_CARD = [
  "Rex leaped aboard just as the Black Factor set sail!", "Follow him below!", "Footsteps on the deck above... Sounds like Pirate Pete!",
  "Pete swung away, and CRASH! The Black Factor hit a reef!", "Rex crossed the wreckage and reached the beach of Skull Island!", "The boot prints led to the giant Cliffs of Insanity, and Pete is climbing the cliffs!",
  "Pete ran into the Crystal Cave. After him!", "Squawk! The parrot snatched the rubies and gave them to Pete!", "Rex reached Shark Lagoon. Pete is rowing away with the rubies!",
  "Rex jumped into Pete's rowboat! Swords up!"
];
// ---- Arcade Test: every landmark × every level, 3 lives, no math; nothing about the journey changes ----
function arcTestMenu() {
  arcCleanup(); ARCT = null;
  if (G.screen !== "title" && G.screen !== "map") { if (Progress.cur) mapScreen(); else titleScreen(); }
  hold("menu", true);
  const rows = [];
  for (let s = 1; s <= E.STOPS; s++) {
    const eng = ENGINE_AT_STOP[s - 1], info = ENGINE_INFO[eng], name = stopName(0, s);
    const btns = [1, 2, 3, 4].map(lv => '<button class="arclev" data-act="arctest-play" data-eng="' + eng + '" data-stop="' + s + '" data-level="' + lv + '" aria-label="' + esc(questLevelLabel(s, lv)) + '">' + questLevelNo(s, lv) + "</button>").join("");
    rows.push('<div class="arcrow"><div class="aln"><b>Levels ' + mapRangeLabel(s) + '</b><small>' + esc(questLevelName(s, 1)) + " – " + esc(questLevelName(s, 4)) + '</small></div><div class="arclevels">' + btns + '</div></div>');
  }
  { const btns = [1, 2, 3, 4].map(lv => '<button class="arclev" data-act="arctest-play" data-stop="' + E.END_STOP + '" data-level="' + lv + '" aria-label="' + esc(questLevelLabel(E.END_STOP, lv)) + '">' + questLevelNo(E.END_STOP, lv) + "</button>").join("");
    rows.push('<div class="arcrow"><div class="aln"><b>Levels ' + mapRangeLabel(E.END_STOP) + '</b><small>' + esc(questLevelName(E.END_STOP, 1)) + " – " + esc(questLevelName(E.END_STOP, 4)) + '</small></div><div class="arclevels">' + btns + "</div></div>"); }
  overlay('<div class="kick">Arcade Test · 3 lives · no math</div><h2>All 44 levels</h2><div class="arctable" id="arctable">' + rows.join("") +
    '</div><p style="font-size:.82rem;margin-top:10px">Each button plays that exact journey level. Test runs don\'t change the journey or the treasure total.</p><div class="btnrow"><button class="big secondary" data-act="arctest-close">Close</button><button class="big secondary" data-act="title">Title</button></div>', "arctest");
}
// Joe 2026-12-02: in Arcade Test, passing a level starts the next one by itself (LM n level 1 -> 2 -> 3 -> 4 -> LM n+1 level 1 ... through
// LM10 level 4, then it stops; the duel is not entered). Out of lives never advances. The cleared card shows for ARC_TEST_NEXT_MS, no tap needed.
const ARC_TEST_NEXT_MS = 1600;
function arcTestNext(layout) {
  const s = layout && layout.stop, lv = layout && layout.level; if (!s || !lv) return null;
  if (lv < E.LEVELS) return { stop: s, level: lv + 1 };
  return s < E.END_STOP ? { stop: s + 1, level: 1 } : null;   // LM10.4 -> the duel (LM11 level 1); the duel plays its own levels 1 -> 4 and then stops
}
// Arcade Test duel (Joe 2026-12-02): the Rowboat Duel's 4 levels from the Arcade Test menu, 3 lives, 0 points, nothing saved (the real save is put back)
/* Joe 12/15: teacher tools "Meter buildup test". Pick an operation, first way or Advanced, and a stage; it opens that operation's math minute
   with its Facts Mastered meter preset a fact or two before the stage, so the next quick answers set it off. Every fact still to go is one quick
   answer from exploding. A test run: points off, nothing saved or synced (save/sync are switched off and the real save is put back on the map). */
const MSIM_STAGES = [{ left: 60, label: "Normal · 60 left" }, { left: 21, label: "Last 20 · 21 left" }, { left: 11, label: "Last 10 · 11 left" },
  { left: 6, label: "“5 left!” pop · 6 left" }, { left: 4, label: "Last 3 (edge flash) · 4 left" }, { left: 1, label: "Mastery · 1 left" }];
function msimStart(op, adv, left) {
  if (!Progress.cur) Progress.loginGuest();
  if (!MSIM) MSIM = { snap: JSON.stringify(Progress.cur), save0: Progress.save, sync0: Progress.sync, pend0: pendingOpMastery.slice() };
  Progress.save = function () {}; Progress.sync = function () { return Promise.resolve(false); };
  Object.assign(MSIM, { op, adv: !!adv, left, celebrated: false });
  const st = Progress.opState(op), stop = adv ? [6, 7, 8, 9].find(s => E.opAtStop(s) === op) : [1, 2, 3, 4].find(s => E.opAtStop(s) === op);
  st.done = {}; st.m = {}; st.w = st.w || {};
  const fw = E.firstWayPool(op), adp = E.opMasteryPool(op).filter(f => f.form !== "A");
  const target = adv ? adp : fw, inPool = new Set(E.poolFor(op, stop).map(f => f.id));
  const keep = target.filter(f => inPool.has(f.id)).slice(-left).map(f => f.id), keepSet = new Set(keep);   // the facts still to go all come up in this round
  if (adv) fw.forEach(f => { st.done[f.id] = true; });
  target.forEach(f => { if (keepSet.has(f.id)) { st.m[f.id] = 2; delete st.w[f.id]; } else st.done[f.id] = true; });
  pendingOpMastery = [];
  const J = Progress.J; Object.assign(J, { op: 0, stop, level: 1, phase: "math", lives: 0, carry: 0, lastCarry: 0, done: false, tp: 1 });
  G.tp = null; mastPrev = null; overlay(null); syncFromJourney(); goStop();
}
function msimRestore() {
  if (!MSIM) return; const m = MSIM; MSIM = null;
  Progress.save = m.save0; Progress.sync = m.sync0;
  const snap = JSON.parse(m.snap), cur = Progress.cur;
  if (cur) { Object.keys(cur).forEach(k => { delete cur[k]; }); Object.assign(cur, snap); syncFromJourney(); }
  pendingOpMastery = m.pend0 || []; mastPrev = null;
}
function duelTestStart(lv) {
  if (!Progress.cur) Progress.loginGuest();
  arcCleanup(); ARCT = null; clearTimeout(arcTestEnd.t); arcTestEnd.tok = (arcTestEnd.tok || 0) + 1;
  if (!DUELT) DUELT = { snap: JSON.stringify(Progress.cur) };
  DUELT.lv = Math.max(1, Math.min(DUEL_N, lv || 1)); overlay(null);
  Object.assign(Progress.cur.journey, { op: 0, stop: E.END_STOP, level: 1, phase: "arcade", lives: 3, carry: 0, lastCarry: 0, done: false, tp: 1 });
  return duelScreen({ lv: DUELT.lv });
}
function duelTestRestore() {   // the Arcade Test duel is over (any way out): the real save comes back exactly as it was
  if (!DUELT) return; const snap = JSON.parse(DUELT.snap), cur = Progress.cur; DUELT = null;
  if (cur) { Object.keys(cur).forEach(k => { delete cur[k]; }); Object.assign(cur, snap); syncFromJourney(); }
}
function duelTestEnd(won) {   // the Arcade Test card after the duel (cleared, or out of lives)
  const lv = DUELT ? DUELT.lv : 1, best = G.D ? G.D.best : lv;
  duelStop(); hold("menu", true); if (won) confetti(innerWidth / 2, innerHeight / 3, 60);
  overlay('<div class="kick">Arcade Test · ' + esc(endName(0)) + "</div><h1>" + (won ? "Face off cleared!" : "Out of lives") + "</h1>" +
    (won ? '<p class="arcnext"><b>All ' + (E.STOPS * E.LEVELS + DUEL_N) + " levels cleared!</b></p><p>Pete tumbled into the lagoon! (Test run: no points, nothing saved.)</p>" : "<p>In the real game this sends Rex back to the math round, then the duel goes back to the same level after the math minute.</p>") +
    '<div class="btnrow"><button class="big primary" data-act="arctest-play" data-stop="' + E.END_STOP + '" data-level="' + (won ? 1 : Math.max(1, best)) + '">Play again</button><button class="big secondary" data-act="arctest">Arcade Test menu</button><button class="big secondary" data-act="arctest-map">Map</button><button class="big secondary" data-act="title">Title</button></div>', "arctestend");
}
function arcTestEnd(won, st) {
  const t = ARCT || { eng: "climb", key: "harborHeist" }, layout = ARCADE_LAYOUTS[t.eng][t.key];
  hold("menu", true); if (won) confetti(innerWidth / 2, innerHeight / 3, 60);
  clearTimeout(arcTestEnd.t); const nx = won ? arcTestNext(layout) : null, tok = (arcTestEnd.tok = (arcTestEnd.tok || 0) + 1);
  const nxName = nx ? "LM" + nx.stop + "." + nx.level + " · " + (nx.stop === E.END_STOP ? endName(0) : stopName(0, nx.stop)) + " level " + nx.level : "";
  overlay('<div class="kick">Arcade Test · ' + esc(layout.title) + "</div><h1>" + (won ? esc(layout.title) + " cleared!" : "Out of lives") + "</h1>" +
    (nx ? '<p class="arcnext" id="arcnext"><b>Next up: ' + esc(nxName) + "</b><br>starting…</p>" : won && layout.stop === E.STOPS && layout.level === E.LEVELS ? '<p class="arcnext"><b>All 40 arcade levels cleared!</b></p>' : "") +
    "<p>" + (won ? esc(layout.cardText || ARC_CARD[t.eng]) : "In the real game this sends Rex back to the math round for this landmark.") + "</p>" +
    '<div class="stats"><span><b>' + st.coins + "/" + st.coinsTotal + "</b>" + (t.eng === "cave" ? "gold" : "coins") + "</span><span><b>" + st.score + "</b>score</span></div>" +
    '<div class="btnrow">' + (nx ? '<button class="big primary" data-act="arctest-play" data-stop="' + nx.stop + '" data-level="' + nx.level + '">Next now ▶</button><button class="big secondary" data-act="arctest-stay">Stay here</button>' : "") +
    '<button class="big ' + (nx ? "secondary" : "primary") + '" data-act="arctest-play" data-eng="' + t.eng + '" data-key="' + t.key + '">Play again</button><button class="big secondary" data-act="arctest">Arcade Test menu</button><button class="big secondary" data-act="arctest-map">Map</button><button class="big secondary" data-act="title">Title</button></div>', "arctestend");
  if (nx) arcTestEnd.t = setTimeout(() => {
    if (arcTestEnd.tok !== tok || G.overlay !== "arctestend") return;   // Joe tapped something else (Stay here, Play again, menu...)
    overlay(null); if (nx.stop === E.END_STOP) return duelTestStart(nx.level); const built = arcLevel(nx.stop, nx.level); arcScreen(built.engine, built.layout, true);
  }, ARC_TEST_NEXT_MS);
}
function arcCleanup() {
  BGM.stop(180);
  if (ARC) { ARC.destroy(); ARC = null; }
  if (ARCK) { ARCK.forEach(([t, ev, fn, o]) => t.removeEventListener(ev, fn, o)); ARCK = null; }
}
function arcPause(on) {
  if (!ARC || ARC.S.ended || ARC.S.mode === "win") return;
  const m = document.getElementById("arcmenu"); if (!m) return;
  if (on) { ARC.pause(); BGM.pause(); const el = document.getElementById("arclives"); if (el) el.textContent = ARC.S.lives; m.hidden = false; }
  else { m.hidden = true; ARC.resume(); BGM.resume(); }
}
// Field 224x256 is letterboxed; touch buttons go beside it (landscape) or under it (portrait) when there is room.
function arcFit() {
  const scr = document.getElementById("climbscr"); if (!scr || !ARC) return;
  const vw = innerWidth, vh = innerHeight, touch = scr.classList.contains("touch"), A = (ARC.W || 224) / (ARC.H || 256), land = vw >= vh;
  const pad = 8, side = touch ? Math.min(230, Math.max(150, vw * 0.17)) : 0, below = touch ? Math.min(260, Math.max(200, vh * 0.22)) : 26;
  let fw, fh;
  if (land) { fh = vh - pad * 2; fw = fh * A; if (vw - fw < side * 2) { fw = Math.max(vw - side * 2, vw * 0.5); fh = fw / A; } }
  else { fw = vw - pad * 2; fh = fw / A; if (vh - fh - pad < below) { fh = vh - below - pad; fw = fh * A; } }
  // Joe t387u: the field stays full size; on touch it sits a little left of centre so the arrow pad (right) gets the wider margin
  // and the JUMP bar (left) is narrower. Narrow screens just centre it.
  const mg = vw - fw, fx = land && touch && mg >= 300 ? Math.max(120, mg * 0.4) : mg / 2, fy = land ? (vh - fh) / 2 : pad + Math.max(0, (vh - below - pad - fh) / 2) * (touch ? 0.4 : 1);
  const cv = document.getElementById("arcv"), dpr = Math.min(3, window.devicePixelRatio || 1);
  Object.assign(cv.style, { left: fx + "px", top: fy + "px", width: fw + "px", height: fh + "px" });
  const pw = Math.round(fw * dpr), ph = Math.round(fh * dpr); if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
  // Joe t383u: keyboard layout. Arrow pad (inverted T) bottom-RIGHT, JUMP bar (spacebar) bottom-LEFT; the cave's DIG bar sits there too.
  const dp = document.getElementById("dpad"), acts = [...scr.querySelectorAll(".actb")];
  const G6 = 6, HP = 22;   // gap between keys; invisible extra hit area around the pad
  let room, bot, lx, rx;   // room = width available beside/below the field; bot = bottom edge for the controls
  let lroom = room;   // width for the JUMP bar / DIG keys
  if (land) { room = Math.max(vw - fx - fw, 120); lroom = Math.max(fx, 100); bot = vh - Math.max(18, vh * 0.07); lx = 8; rx = vw - 8; }
  else { room = lroom = Math.max(vw * 0.46, 120); bot = vh - Math.max(14, (vh - (fy + fh)) * 0.12); lx = Math.max(10, vw * 0.04); rx = vw - lx; }
  const maxB = land ? Math.min(92, vh * 0.12) : Math.min(92, (vh - (fy + fh)) * 0.4);
  const b = Math.max(44, Math.min(maxB, (room - 16 - 2 * G6) / 3)), padW = 3 * b + 2 * G6 + 2 * HP, padH = 2 * b + G6 + 2 * HP;
  dp.style.setProperty("--b", b + "px"); dp.style.setProperty("--g", G6 + "px"); dp.style.setProperty("--hp", HP + "px");
  Object.assign(dp.style, { width: padW + "px", height: padH + "px", left: (rx - padW + HP) + "px", top: (bot - padH + HP) + "px", fontSize: Math.max(18, b * 0.4) + "px" });
  const bw = Math.min(lroom - 16, land ? 260 : vw * 0.42), bh = Math.min(b * 1.3, 112);
  acts.forEach(el => Object.assign(el.style, { width: bw + "px", height: bh + "px", left: lx + "px", top: (bot - bh) + "px", fontSize: Math.max(16, bh * 0.28) + "px" }));
  const pb = document.getElementById("arcpause"); Object.assign(pb.style, { left: (fx + fw - 46) + "px", top: (fy + fh * 0.065) + "px" });
  const hint = document.getElementById("archint"); hint.style.top = (fy + fh + 4) + "px";
  ARC.draw();
}
function arcBindControls(C) {
  C = C || {};
  const kb = { left: false, right: false, up: false, down: false }, pad = { left: false, right: false, up: false, down: false }, L = [];
  const jumpSrc = new Set();
  const on = (t, ev, fn, o) => { t.addEventListener(ev, fn, o); L.push([t, ev, fn, o]); };
  const sync = () => { if (!ARC) return; ["left", "right", "up", "down"].forEach(k => { ARC.input[k] = kb[k] || pad[k]; }); if (ARC) ARC.input.jump = jumpSrc.size > 0; };
  const setJump = (src, on) => { if (on) jumpSrc.add(src); else jumpSrc.delete(src); if (ARC) ARC.input.jump = jumpSrc.size > 0; };
  const hanging = () => ARC && ARC.rex && ARC.rex.state === "hang";
  const fireJump = (repeat) => { if (!ARC || ARC.S.paused) return; if (!repeat || hanging()) ARC.pressJump(); };
  const KM = { ArrowLeft: "left", a: "left", A: "left", ArrowRight: "right", d: "right", D: "right", ArrowUp: "up", w: "up", W: "up", ArrowDown: "down", s: "down", S: "down" };
  on(document, "keydown", e => {
    if (!ARC || G.overlay) return;
    if (KM[e.key]) {
      if (!e.repeat && !kb[KM[e.key]]) ARC.input.tap = KM[e.key]; kb[KM[e.key]] = true; sync();
      // Runner: Up / W also jump and let go of the rope (Space already does). Repeat lets go while hanging.
      if (KM[e.key] === "up" && ARC.engine === "runner") { setJump("up", true); fireJump(e.repeat); }
      e.preventDefault(); return;
    }
    if (C.dig && /^[zZqQxXeE]$/.test(e.key)) { e.preventDefault(); if (!e.repeat && !ARC.S.paused) ARC.pressDig(/^[zZqQ]$/.test(e.key) ? -1 : 1); return; }
    if (e.key === " " || e.key === "Spacebar" || e.key === "z" || e.key === "Z" || e.key === "x" || e.key === "X") { e.preventDefault(); setJump("space", true); fireJump(e.repeat); return; }
    if (e.key === "p" || e.key === "P" || e.key === "Escape") { e.preventDefault(); arcPause(!ARC.S.paused); return; }
    if (e.key === "Enter" && ARC.S.paused) { e.preventDefault(); arcPause(false); }
  });
  on(document, "keyup", e => {
    if (KM[e.key]) { kb[KM[e.key]] = false; if (KM[e.key] === "up") setJump("up", false); sync(); }
    if (e.key === " " || e.key === "Spacebar" || e.key === "z" || e.key === "Z" || e.key === "x" || e.key === "X") setJump("space", false);
  });
  on(window, "blur", () => { Object.keys(kb).forEach(k => { kb[k] = false; }); jumpSrc.clear(); sync(); });
  // Arrow pad (keyboard-style inverted T). Every finger is tracked on its own: slide from one key onto another without lifting and the old
  // key lets go while the new one fires at once. Hit areas are generous (nearest key wins, even a bit outside the pad). Two fingers = two keys.
  const dp = document.getElementById("dpad"), ptr = new Map(), DIRS = ["left", "right", "up", "down"];
  const keyOf = (x, y) => {
    let best = null, bd = 1e9;
    dp.querySelectorAll(".kk").forEach(el => { const r = el.getBoundingClientRect(), dx = Math.max(r.left - x, 0, x - r.right), dy = Math.max(r.top - y, 0, y - r.bottom), d = Math.hypot(dx, dy);
      if (d < bd) { bd = d; best = el.dataset.k; } });
    return bd <= 70 ? best : null;
  };
  const updPad = () => {
    const s = { left: false, right: false, up: false, down: false };
    ptr.forEach(k => { if (k) s[k] = true; });
    DIRS.forEach(k => { if (s[k] && !pad[k] && ARC) ARC.input.tap = k; });
    if (ARC && ARC.engine === "runner" && s.up !== pad.up) { setJump("padup", s.up); if (s.up) fireJump(false); }   // keyboard parity: Up also jumps in the runner
    Object.assign(pad, s); dp.querySelectorAll(".kk").forEach(el => el.classList.toggle("on", !!s[el.dataset.k])); sync();
  };
  const cap = (el, e) => { try { el.setPointerCapture(e.pointerId); } catch (x) {} };
  on(dp, "pointerdown", e => { e.preventDefault(); audio(); cap(dp, e); ptr.set(e.pointerId, keyOf(e.clientX, e.clientY)); updPad(); });
  on(dp, "pointermove", e => { if (ptr.has(e.pointerId)) { e.preventDefault(); const k = keyOf(e.clientX, e.clientY); if (k !== ptr.get(e.pointerId)) { ptr.set(e.pointerId, k); updPad(); } } });
  ["pointerup", "pointercancel", "lostpointercapture"].forEach(ev => on(dp, ev, e => { if (ptr.delete(e.pointerId)) updPad(); }));
  document.querySelectorAll("#climbscr .actb").forEach(btn => {
    const isJump = true, fire = () => ARC.pressJump();   // JUMP / HOP / DIG bar = Space
    // every finger counts: a 2nd touch on JUMP must fire even if the first is still held (lets you let go of a rope mid-swing)
    on(btn, "pointerdown", e => { e.preventDefault(); audio(); cap(btn, e); btn.classList.add("on"); if (isJump) setJump("p" + e.pointerId, true); if (ARC && !ARC.S.paused) fire(); });
    ["pointerup", "pointercancel", "lostpointercapture"].forEach(ev => on(btn, ev, e => { if (isJump) setJump("p" + (e.pointerId != null ? e.pointerId : ""), false); if (![...jumpSrc].some(k => k[0] === "p")) btn.classList.remove("on"); }));
  });
  // Joe t597u: Crossy Road touch controls on the crossing levels (Part 1 and the harbor). A tap anywhere steps forward; a swipe (30 px) steps once in
  // that direction (left, right, down = back, up = forward). A swipe fires the moment the finger passes the threshold; a tap fires on lift. Real buttons
  // and the arrow pad are left alone. Touch / pen only: a desktop mouse keeps the keyboard.
  const gscr = document.getElementById("climbscr"), gst = new Map(), SWIPE = 30;
  const gStep = d => { if (!ARC || !/crossing$/.test(ARC.engine) || ARC.S.paused || G.overlay) return; const m = ARC.S.mode; if (m !== "play" && m !== "ready") return; audio(); ARC.input.tap = d; };
  on(gscr, "pointerdown", e => {
    if (e.pointerType === "mouse" || !ARC || !/crossing$/.test(ARC.engine)) return;
    if (e.target.closest && e.target.closest("button, .tc, .arcmenu, #arcmenu")) return;
    gst.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now(), done: false }); e.preventDefault();
  });
  on(gscr, "pointermove", e => {
    const g = gst.get(e.pointerId); if (!g || g.done) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y; if (Math.hypot(dx, dy) < SWIPE) return;
    g.done = true; gStep(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? "left" : "right") : (dy < 0 ? "up" : "down"));
  });
  on(gscr, "pointerup", e => { const g = gst.get(e.pointerId); gst.delete(e.pointerId); if (g && !g.done && performance.now() - g.t < 700) gStep("up"); });
  on(gscr, "pointercancel", e => { gst.delete(e.pointerId); });
  on(document.getElementById("arcpause"), "click", () => arcPause(true));
  const scr = document.getElementById("climbscr");
  on(scr, "pointerdown", e => { if (e.pointerType === "touch" && !scr.classList.contains("touch")) { scr.classList.add("touch"); arcFit(); } });
  ["touchstart", "touchmove"].forEach(ev => on(scr, ev, e => { if (!e.target.closest("button")) e.preventDefault(); }, { passive: false }));
  on(window, "resize", () => { clearTimeout(arcFit.t); arcFit.t = setTimeout(() => { arcFit(); updateWhoBadge(); }, 60); });
  ARCK = L;
}

/* ================= effects ================= */
/* PERFECT MATH! coin (Joe t393u, from the approved sketch in ff-perfect-coin): on the chalkboard itself, which stays bright and readable.
   The title slams in along the top with sparkles, a pixel coin spins up just under it with "+1" (only a slight squash, never edge-on),
   the HUD wallet ticks up when the coin lands, and after ~1.2 s the normal win card shows. */
const PCOIN = (() => {
  const F = {
    f7: [".yyyyy.", "yyYyyyy", "yYyyyyy", "yYyyyyy", "yyyyyyy", "yyyyyoy", ".yyyyy."],
    f6: [".yyyyy.", "yyYyyy.", "yYyyyy.", "yYyyyy.", "yyyyyy.", "yyyyoy.", ".yyyyy."],
    b6: [".yyyyy.", ".yyyYyy", ".yyyyYy", ".yyyyYy", ".yyyyyy", ".yoyyyy", ".yyyyy."],
    b7: [".yyyyy.", "yyyyYyy", "yyyyyYy", "yyyyyYy", "yyyyyyy", "yoyyyyy", ".yyyyy."] };
  const STARS = { bigstar: ["...y...", "...y...", "..yyy..", "yyyyyyy", "..yyy..", "...y...", "...y..."], star: ["..y..", ".yyy.", "yyyyy", ".yyy.", "..y.."],
    plus: ["..y..", "..y..", "yyyyy", "..y..", "..y.."], diamond: [".y.", "yyy", ".y."], dot: ["y"] };
  return { F, STARS, CYCLE: ["f7", "f6", "f6", "b6", "b7", "b7", "b6", "f6"], PAL: { y: [255, 210, 63], Y: [243, 198, 90], o: [201, 138, 18] },
    SHINE: [255, 250, 220], OUT: [42, 24, 8], POP: 5 / 24, HOLD: 16 / 24, FADE: 8 / 24, SPIN_DELAY: 0.28, SPIN_RATE: 13 };
})();
function pcCanvas(w, h) { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; }
function pcOutline(src) {   // 1px dark outline on the 8 neighbors of every solid pixel (same as the sketch)
  const w = src.width, h = src.height, sd = src.getContext("2d").getImageData(0, 0, w, h).data;
  const o = pcCanvas(w + 2, h + 2), ox = o.getContext("2d"), od = ox.createImageData(w + 2, h + 2), d = od.data, O = PCOIN.OUT;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (sd[(y * w + x) * 4 + 3] > 127)
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const i = ((y + 1 + dy) * (w + 2) + x + 1 + dx) * 4; if (!d[i + 3]) { d[i] = O[0]; d[i + 1] = O[1]; d[i + 2] = O[2]; d[i + 3] = 255; } }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const s = (y * w + x) * 4; if (sd[s + 3] > 127) { const i = ((y + 1) * (w + 2) + x + 1) * 4; d[i] = sd[s]; d[i + 1] = sd[s + 1]; d[i + 2] = sd[s + 2]; d[i + 3] = 255; } }
  ox.putImageData(od, 0, 0); return o;
}
function pcText(text) {   // the game's pixel font at its native 8px, snapped to solid pixels, 1px top shine, outlined
  const w = 8 * text.length + 2, h = 10, c = pcCanvas(w, h), x = c.getContext("2d");
  x.font = '8px "Arcade MVM", monospace'; x.textBaseline = "top"; x.fillStyle = "#ffd23f"; x.fillText(text, 1, 1);
  const id = x.getImageData(0, 0, w, h), d = id.data, S = PCOIN.SHINE;
  const solid = (xx, yy) => yy >= 0 && d[(yy * w + xx) * 4 + 3] > 110;
  const top = []; for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) top.push(solid(xx, yy) && !solid(xx, yy - 1));
  for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) { const i = (yy * w + xx) * 4;
    if (d[i + 3] > 110) { const c2 = top[yy * w + xx] ? S : PCOIN.PAL.y; d[i] = c2[0]; d[i + 1] = c2[1]; d[i + 2] = c2[2]; d[i + 3] = 255; } else d[i + 3] = 0; }
  x.putImageData(id, 0, 0); return pcOutline(c);
}
function pcRows(rows, col, shineX) {
  const h = rows.length, w = rows[0].length, c = pcCanvas(w, h), x = c.getContext("2d"), id = x.createImageData(w, h), d = id.data;
  rows.forEach((r, y) => { for (let i = 0; i < w; i++) { const ch = r[i]; if (ch === ".") continue;
    let p = col || PCOIN.PAL[ch];
    if (shineX != null && Math.abs(i - shineX) < 0.55 && ch !== "o") { const t = Math.abs(i - shineX) < 0.45 ? 0.4 : 0.22; p = p.map((v, k) => Math.round(v + (PCOIN.SHINE[k] - v) * t)); }
    const j = (y * w + i) * 4; d[j] = p[0]; d[j + 1] = p[1]; d[j + 2] = p[2]; d[j + 3] = 255; } });
  x.putImageData(id, 0, 0); return c;
}
function pcCoin(g) {
  const t = g - PCOIN.SPIN_DELAY, key = t <= 0 ? "f7" : PCOIN.CYCLE[Math.floor(t * PCOIN.SPIN_RATE) % PCOIN.CYCLE.length];
  const ph = (g * 2.2) % 1.25, sx = ph < 0.65 ? 1.2 + ph / 0.65 * 4.6 : null;
  return pcOutline(pcRows(PCOIN.F[key], null, sx));
}
let pcStarCache = {};
function pcStar(kind, col) { const k = kind + col; return pcStarCache[k] || (pcStarCache[k] = pcRows(PCOIN.STARS[kind], col)); }
if (document.fonts && document.fonts.load) document.fonts.load('8px "Arcade MVM"').catch(() => {});
function perfectCoinFx(done) {   // Joe t400u/t403u: ONE announcement: PERFECT MATH! over "+1,000 POINTS + [coin]"; floats up and fades in, ~2 s readable, fades out, then the card
  const pl = $("#plaque");
  const land = () => {
    G.coinLag = 0; G.ptsLag = 0; renderHud(); renderPts(true);   // wallet +1 and the score jump together, with the one coin sound
    const hw = $("#h-wal"); if (hw) { hw.classList.remove("bump"); void hw.offsetWidth; hw.classList.add("bump"); }
  };
  if (!ANIM || !pl || !pl.clientWidth) { SFX.coin(); land(); done(); return; }
  const still = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);   // reduced motion: no float, no spin, no sparkles, just a fade
  const W = pl.clientWidth, H = pl.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
  const cv = pcCanvas(Math.round(W * dpr), Math.round(H * dpr)); cv.id = "pcoin"; cv.setAttribute("aria-hidden", "true"); pl.appendChild(cv);
  const x = cv.getContext("2d");
  const title = pcText("PERFECT MATH!"), pts = pcText("+1,000 POINTS +");
  const tag = $("#tag"); if (tag) tag.style.visibility = "hidden";   // the small mastery tag would peek through the glow
  // sizes: title 5 px per pixel on a ~724 px board; the line under it (text 0.7x, coin 1.4x)
  // sizes: title 5 px per pixel on a ~724 px board, the line under it (text 0.7x, coin 1.25x); shrink until the whole message clears the
  // top of the equation's digits with a gap, whatever the answer's width (a short answer sits right under the coin)
  const eqEl = $("#eq"), pr = pl.getBoundingClientRect(), er = eqEl && eqEl.firstChild ? eqEl.getBoundingClientRect() : null;
  const efs = (eqEl && parseFloat(eqEl.style.fontSize)) || 60, base = Math.max(3, H * 0.012);
  let inkDrop = efs * 0.1;   // where the digits' ink starts below the equation box top: measured with the equation's own font, else a safe guess
  try { const cs = getComputedStyle(eqEl), mx = pcCanvas(4, 4).getContext("2d"); mx.font = cs.fontWeight + " " + efs + "px " + cs.fontFamily; mx.textBaseline = "top";
    const m = mx.measureText("0123456789"); if (m.actualBoundingBoxAscent != null && isFinite(m.actualBoundingBoxAscent)) inkDrop = Math.max(0, -m.actualBoundingBoxAscent); } catch (e) {}
  const glyphTop = er ? er.top - pr.top + inkDrop : H * 0.4;
  let u = W / 145, tS, cS, pS, k;
  for (;;) {
    tS = Math.max(1, Math.round(u)); cS = Math.max(2, Math.round(u * 1.25)); pS = Math.max(2, Math.round(u * 0.85)); k = u / 5;
    if (base + 6 * k + title.height * tS + 2 * k + 9 * cS + 8 <= glyphTop || u <= 1.5) break;
    u -= 0.25;
  }
  const IN = 0.25, HOLD = 2.0, OUT = 0.3, T = IN + HOLD + OUT, RISE = 26 * k, DRIFT = 6 * k, t0 = performance.now();
  let landed = false, fin = false;
  const eOut = t => 1 - (1 - t) * (1 - t), eIn = t => t * t, cl = t => t < 0 ? 0 : t > 1 ? 1 : t;
  const blit = (img, cx, cy, s, a) => { if (a <= 0.01) return; x.globalAlpha = a; const w = img.width * s, h = img.height * s; x.drawImage(img, Math.round(cx - w / 2), Math.round(cy - h / 2), Math.round(w), Math.round(h)); };
  const end = () => { fin = true; cv.remove(); if (tag) tag.style.visibility = ""; };
  const frame = () => {
    if (fin) return;
    const g = Math.max(0, Math.min(T, (performance.now() - t0) / 1000));
    const op = g < IN ? eOut(cl(g / IN)) : g < IN + HOLD ? 1 : 1 - eIn(cl((g - IN - HOLD) / OUT));
    const dy = still ? 0 : (g < IN ? RISE * (1 - eOut(cl(g / IN))) : 0) - DRIFT * cl((g - IN) / (HOLD + OUT));   // a quick float up, then a very slight drift
    x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H); x.imageSmoothingEnabled = false; x.globalAlpha = 1;
    const coin = pcCoin(still ? 0 : g * 1.3 + 0.05);
    const tw = title.width * tS, th = title.height * tS, cw = coin.width * cS, ch = coin.height * cS, pw = pts.width * pS, gap = 4 * k;
    const rowW = pw + gap + cw, contH = th + 2 * k + ch, cx = W / 2, top = base + DRIFT + dy, cy = top + contH / 2;
    const gr = x.createRadialGradient(cx, cy, 0, cx, cy, Math.max(tw, rowW) * 0.62);
    gr.addColorStop(0, "rgba(255,210,63,0.38)"); gr.addColorStop(0.55, "rgba(255,210,63,0.17)"); gr.addColorStop(1, "rgba(255,210,63,0)");
    x.globalAlpha = op; x.fillStyle = gr; x.save(); x.translate(cx, cy); x.scale(1.25, 0.62); x.translate(-cx, -cy); x.fillRect(cx - tw, cy - tw, tw * 2, tw * 2); x.restore();
    blit(title, cx, top + th / 2, tS, op);
    const ry = top + th + 2 * k + ch / 2, lx = cx - rowW / 2;
    blit(pts, lx + pw / 2, ry, pS, op);
    blit(coin, lx + pw + gap + cw / 2, ry, cS, op);
    if (!still) {   // a short sparkle burst as it lands
      const kinds = ["bigstar", "star", "plus", "diamond", "dot", "star"], scs = [3, 2, 2, 2, 3, 2], cols = [PCOIN.SHINE, PCOIN.PAL.y, [255, 255, 255], PCOIN.PAL.Y, PCOIN.SHINE, PCOIN.PAL.y];
      for (let i = 0; i < 18; i++) {
        const seed = (i * 17 + 13) * 0.173, ang = i / 18 * Math.PI * 2 + 0.35 * Math.sin(i * 1.7), speed = (80 + (i * 37 % 70)) * k, delay = IN * 0.6 + (i % 5) * 0.02, life = 0.6 + (i % 4) * 0.05, loc = g - delay;
        if (loc < 0 || loc > life) continue;
        const uu = loc / life, dist = speed * eOut(Math.min(1, uu * 1.15)), a = (1 - eIn(uu)) * (0.55 + 0.45 * Math.sin(loc * 22 + seed * 10));
        const s0 = scs[i % 6] * k, s1 = uu < 0.7 ? s0 : Math.max(k, s0 * (1 - (uu - 0.7) / 0.3));
        blit(pcStar(kinds[i % 6], cols[i % 6]), cx + Math.cos(ang) * dist * 1.3, cy + Math.sin(ang) * dist * 0.8 - 10 * k * uu, Math.max(1, Math.round(s1)), a);
      }
    }
    x.globalAlpha = 1;
    if (!landed && g >= IN) { landed = true; SFX.coin(); land(); }
    if (g >= T) { end(); done(); return; }   // Joe t404u: the card pops on only after the message has fully faded
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  setTimeout(() => { if (!fin) { end(); if (!landed) { SFX.coin(); land(); } done(); } }, T * 1000 + 900);   // a hidden tab never strands the win card
}
function confetti(x, y, n) {
  if (!ANIM || !document.body.animate) return;
  const cols = ["#f4b400", "#3a72d8", "#2f9a5a", "#e2543e", "#9b59d0", "#16a3a8"];
  for (let i = 0; i < n; i++) {
    const c = document.createElement("div"); c.className = "confetti"; c.style.left = x + "px"; c.style.top = y + "px"; c.style.background = cols[i % cols.length];
    document.body.appendChild(c);
    const ang = Math.random() * Math.PI * 2, sp = 120 + Math.random() * 260, dx = Math.cos(ang) * sp, dy = Math.sin(ang) * sp - 160;
    c.animate([{ transform: "translate(0,0) rotate(0)", opacity: 1 }, { transform: "translate(" + dx + "px," + (dy + 420) + "px) rotate(" + (Math.random() * 900 - 450) + "deg)", opacity: 0 }],
      { duration: 1100 + Math.random() * 700, easing: "cubic-bezier(.15,.6,.4,1)" }).onfinish = () => c.remove();
  }
}
// Kid-friendly explosion: the numbers fly apart, sparks burst out, "BOOM!" pops. No gore.
function explode(done) {
  const eq = $("#eq"), pl = $("#plaque"), r = eq.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  G.exploding = true;
  if (!ANIM || !document.body.animate) { G.exploding = false; done(); return; }
  const fs = parseFloat(eq.style.fontSize) || 60, color = getComputedStyle(eq).color;
  Array.from(eq.children).forEach(el => {
    const b = el.getBoundingClientRect(), d = document.createElement("div"); d.className = "flyd"; d.textContent = el.textContent;
    d.style.left = b.left + "px"; d.style.top = b.top + "px"; d.style.fontSize = fs + "px"; d.style.color = color;
    document.body.appendChild(d); el.classList.add("gone");
    const dx = (b.left + b.width / 2 - cx) * 2.2 + (Math.random() * 120 - 60), dy = -120 - Math.random() * 180;
    d.animate([{ transform: "translate(0,0) rotate(0) scale(1)", opacity: 1 }, { transform: "translate(" + dx + "px," + dy + "px) rotate(" + (Math.random() * 720 - 360) + "deg) scale(.3)", opacity: 0 }],
      { duration: 700, easing: "cubic-bezier(.2,.7,.3,1)" }).onfinish = () => d.remove();
  });
  const cols = ["#ffffff", "#ffd43b", "#ffb627", "#ff5a1f", "#ff8a3d", "#fff3b0"];
  for (let i = 0; i < 46; i++) {
    const s = document.createElement("div"), sz = 6 + Math.random() * 14; s.className = "spark";
    s.style.cssText = "left:" + (cx - sz / 2) + "px;top:" + (cy - sz / 2) + "px;width:" + sz + "px;height:" + sz + "px;background:" + cols[i % cols.length] + ";box-shadow:0 0 " + sz + "px " + cols[i % cols.length];
    document.body.appendChild(s);
    const a = Math.random() * Math.PI * 2, sp = 90 + Math.random() * Math.min(innerWidth, 520) * 0.55;
    s.animate([{ transform: "translate(0,0) scale(1)", opacity: 1 }, { transform: "translate(" + Math.cos(a) * sp + "px," + Math.sin(a) * sp + "px) scale(.2)", opacity: 0 }],
      { duration: 550 + Math.random() * 450, easing: "cubic-bezier(.1,.8,.3,1)" }).onfinish = () => s.remove();
  }
  const bm = document.createElement("div"); bm.className = "boom"; bm.textContent = "BOOM!"; bm.style.fontSize = Math.max(36, Math.min(fs * 0.9, 88)) + "px";
  bm.style.left = cx + "px"; bm.style.top = cy + "px"; document.body.appendChild(bm);
  bm.animate([{ transform: "translate(-50%,-50%) scale(.2) rotate(-12deg)", opacity: 0 }, { transform: "translate(-50%,-50%) scale(1.15) rotate(4deg)", opacity: 1, offset: .35 }, { transform: "translate(-50%,-50%) scale(1) rotate(0)", opacity: 0 }],
    { duration: 820, easing: "ease-out" }).onfinish = () => bm.remove();
  pl.animate([{ transform: "translate(0,0)" }, { transform: "translate(-8px,4px)" }, { transform: "translate(7px,-5px)" }, { transform: "translate(-4px,3px)" }, { transform: "translate(0,0)" }], { duration: 360 });
  setTimeout(() => { G.exploding = false; done(); }, 820);
}

/* ================= Round 11: the Final Duel (4 levels, a lightning round) =================
   A sword fight with Pete across four places, powered by the facts Rex hasn't mastered yet (the Mixed pool; when every
   fact is mastered it drills a mixed review of all of them). Joe 2026-12-01: "a full 4-level affair ... each time Rex
   loses he has to start over. Each time Pete loses he recovers himself and runs off screen with Rex following him ...
   a lightning round getting faster each level - I want it to be difficult."
     Level 1 The Flat Rock -> 2 The Fallen Log -> 3 The Hilltop -> 4 The Rowboat (Pete into the drink, the ending).
   How fast Rex answers decides the move, and every level is faster (DUEL_LEVELS below, easy to tune):
     wrong, or no answer by CLASH_SECS -> Pete strikes, Rex steps back 1     STRIKE_SECS..CLASH_SECS -> clash, nobody moves
     SPIN_SECS..STRIKE_SECS -> Rex strikes, Pete steps back 1              under SPIN_SECS -> spin move, Pete steps back 1
     3 right in a row in under FLIP_SECS total -> flip, Pete steps back 1 (replaces that 3rd answer's move)
   3 steps back and Rex goes over the edge: he loses a life and replays the SAME level (Joe 2026-12-02); on his last
   life he loses it and the math minute comes first, then the SAME duel level again (Joe t612u: 41-44 save progress per level like 1-40). FWD_WIN steps forward and
   Pete loses the level: on levels 1-3 Rex knocks him off the rock / log / hilltop (no splash), he picks himself up and
   runs off to the right with Rex after him, and the next level opens with Pete (then Rex) running in from the left,
   so the chase reads across screens; only at level 4 does Pete tumble into the lagoon. Answers are graded like a
   math minute (2 s or less = a mastery step, 3 explode a fact); a timeout leaves the fact's color alone. */
const DUEL = { SPIN_SECS: 1, STRIKE_SECS: 2, CLASH_SECS: 3, FLIP_RUN: 3, FLIP_SECS: 5, BACK_LOSE: 3, FWD_WIN: 5, ANIM: 1 };
const DUEL_LEVELS = [
  { key: "rock", name: "The Flat Rock", SPIN_SECS: 1.0, STRIKE_SECS: 2.0, CLASH_SECS: 3.0, FLIP_SECS: 5.0, FWD_WIN: 6, ANIM: 1.0, water: true,
    intro: "AVAST! YE'LL NEVER\nGET ME RUBIES!", runoff: "YE CAN'T\nCATCH ME!", rexRun: "COME BACK\nHERE, PETE!", knock: "off the flat rock", msg: "After him!" },
  { key: "log", name: "The Fallen Log", SPIN_SECS: 0.85, STRIKE_SECS: 1.65, CLASH_SECS: 2.5, FLIP_SECS: 4.2, FWD_WIN: 6, ANIM: 0.9, water: true,
    intro: "YE'LL BE\nSORRY, LAD!!", runoff: "CATCH ME\nIF YE CAN!", rexRun: "COME BACK\nHERE, PETE!", knock: "off the log", msg: "He's up and running for the hilltop. After him!" },
  { key: "hill", name: "The Hilltop", SPIN_SECS: 0.7, STRIKE_SECS: 1.3, CLASH_SECS: 2.0, FLIP_SECS: 3.4, FWD_WIN: 6, ANIM: 0.8, water: false,
    intro: "KING OF THE\nHILL, THAT BE ME!", runoff: "I'LL ESCAPE\nYET!", rexRun: "OH, NO\nYOU DON'T!!", knock: "off the hilltop" },
  { key: "boat", name: "The Rowboat", SPIN_SECS: 0.55, STRIKE_SECS: 1.0, CLASH_SECS: 1.6, FLIP_SECS: 2.8, FWD_WIN: 6, ANIM: 0.7, water: true,
    intro: "GET OFF\nMY BOAT!" }
];
const DUEL_N = DUEL_LEVELS.length;
const duelLevelNo = lv => G.part === 2 && !(G.D && G.D.bike) ? "+" + (40 + lv) : (G.part === 2 ? 85 : E.STOPS * E.LEVELS) + lv;   // Joe t635u: Part 2 Castle Duel shows +41-+44   // Part 2's castle duel: levels 86-89   // Joe t286u: the duel's levels are 41-44 (straight on from the 40 arcade levels)
// Joe 2026-12-02 pm: the start of every duel level went by too fast to read. The opening words (Pete's line, the level name, SWORDS UP!) now stay up 2 s (120 frames) longer; a tap, click or Space/Enter skips it.
const DUEL_OPEN_EXTRA = 120, DUEL_INTRO_FRAMES = 110 + DUEL_OPEN_EXTRA, DUEL_ENTER_FRAMES = 150 + DUEL_OPEN_EXTRA;
function duelSkipOpening() { const D = G.D, a = D && D.anim; if (!a || (a.kind !== "intro" && a.kind !== "enter") || a.t < 24 || G.overlay) return false; a.t = a.dur - 1; return true; }
// Joe 2026-12-02 t256/t257: "just shorten the rock or log or whatever". Each surface now ends right at Pete's feet at the winning spot
// (Pete stands at duelX(FWD_WIN) + DUEL_GAP = 158 / 174 / 174 / 190), so he goes over from the very edge. DUEL_EDGE is that right edge.
const DUEL_EDGE = { rock: 161, log: 177, hill: 177, boat: 193 };
const DUEL_LAND = { rock: 186, log: 196, hill: 194 };
// Joe 2026-12-02 t259: on the rowboat (level 4) the boat drifts during the fight: a gentle rock plus a slow drift right, away from the dock,
// easing out to DUEL_DRIFT px, so whoever goes over the side falls into open water. D.bt counts fight frames on the rowboat (not the run-in).
const DUEL_DRIFT = 22, DUEL_DOCK_END = 32, DUEL_STERN = 43;
function duelBoatOx(D) { const t = (D && D.bt) || 0; return DUEL_DRIFT * (1 - Math.exp(-t / 900)) + 1.5 * Math.sin(t / 45) * Math.min(1, t / 60); }   // where Pete lands when Rex knocks him off (levels 1-3), just past the edge
function duelGround(key, x) {   // the walking height at x on each level (the rock and log have a low bank at the right, the log a bank at the left, the hill slopes both ways)
  const sm = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u);
  if (key === "rock") return DUEL_DECK + 8 * sm((x - DUEL_EDGE.rock - 1) / 10);
  if (key === "log") return DUEL_DECK + 8 * sm((x - DUEL_EDGE.log - 1) / 10);
  if (key === "hill") return DUEL_DECK + (x < 36 ? (36 - x) * 0.9 : x > DUEL_EDGE.hill ? (x - DUEL_EDGE.hill) * 0.9 : 0);
  return DUEL_DECK;
}
const duelCfgFor = lv => Object.assign({}, DUEL, DUEL_LEVELS[Math.max(1, Math.min(DUEL_N, lv || 1)) - 1], { lv: Math.max(1, Math.min(DUEL_N, lv || 1)) });
const duelCfg = () => duelCfgFor(G.D ? G.D.lv : 1);
const DUEL_W = 224, DUEL_H = 96, DUEL_DECK = 66;
const DUEL_GAP = 14, DUEL_MISS = 3;   // each fighter stands DUEL_GAP px from the middle of the fight; a thrust's point stays DUEL_MISS px short of the other fighter (Joe 2026-12-02)
// Joe 2026-12-02 pm (t193u, too easy): Pete needs 6 pushes on every level (was 3 / 4 / 4 / 5), and the timings tighten (spin / strike / Pete strikes / flip: L2 0.85 / 1.65 / 2.5 / 4.2, L3 0.7 / 1.3 / 2.0 / 3.4, L4 0.55 / 1.0 / 1.6 / 2.8; L1 unchanged). The arena doesn't grow: each level's track
// still runs from Rex's edge (x 48) to the same far end as before (x 144 / 160 / 160 / 176: the rock's, log's and hill's edges and the boat's bow), so the steps just get smaller.
const DUEL_SPAN = [96, 112, 112, 128];
function duelX(p, lv) { const li = Math.max(1, Math.min(DUEL_N, lv || (G.D && G.D.lv) || DUEL_N)) - 1; return 48 + (p + DUEL.BACK_LOSE) * DUEL_SPAN[li] / (DUEL.BACK_LOSE + DUEL_LEVELS[li].FWD_WIN); }   // middle of the fight at spot p (-3 .. FWD_WIN)
function duelMoveFor(secs, ok, run, cfg) {   // pure: which move an answer makes (run = this answer's time plus the right answers just before it)
  const C = cfg || DUEL;
  if (!ok) return "pete";
  if (run.length >= C.FLIP_RUN && run.slice(-C.FLIP_RUN).reduce((a, b) => a + b, 0) < C.FLIP_SECS) return "flip";
  return secs < C.SPIN_SECS ? "spin" : secs < C.STRIKE_SECS ? "rex" : secs < C.CLASH_SECS ? "clash" : "pete";
}
const DUEL_STEP = { pete: -1, timeout: -1, clash: 0, rex: 1, spin: 1, flip: 1 };
const DUEL_LABEL = { pete: "PETE STRIKES!", timeout: "TOO SLOW!", clash: "CLACK!", rex: "STRIKE!", spin: "SPIN MOVE!", flip: "FLIP!" };
function duelScreen(opts) {
  const J = Progress.J;
  if (!(J.lives > 0)) { J.phase = "math"; Progress.save(); return mapScreen(); }   // never start the duel at 0 lives: its math minute comes first
  arcCleanup(); overlay(null); cine(null); clearTimeout(loseScreen.t); syncFromJourney();
  hold("menu", false); hold("pause", false); hold("fx", false); hold("boom", false); G.R = null; G.cur = null; G.busy = true;
  document.body.classList.add("duel");
  let cv = document.getElementById("duelcv");
  if (!cv) { cv = document.createElement("canvas"); cv.id = "duelcv"; cv.width = DUEL_W; cv.height = DUEL_H; }
  // Joe 2026-12-02: "get the numbers closer to the swordfight, so we can see both". The problem board sits IN the scene, in the sky right
  // above the two fighters (it slides along with the fight), so the eyes stay on the action while typing. It hides between problems
  // (intro, level changes, falls) so the speech bubbles show.
  let wrap = document.getElementById("duelwrap");
  if (!wrap) { wrap = document.createElement("div"); wrap.id = "duelwrap"; $("#stage").insertBefore(wrap, $("#plaque")); }
  wrap.appendChild(cv); wrap.appendChild($("#plaque")); duelFit();
  if (!duelScreen.skipBound) { duelScreen.skipBound = true; document.addEventListener("pointerdown", e => { if (G.D && e.target.closest && e.target.closest("#duelwrap")) duelSkipOpening(); }); document.addEventListener("keydown", e => { if ((e.key === " " || e.key === "Enter") && duelSkipOpening()) e.preventDefault(); }); }
  const b = ArcadeKit.pixelFont(cv.getContext("2d")); b.imageSmoothingEnabled = false;
  // Joe t612u: levels 41-44 save progress per level like every earlier level, so the real Part 1 duel opens at the saved level
  // (the Arcade Test and Part 2 keep their own entry level)
  const savedLv = (!DUELT && G.part !== 2 && J.stop === E.END_STOP) ? Math.max(1, Math.min(DUEL_N, J.level | 0 || 1)) : 1;
  const lv = Math.max(1, Math.min(DUEL_N, (opts && opts.lv) || savedLv)), fromLevel = lv > 1;
  if (!DUELT && G.part !== 2 && J.stop === E.END_STOP && !J.done) J.level = lv;   // QA / teacher entry at a level: that level is where Rex stands now
  G.D = { lv, best: lv, p: 0, from: 0, run: [], anim: null, phase: "intro", f: 0, b, cv, lives: J.lives, drip: 0,
    stats: { answers: 0, right: 0, quick: 0, conquered: 0, spins: 0, flips: 0, strikes: 0, clashes: 0, hits: 0, timeouts: 0, splashes: 0, levels: 0, restarts: 0 } };
  duelAria();
  renderEq(); renderConq(); duelHeader(); duelHint();
  // a test entry at level 2-4 opens the way real play does between levels (Pete and Rex run in), not the level-1 intro
  if (fromLevel) { G.D.phase = "enter"; duelAnim("enter", DUEL_ENTER_FRAMES, () => { G.D.phase = "fight"; duelNext(); }); }
  else duelAnim("intro", DUEL_INTRO_FRAMES, () => { G.D.phase = "fight"; duelNext(); });
  cancelAnimationFrame(duelScreen.raf);
  const loop = () => { if (!G.D) return; if (!G.D.manual) duelStep(); duelDraw(); duelScreen.raf = requestAnimationFrame(loop); };
  duelScreen.raf = requestAnimationFrame(loop);
}
// size the scene to the stage: as big as fits (the problem board is inside it now, so the scene gets the room the board had)
function duelFit() {
  const wrap = document.getElementById("duelwrap"), cv = document.getElementById("duelcv"), st = $("#stage"); if (!wrap || !cv || !st) return;
  const cs = getComputedStyle(st), pw = st.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const other = [$("#msg"), $("#conq")].reduce((n, el) => n + (el ? el.offsetHeight : 0), 0) + 3 * (parseFloat(cs.rowGap) || 10);
  const ph = st.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - other;
  if (G.D && G.D.bike) { p2BikeFit(); fitEq(); return; }   // Joe t576u: Bike Hill fills the whole play panel (part2-part.js)
  const dh = DUEL_H, w = Math.max(200, Math.min(pw, ph * DUEL_W / dh)), h = w * dh / DUEL_W;   // (the Bike Hill scene is taller, Joe t554u)
  wrap.style.width = Math.round(w) + "px"; wrap.style.height = Math.round(h) + "px"; fitEq();
}
// the board follows the middle of the fight (eased by CSS) and hides when there's no problem to answer
function duelBoard(show, mid, lift) {
  const pl = $("#plaque"); if (!pl) return;
  if (pl.classList.contains("noq") === show) pl.classList.toggle("noq", !show);
  const left = Math.max(28, Math.min(72, mid / DUEL_W * 100)).toFixed(1) + "%"; if (pl.style.left !== left) pl.style.left = left;
  // Joe 2026-12-02 t255: during Rex's flip the board rises with him (up as he goes up, down as he lands) so it is never in front of him.
  // It rises its own height (enough to clear the top of the somersault); if the stage has no room above the scene for that, it rises
  // what it can and shrinks (to no less than 70%, from its top edge) so its bottom still clears Rex, then it is restored when he lands.
  let tf = "";
  if (show && lift > 0.001) {
    const h = pl.offsetHeight, wrap = pl.parentElement, st = $("#stage");
    const room = Math.max(0, (wrap && st ? wrap.getBoundingClientRect().top - st.getBoundingClientRect().top : 0) + pl.offsetTop - 2);
    const want = lift * h, rise = Math.min(want, room), sc = rise >= want ? 1 : Math.max(0.7, (h - want + rise) / h);
    tf = "translateX(-50%) translateY(" + (-rise).toFixed(1) + "px)" + (sc < 1 ? " scale(" + sc.toFixed(3) + ")" : "");
  }
  if (pl.style.transform !== tf) { pl.style.transform = tf; pl.style.transformOrigin = tf ? "50% 0" : ""; }
}
function duelAria() { const D = G.D; if (D) D.cv.setAttribute("aria-label", "Face off level " + duelLevelNo(D.lv) + ": Rex and Pirate Pete sword-fight on " + DUEL_LEVELS[D.lv - 1].name.toLowerCase()); }
function duelHint() {
  const C = duelCfg();
  setMsg(questLevelLabel(E.END_STOP, C.lv) + ": answer fast to push Pete back. Too slow and he strikes!", "good");   // Joe: kids never see back-end timings (was "under 2 s ... strikes at 3 s")
}
// QA / teacher preview: jump the running duel to level n (1-4), Pete and Rex run in and it's swords up
function duelGoLevel(n) {
  const D = G.D; if (!D) return;
  D.lv = Math.max(1, Math.min(DUEL_N, n || 1)); D.best = Math.max(D.best, D.lv); D.p = 0; D.from = 0; D.run = []; D.phase = "enter"; D.bt = 0; G.cur = null; G.busy = true;
  renderEq(); duelAria(); duelHeader(); duelHint();
  duelAnim("enter", DUEL_ENTER_FRAMES, () => { D.phase = "fight"; duelNext(); });
}
function duelStop(keepTest) {   // keepTest: the Arcade Test duel is won and goes to Mission Accomplished + the ending; the real save is put back when that ends
  if (!keepTest) duelTestRestore();
  cancelAnimationFrame(duelScreen.raf); G.D = null; G.busy = false; document.body.classList.remove("duel");
  const cv = document.getElementById("duelcv"); if (cv) cv.remove();
  const pl = $("#plaque"), wrap = document.getElementById("duelwrap"); if (pl) { pl.style.top = ""; pl.style.width = ""; pl.style.height = ""; pl.style.opacity = ""; }
  if (wrap) { $("#stage").insertBefore(pl, wrap); wrap.remove(); }
  pl.classList.remove("noq"); pl.style.left = ""; pl.style.transform = ""; pl.style.transformOrigin = ""; fitEq();
}
function duelHeader() {
  const D = G.D; if (!D) return;
  $("#h-lvname").textContent = questLevelLabel(E.END_STOP, D.lv);
  $("#h-level").textContent = "♥ " + Progress.J.lives; renderHud();
  renderPts(); duelTimer();
}
function duelTimer() {
  const el = $("#h-time"), c = G.cur, D = G.D; if (!D) return;
  const lim = duelCfg().CLASH_SECS;
  const left = c && !c.fixed ? Math.max(0, lim - (gnow() - c.t0) / 1000) : lim;
  el.querySelector(".tv").textContent = left < 1 && left > 0 ? left.toFixed(1) : String(Math.ceil(left));
  el.style.setProperty("--p", (left / lim).toFixed(4));
  el.classList.toggle("warn", left <= lim * 0.6 && left > lim * 0.3); el.classList.toggle("danger", left <= lim * 0.3); el.classList.toggle("paused", holds.has("pause"));
  el.setAttribute("aria-label", Math.ceil(left) + " seconds to strike");
}
function duelAnim(kind, dur, done) { G.D.anim = { kind, t: 0, dur, done }; }
function duelStep() {   // one 60 fps frame: animations and their follow-ups
  const D = G.D; if (!D || holds.has("pause")) return;
  D.f++; if (D.drip > 0) D.drip--;
  if (D.lv === DUEL_N && D.phase !== "enter" && D.phase !== "intro" && D.phase !== "win" && D.phase !== "done" && D.phase !== "runoff") D.bt = (D.bt || 0) + 1;   // the rowboat drifts (duelBoatOx)
  const a = D.anim; if (!a) return;
  a.t++;
  if (a.kind === "lose" && a.t === 40 && !D.finalAway) SFX.splash();
  if (a.kind === "win" && a.t === 40) SFX.splash();
  if (a.kind === "runoff" && a.t === 34) SFX.bump();
  if (a.kind === "runoff" && a.t === 78) SFX.squawk && SFX.squawk();
  if (a.kind === "runoff" && (a.t === 98 || a.t === 112)) SFX.step();
  if (a.kind === "enter" && (a.t === 10 || a.t === 24 || a.t === 38 || a.t === 52)) SFX.step();
  if (a.kind === "enter" && a.t === 64) SFX.level();
  if (a.t === 1 && a.kind === "spin") SFX.spin();
  if (a.t === 1 && a.kind === "rex") SFX.swish();
  if (a.t === 1 && a.kind === "clash") SFX.clang();
  if (a.t === 1 && a.kind === "pete") { SFX.log.push("bump"); SFX.bump(); }
  if (a.t === 1 && a.kind === "flip") SFX.flip();
  if (a.t === 1 && a.kind === "timeout") SFX.lunge();
  if (a.t >= a.dur) { D.anim = null; if (a.done) a.done(); }
}
function duelNext() {   // the next fact (unmastered ones first; a mixed review once all are mastered)
  const D = G.D; if (!D) return;
  const f = E.pick(G.st, G.pool, G.rng, G.poolKey);
  G.cur = { f, pos: f.pos, t0: gnow(), entry: "", graded: false, wrongs: 0, step: f.review ? 0 : (G.st.m[f.id] || 0), fixed: null, review: !!f.review };
  G.busy = false; renderEq(); renderMast(); duelTimer();   // renderMast: mixed duels switch the meter to this problem's operation
}
function duelSubmit() {
  const c = G.cur, D = G.D; if (!c || !D || D.phase !== "fight" || G.busy || G.overlay || c.entry === "") return;
  const C = duelCfg();
  const v = +c.entry, secs = (gnow() - c.t0) / 1000, ok = E.check(c.f, c.pos, v);
  G.lastSecs = secs; D.stats.answers++;
  const g = E.grade(G.st, c.f.id, ok, secs, G.rng); c.graded = true; c.result = g; Progress.save();
  if (ok) { D.run.push(secs); D.stats.right++; if (g.kind === "quick") D.stats.quick++; } else D.run = [];
  const move = duelMoveFor(secs, ok, D.run, C); if (move === "flip") D.run = [];
  D.dblNext = DUEL_STEP[move] > 0 && duelAdvanced(c.f);
  const dblTwice = D.dblNext && D.p + 1 < C.FWD_WIN;   // one space from the edge the first push already wins: no second push, so no "twice"   // Joe t607u: an advanced fact pushed in time counts double
  c.fixed = ok ? c.entry : String(E.answerOf(c.f, c.pos)); c.entry = "";
  if (!g.review && (g.kind === "quick" || g.kind === "slow" || g.kind === "wrong")) c.step = Math.min(2, g.step);
  renderEq(); flashPlaque(!ok ? "no" : g.kind === "quick" && !g.review ? (g.exploded || g.step >= 2 ? "up2" : "up1") : "ok");
  // Joe: kids never see back-end timings, so no seconds in these (the move itself shows how fast it was)
  setMsg(!ok ? "✗ The answer is " + E.answerOf(c.f, c.pos) + ". Pete strikes!" : move === "flip" ? (dblTwice ? "🤸 Flip! 3 in a row, fast! Double strike! Pete steps back twice." : "🤸 Flip! 3 in a row, fast! Pete steps back.") : move === "spin" ? (dblTwice ? "🌀 Spin move! Double strike! Pete steps back twice." : "🌀 Spin move! Pete steps back.") :
    move === "rex" ? (dblTwice ? "⚔️ Double strike! Boom, boom! Pete steps back twice." : "⚔️ Strike! Pete steps back.") : move === "clash" ? "🛡️ Clash! Answer faster to push Pete back." : "Too slow! Pete strikes!", ok && move !== "pete" && move !== "clash" ? "quick" : ok ? "good" : "bad");
  if (!ok) haptic([30, 40, 30]);   // the duel has its own move sounds (played as each move starts); no math streak tones or buzzer here
  if (g.exploded) { D.stats.conquered++; SFX.boom(); renderConq(); explode(() => {}); Progress.earn(E.PTS.EXPLODE, null, "#plaque", "explode"); noteOpMastery(); }
  const mp = Progress.best.done ? 0 : E.duelPoints(move); if (mp) Progress.earn(mp, null, "#duelcv", DUEL_LABEL[move].replace("!", "").toLowerCase());
  duelMove(move);
  instantOpm();   // Joe t557u: a mastery celebration due from this answer plays right now, mid-fight; the duel is frozen under it and carries on after
}
function duelTimeout() {   // no answer in time: Pete strikes; the fact keeps its color and goes back into the bag
  const c = G.cur, D = G.D; if (!c || !D) return;
  D.stats.answers++; D.stats.timeouts++; D.run = [];
  if (!c.review && G.st.bag) G.st.bag.splice(Math.floor(G.rng() * (G.st.bag.length + 1)), 0, c.f.id);
  c.fixed = String(E.answerOf(c.f, c.pos)); c.entry = ""; renderEq(); flashPlaque("no");   // (Pete's lunge brings its own sound)
  setMsg("⏰ Too slow! The answer is " + E.answerOf(c.f, c.pos) + ". Pete strikes!", "bad");
  duelMove("timeout");
}
// Joe t607u / t608u: once an operation's first way is mastered its advanced facts (2nd way "__ + 2 = 4", 3rd way "2 + __ = 4", and Part 2's
// three-number problems) come up in the duel, which made mastering a disadvantage. A push on an advanced fact now pushes Pete back TWO spaces,
// shown as two separate pushes, boom, boom: the normal move, then a quick second strike. If the first push already wins the level, it ends there.
const duelAdvanced = f => !!f && (f.form === "B" || !!f.tri || f.form === "T");
const DUEL_DBL2_FRAMES = 30;   // the second push is a quick strike (a normal strike is 44 frames), so the combo stays snappy
function duelMove(move) {
  const D = G.D, C = duelCfg(); G.busy = true;
  D.from = D.p; D.p += DUEL_STEP[move]; D.dbl = 0;
  const k = { flip: "flips", spin: "spins", rex: "strikes", clash: "clashes", pete: "hits", timeout: "hits" }[move]; D.stats[k]++;
  const dbl = DUEL_STEP[move] > 0 && duelAdvanced(G.cur && G.cur.f);
  if (dbl) D.dbl = 1;
  duelAnim(move, Math.round((move === "flip" ? 104 : move === "spin" ? 88 : 44) * C.ANIM), () => {   // (Joe 2026-12-02 pm: spin and flip were unnoticeable; now a full twirl / somersault you can read; scaled by the level's ANIM speed)
    if (dbl && D.p < C.FWD_WIN) {   // boom, boom: the second push (skipped when the first push already won the level)
      D.dbl = 2; D.from = D.p; D.p = Math.min(C.FWD_WIN, D.p + 1);
      return duelAnim("rex", Math.round(DUEL_DBL2_FRAMES * C.ANIM), () => { D.dbl = 0; duelMoveEnd(C); });
    }
    D.dbl = 0; duelMoveEnd(C);
  });
  duelTimer();
}
function duelMoveEnd(C) {
  const D = G.D;
  if (D.p >= C.FWD_WIN) return D.lv >= DUEL_N ? duelWin() : duelLevelWon();
  if (D.p <= -C.BACK_LOSE) return duelLose();
  duelNext();
}
function duelLevelWon() {   // Pete loses a level (1-3): Rex knocks him off the rock / log / hilltop, he picks himself up and runs off right, Rex chases him, the next level opens
  const D = G.D; D.phase = "runoff"; D.stats.levels++; G.cur = null; renderEq(); SFX.win();
  const L = DUEL_LEVELS[D.lv - 1], next = DUEL_LEVELS[D.lv];
  setMsg(L.msg || "Rex knocked Pete " + L.knock + "! He's up and running for " + next.name.toLowerCase() + ". After him!", "quick");   // Joe's doc t287u: his own message where he wrote one
  duelAnim("runoff", 150, () => {
    D.lv++; D.best = Math.max(D.best, D.lv); D.p = 0; D.from = 0; D.run = []; D.phase = "enter"; D.bt = 0;
    if (!DUELT && G.part !== 2) { const J = Progress.J; if (J.stop === E.END_STOP && !J.done && !J.tp) { J.level = D.lv; Progress.save(); Progress.sync(); } }   // Joe t612u: passing 41/42/43 saves the next level (and LEVEL WON 41-43)
    duelAria(); duelHeader(); duelHint();
    duelAnim("enter", DUEL_ENTER_FRAMES, () => { D.phase = "fight"; duelNext(); });
  });
}
function duelLose() {   // Rex goes over the edge; Pete laughs; Rex climbs back and loses a life: he replays the SAME level; on his last life it's the math minute, then level 1
  const D = G.D; D.phase = "lose"; D.stats.splashes++; G.cur = null; renderEq();
  const last = Progress.J.lives === 1, water = DUEL_LEVELS[D.lv - 1].water;
  if (last) { BGM.stop(0); SFX.finalLose(); haptic([60, 40, 80, 40, 80]); D.finalAway = true; }
  setMsg(last ? "Pete got away this time!" : water ? "Splash! Rex went over the edge." : "Whoa! Rex tumbled down the hill.", "bad");
  duelAnim("lose", last ? 84 : 230, () => {
    const J = Progress.J; if (!DUELT && G.part !== 2 && J.stop === E.END_STOP && !J.done) J.level = D.lv;   // Joe t612u: out of lives -> the math minute, then this SAME duel level again
    E.arcadeLoseLife(J); Progress.save();
    if (J.phase === "math") { duelHeader(); return duelOut(); }
    D.p = 0; D.from = 0; D.run = []; D.drip = 240; D.phase = "restart"; D.stats.restarts++;
    duelAria(); duelHeader();
    setMsg("Rex climbed back up. " + J.lives + " " + (J.lives === 1 ? "life" : "lives") + " left. Level " + duelLevelNo(D.lv) + " again, swords up!", "good");
    duelAnim("restart", 80, () => { D.phase = "fight"; duelNext(); });
  });
}
function duelOut() {   // out of lives: a math minute earns more, then the SAME duel level again (Joe t612u; sting already played on the last life). Part 2's Castle Duel still starts over at 86.
  if (DUELT) return afterSafe(() => duelTestEnd(false));
  duelStop(); hold("menu", true);
  const same = G.part !== 2, lbl = esc(questLevelLabel(E.END_STOP, same ? (Progress.J.level || 1) : 1));
  afterSafe(() => overlay('<div class="kick">' + esc(questLevelLabel(E.END_STOP, Progress.J.level || 1)) + '</div><h1>Out of lives!</h1><p>' + (same ? 'Pete got away this time! Back to your math for ' + lbl + ' to earn more lives.' : 'Pete got away this time. A math minute earns more lives, then the duel starts over at ' + lbl + '.') + '</p>' +
    '<div class="btnrow"><button class="big secondary" data-act="map">Map</button><button class="big primary" data-act="stop">Math minute ▶</button></div>', "duelout"));
}
function duelWin() {   // level 4: Pete tumbles into the lagoon; Rex rows home with the ruby treasure
  const D = G.D; D.phase = "win"; G.cur = null; renderEq(); SFX.win(); setMsg("Splash! Pete tumbled into the lagoon!", "quick");
  // (no separate points for Pete into the drink any more: Joe 2026-12-02 the Mission Accomplished bonus (now 200,000) REPLACES the old 1,000; it is paid once, below)
  duelAnim("win", 320, () => {
    D.phase = "done"; hold("menu", true);
    if (DUELT) {   // Arcade Test (Joe t272u): the same Mission Accomplished -> mom ending as the real game, but 0 points, nothing saved or synced; the Proceed button puts the real save back and returns to the Arcade Test menu
      confetti(innerWidth / 2, innerHeight / 3, 60);
      return afterSafe(() => showMission(() => { duelStop(true); introScreen("ending", { test: true, then: () => { duelTestRestore(); arcTestMenu(); } }); }, { got: 0 }));
    }
    confetti(innerWidth / 2, innerHeight / 3, 60);
    D.msnGot = Progress.earn(E.PTS.MISSION, "mission", false);   // the ONE final-win award: +200,000 once ever (pay key "mission"; it replaces the old 1,000); 0 on a test run or a replay
    { const J = Progress.J; if (J.stop === E.END_STOP && !J.done) E.nextJourney(J); Progress.save(); Progress.sync(); }   // Pete is beaten: save it (and the scoreboard) now, not only after the ending
    afterSafe(() => showMission(() => { duelStop(); introScreen("ending"); }, { got: D.msnGot }));   // Continue goes straight to the ending with Mom (no "Rowboat Duel won!" card in between)
  });
}
function duelPause() {
  if (!G.D || G.overlay) return;
  hold("pause", true); duelTimer();
  overlay('<h1>Paused</h1><p>The duel is on hold.</p><div class="btnrow"><button class="big primary" data-act="duel-resume">Resume</button><button class="big secondary" data-act="board">🏆 Scoreboard</button><button class="big secondary" data-act="map">Quit to map</button></div>', "pause");
}
// ---- drawing (224 x 96 pixels, scaled up crisp) ----
function duelBubble(b, x, y, text) {
  if (!text) return;   // a line Joe cleared
  b.font = ArcadeKit.fontS; const lines = String(text).split("\n"), hh = 4 + 8 * lines.length, w = Math.ceil(Math.max(...lines.map(l => b.measureText(l).width))) + 8;
  const bx = Math.max(2, Math.min(DUEL_W - w - 2, Math.round(x - w / 2))), by = Math.max(12, Math.round(y - hh));
  b.fillStyle = "#fff"; b.fillRect(bx, by, w, hh); b.fillStyle = "#000"; b.fillRect(bx, by, w, 1); b.fillRect(bx, by + hh - 1, w, 1); b.fillRect(bx, by, 1, hh); b.fillRect(bx + w - 1, by, 1, hh);
  lines.forEach((l, i) => b.fillText(l, bx + 4, by + 9 + 8 * i));
}
function duelLabel(b, text, y, col, small) {
  b.font = small ? ArcadeKit.fontS : ArcadeKit.font; const w = b.measureText(text).width, x = Math.round((DUEL_W - w) / 2);
  b.fillStyle = "#000"; b.fillText(text, x + 1, y + 1); b.fillStyle = col; b.fillText(text, x, y);
}
function duelSword(b, x, y, dir, pose) {   // a wooden practice sword held at (x, y); dir 1 = facing right
  const R = (dx, dy, w, h, c) => { b.fillStyle = c; b.fillRect(dir > 0 ? x + dx : x - dx - w + 1, y + dy, w, h); };
  if (pose === "out") { R(0, 0, 3, 2, "#5a3b20"); R(3, 0, 10, 2, "#d9b27a"); R(3, 0, 10, 1, "#f0d29a"); }
  else if (pose === "low") { R(0, 0, 2, 3, "#5a3b20"); for (let k = 0; k < 8; k++) R(2 + k, 2 + (k >> 1), 1, 2, "#d9b27a"); }
  else { R(0, -1, 2, 3, "#5a3b20"); R(-1, 1, 4, 1, "#5a3b20"); for (let k = 0; k < 10; k++) R(1 + (k >> 2), -2 - k, 2, 1, k & 1 ? "#d9b27a" : "#f0d29a"); }
}
// Rex drawn turned: a spin squashes him through edge-on to his back and round again (sx = cos), a flip rotates him head over heels (ang).
// He is painted into a small buffer first so the hat, body and sword turn together; pivot = his middle.
const duelTwirlSx = th => { const c = Math.cos(th); return Math.abs(c) < 0.16 ? (c < 0 ? -0.16 : 0.16) : c; };
let duelBuf = null;
function duelRexTurned(b, x, y, spr, tw, sword, swoosh) {
  if (!duelBuf) { duelBuf = document.createElement("canvas"); duelBuf.width = duelBuf.height = 56; }
  const q = duelBuf.getContext("2d"); q.imageSmoothingEnabled = false; q.clearRect(0, 0, 56, 56);
  ArcadeKit.paintRex(q, spr, 28 - 5, 28 - 8, false, { noHand: true }); if (sword && sword !== "none") duelSword(q, 28 + 5, 28 - 1, 1, sword);
  b.save(); b.translate(Math.round(x), Math.round(y) - 8); b.rotate(tw.ang); b.scale(tw.sx, 1); b.drawImage(duelBuf, -28, -28); b.restore();
  if (swoosh >= 0) {   // the sword sweeps a full circle around him (seen from a little above): a bright crescent trails the tip
    const ph = swoosh * 2 * Math.PI, cy = Math.round(y) - 9, cx = Math.round(x);
    for (let k = 22; k >= 0; k--) { const an = ph - k * 0.12, px = Math.round(cx + Math.cos(an) * 19), py = Math.round(cy + Math.sin(an) * 7), sz = k < 6 ? 3 : k < 14 ? 2 : 1;
      b.fillStyle = k < 4 ? "#ffffff" : k < 12 ? "#fff6a8" : "#9fe8ff"; b.fillRect(px - 1, py - 1, sz, sz); }
    for (let k = 0; k < 11; k++) { const f = k / 10; b.fillStyle = k < 2 ? "#5a3b20" : k & 1 ? "#d9b27a" : "#f0d29a"; b.fillRect(Math.round(cx + Math.cos(ph) * (2 + 17 * f)) - 1, Math.round(cy + Math.sin(ph) * (1 + 6 * f)) - 1, 2, 2); }
  }
}
function duelSplash(b, x, t) {
  b.fillStyle = "#e8fbff"; for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + (i - 3) * 0.42, d = t * 0.9; b.fillRect(Math.round(x + Math.cos(a) * d), Math.round(70 + Math.sin(a) * d + t * t * 0.03), 2, 2); }
  for (let i = 0; i < 2; i++) { const r = (t * 0.6 + i * 6) % 20; b.fillRect(Math.round(x - r), 72, 2, 1); b.fillRect(Math.round(x + r), 72, 2, 1); }
}
function duelDust(b, x, y, t) {   // a puff of dust (the hilltop has no water to splash into)
  b.fillStyle = "#e9dcb8"; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + t / 20, d = 3 + (t % 30) * 0.3; b.fillRect(Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d * 0.5), 2, 2); }
}
const duelRect = (b, c, x, y, w, h) => { b.fillStyle = c; b.fillRect(x, y, w, h); };
function duelSkyBand(b, cols, h) { cols.forEach((c, i) => duelRect(b, c, 0, i * h, DUEL_W, h)); }
function duelClouds(b, f, y0) { b.fillStyle = "#ffffff"; for (const [x0, y, w] of [[20, y0, 22], [92, y0 + 6, 16], [168, y0 - 2, 26]]) { const x = Math.round((x0 + f / 40) % (DUEL_W + 40)) - 20; b.fillRect(x, y, w, 3); b.fillRect(x + 4, y - 2, w - 8, 2); } }
function duelWaves(b, f, y0, base, dark, foam) {
  duelRect(b, base, 0, y0, DUEL_W, DUEL_H - y0); b.fillStyle = dark; for (let y = y0 + 5; y < DUEL_H; y += 8) b.fillRect(0, y, DUEL_W, 3);
  b.fillStyle = foam; for (let y = y0 + 3; y < DUEL_H; y += 8) for (let x = ((f >> 2) + y * 7) % 28 - 28; x < DUEL_W; x += 28) b.fillRect(x, y, 6, 1);
}
// level 1: a big flat rock in the tide pools at Skull Island's shore
function duelBgRock(b, f) {
  duelSkyBand(b, ["#7fd0f0", "#94d9f2", "#a9e1f2", "#bee9f0"], 10); duelClouds(b, f, 12);
  duelRect(b, "#2c8fb8", 0, 40, DUEL_W, 8); duelRect(b, "#3aa6c6", 0, 44, DUEL_W, 2);   // the open sea
  duelRect(b, "#3a2414", 178, 38, 20, 3); duelRect(b, "#3a2414", 180, 41, 16, 1); duelRect(b, "#2a1a0e", 187, 24, 1, 14); duelRect(b, "#1d1d24", 182, 26, 11, 9); duelRect(b, "#e8e2d0", 186, 29, 3, 2); duelRect(b, "#c0392b", 188, 22, 4, 2);   // the Black Factor, far away
  duelRect(b, "#e8d39a", 0, 48, DUEL_W, 8);   // the sand
  duelWaves(b, f, 56, "#4cc3cf", "#41b4c1", "#a8f0f0");   // the tide pool
  // the big flat rock: a slab with a lip, cracks and moss
  const re = DUEL_EDGE.rock;   // the right edge (Pete's feet at the winning spot)
  duelRect(b, "#6f6c68", 32, DUEL_DECK + 1, re - 34, 12); duelRect(b, "#8d8a84", 30, DUEL_DECK - 1, re - 30, 3); duelRect(b, "#a8a49c", 34, DUEL_DECK - 1, re - 38, 1);
  duelRect(b, "#55524e", 36, DUEL_DECK + 12, re - 40, 3); duelRect(b, "#e8fbff", 34, DUEL_DECK + 15, re - 34, 1);
  b.fillStyle = "#57534f"; for (const x of [58, 101, 142]) { b.fillRect(x, DUEL_DECK + 3, 1, 4); b.fillRect(x + 1, DUEL_DECK + 6, 2, 1); }
  b.fillStyle = "#5fa34a"; for (const x of [40, 84, 126, 150]) b.fillRect(x, DUEL_DECK + 1, 4, 1);
  b.fillStyle = "#ff7a59"; b.fillRect(70, DUEL_DECK + 13, 3, 2); b.fillRect(140, DUEL_DECK + 13, 3, 2);   // two little starfish
  duelRect(b, "#e8d39a", re + 9, DUEL_DECK + 8, DUEL_W - re - 9, DUEL_H - DUEL_DECK - 8); duelRect(b, "#c9b074", re + 9, DUEL_DECK + 8, DUEL_W - re - 9, 1); duelRect(b, "#d9c184", re + 20, DUEL_DECK + 14, 10, 1); duelRect(b, "#d9c184", re + 40, DUEL_DECK + 20, 12, 1); duelRect(b, "#ff7a59", 214, DUEL_DECK + 18, 3, 2);   // the sand shore past the rock's edge (where Pete lands)
}
// level 2: a fallen log over a jungle stream
function duelBgLog(b, f) {
  duelSkyBand(b, ["#9fd8b0", "#b2e0b8", "#c4e8c0"], 10);
  b.fillStyle = "#2f7a3c"; for (let x = 0; x < DUEL_W; x += 2) { const h = 20 + Math.round(5 * Math.sin(x / 13) + 3 * Math.sin(x / 5)); b.fillRect(x, 56 - h, 2, h); }
  for (const tx of [12, 70, 128, 196]) { duelRect(b, "#5a3a1e", tx, 18, 5, 38); b.fillStyle = "#1f6a30"; b.fillRect(tx - 10, 12, 25, 10); b.fillStyle = "#2f8e3e"; b.fillRect(tx - 7, 8, 19, 5); }
  b.fillStyle = "#3f9b4a"; for (const vx of [34, 98, 160]) for (let y = 0; y < 34; y += 3) b.fillRect(vx + (y % 6 ? 1 : 0), y, 1, 2);   // hanging vines
  duelRect(b, "#245e2c", 0, 52, DUEL_W, 6);   // the far bank
  duelWaves(b, f, 58, "#3fa6c8", "#3597bb", "#bdf2ff");   // the stream
  duelRect(b, "#4a2c14", 0, DUEL_DECK, 26, DUEL_H - DUEL_DECK); duelRect(b, "#2f7a3c", 0, DUEL_DECK, 26, 3); duelRect(b, "#4fae4a", 0, DUEL_DECK, 24, 1); duelRect(b, "#3f9b4a", 4, DUEL_DECK + 6, 12, 1);   // the near bank, where Rex and Pete run in
  // the fallen log, end to end, with bark lines, a branch stub and moss
  const le = DUEL_EDGE.log;   // the right edge (Pete's feet at the winning spot)
  duelRect(b, "#6b4422", 26, DUEL_DECK, le - 26, 10); duelRect(b, "#8a5a2e", 26, DUEL_DECK - 1, le - 26, 3); duelRect(b, "#4a2c14", 26, DUEL_DECK + 9, le - 26, 2);
  b.fillStyle = "#553418"; for (let x = 34; x < le - 6; x += 11) b.fillRect(x, DUEL_DECK + 3 + ((x >> 3) & 1), 6, 1);
  duelRect(b, "#c89a5e", 22, DUEL_DECK - 1, 5, 12); duelRect(b, "#a8783e", 23, DUEL_DECK + 2, 3, 6); duelRect(b, "#7a4e24", 24, DUEL_DECK + 4, 1, 2);   // the cut end (Rex's side)
  duelRect(b, "#6b4422", 150, DUEL_DECK - 6, 3, 6); duelRect(b, "#3f9b4a", 148, DUEL_DECK - 7, 7, 2);   // branch stub with leaves
  b.fillStyle = "#4fae4a"; for (const x of [44, 90, 120, 164]) b.fillRect(x, DUEL_DECK - 1, 5, 1);
  duelRect(b, "#a8783e", le - 2, DUEL_DECK - 1, 3, 12); duelRect(b, "#7a4e24", le - 1, DUEL_DECK + 3, 1, 4);   // the broken end (Pete's side)
  duelRect(b, "#4a2c14", le + 8, DUEL_DECK + 10, DUEL_W - le - 8, 20); duelRect(b, "#2f7a3c", le + 6, DUEL_DECK + 8, DUEL_W - le - 6, 3); duelRect(b, "#4fae4a", le + 7, DUEL_DECK + 8, DUEL_W - le - 7, 1);   // the far bank
}
// level 3: a grassy hilltop above the lagoon
function duelBgHill(b, f) {
  duelSkyBand(b, ["#6fc3f0", "#86cdf2", "#9ed7f2", "#b6e1f2", "#cdebf0"], 8); duelClouds(b, f, 10);
  duelRect(b, "#cdebf0", 0, 40, DUEL_W, 6); duelRect(b, "#1ea8b8", 0, 46, DUEL_W, 30); duelRect(b, "#5fc9d0", 0, 46, DUEL_W, 1);   // the lagoon far below
  b.fillStyle = "#4f4b44"; b.fillRect(26, 38, 22, 8); b.fillRect(30, 34, 14, 4); b.fillStyle = "#2f2b24"; b.fillRect(31, 39, 3, 2); b.fillRect(38, 39, 3, 2);   // Skull Rock, far off
  // the hill: a flat-ish top from x 36 to 200, slopes down to each side
  for (let x = 0; x < DUEL_W; x++) {
    const top = x < 36 ? DUEL_DECK + Math.round((36 - x) * 0.9) : x > DUEL_EDGE.hill ? DUEL_DECK + Math.round((x - DUEL_EDGE.hill) * 0.9) : DUEL_DECK;
    b.fillStyle = "#58b947"; b.fillRect(x, top, 1, DUEL_H - top); b.fillStyle = "#7fd45a"; b.fillRect(x, top, 1, 2);
  }
  b.fillStyle = "#3f9a3a"; for (let x = 6; x < DUEL_W; x += 13) for (let y = Math.round(duelGround("hill", x)) + 8 + (x % 5); y < DUEL_H; y += 9) b.fillRect(x, y, 3, 1);
  b.fillStyle = "#ffe066"; for (const x of [60, 112, 164]) { b.fillRect(x, DUEL_DECK + 4, 2, 2); } b.fillStyle = "#ff8fb1"; for (const x of [84, 140]) b.fillRect(x, DUEL_DECK + 6, 2, 2);
  duelRect(b, "#2f8e3e", 2, 86, 18, 8); duelRect(b, "#3faa4a", 5, 83, 12, 4);   // the bush at the bottom of the slope
  // a palm on the right-hand slope, below the crest
  const py = Math.round(duelGround("hill", 207)) - DUEL_DECK;
  b.fillStyle = "#7a5230"; for (let y = 34; y < DUEL_DECK; y++) b.fillRect(206 + Math.round((DUEL_DECK - y) * 0.12), y + py, 3, 1);
  b.fillStyle = "#2f9e44"; for (let k = 0; k < 4; k++) { const dir = k & 1 ? 1 : -1; for (let i = 0; i < 10; i++) b.fillRect(209 + dir * i, 34 + py + Math.round(i * i * 0.05) + (k >> 1) * 2, 2, 1); }
}
// level 4: Pete's rowboat in the lagoon (the boat itself is drawn with the fighters so it can row home)
function duelBgLagoon(b, f) {
  // (the dock at the left is drawn at the end of this function)
  const sky = ["#8fdcf4", "#a2e2f4", "#b6e8f2", "#c8eef0"]; sky.forEach((c, i) => { b.fillStyle = c; b.fillRect(0, i * 10, DUEL_W, 10); });
  b.fillStyle = "#c8eef0"; b.fillRect(0, 40, DUEL_W, 14);
  b.fillStyle = "#3f9b4a"; for (let x = 0; x < DUEL_W; x += 2) { const h = 6 + Math.round(3 * Math.sin(x / 17) + 2 * Math.sin(x / 6)); b.fillRect(x, 54 - h, 2, h); }
  const rx = 150; b.fillStyle = "#a9a598"; b.fillRect(rx, 26, 40, 28); b.fillRect(rx + 4, 22, 32, 5); b.fillStyle = "#c9c5b8"; b.fillRect(rx + 1, 27, 3, 26);
  b.fillStyle = "#4f4b44"; b.fillRect(rx + 8, 30, 8, 7); b.fillRect(rx + 24, 30, 8, 7); b.fillRect(rx + 18, 39, 5, 4); for (let k = 0; k < 5; k++) b.fillRect(rx + 11 + k * 4, 46, 2, 3);
  for (const tx of [14, 52, 96, 206]) { b.fillStyle = "#1f7a34"; b.fillRect(tx - 9, 34, 20, 8); b.fillStyle = "#2f9e44"; b.fillRect(tx - 6, 31, 14, 4); b.fillRect(tx - 11, 38, 24, 4); b.fillStyle = "#6b4a2a"; for (let k = -6; k <= 6; k += 3) b.fillRect(tx + k, 42, 1, 12); }
  b.fillStyle = "#1cb5bf"; b.fillRect(0, 54, DUEL_W, DUEL_H - 54); b.fillStyle = "#19a8b3"; for (let y = 60; y < DUEL_H; y += 8) b.fillRect(0, y, DUEL_W, 3);
  b.fillStyle = "#6fe0e2"; for (let y = 58; y < DUEL_H; y += 8) for (let x = ((f >> 2) + y * 7) % 28 - 28; x < DUEL_W; x += 28) b.fillRect(x, y, 6, 1);
  duelRect(b, "#4a2a10", 4, DUEL_DECK + 3, 3, 16); duelRect(b, "#4a2a10", 25, DUEL_DECK + 3, 3, 16); duelRect(b, "#a8703a", 0, DUEL_DECK, 32, 3); duelRect(b, "#c98f52", 0, DUEL_DECK, 32, 1); duelRect(b, "#6b4422", 0, DUEL_DECK + 3, 32, 1);   // the little dock at the left that Pete and Rex run in along
}
const DUEL_BG = { rock: duelBgRock, log: duelBgLog, hill: duelBgHill, boat: duelBgLagoon };
function duelDraw() {
  const D = G.D; if (!D) return;
  const b = D.b, f = D.f, a = D.anim, S = ArcadeKit.SPR, spr = ArcadeKit.spr, at = a ? a.t / a.dur : 1;
  // during the run-off the old level stays on screen; it switches when the new level opens
  const L = DUEL_LEVELS[D.lv - 1], C = duelCfg(), isBoat = L.key === "boat";
  duelRect(b, "#bfe6f0", 0, 0, DUEL_W, DUEL_H); DUEL_BG[L.key](b, f);
  const win = D.phase === "win" || D.phase === "done", winT = win ? (a && a.kind === "win" ? a.t : 320) : 0, row = win && a && a.kind === "win" ? Math.max(0, a.t - 170) : win ? 150 : 0, bx = -Math.round(row * 0.5);
  // the rowboat drifts: the boat, the chest and both fighters are drawn shifted by ox (the dock in the background stays put)
  const ox = isBoat ? Math.round(duelBoatOx(D)) : 0; D.boatOx = ox;
  if (ox) { b.save(); b.translate(ox, 0); }
  if (isBoat) {   // the boat (rows away to the left in the win scene) and the ruby chest at Pete's end
    const boat = (x, y, w, h, c) => { b.fillStyle = c; b.fillRect(x + bx, y, w, h); };
    // Joe 2026-12-02 "the rowboat looks too long": a shorter, deeper little boat (about 130 px instead of 170) with a raised bow and stern.
    // It still holds every spot the fight uses; Rex's last step back (spot -3) and Pete's last (spot FWD_WIN) are over the side, into the water.
    // Joe 2026-12-02 t257: the bow now ends at Pete's feet at the winning spot (DUEL_EDGE.boat), so he goes over the side from the bow
    const be = DUEL_EDGE.boat;
    boat(50, DUEL_DECK, be - 56, 9, "#8a5426"); boat(46, DUEL_DECK - 1, be - 50, 2, "#a8703a"); boat(54, DUEL_DECK + 9, be - 64, 2, "#4a2a10"); boat(52, DUEL_DECK + 11, be - 60, 1, "#e8fbff");
    boat(be - 6, DUEL_DECK - 3, 4, 10, "#8a5426"); boat(be - 2, DUEL_DECK - 5, 3, 7, "#8a5426"); boat(be - 2, DUEL_DECK - 5, 3, 1, "#a8703a"); boat(be - 6, DUEL_DECK - 3, 4, 1, "#a8703a");   // the bow, sweeping up
    boat(46, DUEL_DECK - 3, 4, 10, "#8a5426"); boat(43, DUEL_DECK - 4, 3, 6, "#8a5426"); boat(43, DUEL_DECK - 4, 3, 1, "#a8703a");   // the stern
    boat(62, DUEL_DECK + 3, 100, 1, "#6b4422"); boat(112, DUEL_DECK, 4, 3, "#5a3b20");
    const chX = winT > 170 ? 104 : 166; boat(chX, DUEL_DECK - 6, 10, 6, "#7a3b12"); boat(chX, DUEL_DECK - 6, 10, 1, "#f3c65a"); boat(chX + 4, DUEL_DECK - 4, 2, 2, "#f3c65a"); boat(chX + 1, DUEL_DECK - 7, 2, 1, "#ff4d6d"); boat(chX + 6, DUEL_DECK - 7, 2, 1, "#ff4d6d");
  }
  // where the two fighters are this frame. Joe 2026-12-02: "it looks like they are stabbing each other. It should be more like they are thrusting
  // and the opponent is jumping back, so the sword point never quite reaches them." So the fighters stand DUEL_GAP either side of the middle
  // (far enough that a thrust at rest stops short), the DEFENDER hops back while the attacker's thrust is still coming, the attacker steps up
  // after it, and a last check (below) pulls any thrust back so its point always stays a few pixels short of the other fighter.
  const ease = u => u < 0 ? 0 : u > 1 ? 1 : u * u * (3 - 2 * u);
  let cx = duelX(D.p), rexDx = 0, peteDx = 0, rexY = DUEL_DECK, rexSpr = S.stand, rexFlip = false, rexSw = "up", peteSw = "up", peteShow = true, rexShow = true, peteY = DUEL_DECK, peteSpr = S.cap, peteFlip = true, label = null, labelCol = "#ffd23f";
  let rexX = null, peteX = null, rexTw = null, swoosh = -1, boardLift = 0;   // rexTw: Rex drawn turned (spin) or rotated (flip) this frame
  if (a && DUEL_STEP[a.kind] !== undefined) {
    const hit = a.kind === "flip" ? 0.7 : a.kind === "spin" ? 0.62 : a.kind === "timeout" ? 0.55 : 0.45, x0 = duelX(D.from), x1 = duelX(D.p);
    const early = ease((at - hit * 0.25) / (hit * 0.85)), late = ease((at - hit) / (1 - hit)), hop = Math.round(Math.sin(Math.PI * early) * 6);
    label = D.dbl === 2 ? "DOUBLE STRIKE!" : DUEL_LABEL[a.kind];
    if (a.kind === "rex" || a.kind === "spin" || a.kind === "flip") {   // Rex attacks: Pete hops back first, Rex steps up after the thrust
      peteX = x0 + DUEL_GAP + (x1 - x0) * early; peteY = DUEL_DECK - hop; rexX = x0 - DUEL_GAP + (x1 - x0) * late; peteSw = at > hit * 0.5 && at < hit + 0.3 ? "low" : "up";
      if (a.kind === "rex") { rexDx = at < hit ? 7 * Math.sin(Math.PI * at / hit) : 0; rexSw = at < hit + 0.1 ? "out" : "up"; }
      else if (a.kind === "spin") {   // SPIN MOVE: Rex twirls a full 360 on the spot (his body turns through edge-on to the back and round again) while his sword sweeps a full circle with a bright swoosh, then thrusts
        const tw = Math.min(1, at / hit); rexDx = at < hit ? 4 * Math.sin(Math.PI * at / hit) : 0; rexY = DUEL_DECK - Math.round(Math.sin(Math.PI * tw) * 5);
        rexSw = at < hit ? "none" : at < hit + 0.12 ? "out" : "up"; labelCol = "#bfefff";
        if (at < hit) { rexTw = { tw, sx: duelTwirlSx(tw * 2 * Math.PI), ang: 0 }; swoosh = tw; } }
      else {   // FLIP: a short hop forward and a full somersault, head over heels, then he lands on his feet
        const v = Math.min(1, at / hit); rexY = DUEL_DECK - Math.round(Math.sin(Math.PI * v) * 30); rexSpr = at < hit ? S.jump : S.stand; rexSw = at < hit ? "low" : "up";
        rexX = x0 - DUEL_GAP + (x1 - x0) * ease(at / hit) * 0.7 + (x1 - x0) * 0.3 * late; labelCol = "#9ff07a";
        boardLift = at < hit ? Math.min(1, Math.sin(Math.PI * v) * 1.15) : 0;   // the problem board rises with the flip (duelBoard)
        if (at < hit) rexTw = { tw: v, sx: 1, ang: 2 * Math.PI * ease(v) };
        else if (at < hit + 0.18) duelDust(b, rexX, DUEL_DECK, Math.round((at - hit) * 200)); }
    } else if (a.kind === "clash") {   // both thrust, the swords meet in the middle with a CLACK; nobody moves
      rexX = x0 - DUEL_GAP; peteX = x0 + DUEL_GAP; rexSw = "out"; peteSw = "out"; rexDx = 2 * Math.sin(Math.PI * at); peteDx = -2 * Math.sin(Math.PI * at); labelCol = "#fff";
      if (at > 0.2 && at < 0.8) spr(b, S.star, Math.round(x0) - 2, DUEL_DECK - 13, false);
    } else if (a.kind === "timeout") {   // time ran out: Pete's LEAPING LUNGE, a different move from his strike. He leaps up, sword high, and chops down as he lands; Rex hops back
      rexX = x0 - DUEL_GAP + (x1 - x0) * early; rexY = DUEL_DECK - hop; rexSw = at > hit * 0.5 && at < hit + 0.3 ? "low" : "up";
      const v = Math.min(1, at / hit); peteX = x0 + DUEL_GAP + (x1 - x0) * Math.max(ease(v), late) - 4 * Math.sin(Math.PI * v); peteY = DUEL_DECK - Math.round(Math.sin(Math.PI * v) * 16);
      peteSpr = at < hit ? S.capRun : S.cap; peteSw = v < 0.55 ? "up" : at < hit + 0.15 ? "low" : "up"; labelCol = "#ff8a6a";
      if (at < hit && v > 0.25) { b.fillStyle = "rgba(255,255,255,.75)"; for (let k = 0; k < 4; k++) b.fillRect(Math.round(peteX) + 6 + k * 3, Math.round(peteY) - 20 + k * 4, 2, 1); }   // a whoosh trail
    } else {   // Pete strikes (a wrong answer or too slow for a clash): Pete thrusts, Rex hops back first
      rexX = x0 - DUEL_GAP + (x1 - x0) * early; rexY = DUEL_DECK - hop; peteX = x0 + DUEL_GAP + (x1 - x0) * late;
      peteDx = at < hit ? -7 * Math.sin(Math.PI * at / hit) : 0; peteSw = at < hit + 0.1 ? "out" : "up"; rexSw = at > hit * 0.5 && at < hit + 0.3 ? "low" : "up"; labelCol = "#ff8a6a";
    }
  }
  if (rexX === null) rexX = cx - DUEL_GAP; if (peteX === null) peteX = cx + DUEL_GAP;
  rexX += rexDx; peteX += peteDx;
  let parrotOn = !win;
  if (a && a.kind === "lose" && D.finalAway) {   // last life: freeze the playfield and stamp the big yellow letters
    rexX = duelX(-DUEL.BACK_LOSE) - DUEL_GAP; peteX = duelX(-DUEL.BACK_LOSE) + DUEL_GAP; rexSpr = S.jump; rexSw = "low"; peteSw = "out";
  } else if (a && a.kind === "lose" && isBoat) {   // Joe 2026-12-02 t258: off the stern into the open water between the dock and the drifted boat (never onto the dock)
    const t = a.t, x0 = duelX(-DUEL.BACK_LOSE) - DUEL_GAP, stern = DUEL_STERN, wx = Math.min(stern - 6, (DUEL_DOCK_END - ox + stern) / 2 + 2);   // (boat coordinates)
    rexX = x0; peteX = duelX(-DUEL.BACK_LOSE) + DUEL_GAP;
    if (t < 40) { const u = t / 40; rexX = x0 + (wx - x0) * u; rexY = DUEL_DECK - Math.round(Math.sin(Math.PI * Math.min(1, u * 1.25)) * 12) + Math.round(Math.max(0, u - 0.6) * 30); rexSpr = S.jump; rexFlip = (t >> 3) & 1; rexSw = "low"; }
    else if (t < 170) { rexShow = false; duelSplash(b, wx, t - 40); if (t > 100) { b.fillStyle = "#f1c27d"; b.fillRect(Math.round(wx) - 4, 72, 8, 3); spr(b, S.hat, Math.round(wx) - 7, 69, false); } }
    else { const u = (t - 170) / 60; rexX = wx + (stern + 8 - wx) * u; rexY = 76 - Math.round(10 * u); rexSpr = S.climb; D.drip = 240; }
    if (t > 50 && t < 170) duelBubble(b, peteX + 4, DUEL_DECK - 24, "HA, HA! YE SHOULD'VE\nSTAYED WITH\nYOUR MOTHER!!");
    peteSw = t < 40 ? "out" : "up";
  } else if (a && a.kind === "lose" && L.water) {   // over the edge: up, over and into the water; Pete laughs; Rex climbs back
    const t = a.t; rexX = duelX(-DUEL.BACK_LOSE) - DUEL_GAP; peteX = duelX(-DUEL.BACK_LOSE) + DUEL_GAP;
    if (t < 40) { rexX -= t * 0.7; rexY = DUEL_DECK - Math.round(Math.sin(Math.PI * t / 50) * 16) + Math.max(0, t - 25) * 0.6; rexSpr = S.jump; rexFlip = (t >> 3) & 1; rexSw = "low"; }
    else if (t < 170) { rexShow = false; duelSplash(b, rexX - 28, t - 40); if (t > 100) { b.fillStyle = "#f1c27d"; b.fillRect(Math.round(rexX) - 32, 72, 8, 3); spr(b, S.hat, Math.round(rexX) - 35, 69, false); } }
    else { const u = (t - 170) / 60; rexX = rexX - 28 + 28 * u; rexY = 76 - Math.round(10 * u); rexSpr = S.climb; D.drip = 240; }
    if (t > 50 && t < 170) duelBubble(b, peteX + 4, DUEL_DECK - 24, "HA, HA! YE SHOULD'VE\nSTAYED WITH\nYOUR MOTHER!!");
    peteSw = t < 40 ? "out" : "up";
  } else if (a && a.kind === "lose") {   // the hilltop: Rex tumbles down the slope into the bush, dust flies; he climbs back up
    const t = a.t; rexX = duelX(-DUEL.BACK_LOSE) - DUEL_GAP; peteX = duelX(-DUEL.BACK_LOSE) + DUEL_GAP;
    if (t < 40) { rexX -= t * 0.4; rexY = DUEL_DECK - Math.round(Math.sin(Math.PI * t / 40) * 10); rexSpr = S.jump; rexFlip = (t >> 3) & 1; rexSw = "low"; }
    else if (t < 100) { const u = (t - 40) / 60; rexX = rexX - 16 - 18 * u; rexY = DUEL_DECK + 4 + Math.round(20 * u); rexSpr = S.jump; rexFlip = (t >> 2) & 1; rexSw = "none"; duelDust(b, rexX, rexY, t); }
    else if (t < 170) { rexShow = false; for (let i = 0; i < 3; i++) { const an = t / 8 + i * 2.1; spr(b, S.star, 9 + Math.cos(an) * 7, 78 + Math.sin(an) * 2, false); } spr(b, S.hat, 4, 82, false); }
    else { const u = (t - 170) / 60; rexX = 12 + (duelX(-DUEL.BACK_LOSE) - DUEL_GAP - 12) * u; rexY = 88 - Math.round(22 * u); rexSpr = S.climb; }
    if (t > 50 && t < 170) duelBubble(b, peteX + 4, DUEL_DECK - 24, "HA, HA! YE SHOULD'VE\nSTAYED WITH\nYOUR MOTHER!!");
    peteSw = t < 40 ? "out" : "up";
  }
  let fade = 0;
  if (a && a.kind === "runoff") {   // Rex knocks Pete off the terrain (no splash), he lands, gets up and runs off to the right; Rex follows him; fade out
    const t = a.t, x0 = duelX(C.FWD_WIN), gy = x => duelGround(L.key, x), land = DUEL_LAND[L.key], sx = x0 + DUEL_GAP, bob = (t >> 2) & 1;
    rexX = x0 - DUEL_GAP; peteSw = "none"; peteFlip = true;
    if (t < 34) { const u = t / 34; peteX = sx + (land - sx) * u; peteY = DUEL_DECK + (gy(land) - DUEL_DECK) * u * u - Math.round(Math.sin(Math.PI * u) * 16); peteFlip = ((t >> 2) & 1) === 0; rexSw = t < 14 ? "out" : "up"; }
    else if (t < 78) { peteX = land; peteY = gy(land); if (t < 52) duelDust(b, peteX, peteY - 2, t); for (let i = 0; i < 3; i++) { const an = t / 6 + i * 2.1; spr(b, S.star, Math.round(peteX) - 2 + Math.cos(an) * 7, peteY - 23 + Math.sin(an) * 2, false); } }
    else if (t < 96) { peteX = land; peteY = gy(land) - ((t >> 1) & 1); peteFlip = false; if (t > 80) duelBubble(b, peteX, peteY - 22, L.runoff || "YE CAN'T\nCATCH ME!"); }
    else { const k = t - 96; peteX = land + k * 2; peteFlip = false; peteSpr = bob ? S.capRun : S.cap; peteY = gy(peteX) - bob; if (k < 14) duelBubble(b, Math.min(DUEL_W - 30, peteX), peteY - 22, L.runoff || "YE CAN'T\nCATCH ME!"); }
    if (t >= 84) { const k = t - 84; rexX = x0 - DUEL_GAP + k * 2.4; rexY = gy(rexX) - bob; rexSpr = bob ? S.walk : S.stand; rexSw = "none"; }
    if (t > 112 && t < 146) duelBubble(b, Math.max(40, Math.min(rexX, DUEL_W - 40)), rexY - 22, L.rexRun != null ? L.rexRun : "COME BACK\nHERE, PETE!");
    if (peteX > DUEL_W + 16) peteShow = false; if (rexX > DUEL_W + 12) rexShow = false;
    if (t > 134) fade = (t - 134) / 16;
  }
  if (a && a.kind === "enter") {   // the next level opens (the chase goes on): Pete runs in from the LEFT, running right, Rex right behind him; Pete stops and turns, swords up
    const t = a.t, gy = x => duelGround(L.key, x), pTo = duelX(0) + DUEL_GAP, rTo = duelX(0) - DUEL_GAP;
    const pu = Math.min(1, t / 44), ru = Math.max(0, Math.min(1, (t - 16) / 46)), pbob = (t >> 2) & 1;
    peteX = -14 + (pTo + 14) * pu; peteFlip = pu >= 1; peteSpr = pu < 1 && pbob ? S.capRun : S.cap; peteSw = pu < 1 ? "none" : "up"; peteY = gy(peteX) - (pu < 1 ? pbob : 0);
    rexX = -14 + (rTo + 14) * ru; rexY = gy(rexX) - (ru < 1 ? pbob : 0); rexSpr = ru < 1 && pbob ? S.walk : S.stand; rexSw = ru < 1 ? "none" : "up";
    if (t < 10) fade = 1 - t / 10;
    if (t > 66 && t < 112 + DUEL_OPEN_EXTRA / 2) duelBubble(b, pTo, DUEL_DECK - 24, L.intro);
  }
  if (win) {   // Pete over the side, the parrot flaps off, Rex rows home with the chest
    const t = a && a.kind === "win" ? a.t : 320; peteX = duelX(C.FWD_WIN) + DUEL_GAP; rexX = duelX(C.FWD_WIN) - DUEL_GAP;
    const pfx = Math.min(DUEL_W - 10 - ox, peteX + 32) - peteX;   // how far Pete flies off the bow (less when the boat has drifted right)
    if (t < 40) { peteX += t * pfx / 40; peteY = DUEL_DECK - Math.round(Math.sin(Math.PI * t / 50) * 14) + Math.max(0, t - 25) * 0.6; rexSw = "out"; }
    else { peteShow = false; if (t < 120) duelSplash(b, peteX + pfx, t - 40);
      const px = Math.min(DUEL_W - 12 - ox, peteX + pfx), bob = (f >> 4) & 1; b.fillStyle = "#f1c27d"; b.fillRect(px - 3, 70 + bob, 7, 4); spr(b, S.cap.slice(0, 3), px - 7, 66 + bob, true);
      if (t > 60 && t < 170) { if (ox) { b.save(); b.translate(-ox, 0); } duelBubble(b, px - 30 + ox, 42, "BLAST AND BARNACLES!"); if (ox) b.restore(); } }   // (bubble placed in screen coordinates so it stays on screen when the boat has drifted)
    if (t > 30) { const k = t - 30; spr(b, (f >> 2) & 1 ? S.parrot : S.parrot2, Math.round(peteX + 10 + k * 0.5), Math.round(44 - k * 0.35), true); }
    if (t > 170) { rexX = 96 + bx; rexSpr = S.stand; rexSw = "none"; const o = (f >> 4) & 1; b.fillStyle = "#d8b27a"; b.fillRect(Math.round(rexX) + 6 + o * 2, DUEL_DECK - 6, 1, 14); b.fillRect(Math.round(rexX) - 7 - o * 2, DUEL_DECK - 6, 1, 14); }
    if (t > 185 && t < 300) duelBubble(b, rexX + 10, DUEL_DECK - 22, "I GOT THE RUBY\nTREASURE!");
  }
  // draw Pete and Rex with their wooden swords (Pete faces left while fighting, right when he runs off)
  duelBoard(!!(G.cur && D.phase === "fight" && (!a || DUEL_STEP[a.kind] !== undefined)), duelX(a && DUEL_STEP[a.kind] !== undefined ? D.from : D.p) + ox, boardLift);
  // the sword point never quite reaches: a thrust ("out") stops DUEL_MISS px short of the other fighter's body (blade tip: 17 px in front of the hand side)
  if (rexSw === "out" && peteShow && rexShow) { const over = (rexX + 17) - (peteX - 6 - DUEL_MISS); if (over > 0) rexX -= over; }
  if (peteSw === "out" && peteShow && rexShow) { const over = (rexX + 5 + DUEL_MISS) - (peteX - 18); if (over > 0) peteX += over; }
  D.dbg = { peteX, peteY, rexX, rexY, peteShow, rexShow, peteFlip, fade, rexSw, peteSw, rexTip: rexSw === "out" ? rexX + 17 : null, peteTip: peteSw === "out" ? peteX - 18 : null, peteBody: peteX - 6, rexBody: rexX + 5 };   // read by the QA hook only
  if (peteShow) { spr(b, peteSpr, Math.round(peteX) - 7, Math.round(peteY) - 19, peteFlip); if (parrotOn) spr(b, (f >> 3) & 1 ? S.parrot : S.parrot2, Math.round(peteX) + (peteFlip ? 1 : -7), Math.round(peteY) - 23, peteFlip);
    if (peteSw !== "none") duelSword(b, Math.round(peteX) - 6, Math.round(peteY) - 9, -1, peteSw); }
  if (rexShow) { if (rexTw) duelRexTurned(b, rexX, rexY, rexSpr, rexTw, rexSw, swoosh); else { ArcadeKit.paintRex(b, rexSpr, Math.round(rexX) - 5, Math.round(rexY) - 16, rexFlip, { noHand: true }); if (rexSw !== "none") duelSword(b, Math.round(rexX) + 5, Math.round(rexY) - 9, 1, rexSw); }
    if (D.drip > 0 && L.water && (f & 3) === 0) { b.fillStyle = "#bfe6ff"; b.fillRect(Math.round(rexX) - 4 + ((f >> 2) % 9), Math.round(rexY) - 6 + ((f >> 1) % 6), 1, 2); } }
  if (ox) b.restore();
  if (fade > 0) { b.fillStyle = "rgba(11,24,48," + Math.min(1, fade).toFixed(2) + ")"; b.fillRect(0, 0, DUEL_W, DUEL_H); }
  // intro, level, restart and move labels
  if (a && a.kind === "intro") { if (a.t < 70 + DUEL_OPEN_EXTRA / 2) duelBubble(b, peteX, DUEL_DECK - 24, L.intro); else duelLabel(b, "LEVEL " + duelLevelNo(D.lv) + ": " + L.name.toUpperCase().replace(/^THE /, ""), 24, "#ffd23f", true), duelLabel(b, "SWORDS UP!", 36, "#ffd23f"); }
  if (a && a.kind === "enter" && a.t >= 12 && a.t <= 66) { duelLabel(b, "LEVEL " + duelLevelNo(D.lv), 22, "#9ff07a", true); duelLabel(b, L.name.toUpperCase(), 33, "#ffd23f"); }
  if (a && a.kind === "enter" && a.t > 114 + DUEL_OPEN_EXTRA / 2) duelLabel(b, "SWORDS UP!", 24, "#ffd23f");
  if (a && a.kind === "restart") { if (D.lv > 1 && a.t < 40) duelLabel(b, "LEVEL " + duelLevelNo(D.lv) + " AGAIN!", 24, "#ff8a6a"); else duelLabel(b, "SWORDS UP!", 24, "#ffd23f"); }
  if (label && at < 0.85) duelLabel(b, label, 88, labelCol);   // under the fighters: the problem sits in the sky above them now
  // HUD: lives, the level, and the track (3 back = Rex goes over, FWD_WIN forward = Pete loses the level)
  b.fillStyle = "rgba(0,0,0,.35)"; b.fillRect(0, 0, DUEL_W, 10);
  const lives = Progress.J.lives; for (let i = 0; i < Math.min(lives, 6); i++) spr(b, S.heart, 3 + i * 9, 2, false);
  if (lives > 6) { b.font = ArcadeKit.fontS; b.fillStyle = "#fff"; b.fillText("+" + (lives - 6), 58, 8); }
  b.font = ArcadeKit.fontS; b.fillStyle = "#ffd23f"; b.fillText("LV " + duelLevelNo(D.lv), 68, 8);   // Joe t286u: levels 41-44 (the 4 squares still show 1-4)
  for (let k = 0; k < DUEL_N; k++) duelRect(b, k < D.lv - 1 ? "#9ff07a" : k === D.lv - 1 ? "#ffd23f" : "#5a6070", 100 + k * 5, 4, 3, 3);
  const n = DUEL.BACK_LOSE + C.FWD_WIN + 1, sw = n > 10 ? 7 : 9, x0 = DUEL_W - 4 - n * sw;
  for (let s = -DUEL.BACK_LOSE; s <= C.FWD_WIN; s++) { const x = x0 + (s + DUEL.BACK_LOSE) * sw; b.fillStyle = s === D.p ? "#ffd23f" : s < 0 ? "#ff8a6a" : s > 0 ? "#9ff07a" : "#ffffff"; b.fillRect(x, 3, s === D.p ? 6 : 4, s === D.p ? 5 : 4); }
  if (D.finalAway) ArcadeKit.drawAwayTitle(b, DUEL_W, a && a.kind === "lose" ? a.t : 0, DUEL_H);
}

/* ================= main loop ================= */
setInterval(() => {
  if (G.D) { duelTimer(); const c = G.cur; if (c && !c.fixed && !G.busy && !G.overlay && G.D.phase === "fight" && (gnow() - c.t0) / 1000 >= duelCfg().CLASH_SECS) duelTimeout(); return; }
  const R = G.R; if (!R || R.over) { lastClockBeat = null; return; }
  renderTimer();
  if (timeLeft() <= 0 && !G.busy) endRound(false, "time");
}, 100);
setInterval(syncMathClock, 20);   // the countdown tick is checked every 20 ms against the real remaining time, so it lands within a frame of each beat even if the 100 ms UI timer is throttled
document.addEventListener("visibilitychange", () => { if (document.hidden && ARC) arcPause(true); if (document.hidden) hold("hidden", true); else hold("hidden", false); });
// portrait on a phone or iPad: cover the game with "Turn your iPad sideways" and pause, like leaving the tab. Desktops (a fine mouse
// pointer) never see it, whatever the window shape, and landscape never does either.
const TOUCH_DEV = !!(window.matchMedia && (matchMedia("(pointer: coarse)").matches || (navigator.maxTouchPoints > 1 && !matchMedia("(pointer: fine)").matches)));
function rotateCheck() {
  const el = document.getElementById("rotate"); if (!el) return;
  const on = TOUCH_DEV && innerHeight > innerWidth * 1.05;
  if (on === !el.hidden) return;
  el.hidden = !on; document.documentElement.classList.toggle("rotblock", on);
  if (on) { if (ARC) arcPause(true); hold("rotate", true); }   // Joe t479u: math minutes and duels have no pause screen; the clock just freezes while rotated
  else hold("rotate", false);
}
window.addEventListener("orientationchange", () => setTimeout(rotateCheck, 60));
window.addEventListener("resize", rotateCheck);
window.addEventListener("resize", () => { clearTimeout(fitEq.t); fitEq.t = setTimeout(() => { if (G.D) duelFit(); fitEq(); syncScene(); rotateCheck(); }, 80); });

/* ================= input ================= */
function press(el) { if (!el) return; el.classList.add("pressed"); setTimeout(() => el.classList.remove("pressed"), 90); }
function keyAct(k) { if (k === "back") backspace(); else if (k === "enter") submit(); else typeDigit(+k); }
// keypad on pointerdown for speed (every tenth of a second counts toward the 2-second goal)
document.addEventListener("pointerdown", e => {
  const k = e.target.closest(".key"); if (!k) return;
  e.preventDefault(); audio(); press(k); keyAct(k.dataset.key);
});
// Joe t352u: a landmark opens a level picker bubble (map-part.js); Escape closes it, Up/Down move between its levels
document.addEventListener("keydown", e => {
  if ((e.key === "Enter" || e.key === " ") && e.target && e.target.matches && e.target.matches(".mapsvg .stop")) { e.preventDefault(); audio(); mapPickerOpen(+e.target.dataset.stop, true); return; }
  if (e.key === "Escape" && mapPickerClose(true)) { e.preventDefault(); return; }
  if ((e.key === "ArrowDown" || e.key === "ArrowUp") && e.target && e.target.closest && e.target.closest(".lvpick")) {
    const r = [...document.querySelectorAll(".lvpick .lvrow:not([disabled])")], i = r.indexOf(document.activeElement);
    if (r.length) { e.preventDefault(); r[(i + (e.key === "ArrowDown" ? 1 : -1) + r.length) % r.length].focus(); }
  }
});
document.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target && e.target.matches && e.target.matches(".mapsvg .mshop")) { e.preventDefault(); audio(); shopScreen(); } });
document.addEventListener("click", e => {
  const stopEl = e.target.closest(".mapsvg .stop");   // a landmark: open its level picker (reached levels play, the rest are locked)
  if (stopEl) { audio(); return void mapPickerOpen(+stopEl.dataset.stop, false); }
  if (document.querySelector(".lvpick") && !e.target.closest(".lvpick")) { mapPickerClose(false); return; }   // a tap outside just closes it
  const t = e.target.closest("[data-act], [data-tpop], [data-tpstop], [data-tplevel], #btn-pause"); if (!t) return;
  audio();
  if (t.id === "btn-pause") return;   // Joe t479u: no pause on math minutes or duels (the button is hidden too)
  if (t.dataset.tpop) { G.tp.op = +t.dataset.tpop; G.tpConfirm = false; return teacherPanel(); }
  if (t.dataset.tpstop) { G.tp.stop = +t.dataset.tpstop; G.tpConfirm = false; return teacherPanel(); }
  if (t.dataset.tplevel) { G.tp.level = +t.dataset.tplevel; G.tpConfirm = false; return teacherPanel(); }
  const a = t.dataset.act, J = Progress.cur && Progress.J;
  if (a === "guest") { titleStarted = true;
    if (accountsOn() && !FFCloud.down) return accountScreen("in");   // Joe t441u: students sign in (the guest button only shows with the cloud off / teacher preview)
    if (G.overlay === "account") overlay(null);
    // Joe t433u: the title menu's guest button asks who is playing first (unless this visit already confirmed)
    if (!playerPicked && accountsOn() && G.screen === "title" && G.overlay !== "who") return whoPlayingScreen();
    if (G.overlay === "who") overlay(null);
    playerPicked = true; return startGame(); }
  if (a === "signin") { titleStarted = true; if (FFCloud.down) { FFCloud.init().catch(() => {}); return titleScreen(); } return accountScreen("in"); }
  if (a === "ac-in" || a === "ac-up") return accountScreen(a.slice(3));
  if (a === "ac-close") { overlay(null); return; }
  if (a === "play-acct") { titleStarted = true; if (!playerPicked) return whoPlayingScreen(); return afterSignIn(); }   // Joe t433u: confirm first
  if (a === "signout") return signOut();
  if (a === "who-me") { const mid = WHO && WHO.mid; playerPicked = true; if (mid) return whoCloseMid(); WHO = null; if (FFCloud.user) return afterSignIn({ fresh: false }); return playAsGuest(); }
  if (a === "who-switch") return switchPlayer();
  if (a === "who-signin" || a === "who-create") { if (WHO && WHO.mid) { WHO_PAUSED = null; duelStop(); arcCleanup(); } WHO = null; titleStarted = true;
    if (FFCloud.down) { FFCloud.init().catch(() => {}); titleScreen({ skipAttract: true }); return whoPlayingScreen(); } return accountScreen(a === "who-create" ? "up" : "in"); }
  if (a === "offline-guest") { if (!FFCloud.down && accountsOn()) return accountScreen("in"); if (WHO && WHO.mid) { WHO_PAUSED = null; duelStop(); arcCleanup(); } return playAsGuest(); }   // only offered when the scoreboard can't be reached
  if (a === "tp-guest") { G.tp = null; overlay(null); return (async () => { if (FFCloud.user) { try { await FFCloud.signOut(); } catch (e) {} } duelStop(); arcCleanup(); playAsGuest(); toast("Playing as a guest on this device"); })(); }   // teacher tools: subs / visitors
  if (a === "who-back") return whoCloseMid();
  if (a === "who-badge") { if (G.overlay) return; return whoPlayingScreen({ mid: true }); }
  if (a === "guest-add-yes") return answerGuestAsk(true);
  if (a === "guest-add-no") return answerGuestAsk(false);
  if (a === "board") { const fromTP = G.overlay === "teacher"; if (fromTP) overlay(null); return showBoard({ manage: fromTP && !!FFCloud.teacher }).then(() => { if (fromTP) teacherPanel(); }); }   // from teacher tools: hide the panel, bring it back after
  if (a === "tveil") return attractPress();
  if (a === "tcont") return openingContinue();
  if (a === "tsay") return titleSayFinish();
  if (a === "tmute") { settings.sound = !settings.sound; lset(LK.settings, settings); if (!settings.sound) { BGM.stop(150); IntroTheme.stop(150); } else audio(); $$(".tmute").forEach(x => { x.textContent = settings.sound ? "🔊" : "🔇"; }); if (settings.sound && ARC && !ARC.S.paused && !ARC.S.ended) BGM.resume(); return; }
  if (a === "intro-replay") return replayIntro();
  if (a === "intro-skip") { if (INTRO) INTRO.finish(); return; }
  if (a === "ending-proceed") { if (INTRO) INTRO.finish(); return; }
  if (a === "ending-replay") { titleStarted = true; overlay(null); G.tp = null; if (!Progress.cur) Progress.loginGuest(); return introScreen("ending"); }
  if (a === "title") { duelStop(); overlay(null); hold("pause", false); hold("boom", false); arcCleanup(); ARCT = null; G.R = null; G.cur = null; return titleScreen(); }
  if (a === "map") { clearTimeout(loseScreen.t); arcCleanup(); return mapScreen(); }
  if (a === "shop") { SFX.step(); return shopScreen(); }
  if (a === "shop-buy") return shopBuy(t.dataset.id);
  if (a === "shop-wear") return shopWear(t.dataset.id);
  if (a === "pick-close") return void mapPickerClose(true);
  if (a === "pick-level") return void mapPickLevel(+t.dataset.stop, +t.dataset.level);
  if (a === "stop") { SFX.step(); return goStop(); }
  if (a === "mstart") { SFX.step(); syncFromJourney(); cine(null); return startRound(); }   // one tap on the story banner starts the math
  if (a === "go" || a === "again") { SFX.step(); return startRound(); }
  if (a === "arcade") return arcadeScreen();
  if (a === "next-journey" || a === "duel") { SFX.step(); return duelScreen(); }
  if (a === "duel-resume") { overlay(null); hold("pause", false); return; }
  if (a === "duel-home") { overlay(null); duelStop(); return introScreen("ending"); }
  if (a === "arc-nextlevel") { overlay(null); if (boardOn()) return showBoard({ cue: "Level passed!" }).then(arcadeScreen); return arcadeScreen(); }
  if (a === "arc-resume") return arcPause(false);
  if (a === "arctest") { overlay(null); return arcTestMenu(); }
  if (a === "arctest-play") {
    overlay(null);
    const stop = +t.dataset.stop, level = +(t.dataset.level || 1);
    if (stop === E.END_STOP) return duelTestStart(level);
    if (stop) { const built = arcLevel(stop, level); return arcScreen(built.engine, built.layout, true); }
    return arcScreen(t.dataset.eng, t.dataset.key, true);
  }
  if (a === "arctest-stay") { clearTimeout(arcTestEnd.t); arcTestEnd.tok = (arcTestEnd.tok || 0) + 1; const n = $("#arcnext"); if (n) n.innerHTML = "<b>Auto-advance stopped.</b>"; t.remove(); return; }
  if (a === "arctest-close") { overlay(null); return; }
  if (a === "dev-close") { overlay(null); return; }
  if (a === "arctest-map") { overlay(null); arcCleanup(); ARCT = null; if (!Progress.cur) Progress.loginGuest(); return mapScreen(); }
  if (a === "arc-map") { arcCleanup(); return mapScreen(); }
  if (a === "arc-next") { overlay(null); const from = +t.dataset.from; return flashScores({ cue: questLevelLabel(from, E.LEVELS) + " cleared!" }).then(() => afterBeat(from)); }
  if (a === "resume") return resume();
  if (a === "quit") { hold("pause", false); hold("boom", false); G.R.over = true; return roundStartCard(); }
  if (a === "sound") { settings.sound = !settings.sound; lset(LK.settings, settings); t.classList.toggle("on", settings.sound); t.textContent = settings.sound ? "On" : "Off"; if (!settings.sound) { BGM.stop(150); IntroTheme.stop(150); } else if (ARC && !ARC.S.paused && !ARC.S.ended) BGM.resume(); SFX.step(); return; }
  if (a === "teacher") { G.tp = null; G.tpConfirm = false; if (!Progress.cur) Progress.loginGuest(); return teacherPanel(); }
  if (a === "tp-close") { overlay(null); return; }
  if (a === "tp-arcade" && G.tp && G.tp.stop === E.END_STOP) { const lv = G.tp.level || 1; Object.assign(J, { op: 0, stop: E.END_STOP, level: 1, phase: "math", lives: 3, carry: 0, lastCarry: 0, done: false, tp: 1 }); J.phase = "arcade"; Progress.save(); G.tp = null; overlay(null); return duelScreen({ lv }); }
  if (a === "tp-arcade") { Object.assign(J, { op: 0, stop: G.tp.stop, level: G.tp.level || 1, phase: "arcade", lives: 3, carry: 0, lastCarry: 0, done: false, tp: 1 }); Progress.save(); G.tp = null; overlay(null); return arcadeScreen(); }
  if (a === "tp-jump") { Object.assign(J, { op: 0, stop: G.tp.stop, level: G.tp.level || 1, phase: "math", lives: 0, carry: 0, lastCarry: 0, done: false, tp: 1 }); Progress.save(); G.tp = null; return mapScreen(); }
  if (a === "tp-explode") { const op = E.opAtStop(G.tp.stop), st = Progress.opState(op); E.poolFor(op, G.tp.stop).forEach(f => { st.done[f.id] = 1; delete st.m[f.id]; delete st.w[f.id]; }); Progress.save(); toast("All facts at that stop exploded (review mode)"); noteOpMastery(); if (pendingOpMastery.length) { overlay(null); flushOpMastery(() => teacherPanel()); } return; }
  if (a === "tp-opmall") { overlay(null); previewOpMastery("div", () => teacherPanel(), "grand"); return; }
  if (a === "tp-opm") { overlay(null); previewOpMastery(t.dataset.op, () => teacherPanel()); return; }
  if (a === "tp-opm1") { overlay(null); previewOpMastery(t.dataset.op, () => teacherPanel(), "first"); return; }
  if (a === "msn-go") { if (msnOn && !msnOn.ready) return; closeMission(); return; }
  if (a === "tp-msimop") { (G.msim = G.msim || { op: "add", adv: false }).op = t.dataset.op; return teacherPanel(); }
  if (a === "tp-msimkind") { (G.msim = G.msim || { op: "add", adv: false }).adv = t.dataset.adv === "1"; return teacherPanel(); }
  if (a === "tp-msim") { const S = G.msim = G.msim || { op: "add", adv: false }; return msimStart(S.op, S.adv, +t.dataset.left); }
  if (a === "tp-msn") { overlay(null); previewMission(() => teacherPanel()); return; }
  if (a === "opm-go") { if (opmOn && !opmOn.ready) return; closeOpMastery(); return; }
  if (a === "tp-clearall") { if (!(FFCloud.teacher && FFCloud.user)) return; G.tp = null; return clearAllScreen(); }
  if (a === "clearall-cancel") { overlay(null); return teacherPanel(); }
  if (a === "clearall-go") return clearAllGo();
  if (a === "tp-reset") { if (!G.tpConfirm) { G.tpConfirm = true; return teacherPanel(); } G.tpConfirm = false; G.tp = null; Progress.resetAll(); toast("Progress erased"); return mapScreen(); }
});
document.addEventListener("keydown", e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (msnOn && (e.key === "Enter" || e.key === "Escape" || e.key === " ")) { e.preventDefault(); if (msnOn.ready) closeMission(); return; }
  if (opmOn && (e.key === "Enter" || e.key === "Escape" || e.key === " ")) { e.preventDefault(); if (opmOn.ready) closeOpMastery(); return; }
  if (opmOn) return;   // Joe t557u: nothing is typed (or jumped) under a mastery celebration
  audio();
  if ((G.screen === "climb" || G.screen === "intro") && !G.overlay) return;   // the arcade and the intro have their own keys
  if (G.overlay || G.screen !== "play") {
    if (e.key === "Enter") { const b = document.querySelector("#overlay-root .primary") || document.querySelector("#cine .primary:not(.again), #cine .again.show"); if (b) { e.preventDefault(); b.click(); } }
    else if (e.key === "Escape" && G.overlay === "pause") resume();
    return;
  }
  if (/^[0-9]$/.test(e.key)) { e.preventDefault(); press(document.querySelector('.key[data-key="' + e.key + '"]')); typeDigit(+e.key); return; }
  if (e.key === "Backspace" || e.key === "Delete") { e.preventDefault(); press(document.querySelector('.key[data-key="back"]')); backspace(); return; }
  if (e.key === "Enter" || e.key === "=") { e.preventDefault(); return; }   // no Go: answers are checked as they are typed
  if (e.key === "Escape" || e.key === "p") { e.preventDefault(); return; }   // Joe t479u: no keyboard pause on math minutes or duels
});
// iOS: block pinch / double-tap zoom gestures (copied)
document.addEventListener("gesturestart", e => e.preventDefault());
document.addEventListener("dblclick", e => e.preventDefault(), { passive: false });

/* ================= debug hook for tests ================= */
window.__FF = {
  E, G, Progress, settings, holds, hold, gnow, cnow, timeLeft, cnow,
  setAnim(v) { ANIM = v; }, audioState() { return { ctx: AC ? AC.state : null, theme: IntroTheme.playing, fallback: IntroTheme.usingFallback, loaded: IntroTheme.loaded, made: AUD.made, recreated: AUD.recreated, revived: AUD.revived, stalls: AUD.stalls, resyncs: AUD.resyncs, bad: AUD.bad, t: AC ? AC.currentTime : 0, bgm: BGM.playing, hint: !!(document.getElementById("sndhint") && !document.getElementById("sndhint").hidden) }; }, get audioCtx() { return AC; }, audioDeviceChanged, audioWake, setRng(fn) { G.rng = fn; },
  advance(ms) { skew += ms; },               // jump the clock forward (timer tests)
  cur() { const c = G.cur; return c && { id: c.f.id, op: c.f.op, x: c.f.x, y: c.f.y, z: c.f.z, pos: c.pos, step: c.step, review: c.review, answer: E.answerOf(c.f, c.pos), entry: c.entry }; },
  // answer the current problem as if it took `ms` milliseconds (uses the real submit path)
  answer(v, ms) { const c = G.cur; if (!c) return null; c.t0 = gnow() - (ms || 0); c.entry = String(v); submit(); return c.result || null; },
  solve(ms) { const c = G.cur; return c ? this.answer(E.answerOf(c.f, c.pos), ms) : null; },
  wrong(ms) { const c = G.cur; return c ? this.answer(E.answerOf(c.f, c.pos) + 1, ms) : null; },
  get J() { return Progress.J; }, get best() { return Progress.best; }, moveToLandmark, canMove, replayPts,
  FFCloud, showBoard, afterSignIn, signOut, accountScreen, boardRows, get SB() { return SB; },
  get points() { return Progress.points; }, get noPoints() { return Progress.noPoints; }, get roundPts() { return G.R && Object.assign({}, G.R.pts); }, ptsPop, renderPts,
  showMission, previewMission, closeMission, msnSong, get msn() { return msnOn; }, msnDraw: msnDrawScene, MSN_REX_SAYS, MSN_PETE_SAYS, MSN_PETE_GO, arcTestEnd, ARC_TEST_NEXT_MS, duelFit,
  msimStart, msimRestore, get msim() { return MSIM && { op: MSIM.op, adv: MSIM.adv, left: MSIM.left, celebrated: MSIM.celebrated }; }, MSIM_STAGES,
  noteOpMastery, instantOpm, get instantNow() { return !!INSTM; }, flushOpMastery, previewOpMastery, closeOpMastery, opmSong, rexOutfit, REX_OUTFITS, Wardrobe, reginaldOutfit, REGINALD_OUTFITS, ReginaldWardrobe, activeBoardOutfit, shopScreen, shopWallet, shopState, shop2State, shopNorm, shop2Norm, shopOpenRows, shopBuy, shopWear, shopHasNew, shopAffordableRows,
  // QA: render an operation's mastery song offline through the same tone()/noise() synth and master gain (for the .wav previews)
  msnRender(sr) { sr = sr || 44100; const keep = [AC, master, settings.sound], len = Math.ceil((msnSong().len + 0.6) * sr);   // QA: the Mission Accomplished song, offline
    AC = new OfflineAudioContext(2, len, sr); master = AC.createGain(); master.gain.value = 0.55; master.connect(AC.destination); settings.sound = true;
    try { msnPlay(); } finally { msnPlay.bus = null; } const ctx = AC; [AC, master, settings.sound] = keep;
    return ctx.startRendering().then(b => [Array.from(b.getChannelData(0)), Array.from(b.getChannelData(1))]); },
  opmRender(op, sr) { sr = sr || 44100; const keep = [AC, master, settings.sound], len = Math.ceil((opmSong(op).len + 0.6) * sr);
    AC = new OfflineAudioContext(2, len, sr); master = AC.createGain(); master.gain.value = 0.55; master.connect(AC.destination); settings.sound = true;
    try { SFX.opMastery(op); } finally { SFX.opmBus = null; } const ctx = AC; [AC, master, settings.sound] = keep;
    return ctx.startRendering().then(b => [Array.from(b.getChannelData(0)), Array.from(b.getChannelData(1))]); }, get opm() { return opmOn; }, get pendingOpMastery() { return pendingOpMastery.slice(); },
  jump(op, stop) { const J = Progress.J; Object.assign(J, { op: 0, stop, level: 1, phase: "math", lives: 0, carry: 0, lastCarry: 0, done: false, best: { stop: Math.min(stop, E.END_STOP), level: 1, done: false } }); Progress.save(); mapScreen(); },   // QA: put the save at exactly this spot (best too)
  get arc() { return ARC; },
  get duel() { const D = G.D; return D && { lv: D.lv, p: D.p, phase: D.phase, anim: D.anim && D.anim.kind, run: D.run.slice(), stats: Object.assign({}, D.stats), lives: Progress.J.lives, cfg: duelCfg(), dbg: D.dbg }; },
  duelScreen, duelStop, DUEL, DUEL_LEVELS, duelCfgFor, duelMoveFor, duelX,
  // QA preview: jump to duel level n (1-4). In a running duel it switches level; otherwise it opens a teacher-test duel (no points) at that level.
  duelLevel(n) { if (G.D && G.D.phase !== "done") return duelGoLevel(n); if (!Progress.cur) Progress.loginGuest(); Object.assign(Progress.J, { op: 0, stop: E.END_STOP, level: 1, phase: "arcade", lives: 3, carry: 0, lastCarry: 0, done: false, tp: 1 }); Progress.save(); return duelScreen({ lv: n }); },
  duelManual(v) { if (G.D) G.D.manual = v; }, duelNext, duelStep(n) { for (let i = 0; i < (n || 1); i++) duelStep(); duelDraw(); },
  duelFinish() { let n = 0; while (G.D && G.D.anim && n++ < 2000) duelStep(); if (G.D) duelDraw(); },
  // QA: an Arcade Test run. Same entry as the Arcade Test menu: arcTest(eng, key) plays that layout; with no key it plays the first journey landmark that uses the engine at level 1.
  arcTest(eng, key) { if (!Progress.cur) Progress.loginGuest(); if (key) return arcScreen(eng, key, true); const b = arcLevel(ENGINE_AT_STOP.indexOf(eng) + 1, 1); return arcScreen(b.engine, b.layout, true); },
  arcTestStop(stop, level) { if (!Progress.cur) Progress.loginGuest(); const b = arcLevel(stop, level || 1); return arcScreen(b.engine, b.layout, true); }, ENGINE_AT_STOP,
  arcTestMenu, ARCADE_LAYOUTS,
  blip, get blips() { return BLIPS; }, BLIP_VOL, BLIP_EVERY, BLIP_DUR, BLIP_ATK, BLIP_PITCH, typedBlips, TITLE_SAY, titleSayFinish, typePauseMs, TYPE_MS, TYPE_PAUSE_COMMA, TYPE_PAUSE_END, TYPE_PAUSE_ELLIPSIS, bgm: BGM, introTheme: IntroTheme, rotateCheck, titleNarration, sfx: SFX, streakFreq, mathClockBeat, get mathClockTicks() { return mathClockTicks; }, arcCleanup, arcPause, get intro() { return INTRO; }, Scenes, sceneStop, syncScene, introScreen, introSeen, titleStart, replayIntro, attractEnd, attractPress, openingContinue, get opening() { return OPEN ? { ready: OPEN.ready, started: !!OPEN.t0, music: OPEN.music, replay: OPEN.replay } : null; }, get openingLog() { return OPENLOG; }, OPEN_SCORES_MS, OPEN_NARR_MS, OPEN_FADE_S, attractShow, get attract() { return attractLive() ? { step: ATTR.step, show: ATTR.show, fromIdle: !!ATTR.fromIdle } : null; }, get freshOpen() { return FRESH_OPEN; }, ATTRACT_MS, ATTRACT_FIRST_MS, ATTRACT_IDLE_MS, ATTRACT_FLASH_MS, attractIdleGo, attractHasPage2, attractCover, attractUncover, flashScores, levelWon, levelWonLabel, rexIconSrc, INTRO_LINES, ENDING_LINES, EPISODES, arcLevel,
  // jump straight into the stop-1 Climb (Harbor Heist) with n lives
  climb(n) { const J = Progress.J; Object.assign(J, { op: 0, stop: ENGINE_AT_STOP.indexOf("climb") + 1, phase: "arcade", lives: n == null ? 3 : n, carry: 0, lastCarry: 0, done: false }); Progress.save(); overlay(null); return arcadeScreen(); },
  afterBeat,
  mapScreen, goStop, startRound, endRound, arcadeLost, arcadeScreen, titleScreen, teacherPanel, guest() { Progress.loginGuest(); },
  reset() { Progress.resetAll(); }
};
/* ================= hidden developer panel (opened from the keyboard only; nothing on screen points to it) ================= */
const devOpen = () => {
  overlay('<div class="kick">Developer</div><h2>Jump to any level</h2>' +
    '<form id="devgo" class="acform" autocomplete="off"><label class="acfield" for="devn"><span>Level 1-44</span><input id="devn" class="acin" inputmode="numeric" maxlength="2" autocomplete="off" placeholder="1-44"></label>' +
    '<button class="big primary" type="submit">Play it ▶</button></form>' +
    '<p style="font-size:.82rem;margin:8px 0 0">Test mode: no math, nothing is saved, no points. Every level is open.</p>' +
    '<div class="btnrow"><button class="big secondary" data-act="arctest">🕹️ Arcade Test list</button><button class="big secondary" data-act="teacher">Teacher tools</button><button class="big secondary" data-act="dev-close">Close</button></div>', "dev");
  const f = document.getElementById("devgo"), n = document.getElementById("devn");
  f.addEventListener("submit", e => {
    e.preventDefault(); e.stopPropagation(); const v = Math.floor(+n.value);
    if (!(v >= 1 && v <= 44)) { n.value = ""; n.focus(); return; }
    overlay(null); const stop = Math.ceil(v / 4), level = ((v - 1) % 4) + 1;
    if (!Progress.cur) Progress.loginGuest();
    if (stop === E.END_STOP) return duelTestStart(level);
    const built = arcLevel(stop, level); return arcScreen(built.engine, built.layout, true);
  });
  setTimeout(() => n.focus(), 50);
};
{ const W = atob("cmV4NDQ="); let arm = 0, buf = "";
  document.addEventListener("keydown", e => {
    const k = String(e.key || "").toLowerCase();
    if (G.overlay === "dev" && k === "escape") { e.preventDefault(); e.stopImmediatePropagation(); overlay(null); return; }
    if (e.ctrlKey && e.shiftKey && !e.altKey && !e.metaKey && k === "f") {
      if (G.screen === "title" || G.screen === "map" || G.overlay === "dev" || G.overlay === "arctest" || G.overlay === "teacher") { e.preventDefault(); e.stopImmediatePropagation(); arm = Date.now() + 6000; buf = ""; }
      return;
    }
    if (!arm) return;
    if (Date.now() > arm) { arm = 0; return; }
    if (k === "shift" || k === "control" || k === "alt" || k === "meta") return;
    buf += k;
    if (W.indexOf(buf) !== 0) { arm = 0; buf = ""; return; }
    e.preventDefault(); e.stopImmediatePropagation();
    if (buf === W) { arm = 0; buf = ""; devOpen(); }
  }, true);
}
/* ================= new-version check (Joe t543u-t545u: the installed Chrome web app kept an old copy) =================
   build.sh stamps FF_BUILD with the build's hash. When the app comes back to the front (and every 10 minutes) it re-downloads
   index.html (cache "reload" also refreshes the browser cache) and, if the live stamp differs, reloads, but only on the title
   screen or the map with nothing open, so no one loses a level. One try per new stamp per session (no reload loops). */
{ const FF_BUILD = "__FF_BUILD__"; let busy = 0, lastAt = 0;
  const check = () => {
    if (!/^[0-9a-f]{8,}$/.test(FF_BUILD) || busy || !/^https?:$/.test(location.protocol) || Date.now() - lastAt < 60000) return;
    busy = 1; lastAt = Date.now();
    fetch(location.href.split("#")[0], { cache: "reload" }).then(r => r.ok ? r.text() : "").then(txt => {
      const m = /const FF_BUILD = "([0-9a-f]{8,})"/.exec(txt || ""); if (!m || m[1] === FF_BUILD) return;
      if (sessionStorage.getItem("ff.vc.tried") === m[1]) return;
      if ((G.screen === "title" || G.screen === "map") && !G.overlay && !document.querySelector(".lvpick")) { sessionStorage.setItem("ff.vc.tried", m[1]); location.reload(); }
      else lastAt = 0;   // mid-game: try again the next time it comes to the front
    }).catch(() => {}).finally(() => { busy = 0; });
  };
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") check(); });
  window.addEventListener("focus", check); setInterval(check, 600000); setTimeout(check, 5000);
}
/*PART2-INCLUDE*/
titleScreen();
{ const m = DEBUG && /[?&]mission=1/.exec(location.search); if (m) { if (!Progress.cur) Progress.loginGuest(); window.__FF.previewMission(); } }   // QA preview, shown at once so the title 'Tap to start' never flashes first (Joe 2026-12-02)   // QA preview: ?debug=1&mission=1 shows the Mission Accomplished screen (no points)
{ const m = DEBUG && /[?&]duel=([1-4])/.exec(location.search); if (m) setTimeout(() => window.__FF.duelLevel(+m[1]), 400); }   // QA preview: ?debug=1&duel=N opens a test duel (no points) at level N
rotateCheck();
if (FFCloud.enabled()) {
  FFCloud.onChange(() => {
    if (G.screen !== "title" || G.overlay) return;
    if (attractLive()) { if (ATTR.show === "scores" || ATTR.show === "scores2") attractScores(ATTR.show === "scores2" ? 1 : 0); return; }
    const b = document.querySelector(".cscreen.title .tbtns"), n = document.querySelector(".cscreen.title .tnote");
    if (b) b.innerHTML = titleBtns(); if (n) n.innerHTML = titleNote();
  });
  FFCloud.init().catch(() => {});
  const flush = () => { if (Progress.mode === "cloud") Progress.sync(); };
  document.addEventListener("visibilitychange", () => { if (document.hidden) flush(); });
  addEventListener("pagehide", flush);
  addEventListener("online", flush);   // back online: send the saved copy
}
})();
