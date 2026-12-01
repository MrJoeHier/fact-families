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
const DEBUG = /[?&]debug=1/.test(location.search);
let ANIM = 1; // 0 in tests to skip animations

/* ================= audio + haptics (copied synth from long division) ================= */
let AC = null, master = null;
function audio() {
  if (!settings.sound) return null;
  try {
    if (!AC) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; AC = new C(); master = AC.createGain(); master.gain.value = 0.55; master.connect(AC.destination); }
    if (AC.state === "suspended") { const p = AC.resume(); if (p && p.catch) p.catch(() => {}); }
  } catch (e) { return null; }
  return AC;
}
function tone(f, t0, dur, type, g, f2) {
  const ac = audio(); if (!ac) return;
  const t = ac.currentTime + t0, o = ac.createOscillator(), gn = ac.createGain();
  o.type = type || "sine"; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(g || 0.2, t + 0.012); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(gn); gn.connect(master); o.start(t); o.stop(t + dur + 0.05);
}
function noise(t0, dur, g, freq) {
  const ac = audio(); if (!ac) return;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur)), buf = ac.createBuffer(1, len, ac.sampleRate), data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource(), bp = ac.createBiquadFilter(), gn = ac.createGain();
  src.buffer = buf; bp.type = "bandpass"; bp.frequency.value = freq || 2500; bp.Q.value = 0.8; gn.gain.value = g || 0.1;
  src.connect(bp); bp.connect(gn); gn.connect(master); src.start(ac.currentTime + t0);
}
// Streak tones: C major from middle C4 up to C5 (notes 1–8), then chromatic half-steps from C5 to C6 (notes 8–20). Note 20 is C6. Past 20 the tone holds on C6, the resolving note — it does not wrap or drop. Same triangle timbre and gain throughout.
const MAJOR8 = [0, 2, 4, 5, 7, 9, 11, 12];   // C D E F G A B C
function streakFreq(n) {
  const k = Math.max(1, n | 0);
  let midi;
  if (k <= 8) midi = 60 + MAJOR8[k - 1];           // C4 … C5
  else if (k >= 20) midi = 84;                     // C6 and hold
  else midi = 72 + (k - 8);                        // C#5 … B5 (notes 9–19)
  return 440 * Math.pow(2, (midi - 69) / 12);
}
const SFX = {
  key() { tone(700, 0, 0.05, "triangle", 0.08); },
  tick(n) { tone(streakFreq(n), 0, 0.13, "triangle", 0.16); },
  quick(n) { SFX.tick(n); },
  buzz() { tone(150, 0, 0.3, "sawtooth", 0.16, 85); tone(156, 0, 0.3, "square", 0.07, 90); },
  boom() { noise(0, 0.5, 0.35, 500); noise(0, 0.25, 0.2, 2400); tone(220, 0, 0.45, "sine", 0.25, 50); [1047, 1319, 1568].forEach((f, i) => tone(f, 0.12 + i * 0.06, 0.2, "triangle", 0.09)); },
  win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.32, "triangle", 0.17)); tone(1568, 0.38, 0.45, "sine", 0.07); },
  level() { [523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.12, 0.28, "triangle", 0.17)); tone(1047, 0.72, 0.7, "sine", 0.1); tone(1319, 0.72, 0.7, "sine", 0.07); },
  lose() { [392, 330, 392, 523].forEach((f, i) => tone(f, i * 0.12, 0.22, "triangle", 0.09)); },   // a little "oh well" that ends up, not a scary descent
  fanfare() { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.26, "triangle", 0.16)); tone(1319, 0.36, 0.32, "sine", 0.08); tone(1568, 0.44, 0.4, "sine", 0.07); },
  step() { tone(440, 0, 0.08, "triangle", 0.14); tone(659, 0.06, 0.13, "triangle", 0.14); },
  jump() { tone(330, 0, 0.12, "square", 0.06, 660); },
  bonus() { tone(988, 0, 0.07, "square", 0.05); tone(1319, 0.06, 0.09, "square", 0.05); },
  coin() { tone(1319, 0, 0.06, "square", 0.07); tone(1760, 0.06, 0.16, "square", 0.07); },
  hit() { tone(523, 0, 0.12, "square", 0.08, 262); tone(392, 0.12, 0.12, "square", 0.08, 196); tone(262, 0.24, 0.3, "square", 0.08, 98); },
  throw() { noise(0, 0.12, 0.08, 700); tone(120, 0, 0.12, "sine", 0.12, 70); },
  hop() { tone(520, 0, 0.06, "square", 0.05, 780); },
  splash() { noise(0, 0.35, 0.12, 900); tone(300, 0, 0.25, "sine", 0.08, 90); },
  squawk() { tone(880, 0, 0.07, "square", 0.07, 1320); tone(1568, 0.08, 0.06, "square", 0.06, 980); tone(1174, 0.14, 0.1, "square", 0.05, 700); },  // Pete's parrot, playful
  tock() { tone(880, 0, 0.04, "square", 0.05); tone(1320, 0.03, 0.05, "sine", 0.04); },  // last-seconds clock tick (Crossing)
  clockTick(urgent) { // last-10s math countdown: punchy click (~2.2x the old gain; last 5s a bit louder) that cuts through answer tones on iPad without going harsh
    if (urgent) { noise(0, 0.016, 0.16, 2800); tone(1320, 0, 0.03, "square", 0.15); }
    else { noise(0, 0.014, 0.12, 2400); tone(1100, 0, 0.026, "square", 0.10); }
  },

  grab() { tone(392, 0, 0.06, "triangle", 0.1); tone(523, 0.05, 0.08, "triangle", 0.1); },
  dig() { noise(0, 0.1, 0.07, 2200); noise(0.1, 0.1, 0.06, 1800); },
  trap() { tone(660, 0, 0.08, "square", 0.05); tone(440, 0.08, 0.12, "square", 0.05); },
  exit() { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.08, 0.14, "square", 0.05)); },
  bump() { tone(140, 0, 0.06, "square", 0.05); },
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
    if (!gain || gain.context !== ac) { gain = ac.createGain(); gain.gain.value = 0.28; gain.connect(master); }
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
    const tune = TUNES[name] || TUNES.climb, div = tune.div || 4, len = tune.melody.length;
    const stepDur = (60 / (tune.bpm * rate)) / div, horizon = ac.currentTime + 0.3;
    while (origin + step * stepDur < horizon) {
      const t = origin + step * stepDur, i = step % len, m = tune.melody[i], b = tune.bass[i];
      if (m) blip(midi(m), t, stepDur * 0.9, "square", 0.07);
      if (b) blip(midi(b), t, stepDur * 1.1, "triangle", 0.05);
      if (tune.hat[i]) tick(t, 0.025);
      step++;
    }
    timer = setTimeout(schedule, 70);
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
  return { start, stop, pause, resume, TUNES, get name() { return name; }, get playing() { return playing && !paused; }, get rate() { return rate; } };
})();

const canVibrate = typeof navigator !== "undefined" && !!navigator.vibrate;
function haptic(p) { if (settings.haptics && canVibrate) { try { navigator.vibrate(p); } catch (e) {} } }

/* ================= game clock (pausable) ================= */
// Everything timed uses gnow(): it stops while any "hold" is on (pause menu, app hidden, feedback/explosion animations).
let pausedAt = null, pausedTotal = 0, skew = 0, lastClockBeat = null, mathClockTicks = 0; const holds = new Set();
const rawNow = () => performance.now() + skew;
const gnow = () => (pausedAt != null ? pausedAt : rawNow()) - pausedTotal;
function hold(r, on) {
  if (on) holds.add(r); else holds.delete(r);
  if (holds.size && pausedAt == null) pausedAt = rawNow();
  else if (!holds.size && pausedAt != null) { pausedTotal += rawNow() - pausedAt; pausedAt = null; }
}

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
const newRec = () => ({ id: "guest", name: "Guest", v: 2, map: 2, pools: {}, journey: E.newJourney(), stats: {}, ts: 0 });
function normRec(r) {
  r.pools = r.pools || {}; r.stats = r.stats || {}; r.coins = r.coins || {}; r.journey = E.upgradeJourney(r.journey); r.v = 3;
  r.points = r.points || { total: 0, paid: {} };
  // map v2 (final story plan, 2026-11-30): same 10 stops and the same math at each stop, but most stops changed game, so the
  // per-level collected-coin lists (indices into the old game's coins) are cleared. Stop, level, lives, treasure and facts all stay.
  if ((r.map || 1) < 2) { r.coins = {}; r.map = 2; r.ts = Date.now(); }
  return r;
}
const Progress = {
  cur: null, mode: "guest", db: LocalDB, name: "Guest",
  loginGuest() {
    const raw = LocalDB.load(), mig = !!raw && (raw.map || 1) < 2, r = normRec(raw || newRec());
    this.db = LocalDB; this.cur = r; this.mode = "guest"; this.name = "Guest"; if (mig) this.save(); return r;
  },
  loginCloud(rec, name) {
    const r = normRec(rec || newRec()); r.id = FFCloud.uid; r.name = name;
    this.db = CloudStore; this.cur = r; this.mode = "cloud"; this.name = name; this.save(); return r;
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
    if (this.mode !== "cloud" || !this.cur || !FFCloud.user) return Promise.resolve(false);
    if (!this.cur.created) this.cur.created = Date.now();   // fixed once: the rules refuse a changed 'created'
    const snap = this.snapshot();
    return FFCloud.saveMine(snap, { skipBoard: !!(snap.journey && snap.journey.tp) }).then(() => true, e => { console.warn("save queued", e); return false; });
  },
  get J() { return this.cur.journey; },
  opState(op) {
    const r = this.cur; if (!r.pools[op]) r.pools[op] = E.newState(op);
    const st = r.pools[op];   // mixed stops: own shuffle bag, mastery read/written in each operation's state
    if (op === "mixed" && !st.__view) { E.mixedState(st, o => this.opState(o)); Object.defineProperty(st, "__view", { value: true }); }
    return st;
  },
  stopStats(op, stop) { const k = op + "-" + stop; return this.cur.stats[k] || (this.cur.stats[k] = { rounds: 0, wins: 0, losses: 0, arcadeWins: 0 }); },
  save() {
    if (!this.cur) return; this.cur.ts = Date.now();
    if (!(this.cur.journey && this.cur.journey.tp)) FFCloud.touchReach(this.cur, this.cur.ts);
    this.db.save(this.snapshot());
  },
  addTreasure(n) { this.cur.treasure = (this.cur.treasure || 0) + n; this.save(); },
  // points (separate from coins/treasure; only ever go up). A journey started by the teacher Jump / "Play arcade" tools
  // (journey.tp) and Arcade Test runs earn nothing.
  get points() { return (this.cur && this.cur.points && this.cur.points.total) || 0; },
  get noPoints() { return !this.cur || !!(this.cur.journey && this.cur.journey.tp) || !!ARCT; },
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
// Final story plan (Joe 2026-11-30): 10 landmarks + the Rowboat Duel (stop 11, the end point). Ops still cycle Add, Sub, Mult, Div, Mixed twice (E.STOP_OPS).
const ENGINE_AT_STOP = ["crossing", "runner", "cave", "climb", "crossing", "runner", "climb", "cave", "runner", "crossing"];
const ENGINE_INFO = { climb: { name: "Climb", like: "Donkey Kong style", c1: "#2a3f6b", c2: "#070d1c" }, crossing: { name: "Crossing", like: "Frogger style", c1: "#1d6b6b", c2: "#062020" },
  runner: { name: "Runner", like: "Pitfall style", c1: "#5d7a24", c2: "#141c06" }, cave: { name: "Treasure Cave", like: "Lode Runner style", c1: "#7a5a32", c2: "#1c1206" } };
// ONE quest on ONE map (Joe 2026-11-28): chase Pirate Pete across Pirate Island and get the map and the Ruby Treasure back.
// Stop n: math minute in E.opAtStop(n) (Add, Sub, Mult, Div, Mixed, twice), then 4 arcade levels of ENGINE_AT_STOP[n-1].
const EPISODES = [
  { op: "quest", name: "Pirate Island", end: "Rowboat Duel", endLine: "Rex caught up with Pete in his rowboat. Swords up!",
    stops: ["Port Town Chase", "Aboard the Black Factor", "The Treasure Hold", "Crow's Nest Climb", "Shipwreck Reef", "Skull Island", "Cliffs of Insanity", "Crystal Caves", "Danger Mountain", "Shark Lagoon"],
    // story banners on the map before each stop (story[0] = stop 1 ...), endStory at the end point (the Rowboat Duel)
    story: [
      "Pirate Pete snatched the treasure map right here in Port Town! Dodge the wagons, cross the docks, and leap aboard his ship, the Black Factor, before it sets sail!",
      "Rex made it aboard the Black Factor! Pete is running from the stern to the bow with the map. Chase him the whole length of the ship!",
      "Below deck, sleepy deckhands guard Pete's gold. Grab the gold, then find Pirate Pete!",
      "Pete climbed the mast to the crow's nest, and a storm is coming! Climb the rigging, dodge the barrels he rolls down, and grab a mop to swish them away!",
      "Crash! The Black Factor hit a reef! From the tilted wreck, hop across the floating wreckage and waves to the beach of Skull Island.",
      "Pirate boot prints lead into the jungle... Let's go! Watch out for the wild boar!",
      "The trail ends at giant Skull Rock! Climb the vines and ledges beside the waterfall, and watch out for what Pete rolls down!",
      "Watch out for the Gorilla Guardians! Deep in the glowing crystal caves, collect the gold and find the ruby treasure.",
      "That sneaky parrot gave the rubies to Pete! Got to catch that Pirate Pete! Race down Danger Mountain through the jungle.",
      "Pete is rowing off with the rubies! He's getting away! Hop across Shark Lagoon and jump into his rowboat!"
    ],
    endStory: "Rex jumped into Pete's rowboat! It's a duel for the ruby treasure, and fast answers are Rex's sword!" }
];
// arcade for (stop, level): built from the four hand-made levels with knobs + layout changes (see arcLevel below)
const W_ARC = 224;   // arcade buffer width (ArcadeKit.W)
const ARC_BASE = { climb: "harborHeist", crossing: "harborCrossing", runner: "deckChase", cave: "shipsHold" };
const stopName = (ep, stop) => (EPISODES[0].stops[stop - 1]) || (ENGINE_INFO[ENGINE_AT_STOP[stop - 1]].name + " " + stop);
const endName = ep => EPISODES[ep].end || "Treasure";
const opName = op => E.OP_NAMES[op];
const formText = stop => stop >= E.FORM_B_FROM ? "Mix: answer after = plus missing first or second number" : "Answer after the equal sign";
function setStop(op, stop) {
  G.op = op; G.stop = stop; G.st = Progress.opState(op); G.pool = E.poolFor(op, stop); G.poolKey = E.poolKey(op, stop);
}
function syncFromJourney() { const J = Progress.J; setStop(E.opAtStop(J.stop), Math.min(J.stop, E.STOPS)); }

function timeLeft() { const R = G.R; if (!R) return E.ROUND_SECS; if (R.over) return R.leftAtEnd; return Math.max(0, E.ROUND_SECS - (gnow() - R.t0) / 1000); }
// Math-round countdown ticks, locked to timeLeft()/gnow() so they freeze during pause and the mastery-color flash.
// 10–6 s: one beat per second (5 ticks). 5–0 s: two beats per second (10 ticks). No tick at 0 (the round is over).
function mathClockBeat(t) {
  if (t > 10 || t <= 0) return null;
  if (t > 5) return "s" + Math.ceil(t);
  return "h" + (Math.ceil(t * 2) / 2);
}
function syncMathClock() {
  const R = G.R;
  if (!R || R.over || holds.size) { if (!R || R.over) lastClockBeat = null; return; }
  const t = timeLeft(), beat = mathClockBeat(t);
  if (beat != null && beat !== lastClockBeat) { lastClockBeat = beat; mathClockTicks++; SFX.clockTick(t <= 5); }
  if (t > 10) lastClockBeat = null;
}
/* ================= rendering ================= */
function meterColor(p) { return p > 60 ? "#3d8b3a" : p > 30 ? "#d18f1c" : "#c23b2a"; }
function renderTimer() {
  const el = $("#h-time"), t = timeLeft();
  el.querySelector(".tv").textContent = t > 59 ? "1:00" : String(Math.ceil(t));
  el.style.setProperty("--p", Math.max(0, Math.min(1, t / E.ROUND_SECS)).toFixed(4));
  el.classList.toggle("warn", t < 30 && t >= 15); el.classList.toggle("danger", t < 15);
  el.classList.toggle("paused", holds.has("pause") || holds.has("hidden"));
  el.setAttribute("aria-label", "Time left " + Math.ceil(t) + " seconds");
}
function renderHeader(drain) { syncScene();
  const R = G.R;
  $("#h-lvname").textContent = G.st ? "Pirate Island · Landmark " + G.stop + " · " + stopName(0, G.stop) : "Fact Families";
  $("#h-level").textContent = G.st ? ({ add: "Add", sub: "Sub", mul: "Mult", div: "Div", mixed: "Mixed" })[G.op] + " · Landmark " + G.stop : "";
  $("#h-prob").textContent = R ? Math.min(R.solved + 1, E.PROBLEMS_PER_ROUND) + "/" + E.PROBLEMS_PER_ROUND : "";
  const s = R ? R.strength : 100, m = $("#h-meter");
  m.querySelector(".fillbar").style.width = s + "%"; m.querySelector(".fillbar").style.background = meterColor(s);
  m.querySelector(".pct").textContent = s + "%"; m.setAttribute("aria-label", "Strength " + s + " percent");
  if (drain) { m.classList.remove("drain"); void m.offsetWidth; m.classList.add("drain"); }
  renderPts(); renderTimer();
}
function renderPips() {
  const R = G.R, n = E.PROBLEMS_PER_ROUND; let h = "";
  for (let i = 0; i < n; i++) h += '<i class="' + (R && i < R.solved ? "on" : R && i === R.solved ? "now" : "") + '"></i>';
  $("#pips").innerHTML = h;
}
function renderConq() {
  if (!G.pool) return;
  const c = E.conquered(G.st, G.pool);
  const el = $("#conq"), duel = document.body.classList.contains("duel");
  el.classList.toggle("dbar", duel);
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
  $("#tag").innerHTML = c.step === 1 ? "<b>●</b> yellow-orange · 1 of 3" : c.step === 2 ? "<b class='t2'>●●</b> red-orange · 2 of 3" : "";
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
  const v = fmtPts(Progress.points), off = Progress.noPoints;
  $$(".ptsv").forEach(el => { el.textContent = v; });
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
  setTimeout(() => { p.remove(); ptsPop.live = Math.max(0, (ptsPop.live || 1) - 1); }, 1100);
}

/* ================= overlays + full screens ================= */
function overlay(html, type) {
  const root = $("#overlay-root");
  if (!html) { root.innerHTML = ""; G.overlay = null; return; }
  root.innerHTML = '<div class="overlay"><div class="card' + (type === 'arctest' ? ' card-arc' : '') + '">' + html + "</div></div>"; G.overlay = type || "card";
}
// the math-minute backdrop for the landmark Rex is at (11 = the Rowboat Duel)
function sceneStop() { const J = Progress.cur ? Progress.J : null; return J && J.stop === E.END_STOP ? E.END_STOP : Math.max(1, Math.min(E.STOPS, G.stop || 1)); }
function syncScene() { if (typeof Scenes !== "undefined") Scenes.sync(sceneStop()); }
function cine(html, type) {
  const c = $("#cine"); Voice.stop(); introStop();
  if (!html) { c.hidden = true; c.innerHTML = ""; G.screen = "play"; syncScene(); return; }
  c.innerHTML = html; c.hidden = false; G.screen = type;
  if (typeof BGM !== "undefined") BGM.stop(0);
}
/* ================= voices (Rex narration + intro dialogue): mp3s decoded once, played through WebAudio after the first tap ================= */
const AUDIO_VER = "20261129e";   // cache-bust so iPad/Safari pick up new clips (Rex now voiced by ElevenLabs "VALF - Young & Energetic")
const vsrc = p => p + "?v=" + AUDIO_VER;
const VOICE_SRC = { title: vsrc("assets/audio/narration-title.mp3"), mom1: vsrc("assets/audio/intro-mom1.mp3"), rex1: vsrc("assets/audio/intro-rex1.mp3"), mom2: vsrc("assets/audio/intro-mom2.mp3"), rex2: vsrc("assets/audio/intro-rex2.mp3"),
  emom1: vsrc("assets/audio/ending-mom1.mp3"), erex1: vsrc("assets/audio/ending-rex1.mp3"), emom2: vsrc("assets/audio/ending-mom2.mp3"), erex2: vsrc("assets/audio/ending-rex2.mp3") };
const Voice = (() => {
  const bufs = {}, loading = {}, log = []; let cur = null, gain = null, tok = 0;
  function load(k) {
    if (bufs[k]) return Promise.resolve(bufs[k]); if (loading[k]) return loading[k];
    const ac = audio(); if (!ac || !window.fetch) return Promise.resolve(null);
    return (loading[k] = fetch(VOICE_SRC[k]).then(r => r.arrayBuffer()).then(a => new Promise((res, rej) => ac.decodeAudioData(a, res, rej)))
      .then(bf => (bufs[k] = bf)).catch(e => { log.push("error " + k + " " + e); delete loading[k]; return null; }));
  }
  function stop() { tok++; if (cur) { const c = cur; cur = null; try { c.src.onended = null; c.src.stop(); } catch (e) {} } }
  // resolves with the clip length in seconds (0 when sound is off or the clip can't play); onend runs when it finishes by itself
  function play(k, onend) {
    stop(); const my = tok;
    if (!settings.sound) return Promise.resolve(0);
    return load(k).then(bf => {
      const ac = audio(); if (!bf || !ac || my !== tok || !settings.sound) return 0;
      if (!gain) { gain = ac.createGain(); gain.gain.value = 0.95; gain.connect(ac.destination); }
      const src = ac.createBufferSource(), me = { src, k, dur: bf.duration, onend }; src.buffer = bf; src.connect(gain); cur = me;
      src.onended = () => { if (cur === me) { cur = null; log.push("end " + k); if (me.onend) me.onend(); } };
      src.start(); log.push("play " + k); return bf.duration;
    });
  }
  function endNow() {   // tests: finish the current clip and run its onend (title → intro, etc.)
    if (!cur) return false;
    const me = cur; cur = null;
    try { me.src.onended = null; me.src.stop(); } catch (e) {}
    log.push("end " + me.k); if (me.onend) me.onend(); return true;
  }
  return { load, play, stop, endNow, log, get playing() { return cur ? cur.k : null; }, preload() { Object.keys(VOICE_SRC).forEach(load); } };
})();
const introSeen = () => !!lget(LK.intro, 0);
let titleStarted = false;
function titlePlayLabel() {   // saved progress on this device -> "Continue · Landmark 4, level 2"
  const r = lget(LK.guest, null), j = r && r.journey && r.journey.v === 3 ? r.journey : null;
  if (!j || (j.stop === 1 && (j.level || 1) === 1 && j.phase === "math" && !r.treasure)) return "Play as Guest";
  if (j.done || j.stop > E.STOPS) return "Continue · quest complete";
  return "Continue · Landmark " + j.stop + ", level " + (j.level || 1);
}
function titleScreen() {
  arcCleanup(); hold("menu", true); overlay(null); G.R = null; G.cur = null;
  cine('<div class="cscreen title"><div class="tbgblur" style="background-image:url(' + ASSETS.title + ')"></div><img class="hero" src="' + ASSETS.title + '" alt="Young Rex Ranger on a pirate beach, with Pirate Pete and his parrot on the Black Factor under its Jolly Roger, and a chest of rubies"><div class="tgrad"></div>' +
    (titleStarted ? "" : '<button class="tveil primary" data-act="tveil" aria-label="Tap to start"><span>▶ Tap to start</span></button>') +
    '<button class="tmute" data-act="tmute" aria-label="Sound on or off">' + (settings.sound ? "🔊" : "🔇") + "</button>" +
    '<div class="tbox"><div class="tlogo"><span class="tl1">MAN <span>vs.</span></span><span class="tl2">MATH</span></div><div class="tsub">Fact Families Treasure Hunt</div>' +
    '<div class="tbtns">' + titleMain() + '<div class="trow"><button class="tarc" data-act="arctest">🕹️ Arcade Test <small>all 40 levels, no math</small></button><button class="tarc tintro" data-act="intro-replay">🎬 Intro <small>watch it again</small></button></div></div>' +
    '<div class="tnote">' + (FFCloud.enabled() && (!FFCloud.gated || FFCloud.user) ? (FFCloud.user ? "Signed in · scores save online" : "Guest progress saves on this device") : "Prototype · progress saves on this device") + '<br><span style="opacity:.8;font-size:.85em">Best with sound on 🔊</span></div></div></div>', "title");
}
// title buttons: guest-only while the cloud is off; with accounts: sign in / play as me, guest, scoreboard
function titleMain() {
  if (!FFCloud.enabled()) return '<button class="tstart" data-act="guest">' + titlePlayLabel() + "</button>";
  const u = FFCloud.user;
  // teacher preview (not open to students yet): the normal guest button, plus one small sign-in button; no scoreboard until a teacher signs in
  if (FFCloud.gated && !u) return '<button class="tstart" data-act="guest">' + titlePlayLabel() + '</button><div class="trow tacct"><button class="tarc tsmall" data-act="signin">🔑 Teacher preview · sign in' + (FFCloud.down ? " (can't reach it · try again)" : "") + "</button></div>";
  const main = u ? '<button class="tstart" data-act="play-acct">▶ Play as ' + esc(FFCloud.name || FFCloud.nameFromUser(FFCloud.username)) + "</button>"
    : '<button class="tstart" data-act="signin">' + (FFCloud.ready ? "Sign in to save your scores" : FFCloud.down ? "Can't reach the scoreboard · Try again" : "Connecting to the scoreboard…") + "</button>";
  return main + '<div class="trow tacct">' + (u ? '<button class="tarc tsmall" data-act="signout">Sign out</button>' : '<button class="tarc tsmall" data-act="guest">' + titlePlayLabel() + "</button>") +
    '<button class="tarc tsmall" data-act="board">🏆 Scoreboard</button></div>';
}
function titleStart() {   // first tap: unlock audio, Rex tells the start of the story, then (first time on this device) the intro plays
  titleStarted = true; const v = document.querySelector(".tveil"); if (v) v.remove();
  audio(); Voice.preload();
  Voice.play("title", () => { setTimeout(() => { if (G.screen === "title" && !G.overlay && !introSeen()) startGame(); }, 900); });
}
function startGame() { Progress.loginGuest(); if (!introSeen()) return introScreen(); SFX.step(); mapScreen(); }
/* ================= accounts (same Long Division accounts; OFF until the ff_ rules are published: see FFCloud) ================= */
// After sign-in (or "Play as me"): load the account, fold in this device's guest progress, save, play.
async function afterSignIn() {
  hold("menu", true);
  let got = null; try { got = await FFCloud.loadMine(); } catch (e) { got = null; }
  if (!got) { toast("Couldn't load your account. Try again."); return titleScreen(); }
  const guest = lget(LK.guest, null), useGuest = FFCloud.hasProgress(guest);
  const rec = useGuest ? FFCloud.mergeRecs(got.rec, guest) : got.rec;
  Progress.loginCloud(rec, got.name);
  if (useGuest) { try { localStorage.removeItem(LK.guest); } catch (e) {} setTimeout(() => toast("Your guest progress was added to your account."), 300); }
  Progress.sync();   // don't wait: offline it stays queued (device copy in ff.acct.v1)
  titleStarted = true; overlay(null);
  if (!introSeen()) return introScreen();
  SFX.step(); mapScreen();
}
async function signOut() { await Promise.race([Progress.sync(), new Promise(r => setTimeout(r, 3000))]);   // offline: the device copy keeps it
  await FFCloud.signOut(); Progress.cur = null; Progress.mode = "guest"; Progress.db = LocalDB; overlay(null); titleScreen(); }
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
    (guestHas ? '<div class="achint">Your guest progress on this device will be added to your account.</div>' : "") +
    '<div class="btnrow"><button class="big secondary" data-act="ac-close">Back</button></div>', "account");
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
      await afterSignIn();
    } catch (err) {
      busy = false; f.querySelectorAll("input, button").forEach(x => { x.disabled = false; });
      say(FFCloud.authErr(err), "bad");
    }
  });
  const n = document.getElementById("acname"); if (n && !matchMedia("(pointer: coarse)").matches) setTimeout(() => n.focus(), 50);
}

