/* ================= PART 2: "Conquering Fact Families" Part 2 (Joe t496u-t503u, 2026-12-11) =================
   Spliced INSIDE app-part.js's IIFE (build.sh puts it where the PART2-INCLUDE marker sits), so it can wrap the app's own functions.
   Everything is additive: Part 1 (the East map, its 44 levels, its saves, points and duel) runs exactly as before while G.part is 1.
   Part 2 lives in rec.p2 (its own journey, same shape as rec.journey; stop 11 = the Castle Duel) plus p2.bike (Bike Hill done).
   Levels: Bike Hill 45, landmarks 46-85, Castle Duel 86-89. Pay keys "lv2:" and "mission2"; coin and stats keys start with "w". */
G.part = 1;
const P2_NAMES = ["Smoldering Docks", "Barnacle Barge", "Frostbite Strait", "Glacier Ridge", "Frozen Vaults", "Stormlight Lighthouse", "Lantern Marsh", "Obsidian Canyon", "Cinder Keep Dungeons", "Cinder Spire"];
const P2_END_NAME = "Castle Duel";
const P2_ENGINE_AT = ["p2crossing", "p2climb", "p2crossing", "p2runner", "p2cave", "p2climb", "p2crossing", "p2runner", "p2cave", "p2climb"];
const P2_ENGINE_INFO = { p2climb: "Climb", p2crossing: "Crossing", p2runner: "Runner", p2cave: "Cave" };
const P2_BIKE_NO = 45, P2_BASE = 45;
// Joe t635u/t636u: Part 2 level numbers start over with a plus in front: 46 -> +1, 47 -> +2, ... 89 -> +44. Display only; saves keep the same spots.
const p2Plus = n => "+" + (n - P2_BASE);
const p2LevelNo = (stop, level) => stop >= E.END_STOP ? P2_BASE + E.STOPS * E.LEVELS + Math.min(level || 1, 4) : P2_BASE + (stop - 1) * E.LEVELS + (level || 1);
// story banners on the West map (before each landmark's math minute)
const P2_STORY = [
  "Barnacle Bart grabbed Princess Rosabella! Row across the smoldering harbor to his ship!",
  "Climb aboard the Barnacle Barge. Rosabella is up at the rail!",
  "Follow the lifeboat across Frostbite Strait. Watch the ice and the currents!",
  "The ice pilot pointed up Glacier Ridge. Run, duck and slide!",
  "Down into the Frozen Vaults! Grab every key and climb up to the top hatch.",
  "Climb the Stormlight Lighthouse and light the beacon!",
  "The beam found Bart's ship in Lantern Marsh. Cross in the dark!",
  "Take the hermit's tip: through Obsidian Canyon to the dungeon grate!",
  "Sneak through the Cinder Keep Dungeons. Trap a guard to make him drop his key!",
  "Rosabella is calling from the top of the Cinder Spire. Climb!"
];
const P2_END_STORY = "Bart is waiting in the castle with his sword. Duel him through the castle and set Rosabella free!";
// the win card line after each landmark's 4th level
const P2_CARD = [
  "Reginald tied up the rowboat at the Barnacle Barge.", "Bart grabbed Rosabella and escaped in a lifeboat toward Frostbite Strait! Reginald grabbed a spare boat to chase them.", "The ice pilot pointed up the ridge.",
  "Wheee! Down the ice chute!", "The top hatch opened at the foot of the lighthouse.", "The beacon is lit! Zip-line down!", "The hermit gave Reginald a skiff and a tip.",
  "Down through the dungeon grate!", "A trapdoor opened into the Cinder Spire!", "Rosabella is at the tower window! On to the castle!"
];
// Joe is still brainstorming the Frozen Vaults hook (t503u). PLACEHOLDER: swap these lines when he picks one; nothing else depends on them.
const P2_VAULT_HOOK = {
  rescue: "Reginald pushed open the top hatch... and there was Rosabella, tied to a lantern post!",
  bart: "NOT SO FAST, LAD! THE PRINCESS COMES WITH ME!",
  after: "Bart grabbed her and ran up the lighthouse stairs. So close!"
};
// the Castle Duel's 4 stages (same speed steps as the Part 1 duel; Joe t499u: an old-movie sword fight through the castle, ending at the bridge)
const P2_CASTLE = [
  { key: "hall", name: "The Great Hall", SPIN_SECS: 1.0, STRIKE_SECS: 2.0, CLASH_SECS: 3.0, FLIP_SECS: 5.0, FWD_WIN: 6, ANIM: 1.0, water: false,
    intro: "AHOY, LAD! YE'LL NEVER\nGET YER PRINCESS!", runoff: "TO THE\nSTAIRS!", rexRun: "COME BACK,\nBART!", knock: "across the great hall", msg: "Bart ran for the grand staircase. After him!" },
  { key: "stairs", name: "The Grand Staircase", SPIN_SECS: 0.85, STRIKE_SECS: 1.65, CLASH_SECS: 2.5, FLIP_SECS: 4.2, FWD_WIN: 6, ANIM: 0.9, water: false,
    intro: "EN GARDE,\nYE LANDLUBBER!", runoff: "UP TO THE\nWALL I GO!", rexRun: "NOT SO\nFAST!", knock: "down the stairs", msg: "Bart ran up to the castle wall. After him!" },
  { key: "wall", name: "The Castle Wall", SPIN_SECS: 0.7, STRIKE_SECS: 1.3, CLASH_SECS: 2.0, FLIP_SECS: 3.4, FWD_WIN: 6, ANIM: 0.8, water: false,
    intro: "SHE'S WATCHIN', LAD!\nTOO BAD YE'LL LOSE!", runoff: "TO ME SHIP!\nTHE BRIDGE!", rexRun: "YOU WON'T\nGET AWAY!", knock: "off the wall", msg: "Bart ran for the drawbridge. After him!" },
  { key: "bridge", name: "The Drawbridge", SPIN_SECS: 0.55, STRIKE_SECS: 1.0, CLASH_SECS: 1.6, FLIP_SECS: 2.8, FWD_WIN: 6, ANIM: 0.7, water: true,
    intro: "LAST CHANCE,\nLAD! BACK OFF!" }
];
const P2_BIKE = { key: "bike", name: "Bike Hill", SPIN_SECS: 1.5, STRIKE_SECS: 3, CLASH_SECS: 6, FLIP_SECS: 4.5, FWD_WIN: 8, ANIM: 0.8, water: false, intro: "" };   // Joe t548u: the speed steps only set how big each push is (see P2_BK); 6 s with no answer = no push, next problem

// ---- the Part 2 journey (rec.p2) ----
function p2Unlocked(r) { r = r || Progress.cur; return !!(r && r.p2 && r.p2.bike); }   // Joe 2026-12-14: the West map (slide arrow, [ ] keys) opens when Bike Hill is won
function p2J(r) {
  r = r || Progress.cur; if (!r) return null;
  if (!r.p2 || r.p2.v !== 3) { const keep = r.p2 || {}; r.p2 = Object.assign(E.newJourney(), { bike: !!keep.bike, seen: keep.seen || {} }); }
  if (!r.p2.seen) r.p2.seen = {};
  return r.p2;
}
const P2_BIKE_J = { v: 3, op: 0, stop: 1, level: 1, phase: "arcade", lives: 9, carry: 0, done: false, best: { stop: 1, level: 1, done: false } };   // Bike Hill never costs lives
Object.defineProperty(Progress, "J", { configurable: true, get() { if (G.part === 2) { if (G.D && G.D.bike) return P2_BIKE_J; return p2J(this.cur); } return this.cur.journey; } });
Object.defineProperty(Progress, "best", { configurable: true, get() { return E.touchBest(this.J).best; } });
Object.defineProperty(Progress, "noPoints", { configurable: true, get() { return !this.cur || !!(this.cur.journey && this.cur.journey.tp) || !!(this.cur.p2 && this.cur.p2.tp) || !!ARCT || !!DUELT; } });
{ const earn0 = Progress.earn, coinKey0 = Progress.coinKey, stats0 = Progress.stopStats, save0 = Progress.save, lg0 = Progress.loginGuest, lc0 = Progress.loginCloud;
  Progress.earn = function (n, payKey, at, label) { if (G.part === 2 && payKey) payKey = payKey === "mission" ? "mission2" : String(payKey).replace(/^lv:/, "lv2:"); return earn0.call(this, n, payKey, at, label); };
  Progress.coinKey = function (stop, level) { return (G.part === 2 ? "w" : "") + coinKey0.call(this, stop, level); };
  Progress.stopStats = function (op, stop) { return stats0.call(this, op, G.part === 2 ? "w" + stop : stop); };
  Progress.save = function () { if (this.cur && this.cur.p2) { E.touchBest(this.cur.p2); this.cur.p2.here = G.part === 2; } return save0.call(this); };
  Progress.sync = function () {   // as before, plus: a Part 2 teacher jump keeps the scoreboard row untouched too
    if (DUELT) return Promise.resolve(false);
    if (this.mode !== "cloud" || !this.cur || !FFCloud.user) return Promise.resolve(false);
    if (!this.cur.created) this.cur.created = Date.now();
    const snap = this.snapshot();
    return FFCloud.saveMine(snap, { skipBoard: !!(snap.journey && snap.journey.tp) || !!(snap.p2 && snap.p2.tp) || !FFCloud.hasProgress(snap) }).then(() => true, e => { console.warn("save queued", e); return false; });
  };
  const pick = r => { G.part = r && r.p2 && r.p2.here && p2Unlocked(r) ? 2 : 1; if (r && r.p2) p2J(r); return r; };
  Progress.loginGuest = function () { return pick(lg0.apply(this, arguments)); };
  Progress.loginCloud = function () { return pick(lc0.apply(this, arguments)); };
}
function p2Enter() { if (!Progress.cur) Progress.loginGuest(); p2J(); G.part = 2; document.body.classList.add("p2"); }
function p2Leave() { G.part = 1; G.p2Peek = false; document.body.classList.remove("p2"); }

// ---- Part 2 math: unmastered facts first; Form A unlocks B and C together (formReady); a mastered operation lets the others sub in;
//      everything mastered -> three-term problems (E.triItem) with a ~3 s quick window ----
{ const setStop0 = setStop;
  setStop = function (op, stop) {
    if (G.part !== 2) { G.p2plan = null; return setStop0(op, stop); }
    const plan = E.p2Plan(o => Progress.opState(o), op); G.op = op; G.stop = stop; G.p2plan = plan;
    if (plan.mode === "tri") { G.st = Progress.opState(op); G.pool = Object.assign([], { p2tri: op }); G.poolKey = "p2tri:" + op; return; }
    G.st = plan.ops.length === 1 ? Progress.opState(plan.ops[0]) : Progress.opState("mixed");
    G.pool = E.p2Pool(plan.ops); G.poolKey = "p2:" + plan.ops.join(",");
  };
  const pick0 = E.pick, ap0 = E.answerPoints;
  E.pick = (st, pool, rng, key) => pool && pool.p2tri ? E.triItem(pool.p2tri, rng) : pick0(st, pool, rng, key);
  E.answerPoints = (ok, first, secs, tri) => ap0(ok, first, secs, tri || !!(G.cur && G.cur.f && G.cur.f.tri));
  const renderEq0 = renderEq;
  renderEq = function () {
    const c = G.cur; if (!c || !c.f || !c.f.tri) return renderEq0();
    const eq = $("#eq"), t = c.f.terms;
    eq.className = "m0 tri";
    eq.innerHTML = '<span class="n">' + t[0] + '</span><span class="op">' + t[1] + '</span><span class="n">' + t[2] + '</span><span class="op">' + t[3] + '</span><span class="n">' + t[4] + '</span><span class="op">=</span>' +
      '<span class="blank' + (c.entry === "" && !c.fixed ? " empty" : "") + (c.fixed ? " fixed" : "") + '" data-pos="3">' + esc(c.fixed ? c.fixed : c.entry) + "</span>";
    $("#tag").innerHTML = '<b class="t3">3 numbers</b> · left to right';
    fitEq();
  };
}

// ---- level numbers and names ----
{ const no0 = questLevelNo, name0 = questLevelName, range0 = mapRangeLabel, arc0 = arcLevel, next0 = arcTestNext;
  questLevelNo = function (stop, level) { if (G.part !== 2) return no0(stop, level); if (G.D && G.D.bike) return P2_BIKE_NO; return p2Plus(p2LevelNo(stop, Math.max(1, level || 1))); };
  questLevelName = function (stop, level) {
    if (G.part !== 2) return name0(stop, level);
    if (G.D && G.D.bike) return "Bike Hill";
    level = Math.max(1, level || 1);
    if (stop >= E.END_STOP) return P2_CASTLE[Math.min(4, level) - 1].name;
    const L = ARCADE_LAYOUTS[P2_ENGINE_AT[stop - 1]]["p2s" + stop + "l" + Math.min(level, 4)];
    return L ? L.baseTitle : P2_NAMES[stop - 1];
  };
  mapRangeLabel = function (stop) { if (G.part !== 2) return range0(stop); const a = p2LevelNo(stop, 1); return p2Plus(a) + "-" + p2Plus(a + 3); };
  arcLevel = function (stop, level) { if (G.part !== 2) return arc0(stop, level); return { engine: P2_ENGINE_AT[stop - 1], layout: "p2s" + stop + "l" + level }; };
  arcTestNext = function (layout) { if (!(layout && layout.p2)) return next0(layout); const s = layout.stop, lv = layout.level; if (lv < E.LEVELS) return { stop: s, level: lv + 1, p2: true }; return s < E.STOPS ? { stop: s + 1, level: 1, p2: true } : null; };
}

// ---- the four Part 2 engines, registered beside Part 1's (Part 1's own engines are not touched) ----
Object.assign(ARCADE_ENGINES, { p2climb: () => P2Climb, p2crossing: () => P2Crossing, p2runner: () => P2Runner, p2cave: () => P2Cave });
Object.assign(ARCADE_LAYOUTS, { p2climb: P2_CLIMB_LAYOUTS, p2crossing: P2_CROSSING_LAYOUTS, p2runner: P2_RUNNER_LAYOUTS, p2cave: P2_CAVE_LAYOUTS });
Object.assign(ARC_CTRL, {
  p2climb: { btn: "JUMP", hint: "← → walk · ↑ ↓ ladders · Space jump · P pause" },
  p2crossing: { hint: "Arrows / WASD row or hop one square (up = forward) · Space goes forward · P pause" },
  p2runner: { btn: "JUMP", duck: true, hint: "← → run · Space or ↑ jump · ↓ duck (run + ↓ = slide) · P pause" },
  p2cave: { dig: true, hint: "Arrows / WASD move · Z or Q dig left · X or E dig right · Space dig ahead · ↓ on a trapdoor drops · P pause" }
});
// Joe (voice, Dec 20): "Don't just say Bart got away every time. Be more creative... move the story along."
// Each Part 2 landmark gets its own short out-of-lives line; the big yellow letters on the frozen playfield match it.
// Barnacle Barge +5..+8: Bart stands up top throwing barrels, so the Barge lines mention him and his barrels.
const P2_LOST = {
  1: "Those harbor waters got rough!",
  2: "Bart's barrels pushed you back!",
  3: "Those icy floes got the best of you!",
  4: "The snowstorm caught up on the ridge!",
  5: "Bart's vault guards cornered you!",
  6: "The storm blew you back down the lighthouse!",
  7: "Those glowing wisps led you astray in the marsh!",
  8: "The canyon ledge gave way!",
  9: "The dungeon guards blocked the hall!",
  10: "So close to the tower window!"
};
const P2_LOST_RAIL = "Bart slipped down the rail with Rosabella!";   // +8 Bart's Rail
const P2_LOST_BANNER = { 1: ["ROUGH", "WATERS!"], 2: ["BART'S", "BARRELS!"], 3: ["ICY", "FLOES!"], 4: ["SNOWSTORM!"], 5: ["VAULT", "GUARDS!"],
  6: ["STORM", "WINDS!"], 7: ["LOST IN", "THE MARSH!"], 8: ["LEDGE", "GAVE WAY!"], 9: ["DUNGEON", "GUARDS!"], 10: ["SO", "CLOSE!"] };
