// Unit tests for the picker / mastery / lives / journey logic. Run: node qa/engine.test.js
const fs = require("fs"), path = require("path"), assert = require("assert");
const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const src = html.slice(html.indexOf("/*ENGINE-START*/"), html.indexOf("/*ENGINE-END*/"));
const E = new Function(src + "; return FFEngine;")();
function rngFrom(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
let n = 0; const t = (name, fn) => { fn(); n++; console.log("ok -", name); };

t("fact and item counts", () => {
  assert.equal(E.factsFor("add").length, 196); assert.equal(E.factsFor("sub").length, 196);
  assert.equal(E.factsFor("mul").length, 196); assert.equal(E.factsFor("div").length, 169);
  assert.equal(E.itemsFor("add", "A").length, 196); assert.equal(E.itemsFor("add", "B").length, 392);
  assert.equal(E.itemsFor("sub", "B").length, 392); assert.equal(E.itemsFor("div", "B").length, 338);
  assert.equal(E.itemsFor("mul", "B").length, 392 - 28); // "0 x __ = 0" and "__ x 0 = 0" left out
  E.OP_ORDER.forEach(op => { const ids = E.poolFor(op, 6).map(f => f.id); assert.equal(new Set(ids).size, ids.length); });
});
t("stops 1-5 = form A only; stops 6-10 = form A + form B mix", () => {
  for (let s = 1; s <= 5; s++) assert(E.poolFor("add", s).every(f => f.form === "A" && f.pos === 2));
  for (let s = 6; s <= 10; s++) { const p = E.poolFor("add", s); assert.equal(p.length, 196 + 392); assert(p.some(f => f.pos === 0) && p.some(f => f.pos === 1) && p.some(f => f.pos === 2)); }
});
t("subtraction never negative, division has no zero", () => {
  E.factsFor("sub").forEach(f => { assert(f.z >= 0 && f.z <= 13 && f.y <= 13); assert(E.holds("sub", f.x, f.y, f.z)); });
  E.factsFor("div").forEach(f => { assert(f.x > 0 && f.y > 0 && f.z > 0 && f.y <= 13 && f.z <= 13); assert(E.holds("div", f.x, f.y, f.z)); });
});
t("every form-B item has exactly one right answer", () => {
  E.OP_ORDER.forEach(op => E.itemsFor(op, "B").forEach(f => assert.equal(E.solutions(f, f.pos), 1, f.id)));
  const f = { op: "div", x: 144, y: 12, z: 12 }; assert(E.check(f, 2, 12)); assert(!E.check(f, 2, 11)); assert(E.check(f, 0, 144));
});
t("each form has its own status: 2+2=__ mastered does not master 2+__=4 or __+2=4", () => {
  const st = E.newState("add"), r = rngFrom(1);
  [1, 1, 1].forEach(s => E.grade(st, "add:A:2,2", true, s, r));
  assert(st.done["add:A:2,2"]); assert(!st.done["add:B0:2,2"] && !st.done["add:B1:2,2"]);
  const p6 = E.poolFor("add", 6); assert.equal(E.conquered(st, p6), 1); assert.equal(E.remaining(st, p6).length, 587);
  assert(E.remaining(st, p6).some(f => f.id === "add:B1:2,2"));
});
t("quick x3 explodes and removes from rotation; colors step 1,2", () => {
  const st = E.newState("add"), r = rngFrom(2), id = "add:A:3,4";
  assert.deepEqual(E.grade(st, id, true, 1.5, r), { kind: "quick", step: 1, exploded: false });
  assert.equal(E.grade(st, id, true, 2.0, r).step, 2);
  assert(E.grade(st, id, true, 0.8, r).exploded); assert(st.done[id]);
  const pool = E.poolFor("add", 1); for (let i = 0; i < 2000; i++) assert.notEqual(E.pick(st, pool, r, "add:A").id, id);
});
t("exploded form-A items stay out of the stop 6-10 mix", () => {
  const st = E.newState("add"), r = rngFrom(3), id = "add:A:5,5"; st.done[id] = 1;
  const pool = E.poolFor("add", 7); for (let i = 0; i < 3000; i++) assert.notEqual(E.pick(st, pool, r, "add:AB").id, id);
});
t("2-5 s correct: no change", () => {
  const st = E.newState("add"), r = rngFrom(4), id = "add:A:1,1";
  E.grade(st, id, true, 1, r); assert.equal(E.grade(st, id, true, 3.5, r).kind, "ok"); assert.equal(st.m[id], 1); assert(!st.w[id]);
  assert.equal(E.grade(st, id, true, 5.0, r).kind, "ok");
});
t("miss (wrong or >5 s) drops a step, sets weight 2", () => {
  const st = E.newState("add"), r = rngFrom(5), id = "add:A:2,2";
  E.grade(st, id, true, 1, r); E.grade(st, id, true, 1, r); assert.equal(st.m[id], 2);
  let g = E.grade(st, id, false, 1, r); assert.equal(g.kind, "wrong"); assert.equal(st.m[id], 1); assert.equal(st.w[id], 2);
  g = E.grade(st, id, true, 5.01, r); assert.equal(g.kind, "slow"); assert(!st.m[id]); assert.equal(st.w[id], 2);
  E.grade(st, id, true, 1, r); assert(!st.w[id], "quick resets weight");
});
t("cycle: every item once per cycle, weighted twice; never back-to-back", () => {
  const st = E.newState("add"), r = rngFrom(6), pool = E.poolFor("add", 1);
  const missed = pool.slice(0, 20).map(f => f.id); missed.forEach(id => { st.w[id] = 2; });
  const counts = {}; let last = null;
  for (let i = 0; i < (pool.length + missed.length) * 50; i++) { const f = E.pick(st, pool, r, "add:A"); assert.notEqual(f.id, last); last = f.id; counts[f.id] = (counts[f.id] || 0) + 1; }
  pool.forEach(f => assert.equal(counts[f.id], missed.includes(f.id) ? 100 : 50, f.id));
});
t("pool change (stop 5 -> 6) starts a fresh cycle", () => {
  const st = E.newState("add"), r = rngFrom(7);
  E.pick(st, E.poolFor("add", 5), r, "add:A"); assert.equal(st.bag.length, 195);
  E.pick(st, E.poolFor("add", 6), r, "add:AB"); assert.equal(st.bag.length, 195, "no form A mastered: only the form A items are in the cycle"); assert.equal(st.bagKey, "add:AB");
});
// Joe 2026-12-02 t265: form B (missing operand, the 2nd and 3rd ways) only after EVERY form A of that operation has exploded, at every landmark, in math rounds and the duel
t("form gate: a student with no form A mastered gets form A only, even at landmarks 6-10 (valid pool)", () => {
  for (const [op, stop] of [["add", 6], ["sub", 7], ["div", 8], ["mul", 9], ["mixed", 10], ["add", 10]]) {
    const st = op === "mixed" ? E.mixedState(E.newState("mixed"), (() => { const S = {}; return o => S[o] || (S[o] = E.newState(o)); })()) : E.newState(op), r = rngFrom(40 + stop), pool = E.poolFor(op, stop);
    assert(E.eligible(st, pool).length > 0 && E.eligible(st, pool).every(f => f.form === "A" && f.pos === 2), op + " " + stop + ": the playable pool is form A only");
    for (let i = 0; i < 500; i++) { const f = E.pick(st, pool, r, E.poolKey(op, stop)); assert(f.form === "A" && f.pos === 2 && !f.review, op + " " + stop + ": drew " + f.id); }
  }
});
const masterA = (st, op, every) => E.itemsFor(op, "A").forEach((f, i) => { if (i % every === 0) st.done[f.id] = 1; });
t("form gate: half of addition's form A exploded -> still no addition form B", () => {
  const st = E.newState("add"), r = rngFrom(41), pool = E.poolFor("add", 6); masterA(st, "add", 2);
  assert(st.done["add:A:2,2"] && !E.formReady(st, pool.find(f => f.id === "add:B0:2,2")) && !E.formReady(st, pool.find(f => f.id === "add:B1:2,2")), "even a mastered fact's form B stays locked");
  assert(!E.opFirstMastered(st, "add"));
  for (let i = 0; i < 3000; i++) { const f = E.pick(st, pool, r, "add:AB"); assert(f.form === "A" && !st.done[f.id], "drew " + f.id); }
  assert.equal(E.eligible(st, pool).length, 98);
});
t("form gate: the last addition form A explodes -> addition form B opens (and slips into the cycle); subtraction form B stays locked", () => {
  const S = {}, stateOf = o => S[o] || (S[o] = E.newState(o)), mx = E.mixedState(E.newState("mixed"), stateOf), r = rngFrom(42), pool = E.poolFor("mixed", 10);
  const addA = E.itemsFor("add", "A"); addA.slice(1).forEach(f => { S.add = stateOf("add"); S.add.done[f.id] = 1; });
  masterA(stateOf("sub"), "sub", 2);   // subtraction: only half its first way
  E.pick(mx, pool, r, "mixed:AB");
  assert(!E.formReady(mx, pool.find(f => f.id === "add:B0:2,3")), "one addition form A left: addition form B still locked");
  const last = addA[0].id; for (let i = 0; i < 3; i++) E.grade(mx, last, true, 1, r);
  assert(S.add.done[last] && E.opFirstMastered(stateOf("add"), "add"));
  const b0 = last.replace(":A:", ":B0:"), b1 = last.replace(":A:", ":B1:");
  assert(mx.bag.includes(b0) || mx.bag.includes(b1), "the last fact's form B slipped into the cycle");
  assert(E.formReady(mx, pool.find(f => f.id === "add:B0:2,3")) && E.formReady(mx, pool.find(f => f.id === "add:B1:3,2")), "every addition form B is open");
  assert(!E.formReady(mx, pool.find(f => f.id === "sub:B0:5,2")) && !E.formReady(mx, pool.find(f => f.form === "B" && f.op === "sub")), "subtraction form B stays locked");
  const seen = { add: 0, sub: 0 }; for (let i = 0; i < 3000; i++) { const f = E.pick(mx, pool, r, "mixed:AB"); if (f.form === "B") { assert(f.op === "add", "locked form B drawn: " + f.id); seen.add++; } }
  assert(seen.add > 0, "addition form B does get asked");
});
t("form gate: the per-fact slip waits for the whole first way", () => {
  const st = E.newState("add"), r = rngFrom(43), pool = E.poolFor("add", 6); E.pick(st, pool, r, "add:AB");
  for (let i = 0; i < 3; i++) E.grade(st, "add:A:5,4", true, 1, r);
  assert(!st.bag.includes("add:B0:5,4") && !st.bag.includes("add:B1:5,4"), "5 + 4 exploded but addition's first way isn't done: no form B in the bag");
});
t("form gate: review never draws a locked form B; full mastery still reviews", () => {
  const st = E.newState("add"), r = rngFrom(44), pool = E.poolFor("add", 6).filter(f => f.form === "B" || f.y < 7);   // a pool whose form A is only part of the first way
  pool.filter(f => f.form === "A").forEach(f => { st.done[f.id] = 1; });
  assert(!E.opFirstMastered(st, "add") && E.eligible(st, pool).length === 0);
  for (let i = 0; i < 500; i++) { const f = E.pick(st, pool, r, "x"); assert(f.review && f.form === "A", "review drew " + f.id); }
  const st2 = E.newState("add"); E.poolFor("add", 6).forEach(f => { st2.done[f.id] = 1; });
  const f = E.pick(st2, E.poolFor("add", 6), r, "add:AB"); assert(f.review, "everything exploded: light review");
});
t("missed item gets slipped back into the current cycle", () => {
  const st = E.newState("add"), r = rngFrom(8), pool = E.poolFor("add", 1);
  const f = E.pick(st, pool, r, "add:A"); E.grade(st, f.id, false, 1, r); assert(st.bag.includes(f.id));
});
t("all exploded: light review of exploded items; an exploded fact never comes back (facts mastered only goes up)", () => {
  const st = E.newState("div"), r = rngFrom(9), pool = E.poolFor("div", 1); let f, k = 0;
  while ((f = E.pick(st, pool, r, "div:A")) && !f.review && k++ < 10000) E.grade(st, f.id, true, 1, r);
  assert.equal(E.conquered(st, pool), 169);
  f = E.pick(st, pool, r, "div:A"); assert(f.review);
  let g = E.grade(st, f.id, true, 1, r); assert(g.review && st.done[f.id], "review right: stays exploded");
  g = E.grade(st, f.id, false, 1, r); assert(g.review && g.kind === "wrong" && st.done[f.id] && !st.w[f.id], "review miss: still exploded");
  g = E.grade(st, f.id, true, 9, r); assert(g.review && g.kind === "slow" && st.done[f.id], "review slow: still exploded");
  assert.equal(E.conquered(st, pool), 169, "conquered count never drops");
  // a long review session with every kind of answer: the count stays at 169
  for (let i = 0; i < 300; i++) { const q = E.pick(st, pool, r, "div:A"); E.grade(st, q.id, i % 3 !== 0, i % 7, r); }
  assert.equal(E.conquered(st, pool), 169);
});
t("mastery is monotonic: across random play, facts conquered never goes down", () => {
  const st = E.newState("mul"), r = rngFrom(31), pool = E.poolFor("mul", 6); let last = 0;
  for (let i = 0; i < 6000; i++) {
    const q = E.pick(st, pool, r, "mul:AB"); const roll = r();
    E.grade(st, q.id, roll > 0.2, roll < 0.5 ? 1 : roll < 0.8 ? 3.5 : 7, r);
    const c = E.conquered(st, pool); assert(c >= last, "dropped at " + i); last = c;
  }
  assert(last > 0);
});
t("points: math answers (100 fast / 50 slow / 0), first try only", () => {
  assert.equal(E.PTS.QUICK, 100); assert.equal(E.PTS.OK, 50);
  assert.equal(E.answerPoints(true, true, 0.4), 100); assert.equal(E.answerPoints(true, true, E.QUICK_SECS), 100, "2.0 s is still fast (same line as the color change)");
  assert.equal(E.answerPoints(true, true, 2.01), 50); assert.equal(E.answerPoints(true, true, 5), 50);
  assert.equal(E.answerPoints(true, true, 5.01), 0); assert.equal(E.answerPoints(false, true, 1), 0);
  assert.equal(E.answerPoints(true, false, 1), 0, "wrong first, then right = 0");
});
t("points: perfect round 1000 and time bonus 1 per 1/30 s (win only)", () => {
  assert.equal(E.timeBonus(10), 300); assert.equal(E.timeBonus(0.5), 15); assert.equal(E.timeBonus(1 / 30), 1); assert.equal(E.timeBonus(0.02), 0);
  assert.equal(E.timeBonus(-3), 0); assert.equal(E.timeBonus(60), 1800);
  assert.deepEqual(E.roundBonus(true, 0, 12.5), { perfect: 1000, time: 375 });
  assert.deepEqual(E.roundBonus(true, 1, 12.5), { perfect: 0, time: 375 });
  assert.deepEqual(E.roundBonus(false, 0, 30), { perfect: 0, time: 0 });
});
t("points: explode 300, coin 150, levels 200/400/600/800, no landmark bonus, duel moves", () => {
  assert.equal(E.PTS.EXPLODE, 300); assert.equal(E.PTS.COIN, 500);
  assert.deepEqual([1, 2, 3, 4].map(E.levelPoints), [2000, 4000, 6000, 8000]);
  assert.deepEqual(["rex", "spin", "flip", "clash", "pete", "timeout"].map(E.duelPoints), [500, 1000, 3000, 0, 0, 0]);
  assert.equal(E.PTS.MISSION, 200000); assert(!("DUEL_WIN" in E.PTS), "the old 1000 for Pete into the drink is gone (replaced by the mission bonus, 20,000 since Joe 2026-12-02)");
  assert(!("LANDMARK" in E.PTS) && !("STREAK" in E.PTS));
});
t("points ledger: pay-once keys, never subtracts, separate from treasure", () => {
  const rec = { treasure: 7 };
  assert.equal(E.addPoints(rec, 400, "lv:1-2"), 400); assert.equal(E.addPoints(rec, 400, "lv:1-2"), 0, "a level pass pays once");
  assert.equal(E.addPoints(rec, 100), 100); assert.equal(E.addPoints(rec, 100), 100, "answers pay every time");
  assert.equal(E.addPoints(rec, -500), 0); assert.equal(E.addPoints(rec, 0), 0); assert.equal(E.addPoints(rec, "x"), 0);
  assert.equal(rec.points.total, 600); assert.equal(rec.treasure, 7, "points never touch treasure");
  assert.equal(E.addPoints(rec, 1000, "duel"), 1000); assert.equal(E.addPoints(rec, 1000, "duel"), 0);
  assert.equal(E.addPoints(null, 50), 0);
});
t("lives: base 2 + time bonus (per 7 s) + perfect bonus", () => {
  assert.equal(E.SECS_PER_LIFE, 7);
  assert.equal(E.BASE_LIVES, 2);
  assert.deepEqual(E.livesFor(true, 30, 100), { base: 2, time: 4, strength: 1, total: 7 });
  assert.deepEqual(E.livesFor(true, 47.9, 100), { base: 2, time: 6, strength: 1, total: 9 });
  assert.deepEqual(E.livesFor(true, 13.9, 100), { base: 2, time: 1, strength: 1, total: 4 });
  assert.deepEqual(E.livesFor(true, 6.9, 100), { base: 2, time: 0, strength: 1, total: 3 });
  assert.deepEqual(E.livesFor(true, 6, 80), { base: 2, time: 0, strength: 0, total: 2 });
  assert.deepEqual(E.livesFor(true, 7, 90), { base: 2, time: 1, strength: 0, total: 3 });
  assert.deepEqual(E.livesFor(false, 30, 100), { base: 2, time: 0, strength: 0, total: 2 });
});
t("journey: math pass -> arcade with earned + carried lives; lose all -> math at the same level; leftover lives carry to the next stop's math minute", () => {
  const j = E.newJourney(); assert.deepEqual([j.op, j.stop, j.level, j.phase], [0, 1, 1, "math"]);
  E.mathPassed(j, { total: 3 }); assert.deepEqual([j.phase, j.lives, j.carry], ["arcade", 3, 0]);
  E.arcadeBeat(j); assert.deepEqual([j.phase, j.level, j.lives, j.stop], ["arcade", 2, 3, 1]);   // level 1 cleared: same lives, level 2
  E.arcadeLoseLife(j); E.arcadeLoseLife(j); assert.equal(j.lives, 1); assert.equal(j.phase, "arcade");
  E.arcadeLoseLife(j); assert.deepEqual([j.phase, j.lives, j.carry, j.stop, j.level], ["math", 0, 0, 1, 2]);   // back to math, level 2 kept
  E.mathPassed(j, { total: 4 }); E.arcadeBeat(j); E.arcadeBeat(j); assert.equal(j.level, 4); E.arcadeLoseLife(j); E.arcadeBeat(j);
  assert.deepEqual([j.phase, j.stop, j.level, j.carry, j.lives], ["math", 2, 1, 3, 0]);   // 3 lives left over become carry; next landmark still opens on its math minute
  E.mathPassed(j, { total: 2 }); assert.equal(j.lives, 5); assert.equal(j.lastCarry, 3); assert.equal(j.carry, 0);   // 2 earned + 3 carried
  // leftover lives keep carrying; every new landmark still opens on its math minute
  let leftover = 5;
  for (let s = 2; s <= 10; s++) {
    for (let l = 1; l <= 4; l++) E.arcadeBeat(j);
    assert.deepEqual([j.phase, j.lives, j.carry], ["math", 0, leftover]);
    if (j.stop <= 10) { E.mathPassed(j, { total: 4 }); leftover = leftover + 4; }
  }
  assert.deepEqual([j.stop, j.phase, j.lives, j.carry], [11, "math", 0, leftover]);   // the Rowboat Duel also starts with its math minute; Shark Lagoon leftover is carried
  E.mathPassed(j, { total: 1 }); assert.equal(j.lives, leftover + 1); assert.equal(j.lastCarry, leftover); assert.equal(j.phase, "arcade");
  const kept = E.upgradeJourney({ v: 3, op: 0, stop: 4, level: 1, phase: "math", lives: 0, carry: 3, done: false }); assert.deepEqual([kept.carry, kept.lives, kept.phase], [3, 0, "math"]);   // a save's carry is kept, and the math minute still comes first
  const stuck = E.upgradeJourney({ v: 3, op: 0, stop: 4, level: 2, phase: "arcade", lives: 0, carry: 0, done: false }); assert.equal(stuck.phase, "math");   // never stuck in an arcade at 0 lives
});
t("journey: stop 10 level 4 -> end point 11 -> done; old saves start the new map", () => {
  const j = E.newJourney(); j.stop = 10; j.level = 4; E.mathPassed(j, { total: 1 }); E.arcadeBeat(j);
  assert.equal(j.stop, 11); E.nextJourney(j); assert(j.done);
  assert.deepEqual(E.upgradeJourney({ op: 2, stop: 5, phase: "math" }), E.newJourney());
});
t("stop plan: add, sub, mul, div, mixed, add, sub, div (caves), mul (mountain), mixed; mixed pool = all four ops", () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(E.opAtStop), ["add", "sub", "mul", "div", "mixed", "add", "sub", "div", "mul", "mixed"]);
  assert.equal(E.poolFor("mixed", 5).length, 196 * 3 + 169);
  assert.equal(E.poolFor("mixed", 10).length, E.OP_ORDER.reduce((n, op) => n + E.poolFor(op, 10).length, 0));
});
t("mixed stops share mastery with each operation's own state", () => {
  const S = { add: E.newState("add"), sub: E.newState("sub"), mul: E.newState("mul"), div: E.newState("div") };
  const mx = E.mixedState(E.newState("mixed"), op => S[op]), r = rngFrom(11), pool = E.poolFor("mixed", 5);
  [1, 1, 1].forEach(() => E.grade(mx, "mul:A:6,7", true, 1, r));
  assert(S.mul.done["mul:A:6,7"], "exploded in the x state"); assert.equal(E.conquered(mx, pool), 1);
  S.add.done["add:A:2,2"] = 1; assert.equal(E.conquered(mx, pool), 2);
  const seen = new Set(); for (let i = 0; i < 3000; i++) { const f = E.pick(mx, pool, r, "mixed:A"); seen.add(f.op); assert.notEqual(f.id, "add:A:2,2"); }
  assert.equal(seen.size, 4);
  E.grade(mx, "div:A:12,3", false, 1, r); assert.equal(S.div.w["div:A:12,3"], 2);
});
t("auto-check while typing (no Go key)", () => {
  assert.equal(E.autoCheck("", 12), "wait");
  assert.equal(E.autoCheck("1", 12), "wait");      // could still become 12
  assert.equal(E.autoCheck("12", 12), "right");    // accepted the moment it matches
  assert.equal(E.autoCheck("13", 12), "wrong");    // as many digits as the answer, wrong
  assert.equal(E.autoCheck("2", 12), "wait");      // shorter wrong prefix waits for the 2nd digit
  assert.equal(E.autoCheck("7", 7), "right"); assert.equal(E.autoCheck("8", 7), "wrong");
  assert.equal(E.autoCheck("0", 0), "right"); assert.equal(E.autoCheck("1", 0), "wrong");
  assert.equal(E.autoCheck("10", 100), "wait"); assert.equal(E.autoCheck("101", 100), "wrong");
});
t("form-A mastery carries across add stops and is gone from both pools once exploded", () => {
  const st = E.newState("add"), r = rngFrom(1), id = "add:A:3,4";
  const p1 = E.poolFor("add", 1), p6 = E.poolFor("add", 6);
  assert(p1.some(f => f.id === id) && p6.some(f => f.id === id));
  E.grade(st, id, true, 1, r); assert.equal(st.m[id], 1);
  E.grade(st, id, true, 1, r); E.grade(st, id, true, 1, r);
  assert(st.done[id] && !st.m[id]);
  assert(!E.remaining(st, p1).some(f => f.id === id));
  assert(!E.remaining(st, p6).some(f => f.id === id));
});