/* ================= the scoreboard (Fact Families rows only) =================
   Ranks: beat Pete first, then landmark, then arcade level, then points, then most recent. Facts mastered is shown, not ranked.
   Man vs. Math standard: opens scrolled to the TOP (scrollTop 0 after render and again on the next frame), never scrolls to my
   row (it stays highlighted with a YOU tag), and a live refresh keeps the current scroll position. */
const boardOn = () => FFCloud.boardVisible();
let SB = null;
function boardRows() {
  let rows = Object.values(FFCloud.board || {}).map(v => Object.assign({}, v));
  const c = Progress.cur;
  if (c && Progress.mode === "cloud" && FFCloud.uid && !(c.journey && c.journey.tp)) {   // my own row straight from this device, so a fresh win shows at once
    const i = rows.findIndex(r => r.uid === FFCloud.uid), mine = Object.assign(FFCloud.rowOf(c, Progress.name), { uid: FFCloud.uid });
    if (i >= 0) rows[i] = Object.assign({}, rows[i], mine, { name: rows[i].name, points: Math.max(rows[i].points || 0, mine.points), facts: Math.max(rows[i].facts || 0, mine.facts) }); else rows.push(Object.assign(mine, { hidden: false }));
  }
  if (c && Progress.mode === "guest" && FFCloud.hasProgress(c)) rows.push(Object.assign(FFCloud.rowOf(c, "You (guest)"), { uid: "guest" }));
  return FFCloud.rankRows(rows);
}
function sbWhere(r) { return r.done ? "🏆 Beat Pete!" : r.stop >= E.END_STOP ? E.END_STOP + " · Rowboat Duel" : r.stop + " · " + stopName(0, r.stop); }
function showBoard(o) {
  o = o || {};
  if (SB) SB.close();
  return new Promise(async res => {
    try { await FFCloud.init(); } catch (e) {}
    const meId = Progress.cur ? (Progress.mode === "guest" ? "guest" : FFCloud.uid) : null, teach = !!FFCloud.teacher;
    const el = document.createElement("div"); el.className = "sb"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "Scoreboard");
    let state = FFCloud.ready ? "loading" : "off";
    const draw = () => {
      const list = boardRows();
      const body = list.length ? list.map((r, i) => {
        const me = meId && r.uid === meId;
        return '<tr class="sbr ' + (i % 2 ? "b" : "a") + (me ? " me" : "") + (r.hidden ? " hid" : "") + '"' + (me ? ' id="sbme"' : "") + ">" +
          '<td class="sbrk">' + (i + 1) + '</td><td class="sbnm"><span class="nm">' + esc(r.name) + "</span>" + (me ? "<em>YOU</em>" : "") + (r.hidden ? ' <small class="sbhid">hidden</small>' : "") + (teach && r.realName && r.realName !== r.name ? ' <small class="sbhid">(' + esc(r.realName) + ")</small>" : "") + "</td>" +
          '<td class="sbwh"><span class="lm">' + esc(sbWhere(r)) + "</span>" + (r.done ? "" : '<small>Level ' + r.level + " of 4</small>") + "</td>" +
          '<td class="sbpt">' + fmtPts(r.points) + '</td><td class="sbfx">' + (r.facts || 0) + "<small>/" + FFCloud.FACTS_MAX + "</small></td>" +
          (teach && r.uid !== "guest" ? '<td class="sbtc"><button data-sbt="hide" data-uid="' + esc(r.uid) + '">' + (r.hidden ? "Show" : "Hide") + '</button><button data-sbt="rename" data-uid="' + esc(r.uid) + '">Rename</button><button data-sbt="remove" data-uid="' + esc(r.uid) + '" class="danger">Remove</button></td>' : teach ? "<td></td>" : "") + "</tr>";
      }).join("") : '<tr><td colspan="5"><div class="sbempty">' + (state === "off" ? "The scoreboard isn't reachable right now." : state === "loading" ? "Loading the scoreboard…" : "No treasure hunters yet. Be the first!") + "</div></td></tr>";
      const sc = el.querySelector(".sbscroll"), keep = sc ? [sc.scrollLeft, sc.scrollTop] : null;
      el.innerHTML = '<div class="sbwrap"><div class="sbhead"><div class="sbtitle">🏆 Treasure Hunt Scoreboard</div><div class="sbsub">Furthest landmark first, then level, then points · Everyone can see this board · names only</div>' +
        (o.cue ? '<div class="sbcue" role="status">' + esc(o.cue) + "</div>" : "") + "</div>" +
        '<div class="sbscroll"><table class="sbt"><thead><tr><th class="sbrk">#</th><th class="sbnm">Treasure hunter</th><th class="sbwh">Landmark</th><th class="sbpt">Points</th><th class="sbfx">Facts mastered</th>' + (teach ? '<th class="sbtc">Teacher</th>' : "") + "</tr></thead><tbody>" + body + "</tbody></table></div>" +
        '<div class="sbfoot">' + (teach ? '<button class="big secondary" data-sbt="csv">Download CSV</button>' : "") + '<button class="big primary sbgo" data-sbt="go">Continue ▶</button></div></div>';
      const nsc = el.querySelector(".sbscroll");
      if (keep) { nsc.scrollLeft = keep[0]; nsc.scrollTop = keep[1]; }   // a live refresh keeps the reader's place
      return nsc;
    };
    document.body.appendChild(el); el.dataset.drawn = "1";
    const nsc = draw();
    // the standard: open at the top (now and on the next frame); never scroll to my row
    nsc.scrollTop = 0; requestAnimationFrame(() => { const sc = el.querySelector(".sbscroll"); if (sc) sc.scrollTop = 0; });
    const stop = FFCloud.ready ? FFCloud.watchBoard((b, err) => { state = err ? "off" : "ok"; if (el.isConnected) draw(); }) : () => {};
    const close = () => { if (!el.isConnected) return; stop(); el.remove(); SB = null; document.removeEventListener("keydown", onKey, true); res(); };
    const onKey = e => { if (e.key === "Enter" || e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); } };
    document.addEventListener("keydown", onKey, true);
    el.addEventListener("click", async e => {
      const b = e.target.closest("[data-sbt]"); if (!b) return;
      const k = b.dataset.sbt, uid = b.dataset.uid, row = uid && FFCloud.board[uid];
      if (k === "go") return close();
      try {
        if (k === "hide" && row) await FFCloud.setMod(uid, { hidden: !row.hidden });
        if (k === "rename" && row) { const v = prompt("New scoreboard name for " + row.realName + " (empty = their own name):", row.modName || ""); if (v === null) return; const n = FFCloud.cleanNick(v); if (n && !FFCloud.okBoardName(n)) return toast("Names: 2-16 letters, numbers, spaces or a period."); await FFCloud.setMod(uid, { modName: n || null }); }
        if (k === "remove" && row) { if (!confirm("Remove " + row.realName + " from the Fact Families scoreboard and erase their Fact Families progress? (Their account and Long Division stay.)")) return; await FFCloud.removeStudent(uid); }
        if (k === "csv") {
          const lines = [["rank", "name", "account name", "landmark", "level", "beat Pete", "points", "facts mastered", "hidden"].join(",")].concat(boardRows().map((r, i) => [i + 1, r.name, r.realName || r.name, r.stop, r.level, r.done ? "yes" : "no", r.points, r.facts, r.hidden ? "yes" : "no"].map(x => '"' + String(x).replace(/"/g, '""') + '"').join(",")));
          const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" })); a.download = "fact-families-scoreboard.csv"; a.click();
        }
      } catch (err) { toast("That didn't work: " + ((err && err.code) || err)); }
    });
    SB = { el, close, draw };
  });
}
function replayIntro() {   // title narration, then the Mom scene — even if the intro was already seen
  titleStarted = true; overlay(null); G.tp = null; titleScreen();
  audio(); Voice.preload();
  Voice.play("title", () => { setTimeout(() => { if (G.screen === "title" && !G.overlay) introScreen(); }, ANIM ? 600 : 0); });
}

/* ================= arcade intro: little Rex walks home, Mom asks about school (typed text + voices) ================= */
const INTRO_LINES = [
  { who: "mom", v: "mom1", text: "Hi Rex, how was school?" },
  { who: "rex", v: "rex1", text: "School was great, Mom. We're learning our math facts. On the way home, a dirty rascal named Pirate Pete stole a map to the ruby treasure and ran off with it! Can I please go chase him down and get the map back?" },
  { who: "mom", v: "mom2", text: "Only after you finish your homework." },
  { who: "rex", v: "rex2", text: "OK Mom, I'm on it!" }
];
// final ending (after the last stop of episode 5): Rex brings the ruby chest home for dinner
const ENDING_LINES = [
  { who: "mom", v: "emom1", text: "Rex, you're late for dinner!" },
  { who: "rex", v: "erex1", text: "Mom, I got the ruby treasure, and I brought it home for you!" },
  { who: "mom", v: "emom2", text: "Oh Rex, you are such a good boy! This ruby treasure will keep food on our table for weeks to come! Have some dinner and tell me all about it while I bake your favorite apple strudel!" },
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
function introScreen(kind) {
  kind = kind === "ending" ? kind : "intro";
  const END = kind === "ending", LINES = END ? ENDING_LINES : INTRO_LINES;
  arcCleanup(); hold("menu", true); overlay(null); G.R = null; G.cur = null;
  cine('<div class="cscreen intro" id="introscr"><div class="iwrap"><canvas id="introcv" width="256" height="144" aria-label="' + (END ? "Rex brings the ruby treasure home" : "Rex walks home") + '"></canvas>' +
    '<div class="ibox" id="ibox" hidden><div class="iname" id="iname"></div><div class="itext" id="itext"></div><div class="inext" id="inext">▼</div></div></div>' +
    '<button class="iskip" data-act="intro-skip">Skip ▶▶</button><button class="tmute imute" data-act="tmute" aria-label="Sound on or off">' + (settings.sound ? "🔊" : "🔇") + "</button>" +
    '<div class="ihint">Tap or press Space to go on</div></div>', "intro");
  audio(); Voice.preload();
  if (!END) BGM.start("intro", 1);
  const cv = document.getElementById("introcv"), b = cv.getContext("2d"), K = ArcadeKit, W = 256, H = 144;
  const I = INTRO = { kind, phase: "street", t: 0, x: -14, face: 1, inside: false, line: -1, shown: 0, cps: 0.55, dur: 0, voiceDone: true, wait: 0, done: false, raf: 0, L: [], acc: 0, last: performance.now(), door: 0, fade: 0, steps: 0 };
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
  function speakerBob(who) { return I.line >= 0 && LINES[I.line] && LINES[I.line].who === who && (Voice.playing || I.shown < LINES[I.line].text.length) && ((I.t >> 3) & 1) ? 1 : 0; }
  function draw() {
    if (!I.inside) { street(); if (I.phase === "street" || (I.phase === "door" && I.t < 26)) drawRex(I.x, 104, I.phase === "street", false, 0, END); }
    else {
      const close = I.phase === "talk" || I.phase === "cheer";   // camera cuts to a 2x close-up for the talking
      if (close) b.setTransform(2, 0, 0, 2, -200, -84);
      room(); const talkM = speakerBob("mom");
      sp(talkM ? INTRO_SPR.momTalk : INTRO_SPR.mom, 176, 104 - INTRO_SPR.mom.length - talkM, true);
      const carry = END && (I.phase === "fadein" || I.phase === "walkin");
      if (END && !carry) sp(INTRO_SPR.chest, 122, 98, false, K.PAL);   // the ruby chest, set down on the floor
      if (I.phase !== "fadein" || I.t > 10) drawRex(I.x, 104, I.phase === "walkin", I.face < 0, I.phase === "cheer" ? Math.max(0, 6 - Math.abs((I.t % 24) - 12)) : speakerBob("rex"), carry);
      b.setTransform(1, 0, 0, 1, 0, 0);
      if (END && I.phase === "cheer" && I.t > 30) { b.font = '16px "Arcade MVM", monospace'; b.textAlign = "center"; b.fillStyle = "#3a2208"; b.fillText("THE END", 130, 34); b.fillStyle = "#ffd23f"; b.fillText("THE END", 128, 32); b.textAlign = "left"; }

    }
    if (I.fade > 0) { b.fillStyle = "rgba(0,0,0," + Math.min(1, I.fade) + ")"; b.fillRect(0, 0, W, H); }
  }
  function footstep() { tone(150 + (I.steps++ % 2) * 30, 0, 0.04, "triangle", 0.05); }
  function startLine(i) {
    I.line = i; I.shown = 0; I.wait = 0; I.voiceDone = false; I.dur = 0;
    const L = LINES[i], box = document.getElementById("ibox"); if (!box) return;
    box.hidden = false; box.className = "ibox " + L.who; document.getElementById("iname").textContent = L.who.toUpperCase();
    document.getElementById("itext").textContent = ""; document.getElementById("inext").classList.remove("show");
    I.cps = 0.6;   // characters per frame until the clip length is known (about 36 a second)
    const my = i;
    Voice.play(L.v, () => { if (INTRO && INTRO.line === my) INTRO.voiceDone = true; }).then(d => {
      if (!INTRO || INTRO.line !== my) return; I.dur = d;
      if (d > 0) I.cps = L.text.length / (d * 60 * 0.9); else I.voiceDone = true;
    });
  }
  function nextLine() { Voice.stop();
    if (I.line + 1 < LINES.length) startLine(I.line + 1); else { I.phase = "cheer"; I.t = 0; document.getElementById("ibox").hidden = true; SFX.fanfare(); } }
  function advance() {
    if (I.done) return;
    if (I.line < 0) { I.inside = true; I.phase = "talk"; I.x = 142; I.face = 1; I.fade = 0; I.door = 0; startLine(0); return; }   // tap during the walk: jump to the talking
    const L = LINES[I.line]; if (!L) return;
    if (I.shown < L.text.length) { I.shown = L.text.length; return; }
    nextLine();
  }
  function finish() {
    if (I.done) return; I.done = true; if (kind === "intro") lset(LK.intro, 1); Voice.stop(); BGM.stop(180); introStop();
    if (!Progress.cur) Progress.loginGuest();
    if (END) { const J = Progress.J; if (J.stop === E.END_STOP && !J.done) { E.nextJourney(J); Progress.save(); } Progress.sync(); }
    SFX.step();
    if (END && boardOn()) return showBoard({ cue: "Quest complete! Here's where you rank." }).then(() => mapScreen());
    mapScreen();
  }
  I.finish = finish; I.advance = advance;
  function step() {
    I.t++;
    if (I.phase === "street") { I.x += 1.0; if ((I.t & 15) === 0) footstep(); if (I.x >= 179) { I.x = 179; I.phase = "door"; I.t = 0; } }
    else if (I.phase === "door") { if (I.t === 8) { I.door = 1; tone(220, 0, 0.18, "triangle", 0.06, 330); } if (I.t === 40) { I.door = 0; tone(140, 0, 0.08, "square", 0.05); } if (I.t > 44) I.fade = (I.t - 44) / 24; if (I.t >= 70) { I.phase = "fadein"; I.t = 0; I.inside = true; I.x = 19; I.door = 1; } }
    else if (I.phase === "fadein") { I.fade = Math.max(0, 1 - I.t / 24); if (I.t >= 26) { I.phase = "walkin"; I.t = 0; I.fade = 0; } }
    else if (I.phase === "walkin") { I.x += 1.0; if ((I.t & 15) === 0) footstep(); if (I.t === 24) { I.door = 0; tone(140, 0, 0.08, "square", 0.05); } if (I.x >= 142) { I.x = 142; I.phase = "talk"; I.t = 0; startLine(0); } }
    else if (I.phase === "talk") {
      const L = LINES[I.line];
      if (L && I.shown < L.text.length) { I.shown = Math.min(L.text.length, I.shown + I.cps); }
      else if (L && (I.voiceDone || !settings.sound)) { if (++I.wait > (I.dur > 0 ? 70 : 70 + L.text.length * 1.4)) nextLine(); }
    }
    else if (I.phase === "cheer") { const t0 = END ? 150 : 70; if (I.t === 30 && END) SFX.level(); if (I.t > t0) I.fade = (I.t - t0) / 24; if (I.t >= t0 + 26) finish(); }
  }
  function frame(now) {
    if (!INTRO || INTRO !== I) return;
    I.acc += Math.min(100, now - I.last); I.last = now;
    while (I.acc >= 1000 / 60) { I.acc -= 1000 / 60; if (!document.hidden) step(); if (I.done) return; }
    draw();
    const L = LINES[I.line], tx = document.getElementById("itext");
    if (L && tx) { const n = Math.floor(I.shown); if (tx.dataset.n != n) { tx.textContent = L.text.slice(0, n); tx.dataset.n = n; } document.getElementById("inext").classList.toggle("show", n >= L.text.length); }
    I.raf = requestAnimationFrame(frame);
  }
  const scr = document.getElementById("introscr");
  on(scr, "pointerdown", e => { if (e.target.closest("button")) return; e.preventDefault(); audio(); advance(); });
  on(document, "keydown", e => {
    if (G.screen !== "intro" || G.overlay) return;
    if (e.key === " " || e.key === "Enter" || e.key === "ArrowRight") { e.preventDefault(); if (!e.repeat) advance(); }
    else if (e.key === "Escape") { e.preventDefault(); finish(); }
  });
  draw(); I.raf = requestAnimationFrame(frame);
}

/* ================= journey map ================= */
// Stop positions (0-1) for a wide map and a tall map; index 0..9 = stops 1..10, index 10 = end point (11).
const MAP_W = [[.11,.79],[.25,.66],[.34,.76],[.385,.47],[.44,.27],[.555,.53],[.62,.245],[.72,.45],[.84,.30],[.775,.665],[.895,.765]];
const MAP_T = [[.19,.925],[.40,.79],[.59,.845],[.69,.66],[.28,.585],[.22,.455],[.44,.40],[.73,.43],[.80,.27],[.50,.215],[.33,.13]];
function smoothPath(pts) {
  let d = "M" + pts[0][0].toFixed(1) + " " + pts[0][1].toFixed(1);
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += " C" + c1.map(v => v.toFixed(1)).join(" ") + " " + c2.map(v => v.toFixed(1)).join(" ") + " " + p2.map(v => v.toFixed(1)).join(" ");
  }
  return d;
}
function mapSvg(opIdx, stopNow, rexFrom) {
  const wide = innerWidth >= innerHeight, W = wide ? 1600 : 900, H = wide ? 900 : 1400, P = (wide ? MAP_W : MAP_T).map(p => [p[0] * W, p[1] * H]);
  const sc = wide ? 1 : 0.95, R = 34 * sc;
  let s = '<svg class="mapsvg" viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="xMidYMid meet" aria-label="Journey map">' +
    '<defs><radialGradient id="pg" cx="50%" cy="45%" r="75%"><stop offset="0" stop-color="#f6e7c4"/><stop offset=".7" stop-color="#e5cc98"/><stop offset="1" stop-color="#c9a76a"/></radialGradient>' +
    '<clipPath id="rexclip"><circle r="' + (R * 1.25) + '"/></clipPath><filter id="sh"><feDropShadow dx="0" dy="4" stdDeviation="4" flood-opacity=".45"/></filter>' +
    '<clipPath id="parch"><path d="' + mapTorn(W, H) + '"/></clipPath></defs>' +
    '<path d="' + mapTorn(W, H) + '" fill="url(#pg)" stroke="#4a2c10" stroke-width="3"/><g clip-path="url(#parch)">';
  // the story's world: Port Town on the mainland, the Black Factor at sea (stops 2-4 are on the ship), the reef, and Skull Island
  // (jungle, Skull Rock cliffs and caves, Danger Mountain, Shark Lagoon with Pete's rowboat)
  s += mapArt(wide, W, H, P);
  // trail
  const d = smoothPath(P);
  s += '<path d="' + d + '" fill="none" stroke="#7a5530" stroke-width="' + (16 * sc) + '" stroke-linecap="round" opacity=".35"/>' +
    '<path d="' + d + '" fill="none" stroke="#5a3b20" stroke-width="' + (6 * sc) + '" stroke-dasharray="4 18" stroke-linecap="round"/>';
  s += mapAged(wide, W, H, mapTorn(W, H)) + "</g>";
  // stops
  P.forEach((p, i) => {
    const n = i + 1, end = n === E.END_STOP, passed = n < stopNow, cur = n === stopNow;
    s += '<g class="stop' + (passed ? " passed" : "") + (cur ? " cur" : "") + '" data-stop="' + n + '" transform="translate(' + p[0].toFixed(1) + " " + p[1].toFixed(1) + ')">';
    if (end) {
      s += '<circle r="' + (R * 1.15) + '" fill="' + (passed || cur ? "#f3c65a" : "#efe3c4") + '" stroke="#3b2a1a" stroke-width="5" filter="url(#sh)"/>' +
        '<g transform="scale(' + sc + ')"><path d="M-12 -24 L12 4 M12 -24 L-12 4" stroke="#cfd6dd" stroke-width="5" stroke-linecap="round"/><path d="M-12 -24 L12 4 M12 -24 L-12 4" stroke="#3b2a1a" stroke-width="1.5" stroke-linecap="round" opacity=".6"/>' +
        '<path d="M-7 -1 L-1 -7 M7 -1 L1 -7" stroke="#8a5a2b" stroke-width="5" stroke-linecap="round"/>' +
        '<path d="M-28 4 L28 4 Q22 22 0 22 Q-22 22 -28 4Z" fill="#8a5a2b" stroke="#3b2a1a" stroke-width="3"/><rect x="-24" y="6" width="48" height="3" fill="#f3c65a"/>' +
        '<circle cx="-8" cy="14" r="3" fill="#e0245e"/><circle cx="0" cy="12" r="3.5" fill="#ff3b6b"/><circle cx="8" cy="14" r="3" fill="#c2185b"/></g>' +
        '<text y="' + (R * 1.15 + 34) + '" text-anchor="middle" class="slbl">' + esc(endName(opIdx)) + '</text>';
    } else {
      s += (cur ? '<circle class="ring" r="' + (R + 12) + '" fill="none" stroke="#f3c65a" stroke-width="6"/>' : "") +
        '<circle r="' + R + '" fill="' + (passed ? "#3d8b3a" : cur ? "#f3c65a" : "#efe3c4") + '" stroke="#3b2a1a" stroke-width="5" filter="url(#sh)"/>' +
        '<text y="' + (11 * sc) + '" text-anchor="middle" class="snum" fill="' + (passed ? "#fff" : "#3b2a1a") + '">' + (passed ? "✓" : n) + "</text>" +
        (n >= E.FORM_B_FROM ? '<g transform="translate(' + (R * .78) + " " + (-R * .78) + ')"><circle r="' + (13 * sc) + '" fill="#8a4f2a" stroke="#3b2a1a" stroke-width="2"/><text y="' + (6 * sc) + '" text-anchor="middle" class="sq">?</text></g>' : "") +
        '<text y="' + (R + 30) + '" text-anchor="middle" class="slbl small">' + esc(stopName(opIdx, n)) + "</text>";
    }
    s += "</g>";
  });
  // Rex marker
  const at = P[Math.min(stopNow, E.END_STOP) - 1], from = rexFrom ? P[rexFrom - 1] : at, rr = R * 1.25;
  s += '<g id="rexm" style="transform:translate(' + from[0].toFixed(1) + "px," + from[1].toFixed(1) + 'px)" data-to="' + at[0].toFixed(1) + "," + at[1].toFixed(1) + '">' +
    '<g transform="translate(0 ' + (-rr - R - 6) + ')"><circle r="' + (rr + 5) + '" fill="#f3c65a" stroke="#3b2a1a" stroke-width="4" filter="url(#sh)"/>' +
    '<image href="' + ASSETS.rex + '" x="' + (-rr) + '" y="' + (-rr) + '" width="' + (rr * 2) + '" height="' + (rr * 2) + '" clip-path="url(#rexclip)" preserveAspectRatio="xMidYMid slice"/>' +
    '<path d="M-12 ' + (rr + 3) + ' L12 ' + (rr + 3) + ' L0 ' + (rr + 22) + 'Z" fill="#3b2a1a"/></g></g>';
  return s + "</svg>";
}
// ---- the treasure map: aged parchment with torn, scorched edges, stains, folds, rhumb lines, an ornate compass rose and inked landmarks ----
const MAP_INK = "#3a2412", MAP_SEA = "#8fbdb2", MAP_SEA_D = "#41706b", MAP_LAND = "#ead39f", MAP_COAST = MAP_INK;
function mapRand(seed) { let x = seed >>> 0; return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296); }
// a torn edge all the way round: small ragged bites everywhere and a few deeper tears
function mapTorn(W, H) {
  const r = mapRand(W * 7 + H), m = 16, pts = [], step = 26;
  const side = (x0, y0, x1, y1, nx, ny) => { const len = Math.hypot(x1 - x0, y1 - y0), n = Math.round(len / step);
    for (let i = 0; i < n; i++) { const q = i / n, tear = r() < 0.06 ? 16 + r() * 16 : 0, d = r() * 10 + tear;
      pts.push([x0 + (x1 - x0) * q + nx * d + (r() - 0.5) * 8 * Math.abs(ny), y0 + (y1 - y0) * q + ny * d + (r() - 0.5) * 8 * Math.abs(nx)]); } };
  side(m + 10, m, W - m - 10, m, 0, 1); side(W - m, m + 10, W - m, H - m - 10, -1, 0); side(W - m - 10, H - m, m + 10, H - m, 0, -1); side(m, H - m - 10, m, m + 10, 1, 0);
  return "M" + pts.map(p => p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" L") + "Z";
}
// a Jolly Roger in SVG: black flag, friendly skull, crossed bones (x, y = top of the pole side, w = flag width, dir 1 = flies right)
function mapJolly(x, y, w, dir) {
  const h = w * 0.68, f = v => (x + dir * v).toFixed(1), cx = w * 0.5, cy = h * 0.42, s = w / 40;
  return '<g class="mjolly"><path d="M' + f(0) + " " + y + " Q" + f(w * 0.5) + " " + (y - h * 0.12) + " " + f(w) + " " + (y + h * 0.04) + " L" + f(w * 0.94) + " " + (y + h * 0.5) + " L" + f(w) + " " + (y + h) + " Q" + f(w * 0.5) + " " + (y + h * 0.88) + " " + f(0) + " " + (y + h) + 'Z" fill="#151515" stroke="' + MAP_INK + '" stroke-width="2"/>' +
    '<path d="M' + f(cx - 9 * s) + " " + (y + cy + 9 * s) + " L" + f(cx + 9 * s) + " " + (y + cy + 15 * s) + " M" + f(cx + 9 * s) + " " + (y + cy + 9 * s) + " L" + f(cx - 9 * s) + " " + (y + cy + 15 * s) + '" stroke="#f2ecdc" stroke-width="' + (3 * s).toFixed(1) + '" stroke-linecap="round"/>' +
    '<circle cx="' + f(cx) + '" cy="' + (y + cy) + '" r="' + (7 * s).toFixed(1) + '" fill="#f2ecdc"/><rect x="' + (+f(cx) - 4 * s).toFixed(1) + '" y="' + (y + cy + 4 * s).toFixed(1) + '" width="' + (8 * s).toFixed(1) + '" height="' + (5 * s).toFixed(1) + '" rx="1" fill="#f2ecdc"/>' +
    '<circle cx="' + (+f(cx) - 2.8 * s).toFixed(1) + '" cy="' + (y + cy - 0.5 * s).toFixed(1) + '" r="' + (1.9 * s).toFixed(1) + '" fill="#151515"/><circle cx="' + (+f(cx) + 2.8 * s).toFixed(1) + '" cy="' + (y + cy - 0.5 * s).toFixed(1) + '" r="' + (1.9 * s).toFixed(1) + '" fill="#151515"/></g>';
}
// ornate compass rose: rhumb ring, 16 points (half light, half dark ink), N E S W
function mapCompass(cx, cy, r) {
  let s = '<g class="mcompass" transform="translate(' + cx + " " + cy + ')">' + '<circle r="' + (r * 1.08) + '" fill="#f3e2b8" opacity=".55" stroke="' + MAP_INK + '" stroke-width="2.5"/><circle r="' + (r * 0.96) + '" fill="none" stroke="' + MAP_INK + '" stroke-width="1.2"/>';
  for (let i = 0; i < 64; i++) { const a = i / 64 * Math.PI * 2, l = i % 8 ? r * 0.9 : r * 0.84; s += '<path d="M' + (Math.sin(a) * r * 0.96).toFixed(1) + " " + (-Math.cos(a) * r * 0.96).toFixed(1) + " L" + (Math.sin(a) * l).toFixed(1) + " " + (-Math.cos(a) * l).toFixed(1) + '" stroke="' + MAP_INK + '" stroke-width="1.2"/>'; }
  const pt = (a, len, wd, light, dark) => { const sx = Math.sin(a), cy2 = -Math.cos(a), px = Math.cos(a) * wd, py = Math.sin(a) * wd;
    return '<path d="M0 0 L' + (sx * len).toFixed(1) + " " + (cy2 * len).toFixed(1) + " L" + px.toFixed(1) + " " + py.toFixed(1) + 'Z" fill="' + light + '" stroke="' + MAP_INK + '" stroke-width="1.2"/>' +
      '<path d="M0 0 L' + (sx * len).toFixed(1) + " " + (cy2 * len).toFixed(1) + " L" + (-px).toFixed(1) + " " + (-py).toFixed(1) + 'Z" fill="' + dark + '" stroke="' + MAP_INK + '" stroke-width="1.2"/>'; };
  for (let i = 0; i < 16; i++) if (i % 4 === 2 || i % 2) s += pt(i / 16 * Math.PI * 2, i % 2 ? r * 0.5 : r * 0.7, r * 0.07, "#e9d6a6", "#8a6a3a");
  for (let i = 0; i < 4; i++) s += pt(i / 4 * Math.PI * 2, r * 0.92, r * 0.13, i ? "#f6ead0" : "#c23b2a", i ? "#3a2412" : "#7a1e14");
  s += '<circle r="' + (r * 0.1) + '" fill="#f3c65a" stroke="' + MAP_INK + '" stroke-width="2"/>';
  [["N", 0, -1], ["E", 1, 0], ["S", 0, 1], ["W", -1, 0]].forEach(([t, x, y]) => { s += '<text x="' + (x * r * 1.28) + '" y="' + (y * r * 1.28 + r * 0.14) + '" text-anchor="middle" font-family="Cinzel MVM, Georgia, serif" font-weight="900" font-size="' + (r * 0.4).toFixed(0) + '" fill="' + MAP_INK + '">' + t + "</text>"; });
  return s + "</g>";
}
function mapArt(wide, W, H, P) {
  const X = (f, g) => wide ? f : g;   // pick the wide or the tall value
  const r = mapRand(wide ? 91 : 37), I = MAP_INK;
  let s = '<rect width="' + W + '" height="' + H + '" fill="' + MAP_SEA + '" opacity=".42"/>';
  // rhumb lines fanning out from the compass, like an old sea chart
  const cp = X([150, 150], [770, 1262]);
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; s += '<path d="M' + cp[0] + " " + cp[1] + " l" + (Math.cos(a) * 2400).toFixed(0) + " " + (Math.sin(a) * 2400).toFixed(0) + '" stroke="' + I + '" stroke-width="' + (i % 4 ? 1 : 1.8) + '" opacity="' + (i % 4 ? 0.12 : 0.2) + '"/>'; }
  // inked waves
  const wv = wide ? [[300, 120], [520, 90], [700, 560], [260, 420], [120, 300], [760, 830], [620, 840], [480, 360], [1560, 880], [560, 200], [380, 520], [820, 120]] : [[100, 1000], [780, 1300], [820, 760], [80, 470], [600, 1320], [760, 120], [140, 60], [460, 980], [840, 1050], [60, 880]];
  wv.forEach(([x, y]) => { s += '<path d="M' + x + " " + y + " q10 -12 20 0 q10 -12 20 0 q10 -12 20 0 M" + (x + 14) + " " + (y + 14) + ' q8 -9 16 0 q8 -9 16 0" fill="none" stroke="' + MAP_SEA_D + '" stroke-width="3" stroke-linecap="round" opacity=".8"/>'; });
  // land: coastal ripples drawn in ink, a soft wash, a hand-inked coastline and hatching on the shore
  const land = d => '<path d="' + d + '" fill="none" stroke="' + MAP_SEA_D + '" stroke-width="52" opacity=".14" stroke-linejoin="round"/><path d="' + d + '" fill="none" stroke="' + MAP_SEA_D + '" stroke-width="30" opacity=".2" stroke-dasharray="2 9" stroke-linejoin="round"/>' +
    '<path d="' + d + '" fill="' + MAP_LAND + '" stroke="' + I + '" stroke-width="4" stroke-linejoin="round"/><path d="' + d + '" fill="none" stroke="#b8935a" stroke-width="14" opacity=".35" stroke-dasharray="1 7" stroke-linejoin="round"/>';
  // mainland with Port Town (stop 1)
  s += land(X("M10 520 C140 500 250 560 320 640 S420 820 460 890 L10 890Z", "M10 1150 C190 1120 300 1190 350 1300 S380 1390 390 1390 L10 1390Z"));
  const houses = X([[40, 820], [82, 808], [124, 826], [166, 812], [208, 828], [250, 815]], [[26, 1240], [62, 1226], [98, 1244], [36, 1300], [76, 1290]]);
  houses.forEach(([x, y], i) => { const c = ["#f1e1b8", "#e4bb94", "#d6e0e6", "#efd59a", "#e7cfa8", "#dfe6cc"][i % 6];
    s += '<g transform="translate(' + x + " " + y + ')"><rect x="0" y="0" width="34" height="30" fill="' + c + '" stroke="' + I + '" stroke-width="2.5"/><path d="M-4 2 L17 -18 L38 2Z" fill="#b8432f" stroke="' + I + '" stroke-width="2.5" fill-opacity=".85"/>' +
      '<path d="M4 -2 l26 0 M8 -7 l18 0" stroke="' + I + '" stroke-width="1" opacity=".5"/><rect x="13" y="14" width="9" height="16" fill="#6b4a2a" stroke="' + I + '" stroke-width="1.5"/><rect x="5" y="6" width="6" height="6" fill="#ffe08a" stroke="' + I + '" stroke-width="1"/><rect x="24" y="6" width="6" height="6" fill="#ffe08a" stroke="' + I + '" stroke-width="1"/></g>'; });
  s += X('<path d="M300 650 L380 640" stroke="#6b4220" stroke-width="10" stroke-linecap="round"/><path d="M318 652 v22 M344 648 v22 M370 644 v22" stroke="' + I + '" stroke-width="4"/>', '<path d="M330 1220 L400 1200" stroke="#6b4220" stroke-width="10" stroke-linecap="round"/><path d="M345 1218 v20 M375 1210 v20" stroke="' + I + '" stroke-width="4"/>');
  // the Black Factor (stop 2 on deck, stop 3 in the hold, stop 4 up the mast): inked hull, big dark sails, Jolly Rogers flying
  const sh = X({ x: 330, w: 420, y: 620, m1: 470, m2: 616, top: 360 }, { x: 290, w: 440, y: 1135, m1: 450, m2: 620, top: 860 });
  s += '<g class="mship">' +
    '<path d="M' + (sh.x - 30) + " " + (sh.y + 124) + " q30 -16 60 0 q30 -16 60 0 q30 -16 60 0 q30 -16 60 0 q30 -16 60 0 q30 -16 60 0 q30 -16 60 0 q30 -16 60 0" + '" fill="none" stroke="' + MAP_SEA_D + '" stroke-width="4" stroke-linecap="round"/>' +
    '<path d="M' + (sh.x - 26) + " " + (sh.y - 26) + " L" + (sh.x + 30) + " " + (sh.y - 4) + " L" + (sh.x + sh.w + 20) + " " + (sh.y - 14) + " L" + (sh.x + sh.w + 30) + " " + (sh.y - 40) + " L" + (sh.x + sh.w + 4) + " " + (sh.y + 40) + " Q" + (sh.x + sh.w - 40) + " " + (sh.y + 112) + " " + (sh.x + sh.w - 70) + " " + (sh.y + 112) +
      " L" + (sh.x + 50) + " " + (sh.y + 112) + " Q" + (sh.x + 10) + " " + (sh.y + 90) + " " + (sh.x - 6) + " " + (sh.y + 30) + 'Z" fill="#6b4524" stroke="' + I + '" stroke-width="5" stroke-linejoin="round"/>' +
    [44, 64, 86].map(dy => '<path d="M' + (sh.x + 10) + " " + (sh.y + dy) + " Q" + (sh.x + sh.w / 2) + " " + (sh.y + dy + 6) + " " + (sh.x + sh.w - 6) + " " + (sh.y + dy - 4) + '" stroke="' + I + '" stroke-width="1.6" fill="none" opacity=".6"/>').join("") +
    '<path d="M' + (sh.x + 4) + " " + (sh.y + 14) + " Q" + (sh.x + sh.w / 2) + " " + (sh.y + 20) + " " + (sh.x + sh.w + 6) + " " + (sh.y + 4) + '" stroke="#f3c65a" stroke-width="5" fill="none"/>' +
    '<text x="' + (sh.x + sh.w - 18) + '" y="' + (sh.y + 44) + '" text-anchor="end" font-family="Cinzel MVM, Georgia, serif" font-weight="900" font-size="14" fill="#f3c65a" stroke="' + I + '" stroke-width="1" letter-spacing="1" paint-order="stroke">BLACK FACTOR</text>' +
    [0, 1, 2, 3, 4].map(k => '<circle cx="' + (sh.x + 84 + k * 62) + '" cy="' + (sh.y + 62) + '" r="7" fill="#1a1008" stroke="#f3c65a" stroke-width="1.5"/>').join("") +
    '<path d="M' + (sh.x + sh.w + 20) + " " + (sh.y - 20) + " L" + (sh.x + sh.w + 110) + " " + (sh.y - 66) + '" stroke="' + I + '" stroke-width="5" stroke-linecap="round"/>' +
    [sh.m1, sh.m2].map((m, k) => { const t = sh.top + k * 14, hb = sh.y - t;
      const sail = (y0, hw, hh) => '<path d="M' + (m - hw) + " " + y0 + " Q" + m + " " + (y0 - 14) + " " + (m + hw) + " " + y0 + " L" + (m + hw - 8) + " " + (y0 + hh) + " Q" + m + " " + (y0 + hh + 22) + " " + (m - hw + 8) + " " + (y0 + hh) + 'Z" fill="#3a332e" stroke="' + I + '" stroke-width="3"/>' +
        [-0.5, 0, 0.5].map(q => '<path d="M' + (m + q * hw) + " " + (y0 - 6) + " Q" + (m + q * hw * 1.05) + " " + (y0 + hh / 2) + " " + (m + q * (hw - 8)) + " " + (y0 + hh + (q ? 14 : 20)) + '" stroke="#211c18" stroke-width="2" fill="none"/>').join("") +
        '<path d="M' + (m - hw - 6) + " " + (y0 - 4) + " L" + (m + hw + 6) + " " + (y0 - 4) + '" stroke="' + I + '" stroke-width="5" stroke-linecap="round"/>';
      return '<rect x="' + (m - 6) + '" y="' + t + '" width="12" height="' + hb + '" fill="#5a3418" stroke="' + I + '" stroke-width="3"/>' +
        sail(t + hb * 0.12, 66, hb * 0.27) + sail(t + hb * 0.5, 86, hb * 0.34) + mapJolly(m + 6, t - 30, 46, 1) +
        '<path d="M' + m + " " + (t + 4) + " L" + (k ? sh.x + sh.w + 100 : sh.x - 18) + " " + (k ? sh.y - 60 : sh.y - 22) + '" stroke="' + I + '" stroke-width="1.5" opacity=".7"/>'; }).join("") +
    // a faded skull and crossbones on the big main sail
    (() => { const m = sh.m2, t = sh.top + 14, hb = sh.y - t, cy = t + hb * 0.5 + hb * 0.17 + 4;
      return '<g opacity=".75"><path d="M' + (m - 22) + " " + (cy + 4) + " L" + (m + 22) + " " + (cy + 26) + " M" + (m + 22) + " " + (cy + 4) + " L" + (m - 22) + " " + (cy + 26) + '" stroke="#c9b893" stroke-width="7" stroke-linecap="round"/><circle cx="' + m + '" cy="' + (cy - 8) + '" r="16" fill="#c9b893"/><rect x="' + (m - 9) + '" y="' + (cy + 2) + '" width="18" height="10" rx="2" fill="#c9b893"/>' +
        '<circle cx="' + (m - 6) + '" cy="' + (cy - 9) + '" r="4.5" fill="#3a332e"/><circle cx="' + (m + 6) + '" cy="' + (cy - 9) + '" r="4.5" fill="#3a332e"/></g>'; })() + "</g>";
  // Shipwreck Reef: inked rocks with surf and a broken wreck around stop 5
  const rf = P[4], rocks = X([[-90, -60], [96, -10], [-110, 40], [70, 60], [-40, -90]], [[-120, -50], [110, -30], [-100, 60], [130, 50]]);
  rocks.forEach(([dx, dy]) => { const x = rf[0] + dx, y = rf[1] + dy; s += '<path d="M' + (x - 22) + " " + (y + 10) + " q8 -26 22 -24 q18 -4 24 24Z" + '" fill="#9a94a0" stroke="' + I + '" stroke-width="2.5"/><path d="M' + (x - 8) + " " + (y - 6) + " l4 14 M" + (x + 6) + " " + (y - 8) + ' l3 16" stroke="' + I + '" stroke-width="1.2" opacity=".6"/><path d="M' + (x - 30) + " " + (y + 14) + " q15 -8 30 0 q15 -8 30 0" + '" fill="none" stroke="#fbf6ea" stroke-width="3"/>'; });
  s += '<g transform="translate(' + (rf[0] + X(-150, 150)) + " " + (rf[1] + X(-10, -90)) + ') rotate(-18)"><path d="M-40 0 L40 0 L30 18 L-30 18Z" fill="#6b4220" stroke="' + I + '" stroke-width="2.5"/><path d="M-30 9 h56" stroke="' + I + '" stroke-width="1" opacity=".6"/><rect x="-4" y="-46" width="6" height="46" fill="#5a3418" stroke="' + I + '" stroke-width="1.5"/><path d="M2 -42 L26 -30 L8 -26 L2 -20Z" fill="#a8916a" stroke="' + I + '" stroke-width="1.5"/></g>';
  // Skull Island
  s += land(X("M860 430 C850 270 930 120 1070 90 S1390 40 1510 110 S1590 330 1565 500 S1530 820 1380 855 S1010 860 925 745 S868 560 860 430Z",
    "M70 690 C50 500 120 140 380 80 S830 50 860 250 S880 640 780 740 S330 800 70 690Z"));
  // little inked grass tufts across the island
  for (let i = 0; i < 26; i++) { const x = X(900 + r() * 640, 110 + r() * 720), y = X(140 + r() * 680, 130 + r() * 600); if (P.some(p => Math.hypot(p[0] - x, p[1] - y) < 90)) continue;
    s += '<path d="M' + x.toFixed(0) + " " + y.toFixed(0) + " l-4 -9 M" + x.toFixed(0) + " " + y.toFixed(0) + " l0 -11 M" + x.toFixed(0) + " " + y.toFixed(0) + ' l4 -9" stroke="#6a7a3a" stroke-width="1.6" opacity=".6"/>'; }
  // jungle around stop 6: inked palms with a green wash
  const jg = P[5], palms = X([[-70, -70], [-40, 80], [60, 90], [-90, 30], [80, -60], [20, -110]], [[-80, -70], [90, -60], [-60, 80], [100, 70], [0, -120]]);
  palms.forEach(([dx, dy]) => { const x = jg[0] + dx, y = jg[1] + dy; s += '<g transform="translate(' + x + " " + y + ')"><path d="M0 22 Q4 6 2 -10" stroke="' + I + '" stroke-width="7" fill="none"/><path d="M0 22 Q4 6 2 -10" stroke="#8a5a2b" stroke-width="3.5" fill="none"/>' +
    '<path d="M2 -10 q-22 -6 -30 8 M2 -10 q22 -6 30 8 M2 -10 q-14 -18 -26 -14 M2 -10 q14 -18 26 -14" stroke="' + I + '" stroke-width="8" fill="none" stroke-linecap="round"/><path d="M2 -10 q-22 -6 -30 8 M2 -10 q22 -6 30 8 M2 -10 q-14 -18 -26 -14 M2 -10 q14 -18 26 -14" stroke="#5f9a46" stroke-width="4.5" fill="none" stroke-linecap="round"/></g>'; });
  // Skull Rock (the cliffs, stop 7) with the crystal caves under it (stop 8) and its waterfall
  const sk = X({ x: 1140, y: 150, w: 150, h: 140 }, { x: 600, y: 420, w: 150, h: 130 });
  s += '<g class="mskull"><path d="M' + (sk.x - sk.w / 2) + " " + (sk.y + sk.h) + " L" + (sk.x - sk.w * 0.45) + " " + (sk.y + sk.h * 0.3) + " Q" + sk.x + " " + (sk.y - sk.h * 0.25) + " " + (sk.x + sk.w * 0.45) + " " + (sk.y + sk.h * 0.3) + " L" + (sk.x + sk.w / 2) + " " + (sk.y + sk.h) + 'Z" fill="#aaa6ae" stroke="' + I + '" stroke-width="4"/>' +
    [0.2, 0.32, 0.44].map(q => '<path d="M' + (sk.x + sk.w * q) + " " + (sk.y + sk.h * 0.2) + " l" + (sk.w * 0.06) + " " + (sk.h * 0.7) + '" stroke="' + I + '" stroke-width="1.4" opacity=".55"/>').join("") +
    '<ellipse cx="' + (sk.x - sk.w * 0.2) + '" cy="' + (sk.y + sk.h * 0.42) + '" rx="' + (sk.w * 0.12) + '" ry="' + (sk.h * 0.12) + '" fill="#2e2c36"/><ellipse cx="' + (sk.x + sk.w * 0.2) + '" cy="' + (sk.y + sk.h * 0.42) + '" rx="' + (sk.w * 0.12) + '" ry="' + (sk.h * 0.12) + '" fill="#2e2c36"/>' +
    '<path d="M' + (sk.x - 8) + " " + (sk.y + sk.h * 0.62) + " l8 -14 l8 14Z" + '" fill="#2e2c36"/>' +
    '<path d="M' + (sk.x - sk.w * 0.24) + " " + (sk.y + sk.h) + " Q" + sk.x + " " + (sk.y + sk.h * 0.66) + " " + (sk.x + sk.w * 0.24) + " " + (sk.y + sk.h) + 'Z" fill="#2a2048" stroke="' + I + '" stroke-width="2"/>' +
    '<path d="M' + (sk.x - 14) + " " + (sk.y + sk.h) + " l6 -20 l6 20Z M" + (sk.x + 4) + " " + (sk.y + sk.h) + " l5 -14 l5 14Z" + '" fill="#3fe0ff" stroke="' + I + '" stroke-width="1"/><path d="M' + (sk.x + 16) + " " + (sk.y + sk.h) + " l5 -16 l5 16Z" + '" fill="#ff4fa8" stroke="' + I + '" stroke-width="1"/>' +
    '<path d="M' + (sk.x - sk.w * 0.47) + " " + (sk.y + sk.h * 0.35) + " q-10 40 -2 " + (sk.h * 0.62) + '" stroke="#cfefff" stroke-width="8" fill="none" stroke-linecap="round"/><path d="M' + (sk.x - sk.w * 0.47 - 3) + " " + (sk.y + sk.h * 0.4) + " q-8 36 -1 " + (sk.h * 0.5) + '" stroke="#6fa8c8" stroke-width="1.5" fill="none"/></g>';
  // Danger Mountain (stop 9): inked peaks with snow caps and hatching
  const mt = P[8];
  s += mountains(X([[mt[0] - 80, mt[1] - 110], [mt[0] + 20, mt[1] - 150], [mt[0] + 130, mt[1] - 100]], [[mt[0] - 150, mt[1] - 90], [mt[0] - 40, mt[1] - 130], [mt[0] + 60, mt[1] - 80]]), wide ? 0.8 : 0.7);
  s += [[-60, 50], [70, 40]].map(([dx, dy]) => '<circle cx="' + (mt[0] + dx) + '" cy="' + (mt[1] + dy) + '" r="11" fill="#8a7a68" stroke="' + I + '" stroke-width="2.5"/>').join("");
  // Shark Lagoon (stop 10): a turquoise wash, an inked shark fin, lily pads, mangroves; Pete's rowboat waits at the duel (stop 11)
  const lg = X({ x: 1360, y: 690, rx: 170, ry: 105 }, { x: 410, y: 200, rx: 230, ry: 100 });
  s += '<ellipse cx="' + lg.x + '" cy="' + lg.y + '" rx="' + (lg.rx + 14) + '" ry="' + (lg.ry + 14) + '" fill="none" stroke="' + MAP_SEA_D + '" stroke-width="3" opacity=".35" stroke-dasharray="3 8"/>' +
    '<ellipse cx="' + lg.x + '" cy="' + lg.y + '" rx="' + lg.rx + '" ry="' + lg.ry + '" fill="#86c9c0" stroke="' + I + '" stroke-width="4"/>' +
    [0.55, 0.8].map(q => '<ellipse cx="' + lg.x + '" cy="' + lg.y + '" rx="' + (lg.rx * q) + '" ry="' + (lg.ry * q) + '" fill="none" stroke="#5fa59c" stroke-width="2" stroke-dasharray="14 12" opacity=".7"/>').join("") +
    '<path d="M' + (lg.x - lg.rx * 0.55) + " " + (lg.y + 30) + " l14 -26 l10 26Z" + '" fill="#6b7a86" stroke="' + I + '" stroke-width="2.5"/><path d="M' + (lg.x - lg.rx * 0.55 - 14) + " " + (lg.y + 32) + ' q20 -8 40 0" stroke="#fbf6ea" stroke-width="3" fill="none"/>' +
    [[-0.2, -0.45], [0.1, 0.5], [-0.75, -0.2]].map(([fx, fy]) => '<ellipse cx="' + (lg.x + lg.rx * fx) + '" cy="' + (lg.y + lg.ry * fy) + '" rx="13" ry="7" fill="#5f9a46" stroke="' + I + '" stroke-width="1.5"/>').join("");
  X([[lg.x - lg.rx - 10, lg.y - 30], [lg.x + lg.rx + 6, lg.y - 50], [lg.x - lg.rx + 40, lg.y + lg.ry]], [[lg.x - lg.rx - 6, lg.y + 30], [lg.x + lg.rx + 6, lg.y + 10]]).forEach(([x, y]) => {
    s += '<g transform="translate(' + x + " " + y + ')"><path d="M-14 16 Q0 -2 14 16 M-6 16 Q0 4 6 16" stroke="' + I + '" stroke-width="3.5" fill="none"/><circle cy="-8" r="18" fill="#4f7f3a" stroke="' + I + '" stroke-width="2.5"/><path d="M-8 -12 q4 -4 8 0 M2 -4 q4 -4 8 0" stroke="' + I + '" stroke-width="1.2" fill="none" opacity=".6"/></g>'; });
  // a friendly sea serpent in the open water (kid-friendly: big smile, no teeth)
  const sp = X([330, 240], [800, 800]);
  s += '<g class="mserpent" transform="translate(' + sp[0] + " " + sp[1] + ') scale(' + X(1, 0.8) + ')">' + [[-60, 0], [-20, 0]].map(([x]) => '<path d="M' + (x - 16) + ' 6 q16 -36 32 0" fill="#5f9a7a" stroke="' + I + '" stroke-width="3"/>').join("") +
    '<path d="M22 6 q2 -40 22 -44 q20 -2 22 14 q-6 8 -22 6 q-6 6 -6 24" fill="#5f9a7a" stroke="' + I + '" stroke-width="3"/><circle cx="50" cy="-30" r="3.5" fill="' + I + '"/><path d="M52 -22 q8 4 14 -2" stroke="' + I + '" stroke-width="2" fill="none"/>' +
    '<path d="M-90 8 q15 -8 30 0 q15 -8 30 0 q15 -8 30 0 q15 -8 30 0 q15 -8 30 0" fill="none" stroke="' + MAP_SEA_D + '" stroke-width="3" stroke-linecap="round"/></g>';
  // a dotted "X" for the treasure near the duel, the way old maps mark it
  const xe = P[E.END_STOP - 1], xo = X([-102, -48], [100, -50]);
  s += '<path d="M' + (xe[0] + xo[0] - 12) + " " + (xe[1] + xo[1] - 12) + " l24 24 M" + (xe[0] + xo[0] + 12) + " " + (xe[1] + xo[1] - 12) + ' l-24 24" stroke="#b02a1e" stroke-width="6" stroke-linecap="round" opacity=".85"/>';
  return s;
}
// the finishing touches over the art: folds, coffee-ring stains, spots, a scorched rim, the compass rose
function mapAged(wide, W, H, torn) {
  const r = mapRand(wide ? 5 : 8);
  let s = "";
  [[W / 3, 0, W / 3, H], [W * 2 / 3, 0, W * 2 / 3, H], [0, H / 2, W, H / 2]].forEach(([x0, y0, x1, y1]) => { s += '<path d="M' + x0 + " " + y0 + " L" + x1 + " " + y1 + '" stroke="#7a5a2e" stroke-width="2.5" opacity=".22"/><path d="M' + (x0 + 3) + " " + (y0 + 3) + " L" + (x1 + 3) + " " + (y1 + 3) + '" stroke="#fff6dc" stroke-width="2" opacity=".35"/>'; });
  const stains = wide ? [[560, 760, 64], [1450, 230, 52], [760, 60, 40]] : [[760, 560, 60], [160, 920, 50], [520, 1360, 40]];
  stains.forEach(([x, y, rr]) => { s += '<circle cx="' + x + '" cy="' + y + '" r="' + rr + '" fill="#8a5a24" opacity=".06"/><circle cx="' + x + '" cy="' + y + '" r="' + rr + '" fill="none" stroke="#7a4a1a" stroke-width="5" opacity=".14"/><circle cx="' + (x + 6) + '" cy="' + (y - 4) + '" r="' + (rr - 6) + '" fill="none" stroke="#7a4a1a" stroke-width="2" opacity=".1" stroke-dasharray="40 20"/>'; });
  for (let i = 0; i < 22; i++) s += '<circle cx="' + (r() * W).toFixed(0) + '" cy="' + (r() * H).toFixed(0) + '" r="' + (2 + r() * 9).toFixed(1) + '" fill="#6b4a1e" opacity="' + (0.05 + r() * 0.08).toFixed(2) + '"/>';
  s += '<path d="' + torn + '" fill="none" stroke="#6b3e14" stroke-width="60" opacity=".22"/><path d="' + torn + '" fill="none" stroke="#5a3210" stroke-width="20" opacity=".35"/>';
  s += mapCompass(wide ? 150 : 770, wide ? 150 : 1262, wide ? 70 : 58);
  return s;
}
function mountains(list, k) {
  return list.map(([x, y]) => '<path d="M' + (x - 120 * k) + " " + (y + 110 * k) + " L" + x + " " + (y - 60 * k) + " L" + (x + 120 * k) + " " + (y + 110 * k) + 'Z" fill="#9a8466" stroke="' + MAP_INK + '" stroke-width="3.5"/>' +
    '<path d="M' + (x - 42 * k) + " " + (y + 2 * k) + " L" + x + " " + (y - 60 * k) + " L" + (x + 42 * k) + " " + (y + 2 * k) + " L" + (x + 14 * k) + " " + (y - 10 * k) + " L" + (x - 8 * k) + " " + (y + 6 * k) + 'Z" fill="#fbf6ea"/>' +
    [0.25, 0.45, 0.65, 0.85].map(q => '<path d="M' + (x + 12 * k + q * 90 * k) + " " + (y - 40 * k + q * 150 * k) + " l" + (-26 * k) + " " + (16 * k) + '" stroke="' + MAP_INK + '" stroke-width="1.6" opacity=".5"/>').join("")).join("");
}
function trees(list) {
  return list.map(([x, y]) => '<g transform="translate(' + x + " " + y + ')"><rect x="-4" y="6" width="8" height="22" fill="#5a3b20"/><circle r="26" fill="#4f7a34" stroke="#2f4f1c" stroke-width="3"/><circle cx="-10" cy="-8" r="10" fill="#6fa04a" opacity=".7"/></g>').join("");
}
function mapScreen(rexFrom) {
  duelStop(); arcCleanup(); hold("menu", true); overlay(null); G.R = null; G.cur = null; clearTimeout(loseScreen.t);
  const J = Progress.J; syncFromJourney();
  // lives never carry over: a landmark (the duel too) with no lives starts at its math minute
  if (!J.done && (J.carry || (J.phase === "arcade" && !(J.lives > 0)))) { J.carry = 0; if (!(J.lives > 0)) J.phase = "math"; Progress.save(); }
  const tabs = "", unusedTabs = EPISODES.map((ep, i) => '<span class="optab' + (i === J.op && !J.done ? " on" : "") + (i < J.op || (J.done && !ep.soon) ? " done" : "") + (ep.soon ? " soon" : "") + '">' + (i < J.op || (J.done && !ep.soon) ? "✓ " : "") + esc(ep.tab || ep.name) + (ep.soon ? " · soon" : "") + "</span>").join("");
  let info, btn;
  if (J.done) { info = "<b>Quest complete!</b> Rex brought the map and the Ruby Treasure home."; btn = '<button class="big primary" data-act="ending-replay">Watch the ending ▶</button>'; }
  else if (J.stop === E.END_STOP) { const ready = J.phase === "arcade" && J.lives > 0; info = "<b>Landmark " + E.END_STOP + " · Rowboat Duel</b> · Mixed · " + (ready ? J.lives + " " + (J.lives === 1 ? "life" : "lives") + " for the duel" : "a math minute earns lives for the duel");
    btn = ready ? '<button class="big primary" data-act="duel">The Rowboat Duel ▶</button>' : '<button class="big primary" data-act="stop">Math round for the duel ▶</button>'; }
  else if (J.phase === "arcade") { info = "<b>Landmark " + J.stop + " · " + esc(stopName(J.op, J.stop)) + "</b> arcade level " + (J.level || 1) + " of " + E.LEVELS + " · " + J.lives + " " + (J.lives === 1 ? "life" : "lives") + " waiting"; btn = '<button class="big primary" data-act="arcade">Continue to the arcade ▶</button>'; }
  else { info = "<b>Landmark " + J.stop + " · " + esc(stopName(J.op, J.stop)) + "</b> · " + opName(G.op) + ((J.level || 1) > 1 ? " · arcade level " + J.level + " waiting" : "") + " · " + formText(J.stop); btn = '<button class="big primary" data-act="stop">Go to Landmark ' + J.stop + " ▶</button>"; }
  const conq = J.done ? "" : '<span class="mconq">Facts conquered ' + E.conquered(G.st, G.pool) + "/" + G.pool.length + "</span>";
  G.mapWide = innerWidth >= innerHeight;
  const story = storyFor(J);
  if (story) info = '<div class="mstory"' + (J.stop === E.END_STOP ? "" : ' data-act="mstart" role="button" aria-label="Start landmark ' + J.stop + '"') + '><div class="msk">' + esc(story.head) + (J.stop !== E.END_STOP ? '<span class="mcq">' + E.conquered(G.st, G.pool) + "/" + G.pool.length + " conquered</span>" : "") + '</div><p class="mst" id="mstext" aria-label="' + esc(story.text) + '"></p></div>';
  cine('<div class="cscreen map"><div class="mtop"><div class="mtitle" id="mtitle">' + (J.done ? "Pirate Island · Quest complete" : "Pirate Island" + '<small>Landmark ' + Math.min(J.stop, E.END_STOP) + " · " + (J.stop > 10 ? endName(J.op) : opName(G.op)) + "</small>") + '</div><div class="optabs">' + tabs + "</div>" +
    (DEBUG ? '<button class="icon-btn mdbg" data-act="teacher" aria-label="Teacher tools">⚙︎</button>' : "") + (FFCloud.boardVisible() ? '<button class="marc mtrophy" data-act="board" aria-label="Scoreboard">🏆</button>' : "") + '<div class="ptschip mpts"><span class="lbl">Points</span><span class="ptsv">' + fmtPts(Progress.points) + '</span></div><button class="marc" data-act="arctest">🕹️ Arcade Test</button><button class="marc mhome" data-act="title" aria-label="Back to the title">⌂ Title</button></div>' +
    '<div class="mwrap">' + mapSvg(J.op, J.done ? E.END_STOP : J.stop, rexFrom) + '</div><div class="mbar' + (story ? " storied" : "") + '">' + (story ? info : '<div class="minfo">' + info + conq + "</div>") + btn + "</div></div>", "map");
  if (story) {
    typeStory(document.getElementById("mstext"), story.text, rexFrom ? 1500 * ANIM : 450);
    // gentle zoom toward Rex's stop
    const svg = document.querySelector(".mapsvg"), vb = svg && svg.viewBox.baseVal, rm = document.getElementById("rexm");
    if (vb && rm && vb.width) { const [x, y] = rm.dataset.to.split(",").map(Number); svg.style.transformOrigin = (x / vb.width * 100).toFixed(1) + "% " + (y / vb.height * 100).toFixed(1) + "%"; requestAnimationFrame(() => requestAnimationFrame(() => svg.classList.add("zoom"))); }
  }
  renderPts();
  const m = document.getElementById("rexm");
  if (m && rexFrom) { const [x, y] = m.dataset.to.split(","); requestAnimationFrame(() => requestAnimationFrame(() => { m.style.transition = "transform " + (1.4 * ANIM) + "s cubic-bezier(.45,.05,.3,1)"; m.style.transform = "translate(" + x + "px," + y + "px)"; })); }
  // long-press the title (1 s) opens teacher tools
  const t = document.getElementById("mtitle"); let lp;
  t.addEventListener("pointerdown", () => { lp = setTimeout(teacherPanel, 1000); });
  ["pointerup", "pointerleave", "pointercancel"].forEach(ev => t.addEventListener(ev, () => clearTimeout(lp)));
}
function teacherPanel() {
  const J = Progress.J; G.tp = G.tp || { op: 0, stop: Math.min(J.stop, 10), level: J.level || 1 }; G.tp.level = G.tp.level || 1;
  overlay('<div class="kick">Teacher / test tools</div><h2>Jump to a stop</h2>' +
    '<div class="seg">' + Array.from({ length: 10 }, (_, i) => '<button data-tpstop="' + (i + 1) + '" class="' + (G.tp.stop === i + 1 ? "sel" : "") + '">' + (i + 1) + "<small> " + ({ add: "+", sub: "−", mul: "×", div: "÷", mixed: "mix" })[E.opAtStop(i + 1)] + "</small></button>").join("") +
      '<button data-tpstop="' + E.END_STOP + '" class="' + (G.tp.stop === E.END_STOP ? "sel" : "") + '">' + E.END_STOP + "<small> duel</small></button></div>" +
    '<div class="seg" style="margin-top:8px">' + [1, 2, 3, 4].map(l => '<button data-tplevel="' + l + '" class="' + (G.tp.level === l ? "sel" : "") + '">Level ' + l + "</button>").join("") + "</div>" +
    '<p style="font-size:.85rem;margin:6px 0 0">' + (G.tp.stop === E.END_STOP ? "Landmark " + E.END_STOP + ": " + esc(endName(0)) + " · Mixed · a sword fight powered by unmastered facts (its math minute earns the lives), then the ending" : "Landmark " + G.tp.stop + ": " + esc(stopName(0, G.tp.stop)) + " · " + opName(E.opAtStop(G.tp.stop)) + " · " + ENGINE_INFO[ENGINE_AT_STOP[G.tp.stop - 1]].name + " level " + G.tp.level) + "</p>" +
    '<div class="btnrow"><button class="big primary" data-act="tp-jump">Jump</button><button class="big secondary" data-act="tp-arcade">Play arcade for this landmark</button><button class="big secondary" data-act="arctest">🕹️ Arcade Test</button><button class="big secondary" data-act="intro-replay">🎬 Play the intro</button><button class="big secondary" data-act="ending-replay">🎬 Play ending</button>' + (FFCloud.boardVisible() ? '<button class="big secondary" data-act="board">🏆 Scoreboard' + (FFCloud.teacher ? " (manage)" : "") + "</button>" : "") + '<button class="big secondary" data-act="tp-close">Close</button></div>' +
    '<p style="font-size:.82rem;margin-top:14px">Jumping keeps fact progress; lives start at 0. A jump turns points off on this device until Reset.</p>' +
    '<div class="btnrow"><button class="big secondary" data-act="tp-explode">Explode all facts at this landmark (test review)</button></div>' +
    '<div class="btnrow"><button class="big secondary danger" data-act="tp-reset">' + (G.tpConfirm ? "Tap again to erase ALL progress" : "Reset all progress on this device") + "</button></div>", "teacher");
}