const P2_LOST_RAIL_BANNER = ["BART", "SLIPPED!"];
const P2_DUEL_LOST = ["Bart dodged across the Great Hall!", "Bart scrambled up the staircase!", "Bart slipped along the castle wall!", "Bart bolted toward the drawbridge!"];
const P2_DUEL_LOST_BANNER = [["BART", "DODGED!"], ["UP THE", "STAIRS!"], ["ALONG", "THE WALL!"], ["TO THE", "BRIDGE!"]];
function p2LostLine(stop, level) { stop = stop || 1; level = Math.max(1, level || 1); if (stop === 2 && level === 4) return P2_LOST_RAIL; return P2_LOST[stop] || "Tough break!"; }
function p2AwayLines(stop, level) { stop = stop || 1; level = Math.max(1, level || 1); if (stop === 2 && level === 4) return P2_LOST_RAIL_BANNER; return P2_LOST_BANNER[stop] || ["TRY", "AGAIN!"]; }
function p2DuelLostLine(level) { return P2_DUEL_LOST[Math.max(1, Math.min(4, level || 1)) - 1]; }
Object.keys(ARCADE_LAYOUTS).filter(k => /^p2/.test(k)).forEach(eng => Object.keys(ARCADE_LAYOUTS[eng]).forEach(key => {
  const L = ARCADE_LAYOUTS[eng][key];
  L.baseTitle = L.baseTitle || L.title; L.title = "Level " + p2Plus(p2LevelNo(L.stop, L.level)) + ": " + L.baseTitle;
  if (L.winLine == null) L.winLine = "";
  L.awayLines = p2AwayLines(L.stop, L.level);   // Joe (voice, Dec 20): story lines per landmark instead of "Bart got away" every time
  if (L.level === 4) L.cardText = P2_CARD[L.stop - 1];
}));
{ const start0 = BGM.start; BGM.start = function (name, spd) { return start0.call(this, String(name || "").replace(/^p2/, ""), spd); }; }
// the runner's DUCK button on touch screens (above the JUMP bar); the arrow pad's down key ducks too
{ const fit0 = arcFit, scr0 = arcScreen;
  arcScreen = function (eng, key, test) {
    if (/^p2/.test(eng)) { const L = ARCADE_LAYOUTS[eng][key]; if (L && L.p2) { if (G.part !== 2) p2Enter(); } }
    const out = scr0(eng, key, test);
    const C = ARC_CTRL[eng], scr = document.getElementById("climbscr");
    if (scr && C && C.duck && !document.getElementById("duckb")) {
      const d = document.createElement("div"); d.className = "tc duckb"; d.id = "duckb"; d.setAttribute("aria-label", "Duck"); d.textContent = "DUCK"; scr.appendChild(d);
      const set = on => { if (ARC) { ARC.input.down = on; } d.classList.toggle("on", on); };
      d.addEventListener("pointerdown", e => { e.preventDefault(); try { d.setPointerCapture(e.pointerId); } catch (x) {} set(true); });
      ["pointerup", "pointercancel", "lostpointercapture"].forEach(ev => d.addEventListener(ev, () => set(false)));
      arcFit();
    }
    return out;
  };
  arcFit = function () {
    fit0();
    const d = document.getElementById("duckb"), j = document.getElementById("jumpb"); if (!d || !j) return;
    const r = j.getBoundingClientRect(), h = Math.max(48, r.height * 0.8);
    Object.assign(d.style, { left: r.left + "px", width: r.width + "px", height: h + "px", top: Math.max(4, r.top - h - 12) + "px", fontSize: Math.max(15, h * 0.3) + "px" });
  };
}
// out of lives in a Part 2 arcade: the landmark's own story line
{ const lost0 = arcadeLost;
  arcadeLost = function () {
    if (G.part !== 2) return lost0();
    hold("menu", true); cine(null);
    overlay('<div class="kick">' + esc(questLevelLabel(Progress.J.stop, Progress.J.level || 1)) + '</div><h1>Out of lives!</h1>' +
      "<p>" + esc(p2LostLine(Progress.J.stop, Progress.J.level || 1)) + " Back to your math for " + esc(questLevelLabel(Progress.J.stop, Progress.J.level || 1)) + " to earn more lives.</p>" +
      '<div class="btnrow"><button class="big secondary" data-act="map">Map</button><button class="big primary" data-act="stop">Math minute ▶</button></div>', "arclose");
  };
  const lvrex0 = lvRexDraw;
  lvRexDraw = function (cv) {   // the LEVEL CLEARED card: young Reginald, arms up
    if (G.part !== 2) return lvrex0(cv);
    if (!cv) return; const c = cv.getContext("2d"), W = LVREX_CV.w, H = LVREX_CV.h, fl = H - 2; c.clearRect(0, 0, W, H);
    c.fillStyle = "rgba(0,0,0,0.25)"; c.fillRect(W / 2 - 6, fl, 12, 1);
    P2Art.hero(c, ArcadeKit.SPR.cheer ? "cheer" : "jump", Math.round(W / 2 - 5), fl - 16, false);
  };
}

// ================= the West map (Part 2): west of Port Town, a left/right slide arrow switches maps =================
// Joe t529u: the art is painted in part2-map-part.js (p2WestArt). Joe 2026-12-14: Bike Hill moved to the East map ("Road to the next adventure..."),
// so the West route starts at the east edge (the road from Port Town) with Smoldering Docks first, and the marker is Grandpa Reginald.
const P2_MAP = { w: 400, h: 225 };
function p2MapSvg(stopNow, rexFrom, best) {
  const U = 4, W = P2_MAP.w * U, H = P2_MAP.h * U, P = p2mPx().map(p => [p[0] * U, p[1] * U]), J = p2J(), open = !!J.bike;
  let s = '<svg class="mapsvg p2map" viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="xMidYMid meet" shape-rendering="crispEdges" aria-label="West map">' +
    '<image href="' + p2WestArt() + '" width="' + W + '" height="' + H + '" style="image-rendering:pixelated"/>' + p2WestAmbSvg();
  const pts = [[P2M.enter[0] * U, P2M.enter[1] * U]].concat(P), bestStop = open ? Math.max(stopNow, best.done ? E.END_STOP : best.stop) : 0;
  mpTrail(pts).forEach(([x, y, leg]) => { if (x > W - 24) return; const done = leg <= bestStop; s += '<rect x="' + (x - 8) + '" y="' + (y - 8) + '" width="16" height="16" fill="' + MC.ink + '"/><rect x="' + (x - 4) + '" y="' + (y - 4) + '" width="8" height="8" fill="' + (done ? MC.gold : "#fcfcfc") + '"/>'; });
  P.forEach((p, i) => {
    const n = i + 1, ls = [1, 2, 3, 4].map(l => !open ? "locked" : mapLvState(n, l, best)), st = ls.every(x => x === "done") ? "done" : ls.every(x => x === "locked") ? "locked" : "front", cur = open && n === stopNow;
    const fill = st === "done" ? "#3fb04c" : st === "locked" ? "#9a9cb4" : MC.gold, a = p2LevelNo(n, 1), rng = p2Plus(a) + "-" + p2Plus(a + 3);
    s += '<g class="stop ' + st + (st === "done" ? " passed" : "") + (cur ? " cur" : "") + '" data-stop="' + n + '" role="button" ' + (st === "locked" ? 'aria-disabled="true" tabindex="-1"' : 'tabindex="0"') + ' aria-label="' + (st === "locked" ? "Locked: levels " : "Levels ") + rng + '" transform="translate(' + p[0] + " " + p[1] + ')">' +
      '<path class="hit" d="' + mpDisc(15) + '" fill="#000" fill-opacity="0"/>' + (st === "front" && !cur ? '<path class="ring" d="' + mpDisc(15) + '" fill="' + MC.gold + '" opacity=".4"/>' : "") +
      '<g class="scirc"><path d="' + mpDisc(13) + '" fill="' + MC.ink + '"/><path d="' + mpDisc(12) + '" fill="' + fill + '"/>' +
      (st === "done" ? '<text y="8" text-anchor="middle" class="snum" style="font-size:22px" fill="#fff">✓</text>' : '<text y="-5" text-anchor="middle" class="snum" fill="' + (st === "locked" ? "#4a4a62" : MC.ink) + '" style="font-size:' + (rng.length > 7 ? 10 : rng.length > 5 ? 11 : 12) + 'px">' + rng + "</text>" +
        (st === "locked" ? '<g transform="translate(0 10)" fill="#4a4a62"><rect x="-8" y="-4" width="4" height="12"/><rect x="4" y="-4" width="4" height="12"/><rect x="-8" y="-8" width="16" height="4"/><rect x="-12" y="4" width="24" height="16"/></g>'
          : [1, 2, 3, 4].map(l => { const x = (l - 2.5) * 20 - 6, on = ls[l - 1] === "done"; return '<rect x="' + x + '" y="9" width="12" height="12" fill="' + MC.ink + '"/><rect x="' + (x + 2) + '" y="11" width="8" height="8" fill="' + (on ? "#3fb04c" : "#f8ecc8") + '"/>'; }).join(""))) + "</g></g>";
  });
  // Joe t631u: label Reginald Ranger's house, so kids see the main character's name on the West map. A parchment plaque on the water
  // just below the docks and left of the houses on the east edge (Port Town's outskirts).
  s += p2HomeLabelSvg();
  // Reginald's Outfit Shop (bottom-left, same intuitive corner as East map) & Scoreboard Trophy (top-right, clear of all stops & EAST arrow)
  s += mapShopSvg({ h: P2_MAP.h, L: { shop: [8, 190] } });
  s += mapTrophySvg(W, [366, 18]);
  // the player's marker on the West map: Reginald in his currently equipped Part 2 outfit (with beard, hair, hats, capes & props)
  const at = P[Math.max(1, Math.min(stopNow || 1, E.END_STOP)) - 1], from = rexFrom && open && P[rexFrom - 1] ? P[rexFrom - 1] : at, rs = p2MarkerSprite();
  s += '<g id="rexm" class="p2gpa" style="transform:translate(' + from[0] + "px," + from[1] + 'px)" data-to="' + at[0] + "," + at[1] + '"><g class="rexbob" transform="translate(' + (-rs.dx) + " " + (-32 - rs.h - 24) + ')"><image href="' + rs.url + '" width="' + rs.w + '" height="' + rs.h + '" style="image-rendering:pixelated"/></g>' +
    '<g transform="translate(0 -52)" fill="' + MC.gold + '" stroke="' + MC.ink + '" stroke-width="4" paint-order="stroke"><rect x="-12" y="-4" width="24" height="4"/><rect x="-8" y="0" width="16" height="4"/><rect x="-4" y="4" width="8" height="4"/></g></g>';
  return s + "</svg>";
}
// Joe t631u: "REGINALD RANGER'S / HOUSE" plaque, art px on the 400x225 West map: box x 284-354, y 198-216 (clear of Stop 1, the EAST arrow, the trophy and the bezel)
function p2HomeLabelSvg() {
  const u = MAP_U, ink = MC.ink, x = 284, y = 198, w = 70, h = 18, cx = (x + w / 2) * u;
  return '<g class="p2homelbl" aria-label="Reginald Ranger\'s House" pointer-events="none">' +
    '<rect x="' + (x - 1) * u + '" y="' + (y - 1) * u + '" width="' + (w + 2) * u + '" height="' + (h + 2) * u + '" fill="' + ink + '"/>' +
    '<rect x="' + x * u + '" y="' + y * u + '" width="' + w * u + '" height="' + h * u + '" fill="#f8ecc8"/>' +
    '<rect x="' + (x + 1) * u + '" y="' + (y + 1) * u + '" width="' + (w - 2) * u + '" height="' + (h - 2) * u + '" fill="none" stroke="#d8c08a" stroke-width="' + u / 2 + '"/>' +
    '<text x="' + cx + '" y="' + ((y + h / 2 - 1) * u) + '" text-anchor="middle" class="snum" fill="' + ink + '" style="font-size:16px">REGINALD RANGER\'S</text>' +
    '<text x="' + cx + '" y="' + ((y + h - 2.5) * u) + '" text-anchor="middle" class="snum" fill="' + ink + '" style="font-size:16px">HOUSE</text></g>';
}
const P2_MARK = {};
function p2MarkerSprite() {   // young bearded Reginald in his equipped outfit, 5x cropped like mapRexSprite
  const k = typeof reginaldOutfit === "function" ? reginaldOutfit() : "r_classic";
  if (P2_MARK[k]) return P2_MARK[k];
  const CW = 28, CH = 32, cv = document.createElement("canvas"); cv.width = CW; cv.height = CH; const c = cv.getContext("2d");
  P2Art.hero(c, "stand", 9, 10, false, { outfit: k });
  const d = c.getImageData(0, 0, CW, CH).data; let x0 = CW, x1 = 0, y0 = CH, y1 = 0;
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) if (d[(y * CW + x) * 4 + 3]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1, big = document.createElement("canvas"); big.width = bw * 5; big.height = bh * 5; const b = big.getContext("2d"); b.imageSmoothingEnabled = false; b.drawImage(cv, x0, y0, bw, bh, 0, 0, bw * 5, bh * 5);
  return (P2_MARK[k] = { url: big.toDataURL(), w: bw * 5, h: bh * 5, dx: (14 - x0) * 5 });
}
// Joe 2026-12-14: Bike Hill sits on the East (Part 1) map once Pete is beaten and the ending with Mom has played: no number, the label
// "Road to the next adventure...". Winning it plays Grandpa's cabin scenes, then the map slides over to the West map.
const P2_ROAD_LABEL = "Road to the next adventure...", P2_ROAD_AT = [18, 126];   // art px on the East map, at Port Town's west edge
function p2RoadReady(r) { r = r || Progress.cur; const J1 = r && r.journey; return !!(J1 && (J1.done || (J1.best && J1.best.done))); }
function p2RoadSvg() {
  const u = MAP_U, x = P2_ROAD_AT[0] * u, y = P2_ROAD_AT[1] * u, done = !!(Progress.cur && Progress.cur.p2 && Progress.cur.p2.bike), fill = done ? "#3fb04c" : MC.gold, ink = MC.ink;
  const wheel = (cx) => '<path transform="translate(' + cx + ' 8)" d="' + mpDisc(4) + '" fill="' + ink + '"/><path transform="translate(' + cx + ' 8)" d="' + mpDisc(3) + '" fill="' + fill + '"/><rect x="' + (cx - 4) + '" y="4" width="8" height="8" fill="' + ink + '"/>';
  const bike = wheel(-16) + wheel(16) + '<path d="M-16 4h12v-4h4v-8h-8v-4h12v4h-4v8h12v4h-4v4h-4v-4h-16z" fill="' + ink + '"/><rect x="8" y="-16" width="4" height="12" fill="' + ink + '"/><rect x="4" y="-20" width="12" height="4" fill="' + ink + '"/><rect x="-12" y="-16" width="12" height="4" fill="' + ink + '"/>';
  const lx = 28 * u, ly = 104 * u, lw = 62 * u, lh = 15 * u;
  return '<g class="stop p2road ' + (done ? "done passed" : "front") + '" data-p2bike="1" role="button" tabindex="0" aria-label="' + P2_ROAD_LABEL + '">' +
    '<rect class="hit" x="' + (x - 64) + '" y="' + (ly - 8) + '" width="' + (lx + lw - x + 72) + '" height="' + (y + 64 - ly + 8) + '" fill="#000" fill-opacity="0"/>' +
    // Joe t535u: until Bike Hill is won the circle is a beacon: two glow rings ripple out and the circle swells gently (CSS transform/opacity only;
    // reduced motion: one steady highlight ring). The tap target (.hit above) never moves. Once won: the plain green done marker.
    '<g transform="translate(' + x + " " + y + ')">' + (done ? "" : '<path class="p2halo" d="' + mpDisc(15) + '" fill="' + MC.gold + '" opacity=".4"/>' +
      [1, 2].map(k => '<path class="p2glow g' + k + '" fill-rule="evenodd" d="' + mpDisc(18) + mpDisc(15) + '" fill="#fff6b0"/>').join("")) +
    '<g class="p2pulse"><g class="scirc"><path d="' + mpDisc(13) + '" fill="' + ink + '"/><path d="' + mpDisc(12) + '" fill="' + fill + '"/>' + bike + "</g></g></g>" +
    '<g class="p2roadlbl"><rect x="' + (lx - 4) + '" y="' + (ly - 4) + '" width="' + (lw + 8) + '" height="' + (lh + 8) + '" fill="' + ink + '"/><rect x="' + lx + '" y="' + ly + '" width="' + lw + '" height="' + lh + '" fill="' + MC.gold + '"/>' +
    '<text x="' + (lx + lw / 2) + '" y="' + (ly + 26) + '" text-anchor="middle" class="snum" fill="' + ink + '" style="font-size:13px">Road to the next</text>' +
    '<text x="' + (lx + lw / 2) + '" y="' + (ly + 50) + '" text-anchor="middle" class="snum" fill="' + ink + '" style="font-size:13px">adventure...</text></g></g>';
}
{ const svg0 = mapSvg, story0 = storyFor, map0 = mapScreen, pick0 = mapPickerOpen;
  mapSvg = function (opIdx, stopNow, rexFrom, bestStop, bestAt) { return G.part === 2 ? p2MapSvg(stopNow, rexFrom, bestAt) : svg0(opIdx, stopNow, rexFrom, bestStop, bestAt); };
  storyFor = function (J) {
    if (G.part !== 2) return story0(J);
    if (!J.done && !p2J().bike) return null;
    if (J.done) return null;
    if (J.stop === E.END_STOP) return { head: questLevelLabel(E.END_STOP, J.level || 1), text: P2_END_STORY };
    if (J.phase !== "math") return null;
    return { head: questLevelLabel(J.stop, J.level || 1), text: P2_STORY[J.stop - 1] };
  };
  mapPickerOpen = function (n, byKey) { if (G.part === 2 && !p2J().bike) return; return pick0(n, byKey); };
  mapScreen = function (rexFrom) {
    G.p2Proceed = false;
    if (G.part === 2 && !p2Unlocked() && !G.p2Peek) p2Leave();
    document.body.classList.toggle("p2", G.part === 2);
    const out = map0(rexFrom);
    const scr = document.querySelector(".cscreen.map"); if (!scr || !Progress.cur) return out;
    if (G.part === 2) {
      scr.classList.add("p2");
      const J = p2J(), bar = scr.querySelector(".mbar");
      if (!J.bike && bar) { bar.className = "mbar"; bar.innerHTML = '<div class="minfo"><b>West map preview</b> (teacher). Players open it by winning Bike Hill, the "' + P2_ROAD_LABEL + '" on the East map.</div><button class="big primary" data-act="p2-east">East map ▶</button>'; }
      else if (J.done && bar) { const i = bar.querySelector(".minfo"); if (i) i.innerHTML = "<b>Part 2 complete!</b> Reginald rescued Princess Rosabella."; const b = bar.querySelector("[data-act=ending-replay]"); if (b) { b.dataset.act = "p2-ending"; b.textContent = "Watch the ending ▶"; } }
      const mh = scr.querySelector(".mtop .mtitle"); if (mh) mh.textContent = "WEST";
    }
    if (G.part !== 2 && p2RoadReady()) {   // the East map: Bike Hill, "Road to the next adventure...", at Port Town's west edge
      const svg = scr.querySelector(".mapsvg"), rm = svg && svg.querySelector("#rexm");
      if (svg) { if (rm) rm.insertAdjacentHTML("beforebegin", p2RoadSvg()); else svg.insertAdjacentHTML("beforeend", p2RoadSvg()); }
      const bar = scr.querySelector(".mbar");
      if (bar && !(Progress.cur.p2 && Progress.cur.p2.bike)) { bar.className = "mbar"; bar.innerHTML = '<div class="minfo"><b>Quest complete!</b> A new road leads west out of Port Town...</div><button class="big primary" data-act="p2-bike">' + P2_ROAD_LABEL + ' ▶</button>'; }
    }
    if (p2Unlocked() || (G.part === 2 && G.p2Peek)) {   // the slide arrow: on the East map it points left (west), on the West map right (east)
      const west = G.part !== 2, a = document.createElement("button");
      a.className = "p2arrow " + (west ? "toWest" : "toEast"); a.dataset.act = west ? "p2-west" : "p2-east"; a.setAttribute("aria-label", west ? "Slide to the West map (Part 2)" : "Slide to the East map (Part 1)");
      a.innerHTML = west ? '<span class="ar">◀</span><span class="tx">WEST</span>' : '<span class="tx">EAST</span><span class="ar">▶</span>';
      (scr.querySelector(".mwrap") || scr).appendChild(a);
    }
    return out;
  };
}
function p2SlideTo(part) {   // slide the current map out, the other map in
  const w = document.querySelector(".cscreen.map .mapsvg"), dir = part === 2 ? 1 : -1;
  const go = () => { if (part === 2) p2Enter(); else p2Leave(); if (Progress.cur) { Progress.save(); Progress.sync(); } mapScreen(); const n = document.querySelector(".cscreen.map .mapsvg"); if (n && ANIM) { n.style.transform = "translateX(" + (-dir * 60) + "%)"; n.style.opacity = "0"; requestAnimationFrame(() => requestAnimationFrame(() => { n.style.transition = "transform .45s ease-out, opacity .45s"; n.style.transform = ""; n.style.opacity = ""; })); } };
  SFX.step();
  if (w && ANIM) { w.style.transition = "transform .35s ease-in, opacity .35s"; w.style.transform = "translateX(" + (dir * 60) + "%)"; w.style.opacity = "0"; setTimeout(go, 330); } else go();
}
// math-minute backdrops for the Part 2 landmarks (own canvas, so Part 1's scene cache is never touched)
{ const sync0 = syncScene;
  syncScene = function () {
    const on = G.part === 2 && G.screen !== "title";
    document.body.classList.toggle("p2", G.part === 2);
    let cv = document.getElementById("p2scene"); const work = document.getElementById("work");
    if (!on) { if (cv) cv.hidden = true; return sync0(); }
    sync0();
    if (!work) return;
    if (!cv) { cv = document.createElement("canvas"); cv.id = "p2scene"; cv.setAttribute("aria-hidden", "true"); const s0 = document.getElementById("scenecv"); work.insertBefore(cv, s0 ? s0.nextSibling : work.firstChild); }
    cv.hidden = false;
    const stop = Progress.cur ? Math.max(1, Math.min(E.END_STOP, Progress.J.stop || 1)) : 1, cw = work.clientWidth || 800, ch = work.clientHeight || 600, H = 170, W = Math.max(90, Math.min(420, Math.round(H * cw / ch)));
    const key = (G.D && G.D.bike ? "bike" : stop) + "|" + W; if (cv.dataset.k === key && cv.width === W) return; cv.dataset.k = key; cv.width = W; cv.height = H;
    p2PaintScene(cv.getContext("2d"), W, H, G.D && G.D.bike ? 0 : stop);
  };
}
function p2PaintScene(b, W, H, stop) {
  const R = (x, y, w, h, c) => { b.fillStyle = c; b.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }, band = (cols, y0, y1) => { const h = (y1 - y0) / cols.length; cols.forEach((c, i) => R(0, y0 + i * h, W, h + 1, c)); };
  const r = ArcadeKit.seeded(900 + stop);
  const SK = {
    0: [["#7cc4f2", "#9ad2f4", "#bfe2f2"], "#5aae48"], 1: [["#f0a060", "#d87850", "#9a5060"], "#1f5f6a"], 2: [["#5a7aa0", "#7a9ab8", "#a8c0d8"], "#1f4a6a"], 3: [["#bfe0f4", "#d8eefa", "#eef8ff"], "#1f4f8a"],
    4: [["#9fd0f0", "#b8e0f8", "#d0ecff"], "#e8f4ff"], 5: [["#0e1a2c", "#13223a", "#1a2c48"], "#4a5a72"], 6: [["#1a2440", "#2a3458", "#3a4470"], "#1a3048"], 7: [["#141a2a", "#1c2438", "#242e44"], "#24402e"],
    8: [["#2a1418", "#3a1c1c", "#4a2420"], "#34303a"], 9: [["#160c0c", "#1e1010", "#2a1414"], "#3a3236"], 10: [["#2a1a30", "#4a2a40", "#8a3a3a"], "#3a3040"], 11: [["#3a3040", "#4a4050", "#5a5060"], "#6a5a4a"] }[stop] || [["#7cc4f2", "#9ad2f4", "#bfe2f2"], "#5aae48"];
  band(SK[0], 0, H * 0.62); R(0, H * 0.62, W, H * 0.38, SK[1]);
  if (stop === 0) { b.fillStyle = "#5aae48"; b.beginPath(); b.moveTo(0, H * 0.75); b.quadraticCurveTo(W * 0.6, H * 0.2, W, H * 0.3); b.lineTo(W, H); b.lineTo(0, H); b.fill(); R(W * 0.78, H * 0.24, 22, 14, "#7a4a2a"); }
  if (stop === 1 || stop === 7) for (let i = 0; i < 8; i++) R(r() * W, H * 0.64 + r() * H * 0.3, 10, 1, "rgba(255,255,255,.3)");
  if (stop === 1) for (let i = 0; i < 6; i++) R(i * W / 6 + 4, H * 0.5, 18, H * 0.12, "#3a2a2a");
  if (stop === 2) { R(W * 0.2, H * 0.36, W * 0.6, H * 0.3, "#4f321b"); R(W * 0.48, H * 0.06, 3, H * 0.32, "#3a2a1a"); R(W * 0.38, H * 0.1, W * 0.24, H * 0.18, "#e8e0c8"); }
  if (stop === 3 || stop === 4) for (let i = 0; i < 10; i++) R(r() * W, H * 0.66 + r() * H * 0.28, 16, 5, "#f4faff");
  if (stop === 4 || stop === 3) { b.fillStyle = "#e8f4ff"; for (let i = 0; i < 4; i++) { const x = i * W / 3; b.beginPath(); b.moveTo(x - 20, H * 0.62); b.lineTo(x + 20, H * 0.2 + (i % 2) * 20); b.lineTo(x + 60, H * 0.62); b.fill(); } }
  if (stop === 5 || stop === 9) for (let y = H * 0.62; y < H; y += 10) for (let x = (y / 10 % 2) * 8; x < W; x += 16) R(x, y, 15, 9, stop === 5 ? "#9fd3f0" : "#7a4a3a");
  if (stop === 6) { R(W * 0.45, H * 0.12, 16, H * 0.5, "#f4f0e8"); R(W * 0.45, H * 0.3, 16, 6, "#c0392b"); R(W * 0.44, H * 0.06, 18, 8, "#ffd23f"); b.fillStyle = "rgba(255,240,160,.18)"; b.beginPath(); b.moveTo(W * 0.46, H * 0.1); b.lineTo(0, 0); b.lineTo(0, H * 0.3); b.fill(); }
  if (stop === 7) for (let i = 0; i < 9; i++) R(r() * W, H * 0.3 + r() * H * 0.3, 2, 2, "#b8ffd8");
  if (stop === 8) { for (let i = 0; i < 6; i++) R(i * W / 6, H * 0.5 - (i % 3) * 10, W / 6 - 2, H * 0.5, "#2a2630"); for (let i = 0; i < 8; i++) R(r() * W, H * 0.9 + r() * 10, 6, 2, "#ff7a1a"); }
  if (stop === 9 || stop === 10) for (let i = 0; i < 3; i++) { const x = W * (0.2 + i * 0.3); R(x, H * 0.3, 3, 8, "#5a3a1a"); R(x - 1, H * 0.26, 5, 5, "#ff9a2a"); }
  if (stop === 10) { R(W * 0.4, 0, W * 0.2, H * 0.62, "#4a4050"); R(W * 0.47, H * 0.2, 8, 12, "#ffe9a8"); }
  if (stop === 11) { for (let x = 0; x < W; x += 30) { R(x + 8, H * 0.1, 10, H * 0.3, "#a8323a"); R(x + 8, H * 0.1, 10, 3, "#ffd23f"); } for (let y = H * 0.62; y < H; y += 12) for (let x = (y / 12 % 2) * 12; x < W; x += 24) R(x, y, 12, 12, "#8a7a6a"); }
}

