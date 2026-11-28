(function () {
const $ = s => document.querySelector(s), $$ = s => Array.from(document.querySelectorAll(s));
const E = FFEngine;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const lget = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
const lset = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const LK = { guest: "ff.guest.v2", settings: "ff.settings.v1" };
const settings = Object.assign({ sound: true, haptics: true }, lget(LK.settings, {}));
const ASSETS = { rex: "assets/title-rex.jpg", lose: "assets/lose-rex.jpg" }; // single place so the one-file build inlines each image once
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
const SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.7, 1318.5, 1568, 1760];
const SFX = {
  key() { tone(700, 0, 0.05, "triangle", 0.08); },
  tick(n) { const f = SCALE[Math.min(n || 0, SCALE.length - 1)]; tone(f, 0, 0.13, "triangle", 0.17); tone(f * 2, 0, 0.07, "sine", 0.04); },
  quick(n) { SFX.tick(n); tone(1568, 0.06, 0.12, "sine", 0.06); },
  buzz() { tone(150, 0, 0.3, "sawtooth", 0.16, 85); tone(156, 0, 0.3, "square", 0.07, 90); },
  boom() { noise(0, 0.5, 0.35, 500); noise(0, 0.25, 0.2, 2400); tone(220, 0, 0.45, "sine", 0.25, 50); [1047, 1319, 1568].forEach((f, i) => tone(f, 0.12 + i * 0.06, 0.2, "triangle", 0.09)); },
  win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.32, "triangle", 0.17)); tone(1568, 0.38, 0.45, "sine", 0.07); },
  level() { [523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.12, 0.28, "triangle", 0.17)); tone(1047, 0.72, 0.7, "sine", 0.1); tone(1319, 0.72, 0.7, "sine", 0.07); },
  lose() { [392, 349, 311, 262].forEach((f, i) => tone(f, i * 0.16, 0.26, "square", 0.08)); },
  step() { tone(440, 0, 0.08, "triangle", 0.14); tone(659, 0.06, 0.13, "triangle", 0.14); },
  jump() { tone(330, 0, 0.12, "square", 0.06, 660); },
  bonus() { tone(988, 0, 0.07, "square", 0.05); tone(1319, 0.06, 0.09, "square", 0.05); },
  coin() { tone(1319, 0, 0.06, "square", 0.07); tone(1760, 0.06, 0.16, "square", 0.07); },
  hit() { tone(523, 0, 0.12, "square", 0.08, 262); tone(392, 0.12, 0.12, "square", 0.08, 196); tone(262, 0.24, 0.3, "square", 0.08, 98); },
  throw() { noise(0, 0.12, 0.08, 700); tone(120, 0, 0.12, "sine", 0.12, 70); },
  hop() { tone(520, 0, 0.06, "square", 0.05, 780); },
  splash() { noise(0, 0.35, 0.12, 900); tone(300, 0, 0.25, "sine", 0.08, 90); },
  grab() { tone(392, 0, 0.06, "triangle", 0.1); tone(523, 0.05, 0.08, "triangle", 0.1); },
  dig() { noise(0, 0.1, 0.07, 2200); noise(0.1, 0.1, 0.06, 1800); },
  trap() { tone(660, 0, 0.08, "square", 0.05); tone(440, 0.08, 0.12, "square", 0.05); },
  exit() { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.08, 0.14, "square", 0.05)); },
  bump() { tone(140, 0, 0.06, "square", 0.05); }
};
const canVibrate = typeof navigator !== "undefined" && !!navigator.vibrate;
function haptic(p) { if (settings.haptics && canVibrate) { try { navigator.vibrate(p); } catch (e) {} } }

/* ================= game clock (pausable) ================= */
// Everything timed uses gnow(): it stops while any "hold" is on (pause menu, app hidden, feedback/explosion animations).
let pausedAt = null, pausedTotal = 0, skew = 0; const holds = new Set();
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
                journey: { op, stop, phase, lives, carry, done }, stats: { "add-3": {rounds, wins, losses} }, ts } */
const LocalDB = {
  kind: "local",
  load() { return lget(LK.guest, null); },
  save(rec) { lset(LK.guest, rec); }
};
const Progress = {
  cur: null, mode: "guest", db: LocalDB,
  loginGuest() {
    const r = this.db.load() || { id: "guest", name: "Guest", v: 2, pools: {}, journey: E.newJourney(), stats: {}, ts: 0 };
    r.pools = r.pools || {}; r.stats = r.stats || {}; r.journey = r.journey || E.newJourney(); this.cur = r; this.mode = "guest"; return r;
  },
  get J() { return this.cur.journey; },
  opState(op) { const r = this.cur; if (!r.pools[op]) r.pools[op] = E.newState(op); return r.pools[op]; },
  stopStats(op, stop) { const k = op + "-" + stop; return this.cur.stats[k] || (this.cur.stats[k] = { rounds: 0, wins: 0, losses: 0, arcadeWins: 0 }); },
  save() { if (!this.cur) return; this.cur.ts = Date.now(); this.db.save(this.cur); },
  addTreasure(n) { this.cur.treasure = (this.cur.treasure || 0) + n; this.save(); },
  resetAll() { this.cur = null; try { localStorage.removeItem(LK.guest); } catch (e) {} return this.loginGuest(); }
};

/* ================= state ================= */
const G = { screen: "title", op: "add", stop: 1, pool: null, poolKey: null, st: null, R: null, cur: null, busy: false, rng: Math.random, overlay: null };
const OP_HINT = { add: ["2 + 3 = ?", "? + 5 = 9"], sub: ["9 − 4 = ?", "9 − ? = 4"], mul: ["6 × 7 = ?", "7 × ? = 42"], div: ["42 ÷ 6 = ?", "? ÷ 6 = 7"] };
// Episodes (Joe-approved design): each operation journey is a themed episode of 10 stops + an end treasure.
// 4 arcade engines are reused at every episode's stops in this order.
const ENGINE_AT_STOP = ["climb", "crossing", "runner", "cave", "climb", "crossing", "runner", "crossing", "cave", "climb"];
const ENGINE_INFO = { climb: { name: "Climb", like: "Donkey Kong style", c1: "#2a3f6b", c2: "#070d1c" }, crossing: { name: "Crossing", like: "Frogger style", c1: "#1d6b6b", c2: "#062020" },
  runner: { name: "Runner", like: "Pitfall style", c1: "#5d7a24", c2: "#141c06" }, cave: { name: "Treasure Cave", like: "Lode Runner style", c1: "#7a5a32", c2: "#1c1206" } };