/* ================= flow ================= */
function goStop() {
  const J = Progress.J; syncFromJourney(); cine(null);
  if (J.phase === "arcade") return arcadeScreen();
  roundStartCard();
}
function roundStartCard() {
  duelStop(); hold("menu", true); cine(null); G.R = null; G.cur = null; renderEq(); renderPips(); renderConq(); renderHeader(); setMsg("");
  const J = Progress.J, h = OP_HINT[G.op];
  overlay('<div class="rexav"></div><div class="kick">' + esc(EPISODES[Progress.J.op].name) + " · Landmark " + G.stop + "</div><h1>" + (G.stop >= E.FORM_B_FROM ? "Missing Numbers" : "Fact Run") + "</h1>" +
    "<p>" + E.PROBLEMS_PER_ROUND + " facts in 1 minute. Get all 20 to reach the <b>" + esc(Progress.J.stop === E.END_STOP ? "Rowboat Duel" : stopName(Progress.J.op, G.stop)) + "</b>" + (Progress.J.stop === E.END_STOP ? "" : " arcade") + ".</p>" +
    "<p style='font-size:.9rem'>" + formText(G.stop) + " · e.g. <b>" + esc(G.stop >= E.FORM_B_FROM ? h[0] + "  ·  " + h[1] : h[0]) + "</b><br>Fast answers light up: white → <b style='color:#d98a00'>yellow-orange</b> → <b style='color:#e04a12'>red-orange</b> → 💥. Wrong answers cost 10% strength.</p>" +
    '<div class="conq">Facts conquered <b>' + E.conquered(G.st, G.pool) + "</b>/" + G.pool.length + "</div>" +
    '<div class="btnrow"><button class="big primary" data-act="go">Go!</button><button class="big secondary" data-act="map">Map</button></div>', "start");
}
function startRound() {
  overlay(null); cine(null); hold("menu", false); hold("pause", false); hold("fx", false);
  lastClockBeat = null; mathClockTicks = 0;
  G.R = { t0: gnow(), solved: 0, strength: E.STRENGTH_START, mistakes: 0, quick: 0, conquered: 0, over: false, streak: 0, pts: { answers: 0, explode: 0, time: 0, perfect: 0 } };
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
  const c = G.cur; if (!c || G.busy || (!G.R && !G.D) || (G.R && G.R.over) || G.overlay) return;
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
  R.pts.answers += Progress.earn(E.answerPoints(true, firstTry, secs), null, "#plaque");
  if (g.exploded) R.pts.explode += Progress.earn(E.PTS.EXPLODE, null, "#plaque", "explode");
  if (g.kind === "quick") R.quick++;
  // show the new mastery color on THIS problem so the kid sees it level up (white → yellow-orange → red-orange)
  if (!g.review && (g.kind === "quick" || g.kind === "slow")) c.step = Math.min(2, g.step);
  c.fixed = c.entry; c.entry = ""; renderEq(); renderPips();
  if (g.kind === "quick" && !g.review) { $("#eq").classList.add("levelup"); flashPlaque(g.exploded || g.step >= 2 ? "up2" : "up1"); }
  if (g.exploded) {
    R.conquered++; SFX.boom(); haptic([20, 30, 60]); setMsg("💥 Conquered!", "quick"); renderConq();
    G.busy = true; hold("fx", true);
    const go = () => explode(() => { G.busy = false; hold("fx", false); nextProblem(); });
    if (ANIM) setTimeout(go, 280); else go();   // a beat of red-orange, then the burst
    return;
  }
  const msgs = { quick: g.review ? "⚡ Still got it!" : g.step === 1 ? "⚡ Quick! It's yellow-orange now." : "⚡⚡ Quick! It's red-orange. One more and it explodes!", ok: g.review ? "✓ Still got it" : "✓ Correct",
    slow: g.review ? "✓ Still got it (a bit slow)" : "✓ Correct — but over 5 s, it'll come back more", retry: "✓ Got it! This one will come back." };
  setMsg(msgs[g.kind], g.kind === "quick" ? "quick" : "good"); renderConq();
  if (g.kind === "quick") SFX.quick(R.streak); else SFX.tick(R.streak);
  if (!(g.kind === "quick" && !g.review)) flashPlaque("ok");
  haptic(12);
  G.busy = true; hold("fx", true);
  const holdMs = ANIM ? (g.kind === "quick" && !g.review ? 750 : 400) : 0;
  setTimeout(() => { G.busy = false; hold("fx", false); nextProblem(); }, holdMs);
}
function endRound(win, reason) {
  const R = G.R; if (!R || R.over) return;
  lastClockBeat = null;
  R.leftAtEnd = win ? Math.max(0, E.ROUND_SECS - (gnow() - R.t0) / 1000) : (reason === "time" ? 0 : timeLeft());
  R.over = true; R.win = win; G.busy = false; hold("fx", false);
  const earned = E.livesFor(win, R.leftAtEnd, R.strength); R.lives = earned;
  G.st.rounds = (G.st.rounds || 0) + 1; if (win) G.st.wins = (G.st.wins || 0) + 1;
  const s = Progress.stopStats(G.op, G.stop); s.rounds++; if (win) s.wins++; else s.losses++;
  if (win) {
    const b = E.roundBonus(true, R.mistakes, R.leftAtEnd);
    R.pts.time = Progress.earn(b.time, null, "#h-pts", "time bonus");
    if (b.perfect) R.pts.perfect = Progress.earn(b.perfect, null, "#plaque", "perfect round");
    E.mathPassed(Progress.J, earned);
  }
  Progress.save(); Progress.sync(); renderHeader();
  if (win) return winCard(earned);
  loseScreen(reason);
}
function livesHtml(l) {   // lives come only from this landmark's math minute (nothing carries over)
  return '<div class="lives"><div><span>Base life</span><span>1</span></div>' +
    "<div><span>Time bonus<small>" + Math.floor(G.R.leftAtEnd) + " s left · 1 per " + E.SECS_PER_LIFE + " s</small></span><span>+" + l.time + "</span></div>" +
    "<div><span>Perfect bonus<small>strength " + G.R.strength + "% · " + (G.R.strength >= 100 ? "perfect round!" : "only at 100%") + "</small></span><span>+" + l.strength + "</span></div>" +
    '<div class="tot"><span>Total lives</span><span>' + l.total + "</span></div></div>";
}
function ptsHtml(R) {   // this round's points on the win card
  if (Progress.noPoints) return '<div class="ptsum off">Teacher test: no points</div>';
  const P = R.pts, sum = P.answers + P.explode + P.time + P.perfect, row = (a, b) => "<span>" + a + " <b>+" + fmtPts(b) + "</b></span>";
  return '<div class="ptsum">' + row("Answers", P.answers) + (P.explode ? row("💥 Explodes", P.explode) : "") + row("Time bonus", P.time) + (P.perfect ? row("Perfect round", P.perfect) : "") +
    '<span class="ptot">Round <b>+' + fmtPts(sum) + '</b> · Total <b class="ptsv">' + fmtPts(Progress.points) + "</b></span></div>";
}
function winCard(l) {
  hold("menu", true); SFX.win(); confetti(innerWidth / 2, innerHeight / 3, 60);
  const R = G.R;
  overlay('<div class="rexav"></div><div class="kick">' + opName(G.op) + " · Landmark " + G.stop + "</div><h1>Round passed!</h1>" +
    '<div class="stats"><span><b>' + R.solved + "/" + E.PROBLEMS_PER_ROUND + "</b>solved</span><span><b>" + R.quick + "</b>quick</span><span><b>" + R.conquered + "</b>💥 conquered</span><span><b>" + R.mistakes + "</b>mistakes</span></div>" +
    livesHtml(l) + ptsHtml(R) + '<div class="conq">Facts conquered <b>' + E.conquered(G.st, G.pool) + "</b>/" + G.pool.length + "</div>" +
    '<div class="btnrow"><button class="big primary" data-act="arcade">To ' + esc(Progress.J.stop === E.END_STOP ? "the Rowboat Duel" : stopName(Progress.J.op, G.stop)) + ' ▶</button><button class="big secondary" data-act="map">Map</button></div>', "win");
}
function arcadeScreen() {
  if (Progress.J.stop === E.END_STOP && !Progress.J.done) return duelScreen();
  hold("menu", true); overlay(null); G.R = null; G.cur = null;
  const J = Progress.J, built = J.stop <= E.STOPS ? arcLevel(J.stop, J.level || 1) : null;
  if (built) return arcScreen(built.engine, built.layout, false);
  mapScreen();   // no arcade here (quest complete)
}
function arcadeLost() {
  hold("menu", true); SFX.lose();
  cine('<div class="cscreen lose"><div class="cbg" style="background-image:url(' + ASSETS.loseArcade + ')"></div><img class="cv" src="' + ASSETS.loseArcade + '" alt="Pirate Pete sails away with the map; young Rex is dripping wet on the shore">' +
    '<div class="ylose long">PETE GOT AWAY!</div><div class="lreason">Pete got away this time! Back to your math at Landmark ' + Progress.J.stop + " to earn more lives.</div>" +
    '<button class="again primary" data-act="stop">Math round ▶</button><button class="lquit" data-act="map">Map</button></div>', "lose");
  clearTimeout(loseScreen.t);
  loseScreen.t = setTimeout(() => { $$("#cine .again, #cine .lquit").forEach(b => b.classList.add("show")); }, 2000 * ANIM);
}
function loseScreen(reason) {
  hold("menu", true); G.cur = null; SFX.lose(); haptic([60, 40, 60]);
  const title = reason === "time" ? "TIME RAN OUT!" : "OUT OF STRENGTH!";
  const why = reason === "time" ? "The minute is up." : "Too many misses.";
  cine('<div class="cscreen lose"><div class="cbg" style="background-image:url(' + ASSETS.lose + ')"></div><img class="cv" src="' + ASSETS.lose + '" alt="Young Rex Ranger at the kitchen table, puzzled over a messy math worksheet">' +
    '<div class="ylose long">' + title + '</div><div class="lreason">' + why + " Facts solved: " + G.R.solved + "/" + E.PROBLEMS_PER_ROUND + ".<br>Try another math round!</div>" +
    '<button class="again primary" data-act="again">Try again ▶</button><button class="lquit lhome" data-act="title">Title</button><button class="lquit" data-act="map">Map</button></div>', "lose");
  clearTimeout(loseScreen.t);
  loseScreen.t = setTimeout(() => { $$("#cine .again, #cine .lquit").forEach(b => b.classList.add("show")); }, 2000 * ANIM);
}
function pauseMenu() {
  if (!G.R || G.R.over || G.overlay) return;
  hold("pause", true); renderTimer();
  overlay('<h1>Paused</h1><p>The clock is stopped.</p>' +
    '<div class="toggle"><span>Sound</span><button data-act="sound" class="' + (settings.sound ? "on" : "") + '">' + (settings.sound ? "On" : "Off") + "</button></div>" +
    '<div class="btnrow"><button class="big primary" data-act="resume">Resume</button><button class="big secondary" data-act="quit">Quit to map</button><button class="big secondary" data-act="title">Title</button></div>', "pause");
}
function resume() { overlay(null); hold("pause", false); renderTimer(); }
// after an arcade is beaten: back to the map (Rex walks on; the next landmark's story banner shows there)
function afterBeat(from) { mapScreen(from); }
// story banner on the journey map: parchment strip at the bottom, text typed letter by letter
function storyFor(J) {
  const ep = EPISODES[J.op]; if (J.done) return null;
  if (J.stop === E.END_STOP) return ep.endStory ? { head: "Landmark " + E.END_STOP + " · " + endName(J.op) + " · Mixed", text: ep.endStory } : null;
  if (J.phase !== "math" || !ep.story || !ep.story[J.stop - 1]) return null;
  return { head: "Landmark " + J.stop + " · " + stopName(J.op, J.stop) + " · " + opName(E.opAtStop(J.stop)) + ((J.level || 1) > 1 ? " · level " + J.level : ""), text: ep.story[J.stop - 1] };
}
function typeStory(el, text, delay) {
  let i = 0; clearInterval(typeStory.t); el.textContent = "";
  setTimeout(() => {
    typeStory.t = setInterval(() => {
      if (!document.body.contains(el) || i >= text.length) { if (i >= text.length && el.parentNode) el.parentNode.classList.add("typed"); return clearInterval(typeStory.t); }
      i++; el.textContent = text.slice(0, i); if (text[i - 1] !== " " && i % 3 === 0) SFX.key();
    }, 30);
  }, delay);
}

