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
  E.pick(st, E.poolFor("add", 6), r, "add:AB"); assert.equal(st.bag.length, 587); assert.equal(st.bagKey, "add:AB");
});
t("missed item gets slipped back into the current cycle", () => {
  const st = E.newState("add"), r = rngFrom(8), pool = E.poolFor("add", 1);
  const f = E.pick(st, pool, r, "add:A"); E.grade(st, f.id, false, 1, r); assert(st.bag.includes(f.id));
});
t("all exploded: light review of exploded items; a review miss puts it back in play", () => {
  const st = E.newState("div"), r = rngFrom(9), pool = E.poolFor("div", 1); let f, k = 0;
  while ((f = E.pick(st, pool, r, "div:A")) && !f.review && k++ < 10000) E.grade(st, f.id, true, 1, r);
  assert.equal(E.conquered(st, pool), 169);
  f = E.pick(st, pool, r, "div:A"); assert(f.review);
  let g = E.grade(st, f.id, true, 1, r); assert(g.review && st.done[f.id], "review right: stays exploded");
  g = E.grade(st, f.id, false, 1, r); assert(g.back && !st.done[f.id] && st.w[f.id] === 2, "review miss: back in play");
  assert.equal(E.pick(st, pool, r, "div:A").id, f.id); assert.equal(E.pick(st, pool, r, "div:A").id, f.id);
});
t("lives (placeholder): base 1 + time bonus (per 15 s) + perfect bonus", () => {
  assert.deepEqual(E.livesFor(true, 47.9, 100), { base: 1, time: 3, strength: 1, total: 5 });
  assert.deepEqual(E.livesFor(true, 14.9, 100), { base: 1, time: 0, strength: 1, total: 2 });
  assert.deepEqual(E.livesFor(true, 30, 90), { base: 1, time: 2, strength: 0, total: 3 });
  assert.deepEqual(E.livesFor(false, 30, 100), { base: 1, time: 0, strength: 0, total: 1 });
});
t("journey: math pass -> arcade with lives + carry; lose all -> math; beat -> next stop with carry", () => {
  const j = E.newJourney(); assert.deepEqual([j.op, j.stop, j.phase], [0, 1, "math"]);
  E.mathPassed(j, { total: 3 }); assert.deepEqual([j.phase, j.lives, j.carry], ["arcade", 3, 0]);
  E.arcadeLoseLife(j); E.arcadeLoseLife(j); assert.equal(j.lives, 1); assert.equal(j.phase, "arcade");
  E.arcadeLoseLife(j); assert.deepEqual([j.phase, j.lives, j.carry, j.stop], ["math", 0, 0, 1]);
  E.mathPassed(j, { total: 4 }); E.arcadeLoseLife(j); E.arcadeBeat(j);
  assert.deepEqual([j.phase, j.stop, j.carry, j.lives], ["math", 2, 3, 0]);
  E.mathPassed(j, { total: 2 }); assert.equal(j.lives, 5); assert.equal(j.lastCarry, 3); assert.equal(j.carry, 0);
});
t("journey: after stop 10 -> end point 11 -> next operation at stop 1; division end = done", () => {
  const j = E.newJourney(); j.stop = 10; E.mathPassed(j, { total: 1 }); E.arcadeBeat(j);
  assert.equal(j.stop, 11); assert.equal(j.reachedEnd, "add");
  E.nextJourney(j); assert.deepEqual([j.op, j.stop, j.done], [1, 1, false]);
  j.op = 3; j.stop = 10; E.mathPassed(j, { total: 1 }); E.arcadeBeat(j); E.nextJourney(j); assert(j.done);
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
console.log(n + " tests passed");