const EPISODES = [
  { op: "add", name: "Pirate Island", stops: ["Harbor Heist", "Harbor Crossing", "Deck Chase", "The Ship's Hold", "Crow's Nest", "Shipwreck", "Skull Island Trail", "Shark Lagoon", "Skull Rock Vault", "Skull Rock Summit"], end: "Chest of Rubies",
    // story cards: shown arcade-style before each arcade stop (story[0] = stop 1 ...), endStory when the episode's treasure is reached
    story: [
      "Captain Cutlass has stolen the map to the Ruby Treasure! Climb the harbor crane and catch him before he gets away!",
      "Too late! Cutlass is rowing out to his ship. Hop across the harbor on rowboats and floating barrels to catch up.",
      "Rex made it aboard! Race across the deck, leaping over rolling cargo and swinging ropes.",
      "Pirate gold is stashed down in the ship's hold. Grab every coin without waking the deckhands!",
      "Cutlass is cornered up in the crow's nest! Climb the rigging, and watch out for those cannonballs!",
      "Cutlass swung away on a rope, and the ship crashed on a reef! Cross the wreck before it sinks.",
      "Pirate boot prints lead into the jungle of Skull Island. Follow the trail and leap the quicksand!",
      "The trail ends at Shark Lagoon. Hop the rocks and logs, and stay clear of those fins!",
      "Deep inside Skull Rock, Cutlass grabs the Ruby Treasure! Snatch the vault's gold before his guards catch you.",
      "Cutlass is trapped on top of Skull Rock with the rubies. One last climb, Rex!"
    ],
    endStory: "With a splash, Cutlass tumbles into the lagoon, and his parrot drops the ruby chest. The Ruby Treasure is Rex's!" },
  { op: "sub", name: "Arctic Expedition" }, { op: "mul", name: "Lost Jungle Temple" }, { op: "div", name: "Savanna Safari" },
  { op: "mixed", name: "Volcano Kingdom", soon: true }   // 5th journey (mixed operations): placeholder tab for now
];
// "episode-stop" -> playable arcade. Pirate Island stops 1-4 have their own levels; 5-10 reuse those levels for now (a bit harder).
const BUILT_ARCADES = {
  "0-1": { engine: "climb", layout: "harborHeist" }, "0-2": { engine: "crossing", layout: "harborCrossing" }, "0-3": { engine: "runner", layout: "deckChase" },
  "0-4": { engine: "cave", layout: "shipsHold" }, "0-5": { engine: "climb", layout: "crowsNest" }, "0-6": { engine: "crossing", layout: "shipwreck" },
  "0-7": { engine: "runner", layout: "skullTrail" }, "0-8": { engine: "crossing", layout: "sharkLagoon" }, "0-9": { engine: "cave", layout: "skullVault" },
  "0-10": { engine: "climb", layout: "skullSummit" }
};
const stopName = (ep, stop) => (EPISODES[ep].stops && EPISODES[ep].stops[stop - 1]) || (ENGINE_INFO[ENGINE_AT_STOP[stop - 1]].name + " " + stop);
const endName = ep => EPISODES[ep].end || "Treasure";
const opName = op => E.OP_NAMES[op];
const formText = stop => stop >= E.FORM_B_FROM ? "Mix: answer after = plus missing first or second number" : "Answer after the equal sign";
function setStop(op, stop) {
  G.op = op; G.stop = stop; G.st = Progress.opState(op); G.pool = E.poolFor(op, stop); G.poolKey = E.poolKey(op, stop);
}
function syncFromJourney() { const J = Progress.J; setStop(E.OP_ORDER[J.op], Math.min(J.stop, E.STOPS)); }

function timeLeft() { const R = G.R; if (!R) return E.ROUND_SECS; if (R.over) return R.leftAtEnd; return Math.max(0, E.ROUND_SECS - (gnow() - R.t0) / 1000); }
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
function renderHeader(drain) {
  const R = G.R;
  $("#h-lvname").textContent = G.st ? EPISODES[Math.max(0, E.OP_ORDER.indexOf(G.op))].name + " · Stop " + G.stop + " · " + stopName(Math.max(0, E.OP_ORDER.indexOf(G.op)), G.stop) : "Fact Families";
  $("#h-level").textContent = G.st ? ({ add: "Add", sub: "Sub", mul: "Mult", div: "Div" })[G.op] + " · Stop " + G.stop : "";
  $("#h-prob").textContent = R ? Math.min(R.solved + 1, E.PROBLEMS_PER_ROUND) + "/" + E.PROBLEMS_PER_ROUND : "";
  const s = R ? R.strength : 100, m = $("#h-meter");
  m.querySelector(".fillbar").style.width = s + "%"; m.querySelector(".fillbar").style.background = meterColor(s);
  m.querySelector(".pct").textContent = s + "%"; m.setAttribute("aria-label", "Strength " + s + " percent");
  if (drain) { m.classList.remove("drain"); void m.offsetWidth; m.classList.add("drain"); }
  renderTimer();
}
function renderPips() {
  const R = G.R, n = E.PROBLEMS_PER_ROUND; let h = "";
  for (let i = 0; i < n; i++) h += '<i class="' + (R && i < R.solved ? "on" : R && i === R.solved ? "now" : "") + '"></i>';
  $("#pips").innerHTML = h;
}
function renderConq() {
  if (!G.pool) return;
  const c = E.conquered(G.st, G.pool);
  $("#conq").innerHTML = "Facts conquered <b>" + c + "</b>/" + G.pool.length;
}
function renderEq() {
  const c = G.cur, eq = $("#eq");
  if (!c) { eq.innerHTML = ""; return; }
  const f = c.f, nums = [f.x, f.y, f.z];
  const part = i => i === c.pos ? '<span class="blank' + (c.entry === "" ? " empty" : "") + (c.fixed ? " fixed" : "") + '" data-pos="' + i + '">' + esc(c.fixed ? c.fixed : c.entry) + "</span>" : '<span class="n">' + nums[i] + "</span>";
  eq.className = "m" + c.step;
  eq.innerHTML = part(0) + '<span class="op">' + E.OPS[f.op] + "</span>" + part(1) + '<span class="op">=</span>' + part(2);
  $("#tag").innerHTML = c.step === 1 ? "<b>●</b> 1 of 3" : c.step === 2 ? "<b style='color:var(--f2)'>●●</b> 2 of 3" : "";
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
function flashPlaque(cls) { const p = $("#plaque"); p.classList.remove("ok", "no"); void p.offsetWidth; p.classList.add(cls); clearTimeout(flashPlaque.t); flashPlaque.t = setTimeout(() => p.classList.remove(cls), 450); }
function toast(msg) { const t = document.createElement("div"); t.className = "toast"; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 1800); }

/* ================= overlays + full screens ================= */
function overlay(html, type) {
  const root = $("#overlay-root");
  if (!html) { root.innerHTML = ""; G.overlay = null; return; }
  root.innerHTML = '<div class="overlay"><div class="card">' + html + "</div></div>"; G.overlay = type || "card";
}
function cine(html, type) {
  const c = $("#cine");
  if (!html) { c.hidden = true; c.innerHTML = ""; G.screen = "play"; return; }
  c.innerHTML = html; c.hidden = false; G.screen = type;
}
function titleScreen() {
  arcCleanup(); hold("menu", true); overlay(null); G.R = null; G.cur = null;
  cine('<div class="cscreen title"><div class="tbgblur" style="background-image:url(' + ASSETS.rex + ')"></div><img class="hero" src="' + ASSETS.rex + '" alt=""><div class="tgrad"></div>' +
    '<div class="tbox"><div class="tlogo"><span class="tl1">MAN <span>vs.</span></span><span class="tl2">MATH</span></div><div class="tsub">Fact Families Treasure Hunt</div>' +
    '<div class="tbtns"><button class="tstart primary" data-act="guest">Play as Guest</button><button class="tarc" data-act="arctest">🕹️ Arcade Test <small>play the 4 games, no math</small></button></div>' +
    '<div class="tnote">Prototype · progress saves on this device<br><span style="opacity:.8;font-size:.85em">Best with sound on 🔊</span></div></div></div>', "title");
}