/* ================= Arcade screens: 4 engines (Climb, Crossing, Runner, Treasure Cave); each = engine + layout data ================= */
let ARC = null, ARCK = null, ARCT = null;   // ARCT = an Arcade Test run (3 lives, no math, journey untouched)
const isTouchUI = () => (navigator.maxTouchPoints || 0) > 0 || "ontouchstart" in window;
const ARCADE_ENGINES = { climb: () => ClimbEngine, crossing: () => CrossingEngine, runner: () => RunnerEngine, cave: () => CaveEngine };
const ARCADE_LAYOUTS = { climb: CLIMB_LAYOUTS, crossing: CROSSING_LAYOUTS, runner: RUNNER_LAYOUTS, cave: CAVE_LAYOUTS };
const ARC_CTRL = {
  climb: { btn: "JUMP", hint: "← → walk · ↑ ↓ ladders · Space jump · P pause" },
  crossing: { btn: "HOP", hint: "Arrows / WASD hop one square · Space hops forward · P pause" },
  runner: { btn: "JUMP", hint: "← → run · Space jump · jump into a rope to grab it, Space to let go · P pause" },
  cave: { dig: true, hint: "Arrows / WASD move · Z or Q dig left · X or E dig right · Space dig ahead · P pause" }
};
const ARC_CARD = {
  climb: "Pirate Pete grabbed the treasure map and swung away. After him, Rex!",
  crossing: "Rex made it across the harbor and climbed aboard Pete's ship!",
  runner: "Pete jumped down a hatch into the ship's hold. Down after him!",
  cave: "Rex grabbed all the pirate gold. Now up to the crow's nest!"
};
const ARC_TEST_LIST = [
  ["climb", "harborHeist", "Crow's Nest Climb", "Climb · like Donkey Kong", "Climb the rope ladders, jump the barrels and cannonballs, catch Pirate Pete at the top."],
  ["crossing", "harborCrossing", "Port Town Chase", "Crossing · like Frogger", "Hop across the street, ride boats, logs and turtles, and land on the Black Factor."],
  ["runner", "deckChase", "Aboard the Black Factor", "Runner · like Pitfall", "Run the deck, jump barrels and holes, swing on the rope."],
  ["cave", "shipsHold", "The Treasure Hold", "Treasure Cave · like Lode Runner", "Grab all the gold, dig holes to trap the deckhands and rats, take the exit ladder."]
];
function arcSfx(n) {
  const f = { jump: SFX.jump, bonus: SFX.bonus, coin: SFX.coin, hit: SFX.hit, throw: SFX.throw, win: SFX.level, hop: SFX.hop, splash: SFX.splash, squawk: SFX.squawk, tock: SFX.tock, grab: SFX.grab, dig: SFX.dig, trap: SFX.trap, exit: SFX.exit, bump: SFX.bump, step: SFX.step, clomp: SFX.clomp, whack: SFX.whack, crash: SFX.crash }[n];
  if (f) f(); if (n === "hit" || n === "splash") haptic([40, 30, 40]);
}
function arcScreen(eng, key, test) {
  hold("menu", true); overlay(null); G.R = null; G.cur = null; arcCleanup();
  const layout = ARCADE_LAYOUTS[eng][key], C = ARC_CTRL[eng], J = Progress.cur ? Progress.J : null;
  ARCT = test ? { eng, key } : null;
  if (!test && !(J.lives > 0)) { J.phase = "math"; Progress.save(); return mapScreen(); }   // no lives yet: the landmark's math minute first
  const lives = test ? 3 : J.lives;
  const act = C.dig ? '<div class="tc actb digb" id="digl" aria-label="Dig left">◀ DIG</div><div class="tc actb digb" id="digr" aria-label="Dig right">DIG ▶</div>'
    : '<div class="tc actb jumpb" id="jumpb" aria-label="' + C.btn + '">' + C.btn + "</div>";
  cine('<div class="cscreen climb eng-' + eng + (isTouchUI() ? " touch" : "") + '" id="climbscr"><canvas id="arcv" aria-label="' + esc(layout.title) + ' arcade game"></canvas>' +
    '<div class="tc dpad" id="dpad" aria-label="Move"><span class="ar u">▲</span><span class="ar d">▼</span><span class="ar l">◀</span><span class="ar r">▶</span></div>' + act +
    '<button class="arcpause" id="arcpause" aria-label="Pause">❚❚</button>' +
    '<div class="archint" id="archint">' + C.hint + (test ? " · Arcade Test" : "") + "</div>" +
    '<div class="arcmenu" id="arcmenu" hidden><div class="arcmbox"><div class="ax">PAUSED</div><button class="big primary" data-act="arc-resume">Resume</button>' +
    (test ? '<button class="big secondary" data-act="arctest">Arcade Test menu</button><button class="big secondary" data-act="arctest-map">Map</button>' : '<button class="big secondary" data-act="arc-map">Back to map</button>') +
    '<button class="big secondary" data-act="title">Title</button>' +
    '<div class="toggle"><span>Sound</span><button data-act="sound" class="' + (settings.sound ? "on" : "") + '">' + (settings.sound ? "On" : "Off") + "</button></div>" +
    '<div class="as small">Lives left: <span id="arclives"></span>' + (test ? "" : " · Leaving keeps them") + "</div></div></div></div>", "climb");
  const cv = document.getElementById("arcv");
  ARC = ARCADE_ENGINES[eng]().create(cv, layout, {
    lives, rng: G.rng, sfx: arcSfx,
    // journey play: the arcade's top-right score IS the game's Points total, and coins pop "+150"
    hudScore: test || Progress.noPoints ? undefined : () => Progress.points, coinPts: E.PTS.COIN,
    onCoin: (st, i) => { if (!test && Progress.markCoin(J.stop, J.level || 1, i)) { Progress.addTreasure(1); Progress.earn(E.PTS.COIN, null, false); } },
    onLifeLost: () => { if (!test) { E.arcadeLoseLife(J); Progress.save(); } },
    onOutOfLives: st => { arcCleanup(); if (test) return arcTestEnd(false, st); Progress.sync(); arcadeLost(); },
    onWin: st => {
      arcCleanup(); if (test) return arcTestEnd(true, st);
      const from = J.stop, lv = J.level || 1; Progress.stopStats(E.opAtStop(from), from).arcadeWins++;
      const lvPts = Progress.earn(E.levelPoints(lv), "lv:" + from + "-" + lv, false);
      E.arcadeBeat(J); Progress.save(); Progress.sync(); arcWinCard(eng, layout, st, from, lvPts);
    }
  });
  ARC.engine = eng; ARC.layoutKey = key;
  if (!test && ARC.applyCollected) ARC.applyCollected(Progress.coinsTaken(J.stop, J.level || 1));
  renderPts();
  arcBindControls(C); arcFit(); ARC.start();
  const tier = test ? 0 : ((J.stop >= 6 ? 3 : 0) + ((J.level || 1) - 1));
  BGM.start(eng, 1 + 0.05 * tier);
}
function climbScreen(layout) { return arcScreen("climb", Object.keys(CLIMB_LAYOUTS).find(k => CLIMB_LAYOUTS[k] === layout) || "harborHeist", false); }
function arcWinCard(eng, layout, st, from, lvPts) {
  hold("menu", true); confetti(innerWidth / 2, innerHeight / 3, 70);
  const J = Progress.J, sameStop = J.stop === from, last = J.stop === E.END_STOP;
  const lvl = sameStop ? J.level - 1 : E.LEVELS;
  overlay('<div class="rexav"></div><div class="kick">Pirate Island · Landmark ' + from + " · Level " + lvl + " of " + E.LEVELS + "</div><h1>" + (sameStop ? "Level " + lvl + " cleared!" : esc(stopName(0, from)) + " cleared!") + "</h1>" +
    "<p>" + (sameStop ? "Pete is still ahead! On to level " + J.level + " of " + esc(stopName(0, from)) + "." : esc(layout.cardText || ARC_CARD[eng])) + "</p>" +
    '<div class="stats"><span><b>' + st.coins + "/" + st.coinsTotal + "</b>" + (eng === "cave" ? "gold" : "coins") + "</span>" + (Progress.noPoints ? "<span><b>" + st.score + "</b>score</span>" : "") + "<span><b>" + (Progress.cur.treasure || 0) + "</b>treasure total</span></div>" +
    (Progress.noPoints ? "" : '<div class="ptsum">' + (lvPts ? "<span>Level " + lvl + " passed <b>+" + fmtPts(lvPts) + "</b></span>" : "<span>Level " + lvl + " already paid</span>") + '<span class="ptot">Total <b class="ptsv">' + fmtPts(Progress.points) + "</b> points</span></div>") +
    '<div class="lives"><div class="carry"><span>Lives left<small>' + (sameStop ? "you keep them for the next level" : "the next landmark starts at 0: its math minute earns new ones") + "</small></span><span>" + st.lives + "</span></div></div>" +
    '<div class="btnrow">' + (sameStop ? '<button class="big primary" data-act="arc-nextlevel">Level ' + J.level + " ▶</button>" + '<button class="big secondary" data-act="map">Map</button>'
      : '<button class="big primary" data-act="arc-next" data-from="' + from + '">' + (last ? "To the Rowboat Duel ▶" : "Follow the map ▶") + "</button>") + "</div>", "arcwin");
  if (lvPts) ptsPop(lvPts, "#overlay-root .ptsum", "level " + lvl);
}
// ---- 40 arcade screens: stop n uses its engine's hand-made level, made harder with knobs and changed layouts per level ----
// tier 0..6: stops 1-5 start at tier 0, stops 6-10 at tier 3; +1 per level.
function arcLevel(stop, level) {
  const engine = ENGINE_AT_STOP[stop - 1], key = "s" + stop + "l" + level, L = ARCADE_LAYOUTS[engine];
  if (L[key]) return { engine, layout: key };
  // Landmarks 3 to 10 have their own 4 levels (CAVE_BY_LEVEL, CROWS_BY_LEVEL, REEF_BY_LEVEL, SKULL_BY_LEVEL, CLIFF_BY_LEVEL, CRYSTAL_BY_LEVEL, MOUNTAIN_BY_LEVEL, LAGOON_BY_LEVEL).
  const BY_LEVEL = { crossing: stop === 5 ? REEF_BY_LEVEL : stop === 10 ? LAGOON_BY_LEVEL : CROSSING_BY_LEVEL, climb: stop === 4 ? CROWS_BY_LEVEL : stop === 7 ? CLIFF_BY_LEVEL : CLIMB_BY_LEVEL, runner: stop === 6 ? SKULL_BY_LEVEL : stop === 9 ? MOUNTAIN_BY_LEVEL : RUNNER_BY_LEVEL, cave: stop === 3 ? CAVE_BY_LEVEL : stop === 8 ? CRYSTAL_BY_LEVEL : null }[engine];
  const B = L[BY_LEVEL ? BY_LEVEL[level - 1] : ARC_BASE[engine]], t = (stop >= 6 ? 3 : 0) + (level - 1), last = level === E.LEVELS, name = stopName(0, stop);
  const lay = JSON.parse(JSON.stringify(B)); lay.skin = B.skin;   // skins can hold canvases/functions: keep the same object
  lay.knobs = Object.assign({}, B.knobs);
  lay.title = (B.title || name) + " " + level + "/" + E.LEVELS; lay.level = level; lay.stop = stop;
  lay.winLine = last ? (B.winLine || "STAGE CLEAR!") : "ON TO LEVEL " + (level + 1) + "!";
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
  "Rex leaped aboard just as the Black Factor set sail!", "Pete slid down a rope into the ship's hold, and Rex followed him below!", "Rex grabbed the gold! Footsteps on the ladder... Pete is heading up the mast!",
  "Pete swung away, and CRASH! The Black Factor hit a reef!", "Rex crossed the wreckage and reached the beach of Skull Island!", "The boot prints led to giant Skull Rock, and Pete is climbing the cliffs!",
  "Pete ran into the cave in Skull Rock's mouth. After him!", "Squawk! The parrot snatched the rubies and gave them to Pete!", "Rex reached Shark Lagoon. Pete is rowing away with the rubies!",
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
    const btns = [1, 2, 3, 4].map(lv => '<button class="arclev" data-act="arctest-play" data-eng="' + eng + '" data-stop="' + s + '" data-level="' + lv + '" aria-label="' + esc(name) + " level " + lv + '">' + lv + "</button>").join("");
    rows.push('<div class="arcrow"><div class="aln"><b>' + s + ". " + esc(name) + '</b><small>' + esc(info.name) + '</small></div><div class="arclevels">' + btns + '</div></div>');
  }
  overlay('<div class="kick">Arcade Test · 3 lives · no math</div><h2>Every landmark, every level</h2><div class="arctable" id="arctable">' + rows.join("") +
    '</div><p style="font-size:.82rem;margin-top:10px">Each button plays that exact journey level. Test runs don\'t change the journey or the treasure total.</p><div class="btnrow"><button class="big secondary" data-act="arctest-close">Close</button><button class="big secondary" data-act="title">Title</button></div>', "arctest");
}
function arcTestEnd(won, st) {
  const t = ARCT || { eng: "climb", key: "harborHeist" }, layout = ARCADE_LAYOUTS[t.eng][t.key];
  hold("menu", true); if (won) confetti(innerWidth / 2, innerHeight / 3, 60); else SFX.lose();
  overlay('<div class="rexav"></div><div class="kick">Arcade Test · ' + esc(layout.title) + "</div><h1>" + (won ? esc(layout.title) + " cleared!" : "Out of lives") + "</h1>" +
    "<p>" + (won ? esc(layout.cardText || ARC_CARD[t.eng]) : "In the real game this sends Rex back to the math round for this landmark.") + "</p>" +
    '<div class="stats"><span><b>' + st.coins + "/" + st.coinsTotal + "</b>" + (t.eng === "cave" ? "gold" : "coins") + "</span><span><b>" + st.score + "</b>score</span><span><b>" + st.lives + "</b>lives left</span></div>" +
    '<div class="btnrow"><button class="big primary" data-act="arctest-play" data-eng="' + t.eng + '" data-key="' + t.key + '">Play again</button><button class="big secondary" data-act="arctest">Arcade Test menu</button><button class="big secondary" data-act="arctest-map">Map</button><button class="big secondary" data-act="title">Title</button></div>', "arctestend");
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
  const fx = (vw - fw) / 2, fy = land ? (vh - fh) / 2 : pad + Math.max(0, (vh - below - pad - fh) / 2) * (touch ? 0.4 : 1);
  const cv = document.getElementById("arcv"), dpr = Math.min(3, window.devicePixelRatio || 1);
  Object.assign(cv.style, { left: fx + "px", top: fy + "px", width: fw + "px", height: fh + "px" });
  const pw = Math.round(fw * dpr), ph = Math.round(fh * dpr); if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
  const dp = document.getElementById("dpad"), acts = [...scr.querySelectorAll(".actb")], two = acts.length === 2;
  let ds, js;
  const place = (el, sz, l, t) => Object.assign(el.style, { width: sz + "px", height: sz + "px", left: l + "px", top: t + "px" });
  if (land) { const room = Math.max(fx, 120); ds = Math.min(220, room - 16, vh * 0.42); js = Math.min(two ? 150 : 170, room - 20, vh * (two ? 0.26 : 0.32));
    place(dp, ds, Math.max(8, (fx - ds) / 2), vh - ds - Math.max(16, vh * 0.08));
    const jl = vw - Math.max(8, (fx - js) / 2) - js, jt = vh - js - Math.max(24, vh * 0.1);
    if (two) { place(acts[1], js, jl, jt); place(acts[0], js, jl, jt - js - Math.max(14, vh * 0.03)); } else place(acts[0], js, jl, jt);
  } else { const room = vh - (fy + fh); ds = Math.min(230, room - 16, vw * 0.42); js = Math.min(two ? 140 : 170, room - 24, vw * (two ? 0.24 : 0.32));
    place(dp, ds, Math.max(12, vw * 0.06), fy + fh + (room - ds) / 2);
    const jl = vw - Math.max(12, vw * 0.06) - js, jt = fy + fh + (room - js) / 2;
    if (two) { place(acts[1], js, jl, jt); place(acts[0], js, jl - js - Math.max(12, vw * 0.03), jt); } else place(acts[0], js, jl, jt);
  }
  acts.forEach(el => { el.style.fontSize = Math.max(13, js * (two ? 0.15 : 0.17)) + "px"; }); dp.style.fontSize = Math.max(14, ds * 0.13) + "px";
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
  // d-pad: every finger on it counts (slide your thumb to change direction); diagonals press two directions
  const dp = document.getElementById("dpad"), ptr = new Map();
  const updPad = () => {
    const r = dp.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, dz = r.width * 0.14;
    const s = { left: false, right: false, up: false, down: false };
    ptr.forEach(p => { const dx = p.x - cx, dy = p.y - cy; if (Math.hypot(dx, dy) < dz) return;
      if (Math.abs(dx) > Math.abs(dy) * 0.55) s[dx < 0 ? "left" : "right"] = true;
      if (Math.abs(dy) > Math.abs(dx) * 0.55) s[dy < 0 ? "up" : "down"] = true; });
    ["up", "down", "left", "right"].forEach(k => { if (s[k] && !pad[k] && ARC) ARC.input.tap = k; });
    Object.assign(pad, s); ["u", "d", "l", "r"].forEach((c, i) => dp.querySelector("." + c).classList.toggle("on", s[["up", "down", "left", "right"][i]])); sync();
  };
  const cap = (el, e) => { try { el.setPointerCapture(e.pointerId); } catch (x) {} };
  on(dp, "pointerdown", e => { e.preventDefault(); audio(); cap(dp, e); ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); updPad(); });
  on(dp, "pointermove", e => { if (ptr.has(e.pointerId)) { e.preventDefault(); ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); updPad(); } });
  ["pointerup", "pointercancel", "lostpointercapture"].forEach(ev => on(dp, ev, e => { if (ptr.delete(e.pointerId)) updPad(); }));
  document.querySelectorAll("#climbscr .actb").forEach(btn => {
    const isJump = btn.id !== "digl" && btn.id !== "digr";
    const fire = btn.id === "digl" ? () => ARC.pressDig(-1) : btn.id === "digr" ? () => ARC.pressDig(1) : () => ARC.pressJump();
    // every finger counts: a 2nd touch on JUMP must fire even if the first is still held (lets you let go of a rope mid-swing)
    on(btn, "pointerdown", e => { e.preventDefault(); audio(); cap(btn, e); btn.classList.add("on"); if (isJump) setJump("p" + e.pointerId, true); if (ARC && !ARC.S.paused) fire(); });
    ["pointerup", "pointercancel", "lostpointercapture"].forEach(ev => on(btn, ev, e => { if (isJump) setJump("p" + (e.pointerId != null ? e.pointerId : ""), false); if (![...jumpSrc].some(k => k[0] === "p")) btn.classList.remove("on"); }));
  });
  on(document.getElementById("arcpause"), "click", () => arcPause(true));
  const scr = document.getElementById("climbscr");
  on(scr, "pointerdown", e => { if (e.pointerType === "touch" && !scr.classList.contains("touch")) { scr.classList.add("touch"); arcFit(); } });
  ["touchstart", "touchmove"].forEach(ev => on(scr, ev, e => { if (!e.target.closest("button")) e.preventDefault(); }, { passive: false }));
  on(window, "resize", () => { clearTimeout(arcFit.t); arcFit.t = setTimeout(arcFit, 60); });
  ARCK = L;
}