// ================= Bike Hill (the bridge from Part 1) and the Castle Duel: both run on the duel engine =================
let P2_DUEL_ORIG = null;
function p2SwapDuel(list) {
  if (!P2_DUEL_ORIG) P2_DUEL_ORIG = DUEL_LEVELS.slice();
  const tri = list[0].key !== "bike" && E.p2Plan(o => Progress.opState(o), "mixed").mode === "tri";
  const k = tri ? 1.5 : 1;   // three-number problems get 1.5x the time at every speed step
  DUEL_LEVELS.splice(0, DUEL_LEVELS.length, ...list.map(L => Object.assign({}, L, { SPIN_SECS: +(L.SPIN_SECS * k).toFixed(2), STRIKE_SECS: +(L.STRIKE_SECS * k).toFixed(2), CLASH_SECS: +(L.CLASH_SECS * k).toFixed(2), FLIP_SECS: +(L.FLIP_SECS * k).toFixed(2) })));
}
function p2RestoreDuel() { if (P2_DUEL_ORIG) { DUEL_LEVELS.splice(0, DUEL_LEVELS.length, ...P2_DUEL_ORIG); P2_DUEL_ORIG = null; } }
Object.assign(DUEL_LAND, { hall: 186, stairs: 196, wall: 194 });
Object.assign(DUEL_EDGE, { hall: 161, stairs: 177, wall: 177, bridge: 193 });
{ const ss0 = setStop; setStop = function (op, stop) { return ss0(G.part === 2 && (G.p2bikeArm || (G.D && G.D.bike)) ? "mixed" : op, stop); }; }
Object.defineProperty(Progress, "J", { configurable: true, get() { if (G.part === 2) { if (G.p2bikeArm || (G.D && G.D.bike)) return P2_BIKE_J; return p2J(this.cur); } return this.cur.journey; } });
function p2BikeStart(test, scr) {
  p2Enter(); arcCleanup(); overlay(null); cine(null); if (!test) ARCT = null;
  if (test) { ARCT = null; if (!DUELT) DUELT = { snap: JSON.stringify(Progress.cur) }; DUELT.lv = 1; DUELT.p2 = true; DUELT.bike = true; }
  P2_BIKE_J.best.done = !!p2J().bike || !!test;   // the per-move duel points pay on the first climb only
  G.p2bikeArm = true; p2SwapDuel([P2_BIKE, P2_BIKE, P2_BIKE, P2_BIKE]);
  duelScreen({ lv: 4 });
  G.p2bikeArm = false;
  if (!G.D) { p2RestoreDuel(); return; }
  G.D.bike = true; G.D.p2 = true; G.D.test = !!test; document.body.classList.add("bikeduel");
  G.D.cv.height = P2_BIKE_H; duelFit(); duelHeader(); duelHint(); syncScene();
  // Joe t548u: four screens of real hill physics (P2_BK below), not the duel's steps
  G.D.bk = { scr: Math.max(1, Math.min(4, scr || 1)), x: -18, v: 0, dist: 0, q: [], wait: 0, lab: null, tilt: 0 };
  G.D.phase = "enter"; duelAnim("enter", 110, p2BikeGo);
}
{ const scr0 = duelScreen, stop0 = duelStop, head0 = duelHeader, hint0 = duelHint, lose0 = duelLose, win0 = duelWin, out0 = duelOut, tend0 = duelTestEnd, msg0 = setMsg, draw0 = duelDraw;
  duelScreen = function (opts) {
    if (G.part !== 2 || G.p2bikeArm) return scr0(opts);
    p2SwapDuel(P2_CASTLE); scr0(opts);
    if (!G.D) { p2RestoreDuel(); return; }
    G.D.p2 = true; duelHeader(); duelHint();
  };
  duelStop = function (keepTest) { stop0(keepTest); p2RestoreDuel(); document.body.classList.remove("bikeduel"); };
  duelHeader = function () { head0(); const D = G.D; if (D && D.bike) { $("#h-level").textContent = ""; $("#h-lvname").textContent = "Bike Hill"; } };
  duelHint = function () { const D = G.D; if (D && D.bike) return setMsg("Every right answer pushes the bike up the hill. Keep answering or Rex rolls back!", "good"); return hint0(); };
  duelLose = function () {
    const D = G.D; if (!(D && D.bike)) return lose0();
    return p2BikeLose();
  };
  duelWin = function () {
    const D = G.D; if (!(D && D.p2)) return win0();
    G.cur = null; renderEq(); SFX.win();
    if (D.bike) return p2BikeTop();
    D.phase = "win"; setMsg("Splash! Bart tumbled into the moat! Rosabella is free!", "quick");
    duelAnim("win", 170, () => {
      D.phase = "done"; hold("menu", true); confetti(innerWidth / 2, innerHeight / 3, 60);
      if (DUELT) { duelStop(true); return p2Cine(P2_SCENES.ending, () => { duelTestRestore(); arcTestMenu(); }, { end: true }); }
      Progress.earn(E.PTS.MISSION, "mission", false);   // (the earn wrapper makes this "mission2": paid once, Part 2 only)
      { const J = Progress.J; if (J.stop === E.END_STOP && !J.done) E.nextJourney(J); Progress.save(); Progress.sync(); }
      duelStop(); p2Cine(P2_SCENES.ending, () => mapScreen(), { end: true });
    });
  };
  duelOut = function () {
    if (G.part !== 2 || DUELT) return out0();
    duelStop(); hold("menu", true);
    afterSafe(() => overlay('<div class="kick">' + esc(questLevelLabel(E.END_STOP, Progress.J.level || 1)) + '</div><h1>Out of lives!</h1><p>' + esc(p2DuelLostLine(Progress.J.level || 1)) + ' A math minute earns more lives, then the duel starts over at ' + esc(questLevelLabel(E.END_STOP, 1)) + '.</p>' +
      '<div class="btnrow"><button class="big secondary" data-act="map">Map</button><button class="big primary" data-act="stop">Math minute ▶</button></div>', "duelout"));
  };
  duelTestEnd = function (won) {
    if (!(DUELT && DUELT.p2)) return tend0(won);
    const lv = DUELT.lv || 1, best = G.D ? G.D.best : lv, bike = !!DUELT.bike;
    duelStop(); hold("menu", true);
    overlay('<div class="kick">Arcade Test · ' + (bike ? "Bike Hill" : P2_END_NAME) + "</div><h1>" + (won ? "Cleared!" : "Out of lives") + "</h1><p>" + (won ? "Test run: no points, nothing saved." : "In the real game this sends Reginald back to the math round, then the duel starts over.") + "</p>" +
      '<div class="btnrow"><button class="big primary" data-act="p2-arctest" data-stop="' + (bike ? 0 : E.END_STOP) + '" data-level="' + (won ? 1 : Math.max(1, best)) + '">Play again</button><button class="big secondary" data-act="arctest">Arcade Test menu</button><button class="big secondary" data-act="title">Title</button></div>', "arctestend");
  };
  // what the duel says, in Part 2's words
  const words = t => {
    const D = G.D; if (!t || !D || !D.p2) return t;
    if (D.bike) return String(t).replace("Pete strikes!", "Rex rolls back!").replace("Pete steps back.", "Up the hill!").replace("🤸 Flip! 3 in a row, fast!", "🚴 Wheelie! 3 fast in a row!").replace("🌀 Spin move!", "🚴 Pedal power!")
      .replace("⚔️ Strike!", "🚴 Pedal!").replace("🛡️ Clash!", "Holding steady").replace("pushes Pete back", "moves you up").replace(/Pete/g, "the hill").replace(/Rex/g, "Rex");
    if (t === "Pete got away this time!") return p2DuelLostLine(D.lv || Progress.J.level || 1);
    return String(t).replace(/Pirate Pete/g, "Barnacle Bart").replace(/Pete/g, "Bart").replace(/Rex/g, "Reginald").replace(/the lagoon/g, "the moat").replace("tumbled down the hill", "tumbled down");
  };
  setMsg = function (t, cls) { return msg0(words(t), cls); };
  duelDraw = function () {
    const D = G.D; if (!D || !D.p2) return draw0();
    if (D.bike) return p2BikeDraw();
    const K = ArcadeKit, S0 = K.SPR, spr0 = K.spr, paint0 = K.paintRex, away0 = K.drawAwayTitle, bub0 = duelBubble, lab0 = duelLabel;
    const isBart = s => s === P2Art.BART || s === P2Art.BART_RUN || (s && s.length === 3 && s[0] === P2Art.BART[0]);
    K.SPR = Object.assign({}, S0, { cap: P2Art.BART, capRun: P2Art.BART_RUN, parrot: ["."], parrot2: ["."], hat: ["rrrrr", ".rrr."] });
    K.spr = (b, s, x, y, flip, pal) => spr0(b, s, x, y, flip, isBart(s) ? P2Art.BART_PAL : s === K.SPR.hat ? { r: "#c0392b" } : pal);
    K.paintRex = (c, s, x, y, flip, opt) => P2Art.heroSprite(c, s, x, y, flip, Object.assign({ noHand: true }, opt || {}));
    K.drawAwayTitle = (b, W, t, H) => { const D = G.D; away0(b, W, t, H, D && D.bike ? ["TRY", "AGAIN!"] : P2_DUEL_LOST_BANNER[Math.max(1, Math.min(4, (D && D.lv) || Progress.J.level || 1)) - 1]); };
    duelBubble = (b, x, y, text) => bub0(b, x, y, /MOTHER/.test(text || "") ? "HAR HAR! BACK TO\nYER CABIN, LAD!" : /RUBY/.test(text || "") ? "" : text);
    duelLabel = (b, text, y, col, small) => lab0(b, String(text).replace("PETE", "BART"), y, col, small);
    try { draw0(); } finally { K.SPR = S0; K.spr = spr0; K.paintRex = paint0; K.drawAwayTitle = away0; duelBubble = bub0; duelLabel = lab0; }
    // the drawbridge win: Rosabella runs out of the gate to Reginald
    const a = D.anim, L = DUEL_LEVELS[D.lv - 1];
    if (L && L.key === "bridge" && (D.phase === "win" || D.phase === "done")) {
      const t = a && a.kind === "win" ? a.t : 170, b = D.b, gx = 20, rx = duelX(L.FWD_WIN) - DUEL_GAP - 14, px = t < 40 ? gx : Math.min(rx, gx + (t - 40) * 1.6);
      if (t > 30) P2Art.princess(b, px, DUEL_DECK, t > 110, false);
      if (t > 110) duelBubble(b, px, DUEL_DECK - 22, "MY HERO!");
    }
  };
}
// the castle stages (224 x 96, floor at DUEL_DECK)
function p2BgHall(b, f) {
  const R = (x, y, w, h, c) => duelRect(b, c, x, y, w, h);
  R(0, 0, DUEL_W, DUEL_H, "#4a4050"); for (let y = 0; y < DUEL_DECK; y += 8) for (let x = (y / 8 % 2) * 8; x < DUEL_W; x += 16) R(x, y, 15, 7, "#544a5c");
  for (const x of [30, 100, 170]) { R(x, 8, 18, 34, "#a8323a"); R(x, 8, 18, 3, "#ffd23f"); R(x + 7, 18, 4, 10, "#ffd23f"); R(x + 2, 42, 4, 4, "#a8323a"); R(x + 12, 42, 4, 4, "#a8323a"); }
  for (const x of [66, 136, 206]) { R(x, 26, 3, 8, "#5a3a1a"); const k = (f >> 3) & 1; R(x - 1, 21 - k, 5, 5, "#ff9a2a"); R(x, 19 - k, 3, 3, "#ffd23f"); }
  for (let x = 0; x < DUEL_W; x += 12) R(x, DUEL_DECK, 12, DUEL_H - DUEL_DECK, (x / 12) % 2 ? "#d8d0c0" : "#3a3440");
  R(0, DUEL_DECK, DUEL_W, 1, "#1a1620");
}
function p2BgStairs(b, f) {
  const R = (x, y, w, h, c) => duelRect(b, c, x, y, w, h);
  R(0, 0, DUEL_W, DUEL_H, "#3e3848"); for (let i = 0; i < 12; i++) R(110 + i * 9, 56 - i * 5, 120, 5, i % 2 ? "#6a6070" : "#5a5262"); for (let i = 0; i < 12; i++) R(116 + i * 9, 56 - i * 5, 14, 5, "#a8323a");
  R(20, 10, 40, 30, "#2a2430"); R(24, 14, 32, 22, "#6a8ab8"); R(39, 14, 2, 22, "#2a2430"); R(24, 24, 32, 2, "#2a2430");
  R(0, DUEL_DECK, DUEL_W, DUEL_H - DUEL_DECK, "#5a5262"); R(0, DUEL_DECK, DUEL_W, 2, "#7a7082"); R(30, DUEL_DECK + 2, 170, 4, "#a8323a");
}
function p2BgWall(b, f) {
  const R = (x, y, w, h, c) => duelRect(b, c, x, y, w, h);
  duelSkyBand(b, ["#7cc4f2", "#93d0f3", "#acdcf2", "#c8e6ee"], 12); R(0, 48, DUEL_W, 20, "#7aa060"); duelClouds(b, f, 12);
  R(176, 0, 34, DUEL_DECK, "#6a6070"); R(172, 0, 42, 6, "#7a7082"); R(186, 14, 14, 16, "#2a2430");
  P2Art.princess(b, 193, 30, ((f >> 5) & 1) === 1, true);   // Rosabella watching from the tower window
  if (((f >> 6) & 3) === 0) duelBubble(b, 170, 14, "BE CAREFUL!");
  R(0, DUEL_DECK, DUEL_W, DUEL_H - DUEL_DECK, "#6a6070"); for (let x = 0; x < DUEL_W; x += 16) R(x, DUEL_DECK - 8, 10, 8, "#7a7082"); R(0, DUEL_DECK, DUEL_W, 2, "#8a8092");
  for (let y = DUEL_DECK + 8; y < DUEL_H; y += 8) for (let x = (y / 8 % 2) * 8; x < DUEL_W; x += 16) R(x, y, 15, 1, "#5a5262");
}
function p2BgBridge(b, f) {
  const R = (x, y, w, h, c) => duelRect(b, c, x, y, w, h);
  duelSkyBand(b, ["#f6b25a", "#e88a5a", "#c86a5a", "#9a5a6a"], 18); duelClouds(b, f, 10);
  R(0, 6, 34, DUEL_DECK - 6, "#6a6070"); for (let x = 0; x < 34; x += 8) R(x, 2, 5, 4, "#6a6070"); R(8, 30, 20, DUEL_DECK - 30, "#2a2430");   // the castle gate
  duelWaves(b, f, 70, "#2a5a6a", "#1f4a5a", "#9fd3e0");   // the moat
  R(34, DUEL_DECK, 160, 6, "#8a5a2b"); for (let x = 34; x < 194; x += 8) R(x, DUEL_DECK, 1, 6, "#5a3a1a"); R(34, DUEL_DECK + 6, 160, 1, "#3a2a1a");
  R(36, 20, 1, DUEL_DECK - 20, "#3a3a3a"); R(190, 20, 1, DUEL_DECK - 20, "#3a3a3a");   // the chains
}
Object.assign(DUEL_BG, { hall: p2BgHall, stairs: p2BgStairs, wall: p2BgWall, bridge: p2BgBridge });
// ================= Bike Hill, Joe t548u: four screens, each steeper, with real hill physics =================
// Joe t554u: the story moves WEST here, so the whole climb is right to left. The physics below still counts x from the bottom of the hill
// (x = 0 at the bottom, growing toward the flat top); p2BikeDraw mirrors the picture (screen x = 224 - x), so the road starts at the
// bottom RIGHT and the flat top (and Grandpa's house) is at the LEFT. Text is drawn after the mirror, so it reads normally.
// Rex's place is x (px) and his speed v (px per frame, along the road). Every frame gravity pulls him back down the slope (a little on
// hill 1, clearly more on each hill after), a little drag slows him, and each right answer adds a push that eases in over EASE frames
// (quicker answers push harder; 3 quick ones in a row = a wheelie, the biggest push). A wrong answer is a small nudge back, and 6 s with
// no answer just brings the next problem (no push). The road curves up from the bottom right and rounds out to a flat at the left: reaching
// the flat wins the hill and Rex pedals off the left edge by himself; the next, steeper hill opens with him riding in from the bottom right.
// If he rolls back past LOSEX he has "let go of the pedals": runaway (fast, speeding up, pedals spin backward) off the RIGHT edge, then he
// comes in on the LEFT of the PREVIOUS hill just below its flat top, still rolling back (hill 1: starts over). No lives lost.
// Grandpa's house: "You made it! Click to start Part 2!" -> p2GoTitle({ test }) (the Part 2 title, then Rex arrives at Grandpa's).
// Tuning (Joe t554u, simulated, 1 in 10 wrong): comfortable answer pace per hill ~3 s, 2.5 s, 2 s, 1.75 s; each hill rolls back faster.
const P2_BIKE_TOP = 18, P2_BIKE_H = 150 + P2_BIKE_TOP;   // the bike scene is taller than the duel scenes so hill 4 can run the full width; Joe: an extra sky strip on top
// (P2_BIKE_TOP px) holds the BIKE HILL header and the hill meter, so the problem board sits below them and never covers them
const P2_BK_SCR = [
  // rise = how high the road climbs; x0/ramp = where it curves up from the bottom, out = the round-off into the flat top; g = pull back; push = one answer's push
  // Joe t582u "way too easy": hill 1 25% harder, 2 50%, 3 75%, 4 100% (simulated: about 8, 10, 13, 14 right answers at a steady ~2 s pace; stronger pull back, smaller pushes)
  { rise: 30, x0: -30, ramp: 70, out: 44, g: 0.0010, push: 0.476, flat: 168, sign: ["TO GRANDPA'S", "HOUSE"], sx: 70, arrow: true },
  { rise: 46, x0: -30, ramp: 70, out: 44, g: 0.0040, push: 0.77, flat: 168, sign: ["KEEP", "GOING!"], sx: 70 },
  { rise: 64, x0: -30, ramp: 70, out: 44, g: 0.0048, push: 0.825, flat: 168, sign: ["HALF WAY", "THERE!"], sx: 70 },
  { rise: 74, x0: -30, ramp: 70, out: 50, g: 0.0063, push: 0.892, flat: 152, sign: ["HOME OF", "REGINALD", "RANGER"], sx: 146, top: true }];