t("op mastery: all three formats required; once per operation: add/sub 35,000, mul 40,000, div 45,000 (Joe t463u)", () => {
  assert.equal(E.OP_MASTERY_BONUS.add, 35000); assert.equal(E.OP_MASTERY_BONUS.sub, 35000);
  assert.equal(E.OP_MASTERY_BONUS.mul, 40000); assert.equal(E.OP_MASTERY_BONUS.div, 45000);
  assert.equal(E.opMasteryPool("add").length, 588);
  assert.equal(E.opMasteryPool("sub").length, 588);
  assert.equal(E.opMasteryPool("mul").length, 560, "mul drops 14+14 form-B items with more than one answer");
  assert.equal(E.opMasteryPool("div").length, 507);
  assert.equal(E.itemsFor("add", "A").length, 196);
  assert.equal(E.itemsFor("add", "B").filter(f => f.pos === 0).length, 196);
  assert.equal(E.itemsFor("add", "B").filter(f => f.pos === 1).length, 196);
  const rec = { pools: { add: E.newState("add"), sub: E.newState("sub"), mul: E.newState("mul"), div: E.newState("div") }, points: { total: 0, paid: {} } };
  E.itemsFor("add", "A").forEach(f => { rec.pools.add.done[f.id] = 1; });
  assert.equal(E.opMastered(rec.pools.add, "add"), false, "form A only is not enough");
  assert.equal(E.awardOpMastery(rec, "add"), 0);
  const pool = E.opMasteryPool("add");
  pool.slice(0, -1).forEach(f => { rec.pools.add.done[f.id] = 1; });
  assert.equal(E.opMastered(rec.pools.add, "add"), false, "one short of all three formats");
  assert.equal(E.awardOpMastery(rec, "add"), 0);
  rec.pools.add.done[pool[pool.length - 1].id] = 1;
  assert.equal(E.awardOpMastery(rec, "add"), 35000);
  assert.equal(rec.points.total, 35000);
  assert.equal(rec.points.paid["opm:add"], 1);
  assert.equal(E.awardOpMastery(rec, "add"), 0, "never twice");
  // the first way (form A only) was finished too, so its own 2,500 is due once (Joe 2026-12-02), listed as "first"
  assert.deepEqual(E.awardDueOpMastery(rec), [{ op: "add", n: 20000, kind: "first" }]);
  assert.equal(rec.points.total, 55000); assert.equal(rec.points.paid["opm1:add"], 1);
  assert.equal(E.awardDueOpMastery(rec).length, 0);
  // other operations are independent
  E.opMasteryPool("sub").forEach(f => { rec.pools.sub.done[f.id] = 1; });
  assert.equal(E.awardOpMastery(rec, "sub"), 35000);
  assert.equal(rec.points.total, 90000);
  assert.equal(rec.points.paid["opm:sub"], 1);
  assert.equal(E.awardOpMastery(rec, "mul"), 0, "mul not yet complete");
  E.opMasteryPool("mul").forEach(f => { rec.pools.mul.done[f.id] = 1; });
  E.opMasteryPool("div").forEach(f => { rec.pools.div.done[f.id] = 1; });
  const got = E.awardDueOpMastery(rec);
  assert.deepEqual(got.map(x => x.op + ":" + x.kind + ":" + x.n), ["sub:first:20000", "mul:first:25000", "mul:family:40000", "div:first:30000", "div:grand:145000"], "first way, then the family, per operation; the last family becomes the grand finale (Joe t522u)");
  assert.equal(got[4].family, 45000); assert.equal(got[4].grand, 100000); assert.equal(rec.points.paid.opmall, 1); assert.equal(rec.points.paid["opm:div"], 1);
  assert.equal(rec.points.total, 90000 + 20000 + 25000 + 40000 + 30000 + 45000 + 100000);
  assert.equal(E.awardDueOpMastery(rec).length, 0, "all four stay paid after a reload-style second pass");
});
t("first way: once per operation for form A only (pay key opm1:): add/sub 20,000, mul 25,000, div 30,000 (Joe t463u); before the family, never double-paid", () => {
  assert.deepEqual(E.OP_FIRST_BONUS, { add: 20000, sub: 20000, mul: 25000, div: 30000 });
  const rec = { pools: { add: E.newState("add"), sub: E.newState("sub"), mul: E.newState("mul"), div: E.newState("div") }, points: { total: 0, paid: {} } };
  const A = E.itemsFor("mul", "A"); A.slice(0, -1).forEach(f => { rec.pools.mul.done[f.id] = 1; });
  assert.equal(E.opFirstMastered(rec.pools.mul, "mul"), false, "one fact short"); assert.equal(E.awardFirstWay(rec, "mul"), 0);
  assert.equal(E.firstWayPool("mul").length, 196); assert(E.firstWayPool("mul").every(f => f.form === "A"));
  rec.pools.mul.done[A[A.length - 1].id] = 1;
  assert.equal(E.awardFirstWay(rec, "mul"), 25000); assert.equal(rec.points.paid["opm1:mul"], 1); assert.equal(E.awardFirstWay(rec, "mul"), 0, "never twice");
  assert.equal(rec.points.total, 25000, "the family bonus is not paid for form A alone"); assert.equal(rec.points.paid["opm:mul"], undefined);
  // all three ways in the same moment: the first way is listed first, then the family; both paid once
  const rec2 = { pools: { add: E.newState("add"), sub: E.newState("sub"), mul: E.newState("mul"), div: E.newState("div") }, points: { total: 0, paid: {} } };
  E.opMasteryPool("sub").forEach(f => { rec2.pools.sub.done[f.id] = 1; });
  const got = E.awardDueOpMastery(rec2); assert.deepEqual(got, [{ op: "sub", n: 20000, kind: "first" }, { op: "sub", n: 35000, kind: "family" }]);
  assert.equal(rec2.points.total, 55000); assert.equal(E.awardDueOpMastery(rec2).length, 0);
  // a kid who already got the family bonus earlier gets just the first-way first-way celebration the first time it is checked
  const rec3 = { pools: { add: E.newState("add") }, points: { total: 35000, paid: { "opm:add": 1 } } }; E.opMasteryPool("add").forEach(f => { rec3.pools.add.done[f.id] = 1; });
  assert.deepEqual(E.awardDueOpMastery(rec3), [{ op: "add", n: 20000, kind: "first" }]);
});