/* ================= effects ================= */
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

/* ================= Round 11: the Rowboat Duel =================
   A sword fight in Pete's rowboat, powered by the facts Rex hasn't mastered yet (the Mixed pool; when every fact is
   mastered it drills a mixed review of all of them). How fast Rex answers decides the move (DUEL.* below, easy to tune):
     wrong, or no answer in 3 s -> Pete strikes, Rex steps back 1     2-3 s -> swords clash, nobody moves
     1-2 s -> Rex strikes, Pete steps back 1                           under 1 s -> spin move, Pete steps back 1
     3 right in a row in under 5 s total -> flip, Pete steps back 1 (replaces that 3rd answer's move)
   Rex starts nearer his end: 3 steps back and he goes over the side (a life; out of lives = a math minute, then the duel
   starts over), 5 steps forward and Pete tumbles into the lagoon. Answers are graded like a math minute (2 s or less =
   a mastery step, 3 explode a fact); a timeout leaves the fact's color alone and slips it back into the bag. */
const DUEL = { SPIN_SECS: 1, STRIKE_SECS: 2, CLASH_SECS: 3, FLIP_RUN: 3, FLIP_SECS: 5, BACK_LOSE: 3, FWD_WIN: 5 };
const DUEL_W = 224, DUEL_H = 96, DUEL_DECK = 66;
const duelX = p => 48 + (p + DUEL.BACK_LOSE) * 16;   // middle of the fight at spot p (-3 .. +5)
function duelMoveFor(secs, ok, run) {   // pure: which move an answer makes (run = this answer's time plus the right answers just before it)
  if (!ok) return "pete";
  if (run.length >= DUEL.FLIP_RUN && run.slice(-DUEL.FLIP_RUN).reduce((a, b) => a + b, 0) < DUEL.FLIP_SECS) return "flip";
  return secs < DUEL.SPIN_SECS ? "spin" : secs < DUEL.STRIKE_SECS ? "rex" : secs < DUEL.CLASH_SECS ? "clash" : "pete";
}
const DUEL_STEP = { pete: -1, timeout: -1, clash: 0, rex: 1, spin: 1, flip: 1 };
const DUEL_LABEL = { pete: "PETE STRIKES!", timeout: "TOO SLOW!", clash: "CLACK!", rex: "STRIKE!", spin: "SPIN MOVE!", flip: "FLIP!" };
function duelScreen() {
  const J = Progress.J;
  if (!(J.lives > 0)) { J.phase = "math"; Progress.save(); return mapScreen(); }   // never start the duel at 0 lives: its math minute comes first
  arcCleanup(); overlay(null); cine(null); clearTimeout(loseScreen.t); syncFromJourney();
  hold("menu", false); hold("pause", false); hold("fx", false); G.R = null; G.cur = null; G.busy = true;
  document.body.classList.add("duel");
  let cv = document.getElementById("duelcv");
  if (!cv) { cv = document.createElement("canvas"); cv.id = "duelcv"; cv.width = DUEL_W; cv.height = DUEL_H; cv.setAttribute("aria-label", "Rex and Pirate Pete sword-fight in the rowboat"); $("#stage").insertBefore(cv, $("#plaque")); }
  const b = ArcadeKit.pixelFont(cv.getContext("2d")); b.imageSmoothingEnabled = false;
  G.D = { p: 0, from: 0, run: [], anim: null, phase: "intro", f: 0, b, cv, lives: J.lives, drip: 0,
    stats: { answers: 0, right: 0, quick: 0, conquered: 0, spins: 0, flips: 0, strikes: 0, clashes: 0, hits: 0, timeouts: 0, splashes: 0 } };
  renderEq(); renderConq(); duelHeader(); setMsg("Fast answers are Rex's sword! Under 2 seconds pushes Pete back.", "good");
  duelAnim("intro", 110, () => { G.D.phase = "fight"; duelNext(); });
  cancelAnimationFrame(duelScreen.raf);
  const loop = () => { if (!G.D) return; if (!G.D.manual) duelStep(); duelDraw(); duelScreen.raf = requestAnimationFrame(loop); };
  duelScreen.raf = requestAnimationFrame(loop);
}
function duelStop() {
  cancelAnimationFrame(duelScreen.raf); G.D = null; G.busy = false; document.body.classList.remove("duel");
  const cv = document.getElementById("duelcv"); if (cv) cv.remove();
}
function duelHeader() {
  const D = G.D; if (!D) return;
  $("#h-lvname").textContent = "Pirate Island · Landmark " + E.END_STOP + " · Rowboat Duel";
  $("#h-level").textContent = "Mixed · ♥ " + Progress.J.lives;
  renderPts(); duelTimer();
}
function duelTimer() {
  const el = $("#h-time"), c = G.cur, D = G.D; if (!D) return;
  const left = c && !c.fixed ? Math.max(0, DUEL.CLASH_SECS - (gnow() - c.t0) / 1000) : DUEL.CLASH_SECS;
  el.querySelector(".tv").textContent = String(Math.ceil(left));
  el.style.setProperty("--p", (left / DUEL.CLASH_SECS).toFixed(4));
  el.classList.toggle("warn", left <= 2 && left > 1); el.classList.toggle("danger", left <= 1); el.classList.toggle("paused", holds.has("pause"));
  el.setAttribute("aria-label", Math.ceil(left) + " seconds to strike");
}
function duelAnim(kind, dur, done) { G.D.anim = { kind, t: 0, dur, done }; }
function duelStep() {   // one 60 fps frame: animations and their follow-ups
  const D = G.D; if (!D || holds.has("pause")) return;
  D.f++; if (D.drip > 0) D.drip--;
  const a = D.anim; if (!a) return;
  a.t++;
  if (a.kind === "lose" && a.t === 40) SFX.splash();
  if (a.kind === "win" && a.t === 40) SFX.splash();
  if (a.t >= a.dur) { D.anim = null; if (a.done) a.done(); }
}
function duelNext() {   // the next fact (unmastered ones first; a mixed review once all are mastered)
  const D = G.D; if (!D) return;
  const f = E.pick(G.st, G.pool, G.rng, G.poolKey);
  G.cur = { f, pos: f.pos, t0: gnow(), entry: "", graded: false, wrongs: 0, step: f.review ? 0 : (G.st.m[f.id] || 0), fixed: null, review: !!f.review };
  G.busy = false; renderEq(); duelTimer();
}
function duelSubmit() {
  const c = G.cur, D = G.D; if (!c || !D || D.phase !== "fight" || G.busy || G.overlay || c.entry === "") return;
  const v = +c.entry, secs = (gnow() - c.t0) / 1000, ok = E.check(c.f, c.pos, v);
  G.lastSecs = secs; D.stats.answers++;
  const g = E.grade(G.st, c.f.id, ok, secs, G.rng); c.graded = true; c.result = g; Progress.save();
  if (ok) { D.run.push(secs); D.stats.right++; if (g.kind === "quick") D.stats.quick++; } else D.run = [];
  const move = duelMoveFor(secs, ok, D.run); if (move === "flip") D.run = [];
  c.fixed = ok ? c.entry : String(E.answerOf(c.f, c.pos)); c.entry = "";
  if (!g.review && (g.kind === "quick" || g.kind === "slow" || g.kind === "wrong")) c.step = Math.min(2, g.step);
  renderEq(); flashPlaque(!ok ? "no" : g.kind === "quick" && !g.review ? (g.exploded || g.step >= 2 ? "up2" : "up1") : "ok");
  const t = secs.toFixed(1) + " s";
  setMsg(!ok ? "✗ The answer is " + E.answerOf(c.f, c.pos) + ". Pete strikes!" : move === "flip" ? "🤸 Flip! 3 in a row, fast! Pete steps back. (" + t + ")" : move === "spin" ? "🌀 Spin move! " + t + " · Pete steps back." :
    move === "rex" ? "⚔️ Strike! " + t + " · Pete steps back." : move === "clash" ? "🛡️ Clash! " + t + " · under 2 s pushes Pete back." : "Too slow (" + t + ") · Pete strikes!", ok && move !== "pete" && move !== "clash" ? "quick" : ok ? "good" : "bad");
  if (ok) SFX.quick(D.run.length || 1); else { SFX.buzz(); haptic([30, 40, 30]); }
  if (g.exploded) { D.stats.conquered++; SFX.boom(); renderConq(); explode(() => {}); Progress.earn(E.PTS.EXPLODE, null, "#plaque", "explode"); }
  const mp = E.duelPoints(move); if (mp) Progress.earn(mp, null, "#duelcv", DUEL_LABEL[move].replace("!", "").toLowerCase());
  duelMove(move);
}
function duelTimeout() {   // no answer in 3 s: Pete strikes; the fact keeps its color and goes back into the bag
  const c = G.cur, D = G.D; if (!c || !D) return;
  D.stats.answers++; D.stats.timeouts++; D.run = [];
  if (!c.review && G.st.bag) G.st.bag.splice(Math.floor(G.rng() * (G.st.bag.length + 1)), 0, c.f.id);
  c.fixed = String(E.answerOf(c.f, c.pos)); c.entry = ""; renderEq(); flashPlaque("no"); SFX.buzz();
  setMsg("⏰ Too slow! The answer is " + E.answerOf(c.f, c.pos) + ". Pete strikes!", "bad");
  duelMove("timeout");
}
function duelMove(move) {
  const D = G.D; G.busy = true;
  D.from = D.p; D.p += DUEL_STEP[move];
  const k = { flip: "flips", spin: "spins", rex: "strikes", clash: "clashes", pete: "hits", timeout: "hits" }[move]; D.stats[k]++;
  duelAnim(move, move === "flip" ? 64 : move === "spin" ? 54 : 44, () => {
    if (D.p >= DUEL.FWD_WIN) return duelWin();
    if (D.p <= -DUEL.BACK_LOSE) return duelLose();
    duelNext();
  });
  duelTimer();
}
function duelLose() {   // Rex goes over the side with a big splash; Pete laughs; Rex climbs back in dripping and loses a life
  const D = G.D; D.phase = "lose"; D.stats.splashes++; G.cur = null; renderEq();
  setMsg("Splash! Rex went over the side.", "bad");
  duelAnim("lose", 230, () => {
    const J = Progress.J; E.arcadeLoseLife(J); Progress.save(); duelHeader();
    if (J.phase === "math") return duelOut();
    D.p = 0; D.from = 0; D.run = []; D.drip = 240; D.phase = "restart";
    setMsg("Rex climbed back in, dripping wet. " + J.lives + " " + (J.lives === 1 ? "life" : "lives") + " left. Swords up!", "good");
    duelAnim("restart", 80, () => { D.phase = "fight"; duelNext(); });
  });
}
function duelOut() {   // out of lives: a math minute earns more, then the duel starts over
  duelStop(); hold("menu", true); SFX.lose();
  overlay('<div class="rexav"></div><div class="kick">Rowboat Duel · Landmark ' + E.END_STOP + '</div><h1>Out of lives!</h1><p>Pete won this time. A math minute earns more lives, then the duel starts over.</p>' +
    '<div class="btnrow"><button class="big primary" data-act="stop">Math round ▶</button><button class="big secondary" data-act="map">Map</button></div>', "duelout");
}
function duelWin() {   // Pete tumbles into the lagoon; Rex rows home with the ruby treasure
  const D = G.D; D.phase = "win"; G.cur = null; renderEq(); SFX.win(); setMsg("Splash! Pete tumbled into the lagoon!", "quick");
  Progress.earn(E.PTS.DUEL_WIN, "duel", "#duelcv", "Pete's in the drink!");
  duelAnim("win", 320, () => {
    D.phase = "done"; hold("menu", true); confetti(innerWidth / 2, innerHeight / 3, 60);
    { const J = Progress.J; if (J.stop === E.END_STOP && !J.done) E.nextJourney(J); Progress.save(); Progress.sync(); }   // Pete is beaten: save it (and the scoreboard) now, not only after the ending
    const s = D.stats;
    overlay('<div class="rexav"></div><div class="kick">Pirate Island · Landmark ' + E.END_STOP + "</div><h1>Rowboat Duel won!</h1>" +
      "<p>Pete tumbled into the lagoon with a splash, and Rex rows home with the ruby treasure!</p>" +
      '<div class="stats"><span><b>' + s.right + "/" + s.answers + "</b>right</span><span><b>" + s.quick + "</b>quick</span><span><b>" + s.conquered + "</b>💥 conquered</span><span><b>" + (s.spins + s.flips) + "</b>spins + flips</span></div>" +
      '<div class="conq">Facts conquered <b>' + E.conquered(G.st, G.pool) + "</b>/" + G.pool.length + "</div>" +
      (Progress.noPoints ? "" : '<div class="ptsum"><span class="ptot">Total <b class="ptsv">' + fmtPts(Progress.points) + "</b> points</span></div>") +
      '<div class="btnrow"><button class="big primary" data-act="duel-home">Row home ▶</button></div>', "duelwin");
  });
}
function duelPause() {
  if (!G.D || G.overlay) return;
  hold("pause", true); duelTimer();
  overlay('<h1>Paused</h1><p>The duel is on hold.</p><div class="btnrow"><button class="big primary" data-act="duel-resume">Resume</button><button class="big secondary" data-act="map">Quit to map</button></div>', "pause");
}
// ---- drawing (224 x 96 pixels, scaled up crisp) ----
function duelBubble(b, x, y, text) {
  b.font = ArcadeKit.fontS; const lines = String(text).split("\n"), hh = 4 + 8 * lines.length, w = Math.ceil(Math.max(...lines.map(l => b.measureText(l).width))) + 8;
  const bx = Math.max(2, Math.min(DUEL_W - w - 2, Math.round(x - w / 2))), by = Math.max(2, Math.round(y - hh));
  b.fillStyle = "#fff"; b.fillRect(bx, by, w, hh); b.fillStyle = "#000"; b.fillRect(bx, by, w, 1); b.fillRect(bx, by + hh - 1, w, 1); b.fillRect(bx, by, 1, hh); b.fillRect(bx + w - 1, by, 1, hh);
  lines.forEach((l, i) => b.fillText(l, bx + 4, by + 9 + 8 * i));
}
function duelLabel(b, text, y, col) {
  b.font = ArcadeKit.font; const w = b.measureText(text).width, x = Math.round((DUEL_W - w) / 2);
  b.fillStyle = "#000"; b.fillText(text, x + 1, y + 1); b.fillStyle = col; b.fillText(text, x, y);
}
function duelSword(b, x, y, dir, pose) {   // a wooden practice sword held at (x, y); dir 1 = facing right
  const R = (dx, dy, w, h, c) => { b.fillStyle = c; b.fillRect(dir > 0 ? x + dx : x - dx - w + 1, y + dy, w, h); };
  if (pose === "out") { R(0, 0, 3, 2, "#5a3b20"); R(3, 0, 10, 2, "#d9b27a"); R(3, 0, 10, 1, "#f0d29a"); }
  else if (pose === "low") { R(0, 0, 2, 3, "#5a3b20"); for (let k = 0; k < 8; k++) R(2 + k, 2 + (k >> 1), 1, 2, "#d9b27a"); }
  else { R(0, -1, 2, 3, "#5a3b20"); R(-1, 1, 4, 1, "#5a3b20"); for (let k = 0; k < 10; k++) R(1 + (k >> 2), -2 - k, 2, 1, k & 1 ? "#d9b27a" : "#f0d29a"); }
}
function duelSplash(b, x, t) {
  b.fillStyle = "#e8fbff"; for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + (i - 3) * 0.42, d = t * 0.9; b.fillRect(Math.round(x + Math.cos(a) * d), Math.round(70 + Math.sin(a) * d + t * t * 0.03), 2, 2); }
  for (let i = 0; i < 2; i++) { const r = (t * 0.6 + i * 6) % 20; b.fillRect(Math.round(x - r), 72, 2, 1); b.fillRect(Math.round(x + r), 72, 2, 1); }
}
function duelDraw() {
  const D = G.D; if (!D) return;
  const b = D.b, f = D.f, a = D.anim, S = ArcadeKit.SPR, spr = ArcadeKit.spr, at = a ? a.t / a.dur : 1;
  // the lagoon: sky, Skull Rock and mangroves behind, bright water
  const sky = ["#8fdcf4", "#a2e2f4", "#b6e8f2", "#c8eef0"]; sky.forEach((c, i) => { b.fillStyle = c; b.fillRect(0, i * 10, DUEL_W, 10); });
  b.fillStyle = "#c8eef0"; b.fillRect(0, 40, DUEL_W, 14);
  b.fillStyle = "#3f9b4a"; for (let x = 0; x < DUEL_W; x += 2) { const h = 6 + Math.round(3 * Math.sin(x / 17) + 2 * Math.sin(x / 6)); b.fillRect(x, 54 - h, 2, h); }
  const rx = 150; b.fillStyle = "#a9a598"; b.fillRect(rx, 26, 40, 28); b.fillRect(rx + 4, 22, 32, 5); b.fillStyle = "#c9c5b8"; b.fillRect(rx + 1, 27, 3, 26);
  b.fillStyle = "#4f4b44"; b.fillRect(rx + 8, 30, 8, 7); b.fillRect(rx + 24, 30, 8, 7); b.fillRect(rx + 18, 39, 5, 4); for (let k = 0; k < 5; k++) b.fillRect(rx + 11 + k * 4, 46, 2, 3);
  for (const tx of [14, 52, 96, 206]) { b.fillStyle = "#1f7a34"; b.fillRect(tx - 9, 34, 20, 8); b.fillStyle = "#2f9e44"; b.fillRect(tx - 6, 31, 14, 4); b.fillRect(tx - 11, 38, 24, 4); b.fillStyle = "#6b4a2a"; for (let k = -6; k <= 6; k += 3) b.fillRect(tx + k, 42, 1, 12); }
  b.fillStyle = "#1cb5bf"; b.fillRect(0, 54, DUEL_W, DUEL_H - 54); b.fillStyle = "#19a8b3"; for (let y = 60; y < DUEL_H; y += 8) b.fillRect(0, y, DUEL_W, 3);
  b.fillStyle = "#6fe0e2"; for (let y = 58; y < DUEL_H; y += 8) for (let x = ((f >> 2) + y * 7) % 28 - 28; x < DUEL_W; x += 28) b.fillRect(x, y, 6, 1);
  // the boat (rows away to the left in the win scene)
  const win = D.phase === "win" || D.phase === "done", winT = win ? (a && a.kind === "win" ? a.t : 320) : 0, row = win && a && a.kind === "win" ? Math.max(0, a.t - 170) : win ? 150 : 0, bx = -Math.round(row * 0.5);
  const boat = (x, y, w, h, c) => { b.fillStyle = c; b.fillRect(x + bx, y, w, h); };
  boat(34, DUEL_DECK, 162, 8, "#8a5426"); boat(30, DUEL_DECK - 1, 170, 2, "#a8703a"); boat(38, DUEL_DECK + 8, 154, 2, "#4a2a10"); boat(36, DUEL_DECK + 10, 158, 1, "#e8fbff");
  boat(112, DUEL_DECK, 4, 3, "#5a3b20");   // the bench
  // the ruby chest at Pete's end of the boat
  const chX = winT > 170 ? 104 : 190; boat(chX, DUEL_DECK - 6, 10, 6, "#7a3b12"); boat(chX, DUEL_DECK - 6, 10, 1, "#f3c65a"); boat(chX + 4, DUEL_DECK - 4, 2, 2, "#f3c65a"); boat(chX + 1, DUEL_DECK - 7, 2, 1, "#ff4d6d"); boat(chX + 6, DUEL_DECK - 7, 2, 1, "#ff4d6d");
  // where the two fighters are this frame
  const ease = u => u < 0 ? 0 : u > 1 ? 1 : u * u * (3 - 2 * u);
  let cx = duelX(D.p), rexDx = 0, peteDx = 0, rexY = DUEL_DECK, rexSpr = S.stand, rexFlip = false, rexSw = "up", peteSw = "up", peteShow = true, rexShow = true, peteY = DUEL_DECK, label = null, labelCol = "#ffd23f";
  if (a && DUEL_STEP[a.kind] !== undefined) {
    const hit = a.kind === "flip" ? 0.7 : 0.45, u = ease((at - hit) / (1 - hit));
    cx = duelX(D.from) + (duelX(D.p) - duelX(D.from)) * u; label = DUEL_LABEL[a.kind];
    if (a.kind === "rex") { rexDx = at < hit ? 4 * Math.sin(Math.PI * at / hit) : 0; rexSw = at < hit + 0.2 ? "out" : "up"; peteSw = at > hit * 0.8 && at < hit + 0.3 ? "low" : "up"; }
    else if (a.kind === "spin") { rexFlip = at < hit && ((a.t >> 2) & 1) === 1; rexSw = at < hit ? ((a.t >> 2) & 1 ? "low" : "out") : "up"; peteSw = at > hit ? "low" : "up";
      if (at < hit) { b.fillStyle = "#fff6a8"; for (let k = 0; k < 6; k++) { const an = a.t / 3 + k * Math.PI / 3; b.fillRect(Math.round(cx - 9 + Math.cos(an) * 10), Math.round(DUEL_DECK - 9 + Math.sin(an) * 4), 2, 1); } } }
    else if (a.kind === "flip") { const v = Math.min(1, at / hit); rexY = DUEL_DECK - Math.round(Math.sin(Math.PI * v) * 22); rexSpr = at < hit ? S.jump : S.stand; rexFlip = at < hit && ((a.t >> 3) & 1) === 1; rexSw = at < hit ? "out" : "up"; peteSw = at > hit ? "low" : "up"; labelCol = "#9ff07a"; }
    else if (a.kind === "clash") { rexSw = "out"; peteSw = "out"; rexDx = 2; peteDx = -2; labelCol = "#fff"; if (at > 0.2 && at < 0.8) spr(b, S.star, Math.round(cx) - 2, DUEL_DECK - 13, false); }
    else { peteDx = at < hit ? -4 * Math.sin(Math.PI * at / hit) : 0; peteSw = at < hit + 0.2 ? "out" : "up"; rexSw = at > hit * 0.8 && at < hit + 0.3 ? "low" : "up"; labelCol = "#ff8a6a"; }
  }
  let rexX = cx - 9 + rexDx, peteX = cx + 9 + peteDx;
  if (a && a.kind === "lose") {   // over the side: up, over the end and into the water; Pete laughs; Rex climbs back
    const t = a.t; rexX = duelX(-DUEL.BACK_LOSE) - 9; peteX = duelX(-DUEL.BACK_LOSE) + 9;
    if (t < 40) { rexX -= t * 0.7; rexY = DUEL_DECK - Math.round(Math.sin(Math.PI * t / 50) * 16) + Math.max(0, t - 25) * 0.6; rexSpr = S.jump; rexFlip = (t >> 3) & 1; rexSw = "low"; }
    else if (t < 170) { rexShow = false; duelSplash(b, rexX - 28, t - 40); if (t > 100) { b.fillStyle = "#f1c27d"; b.fillRect(Math.round(rexX) - 32, 72, 8, 3); spr(b, S.hat, Math.round(rexX) - 35, 69, false); } }
    else { const u = (t - 170) / 60; rexX = rexX - 28 + 28 * u; rexY = 76 - Math.round(10 * u); rexSpr = S.climb; D.drip = 240; }
    if (t > 50 && t < 170) duelBubble(b, peteX + 4, DUEL_DECK - 24, "HA, HA! BETTER\nLUCK NEXT TIME!");
    peteSw = t < 40 ? "out" : "up";
  }
  if (win) {   // Pete over the side, the parrot flaps off, Rex rows home with the chest
    const t = a && a.kind === "win" ? a.t : 320; peteX = duelX(DUEL.FWD_WIN) + 9; rexX = duelX(DUEL.FWD_WIN) - 9;
    if (t < 40) { peteX += t * 0.8; peteY = DUEL_DECK - Math.round(Math.sin(Math.PI * t / 50) * 14) + Math.max(0, t - 25) * 0.6; rexSw = "out"; }
    else { peteShow = false; if (t < 120) duelSplash(b, peteX + 32, t - 40);
      const px = Math.min(DUEL_W - 12, peteX + 32), bob = (f >> 4) & 1; b.fillStyle = "#f1c27d"; b.fillRect(px - 3, 70 + bob, 7, 4); spr(b, S.cap.slice(0, 3), px - 7, 66 + bob, true);
      if (t > 60 && t < 170) duelBubble(b, px - 30, 42, "BLAST! YE WIN THIS\nTIME, REX RANGER!"); }
    if (t > 30) { const k = t - 30; spr(b, (f >> 2) & 1 ? S.parrot : S.parrot2, Math.round(peteX + 10 + k * 0.5), Math.round(44 - k * 0.35), true); }
    if (t > 170) { rexX = 96 + bx; rexSpr = S.stand; rexSw = "none"; const o = (f >> 4) & 1; b.fillStyle = "#d8b27a"; b.fillRect(Math.round(rexX) + 6 + o * 2, DUEL_DECK - 6, 1, 14); b.fillRect(Math.round(rexX) - 7 - o * 2, DUEL_DECK - 6, 1, 14); }
    if (t > 185 && t < 300) duelBubble(b, rexX + 10, DUEL_DECK - 22, "I GOT THE RUBY\nTREASURE!");
  }
  // draw Pete (faces left) and Rex (faces right), with their wooden swords
  if (peteShow) { spr(b, S.cap, Math.round(peteX) - 7, Math.round(peteY) - 19, true); if (!win) spr(b, (f >> 3) & 1 ? S.parrot : S.parrot2, Math.round(peteX) + 1, Math.round(peteY) - 23, true);
    duelSword(b, Math.round(peteX) - 6, Math.round(peteY) - 9, -1, peteSw); }
  if (rexShow) { ArcadeKit.paintRex(b, rexSpr, Math.round(rexX) - 5, Math.round(rexY) - 16, rexFlip); if (rexSw !== "none") duelSword(b, Math.round(rexX) + 5, Math.round(rexY) - 9, 1, rexSw);
    if (D.drip > 0 && (f & 3) === 0) { b.fillStyle = "#bfe6ff"; b.fillRect(Math.round(rexX) - 4 + ((f >> 2) % 9), Math.round(rexY) - 6 + ((f >> 1) % 6), 1, 2); } }
  // intro, restart and move labels
  if (a && a.kind === "intro") { if (a.t < 70) duelBubble(b, peteX, DUEL_DECK - 24, "AVAST! YE'LL NEVER\nGET ME RUBIES!"); else duelLabel(b, "SWORDS UP!", 24, "#ffd23f"); }
  if (a && a.kind === "restart") duelLabel(b, "SWORDS UP!", 24, "#ffd23f");
  if (label && at < 0.85) duelLabel(b, label, 22, labelCol);
  // HUD: lives, and the boat track (3 back = splash, 5 forward = Pete's splash)
  b.fillStyle = "rgba(0,0,0,.35)"; b.fillRect(0, 0, DUEL_W, 10);
  const lives = Progress.J.lives; for (let i = 0; i < Math.min(lives, 8); i++) spr(b, S.heart, 3 + i * 9, 2, false);
  if (lives > 8) { b.font = ArcadeKit.fontS; b.fillStyle = "#fff"; b.fillText("+" + (lives - 8), 76, 8); }
  for (let s = -DUEL.BACK_LOSE; s <= DUEL.FWD_WIN; s++) { const x = 140 + (s + DUEL.BACK_LOSE) * 9; b.fillStyle = s === D.p ? "#ffd23f" : s < 0 ? "#ff8a6a" : s > 0 ? "#9ff07a" : "#ffffff"; b.fillRect(x, 3, s === D.p ? 6 : 4, s === D.p ? 5 : 4); }
}