const P2_BK = { DRAG: 0.02, START: 44, LOSEX: 20, EASE: 16, BASE: 128, BACK: 0.2, STOP: 182, BACKIN: 14, BACKV: 0.6, RUNACC: 0.1, RUNMAX: 4.4, GONE: -40,
  MULT: { flip: 1.45 } };
function p2BkPath(scr) {   // the road on a screen: height and slope (0-1 of the steepest part) for x = -64 .. 288
  const S = P2_BK_SCR[scr - 1]; if (S.tab) return S.tab;
  const n = 353, sf = new Float32Array(n), y = new Float32Array(n), sm = u => u * u * (3 - 2 * u); let h = 0;
  for (let i = 0; i < n; i++) { const x = i - 64; sf[i] = x < S.x0 ? 0 : x < S.x0 + S.ramp ? sm((x - S.x0) / S.ramp) : x < S.flat - S.out ? 1 : x < S.flat ? sm((S.flat - x) / S.out) : 0; h += sf[i]; y[i] = h; }
  for (let i = 0; i < n; i++) y[i] = P2_BK.BASE - y[i] / h * S.rise;
  return (S.tab = { sf, y, k: S.rise / h });
}
// Joe t576u: the bike scene fills the whole play panel edge to edge. The canvas is sized to the panel: on a wide panel it is wider than the
// 224-wide hill (E extra columns each side: the flat top runs on off the left edge, the bottom road on off the right), on a tall panel the extra
// is sky above. OY = where the hill's top row sits in the canvas (below the header strip), so the hill sits just above the message and progress bar.
function p2BkE() { const L = G.D && G.D.bkL; return L ? L.E : 0; }
function p2BikeFit() {
  const D = G.D, wrap = document.getElementById("duelwrap"), cv = document.getElementById("duelcv"), st = $("#stage"), pl = $("#plaque"); if (!D || !wrap || !cv || !st) return;
  document.body.classList.add("bikeduel"); wrap.style.width = ""; wrap.style.height = "";
  const sr = st.getBoundingClientRect(), tops = [$("#msg"), $("#conq")].filter(e => e && e.offsetHeight).map(e => e.getBoundingClientRect().top);
  const bo = tops.length ? Math.max(0, sr.bottom - Math.min(...tops) + 4) : 0, stW = Math.max(200, sr.width), stH = Math.max(150, sr.height);
  const sc = Math.min(stW / DUEL_W, (stH - bo) / P2_BIKE_H), E = Math.max(0, Math.round((stW / sc - DUEL_W) / 2)), CW = DUEL_W + 2 * E, CH = Math.max(P2_BIKE_H, Math.round(stH / sc));
  const OY = Math.max(P2_BIKE_TOP, Math.round(CH - bo / sc - (P2_BIKE_H - P2_BIKE_TOP)));
  if (cv.width !== CW) cv.width = CW; if (cv.height !== CH) cv.height = CH; if (D.b) D.b.imageSmoothingEnabled = false;
  const s = stW / CW; D.bkL = { E, CW, CH, OY, s };
  if (pl) { pl.style.width = Math.round(92 * s) + "px"; pl.style.height = Math.round(30 * s) + "px"; pl.style.top = Math.round((P2_BIKE_TOP + 3) * s) + "px"; }
}
function p2BkY(T, x) { const u = Math.max(-64, Math.min(287.999, x)) + 64, i = Math.floor(u), f = u - i; return T.y[i] * (1 - f) + T.y[i + 1] * f; }
function p2BkSf(T, x) { return T.sf[Math.max(0, Math.min(352, Math.round(x) + 64))]; }
function p2BikeGo() { const D = G.D, k = D && D.bk; if (!k) return; k.x = P2_BK.START; k.v = 0; k.q = []; k.wait = 0; D.phase = "fight"; D.run = []; duelHeader(); duelNext(); }
function p2BikeMove(move) {   // an answer (or a timeout) on Bike Hill: a push, a small slip back, or nothing
  const D = G.D, k = D.bk, S = P2_BK_SCR[k.scr - 1], c = G.cur, ans = c ? E.answerOf(c.f, c.pos) : ""; G.busy = true;
  const st = { flip: "flips", spin: "spins", rex: "strikes", clash: "clashes", pete: "hits", timeout: "timeouts" }[move]; if (st && move !== "timeout") D.stats[st]++;
  const ok = move === "flip" || move === "spin" || move === "rex" || move === "clash", secs = G.lastSecs || 2, pace = Math.max(0.7, Math.min(1.4, 1.6 - 0.25 * secs));
  const dv = ok ? S.push * (move === "flip" ? P2_BK.MULT.flip : pace) : move === "pete" ? -S.push * P2_BK.BACK : 0;   // quicker answers push harder (never shown as seconds)
  if (dv) k.q.push([P2_BK.EASE, dv / P2_BK.EASE]);
  k.wait = ok ? 18 : 48;   // frames the answer stays up before the next problem (the bike keeps moving meanwhile)
  if (move === "flip") { k.tilt = 40; SFX.flip(); } else if (ok) SFX.swish(); else if (move === "pete") { SFX.log.push("bump"); SFX.bump(); }
  k.lab = { text: { flip: "WHEELIE!", spin: "PEDAL POWER!", rex: "PEDAL!", clash: "PEDAL!", pete: "OOPS!", timeout: "TOO SLOW!" }[move] || "", col: ok ? "#9ff07a" : "#ff8a6a", t: 50 };
  setMsg(move === "flip" ? "🚴 Wheelie! 3 quick answers in a row: a big push!" : move === "spin" ? "🚴 Pedal power! A strong push." : ok ? "🚴 Pedal! Quicker answers push harder." :
    move === "pete" ? "✗ The answer is " + ans + ". The bike slips back a little." : "⏰ The answer is " + ans + ". Keep pedaling!", ok ? "quick" : "bad");
  duelTimer();
}
function p2BikePhys() {   // one 60 fps frame of Bike Hill
  const D = G.D, k = D && D.bk; if (!k || holds.has("pause")) return;
  const S = P2_BK_SCR[k.scr - 1], T = p2BkPath(k.scr), a = D.anim, x0 = k.x;
  if (k.lab && --k.lab.t <= 0) k.lab = null; if (k.tilt > 0) k.tilt--;
  let ev = null;
  if (D.phase === "enter") { if (a && a.kind === "enter") { const u = Math.min(1, a.t / 80); const xs = -18 - p2BkE(); k.x = xs + (P2_BK.START - xs) * (1 - (1 - u) * (1 - u)); } }
  else if (D.phase === "fight") {
    let add = 0; k.q = k.q.filter(p => { add += p[1]; return --p[0] > 0; });
    const sf = p2BkSf(T, k.x), sl = sf * T.k;
    k.v = Math.max(-3, Math.min(3, (k.v + add - S.g * sf) * (1 - P2_BK.DRAG))); k.x += k.v / Math.sqrt(1 + sl * sl);   // v is speed ALONG the road (slower across, on the steep parts)
    if (k.wait > 0 && --k.wait === 0 && G.busy && D.phase === "fight") duelNext();
    if (k.x >= S.flat) ev = k.scr >= 4 ? "top" : "screen"; else if (k.x < P2_BK.LOSEX && k.v < 0) ev = "lose";
  }
  else if (D.phase === "scrwin") { k.v += (1.4 - k.v) * 0.05; k.x += k.v; if (k.x > DUEL_W + p2BkE() + 20) ev = "next"; }
  else if (D.phase === "reenter") {   // back on the previous hill, coming in from the left edge with his momentum, still rolling backward
    const x1 = S.flat - P2_BK.BACKIN; k.v = Math.min(k.v * 0.965, -P2_BK.BACKV); k.x += k.v;
    if (k.x <= x1) { k.x = x1; ev = "rolled"; }
  }
  else if (D.phase === "lose") { k.v = Math.max(-P2_BK.RUNMAX, Math.min(k.v, -0.8) - P2_BK.RUNACC); k.x += k.v; if (k.x < P2_BK.GONE - p2BkE()) ev = "gone"; }   // runaway: no drag, speeding up
  else if (D.phase === "win" || D.phase === "done") { const want = k.x < P2_BK.STOP - 14 ? 0.9 : Math.max(0, (P2_BK.STOP - k.x) * 0.06); k.v += (want - k.v) * 0.12; k.x += k.v; }
  if (D.phase !== "fight" && D.phase !== "lose" && D.phase !== "reenter") k.v = k.x - x0;
  k.dist += k.x - x0; k.ped = (k.ped || 0) + (k.x - x0) / 3 * (D.phase === "lose" ? 1.6 : 1);   // the pedals turn forward going up and spin BACKWARD rolling down
  if (ev === "top") duelWin(); else if (ev === "screen") p2BikeScreenWon(); else if (ev === "lose") p2BikeLose(); else if (ev === "next") p2BikeNextScreen(); else if (ev === "gone") p2BikeGone();
  else if (ev === "rolled") { D.phase = "fight"; k.q = []; k.wait = 0; D.run = []; duelNext(); }
}
function p2BikeScreenWon() {
  const D = G.D, k = D.bk; D.phase = "scrwin"; G.cur = null; G.busy = true; k.q = []; k.wait = 0; renderEq(); SFX.level(); if (D.stats) D.stats.levels++;
  k.v = Math.max(k.v, 0.6); k.lab = { text: k.scr === 3 ? "ONE MORE HILL!" : "NICE! KEEP GOING!", col: "#ffd23f", t: 100 };
  setMsg(k.scr === 3 ? "Over the top! One more hill, the steepest one!" : "Over the top! " + (4 - k.scr) + " more hills to Grandpa's.", "quick");
}
function p2BikeNextScreen() { const D = G.D, k = D.bk; k.scr++; k.x = -18; k.v = 0; k.dist = 0; D.phase = "enter"; duelHeader(); duelHint(); duelAnim("enter", 110, p2BikeGo); }
function p2BikeLose() {   // Joe t554u: he let go of the pedals: runaway down the hill and off the RIGHT edge with his momentum
  const D = G.D, k = D && D.bk; if (!k) return;
  D.phase = "lose"; D.anim = null; G.cur = null; G.busy = true; k.q = []; k.wait = 0; renderEq(); SFX.bump(); if (D.stats) D.stats.restarts++;
  k.lab = { text: "WHOA!", col: "#ff8a6a", t: 90 };
  setMsg("", "");   // Joe t571u: no explanation; the picture (and the big WHOA!) says it
}
function p2BikeGone() {   // he is off the right edge: the previous hill appears (he comes in from its LEFT side, below the flat top); hill 1 starts over
  const D = G.D, k = D.bk; k.dist = 0;
  if (k.scr > 1) { k.scr--; k.x = DUEL_W + p2BkE() + 16; D.phase = "reenter"; D.anim = null; k.lab = { text: "BACK TO HILL " + k.scr + "!", col: "#ff8a6a", t: 110 }; duelHeader(); return; }
  k.lab = { text: "TRY AGAIN!", col: "#ffd23f", t: 80 }; k.x = -18; k.v = 0; D.phase = "enter"; duelAnim("enter", 110, p2BikeGo);
}
function p2BikeTop() {   // the top of screen 4: Rex rolls up to Grandpa's house
  const D = G.D, k = D.bk; D.phase = "win"; G.busy = true; k.q = []; k.wait = 0; k.lab = null;
  setMsg("Rex made it all the way up Bike Hill to Grandpa's house!", "quick");
  const test = !!DUELT, J = p2J();
  if (!test) { const first = !J.bike; J.bike = true; if (first) Progress.earn(E.levelPoints(4), "lv2:bike", false); Progress.save(); Progress.sync(); }
  duelAnim("p2top", 100, () => {
    D.phase = "done"; hold("menu", true); confetti(innerWidth / 2, innerHeight / 3, 60);
    overlay('<div class="kick">Bike Hill</div><h1>You made it!</h1><p>Rex pedaled all the way up to Grandpa\u2019s house.</p><div class="btnrow"><button class="big primary" data-act="p2-bike-go">Click to start Part 2! \u25b6</button></div>', "p2bikedone");
  });
}
{ const step0 = duelStep, move0 = duelMove;
  duelStep = function () { const D = G.D; if (D && D.bk) p2BikePhys(); return step0(); };
  duelMove = function (move) { const D = G.D; if (D && D.bk) return p2BikeMove(move); return move0(move); };
}
function p2BikeDraw() {
  const D = G.D, b = D.b, f = D.f, a = D.anim, K = ArcadeKit, k = D.bk, W = DUEL_W, H = P2_BIKE_H, R = (x, y, w, h, c) => duelRect(b, c, x, y, w, h);
  if (!k) return;
  if (!D.bkL) duelFit(); const Lb = D.bkL || { E: 0, CW: W, CH: H, OY: P2_BIKE_TOP, s: 1 }, E = Lb.E, CW = Lb.CW, OY = Lb.OY, HB = Lb.CH - OY;   // HB = scene rows down to the canvas bottom
  const S = P2_BK_SCR[k.scr - 1], T = p2BkPath(k.scr), Y = x => Math.round(p2BkY(T, x));
  // Joe t554u: everything in the picture is drawn mirrored (x = 0 is the bottom of the hill at the RIGHT edge); words come after the mirror
  R(0, 0, CW, OY + 1, "#7cc4f2");
  b.save(); b.translate(W + E, OY); b.scale(-1, 1);
  const X0 = -E - 4 - ((-E - 4) % 4 + 4) % 4, X1 = W + E + 4;
  ["#7cc4f2", "#8dcdf3", "#9fd6f3", "#b3dff2", "#c8e6ee", "#e2f0e8"].forEach((c, i) => R(-E, i * 26, W + 2 * E, 26, c)); duelClouds(b, f, 16);
  for (let x = X0; x < X1; x += 4) { const hy = Math.round(70 + k.scr * 6 + 7 * Math.sin(x / 31 + k.scr) + 4 * Math.sin(x / 11 + k.scr * 2)); R(x, hy, 4, HB - hy, "#9cc8c0"); R(x, hy, 4, 1, "#b8dcd2"); }
  for (let x = X0; x < X1; x += 4) { const hy = Math.round(92 + k.scr * 5 + 5 * Math.sin(x / 19 + k.scr * 3) + 3 * Math.sin(x / 7 + k.scr)); R(x, hy, 4, HB - hy, "#6fae7a"); }
  for (let i = 0; i < 7; i++) { const tx = (i * 37 + k.scr * 13) % W, ty = Math.round(92 + k.scr * 5 + 5 * Math.sin(tx / 19 + k.scr * 3) + 3 * Math.sin(tx / 7 + k.scr)); R(tx + 2, ty - 2, 1, 3, "#5a3a22"); R(tx, ty - 6, 5, 2, "#2f6e3a"); R(tx + 1, ty - 9, 3, 3, "#2f6e3a"); R(tx + 2, ty - 10, 1, 1, "#2f6e3a"); }
  // the road and the grass under it, one pixel column at a time
  for (let x = X0; x < X1; x++) { const y = Y(x); R(x, y - 1, 1, 1, "#3f8a36"); R(x, y, 1, 3, "#c8b48a"); R(x, y + 3, 1, 1, "#a8936a"); R(x, y + 4, 1, HB - y - 4, "#4a9a40"); }
  for (let x = X0 + 3; x < X1; x += 7) { const y = Y(x); R(x, y + 7 + (x * 13) % 9, 2, 1, "#2f7a2a"); if (x % 11 === 0) R(x + 1, y + 1, 1, 1, "#a8936a"); if (x % 5 === 0) R(x, y - 2, 1, 1, "#3f8a36"); }
  for (let x = X0 + 20; x < X1; x += 47) { const y = Y(x); R(x, y + 6, 1, 1, "#ffe08a"); R(x + 9, y + 9, 1, 1, "#ff9ad0"); R(x + 4, y + 11, 6, 2, "#2f7a2a"); R(x + 5, y + 10, 4, 1, "#3f8a36"); }
  // the sign board and post (the words are drawn later, unmirrored): screens 1-3 near the start of the road, screen 4 up by Grandpa's house
  const L = S.sign, sx = S.sx, sy = Y(sx); b.font = K.fontS;
  const sw = Math.ceil(Math.max(...L.map(l => l.length * 6))) + 8, sh = 3 + 7 * L.length, sby = sy - (S.top ? 5 : 14) - sh;
  R(sx - 1, sby + sh, 3, sy - sby - sh + 1, "#6b4a2a"); R(sx - 1, sby + sh, 1, sy - sby - sh + 1, "#4a3018");
  R(Math.round(sx - sw / 2) - 1, sby - 1, sw + 2, sh + 2, "#3a2a1a"); R(Math.round(sx - sw / 2), sby, sw, sh, "#c8a06a"); R(Math.round(sx - sw / 2), sby, sw, 1, "#e8c890"); R(Math.round(sx - sw / 2), sby + sh - 1, sw, 1, "#a07a48");
  // the words on the sign (and the first sign's arrow) are painted unmirrored, before Rex, so he rides in front of them
  b.restore();
  b.font = K.fontS; b.fillStyle = "#3a2a1a"; L.forEach((l, i) => b.fillText(l, Math.round(W + E - sx - l.length * 3), OY + sby + 7 + 7 * i));
  if (S.arrow) {   // Joe: a painted pixel arrow on the first sign, pointing the way Rex rides (left, up the hill)
    const ax = W + E - Math.round(sx - sw / 2) - sw + 5, ay = OY + sby + 11, ac = "#3a2a1a";
    R(ax, ay, 1, 1, ac); R(ax + 1, ay - 1, 1, 3, ac); R(ax + 2, ay - 2, 1, 5, ac); R(ax + 3, ay - 3, 1, 7, ac); R(ax + 4, ay - 1, 8, 3, ac); }
  b.save(); b.translate(W + E, OY); b.scale(-1, 1);
  // screen 4: the edge of Grandpa's log house at the top of the hill (8-bit), smoke from the chimney
  if (S.top) {
    const hx = 190, hy = Y(hx);
    R(hx + 9, hy - 46, 6, 14, "#8a6a5a"); R(hx + 9, hy - 46, 6, 2, "#5a4a4a"); for (let r = hy - 42; r < hy - 32; r += 3) R(hx + 9 + (r % 2 ? 0 : 3), r, 1, 1, "#5a4a4a");
    for (let i = 0; i < 3; i++) { const t = (f / 2 + i * 20) % 60, px = hx + 11 + Math.round(Math.sin((f + i * 40) / 25) * 2 + t / 12), py = hy - 48 - Math.round(t / 2); R(px, py, 3 + (t > 30 ? 1 : 0), 3, "rgba(230,230,230," + (1 - t / 60).toFixed(2) + ")"); }
    R(hx, hy - 24, 40, 24, "#8a5a32"); for (let r = hy - 24; r < hy; r += 4) { R(hx, r + 3, 40, 1, "#5e3a1e"); R(hx, r, 1, 3, "#a87444"); }
    for (let i = 0; i < 8; i++) { R(hx - 4 + i * 2, hy - 26 - i * 2, 44, 2, i % 2 ? "#a8432f" : "#c0503a"); R(hx - 4 + i * 2, hy - 26 - i * 2, 2, 2, "#6a2a1a"); }
    R(hx + 4, hy - 18, 9, 9, "#3a2a1a"); R(hx + 5, hy - 17, 7, 7, "#ffe08a"); R(hx + 8, hy - 17, 1, 7, "#3a2a1a"); R(hx + 5, hy - 14, 7, 1, "#3a2a1a");
    R(hx + 4, hy - 9, 9, 2, "#6a3a1e"); R(hx + 5, hy - 10, 1, 1, "#ff6a6a"); R(hx + 8, hy - 10, 1, 1, "#ffd23f"); R(hx + 11, hy - 10, 1, 1, "#ff6a6a");
    R(hx + 17, hy - 17, 8, 17, "#3a2a1a"); R(hx + 18, hy - 16, 6, 16, "#6a3a1e"); R(hx + 22, hy - 9, 1, 1, "#ffd23f"); R(hx + 15, hy, 12, 2, "#8a8a8a");
  }
  // Rex on his bike (10-year-old Rex: big hat, no beard); wheels turn with the distance; the pedals spin backward when he rolls back
  const x = k.x, y = p2BkY(T, x), d = 1.5, sl = (p2BkY(T, x - d) - p2BkY(T, x + d)) / (2 * d), ang = -Math.atan(sl) - (k.tilt > 0 ? Math.sin(Math.PI * k.tilt / 40) * 0.35 : 0);
  const fast = D.phase === "lose" || D.phase === "reenter";
  b.save(); b.translate(Math.round(x), Math.round(y)); b.rotate(ang);
  const wr = k.dist / 4, ph = k.ped || 0, wheel = cx => { b.strokeStyle = "#1a1a1a"; b.lineWidth = 1.5; b.beginPath(); b.arc(cx, -4, 4, 0, 7); b.stroke(); b.fillStyle = "#9a9a9a";
    for (const o of [0, Math.PI]) b.fillRect(Math.round(cx + Math.cos(wr + o) * 2.5) - 0.5, Math.round(-4 + Math.sin(wr + o) * 2.5) - 0.5, 1, 1); b.fillStyle = "#555"; b.fillRect(cx - 0.5, -4.5, 1, 1); };
  wheel(-7); wheel(7); b.fillStyle = "#c0392b"; b.fillRect(-7, -6, 14, 2); b.fillRect(-1, -11, 2, 6); b.fillRect(5, -11, 2, 5); b.fillRect(4, -12, 4, 1); b.fillStyle = "#1a1a1a"; b.fillRect(-3, -12, 4, 1);
  const p1 = [Math.cos(ph) * 2.2, -4 + Math.sin(ph) * 2.2], p2 = [-p1[0], -8 - p1[1]];
  b.strokeStyle = "#2a3654"; b.lineWidth = 1.6; b.beginPath(); b.moveTo(-1, -11); b.lineTo(p2[0], p2[1]); b.stroke();
  K.spr(b, K.SPR.stand.slice(0, 11), -5, -22, false, REX_KID_PAL); K.spr(b, INTRO_SPR.hat, -7, -24, false, INTRO_PAL);
  b.strokeStyle = "#3b4a6b"; b.beginPath(); b.moveTo(0, -11); b.lineTo(p1[0], p1[1]); b.stroke(); b.fillStyle = "#1a1a1a"; b.fillRect(Math.round(p1[0]) - 1, Math.round(p1[1]), 2, 1);
  b.restore();
  if ((D.phase === "fight" || fast) && k.v < -0.15) {   // streak marks trailing a roll back (more, longer and faster the quicker he goes)
    const n = fast ? 5 : 2, spd = Math.min(4, -k.v);
    for (let i = 0; i < n; i++) { const o = (f * 2 + i * 11) % 16, len = Math.round(3 + spd * 3); R(Math.round(x) + 10 + o, Math.round(y) - 4 - i * 4, len, 1, i % 2 ? "#ffffff" : "#dff3ff"); }
  }
  if (k.q.length && f % 4 < 2) { R(Math.round(x) + 13, Math.round(y) - 3, 2, 2, "#e8dcc0"); R(Math.round(x) + 16, Math.round(y) - 1, 2, 2, "#e8dcc0"); }   // dust kicked up behind a push
  if (D.phase === "lose" && f % 3 === 0) duelDust(b, Math.max(4 - E, Math.min(W + E - 4, x + 6)), y, 30 + (f % 30));
  b.restore();
  // the problem board sits in the sky on the side away from Rex (he starts bottom right, so the board starts top left and moves over when he passes the middle)
  { const sxs = W - (x + Math.max(0, k.v) * 30); if (k.side === undefined || (k.side === 0 && sxs < 100) || (k.side === 1 && sxs > 122)) k.side = sxs < 112 ? 1 : 0; duelBoard(!!(G.cur && D.phase === "fight"), k.side ? W : 0, 0);
    { const pl = $("#plaque"), lf = ((k.side ? CW - 5 - 46 : 5 + 46) / CW * 100).toFixed(1) + "%"; if (pl && pl.style.left !== lf) pl.style.left = lf; }   // (the full-panel canvas: hug the sides)
    // if the board is ever in Rex's way (the steep middle of hill 4), it goes see-through until he is past
    { const pl = $("#plaque"), cvr = D.cv.getBoundingClientRect(); let hit = false;
      if (pl && cvr.width) { const p = pl.getBoundingClientRect(), sc = cvr.width / CW, rx = cvr.left + (W + E - x) * sc, ry = cvr.top + (y + OY) * sc; hit = !(rx + 12 * sc < p.left || rx - 12 * sc > p.right || ry + 2 * sc < p.top || ry - 26 * sc > p.bottom); }
      if (pl) pl.style.opacity = hit ? "0.3" : ""; } }
  let lab = k.lab;
  if (D.phase === "enter" && a && a.t > 10) lab = lab || { text: k.scr === 1 ? "BIKE HILL" : "HILL " + k.scr + " OF 4", col: "#ffd23f" };
  if (D.phase === "win" || D.phase === "done") lab = { text: "YOU MADE IT!", col: "#ffd23f" };
  if (lab && lab.text) { b.save(); b.translate(E, 0); duelLabel(b, lab.text, OY + 142, lab.col); b.restore(); }
  // HUD: which hill, and how far up each of the four
  b.fillStyle = "rgba(0,0,0,.35)"; b.fillRect(0, 0, CW, 10); b.font = K.fontS; b.fillStyle = "#ffd23f"; b.fillText("BIKE HILL " + k.scr + "/4", 4, 8);
  for (let i = 0; i < 4; i++) { const bx = 4 + 70 + i * 0, bw = 20, bx2 = CW - 4 - (4 - i) * 22, done = i < k.scr - 1 || D.phase === "win" || D.phase === "done" || D.phase === "scrwin" && i === k.scr - 1 ? 1 : i === k.scr - 1 ? Math.max(0, Math.min(1, (k.x - P2_BK.START) / (S.flat - P2_BK.START))) : 0;
    R(bx2, 3, bw, 4, "#2a2a2a"); R(bx2 + bw - Math.round(bw * done), 3, Math.round(bw * done), 4, done >= 1 ? "#9ff07a" : "#ffd23f"); }   // (the bars fill from the right: the climb goes west)
}