t("journey.best: furthest reached never decreases; moving back is allowed only up to best (Joe 2026-12-02)", () => {
  const j = E.newJourney(); assert.deepEqual(j.best, { stop: 1, level: 1, done: false });
  j.stop = 5; j.level = 3; E.touchBest(j); assert.deepEqual(j.best, { stop: 5, level: 3, done: false });
  assert.equal(E.moveTo(j, 2), true); assert.deepEqual([j.stop, j.level, j.phase, j.lives], [2, 1, "math", 0]); assert.deepEqual(j.best, { stop: 5, level: 3, done: false }, "going back never lowers best");
  assert.equal(E.canMoveTo(j, 2), false, "not where Rex already stands"); assert.equal(E.canMoveTo(j, 6), false, "never past best"); assert.equal(E.canMoveTo(j, 5), true);
  assert.equal(E.canMoveTo(j, 0), false); assert.equal(E.canMoveTo(j, 99), false); assert.equal(E.canMoveTo(j, 2.5), false);
  // lives in the arcade carry on to the next math minute; carry already waiting stays
  const k = E.newJourney(); k.stop = 4; k.phase = "arcade"; k.lives = 3; E.touchBest(k); E.moveTo(k, 1); assert.deepEqual([k.carry, k.lives, k.phase], [3, 0, "math"]);
  E.moveTo(k, 3); assert.equal(k.carry, 3);
  // playing forward past best raises it
  E.mathPassed(k, { total: 2 }); k.level = 1; k.stop = 3; E.arcadeBeat(Object.assign(k, { level: 4 })); E.touchBest(k); assert.deepEqual(k.best, { stop: 4, level: 1, done: false });
  // beating Pete is sticky; a finished player can go back
  const d = E.newJourney(); d.stop = 11; d.done = true; E.touchBest(d); assert.deepEqual(d.best, { stop: 11, level: 4, done: true });
  assert.equal(E.moveTo(d, 3), true); assert.deepEqual([d.stop, d.done, d.best.done], [3, false, true]); assert.equal(E.canMoveTo(d, 11), true);
  // teacher-jump journeys never raise best; old saves start with best = current
  const t = E.newJourney(); t.tp = 1; t.stop = 9; E.touchBest(t); assert.equal(t.best.stop, 1);
  assert.deepEqual(E.upgradeJourney({ v: 3, op: 0, stop: 6, level: 2, phase: "math", lives: 0, carry: 0, done: false }).best, { stop: 6, level: 2, done: false });
  assert.equal(E.bestPos({ stop: 6, level: 2 }), 62); assert.equal(E.bestPos({ done: true }), 1000);
});