/* ================= main loop ================= */
setInterval(() => {
  if (G.D) { duelTimer(); const c = G.cur; if (c && !c.fixed && !G.busy && !G.overlay && G.D.phase === "fight" && (gnow() - c.t0) / 1000 >= DUEL.CLASH_SECS) duelTimeout(); return; }
  const R = G.R; if (!R || R.over) { lastClockBeat = null; return; }
  renderTimer();
  syncMathClock();
  if (timeLeft() <= 0 && !G.busy) endRound(false, "time");
}, 100);
document.addEventListener("visibilitychange", () => { if (document.hidden && ARC) arcPause(true); if (document.hidden) { hold("hidden", true); if (G.R && !G.R.over && !G.overlay) pauseMenu(); if (G.D && !G.overlay) duelPause(); } else hold("hidden", false); });
window.addEventListener("resize", () => { clearTimeout(fitEq.t); fitEq.t = setTimeout(() => { fitEq(); syncScene(); if (G.screen === "map" && !G.overlay) { const w = innerWidth >= innerHeight; if (w !== G.mapWide) mapScreen(); } }, 80); });

/* ================= input ================= */
function press(el) { if (!el) return; el.classList.add("pressed"); setTimeout(() => el.classList.remove("pressed"), 90); }
function keyAct(k) { if (k === "back") backspace(); else if (k === "enter") submit(); else typeDigit(+k); }
// keypad on pointerdown for speed (every tenth of a second counts toward the 2-second goal)
document.addEventListener("pointerdown", e => {
  const k = e.target.closest(".key"); if (!k) return;
  e.preventDefault(); audio(); press(k); keyAct(k.dataset.key);
});
document.addEventListener("click", e => {
  const t = e.target.closest("[data-act], [data-tpop], [data-tpstop], [data-tplevel], #btn-pause"); if (!t) return;
  audio();
  if (t.id === "btn-pause") return G.D ? duelPause() : pauseMenu();
  if (t.dataset.tpop) { G.tp.op = +t.dataset.tpop; G.tpConfirm = false; return teacherPanel(); }
  if (t.dataset.tpstop) { G.tp.stop = +t.dataset.tpstop; G.tpConfirm = false; return teacherPanel(); }
  if (t.dataset.tplevel) { G.tp.level = +t.dataset.tplevel; G.tpConfirm = false; return teacherPanel(); }
  const a = t.dataset.act, J = Progress.cur && Progress.J;
  if (a === "guest") { titleStarted = true; return startGame(); }
  if (a === "signin") { titleStarted = true; if (FFCloud.down) { FFCloud.init().catch(() => {}); return titleScreen(); } return accountScreen("in"); }
  if (a === "ac-in" || a === "ac-up") return accountScreen(a.slice(3));
  if (a === "ac-close") { overlay(null); return; }
  if (a === "play-acct") { titleStarted = true; return afterSignIn(); }
  if (a === "signout") return signOut();
  if (a === "board") { const fromTP = G.overlay === "teacher"; if (fromTP) overlay(null); return showBoard().then(() => { if (fromTP) teacherPanel(); }); }   // from teacher tools: hide the panel, bring it back after
  if (a === "tveil") return titleStart();
  if (a === "tmute") { settings.sound = !settings.sound; lset(LK.settings, settings); if (!settings.sound) { Voice.stop(); BGM.stop(150); } else audio(); $$(".tmute").forEach(x => { x.textContent = settings.sound ? "🔊" : "🔇"; }); if (settings.sound && ARC && !ARC.S.paused && !ARC.S.ended) BGM.resume(); return; }
  if (a === "intro-replay") return replayIntro();
  if (a === "intro-skip") { if (INTRO) INTRO.finish(); return; }
  if (a === "ending-replay") { titleStarted = true; overlay(null); G.tp = null; if (!Progress.cur) Progress.loginGuest(); return introScreen("ending"); }
  if (a === "title") { duelStop(); overlay(null); hold("pause", false); arcCleanup(); ARCT = null; G.R = null; G.cur = null; Voice.stop(); return titleScreen(); }
  if (a === "map") { clearTimeout(loseScreen.t); arcCleanup(); return mapScreen(); }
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
    if (stop) { const built = arcLevel(stop, level); return arcScreen(built.engine, built.layout, true); }
    return arcScreen(t.dataset.eng, t.dataset.key, true);
  }
  if (a === "arctest-close") { overlay(null); return; }
  if (a === "arctest-map") { overlay(null); arcCleanup(); ARCT = null; if (!Progress.cur) Progress.loginGuest(); return mapScreen(); }
  if (a === "arc-map") { arcCleanup(); return mapScreen(); }
  if (a === "arc-next") { overlay(null); const from = +t.dataset.from; if (boardOn()) return showBoard({ cue: "Landmark cleared!" }).then(() => afterBeat(from)); return afterBeat(from); }
  if (a === "resume") return resume();
  if (a === "quit") { hold("pause", false); G.R.over = true; return roundStartCard(); }
  if (a === "sound") { settings.sound = !settings.sound; lset(LK.settings, settings); t.classList.toggle("on", settings.sound); t.textContent = settings.sound ? "On" : "Off"; if (!settings.sound) BGM.stop(150); else if (ARC && !ARC.S.paused && !ARC.S.ended) BGM.resume(); SFX.step(); return; }
  if (a === "teacher") { G.tp = null; G.tpConfirm = false; return teacherPanel(); }
  if (a === "tp-close") { overlay(null); return; }
  if (a === "tp-arcade" && G.tp && G.tp.stop === E.END_STOP) { Object.assign(J, { op: 0, stop: E.END_STOP, level: 1, phase: "math", lives: 3, carry: 0, lastCarry: 0, done: false, tp: 1 }); J.phase = "arcade"; Progress.save(); G.tp = null; overlay(null); return duelScreen(); }
  if (a === "tp-arcade") { Object.assign(J, { op: 0, stop: G.tp.stop, level: G.tp.level || 1, phase: "arcade", lives: 3, carry: 0, lastCarry: 0, done: false, tp: 1 }); Progress.save(); G.tp = null; overlay(null); return arcadeScreen(); }
  if (a === "tp-jump") { Object.assign(J, { op: 0, stop: G.tp.stop, level: G.tp.level || 1, phase: "math", lives: 0, carry: 0, lastCarry: 0, done: false, tp: 1 }); Progress.save(); G.tp = null; return mapScreen(); }
  if (a === "tp-explode") { const op = E.opAtStop(G.tp.stop), st = Progress.opState(op); E.poolFor(op, G.tp.stop).forEach(f => { st.done[f.id] = 1; delete st.m[f.id]; delete st.w[f.id]; }); Progress.save(); toast("All facts at that stop exploded (review mode)"); return; }
  if (a === "tp-reset") { if (!G.tpConfirm) { G.tpConfirm = true; return teacherPanel(); } G.tpConfirm = false; G.tp = null; Progress.resetAll(); toast("Progress erased"); return mapScreen(); }
});
document.addEventListener("keydown", e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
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
  if (e.key === "Escape" || e.key === "p") { e.preventDefault(); if (G.D) duelPause(); else pauseMenu(); }
});
// iOS: block pinch / double-tap zoom gestures (copied)
document.addEventListener("gesturestart", e => e.preventDefault());
document.addEventListener("dblclick", e => e.preventDefault(), { passive: false });