// ================= Part 2 cutscenes: the cabin, the raid, the landmark transitions and the ending =================
// a scene = { draw(b, t, W, H), lines: [{ who: "rex"|"mom"|"narr"|"pete", name, text }] } ; Space / tap types out the line or goes on
// Joe t584u: no key press needed between speakers - once a line is all typed, it waits P2_LINE_GAP frames (about 1.5 s) and goes on by itself (a tap still skips ahead)
const P2_LINE_GAP = 90;
// Joe 12/15: lines that only described the picture (or repeated an in-picture speech bubble) are now BEATS: { beat: frames, was: the old text } -
// no text box, the picture plays for that many frames and goes on (a tap skips). To bring a line back, swap the beat for { who, name, text: was }.
const p2Beat = (n, was) => ({ who: "narr", name: "", text: "", beat: n, was });
let P2C = null;
const P2_WHO = { rex: "rex", gpa: "pete", narr: "narr", reg: "rex", bart: "pete", prin: "mom", gma: "mom", pilot: "narr", hermit: "pete" };
function p2Cine(scenes, then, opts) {
  opts = opts || {};
  if (P2C) p2CineStop();
  arcCleanup(); hold("menu", true); overlay(null); G.R = null; G.cur = null;
  cine('<div class="cscreen intro p2cine" id="p2cine"><div class="iwrap"><canvas id="p2cv" width="256" height="144" aria-label="Story scene"></canvas>' +
    '<div class="ibox" id="p2box" hidden><div class="iname" id="p2name"></div><div class="itext" id="p2text"></div><div class="inext" id="p2next">▼</div></div></div>' +
    '<button class="iskip" data-act="p2-cine-skip">Skip ▶▶</button><button class="tmute imute" data-act="tmute" aria-label="Sound on or off">' + (settings.sound ? "🔊" : "🔇") + "</button>" +
    '<div class="ihint">Tap or press Space to skip ahead</div></div>', "intro");
  audio();
  const cv = document.getElementById("p2cv"), b = cv.getContext("2d");
  const C = P2C = { scenes, then, si: 0, li: -1, n: 0, t: 0, lt: 0, bc: { n: 0 }, raf: 0, last: performance.now(), acc: 0, wait: 0, gap: 0, end: !!opts.end, L: [] };
  const on = (t, ev, fn, cap) => { t.addEventListener(ev, fn, cap); C.L.push([t, ev, fn, cap]); };
  const next = () => {
    const sc = C.scenes[C.si]; if (!sc) return;
    const L = sc.lines[C.li];
    if (L && C.n < L.text.length) { C.n = L.text.length; return; }   // first tap: show the whole line
    C.li++; C.n = 0; C.wait = 0; C.gap = 0;
    if (C.li >= sc.lines.length) { C.si++; C.li = 0; C.t = 0; if (C.si >= C.scenes.length) return p2CineFinish(); }
    C.lt = 0; showLine();
  };
  const showLine = () => { const sc = C.scenes[C.si], L = sc && sc.lines[C.li], box = document.getElementById("p2box"); if (!box) return; if (!L || L.beat != null) { box.hidden = true; return; } box.hidden = false; document.getElementById("p2name").textContent = L.name || ""; document.getElementById("p2text").textContent = ""; document.getElementById("p2next").style.visibility = "hidden"; };
  C.next = next;
  on(document.getElementById("p2cine"), "click", e => { if (e.target.closest("button")) return; next(); });
  on(document, "keydown", e => { if (!P2C || e.repeat) return; if (e.key === " " || e.key === "Enter" || e.key === "ArrowRight") { e.preventDefault(); e.stopImmediatePropagation(); next(); } else if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); p2CineFinish(); } }, true);
  C.li = 0; showLine();
  const tick = now => {
    if (P2C !== C) return;
    C.acc += Math.min(200, now - C.last); C.last = now;
    while (C.acc >= 1000 / 60) {
      C.acc -= 1000 / 60; C.t++; C.lt++;
      const sc = C.scenes[C.si], L = sc && sc.lines[C.li];
      if (L && C.n < L.text.length) { if (C.wait > 0) C.wait--; else if (C.lt > (L.delay != null ? L.delay : sc.delay || 20)) { const a = C.n; C.n++; const ch = L.text[a]; C.wait = ch === "," ? 14 : ".!?".indexOf(ch) >= 0 && L.text[a + 1] === " " ? 30 : 1; typedBlips(L.text, a, C.n, C.bc, P2_WHO[L.who] || "narr"); } }
      else if (L && ++C.gap >= (L.beat != null ? L.beat : P2_LINE_GAP)) { next(); if (P2C !== C) return; }   // all typed: a 1.5 s pause, then the next speaker (or the next scene / whatever follows the last line)
    }
    const sc = C.scenes[C.si]; if (!sc) return;
    const L = sc.lines[C.li], tx = document.getElementById("p2text");
    b.clearRect(0, 0, 256, 144); sc.draw(b, C.t, 256, 144, L, !!(L && C.n < L.text.length));
    if (L && L.delay != null) { const bx = document.getElementById("p2box"); if (bx) bx.hidden = C.n === 0 && C.lt <= L.delay; }   // a line with its own delay (the arrival): the box stays out of sight until the first letter
    
    if (L && tx) { const s = L.text.slice(0, C.n); if (tx.textContent !== s) tx.textContent = s; document.getElementById("p2next").style.visibility = C.n >= L.text.length ? "visible" : "hidden"; }
    C.raf = requestAnimationFrame(tick);
  };
  C.raf = requestAnimationFrame(tick);
}
function p2CineStop() { const C = P2C; if (!C) return; cancelAnimationFrame(C.raf); C.L.forEach(([t, ev, fn, cap]) => t.removeEventListener(ev, fn, cap)); P2C = null; }
function p2CineFinish() { const C = P2C; if (!C) return; p2CineStop(); cine(null); hold("menu", false); if (C.end) flashScores(); if (C.then) C.then(); }
// ================= the Part 2 title (Joe t548u): Reginald's own title page, then Rex comes in to Grandpa's =================
// P2_GAME_NAME is the one place to change the game name as Reginald says it; P2_TITLE_SUB is the two-line sub-title on the picture (change it too if the name changes).
const P2_GAME_NAME = "Man vs. Math: Conquering Fact Families, Part 2", P2_TITLE_SUB = "Conquering Fact Families<br>Part 2";
const P2_TITLE_ART = "assets/p2-title-v4.jpg";   // painted like the Part 1 title (Joe t555u, t557u): Grandpa Reginald Ranger (white beard, red bandana, blue shirt), a worried Princess Rosabella in the tower, and Barnacle Bart (tall, skinny and mean: long black coat with silver trim, black plumed captain's hat, thin moustache and pointed goatee, silver hook, no parrot) on his ship
const P2_TITLE_SAY = "Hi, I'm Reginald Ranger, and this is " + P2_GAME_NAME + ".~~\nOne day, my grandson, Rex, came to see me...";
let P2T = null;
function p2TitleStop() { if (!P2T) return; clearTimeout(P2T.timer); P2T.dead = true; P2T = null; }
// THE HOOK: the Bike Hill win ("You made it! Click to start Part 2!") calls p2GoTitle(). opts.test = an Arcade Test run (defaults to whether one is running); opts.then = where to go afterwards
// (default: the East map sliding over to the West map). Title -> Continue -> Rex arrives and talks with Grandpa -> the village raid -> then().
function p2GoTitle(opts) {
  opts = opts || {};
  const test = opts.test != null ? !!opts.test : !!DUELT;
  const then = opts.then || (() => { if (test) { duelTestRestore(); return arcTestMenu(); } p2Leave(); mapScreen(); setTimeout(() => { if (G.screen === "map" && G.part !== 2 && p2Unlocked()) p2SlideTo(2); }, ANIM ? 650 : 0); });
  p2TitleStop(); if (P2C) p2CineStop(); introStop();
  arcCleanup(); hold("menu", true); overlay(null); G.R = null; G.cur = null;
  cine('<div class="cscreen title p2title" id="p2title"><div class="tbgblur" style="background-image:url(' + P2_TITLE_ART + ')"></div><img class="hero" src="' + P2_TITLE_ART + '" alt="Grandpa Reginald Ranger, white-bearded in a red bandana, with a worried Princess Rosabella in a castle tower and a tall, scowling Barnacle Bart in a long black coat, hook raised, on his pirate ship"><div class="tgrad"></div>' +
    '<button class="tmute" data-act="tmute" aria-label="Sound on or off">' + (settings.sound ? "🔊" : "🔇") + "</button>" +
    '<button class="iskip" data-act="p2-title-skip">Skip ▶▶</button>' +
    '<div class="tsay" id="p2tsay" hidden data-act="p2-title-tap"><div class="iname">REGINALD RANGER</div><div class="itext" id="p2tsaytext"></div><div class="inext" id="p2tsaynext">▼</div></div>' +
    '<div class="tbox"><div class="tlogo"><span class="tl1">MAN <span>vs.</span></span><span class="tl2">MATH</span></div><div class="tsub">' + P2_TITLE_SUB + "</div></div></div>", "intro");
  const T = P2T = { n: 0, c: { n: 0 }, timer: 0, dead: false, ready: false, then, test };
  const box = document.getElementById("p2tsay"), tx = document.getElementById("p2tsaytext");
  T.draw = () => { if (tx) tx.textContent = sayShown(P2_TITLE_SAY, T.n); };
  T.typed = () => { if (T.ready || T.dead) return; T.ready = true; const sc = document.getElementById("p2title"); if (sc && !sc.querySelector(".tcont")) sc.insertAdjacentHTML("beforeend", '<button class="tcont" data-act="p2-title-go" type="button">Continue ▶</button>'); };
  const run = () => {
    if (P2T !== T || !box) return;
    box.hidden = false; T.draw();
    const tick = () => {
      if (P2T !== T) return;
      if (T.n < P2_TITLE_SAY.length) { const a = T.n; T.n++; typedBlips(P2_TITLE_SAY, a, T.n, T.c, "pete"); T.draw(); T.timer = setTimeout(tick, typePauseMs(P2_TITLE_SAY, a)); }
      else T.typed();
    };
    T.timer = setTimeout(tick, TYPE_MS);
  };
  if (settings.sound) { audio(); IntroTheme.load(); IntroTheme.play({ lead: IntroTheme.LEAD, onLine: run }); } else T.timer = setTimeout(run, 900);
}
function p2TitleFinish() {   // tap / Space: finish the typing; once it's all there (the Continue button is up) go on
  const T = P2T; if (!T) return;
  if (T.n < P2_TITLE_SAY.length) { T.n = P2_TITLE_SAY.length; clearTimeout(T.timer); if (T.draw) T.draw(); const box = document.getElementById("p2tsay"); if (box) box.hidden = false; return T.typed(); }
  if (T.ready) p2TitleGo();
}
function p2TitleGo() {   // Continue: the theme fades while Rex comes in
  const T = P2T; if (!T || T.dead) return;
  const then = T.then; p2TitleStop(); IntroTheme.fadeOut(1);
  p2Cine(P2_SCENES.cabin.concat(P2_SCENES.raid), then);
}
function p2TitleSkip() { const T = P2T; if (!T) return; const then = T.then; p2TitleStop(); IntroTheme.fadeOut(IntroTheme.SKIP_FADE); cine(null); hold("menu", false); then(); }
document.addEventListener("keydown", e => {
  if (!P2T || e.repeat) return;
  if (e.key === " " || e.key === "Enter") { if (e.target && e.target.closest && e.target.closest("button")) return; e.preventDefault(); e.stopImmediatePropagation(); p2TitleFinish(); }
  else if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); p2TitleSkip(); }
}, true);
// --- scene painters ---
const p2R = (b, x, y, w, h, c) => { b.fillStyle = c; b.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
function p2Kid(b, x, y, flip, t, walk) { const K = ArcadeKit, st = walk && ((t >> 3) & 1) ? K.SPR.walk : K.SPR.stand; K.spr(b, st, Math.round(x) - 5, Math.round(y) - 16, flip, REX_KID_PAL); K.spr(b, INTRO_SPR.hat, Math.round(x) - 7, Math.round(y) - 18, flip, INTRO_PAL); }
const P2_ARR = { gx: 96, door: 234, stop: 148, speed: 1.15 };   // Grandpa's chair, where Rex comes in, where Rex stops (he never goes past it), his pace (px per frame)
const p2ArriveX = t => Math.max(P2_ARR.stop, P2_ARR.door - t * P2_ARR.speed);
function p2Big(b, x, y, fn) { b.save(); b.translate(Math.round(x), y); b.scale(2, 2); b.translate(-Math.round(x), -y); fn(); b.restore(); }   // draw something 2x, growing from its feet
function p2Sky(b, cols) { cols.forEach((c, i) => p2R(b, 0, i * 15, 256, 16, c)); }
function p2Cabin(b, t, opts) {   // Grandpa's cabin: log walls, a fire, a rocking chair, a door on the right
  opts = opts || {};
  p2R(b, 0, 0, 256, 144, "#6b4223"); for (let y = 0; y < 104; y += 9) { p2R(b, 0, y, 256, 8, y % 18 ? "#7a4c28" : "#86552d"); p2R(b, 0, y + 8, 256, 1, "#4a2c14"); }
  p2R(b, 0, 104, 256, 40, "#5a3818"); for (let y = 110; y < 144; y += 8) p2R(b, 0, y, 256, 1, "#46290f");
  p2R(b, 20, 50, 46, 54, "#8a8a92"); p2R(b, 28, 72, 30, 32, "#1a1010"); const fl = (t >> 3) & 1;   // fireplace
  p2R(b, 32, 92 - fl, 22, 12, "#ff7a1a"); p2R(b, 36, 86 + fl, 14, 10, "#ffd23f"); p2R(b, 40, 82, 6, 6, "#fff2a8"); p2R(b, 16, 46, 54, 5, "#5a3418");
  p2R(b, 96, 40, 30, 24, "#4a2c14"); p2R(b, 99, 43, 24, 18, opts.night ? "#2b2d6b" : "#9fd8ff"); p2R(b, 110, 43, 2, 18, "#4a2c14");   // window
  p2R(b, 140, 58, 26, 20, "#5a3418"); p2R(b, 143, 61, 20, 14, "#c8b48a"); p2R(b, 146, 64, 6, 6, "#c0392b");   // a picture of a ship
  const dx = 222, open = opts.door || 0; p2R(b, dx - 2, 62, 24, 42, "#3a2210"); p2R(b, dx, 64, 20, 40, open ? "#ffd98a" : "#8a5a2b"); if (!open) p2R(b, dx + 15, 84, 2, 2, "#f3c65a");
  p2R(b, 60, 102, 120, 3, "#a44a3a");   // rug
}
// Grandpa Reginald IN his rocking chair (Joe t584u, t595u, t596u: facing us, a little taller than Rex) - a 28x26 front view: crest rail and spindle back behind him,
// armrests on both sides with his hands on them, his lap, shins and shoes, and the two rockers. Seated, his head top is 21 px off the floor
// (Rex, a boy, is 18 px standing: Joe wants Grandpa slightly taller than him). Rocking from the front = a gentle lean: frame -1 rocked back (head and chair back up a px, rocker tips
// lift), 0 level, +1 rocked forward (they dip a px toward us); about 2.5 s per rock. Drawn as whole pixels, so it stays crisp.
const P2_ROCK_FRAMES = { "-1": ["....DDDDDDDDDDDDDDDDDDDD....", "...DLHHHHHHHHHHHHHHHHHHLD...", "...DLLLLLLLLLLLLLLLLLLLLD...", "...DDDDDDDDDDDDDDDDDDDDDD...", "...DL.W.W.W.SSSS.W.W.W.LD...", "...DL.W.W.WSSSSSSW.W.W.LD...", "...DL.W.W.aSSSSSSa.W.W.LD...", "...DL.W.W.aSESSESa.W.W.LD...", "...DL.W.W.aSSSSSSa.W.W.LD...", "...DL.W.W.aSSSmSSa.W.W.LD...", "...DL.W.W.aaaSSaaa.W.W.LD...", "...DL.W.W.WaaaaaaW.W.W.LD...", "...DL.WkKKKaaaaaaKKKkW.LD...", "...DL.kKKKKKaaaaKKKKKk.LD...", "...DL.kKKKKKKkKKKKKKKk.LD...", "...DL.kKKKKKKkKKKKKKKk.LD...", "...DLSSSKKKKKkKKKKKKSSSLD...", ".HLLLLLLKKKKKKKKKKKKLLLLLLH.", ".DDDDDDDPPPPPppPPPPPDDDDDDD.", "..WD....pppppppppppp....DW..", "...WDDWWWpPPWWWWpPPWWWDDW...", "...WD....pPP....pPP....DW...", "...WD....pPP....pPP....DW...", "L..WD..LOOOO....OOOOL..DW..L", ".LLLLLL..............LLLLLL.", "DDDDDDDD............DDDDDDDD"], "0": ["............................", "....DDDDDDDDDDDDDDDDDDDD....", "...DLHHHHHHHHHHHHHHHHHHLD...", "...DLLLLLLLLLLLLLLLLLLLLD...", "...DDDDDDDDDDDDDDDDDDDDDD...", "...DL.W.W.W.SSSS.W.W.W.LD...", "...DL.W.W.WSSSSSSW.W.W.LD...", "...DL.W.W.aSSSSSSa.W.W.LD...", "...DL.W.W.aSESSESa.W.W.LD...", "...DL.W.W.aSSSSSSa.W.W.LD...", "...DL.W.W.aSSSmSSa.W.W.LD...", "...DL.W.W.aaaSSaaa.W.W.LD...", "...DL.W.W.WaaaaaaW.W.W.LD...", "...DL.WkKKKaaaaaaKKKkW.LD...", "...DL.kKKKKKaaaaKKKKKk.LD...", "...DL.kKKKKKKkKKKKKKKk.LD...", "...DLSSSKKKKKkKKKKKKSSSLD...", ".HLLLLLLKKKKKKKKKKKKLLLLLLH.", ".DDDDDDDPPPPPppPPPPPDDDDDDD.", "..WD....pppppppppppp....DW..", "...WDDWWWpPPWWWWpPPWWWDDW...", "...WD....pPP....pPP....DW...", "...WD....pPP....pPP....DW...", "...WD...OOOO....OOOO...DW...", "LLLLLLLL............LLLLLLLL", "DDDDDDDD............DDDDDDDD"], "1": ["............................", "............................", "....DDDDDDDDDDDDDDDDDDDD....", "...DLHHHHHHHHHHHHHHHHHHLD...", "...DLLLLLLLLLLLLLLLLLLLLD...", "...DDDDDDDDDDDDDDDDDDDDDD...", "...DL.W.W.W.SSSS.W.W.W.LD...", "...DL.W.W.WSSSSSSW.W.W.LD...", "...DL.W.W.aSSSSSSa.W.W.LD...", "...DL.W.W.aSESSESa.W.W.LD...", "...DL.W.W.aSSSSSSa.W.W.LD...", "...DL.W.W.aSSSmSSa.W.W.LD...", "...DL.W.W.aaaSSaaa.W.W.LD...", "...DL.W.W.WaaaaaaW.W.W.LD...", "...DL.WkKKKaaaaaaKKKkW.LD...", "...DL.kKKKKKaaaaKKKKKk.LD...", "...DLSSSKKKKKkKKKKKKSSSLD...", ".HLLLLLLKKKKKKKKKKKKLLLLLLH.", ".DDDDDDDPPPPPppPPPPPDDDDDDD.", "..WD....pppppppppppp....DW..", "...WDDWWWpPPWWWWpPPWWWDDW...", "...WD....pPP....pPP....DW...", "...WD....pPP....pPP....DW...", "...WD...OOOO....OOOO...DW...", "LLLLLLLL............LLLLLLLL", "DDDDDDDD............DDDDDDDD"] };
const P2_ROCK_PAL = Object.assign({}, ArcadeKit.PAL, { D: "#3a2210", W: "#8a5a2b", L: "#b07a3e", H: "#d6a466", a: "#f2f2f2", S: "#f0c090", E: "#1a1a1a", m: "#c07a5a", K: "#7a4a2a", k: "#5a3218", P: "#4a4a58", p: "#34343f", O: "#2a1a0e" });
const P2_ROCK_PERIOD = 150, P2_ROCK_W = 28, P2_ROCK_H = 26, P2_ROCK_CV = {};
const p2RockFrameAt = t => { const s = Math.sin(t * 2 * Math.PI / P2_ROCK_PERIOD); return s < -0.45 ? -1 : s > 0.45 ? 1 : 0; };
function p2Rocker(b, x, floor, t) {   // x = the middle of the chair, floor = the floor line (the rockers sit on it)
  const f = p2RockFrameAt(t);
  if (!P2_ROCK_CV[f]) { const cv = P2_ROCK_CV[f] = document.createElement("canvas"); cv.width = P2_ROCK_W; cv.height = P2_ROCK_H; ArcadeKit.spr(cv.getContext("2d"), P2_ROCK_FRAMES[f], 0, 0, false, P2_ROCK_PAL); }
  const sm = b.imageSmoothingEnabled; b.imageSmoothingEnabled = false; b.drawImage(P2_ROCK_CV[f], Math.round(x) - P2_ROCK_W / 2, floor - P2_ROCK_H); b.imageSmoothingEnabled = sm;
}
function p2Village(b, t, fire) {
  p2Sky(b, fire ? ["#e88a5a", "#d87850", "#c86a5a", "#9a5a6a", "#7a4a6a", "#5a3a5a"] : ["#7cc4f2", "#93d0f3", "#acdcf2", "#c8e6ee", "#e2f0e8", "#f2e3c0"]);
  p2R(b, 0, 90, 256, 54, "#5aae48"); p2R(b, 0, 112, 256, 32, "#c8b48a");
  for (let i = 0; i < 4; i++) { const x = 8 + i * 62; p2R(b, x, 62, 44, 30, "#e9d8b0"); b.fillStyle = "#a8432f"; b.beginPath(); b.moveTo(x - 4, 62); b.lineTo(x + 22, 46); b.lineTo(x + 48, 62); b.fill(); p2R(b, x + 18, 76, 9, 16, "#6b4a2a");
    if (fire && i % 2 === 0) for (let k = 0; k < 4; k++) { const s = ((t >> 2) + k * 3 + i) % 9; p2R(b, x + 10 + k * 8, 44 - s * 2, 6, 6, "rgba(90,90,100,.6)"); } }
  p2R(b, 200, 112, 56, 32, "#2a6290"); for (let x = 204; x < 256; x += 12) p2R(b, x + ((t >> 4) & 3), 118, 6, 1, "#9fd3f0");   // the sea at the right
  // Bart's ship waiting off shore
  p2R(b, 214, 98, 40, 10, "#3a2a1a"); p2R(b, 232, 66, 2, 32, "#2a1a0a"); p2R(b, 224, 70, 18, 16, "#1a1a1a"); p2R(b, 230, 74, 6, 6, "#f4f0e8");
}
function p2Carry(b, x, y, flip, t) {   // Bart running with Rosabella over his shoulder
  P2Art.bart(b, (t >> 3) & 1, x, y, flip);
  b.save(); b.translate(Math.round(x) + (flip ? -2 : 2), Math.round(y) - 18); b.rotate(flip ? Math.PI / 2 : -Math.PI / 2); P2Art.princess(b, 0, 6, ((t >> 4) & 1) === 1, flip); b.restore();
}
const P2_SCENES = {
  cabin: [   // Joe t548u: Rex comes in through the door, walks to Grandpa's chair and STOPS there (before, min() let him keep walking off the left of the screen); both are drawn 2x so they read on a phone
    { draw: (b, t, w, h, L, typing) => {
        const GX = P2_ARR.gx, RX = P2_ARR.stop, rx = p2ArriveX(t), arrived = rx <= RX, hop = (who) => (typing && L && L.who === who && ((t >> 3) & 1)) ? -1 : 0;
        p2Cabin(b, t, { door: t < 95 ? 1 : 0 });
        p2Big(b, GX, 104, () => p2Rocker(b, GX, 104, t));
        p2Big(b, rx, 104, () => p2Kid(b, rx, 104 + hop("rex"), true, t, !arrived)); },
      lines: [{ who: "rex", name: "REX", text: "Hi Grandpa Reginald!", delay: 100 },
        { who: "gpa", name: "GRANDPA REGINALD", text: "Hiya Rex, what's new?" },
        { who: "rex", name: "REX", text: "I just defeated Pirate Pete and recovered the ruby treasure!" },
        { who: "gpa", name: "GRANDPA REGINALD", text: "Well done, my boy. That reminds me of an adventure I had when I was a young lad..." },
        { who: "rex", name: "REX", text: "Tell me, Grandpa, tell me!" },
        { who: "gpa", name: "GRANDPA REGINALD", text: "It all began when Barnacle Bart raided my village and kidnapped Princess Rosabella..." }] }],
  raid: P2K_RAID,
  ending: [
    { draw: (b, t) => { p2Sky(b, ["#f6b25a", "#e88a5a", "#c86a5a", "#9a5a6a", "#7a4a6a", "#5a3a5a"]); p2R(b, 0, 100, 256, 44, "#2a5a6a"); p2R(b, 40, 96, 176, 6, "#8a5a2b"); p2R(b, 0, 30, 40, 72, "#6a6070");
        P2Art.hero(b, "stand", 110, 80, false); P2Art.princess(b, 138, 96, true, true); for (let i = 0; i < 5; i++) { const k = (t + i * 23) % 90; p2R(b, 124 + Math.sin(i + t / 9) * 8, 70 - k * 0.4, 2, 2, "#ff6a8a"); } },
      lines: [{ who: "prin", name: "PRINCESS ROSABELLA", text: "My hero! Thank you, Reginald!" },
        { who: "narr", name: "", text: "Barnacle Bart climbed out of the moat, dripping wet, and sailed far, far away. He never came back." }] },
    (() => { let g0 = null; const sc = { draw: (b, t, w, h, L) => {   // Grandma walks in on the beat after Rex's question (the door opens, she comes in)
        const li = sc.lines.indexOf(L); if (li < 2) g0 = null; else if (g0 == null || t < g0) g0 = t; const g = g0 == null ? -1 : t - g0;
        p2Cabin(b, t, { night: true, door: g >= 0 && g < 90 ? 1 : 0 }); p2Rocker(b, 100, 104, t); p2Kid(b, 140, 104, true, t, false); if (g > 20) P2Art.grandma(b, Math.max(190, 232 - (g - 20) * 0.6), 104, true); },
      lines: [{ who: "gpa", name: "GRANDPA REGINALD", text: "And that, Rex, is how I rescued the princess." },
        { who: "rex", name: "REX", text: "Wow, Grandpa! What happened to Princess Rosabella?" },
        p2Beat(110, "Just then, the cabin door opened and Grandma walked in."),
        { who: "rex", name: "REX", text: "Hi, Grandma Rose!" }] }; return sc; })(),
    { draw: (b, t) => { p2R(b, 0, 0, 256, 144, "#0b1830"); for (let i = 0; i < 30; i++) p2R(b, (i * 53) % 256, (i * 29) % 100, 1, 1, "#fff"); b.font = ArcadeKit.font; b.fillStyle = "#ffd23f"; b.textAlign = "center"; b.fillText("THE END", 128, 70); b.font = ArcadeKit.fontS; b.fillStyle = "#f8ecc8"; b.fillText("MAN VS. MATH: FACT FAMILIES", 128, 88); b.textAlign = "left"; },
      lines: [{ who: "narr", name: "", text: "You conquered Fact Families! Great job!" }] }]
};
// the physical transition after each landmark (its 4th level)
function p2TransScene(stop) {
  const card = P2_CARD[stop - 1], skies = { day: ["#7cc4f2", "#93d0f3", "#acdcf2", "#c8e6ee", "#e2f0e8", "#f2e3c0"], ice: ["#bfe0f4", "#cfe8f8", "#d8eefa", "#e2f2fc", "#eef8ff", "#f4faff"], night: ["#0e1a2c", "#13223a", "#1a2c48", "#22365a", "#2a4068", "#33507a"], fire: ["#2a1418", "#3a1c1c", "#4a2420", "#5a2a20", "#6a3020", "#7a3a22"] };
  const sea = (b, t, c) => { p2R(b, 0, 100, 256, 44, c || "#2a6290"); for (let x = 0; x < 256; x += 14) p2R(b, (x + t / 2) % 256, 108 + (x % 3) * 9, 7, 1, "#9fd3f0"); };
  const D = {
    1: (b, t) => { p2Sky(b, skies.day); sea(b, t); p2R(b, 160, 70, 90, 32, "#4f321b"); p2R(b, 200, 20, 3, 52, "#3a2a1a"); const x = Math.min(150, 10 + t * 0.6); p2R(b, x - 12, 98, 24, 5, "#8a5426"); P2Art.hero(b, "stand", x - 5, 82, false); },
    2: (b, t) => { p2Sky(b, skies.day); sea(b, t); p2R(b, 140, 60, 116, 40, "#4f321b"); P2Art.bart(b, 0, 200, 60, true); if (t > 30 && t < 110) P2Art.bubble(b, 150, 22, "SNIP!", 36); const x = Math.max(40, 130 - t * 0.6); p2R(b, x - 12, 98, 24, 5, "#e8e0c8"); P2Art.hero(b, "stand", x - 5, 82, false); p2R(b, x + 4, 88, 5, 4, "#7a3b12"); },
    3: (b, t) => { p2Sky(b, skies.ice); sea(b, t, "#1f4f8a"); for (let i = 0; i < 4; i++) p2R(b, 20 + i * 54, 98, 40, 6, "#f4faff"); b.fillStyle = "#e8f4ff"; b.beginPath(); b.moveTo(150, 100); b.lineTo(230, 20); b.lineTo(256, 100); b.fill(); P2Art.helper(b, 200, 98, true, "#3a5a8a"); P2Art.hero(b, "stand", Math.min(150, 20 + t * 0.6), 82, false); if (t > 40) P2Art.bubble(b, 150, 50, "UP THE RIDGE!", 70); },
    4: (b, t) => { p2Sky(b, skies.ice); b.fillStyle = "#f4faff"; b.beginPath(); b.moveTo(0, 40); b.lineTo(256, 130); b.lineTo(0, 144); b.fill(); p2R(b, 0, 130, 256, 14, "#9fd3f0"); const x = Math.min(240, (t * 1.6) % 300); P2Art.hero(b, "duck", x - 5, 40 + x * 0.35 - 4, false); },
    5: (b, t) => { p2Sky(b, skies.night); p2R(b, 0, 104, 256, 40, "#3a4a5a"); p2R(b, 170, 20, 18, 84, "#f4f0e8"); p2R(b, 170, 50, 18, 8, "#c0392b"); p2R(b, 168, 12, 22, 10, "#3a3a3a"); p2R(b, 60, 100, 30, 6, "#5a3a1a"); const up = Math.min(16, t * 0.3); P2Art.hero(b, "stand", 70, 100 - up, false); },
    6: (b, t) => { p2Sky(b, skies.night); sea(b, t, "#1a3048"); p2R(b, 40, 20, 18, 84, "#f4f0e8"); p2R(b, 38, 12, 22, 10, "#ffd23f"); b.fillStyle = "rgba(255,240,160,.25)"; b.beginPath(); b.moveTo(56, 16); b.lineTo(256, 70); b.lineTo(256, 100); b.fill(); p2R(b, 200, 88, 40, 10, "#3a2a1a"); p2R(b, 218, 60, 2, 28, "#2a1a0a"); p2R(b, 210, 64, 16, 14, "#1a1a1a");
      b.strokeStyle = "#8a8a8a"; b.beginPath(); b.moveTo(58, 26); b.lineTo(170, 100); b.stroke(); const k = Math.min(1, t / 120); P2Art.hero(b, "climb", 58 + 108 * k - 5, 26 + 74 * k - 2, false); },
    7: (b, t) => { p2Sky(b, skies.night); p2R(b, 0, 100, 256, 44, "#24402e"); for (let i = 0; i < 12; i++) p2R(b, (i * 37) % 256, 60 + (i * 13) % 30, 2, 2, "#b8ffd8"); P2Art.helper(b, 60, 100, false, "#5a4a3a"); const x = Math.min(200, 90 + Math.max(0, t - 40) * 0.6); p2R(b, x - 12, 102, 24, 5, "#8a5426"); P2Art.hero(b, "stand", x - 5, 86, false); if (t < 80) P2Art.bubble(b, 40, 60, "TAKE MY SKIFF!", 74); },
    8: (b, t) => { p2Sky(b, skies.fire); p2R(b, 0, 96, 256, 48, "#2a2630"); p2R(b, 110, 96, 36, 6, "#555"); for (let x = 112; x < 146; x += 6) p2R(b, x, 96, 2, 6, "#222"); const y = t < 50 ? 80 : Math.min(140, 80 + (t - 50) * 1.4); P2Art.hero(b, "stand", 122, y, false); },
    9: (b, t) => { p2R(b, 0, 0, 256, 144, "#1e1010"); for (let y = 0; y < 144; y += 10) for (let x = (y / 10 % 2) * 10; x < 256; x += 20) p2R(b, x, y, 19, 9, "#2a1414"); p2R(b, 100, 104, 50, 4, "#000"); const y = t < 40 ? 88 : Math.max(10, 88 - (t - 40) * 1.2); P2Art.hero(b, "climb", 120, y, false); },
    10: (b, t) => { p2Sky(b, skies.fire); p2R(b, 100, 0, 60, 144, "#4a4050"); p2R(b, 118, 30, 24, 28, "#2a2430"); P2Art.princess(b, 130, 58, ((t >> 4) & 1) === 1, false); if ((t >> 5) & 1) P2Art.bubble(b, 150, 20, "HELP! HELP!\nSAVE ME!", 80); P2Art.hero(b, "stand", 40, 120, false); }
  };
  // Joe 12/15: the caption lines became silent beats (the picture shows it); the beat lengths let each picture finish its move
  const BEAT = { 1: 240, 2: 120, 3: 200, 4: 190, 5: 100, 6: 170, 7: 220, 8: 110, 9: 120, 10: 70 };
  const lines = [p2Beat(BEAT[stop], card)];
  if (stop === 2) lines.unshift({ who: "prin", name: "PRINCESS ROSABELLA", text: "Help! Help! Save me!" });
  if (stop === 10) lines.push({ who: "reg", name: "YOUNG REGINALD", text: "Hold on, Rosabella! I'm coming!" });
  if (stop === 6) lines[0] = p2Beat(BEAT[6], card + " / The beam lit up Bart's ship, hiding out in Lantern Marsh!");
  const out = [{ draw: D[stop], lines }];
  if (stop === 5) {   // the Frozen Vaults near-rescue (placeholder lines: P2_VAULT_HOOK)
    out.unshift({ draw: (b, t) => { p2Sky(b, skies.night); p2R(b, 0, 104, 256, 40, "#3a4a5a"); p2R(b, 170, 20, 18, 84, "#f4f0e8"); p2R(b, 168, 12, 22, 10, "#3a3a3a"); P2Art.hero(b, "stand", 60, 88, false); P2Art.princess(b, 130, 104, true, true); P2Art.bart(b, (t >> 3) & 1, 156, 104, true); },
      lines: [p2Beat(120, P2_VAULT_HOOK.rescue), { who: "bart", name: "BARNACLE BART", text: P2_VAULT_HOOK.bart }, { who: "narr", name: "", text: P2_VAULT_HOOK.after }] });
    out.pop(); out.push({ draw: D[5], lines: [p2Beat(BEAT[5], "Reginald climbed out of the top hatch, right at the foot of the lighthouse.")] });
  }
  return out;
}
{ const ab0 = afterBeat;
  afterBeat = function (from) {
    if (G.part !== 2 || !Progress.cur || DUELT) return ab0(from);
    const J = Progress.J, done = from && J.stop === from + 1 && (J.level || 1) === 1 && !(p2J().seen || {})["t" + from];   // just finished a landmark's 4th level
    if (!done) return ab0(from);
    p2J().seen["t" + from] = 1; Progress.save();
    p2Cine(p2TransScene(from), () => ab0(from));
  };
}

// ================= teacher tools, the Arcade Test rows, the click handler, CSS and debug hooks =================
{ const intro0 = introScreen; introScreen = function (kind, opts) { G.p2EndTest = !!(opts && opts.test); G.p2Proceed = false; return intro0(kind, opts); }; }
{ const tp0 = teacherPanel;
  teacherPanel = function () {
    tp0();
    const card = document.querySelector("#overlay-root .card"); if (!card) return;
    const T = G.p2tp = G.p2tp || { stop: 0, level: 1 }, nm = s => s === 0 ? "Bike Hill" : s === E.END_STOP ? P2_END_NAME : P2_NAMES[s - 1];
    const lvNo = T.stop === 0 ? P2_BIKE_NO : p2LevelNo(T.stop, T.level);
    const sec = document.createElement("div"); sec.className = "p2tp";
    sec.innerHTML = '<h2 style="margin-top:10px">Part 2 · West map</h2><div class="seg">' +
      Array.from({ length: 12 }, (_, s) => '<button data-act="p2-tpstop" data-stop="' + s + '" class="' + (T.stop === s ? "sel" : "") + '">' + (s === 0 ? "Bike" : s === E.END_STOP ? "Duel" : s) + "</button>").join("") + "</div>" +
      '<div class="seg" style="margin-top:8px">' + [1, 2, 3, 4].map(l => '<button data-act="p2-tplevel" data-level="' + l + '" class="' + (T.level === l ? "sel" : "") + '">' + (T.stop === 0 ? "Hill " : T.stop === E.END_STOP ? "Stage " : "Level ") + l + "</button>").join("") + "</div>" +
      '<p style="font-size:.85rem;margin:6px 0 0">' + (T.stop === 0 ? "Bike Hill, hill " + T.level + " of 4" : "Level " + p2Plus(lvNo) + ": " + esc(nm(T.stop))) + (T.stop === 0 ? " · the hill climb on the East map (\u201c" + P2_ROAD_LABEL + "\u201d) after the Part 1 ending; winning it opens the West map" : T.stop === E.END_STOP ? " · 4-stage sword duel (Great Hall, Grand Staircase, Castle Wall, Drawbridge)" : " · " + P2_ENGINE_INFO[P2_ENGINE_AT[T.stop - 1]].name + " level " + T.level) + "</p>" +
      '<div class="btnrow"><button class="big primary" data-act="p2-tp-jump">Jump (Part 2)</button><button class="big secondary" data-act="p2-tp-play">Play this (test, nothing saved)</button><button class="big secondary" data-act="p2-tp-west">Open West map</button><button class="big secondary" data-act="p2-tp-ending">🎬 Part 2 ending</button><button class="big secondary" data-act="p2-tp-title">🎬 Part 2 title</button></div>' +
      '<p style="font-size:.82rem;margin-top:6px">Jump unlocks Part 2 on this device (Bike Hill counts as done; jumping to Bike puts you on the East map with the road showing) and turns points off, the same as Part 1 jumps.</p>';
    // Joe t543u-t545u: right under the Part 1 stop/level picker (it sat at the very bottom of a long inner-scrolling card, easy to miss)
    sec.style.cssText = "border:3px solid #ffd23f;border-radius:10px;padding:2px 12px 12px;margin:12px 0";
    const h1 = card.querySelector("h2"); if (h1) h1.textContent = "Part 1 · East map: jump to a stop";
    const b1 = card.querySelector(".btnrow"); card.insertBefore(sec, b1 ? b1.nextSibling : null);   // after Part 1's own Jump row
  };
}
{ const atm0 = arcTestMenu;
  arcTestMenu = function () {
    const part = G.part; G.part = 1; try { atm0(); } finally { G.part = part; document.body.classList.toggle("p2", part === 2); }
    const tb = document.getElementById("arctable"); if (!tb) return;
    G.part = 2; const rows = [];
    rows.push('<div class="arcrow p2row"><div class="aln"><b>Bike Hill</b><small>Part 2 · ' + P2_ROAD_LABEL + '</small></div><div class="arclevels"><button class="arclev" data-act="p2-arctest" data-stop="0" data-level="1" aria-label="Bike Hill">Bike</button></div></div>');
    for (let s = 1; s <= E.END_STOP; s++) rows.push('<div class="arcrow p2row"><div class="aln"><b>Levels ' + mapRangeLabel(s) + '</b><small>' + esc(s === E.END_STOP ? P2_END_NAME : P2_NAMES[s - 1]) + '</small></div><div class="arclevels">' +
      [1, 2, 3, 4].map(lv => '<button class="arclev" data-act="p2-arctest" data-stop="' + s + '" data-level="' + lv + '" aria-label="' + esc(questLevelLabel(s, lv)) + '">' + questLevelNo(s, lv) + "</button>").join("") + "</div></div>");
    G.part = part;
    tb.insertAdjacentHTML("beforeend", '<div class="arcrow p2head"><b>Part 2 · West map</b></div>' + rows.join(""));
    const h = document.querySelector("#overlay-root .card h2"); if (h) h.textContent = "Levels 1-44 and +1-+44";   // Joe t635u: Part 2 levels are +1-+44
  };
}
{ const ate0 = arcTestEnd;
  arcTestEnd = function (won, st) {
    const t = ARCT, L = t && ARCADE_LAYOUTS[t.eng] && ARCADE_LAYOUTS[t.eng][t.key];
    ate0(won, st);
    if (L && L.p2) { const nx = won ? arcTestNext(L) : null, n = document.getElementById("arcnext"); if (n && nx) n.innerHTML = "<b>Next up: Level " + p2Plus(p2LevelNo(nx.stop, nx.level)) + " · " + esc(P2_NAMES[nx.stop - 1]) + "</b><br>starting…"; }
  };
}
function p2DuelTestStart(lv) {
  if (!Progress.cur) Progress.loginGuest();
  arcCleanup(); ARCT = null; clearTimeout(arcTestEnd.t); arcTestEnd.tok = (arcTestEnd.tok || 0) + 1;
  if (!DUELT) DUELT = { snap: JSON.stringify(Progress.cur) };
  DUELT.lv = Math.max(1, Math.min(DUEL_N, lv || 1)); DUELT.p2 = true; DUELT.bike = false; overlay(null);
  p2Enter(); Object.assign(p2J(), { op: 0, stop: E.END_STOP, level: 1, phase: "arcade", lives: 3, carry: 0, lastCarry: 0, done: false, tp: 1, bike: true });
  return duelScreen({ lv: DUELT.lv });
}
function p2PlayTest(stop, level) {
  overlay(null); if (!Progress.cur) Progress.loginGuest();
  if (stop === 0) return p2BikeStart(true, level);
  if (stop === E.END_STOP) return p2DuelTestStart(level);
  p2Enter(); const built = arcLevel(stop, level); return arcScreen(built.engine, built.layout, true);
}
document.addEventListener("click", e => {
  const bk = e.target.closest && e.target.closest("[data-p2bike]");
  if (bk && bk.closest(".cscreen.map")) { e.stopImmediatePropagation(); e.preventDefault(); SFX.step(); return p2BikeStart(); }
  if (P2T && e.target.closest && e.target.closest("#p2title") && !e.target.closest("button, [data-act]")) { e.stopImmediatePropagation(); return p2TitleFinish(); }   // a tap anywhere on the title finishes the typing, then goes on
  const t = e.target.closest && e.target.closest("[data-act]"); if (!t) return;
  const a = t.dataset.act;
  if (a === "arctest-play" && G.overlay === "arctest" && G.part === 2) p2Leave();   // a Part 1 row of the Arcade Test menu
  if (a === "ending-proceed" && INTRO && INTRO.kind === "ending") { G.p2Proceed = false; return; }   // Part 1's ending -> "Proceed": the East map, where the road west (Bike Hill) now shows
  if (a === "ending-replay" && G.part === 2) { e.stopImmediatePropagation(); overlay(null); return p2Cine(P2_SCENES.ending, () => mapScreen(), { end: true }); }
  if (a === "title" || a === "intro-replay") { if (G.part === 2 && a === "title") p2Leave(); return; }
  if (!/^p2-/.test(a)) return;
  e.stopImmediatePropagation(); e.preventDefault();
  const T = G.p2tp = G.p2tp || { stop: 0, level: 1 };
  if (a === "p2-west") return p2SlideTo(2);
  if (a === "p2-east") return p2SlideTo(1);
  if (a === "p2-bike") { SFX.step(); return p2BikeStart(); }
  if (a === "p2-bike-go") { const test = !!(G.D && G.D.test); overlay(null); duelStop(test); return p2GoTitle({ test }); }   // "You made it! Click to start Part 2!"
  if (a === "p2-ending") return p2Cine(P2_SCENES.ending, () => mapScreen(), { end: true });
  if (a === "p2-cine-skip") return p2CineFinish();
  if (a === "p2-title-go") return p2TitleGo();
  if (a === "p2-title-skip") return p2TitleSkip();
  if (a === "p2-title-tap") return p2TitleFinish();
  if (a === "p2-tp-title") { G.tp = null; overlay(null); p2Enter(); return p2GoTitle({ test: false, then: () => mapScreen() }); }
  if (a === "p2-arctest") return p2PlayTest(+t.dataset.stop, +(t.dataset.level || 1));
  if (a === "p2-tpstop") { T.stop = +t.dataset.stop; T.level = 1; return teacherPanel(); }
  if (a === "p2-tplevel") { T.level = +t.dataset.level; return teacherPanel(); }
  if (a === "p2-tp-play") { G.tp = null; return p2PlayTest(T.stop, T.level); }
  if (a === "p2-tp-ending") { G.tp = null; overlay(null); p2Enter(); return p2Cine(P2_SCENES.ending, () => mapScreen(), { end: true }); }
  if (a === "p2-tp-west") { G.tp = null; overlay(null); arcCleanup(); duelStop(); p2Enter(); G.p2Peek = !p2Unlocked(); return mapScreen(); }
  if (a === "p2-tp-jump") {
    G.tp = null; overlay(null); arcCleanup(); duelStop(); p2Enter();
    const J = p2J(); J.bike = T.stop !== 0;
    if (T.stop === 0) { const J1 = Progress.cur.journey; Object.assign(J1, { done: true, stop: E.END_STOP, level: 4, tp: 1 }); J1.best = { stop: E.END_STOP, level: 4, done: true }; J.tp = 1; p2Leave(); Progress.save(); return mapScreen(); }
    Object.assign(J, { op: 0, stop: Math.max(1, T.stop), level: T.stop === E.END_STOP ? 1 : T.level, phase: "math", lives: 0, carry: 0, lastCarry: 0, done: false, tp: 1 });
    Progress.save(); return mapScreen();
  }
}, true);
document.addEventListener("keydown", e => {   // the map arrow keys: [ and ] (or Shift+arrow) slide between the East and West maps
  if (G.screen !== "map" || G.overlay || !p2Unlocked() || e.repeat) return;
  if ((e.key === "[" || (e.shiftKey && e.key === "ArrowLeft")) && G.part !== 2 && p2Unlocked()) { e.preventDefault(); p2SlideTo(2); }
  else if ((e.key === "]" || (e.shiftKey && e.key === "ArrowRight")) && G.part === 2) { e.preventDefault(); p2SlideTo(1); }
});
{ const st = document.createElement("style"); st.textContent =
  ".p2arrow{position:absolute;top:50%;transform:translateY(-50%);z-index:6;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;min-width:54px;min-height:78px;padding:10px 8px;" +
  "background:rgba(11,24,48,.86);color:#ffd23f;border:3px solid #ffd23f;border-radius:12px;font:900 15px/1 system-ui,sans-serif;letter-spacing:.06em;cursor:pointer;touch-action:manipulation;box-shadow:0 4px 0 rgba(0,0,0,.35)}" +
  ".mapsvg .p2road .p2glow,.mapsvg .p2road .p2halo{pointer-events:none}.mapsvg .p2road .p2glow,.mapsvg .p2road .p2pulse{transform-origin:0 0}" +
  ".mapsvg .p2road.front .p2glow{opacity:0;animation:p2glow 1.8s ease-out infinite}.mapsvg .p2road.front .p2glow.g2{animation-delay:-.9s}" +
  "@keyframes p2glow{0%{opacity:.85;transform:scale(.85)}100%{opacity:0;transform:scale(1.7)}}" +
  ".mapsvg .p2road.front .p2pulse{animation:p2pulse 1.8s ease-in-out infinite}@keyframes p2pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.12)}}" +
  ".mapsvg .p2road.front .p2halo{animation:p2halo 1.8s ease-in-out infinite}@keyframes p2halo{0%,100%{opacity:.3}50%{opacity:.7}}" +
  ".mapsvg .p2road.front .p2roadlbl{animation:p2lbl 1.8s ease-in-out infinite}@keyframes p2lbl{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}" +
  "@media (prefers-reduced-motion: reduce){.mapsvg .p2road.front .p2glow,.mapsvg .p2road.front .p2pulse,.mapsvg .p2road.front .p2halo,.mapsvg .p2road.front .p2roadlbl{animation:none}.mapsvg .p2road.front .p2glow.g1{opacity:.9;transform:scale(1.08)}.mapsvg .p2road.front .p2halo{opacity:.55}}" +
  ".p2arrow .ar{font-size:26px}.p2arrow.toWest{left:8px}.p2arrow.toEast{right:8px}.p2arrow:hover,.p2arrow:focus-visible{background:#ffd23f;color:#0b1830}" +
  ".cscreen.map .mwrap{position:relative}.cscreen.map .mapsvg{will-change:transform}" +
  "#p2scene{position:absolute;inset:0;width:100%;height:100%;z-index:0;pointer-events:none;image-rendering:pixelated;image-rendering:crisp-edges}body.p2 #scenecv{visibility:hidden}" +
  "#duckb{position:fixed;z-index:30;display:flex;align-items:center;justify-content:center;border-radius:14px;background:rgba(80,140,220,.55);color:#fff;font-weight:900;letter-spacing:.08em;border:3px solid rgba(255,255,255,.7);touch-action:none;user-select:none;-webkit-user-select:none}#duckb.on{background:rgba(80,140,220,.9)}" +
  "#eq.tri{font-size:84px;gap:.2em}#tag .t3{color:#ffd23f}" +
  ".arcrow.p2head{justify-content:center;padding:8px 0 2px;color:#ffd23f}" +
  ".p2cine .ibox .iname{min-height:1em}#p2cv{width:100%;aspect-ratio:16 / 9;image-rendering:pixelated;image-rendering:crisp-edges;border:4px solid #1b2346;border-radius:6px;background:#000}";
  document.head.appendChild(st); }
window.__FF = window.__FF || {};
window.__FF.p2 = { P2_LINE_GAP, p2RockFrameAt, P2_ROCK_PERIOD, P2_ROCK_FRAMES, p2BkY, p2BkPath, P2_BIKE_H, P2_BIKE_TOP, p2BkE, get bkL() { return G.D && G.D.bkL; }, p2ArriveX, P2_ARR, p2GoTitle, p2TitleFinish, P2_BK, P2_BK_SCR, P2_GAME_NAME, P2_TITLE_SAY, P2Art, p2J, p2Enter, p2Leave, p2Unlocked, p2BikeStart, p2PlayTest, p2DuelTestStart, p2Cine, p2CineFinish, P2_SCENES, p2TransScene, p2SlideTo, mapScreen: (...a) => mapScreen(...a), arcScreen: (...a) => arcScreen(...a), duelScreen: (...a) => duelScreen(...a), teacherPanel: (...a) => teacherPanel(...a), arcTestMenu: (...a) => arcTestMenu(...a), P2_VAULT_HOOK, P2_NAMES, afterBeat: f => afterBeat(f), syncScene: () => syncScene(), get D() { return G.D; }, get cine() { return P2C; }, G };
// a returning player who was on the West map last time lands there again
if (Progress.cur && Progress.cur.p2 && Progress.cur.p2.here === 2 && p2Unlocked()) G.part = 2;

