/*ENGINE-START*/
/* Pure game logic (no DOM). Unit-tested by qa/engine.test.js, which pulls this block out of index.html. */
const FFEngine = (() => {
  // ---- tuning constants (easy to tweak) ----
  const QUICK_SECS = 2.0;        // correct in this many seconds or less = one mastery step
  const SLOW_SECS = 5.0;         // slower than this (or wrong) = a miss
  const MISS_WEIGHT = 2;         // a missed fact is this many times as likely to come up as a normal one
  const STEPS_TO_EXPLODE = 3;    // quick-corrects needed to conquer (explode) a fact
  const ROUND_SECS = 60, PROBLEMS_PER_ROUND = 20;
  const STRENGTH_START = 100, STRENGTH_PER_MISTAKE = 10, STRENGTH_LOSE_AT = 10; // 9 mistakes = 10% = lose
  // PLACEHOLDER lives formula for the future arcade game (Joe 2026-11-20):
  const SECS_PER_LIFE = 7;       // time bonus: 1 life per full 7 seconds left (Joe t380u, was 10)
  const BASE_LIVES = 2;          // Joe t379u (was 1): everyone starts the arcade with this many lives; bonuses are EXTRA lives
  const PERFECT_LIVES = 1;       // strength bonus: lives for a perfect round (100% strength), else 0
  const strengthLives = s => s >= 100 ? PERFECT_LIVES : 0;
  const OPS = { add: "+", sub: "−", mul: "×", div: "÷" };
  const OP_NAMES = { add: "Addition", sub: "Subtraction", mul: "Multiplication", div: "Division", mixed: "Mixed" };

  function factsFor(op) {
    const out = [];
    if (op === "div") {
      for (let a = 1; a <= 13; a++) for (let b = 1; b <= 13; b++) out.push({ id: "div:" + (a * b) + "," + a, op, x: a * b, y: a, z: b });
      return out;
    }
    for (let a = 0; a <= 13; a++) for (let b = 0; b <= 13; b++) {
      if (op === "add") out.push({ id: "add:" + a + "," + b, op, x: a, y: b, z: a + b });
      if (op === "sub") out.push({ id: "sub:" + (a + b) + "," + a, op, x: a + b, y: a, z: b }); // from a+b=c: c-a=b (never negative)
      if (op === "mul") out.push({ id: "mul:" + a + "," + b, op, x: a, y: b, z: a * b });
    }
    return out;
  }
  // ---- question FORMS: each form of a fact is its own item with its own status ----
  // Form A: answer after the equal sign (pos 2): "2 + 2 = __".  Form B: missing first (pos 0) "__ + 2 = 4" or missing
  // second (pos 1) "2 + __ = 4"; B0 and B1 are separate items. Blanks with more than one right answer
  // ("0 × __ = 0", "__ × 0 = 0") are left out of form B (14 + 14 multiplication items).
  const OP_ORDER = ["add", "sub", "mul", "div"];
  const STOPS = 10, END_STOP = 11, FORM_B_FROM = 6;   // stops 1-5: form A; stops 6-10: form A + form B mix
  // ONE Pirate Island map (Joe 2026-11-28): operations Add, Sub, Mult, Div, Mixed, Add, Sub, Div, Mult, Mixed (Joe 2026-12-01: 8 = division, 9 = multiplication); each stop has 4 arcade levels.
  const STOP_OPS = ["add", "sub", "mul", "div", "mixed", "add", "sub", "div", "mul", "mixed"], LEVELS = 4;
  const opAtStop = stop => STOP_OPS[Math.min(STOPS, Math.max(1, stop)) - 1];
  const itemCache = {};
  function itemsFor(op, form) {
    const k = op + ":" + form; if (itemCache[k]) return itemCache[k];
    const out = [];
    factsFor(op).forEach(f => {
      const base = f.id.slice(f.id.indexOf(":") + 1);
      if (form === "A") out.push(Object.assign({}, f, { id: op + ":A:" + base, form: "A", pos: 2 }));
      else [0, 1].forEach(pos => { if (solutions(f, pos) === 1) out.push(Object.assign({}, f, { id: op + ":B" + pos + ":" + base, form: "B", pos })); });
    });
    return (itemCache[k] = out);
  }
  function poolKey(op, stop) { return op + (stop >= FORM_B_FROM ? ":AB" : ":A"); }
  function poolFor(op, stop) {
    const k = poolKey(op, stop); if (itemCache[k]) return itemCache[k];
    if (op === "mixed") return (itemCache[k] = [].concat(...OP_ORDER.map(o => poolFor(o, stop))));   // mixed = all four operations' pools
    return (itemCache[k] = stop >= FORM_B_FROM ? itemsFor(op, "A").concat(itemsFor(op, "B")) : itemsFor(op, "A"));
  }
  function holds(op, x, y, z) {
    if (op === "add") return x + y === z;
    if (op === "sub") return x - y === z;
    if (op === "mul") return x * y === z;
    return y !== 0 && x === y * z;
  }
  function check(f, pos, v) { if (f && f.tri) return v === f.ans; const n = [f.x, f.y, f.z]; n[pos] = v; return holds(f.op, n[0], n[1], n[2]); }
  function answerOf(f, pos) { if (f && f.tri) return f.ans; return [f.x, f.y, f.z][pos]; }
  // auto-check while typing (no Go key): "right" the moment the digits equal the answer,
  // "wrong" once as many digits as the answer are typed but they don't match, else "wait"
  function autoCheck(entry, answer) {
    const want = String(answer); if (!entry) return "wait";
    if (entry === want) return "right";
    return entry.length >= want.length ? "wrong" : "wait";
  }
  function solutions(f, pos) { let c = 0; for (let v = 0; v <= 200; v++) if (check(f, pos, v)) c++; return c; }
  // Mixed stops: one shuffle bag of their own, but every item's mastery (m / w / done) lives in its own operation's state,
  // so a fact exploded at a "+" stop is exploded at the mixed stops too (and the other way round).
  function mixedState(own, stateOf) {
    const view = key => new Proxy({}, {
      get: (_, id) => typeof id === "string" ? stateOf(id.slice(0, id.indexOf(":")))[key][id] : undefined,
      set: (_, id, v) => { stateOf(id.slice(0, id.indexOf(":")))[key][id] = v; return true; },
      deleteProperty: (_, id) => { delete stateOf(id.slice(0, id.indexOf(":")))[key][id]; return true; },
      has: (_, id) => id in stateOf(id.slice(0, id.indexOf(":")))[key]
    });
    own.m = view("m"); own.w = view("w"); own.done = view("done"); return own;
  }
  function newState(op) { return { v: 2, op, m: {}, w: {}, done: {}, bag: [], bagKey: null, last: null, rounds: 0, wins: 0 }; }
  function shuffle(a, rng) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  // Shuffle-bag "cycle": every fact still in play goes in once per cycle, a missed fact (weight 2) twice.
  function refill(st, rem, rng) { const add = []; rem.forEach(f => { for (let k = 0; k < (st.w[f.id] || 1); k++) add.push(f.id); }); st.bag = shuffle(add, rng).concat(st.bag); }
  function remaining(st, pool) { return pool.filter(f => !st.done[f.id]); }
  // FORM GATE (Joe 2026-12-02 t265: "second and third way problems appear only after all the first way of that operation have been exploded").
  // A form B item ("__ + 2 = 4" = B0, "2 + __ = 4" = B1) may only be drawn once EVERY form A item ("2 + 2 = __") of its own operation (f.op)
  // has exploded (opFirstMastered). The pool still lists both forms from landmark 6 on (so the "Facts conquered" count and the operation
  // bonus cover all of them), but the gate is applied every time a problem is picked. On mixed stops st is the mixedState proxy, so
  // st.done[id] reads each operation's own mastery. memo (optional) caches the per-operation answer within one pick.
  function formAId(f) { const p = f.id.split(":"); return p[0] + ":A:" + p.slice(2).join(":"); }
  function formReady(st, f, memo) {
    if (f.form !== "B") return true;
    const op = f.op || f.id.slice(0, f.id.indexOf(":")), m = memo || {};
    if (!(op in m)) m[op] = opFirstMastered(st, op);
    return m[op];
  }
  // LIVE POOL (Joe t567u): "once an operation's first way is mastered it should ONLY serve the two remaining ways". Landmarks 1-5 list form A only,
  // so when an operation's first way finished there (mid-minute, or on a replay) the pool ran dry and the game kept REVIEWING first-way facts
  // ("2 + 2 = __") instead of moving on. livePool() adds an operation's form B items (B0 and B1) to any pool that has that operation's form A
  // the moment its first way is mastered, so the very next problem is a 2nd/3rd-way one; it is re-read on every pick, no reload or new level needed.
  // Pools that already list both forms (landmarks 6-10, the duel, Part 2) come back unchanged. Extended lists are cached per pool.
  const liveCache = new WeakMap();
  function livePool(st, pool) {
    if (!pool || !pool.length || pool.p2tri) return pool;
    let info = liveCache.get(pool);
    if (!info) {
      const aOps = [], hasB = {}; pool.forEach(f => { const op = f.op || f.id.slice(0, f.id.indexOf(":")); if (f.form === "B") hasB[op] = 1; else if (f.form === "A" && aOps.indexOf(op) < 0) aOps.push(op); });
      info = { need: aOps.filter(op => !hasB[op]), ext: {} }; liveCache.set(pool, info);
    }
    if (!info.need.length) return pool;
    const add = info.need.filter(op => opFirstMastered(st, op)); if (!add.length) return pool;
    const k = add.join(",");
    return info.ext[k] || (info.ext[k] = pool.concat(...add.map(op => itemsFor(op, "B"))));
  }
  function eligible(st, pool) { const memo = {}; return remaining(st, pool).filter(f => formReady(st, f, memo)); }
  // Joe t567u: the moment an operation's 2nd/3rd ways open up (its first way is mastered) its form B facts are shuffled into the cycle that is
  // already running, so they start showing up at once instead of after the rest of a long mixed / duel cycle has been played through. Once per
  // operation per save (st.binj); an empty bag refills with everything anyway.
  function injectNewForms(st, rem, rng) {
    const seen = st.binj || (st.binj = {}), per = {};
    rem.forEach(f => { if (f.form === "B") { const op = f.op || f.id.slice(0, f.id.indexOf(":")); if (!seen[op]) (per[op] = per[op] || []).push(f.id); } });
    Object.keys(per).forEach(op => {
      seen[op] = 1;
      if (!st.bag.length) return;
      const have = new Set(st.bag), ids = per[op].filter(id => !have.has(id));
      ids.forEach(id => { st.bag.splice(st.bag.length - Math.floor(rng() * (Math.min(st.bag.length, ids.length * 3) + 1)), 0, id); });
    });
  }
  // Returns the next item. When every item in this pool has exploded, it keeps drilling with a light REVIEW:
  // a random exploded item (item.review = true in the result). See grade() for how review answers count.
  function pick(st, pool, rng, key) {
    pool = livePool(st, pool);   // an operation whose first way is mastered now also serves its 2nd and 3rd ways (landmarks 1-5 list form A only)
    if (key && st.bagKey !== key) { st.bag = []; st.bagKey = key; }   // pool changed (stop 5 -> 6): start a fresh cycle
    const rem = eligible(st, pool);
    if (!rem.length) {
      if (!pool.length) return null;
      // review never draws a locked form B: if some operation's first way isn't all exploded (form A outside this pool), its form B stays out
      const memo = {}, open = pool.filter(f => formReady(st, f, memo)), rv = open.length ? open : pool;
      let f; for (let i = 0; i < 4; i++) { f = rv[Math.floor(rng() * rv.length)]; if (f.id !== st.last || rv.length === 1) break; }
      st.last = f.id; return Object.assign({}, f, { review: true });
    }
    const byId = {}; rem.forEach(f => { byId[f.id] = f; });
    st.bag = st.bag.filter(id => byId[id]);
    injectNewForms(st, rem, rng);
    for (let tries = 0; tries < 3; tries++) {
      if (!st.bag.length) refill(st, rem, rng);
      for (let i = st.bag.length - 1; i >= 0; i--) {
        const id = st.bag[i];
        if (id !== st.last || rem.length === 1) { st.bag.splice(i, 1); st.last = id; return byId[id]; }
      }
      refill(st, rem, rng); // only the item just shown is left in this cycle: start the next cycle under it
    }
    return rem[0];
  }
  // Grade one appearance of a fact. kind: "quick" (<=2 s), "ok" (2-5 s, no change), "slow" (>5 s) or "wrong".
  // A miss (wrong or slow) drops one color step and sets weight 2; a copy is also slipped into the current cycle
  // so it comes back soon. A quick-correct adds a step and resets weight to 1; the 3rd step conquers (explodes) it.
  // REVIEW of an exploded item (only once a whole pool is exploded): nothing changes, right or wrong. An exploded fact
  // NEVER comes back into play (Joe 2026-12-01: facts mastered only ever goes up; the list only narrows).
  function grade(st, id, correct, secs, rng) {
    if (String(id).slice(0, 4) === "tri:") return { kind: !correct ? "wrong" : secs <= TRI_QUICK_SECS ? "quick" : secs <= TRI_SLOW_SECS ? "ok" : "slow", step: 0, exploded: false, review: true, tri: true };   // Part 2 three-term step-up: no mastery state, nothing changes
    if (st.done[id]) {
      const kind = !correct ? "wrong" : secs <= QUICK_SECS ? "quick" : secs <= SLOW_SECS ? "ok" : "slow";
      return { kind, step: 0, exploded: false, review: true };
    }
    const m0 = st.m[id] || 0;
    if (correct && secs <= QUICK_SECS) {
      const m = m0 + 1; delete st.w[id];
      if (m >= STEPS_TO_EXPLODE) {
        st.done[id] = 1; delete st.m[id]; st.bag = st.bag.filter(x => x !== id);
        if (id.split(":")[1] === "A" && opFirstMastered(st, id.slice(0, id.indexOf(":")))) ["B0", "B1"].forEach(b => { const bid = id.replace(":A:", ":" + b + ":"); if (st.bag.indexOf(bid) < 0 && !st.done[bid]) st.bag.splice(Math.floor(rng() * (st.bag.length + 1)), 0, bid); });   // the LAST form A of this operation just exploded, so its form B is unlocked: slip this fact's B0/B1 into the current cycle (pick() drops any not in this pool)
        return { kind: "quick", step: m, exploded: true }; }
      st.m[id] = m; return { kind: "quick", step: m, exploded: false };
    }
    if (!correct || secs > SLOW_SECS) {
      const m = Math.max(0, m0 - 1); if (m) st.m[id] = m; else delete st.m[id];
      st.w[id] = MISS_WEIGHT;
      if (st.bag.indexOf(id) < 0) st.bag.splice(Math.floor(rng() * (st.bag.length + 1)), 0, id);
      return { kind: correct ? "slow" : "wrong", step: m, exploded: false };
    }
    return { kind: "ok", step: m0, exploded: false };
  }
  function conquered(st, pool) { return pool.length - remaining(st, pool).length; }
  function livesFor(win, secsLeft, strength) {
    if (!win) return { base: BASE_LIVES, time: 0, strength: 0, total: BASE_LIVES };
    const t = Math.floor(Math.max(0, secsLeft) / SECS_PER_LIFE), s = strengthLives(strength);
    return { base: BASE_LIVES, time: t, strength: s, total: BASE_LIVES + t + s };
  }
  // ---- journey: one Pirate Island map, stops 1-10 (11 = the end), 4 arcade levels per stop ----
  // j = { v: 3, op: 0, stop: 1..11, level: 1..4, phase: "math" | "arcade", lives, carry, done, best: { stop, level, done } }
  // stop / level / phase / lives / carry / done = where Rex stands NOW (the last level played, or the next one once it is passed). A player may tap any
  // landmark already reached and play from there. best = the FURTHEST spot ever reached (never goes down): it decides which landmarks can be tapped,
  // the scoreboard row and ranking, and best.done = Pete was beaten once.
  function newJourney() { return { v: 3, op: 0, stop: 1, level: 1, phase: "math", lives: 0, carry: 0, done: false, best: { stop: 1, level: 1, done: false } }; }
  const bestPos = b => (b && b.done) ? 1000 : (Math.max(1, Math.min(END_STOP, (b && b.stop) | 0 || 1)) * 10 + Math.max(1, Math.min(LEVELS, (b && b.level) | 0 || 1)));
  const spotOf = j => ({ stop: Math.max(1, Math.min(END_STOP, j.stop | 0 || 1)), level: Math.max(1, Math.min(LEVELS, j.level | 0 || 1)), done: !!j.done });
  // raise j.best to the current spot when the current spot is further (teacher-jump journeys never move it); old saves start with best = current
  function touchBest(j) {
    if (!j) return j;
    if (!j.best || typeof j.best !== "object") { j.best = j.done ? { stop: END_STOP, level: LEVELS, done: true } : spotOf(j); return j; }
    j.best = { stop: Math.max(1, Math.min(END_STOP, j.best.stop | 0 || 1)), level: Math.max(1, Math.min(LEVELS, j.best.level | 0 || 1)), done: !!j.best.done };
    if (j.tp) return j;
    const c = spotOf(j);
    if (c.done) { j.best = { stop: END_STOP, level: LEVELS, done: true }; return j; }
    if (!j.best.done && bestPos(c) > bestPos(j.best)) j.best = { stop: c.stop, level: c.level, done: false };
    return j;
  }
  // may a player move to this landmark? only ones already reached (never further than best); the one Rex stands on is not a move
  function canMoveTo(j, stop) {
    if (!j || !Number.isInteger(stop) || stop < 1 || stop > END_STOP) return false;
    touchBest(j); if (j.stop === stop) return false;
    return j.best.done || stop <= j.best.stop;
  }
  // move Rex to a reached landmark: the math minute comes first, lives left over from where he stood carry on to the next minute won
  function moveTo(j, stop) {
    if (!canMoveTo(j, stop)) return false;
    const left = j.phase === "arcade" ? (j.lives || 0) : (j.carry || 0);
    j.carry = left; j.lives = 0; j.lastCarry = 0; j.phase = "math"; j.level = 1; j.stop = stop; j.done = false; return true;
  }
  // older saves (one journey per operation) start over on the new map; facts already conquered are kept
  function upgradeJourney(j) { if (!(j && j.v === 3)) return newJourney(); if (j.phase === "arcade" && !(j.lives > 0)) j.phase = "math"; return touchBest(j); }
  // passed a math round: lives earned in it are added to any leftover lives carried from the last landmark
  function mathPassed(j, earned) { j.lastCarry = j.carry || 0; j.lives = earned.total + j.lastCarry; j.carry = 0; j.phase = "arcade"; return j; }
  // lost a life in the arcade; at 0 lives it's back to a math minute at the same stop; the arcade level reached is kept
  function arcadeLoseLife(j) { j.lives = Math.max(0, j.lives - 1); if (!j.lives) { j.phase = "math"; j.carry = 0; } return j; }
  // cleared an arcade level: levels 1-3 -> next level with the same lives; level 4 (or leaving for the duel) -> leftover lives
  // carry to the next landmark. Every landmark, the duel too, still starts with a math minute; carried lives are added after it.
  function arcadeBeat(j) {
    j.level = j.level || 1;
    if (j.level < LEVELS) { j.level++; return j; }
    j.carry = j.lives; j.lives = 0; j.phase = "math"; j.level = 1; j.stop++;
    if (j.stop > STOPS) j.stop = END_STOP;
    return j;
  }
  function nextJourney(j) { if (j.stop === END_STOP) j.done = true; return j; }
  // ---- POINTS (Joe, 2026-12-01). Points only ever go up and stay separate from coins/treasure. ----
  // Math answer: right on the first try in <= QUICK_SECS (the same line that changes a fact's color) = 100,
  // over that up to SLOW_SECS = 50, slower or wrong = 0; wrong first and then right = 0.
  // Round win: perfect (no mistakes) +1000; time bonus 1 point per 1/30 s left. Fact explode +300 (an exploded fact never
  // comes back, so once per fact). Coin/gold +500, once per coin. Arcade level pass L1 2,000 ... L4 8,000, once per level,
  // no extra landmark bonus. Duel: strike 500, spin 1,000, flip 3,000; clash / Pete strikes 0. The final win pays 200,000 once (MISSION; it replaces the old 1000 for Pete into the drink).
  // Joe t463u (2026-12-07): the arcade, duel and mission are 10x what they were (mastery bonuses: first way 20,000 / 20,000 / 25,000 / 30,000, all three ways 35,000 / 35,000 / 40,000 / 45,000) (math stays: 100 / 50 / 300 / 1,000 / 30 a second), so a landmark's arcade is worth
  // more than a few math minutes. Old saves get a one-time top-up for what they already earned: see rescale10x below.
  // Streaks, fact color changes, jumps/hops/traps: 0. Teacher Arcade Test and teacher Jump: 0.
  // All facts in one operation (all three formats) +10000 once (Joe 2026-12-01: 10000).
  const PTS = { QUICK: 100, OK: 50, PERFECT: 1000, PER_SEC: 30, EXPLODE: 300, COIN: 500, LEVEL: [2000, 4000, 6000, 8000],
    DUEL: { rex: 500, spin: 1000, flip: 3000, clash: 0, pete: 0, timeout: 0 }, MISSION: 200000 };   // Joe t463u: 200,000 for completing the mission (20,000 before 2026-12-07)   // MISSION: "Mission accomplished" after beating Pete at duel level 4, once ever. It REPLACES the old DUEL_WIN 1000 (Joe 2026-12-02): the final win pays 5000 in total
  // Joe 2026-12-01: 10000. Awarded once per operation the moment every fact in ALL THREE formats is mastered
  // (form A: "2 + 2 = __"; form B0: "__ + 2 = 4"; form B1: "2 + __ = 4"). Early landmarks only use form A, so
  // finishing that pool is not enough. Multiplication omits 14+14 form-B items that have more than one right
  // answer (0 × __ = 0 and __ × 0 = 0). Pay key "opm:add" (etc.) so reload, cloud sync and guest merge never double-award.
  const OP_MASTERY_BONUS = { add: 35000, sub: 35000, mul: 40000, div: 45000 };   // Joe t463u (2026-12-08): add/sub 35,000, multiply 40,000, divide 45,000 (10,000 / 10,000 / 12,500 / 15,000 before)
  function opMasteryPool(op) { return poolFor(op, FORM_B_FROM); }
  function opMastered(st, op) {
    if (!st || !st.done) return false;
    const pool = opMasteryPool(op);
    for (let i = 0; i < pool.length; i++) if (!st.done[pool[i].id]) return false;
    return pool.length > 0;
  }
  function awardOpMastery(rec, op) {
    const st = rec && rec.pools && rec.pools[op];
    if (!st || !opMastered(st, op)) return 0;
    return addPoints(rec, OP_MASTERY_BONUS[op] || 0, "opm:" + op);
  }
  // Joe 2026-12-02: +2,000 once per operation when every fact is mastered in the FIRST WAY only (form A, "2 + 2 = __"). Pay key "opm1:add".
  const OP_FIRST_BONUS = { add: 20000, sub: 20000, mul: 25000, div: 30000 };   // Joe t463u (2026-12-08): add/sub 20,000, multiply 25,000, divide 30,000 (2,500 / 2,500 / 3,500 / 4,500 before)
  function firstWayPool(op) { return poolFor(op, 1); }   // landmarks 1-5 are form A only
  function opFirstMastered(st, op) {
    if (!st || !st.done) return false;
    const pool = firstWayPool(op);
    for (let i = 0; i < pool.length; i++) if (!st.done[pool[i].id]) return false;
    return pool.length > 0;
  }
  function awardFirstWay(rec, op) {
    const st = rec && rec.pools && rec.pools[op];
    if (!st || !opFirstMastered(st, op)) return 0;
    return addPoints(rec, OP_FIRST_BONUS[op] || 0, "opm1:" + op);
  }
  // both celebrations can come due in the same moment: for each operation the first way is listed before the whole family, each paid once
  // Joe t522u: the GRAND FINALE, once ever (pay key "opmall"): every fact, all three ways, in all four operations. It replaces the last
  // operation's family screen (that family bonus is still paid, plus OP_ALL_BONUS), so the list never has a family screen after it.
  const OP_ALL_BONUS = 100000;
  function allOpsMastered(rec) { return !!(rec && rec.pools) && OP_ORDER.every(op => opMastered(rec.pools[op], op)); }
  function awardDueOpMastery(rec) {
    const got = [];
    OP_ORDER.forEach(op => { const f = awardFirstWay(rec, op); if (f) got.push({ op, n: f, kind: "first" }); const n = awardOpMastery(rec, op); if (n) got.push({ op, n, kind: "family" }); });
    if (allOpsMastered(rec)) {
      const g = addPoints(rec, OP_ALL_BONUS, "opmall");
      if (g) {
        let i = -1; for (let k = got.length - 1; k >= 0; k--) if (got[k].kind === "family") { i = k; break; }
        const fam = i >= 0 ? got.splice(i, 1)[0] : null;
        got.push({ op: fam ? fam.op : OP_ORDER[OP_ORDER.length - 1], n: (fam ? fam.n : 0) + g, kind: "grand", family: fam ? fam.n : 0, grand: g });
      }
    }
    return got;
  }
  function answerPoints(correct, firstTry, secs, tri) { if (!correct || !firstTry) return 0; const q = tri ? TRI_QUICK_SECS : QUICK_SECS, sl = tri ? TRI_SLOW_SECS : SLOW_SECS; return secs <= q ? PTS.QUICK : secs <= sl ? PTS.OK : 0; }
  function timeBonus(secsLeft) { return Math.max(0, Math.floor(Math.max(0, +secsLeft || 0) * PTS.PER_SEC + 1e-6)); }
  function roundBonus(win, mistakes, secsLeft) { return win ? { perfect: mistakes === 0 ? PTS.PERFECT : 0, time: timeBonus(secsLeft) } : { perfect: 0, time: 0 }; }
  function levelPoints(level) { return PTS.LEVEL[Math.max(1, Math.min(LEVELS, level | 0 || 1)) - 1]; }
  function duelPoints(move) { return PTS.DUEL[move] || 0; }
  // Add n points to a save record. payKey (e.g. "lv:3-2", "duel") pays only the first time. Never subtracts.
  function addPoints(rec, n, payKey) {
    n = Math.floor(+n || 0); if (!rec || n <= 0) return 0;
    const p = rec.points || (rec.points = { total: 0, paid: {} }); p.paid = p.paid || {};
    if (payKey) { if (p.paid[payKey]) return 0; p.paid[payKey] = 1; }
    p.total = (p.total || 0) + n; return n;
  }
  // ---- ONE-TIME TOP-UP for the 10x change (Joe t463u, 2026-12-07) ----
  // A save made before the change already got the OLD amounts. When it first loads (or is merged) it gets the difference for what its own
  // records show it earned: each paid level pass ("lv:<stop>-<level>"), each coin picked up (rec.coins), each first-way bonus ("opm1:<op>"),
  // each whole-family bonus ("opm:<op>") and the mission ("mission"; always paid 20,000 since 2026-12-02, and every save is newer than that).
  // Fairness rules (Joe t474u): the total is NEVER scaled (math points stay as they were); only the exact difference for one-time awards the save records is added;
  // coins count only from rec.coins (each entry paid 150), never rec.treasure (it also holds perfect-minute coins that paid no points); duel moves and
  // past re-passes are not recorded, so they are NOT guessed (past players get slightly less, never more); teacher test / jump saves get nothing.
  // Not recoverable (not recorded per item): duel move points and past re-passes of levels. Math points never change.
  // Guard: points.paid["rescale10x"]. New saves are created with it already set, so they are never topped up; it also travels with the
  // save through reloads, cloud sync and merges (paid keys are united), so it can only ever run once per save.
  const RESCALE_KEY = "rescale10x";
  const OLD_PTS = { LEVEL: [200, 400, 600, 800], COIN: 150, FIRST: { add: 2500, sub: 2500, mul: 3500, div: 4500 }, MASTERY: { add: 10000, sub: 10000, mul: 12500, div: 15000 }, MISSION: 20000 };
  function rescale10xParts(rec) {
    const paid = (rec && rec.points && rec.points.paid) || {}, parts = { levels: 0, coins: 0, first: 0, family: 0, mission: 0 };
    Object.keys(paid).forEach(k => {
      let m;
      if ((m = /^lv:\d+-(\d+)$/.exec(k))) { const l = Math.max(1, Math.min(LEVELS, +m[1] | 0 || 1)) - 1; parts.levels += PTS.LEVEL[l] - OLD_PTS.LEVEL[l]; }
      else if ((m = /^opm1:(\w+)$/.exec(k)) && OLD_PTS.FIRST[m[1]]) parts.first += (OP_FIRST_BONUS[m[1]] || 0) - OLD_PTS.FIRST[m[1]];
      else if ((m = /^opm:(\w+)$/.exec(k)) && OLD_PTS.MASTERY[m[1]]) parts.family += (OP_MASTERY_BONUS[m[1]] || 0) - OLD_PTS.MASTERY[m[1]];
      else if (k === "mission") parts.mission += PTS.MISSION - OLD_PTS.MISSION;
    });
    let coins = 0; const bag = (rec && rec.coins) || {};
    Object.keys(bag).forEach(k => { if (Array.isArray(bag[k])) coins += new Set(bag[k]).size; });
    parts.coins = coins * (PTS.COIN - OLD_PTS.COIN);
    return parts;
  }
  // returns the points added (0 when already done, for a brand-new save, or when there is nothing to add). Never subtracts.
  function rescale10x(rec) {
    if (!rec) return 0;
    if (!rec.points || typeof rec.points !== "object") { rec.points = { total: 0, paid: {} }; rec.points.paid[RESCALE_KEY] = 1; return 0; }   // never had points: nothing was paid at the old amounts
    const p = rec.points; p.paid = p.paid || {};
    if (p.paid[RESCALE_KEY]) return 0;
    if (rec.journey && rec.journey.tp) { p.paid[RESCALE_KEY] = 1; return 0; }   // a teacher test / jump save never gets points (flag set, nothing added)
    const t = rescale10xParts(rec), add = Math.max(0, t.levels + t.coins + t.first + t.family + t.mission);
    p.paid[RESCALE_KEY] = 1; p.total = (+p.total || 0) + add; return add;
  }

  // ---- PART 2 math (Joe t496u / t497u, 2026-12-11) ----
  // Part 2 keeps pulling facts that are NOT mastered yet. Inside one operation the existing form gate applies: once every form A
  // ("2 + 2 = __") of that operation has exploded, form B ("__ + 2 = 4") and form C ("2 + __ = 4", stored as B0 / B1) unlock together.
  // When a landmark's own operation is mastered all three ways, the operations that are still unmastered sub in for it. Once ALL FOUR
  // operations are mastered all three ways, the landmark steps up to three-term mental-math problems (triItem) in its own operation.
  const TRI_QUICK_SECS = 3.0, TRI_SLOW_SECS = 7.5;   // a slightly more generous quick window for three numbers
  function p2Plan(stateOf, stopOp) {
    const unm = ops => ops.filter(o => !opMastered(stateOf(o), o));
    const home = stopOp === "mixed" ? OP_ORDER.slice() : [stopOp];
    let use = unm(home), sub = false;
    if (!use.length) { use = unm(OP_ORDER); sub = use.length > 0; }
    if (!use.length) return { mode: "tri", op: stopOp, ops: [], sub: false };
    return { mode: "facts", ops: use, sub };
  }
  function p2Pool(ops) { return [].concat(...ops.map(o => poolFor(o, FORM_B_FROM))); }
  // three-term problems: exact whole-number answers, never negative, every division step clean. Mixed = left to right "+/-" or "x then +".
  function triItem(op, rng) {
    rng = rng || Math.random;
    const R = (a, b) => a + Math.floor(rng() * (b - a + 1));
    let k = op === "mixed" ? ["mixA", "mixM"][R(0, 1)] : op, t, ans;
    if (k === "add") { const a = R(1, 9), b = R(1, 9), c = R(1, 9); t = [a, "+", b, "+", c]; ans = a + b + c; }
    else if (k === "sub") { const b = R(1, 9), c = R(1, 9), a = Math.min(20, b + c + R(0, 9)); t = [a, OPS.sub, b, OPS.sub, c]; ans = a - b - c; }
    else if (k === "mul") { let a, b, c; do { a = R(2, 5); b = R(2, 5); c = R(2, 5); } while (a * b * c > 100); t = [a, OPS.mul, b, OPS.mul, c]; ans = a * b * c; }
    else if (k === "div") { let a, b, c, q; do { q = R(1, 9); b = R(2, 5); c = R(2, 5); a = q * b * c; } while (a > 100); t = [a, OPS.div, b, OPS.div, c]; ans = q; }
    else if (k === "mixA") { const a = R(2, 9), b = R(1, 9), c = R(1, Math.min(9, a + b)); t = [a, "+", b, OPS.sub, c]; ans = a + b - c; }
    else { const a = R(2, 9), b = R(2, 9), c = R(1, 9); t = [a, OPS.mul, b, "+", c]; ans = a * b + c; }
    return { id: "tri:" + k + ":" + t.join(""), op: op, tri: true, terms: t, ans, pos: 3, form: "T", review: true, x: t[0], y: t[2], z: ans };
  }
  function triValue(t) {   // left to right, x before + (the only mixed shape is a x b + c); used by the tests
    if (t[1] === OPS.mul && t[3] === "+") return t[0] * t[2] + t[4];
    const ap = (v, o, w) => o === "+" ? v + w : o === OPS.sub ? v - w : o === OPS.mul ? v * w : v / w;
    return ap(ap(t[0], t[1], t[2]), t[3], t[4]);
  }
  return { TRI_QUICK_SECS, TRI_SLOW_SECS, p2Plan, p2Pool, triItem, triValue, RESCALE_KEY, OLD_PTS, rescale10x, rescale10xParts, QUICK_SECS, SLOW_SECS, MISS_WEIGHT, STEPS_TO_EXPLODE, ROUND_SECS, PROBLEMS_PER_ROUND, STRENGTH_START, STRENGTH_PER_MISTAKE, STRENGTH_LOSE_AT,
    SECS_PER_LIFE, BASE_LIVES, PERFECT_LIVES, strengthLives, OPS, OP_NAMES, OP_ORDER, STOPS, END_STOP, FORM_B_FROM, STOP_OPS, LEVELS, opAtStop, mixedState, upgradeJourney, factsFor, itemsFor, poolKey, poolFor, holds, check, answerOf, solutions, newState, pick, grade,
    autoCheck, newJourney, bestPos, touchBest, canMoveTo, moveTo, mathPassed, arcadeLoseLife, arcadeBeat, nextJourney,
    livePool, OP_FIRST_BONUS, firstWayPool, opFirstMastered, awardFirstWay, remaining, eligible, formAId, formReady, conquered, livesFor, PTS, OP_MASTERY_BONUS, OP_ALL_BONUS, allOpsMastered, opMasteryPool, opMastered, awardOpMastery, awardDueOpMastery, answerPoints, timeBonus, roundBonus, levelPoints, duelPoints, addPoints };
})();
/*ENGINE-END*/