/* ================= journey map ================= */
// Stop positions (0-1) for a wide map and a tall map; index 0..9 = stops 1..10, index 10 = end point (11).
const MAP_W = [[.07,.80],[.17,.62],[.29,.74],[.38,.52],[.27,.33],[.43,.20],[.57,.34],[.66,.60],[.79,.72],[.86,.48],[.88,.18]];
const MAP_T = [[.22,.92],[.55,.86],[.80,.77],[.55,.68],[.22,.61],[.40,.51],[.75,.45],[.62,.35],[.30,.28],[.45,.17],[.76,.08]];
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
    '<clipPath id="rexclip"><circle r="' + (R * 1.25) + '"/></clipPath><filter id="sh"><feDropShadow dx="0" dy="4" stdDeviation="4" flood-opacity=".45"/></filter></defs>' +
    '<rect width="' + W + '" height="' + H + '" rx="26" fill="url(#pg)" stroke="#6b4a2a" stroke-width="10"/>';
  // terrain (hand-drawn feel; no hints of what is at each stop)
  if (wide) {
    s += '<path d="M0 520 C200 470 260 600 420 560 S640 430 760 500 S980 640 1120 590 S1400 420 1600 470" fill="none" stroke="#6fa6c8" stroke-width="34" stroke-linecap="round" opacity=".75"/>' +
      '<path d="M0 520 C200 470 260 600 420 560 S640 430 760 500 S980 640 1120 590 S1400 420 1600 470" fill="none" stroke="#a9d3ea" stroke-width="10" stroke-dasharray="30 40" opacity=".8"/>';
    s += mountains([[1040, 260], [1180, 220], [1320, 250], [1460, 200]], 1);
    s += trees([[120, 200], [190, 250], [80, 330], [560, 640], [620, 700], [500, 760], [980, 780], [1060, 820], [1500, 760], [1420, 820], [300, 860], [1250, 700]]);
  } else {
    s += '<path d="M0 820 C200 780 300 900 480 860 S760 760 900 800" fill="none" stroke="#6fa6c8" stroke-width="30" stroke-linecap="round" opacity=".75"/>' +
      '<path d="M0 820 C200 780 300 900 480 860 S760 760 900 800" fill="none" stroke="#a9d3ea" stroke-width="9" stroke-dasharray="26 34" opacity=".8"/>';
    s += mountains([[150, 170], [300, 130], [560, 190]], 0.8);
    s += trees([[90, 1130], [150, 1200], [780, 1180], [820, 1260], [120, 720], [800, 600], [60, 480], [820, 300], [140, 330], [480, 1060]]);
  }
  // trail
  const d = smoothPath(P);
  s += '<path d="' + d + '" fill="none" stroke="#7a5530" stroke-width="' + (16 * sc) + '" stroke-linecap="round" opacity=".35"/>' +
    '<path d="' + d + '" fill="none" stroke="#5a3b20" stroke-width="' + (6 * sc) + '" stroke-dasharray="4 18" stroke-linecap="round"/>';
  // compass
  const cx = wide ? 120 : 770, cy = wide ? 110 : 1300;
  s += '<g transform="translate(' + cx + " " + cy + ')" opacity=".8"><circle r="46" fill="none" stroke="#6b4a2a" stroke-width="3"/><path d="M0 -58 L10 0 L0 58 L-10 0Z" fill="#6b4a2a"/><path d="M-58 0 L0 -8 L58 0 L0 8Z" fill="#a07b4a"/><text y="-64" text-anchor="middle" font-family="Cinzel MVM, Georgia, serif" font-weight="900" font-size="22" fill="#3b2a1a">N</text></g>';
  // stops
  P.forEach((p, i) => {
    const n = i + 1, end = n === E.END_STOP, passed = n < stopNow, cur = n === stopNow;
    s += '<g class="stop' + (passed ? " passed" : "") + (cur ? " cur" : "") + '" data-stop="' + n + '" transform="translate(' + p[0].toFixed(1) + " " + p[1].toFixed(1) + ')">';
    if (end) {
      s += '<circle r="' + (R * 1.15) + '" fill="' + (passed || cur ? "#f3c65a" : "#efe3c4") + '" stroke="#3b2a1a" stroke-width="5" filter="url(#sh)"/>' +
        '<g transform="scale(' + sc + ')"><rect x="-22" y="-8" width="44" height="26" rx="3" fill="#8a5a2b" stroke="#3b2a1a" stroke-width="3"/><path d="M-22 -8 Q0 -30 22 -8Z" fill="#a8703a" stroke="#3b2a1a" stroke-width="3"/>' +
        '<rect x="-22" y="-2" width="44" height="4" fill="#f3c65a"/><rect x="-4" y="-4" width="8" height="10" fill="#f3c65a" stroke="#3b2a1a" stroke-width="1.5"/>' +
        '<circle cx="-13" cy="-12" r="4" fill="#e0245e"/><circle cx="-4" cy="-17" r="4.5" fill="#ff3b6b"/><circle cx="8" cy="-15" r="4" fill="#c2185b"/><circle cx="15" cy="-10" r="3" fill="#ff5a8a"/></g>' +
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
    '<image href="' + ASSETS.rex + '" x="' + (-rr * 4.6) + '" y="' + (-rr * 1.45) + '" width="' + (rr * 8) + '" height="' + (rr * 4.5) + '" clip-path="url(#rexclip)" preserveAspectRatio="xMidYMid slice"/>' +
    '<path d="M-12 ' + (rr + 3) + ' L12 ' + (rr + 3) + ' L0 ' + (rr + 22) + 'Z" fill="#3b2a1a"/></g></g>';
  return s + "</svg>";
}
function mountains(list, k) {
  return list.map(([x, y]) => '<path d="M' + (x - 120 * k) + " " + (y + 110 * k) + " L" + x + " " + (y - 60 * k) + " L" + (x + 120 * k) + " " + (y + 110 * k) + 'Z" fill="#9a8466" stroke="#5a4630" stroke-width="4"/>' +
    '<path d="M' + (x - 42 * k) + " " + (y + 2 * k) + " L" + x + " " + (y - 60 * k) + " L" + (x + 42 * k) + " " + (y + 2 * k) + " L" + (x + 14 * k) + " " + (y - 10 * k) + " L" + (x - 8 * k) + " " + (y + 6 * k) + 'Z" fill="#fbf6ea"/>').join("");
}
function trees(list) {
  return list.map(([x, y]) => '<g transform="translate(' + x + " " + y + ')"><rect x="-4" y="6" width="8" height="22" fill="#5a3b20"/><circle r="26" fill="#4f7a34" stroke="#2f4f1c" stroke-width="3"/><circle cx="-10" cy="-8" r="10" fill="#6fa04a" opacity=".7"/></g>').join("");
}
function mapScreen(rexFrom) {
  arcCleanup(); hold("menu", true); overlay(null); G.R = null; G.cur = null; clearTimeout(loseScreen.t);
  const J = Progress.J; syncFromJourney();
  const tabs = EPISODES.map((ep, i) => '<span class="optab' + (i === J.op && !J.done ? " on" : "") + (i < J.op || (J.done && !ep.soon) ? " done" : "") + (ep.soon ? " soon" : "") + '">' + (i < J.op || (J.done && !ep.soon) ? "✓ " : "") + esc(ep.name) + (ep.soon ? " · soon" : "") + "</span>").join("");
  let info, btn;
  if (J.done) { info = "<b>All four journeys complete!</b> Rex made it through every fact family."; btn = ""; }
  else if (J.stop === E.END_STOP) { info = "<b>" + esc(EPISODES[J.op].name) + " complete!</b> Rex found the " + esc(endName(J.op)) + "!"; btn = '<button class="big primary" data-act="next-journey">' + (J.op < 3 ? "On to " + esc(EPISODES[J.op + 1].name) + " ▶" : "Finish ▶") + "</button>"; }
  else if (J.phase === "arcade") { info = "<b>Stop " + J.stop + " · " + esc(stopName(J.op, J.stop)) + "</b> arcade · " + J.lives + " " + (J.lives === 1 ? "life" : "lives") + " waiting"; btn = '<button class="big primary" data-act="arcade">Continue to the arcade ▶</button>'; }
  else { info = "<b>Stop " + J.stop + " · " + esc(stopName(J.op, J.stop)) + "</b> · " + formText(J.stop) + (J.carry ? ' · <span class="carry">Carried over: ' + J.carry + "</span>" : ""); btn = '<button class="big primary" data-act="stop">Go to Stop ' + J.stop + " ▶</button>"; }
  const conq = J.done ? "" : '<span class="mconq">Facts conquered ' + E.conquered(G.st, G.pool) + "/" + G.pool.length + "</span>";
  G.mapWide = innerWidth >= innerHeight;
  const story = storyFor(J);
  if (story) info = '<div class="mstory"' + (J.stop === E.END_STOP ? "" : ' data-act="mstart" role="button" aria-label="Start stop ' + J.stop + '"') + '><div class="msk">' + esc(story.head) + (J.carry && J.stop !== E.END_STOP ? ' <span class="carry">Carried over: ' + J.carry + "</span>" : "") + (J.stop !== E.END_STOP ? '<span class="mcq">' + E.conquered(G.st, G.pool) + "/" + G.pool.length + " conquered</span>" : "") + '</div><p class="mst" id="mstext" aria-label="' + esc(story.text) + '"></p></div>';
  cine('<div class="cscreen map"><div class="mtop"><div class="mtitle" id="mtitle">' + (J.done ? "Journeys Complete" : esc(EPISODES[J.op].name) + '<small>' + opName(G.op) + " journey</small>") + '</div><div class="optabs">' + tabs + "</div>" +
    (DEBUG ? '<button class="icon-btn mdbg" data-act="teacher" aria-label="Teacher tools">⚙︎</button>' : "") + '<button class="marc" data-act="arctest">🕹️ Arcade Test</button><button class="icon-btn mhome" data-act="title" aria-label="Title">⌂</button></div>' +
    '<div class="mwrap">' + mapSvg(J.op, J.done ? E.END_STOP : J.stop, rexFrom) + '</div><div class="mbar' + (story ? " storied" : "") + '">' + (story ? info : '<div class="minfo">' + info + conq + "</div>") + btn + "</div></div>", "map");
  if (story) {
    typeStory(document.getElementById("mstext"), story.text, rexFrom ? 1500 * ANIM : 450);
    // gentle zoom toward Rex's stop
    const svg = document.querySelector(".mapsvg"), vb = svg && svg.viewBox.baseVal, rm = document.getElementById("rexm");
    if (vb && rm && vb.width) { const [x, y] = rm.dataset.to.split(",").map(Number); svg.style.transformOrigin = (x / vb.width * 100).toFixed(1) + "% " + (y / vb.height * 100).toFixed(1) + "%"; requestAnimationFrame(() => requestAnimationFrame(() => svg.classList.add("zoom"))); }
  }
  const m = document.getElementById("rexm");
  if (m && rexFrom) { const [x, y] = m.dataset.to.split(","); requestAnimationFrame(() => requestAnimationFrame(() => { m.style.transition = "transform " + (1.4 * ANIM) + "s cubic-bezier(.45,.05,.3,1)"; m.style.transform = "translate(" + x + "px," + y + "px)"; })); }
  // long-press the title (1 s) opens teacher tools
  const t = document.getElementById("mtitle"); let lp;
  t.addEventListener("pointerdown", () => { lp = setTimeout(teacherPanel, 1000); });
  ["pointerup", "pointerleave", "pointercancel"].forEach(ev => t.addEventListener(ev, () => clearTimeout(lp)));
}
function teacherPanel() {
  const J = Progress.J; G.tp = G.tp || { op: J.op, stop: Math.min(J.stop, 10) };
  overlay('<div class="kick">Teacher / test tools</div><h2>Jump to a stop</h2>' +
    '<div class="seg">' + E.OP_ORDER.map((op, i) => '<button data-tpop="' + i + '" class="' + (G.tp.op === i ? "sel" : "") + '">' + esc(EPISODES[i].name) + "<small> " + E.OPS[op] + "</small></button>").join("") + "</div>" +
    '<div class="seg" style="margin-top:8px">' + Array.from({ length: 10 }, (_, i) => '<button data-tpstop="' + (i + 1) + '" class="' + (G.tp.stop === i + 1 ? "sel" : "") + '">' + (i + 1) + "</button>").join("") + "</div>" +
    '<div class="btnrow"><button class="big primary" data-act="tp-jump">Jump</button><button class="big secondary" data-act="tp-arcade">Play arcade for this stop</button><button class="big secondary" data-act="arctest">🕹️ Arcade Test</button><button class="big secondary" data-act="tp-close">Close</button></div>' +
    '<p style="font-size:.82rem;margin-top:14px">Jumping keeps fact progress; lives and carry-over start at 0.</p>' +
    '<div class="btnrow"><button class="big secondary" data-act="tp-explode">Explode all facts at this stop (test review)</button></div>' +
    '<div class="btnrow"><button class="big secondary danger" data-act="tp-reset">' + (G.tpConfirm ? "Tap again to erase ALL progress" : "Reset all progress on this device") + "</button></div>", "teacher");
}

/* ================= flow ================= */
function goStop() {
  const J = Progress.J; syncFromJourney(); cine(null);
  if (J.phase === "arcade") return arcadeScreen();
  roundStartCard();
}
function roundStartCard() {
  hold("menu", true); cine(null); G.R = null; G.cur = null; renderEq(); renderPips(); renderConq(); renderHeader(); setMsg("");
  const J = Progress.J, h = OP_HINT[G.op];
  overlay('<div class="rexav"></div><div class="kick">' + esc(EPISODES[Progress.J.op].name) + " · Stop " + G.stop + "</div><h1>" + (G.stop >= E.FORM_B_FROM ? "Missing Numbers" : "Fact Run") + "</h1>" +
    "<p>" + E.PROBLEMS_PER_ROUND + " facts in 1 minute. Get all 20 to reach the <b>" + esc(stopName(Progress.J.op, G.stop)) + "</b> arcade.</p>" +
    "<p style='font-size:.9rem'>" + formText(G.stop) + " · e.g. <b>" + esc(G.stop >= E.FORM_B_FROM ? h[0] + "  ·  " + h[1] : h[0]) + "</b><br>Fast answers light up: white → <b style='color:#d98a00'>yellow-orange</b> → <b style='color:#e04a12'>red-orange</b> → 💥. Wrong answers cost 10% strength.</p>" +
    (J.carry ? '<div class="carry big-carry">Carried over: ' + J.carry + " " + (J.carry === 1 ? "life" : "lives") + "</div>" : "") +
    '<div class="conq">Facts conquered <b>' + E.conquered(G.st, G.pool) + "</b>/" + G.pool.length + "</div>" +
    '<div class="btnrow"><button class="big primary" data-act="go">Go!</button><button class="big secondary" data-act="map">Map</button></div>', "start");
}
function startRound() {
  overlay(null); cine(null); hold("menu", false); hold("pause", false); hold("fx", false);
  G.R = { t0: gnow(), solved: 0, strength: E.STRENGTH_START, mistakes: 0, quick: 0, conquered: 0, over: false, streak: 0 };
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
  const c = G.cur; if (!c || G.busy || !G.R || G.R.over || G.overlay) return;
  if (c.entry.length >= 3) return;
  c.entry = c.entry + d; SFX.key(); renderEq();
  // auto-check: right the moment it matches; full-length but wrong = a mistake (entry cleared)
  if (E.autoCheck(c.entry, E.answerOf(c.f, c.pos)) !== "wait") submit();
}
function backspace() { const c = G.cur; if (!c || G.busy || G.overlay) return; c.entry = c.entry.slice(0, -1); renderEq(); }
function submit() {
  const c = G.cur, R = G.R; if (!c || !R || R.over || G.busy || G.overlay || c.entry === "") return;
  const v = +c.entry, secs = (gnow() - c.t0) / 1000, ok = E.check(c.f, c.pos, v);
  G.lastSecs = secs;
  if (!ok) {
    // wrong: costs strength, counts as a miss for mastery (once per appearance), same problem stays up
    R.mistakes++; R.strength = Math.max(0, R.strength - E.STRENGTH_PER_MISTAKE); R.streak = 0; c.wrongs++;
    if (!c.graded) { c.graded = true; c.result = E.grade(G.st, c.f.id, false, secs, G.rng); Progress.save(); }
    c.entry = ""; SFX.buzz(); haptic([30, 40, 30]); flashPlaque("no"); setMsg(c.wrongs > 1 ? "Not yet — keep trying!" : "Not quite — try again!", "bad");
    renderEq(); renderHeader(true);
    if (R.strength <= E.STRENGTH_LOSE_AT) endRound(false, "strength");
    return;
  }
  R.solved++; R.streak++;
  let g = c.graded ? { kind: "retry" } : E.grade(G.st, c.f.id, true, secs, G.rng);
  c.graded = true; c.result = g; Progress.save();
  if (g.kind === "quick") R.quick++;
  c.fixed = c.entry; c.entry = ""; renderEq(); renderPips();
  if (g.exploded) {
    R.conquered++; SFX.boom(); haptic([20, 30, 60]); setMsg("💥 Conquered!", "quick"); renderConq();
    G.busy = true; hold("fx", true);
    explode(() => { G.busy = false; hold("fx", false); nextProblem(); });
    return;
  }
  const msgs = { quick: g.review ? "⚡ Still got it!" : g.step === 1 ? "⚡ Quick! It'll come back yellow-orange." : "⚡⚡ Quick! One more and it explodes!", ok: g.review ? "✓ Still got it" : "✓ Correct",
    slow: g.back ? "✓ Correct — but slow, so it's back in the mix" : "✓ Correct — but over 5 s, it'll come back more", retry: "✓ Got it! This one will come back." };
  setMsg(msgs[g.kind], g.kind === "quick" ? "quick" : "good"); renderConq();
  if (g.kind === "quick") SFX.quick(R.streak); else SFX.tick(R.streak);
  flashPlaque("ok"); haptic(12);
  G.busy = true; hold("fx", true);
  setTimeout(() => { G.busy = false; hold("fx", false); nextProblem(); }, 90 * ANIM);
}
function endRound(win, reason) {
  const R = G.R; if (!R || R.over) return;
  R.leftAtEnd = win ? Math.max(0, E.ROUND_SECS - (gnow() - R.t0) / 1000) : (reason === "time" ? 0 : timeLeft());
  R.over = true; R.win = win; G.busy = false; hold("fx", false);
  const earned = E.livesFor(win, R.leftAtEnd, R.strength); R.lives = earned;
  G.st.rounds = (G.st.rounds || 0) + 1; if (win) G.st.wins = (G.st.wins || 0) + 1;
  const s = Progress.stopStats(G.op, G.stop); s.rounds++; if (win) s.wins++; else s.losses++;
  if (win) { R.carry = Progress.J.carry || 0; E.mathPassed(Progress.J, earned); }
  Progress.save(); renderHeader();
  if (win) return winCard(earned);
  loseScreen(reason);
}
function livesHtml(l, carry) {
  return '<div class="lives"><div><span>Base life</span><span>1</span></div>' +
    "<div><span>Time bonus<small>" + Math.floor(G.R.leftAtEnd) + " s left · 1 per " + E.SECS_PER_LIFE + " s</small></span><span>+" + l.time + "</span></div>" +
    "<div><span>Perfect bonus<small>strength " + G.R.strength + "% · " + (G.R.strength >= 100 ? "perfect round!" : "only at 100%") + "</small></span><span>+" + l.strength + "</span></div>" +
    (carry ? '<div class="carry"><span>Carried over<small>left over from the last arcade</small></span><span>+' + carry + "</span></div>" : "") +
    '<div class="tot"><span>Total lives</span><span>' + (l.total + (carry || 0)) + "</span></div></div>";
}
function winCard(l) {
  hold("menu", true); SFX.win(); confetti(innerWidth / 2, innerHeight / 3, 60);
  const R = G.R;
  overlay('<div class="rexav"></div><div class="kick">' + opName(G.op) + " · Stop " + G.stop + "</div><h1>Round passed!</h1>" +
    '<div class="stats"><span><b>' + R.solved + "/" + E.PROBLEMS_PER_ROUND + "</b>solved</span><span><b>" + R.quick + "</b>quick</span><span><b>" + R.conquered + "</b>💥 conquered</span><span><b>" + R.mistakes + "</b>mistakes</span></div>" +
    livesHtml(l, R.carry) + '<div class="conq">Facts conquered <b>' + E.conquered(G.st, G.pool) + "</b>/" + G.pool.length + "</div>" +
    '<div class="btnrow"><button class="big primary" data-act="arcade">To ' + esc(stopName(Progress.J.op, G.stop)) + ' ▶</button><button class="big secondary" data-act="map">Map</button></div>' +
    '<div class="ph">Lives numbers are placeholders.</div>', "win");
}
function arcadeScreen() {
  hold("menu", true); overlay(null); G.R = null; G.cur = null;
  const J = Progress.J, n = J.lives, built = BUILT_ARCADES[J.op + "-" + J.stop];
  if (built) return arcScreen(built.engine, built.layout, false);
  const A = ENGINE_INFO[ENGINE_AT_STOP[J.stop - 1]];
  cine('<div class="cscreen arcade" style="--a1:' + A.c1 + ";--a2:" + A.c2 + '"><div class="as small">' + esc(EPISODES[J.op].name) + " · Stop " + J.stop + '</div><div class="ax">' + esc(stopName(J.op, J.stop).toUpperCase()) + "</div>" +
    '<div class="as">' + A.name + " game (" + A.like + ')<br>coming soon!</div><div class="hearts" aria-label="' + n + ' lives">' + "♥".repeat(Math.min(n, 15)) + (n > 15 ? "+" : "") + "</div>" +
    '<div class="as">' + n + " " + (n === 1 ? "life" : "lives") + (J.lastCarry ? '<br><span class="carry">Carried over: ' + J.lastCarry + "</span>" : "") + "</div>" +
    '<div class="abtns"><button class="big primary" data-act="beat">Beat it (test)</button><button class="big danger" data-act="lose-life">Lose a life (test)</button></div>' +
    '<button class="lquit show" data-act="map">Map</button></div>', "arcade");
}
function arcadeLost() {
  hold("menu", true); SFX.lose();
  cine('<div class="cscreen lose"><div class="cbg" style="background-image:url(' + ASSETS.lose + ')"></div><img class="cv" src="' + ASSETS.lose + '" alt="">' +
    '<div class="ylose long">OUT OF LIVES</div><div class="lreason">Back to the math at Stop ' + Progress.J.stop + "!<br>Pass a round to try the arcade again.</div>" +
    '<button class="again primary" data-act="stop">Math round ▶</button><button class="lquit" data-act="map">Map</button></div>', "lose");
  clearTimeout(loseScreen.t);
  loseScreen.t = setTimeout(() => { $$("#cine .again, #cine .lquit").forEach(b => b.classList.add("show")); }, 2000 * ANIM);
}
function loseScreen(reason) {
  hold("menu", true); G.cur = null; SFX.lose(); haptic([60, 40, 60]);
  cine('<div class="cscreen lose"><div class="cbg" style="background-image:url(' + ASSETS.lose + ')"></div><img class="cv" src="' + ASSETS.lose + '" alt="">' +
    '<div class="ylose">YOU LOSE</div><div class="lreason">' + (reason === "time" ? "Time ran out!" : "Out of strength!") + "<br>Facts solved: " + G.R.solved + "/" + E.PROBLEMS_PER_ROUND + "</div>" +
    '<button class="again primary" data-act="again">Try again ▶</button><button class="lquit" data-act="map">Map</button></div>', "lose");
  clearTimeout(loseScreen.t);
  loseScreen.t = setTimeout(() => { $$("#cine .again, #cine .lquit").forEach(b => b.classList.add("show")); }, 2000 * ANIM);
}
function pauseMenu() {
  if (!G.R || G.R.over || G.overlay) return;
  hold("pause", true); renderTimer();
  overlay('<h1>Paused</h1><p>The clock is stopped.</p>' +
    '<div class="toggle"><span>Sound</span><button data-act="sound" class="' + (settings.sound ? "on" : "") + '">' + (settings.sound ? "On" : "Off") + "</button></div>" +
    '<div class="btnrow"><button class="big primary" data-act="resume">Resume</button><button class="big secondary" data-act="quit">Quit round</button></div>', "pause");
}
function resume() { overlay(null); hold("pause", false); renderTimer(); }
// after an arcade is beaten: back to the map (Rex walks on; the next stop's story banner shows there)
function afterBeat(from) { mapScreen(from); }
// story banner on the journey map: parchment strip at the bottom, text typed letter by letter
function storyFor(J) {
  const ep = EPISODES[J.op]; if (J.done) return null;
  if (J.stop === E.END_STOP) return ep.endStory ? { head: ep.name + " complete! · " + endName(J.op), text: ep.endStory } : null;
  if (J.phase !== "math" || !ep.story || !ep.story[J.stop - 1]) return null;
  return { head: "Stop " + J.stop + " · " + stopName(J.op, J.stop), text: ep.story[J.stop - 1] };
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
  climb: "Captain Cutlass grabbed the treasure map and swung away. After him, Rex!",
  crossing: "Rex made it across the harbor and climbed aboard Cutlass's ship!",
  runner: "Cutlass jumped down a hatch into the ship's hold. Down after him!",
  cave: "Rex grabbed all the pirate gold. Now up to the crow's nest!"
};
// later Pirate Island stops reuse the four levels for now, a little harder each time
function arcVariant(eng, base, key, extra) {
  const B = ARCADE_LAYOUTS[eng][base];
  ARCADE_LAYOUTS[eng][key] = Object.assign({}, B, extra, { knobs: Object.assign({}, B.knobs, extra.knobs) });
}
arcVariant("climb", "harborHeist", "crowsNest", { title: "Crow's Nest", capLine: "YE'LL NEVER CATCH ME!", winLine: "HE GOT AWAY AGAIN!", cardText: "Cutlass swung off the crow's nest on a rope. Keep after him!", knobs: { ballSpeed: 0.9, throwEvery: 145, ladderChance: 0.3 } });
arcVariant("crossing", "harborCrossing", "shipwreck", { title: "Shipwreck", capLine: "SEE YE ON SKULL ISLAND!", winLine: "ONTO THE ISLAND!", cardText: "Rex crossed the wreck before it sank!", knobs: { speedMul: 1.15 } });
arcVariant("runner", "deckChase", "skullTrail", { title: "Skull Island Trail", capLine: "THIS WAY TO SKULL ROCK!", winLine: "FOLLOW THOSE BOOT PRINTS!", cardText: "Rex followed the trail across Skull Island!", knobs: { speedMul: 1.12, timeLimit: 110 } });
arcVariant("crossing", "harborCrossing", "sharkLagoon", { title: "Shark Lagoon", capLine: "THE SHARKS'LL GET YE!", winLine: "SAFE ACROSS!", cardText: "Rex hopped across Shark Lagoon. Skull Rock is next!", knobs: { speedMul: 1.3 } });
arcVariant("cave", "shipsHold", "skullVault", { title: "Skull Rock Vault", capLine: "THE RUBIES BE MINE!", winLine: "UP TO THE SUMMIT!", cardText: "Rex grabbed the vault's gold. Cutlass is climbing to the summit!", knobs: { guardFrames: 12, wakeFrames: 70 } });
arcVariant("climb", "harborHeist", "skullSummit", { title: "Skull Rock Summit", capLine: "NOOOO! ME RUBIES!", winLine: "THE TREASURE IS YOURS!", cardText: "Rex made the last climb to the top of Skull Rock!", knobs: { ballSpeed: 1.0, throwEvery: 130, ladderChance: 0.35, maxBalls: 6 } });
const ARC_TEST_LIST = [
  ["climb", "harborHeist", "Harbor Heist", "Climb · like Donkey Kong", "Climb ladders, jump the cannonballs, catch the Captain at the top."],
  ["crossing", "harborCrossing", "Harbor Crossing", "Crossing · like Frogger", "Hop across the dock and ride boats and barrels to the ship."],
  ["runner", "deckChase", "Deck Chase", "Runner · like Pitfall", "Run the deck, jump barrels and holes, swing on the rope."],
  ["cave", "shipsHold", "The Ship's Hold", "Treasure Cave · like Lode Runner", "Grab all the gold, dig holes to trap the deckhands, take the exit ladder."]
];
function arcSfx(n) {
  const f = { jump: SFX.jump, bonus: SFX.bonus, coin: SFX.coin, hit: SFX.hit, throw: SFX.throw, win: SFX.level, hop: SFX.hop, splash: SFX.splash, grab: SFX.grab, dig: SFX.dig, trap: SFX.trap, exit: SFX.exit, bump: SFX.bump, step: SFX.step }[n];
  if (f) f(); if (n === "hit" || n === "splash") haptic([40, 30, 40]);
}
function arcScreen(eng, key, test) {
  hold("menu", true); overlay(null); G.R = null; G.cur = null; arcCleanup();
  const layout = ARCADE_LAYOUTS[eng][key], C = ARC_CTRL[eng], J = Progress.cur ? Progress.J : null;
  ARCT = test ? { eng, key } : null;
  const lives = test ? 3 : J.lives;
  const act = C.dig ? '<div class="tc actb digb" id="digl" aria-label="Dig left">◀ DIG</div><div class="tc actb digb" id="digr" aria-label="Dig right">DIG ▶</div>'
    : '<div class="tc actb jumpb" id="jumpb" aria-label="' + C.btn + '">' + C.btn + "</div>";
  cine('<div class="cscreen climb eng-' + eng + (isTouchUI() ? " touch" : "") + '" id="climbscr"><canvas id="arcv" aria-label="' + esc(layout.title) + ' arcade game"></canvas>' +
    '<div class="tc dpad" id="dpad" aria-label="Move"><span class="ar u">▲</span><span class="ar d">▼</span><span class="ar l">◀</span><span class="ar r">▶</span></div>' + act +
    '<button class="arcpause" id="arcpause" aria-label="Pause">❚❚</button>' +
    '<div class="archint" id="archint">' + C.hint + (test ? " · Arcade Test" : "") + "</div>" +
    '<div class="arcmenu" id="arcmenu" hidden><div class="arcmbox"><div class="ax">PAUSED</div><button class="big primary" data-act="arc-resume">Resume</button>' +
    (test ? '<button class="big secondary" data-act="arctest">Arcade Test menu</button><button class="big secondary" data-act="arctest-map">Map</button>' : '<button class="big secondary" data-act="arc-map">Back to map</button>') +
    '<div class="as small">Lives left: <span id="arclives"></span>' + (test ? "" : " · Leaving keeps them") + "</div></div></div></div>", "climb");
  const cv = document.getElementById("arcv");
  ARC = ARCADE_ENGINES[eng]().create(cv, layout, {
    lives, rng: G.rng, sfx: arcSfx,
    onCoin: () => { if (!test) Progress.addTreasure(1); },
    onLifeLost: () => { if (!test) { E.arcadeLoseLife(J); Progress.save(); } },
    onOutOfLives: st => { arcCleanup(); if (test) return arcTestEnd(false, st); arcadeLost(); },
    onWin: st => {
      arcCleanup(); if (test) return arcTestEnd(true, st);
      const from = J.stop; Progress.stopStats(E.OP_ORDER[J.op], from).arcadeWins++; E.arcadeBeat(J); Progress.save(); arcWinCard(eng, layout, st, from);
    }
  });
  ARC.engine = eng; ARC.layoutKey = key;
  arcBindControls(C); arcFit(); ARC.start();
}
function climbScreen(layout) { return arcScreen("climb", Object.keys(CLIMB_LAYOUTS).find(k => CLIMB_LAYOUTS[k] === layout) || "harborHeist", false); }
function arcWinCard(eng, layout, st, from) {
  hold("menu", true); confetti(innerWidth / 2, innerHeight / 3, 70);
  overlay('<div class="rexav"></div><div class="kick">' + esc(EPISODES[Progress.J.op].name) + " · Stop " + from + "</div><h1>" + esc(layout.title) + " cleared!</h1>" +
    "<p>" + esc(layout.cardText || ARC_CARD[eng]) + "</p>" +
    '<div class="stats"><span><b>' + st.coins + "/" + st.coinsTotal + "</b>" + (eng === "cave" ? "gold" : "coins") + "</span><span><b>" + st.score + "</b>score</span><span><b>" + (Progress.cur.treasure || 0) + "</b>treasure total</span></div>" +
    '<div class="lives"><div class="carry"><span>Lives left<small>they carry over to the next stop</small></span><span>' + st.lives + "</span></div></div>" +
    '<div class="btnrow"><button class="big primary" data-act="arc-next" data-from="' + from + '">Follow the map ▶</button></div>', "arcwin");
}
// ---- Arcade Test: Joe can play any of the four games directly, 3 lives, no math; nothing about the journey changes ----
function arcTestMenu() {
  arcCleanup(); ARCT = null;
  if (G.screen !== "title" && G.screen !== "map") { if (Progress.cur) mapScreen(); else titleScreen(); }
  hold("menu", true);
  overlay('<div class="kick">Arcade Test · 3 lives · no math</div><h2>Pick a game to test</h2><div class="arclist">' +
    ARC_TEST_LIST.map(([eng, key, name, kind, what], i) => '<button class="arcpick" data-act="arctest-play" data-eng="' + eng + '" data-key="' + key + '"><span class="an">' + (i + 1) + "</span><span class=\"at\"><b>" + esc(name) + "</b><i>" + esc(kind) + "</i><small>" + esc(what) + "</small></span><span class=\"ago\">▶</span></button>").join("") +
    '</div><p style="font-size:.82rem;margin-top:10px">Test runs don\'t change the journey or the treasure total.</p><div class="btnrow"><button class="big secondary" data-act="arctest-close">Close</button></div>', "arctest");
}
function arcTestEnd(won, st) {
  const t = ARCT || { eng: "climb", key: "harborHeist" }, layout = ARCADE_LAYOUTS[t.eng][t.key];
  hold("menu", true); if (won) confetti(innerWidth / 2, innerHeight / 3, 60); else SFX.lose();
  overlay('<div class="rexav"></div><div class="kick">Arcade Test · ' + esc(layout.title) + "</div><h1>" + (won ? esc(layout.title) + " cleared!" : "Out of lives") + "</h1>" +
    "<p>" + (won ? esc(layout.cardText || ARC_CARD[t.eng]) : "In the real game this sends Rex back to the math round for this stop.") + "</p>" +
    '<div class="stats"><span><b>' + st.coins + "/" + st.coinsTotal + "</b>" + (t.eng === "cave" ? "gold" : "coins") + "</span><span><b>" + st.score + "</b>score</span><span><b>" + st.lives + "</b>lives left</span></div>" +
    '<div class="btnrow"><button class="big primary" data-act="arctest-play" data-eng="' + t.eng + '" data-key="' + t.key + '">Play again</button><button class="big secondary" data-act="arctest">Arcade Test menu</button><button class="big secondary" data-act="arctest-map">Map</button></div>', "arctestend");
}
function arcCleanup() {
  if (ARC) { ARC.destroy(); ARC = null; }
  if (ARCK) { ARCK.forEach(([t, ev, fn, o]) => t.removeEventListener(ev, fn, o)); ARCK = null; }
}
function arcPause(on) {
  if (!ARC || ARC.S.ended || ARC.S.mode === "win") return;
  const m = document.getElementById("arcmenu"); if (!m) return;
  if (on) { ARC.pause(); document.getElementById("arclives").textContent = ARC.S.lives; m.hidden = false; }
  else { m.hidden = true; ARC.resume(); }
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
  const on = (t, ev, fn, o) => { t.addEventListener(ev, fn, o); L.push([t, ev, fn, o]); };
  const sync = () => { if (!ARC) return; ["left", "right", "up", "down"].forEach(k => { ARC.input[k] = kb[k] || pad[k]; }); };
  const KM = { ArrowLeft: "left", a: "left", A: "left", ArrowRight: "right", d: "right", D: "right", ArrowUp: "up", w: "up", W: "up", ArrowDown: "down", s: "down", S: "down" };
  on(document, "keydown", e => {
    if (!ARC || G.overlay) return;
    if (KM[e.key]) { if (!e.repeat && !kb[KM[e.key]]) ARC.input.tap = KM[e.key]; kb[KM[e.key]] = true; sync(); e.preventDefault(); return; }
    if (C.dig && /^[zZqQxXeE]$/.test(e.key)) { e.preventDefault(); if (!e.repeat && !ARC.S.paused) ARC.pressDig(/^[zZqQ]$/.test(e.key) ? -1 : 1); return; }
    if (e.key === " " || e.key === "Spacebar" || e.key === "z" || e.key === "Z" || e.key === "x" || e.key === "X") { e.preventDefault(); if (!e.repeat) { if (ARC.S.paused) return; ARC.pressJump(); } return; }
    if (e.key === "p" || e.key === "P" || e.key === "Escape") { e.preventDefault(); arcPause(!ARC.S.paused); return; }
    if (e.key === "Enter" && ARC.S.paused) { e.preventDefault(); arcPause(false); }
  });
  on(document, "keyup", e => { if (KM[e.key]) { kb[KM[e.key]] = false; sync(); } });
  on(window, "blur", () => { Object.keys(kb).forEach(k => { kb[k] = false; }); sync(); });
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
    const fire = btn.id === "digl" ? () => ARC.pressDig(-1) : btn.id === "digr" ? () => ARC.pressDig(1) : () => ARC.pressJump();
    on(btn, "pointerdown", e => { e.preventDefault(); audio(); cap(btn, e); btn.classList.add("on"); if (ARC && !ARC.S.paused) fire(); });
    ["pointerup", "pointercancel", "lostpointercapture"].forEach(ev => on(btn, ev, () => btn.classList.remove("on")));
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
    d.style.left = b.left + "px"; d.style.top = b.top + "px"; d.style.fontSize = fs + "px"; d.style.color = el.classList.contains("blank") ? "#7ee081" : color;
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
  const bm = document.createElement("div"); bm.className = "boom"; bm.textContent = "BOOM!"; bm.style.fontSize = Math.max(22, Math.min(fs * 0.7, 64)) + "px";
  bm.style.left = cx + "px"; bm.style.top = cy + "px"; document.body.appendChild(bm);
  bm.animate([{ transform: "translate(-50%,-50%) scale(.2) rotate(-12deg)", opacity: 0 }, { transform: "translate(-50%,-50%) scale(1.15) rotate(4deg)", opacity: 1, offset: .35 }, { transform: "translate(-50%,-50%) scale(1) rotate(0)", opacity: 0 }],
    { duration: 820, easing: "ease-out" }).onfinish = () => bm.remove();
  pl.animate([{ transform: "translate(0,0)" }, { transform: "translate(-8px,4px)" }, { transform: "translate(7px,-5px)" }, { transform: "translate(-4px,3px)" }, { transform: "translate(0,0)" }], { duration: 360 });
  setTimeout(() => { G.exploding = false; done(); }, 820);
}

/* ================= main loop ================= */
setInterval(() => {
  const R = G.R; if (!R || R.over) return;
  renderTimer();
  if (timeLeft() <= 0 && !G.busy) endRound(false, "time");
}, 100);
document.addEventListener("visibilitychange", () => { if (document.hidden && ARC) arcPause(true); if (document.hidden) { hold("hidden", true); if (G.R && !G.R.over && !G.overlay) pauseMenu(); } else hold("hidden", false); });
window.addEventListener("resize", () => { clearTimeout(fitEq.t); fitEq.t = setTimeout(() => { fitEq(); if (G.screen === "map" && !G.overlay) { const w = innerWidth >= innerHeight; if (w !== G.mapWide) mapScreen(); } }, 80); });

/* ================= input ================= */
function press(el) { if (!el) return; el.classList.add("pressed"); setTimeout(() => el.classList.remove("pressed"), 90); }
function keyAct(k) { if (k === "back") backspace(); else if (k === "enter") submit(); else typeDigit(+k); }
// keypad on pointerdown for speed (every tenth of a second counts toward the 2-second goal)
document.addEventListener("pointerdown", e => {
  const k = e.target.closest(".key"); if (!k) return;
  e.preventDefault(); audio(); press(k); keyAct(k.dataset.key);
});
document.addEventListener("click", e => {
  const t = e.target.closest("[data-act], [data-tpop], [data-tpstop], #btn-pause"); if (!t) return;
  audio();
  if (t.id === "btn-pause") return pauseMenu();
  if (t.dataset.tpop) { G.tp.op = +t.dataset.tpop; G.tpConfirm = false; return teacherPanel(); }
  if (t.dataset.tpstop) { G.tp.stop = +t.dataset.tpstop; G.tpConfirm = false; return teacherPanel(); }
  const a = t.dataset.act, J = Progress.cur && Progress.J;
  if (a === "guest") { Progress.loginGuest(); SFX.step(); return mapScreen(); }
  if (a === "title") { arcCleanup(); return titleScreen(); }
  if (a === "map") { clearTimeout(loseScreen.t); arcCleanup(); return mapScreen(); }
  if (a === "stop") { SFX.step(); return goStop(); }
  if (a === "mstart") { SFX.step(); syncFromJourney(); cine(null); return startRound(); }   // one tap on the story banner starts the math
  if (a === "go" || a === "again") { SFX.step(); return startRound(); }
  if (a === "arcade") return arcadeScreen();
  if (a === "beat") { const from = J.stop; Progress.stopStats(E.OP_ORDER[J.op], from).arcadeWins++; E.arcadeBeat(J); Progress.save(); SFX.level(); return afterBeat(from); }
  if (a === "lose-life") { E.arcadeLoseLife(J); Progress.save(); SFX.buzz(); haptic(40); return J.phase === "math" ? arcadeLost() : arcadeScreen(); }
  if (a === "next-journey") { E.nextJourney(J); Progress.save(); SFX.step(); return mapScreen(); }
  if (a === "arc-resume") return arcPause(false);
  if (a === "arctest") { overlay(null); return arcTestMenu(); }
  if (a === "arctest-play") { overlay(null); return arcScreen(t.dataset.eng, t.dataset.key, true); }
  if (a === "arctest-close") { overlay(null); return; }
  if (a === "arctest-map") { overlay(null); arcCleanup(); ARCT = null; if (!Progress.cur) Progress.loginGuest(); return mapScreen(); }
  if (a === "arc-map") { arcCleanup(); return mapScreen(); }
  if (a === "arc-next") { overlay(null); return afterBeat(+t.dataset.from); }
  if (a === "resume") return resume();
  if (a === "quit") { hold("pause", false); G.R.over = true; return roundStartCard(); }
  if (a === "sound") { settings.sound = !settings.sound; lset(LK.settings, settings); t.classList.toggle("on", settings.sound); t.textContent = settings.sound ? "On" : "Off"; SFX.step(); return; }
  if (a === "teacher") { G.tp = null; G.tpConfirm = false; return teacherPanel(); }
  if (a === "tp-close") { overlay(null); return; }
  if (a === "tp-arcade") { Object.assign(J, { op: G.tp.op, stop: G.tp.stop, phase: "arcade", lives: 3, carry: 0, lastCarry: 0, done: false }); Progress.save(); G.tp = null; overlay(null); return arcadeScreen(); }
  if (a === "tp-jump") { Object.assign(J, { op: G.tp.op, stop: G.tp.stop, phase: "math", lives: 0, carry: 0, lastCarry: 0, done: false }); Progress.save(); G.tp = null; return mapScreen(); }
  if (a === "tp-explode") { const op = E.OP_ORDER[G.tp.op], st = Progress.opState(op); E.poolFor(op, G.tp.stop).forEach(f => { st.done[f.id] = 1; delete st.m[f.id]; delete st.w[f.id]; }); Progress.save(); toast("All facts at that stop exploded (review mode)"); return; }
  if (a === "tp-reset") { if (!G.tpConfirm) { G.tpConfirm = true; return teacherPanel(); } G.tpConfirm = false; G.tp = null; Progress.resetAll(); toast("Progress erased"); return mapScreen(); }
});
document.addEventListener("keydown", e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  audio();
  if (G.screen === "climb" && !G.overlay) return;   // the arcade has its own keys
  if (G.overlay || G.screen !== "play") {
    if (e.key === "Enter") { const b = document.querySelector("#overlay-root .primary") || document.querySelector("#cine .primary:not(.again), #cine .again.show"); if (b) { e.preventDefault(); b.click(); } }
    else if (e.key === "Escape" && G.overlay === "pause") resume();
    return;
  }
  if (/^[0-9]$/.test(e.key)) { e.preventDefault(); press(document.querySelector('.key[data-key="' + e.key + '"]')); typeDigit(+e.key); return; }
  if (e.key === "Backspace" || e.key === "Delete") { e.preventDefault(); press(document.querySelector('.key[data-key="back"]')); backspace(); return; }
  if (e.key === "Enter" || e.key === "=") { e.preventDefault(); return; }   // no Go: answers are checked as they are typed
  if (e.key === "Escape" || e.key === "p") { e.preventDefault(); pauseMenu(); }
});
// iOS: block pinch / double-tap zoom gestures (copied)
document.addEventListener("gesturestart", e => e.preventDefault());
document.addEventListener("dblclick", e => e.preventDefault(), { passive: false });

/* ================= debug hook for tests ================= */
window.__FF = {
  E, G, Progress, settings, holds, gnow, timeLeft,
  setAnim(v) { ANIM = v; }, setRng(fn) { G.rng = fn; },
  advance(ms) { skew += ms; },               // jump the clock forward (timer tests)
  cur() { const c = G.cur; return c && { id: c.f.id, op: c.f.op, x: c.f.x, y: c.f.y, z: c.f.z, pos: c.pos, step: c.step, review: c.review, answer: E.answerOf(c.f, c.pos), entry: c.entry }; },
  // answer the current problem as if it took `ms` milliseconds (uses the real submit path)
  answer(v, ms) { const c = G.cur; if (!c) return null; c.t0 = gnow() - (ms || 0); c.entry = String(v); submit(); return c.result || null; },
  solve(ms) { const c = G.cur; return c ? this.answer(E.answerOf(c.f, c.pos), ms) : null; },
  wrong(ms) { const c = G.cur; return c ? this.answer(E.answerOf(c.f, c.pos) + 1, ms) : null; },
  get J() { return Progress.J; },
  jump(op, stop) { const J = Progress.J; Object.assign(J, { op, stop, phase: "math", lives: 0, carry: 0, lastCarry: 0, done: false }); Progress.save(); mapScreen(); },
  get arc() { return ARC; },
  arcTest(eng, key) { if (!Progress.cur) Progress.loginGuest(); const it = ARC_TEST_LIST.find(x => x[0] === eng) || ARC_TEST_LIST[0]; return arcScreen(it[0], key || it[1], true); },
  arcTestMenu, ARCADE_LAYOUTS, BUILT_ARCADES,
  // jump straight into the stop-1 Climb (Harbor Heist) with n lives
  climb(n) { const J = Progress.J; Object.assign(J, { op: 0, stop: 1, phase: "arcade", lives: n == null ? 3 : n, carry: 0, lastCarry: 0, done: false }); Progress.save(); overlay(null); return arcadeScreen(); },
  afterBeat,
  mapScreen, goStop, startRound, arcadeScreen, titleScreen, teacherPanel, guest() { Progress.loginGuest(); },
  reset() { Progress.resetAll(); }
};
titleScreen();
})();