t("once an operation's first way is mastered it serves only its 2nd/3rd ways, even from a form-A-only pool (Joe t567u)", () => {
  let seed = 7; const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const st = E.newState("add"), pool = E.poolFor("add", 1);   // landmark 1: form A only
  assert.ok(pool.every(f => f.form === "A"));
  E.firstWayPool("add").forEach((f, i) => { if (i) st.done[f.id] = 1; });   // all but one first-way fact mastered
  assert.equal(E.livePool(st, pool), pool, "first way not finished: the pool is unchanged");
  for (let i = 0; i < 50; i++) assert.equal(E.pick(st, pool, rng, "k").form, "A");
  const last = E.firstWayPool("add")[0]; st.m[last.id] = 2;
  assert.equal(E.grade(st, last.id, true, 1, rng).exploded, true);
  const seen = {}; for (let i = 0; i < 400; i++) { const f = E.pick(st, pool, rng, "k"); seen[f.form + (f.review ? "r" : "")] = 1; }
  assert.deepEqual(Object.keys(seen), ["B"], "only 2nd/3rd-way facts, never a first-way fact or a first-way review");
  // mixed pools (all four operations, form A only): the finished operation moves on, the others keep their first way
  const mst = E.mixedState(E.newState("mixed"), op => (mst.__o = mst.__o || {})[op] || (mst.__o[op] = E.newState(op)));
  const mpool = E.poolFor("mixed", 5); E.firstWayPool("add").forEach(f => { mst.done[f.id] = 1; });
  const ops = {}; for (let i = 0; i < 600; i++) { const f = E.pick(mst, mpool, rng, "m"); ops[f.op + f.form] = (ops[f.op + f.form] || 0) + 1; }
  assert.ok(!ops.addA && ops.addB > 50 && ops.subA && ops.mulA && ops.divA, JSON.stringify(ops));
  // a fully mastered operation keeps the old design: a light review of its facts
  E.opMasteryPool("add").forEach(f => { st.done[f.id] = 1; }); assert.equal(E.pick(st, pool, rng, "k").review, true);
});

console.log(n + " tests passed");