/* ================= debug hook for tests ================= */
window.__FF = {
  E, G, Progress, settings, holds, hold, gnow, timeLeft,
  setAnim(v) { ANIM = v; }, setRng(fn) { G.rng = fn; },
  advance(ms) { skew += ms; },               // jump the clock forward (timer tests)
  cur() { const c = G.cur; return c && { id: c.f.id, op: c.f.op, x: c.f.x, y: c.f.y, z: c.f.z, pos: c.pos, step: c.step, review: c.review, answer: E.answerOf(c.f, c.pos), entry: c.entry }; },
  // answer the current problem as if it took `ms` milliseconds (uses the real submit path)
  answer(v, ms) { const c = G.cur; if (!c) return null; c.t0 = gnow() - (ms || 0); c.entry = String(v); submit(); return c.result || null; },
  solve(ms) { const c = G.cur; return c ? this.answer(E.answerOf(c.f, c.pos), ms) : null; },
  wrong(ms) { const c = G.cur; return c ? this.answer(E.answerOf(c.f, c.pos) + 1, ms) : null; },
  get J() { return Progress.J; },
  FFCloud, showBoard, afterSignIn, signOut, accountScreen, boardRows, get SB() { return SB; },
  get points() { return Progress.points; }, get noPoints() { return Progress.noPoints; }, get roundPts() { return G.R && Object.assign({}, G.R.pts); }, ptsPop, renderPts,
  jump(op, stop) { const J = Progress.J; Object.assign(J, { op: 0, stop, level: 1, phase: "math", lives: 0, carry: 0, lastCarry: 0, done: false }); Progress.save(); mapScreen(); },
  get arc() { return ARC; },
  get duel() { const D = G.D; return D && { p: D.p, phase: D.phase, anim: D.anim && D.anim.kind, run: D.run.slice(), stats: Object.assign({}, D.stats), lives: Progress.J.lives }; },
  duelScreen, DUEL, duelMoveFor, duelX,
  duelManual(v) { if (G.D) G.D.manual = v; }, duelStep(n) { for (let i = 0; i < (n || 1); i++) duelStep(); duelDraw(); },
  duelFinish() { let n = 0; while (G.D && G.D.anim && n++ < 2000) duelStep(); if (G.D) duelDraw(); },
  arcTest(eng, key) { if (!Progress.cur) Progress.loginGuest(); const it = ARC_TEST_LIST.find(x => x[0] === eng) || ARC_TEST_LIST[0]; return arcScreen(it[0], key || it[1], true); },
  arcTestMenu, ARCADE_LAYOUTS,
  voice: Voice, bgm: BGM, streakFreq, mathClockBeat, get mathClockTicks() { return mathClockTicks; }, arcCleanup, arcPause, get intro() { return INTRO; }, Scenes, sceneStop, syncScene, introScreen, introSeen, titleStart, replayIntro, INTRO_LINES, ENDING_LINES, EPISODES, arcLevel,
  // jump straight into the stop-1 Climb (Harbor Heist) with n lives
  climb(n) { const J = Progress.J; Object.assign(J, { op: 0, stop: ENGINE_AT_STOP.indexOf("climb") + 1, phase: "arcade", lives: n == null ? 3 : n, carry: 0, lastCarry: 0, done: false }); Progress.save(); overlay(null); return arcadeScreen(); },
  afterBeat,
  mapScreen, goStop, startRound, endRound, arcadeLost, arcadeScreen, titleScreen, teacherPanel, guest() { Progress.loginGuest(); },
  reset() { Progress.resetAll(); }
};
titleScreen();
if (FFCloud.enabled()) {
  FFCloud.onChange(() => { if (G.screen === "title" && !G.overlay) titleScreen(); });
  FFCloud.init().catch(() => {});
  const flush = () => { if (Progress.mode === "cloud") Progress.sync(); };
  document.addEventListener("visibilitychange", () => { if (document.hidden) flush(); });
  addEventListener("pagehide", flush);
  addEventListener("online", flush);   // back online: send the saved copy
}
})();
