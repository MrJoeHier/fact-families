// Unit tests for the picker / mastery / lives logic. Run: node qa/engine.test.js
const fs = require("fs"), path = require("path"), assert = require("assert");
const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const src = html.slice(html.indexOf("/*ENGINE-START*/"), html.indexOf("/*ENGINE-END*/"));
const E = new Function(src + "; return FFEngine;")();
function rngFrom(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
let n = 0; const t = (name, fn) => { fn(); n++; console.log("ok -", name); };

t("pool sizes", () => {
  assert.equal(E.factsFor("add").length, 196); assert.equal(E.factsFor("sub").length, 196);
  assert.equal(E.factsFor("mul").length, 196); assert.equal(E.factsFor("div").length, 169);
  assert.equal(E.poolFor(5).length, 757); assert.equal(E.poolFor(10).length, 757);
  ["add", "sub", "mul", "div"].forEach(op => assert.equal(new Set(E.factsFor(op).map(f => f.id)).size, E.factsFor(op).length));
});
t("subtraction never negative, division has no zero", () => {
  E.factsFor("sub").forEach(f => { assert(f.z >= 0 && f.z <= 13 && f.y <= 13); assert(E.holds("sub", f.x, f.y, f.z)); });
  E.factsFor("div").forEach(f => { assert(f.x > 0 && f.y > 0 && f.z > 0 && f.y <= 13 && f.z <= 13); assert(E.holds("div", f.x, f.y, f.z)); });
});
t("blank positions per level", () => {
  const r = rngFrom(1), f = { op: "add", x: 4, y: 5, z: 9 };
  for (let i = 0; i < 50; i++) { assert.equal(E.blankFor(f, "answer", r), 2); assert([0, 1].includes(E.blankFor(f, "part", r))); }
  const seen = new Set(); for (let i = 0; i < 200; i++) seen.add(E.blankFor(f, "any", r)); assert.equal(seen.size, 3);
  // 0 x 7 = 0: "0 x __ = 0" is ambiguous, so the blank must go on the 0
  const z = { op: "mul", x: 0, y: 7, z: 0 }; for (let i = 0; i < 50; i++) assert.equal(E.blankFor(z, "part", r), 0);
  // 0 x 0 = 0: any number is accepted
  assert(E.check({ op: "mul", x: 0, y: 0, z: 0 }, 1, 9));
});
t("check()", () => {
  const f = { op: "div", x: 144, y: 12, z: 12 };
  assert(E.check(f, 2, 12)); assert(!E.check(f, 2, 11)); assert(E.check(f, 0, 144)); assert(E.check(f, 1, 12));
});
t("quick x3 explodes and removes from rotation; colors step 1,2", () => {
  const st = E.newState(1), r = rngFrom(2), id = "add:3,4";
  assert.deepEqual(E.grade(st, id, true, 1.5, r), { kind: "quick", step: 1, exploded: false });
  assert.equal(st.m[id], 1);
  assert.equal(E.grade(st, id, true, 2.0, r).step, 2);
  const g = E.grade(st, id, true, 0.8, r); assert(g.exploded); assert(st.done[id]);
  const pool = E.poolFor(1); for (let i = 0; i < 2000; i++) assert.notEqual(E.pick(st, pool, r).id, id);
  assert.equal(E.conquered(st, pool), 1);
});
t("2-5 s correct: no change", () => {
  const st = E.newState(1), r = rngFrom(3), id = "add:1,1";
  E.grade(st, id, true, 1, r); const g = E.grade(st, id, true, 3.5, r); assert.equal(g.kind, "ok"); assert.equal(st.m[id], 1); assert(!st.w[id]);
  assert.equal(E.grade(st, id, true, 5.0, r).kind, "ok");
});
t("miss (wrong or >5 s) drops a step, sets weight 2", () => {
  const st = E.newState(1), r = rngFrom(4), id = "add:2,2";
  E.grade(st, id, true, 1, r); E.grade(st, id, true, 1, r); assert.equal(st.m[id], 2);
  let g = E.grade(st, id, false, 1, r); assert.equal(g.kind, "wrong"); assert.equal(st.m[id], 1); assert.equal(st.w[id], 2);
  g = E.grade(st, id, true, 5.01, r); assert.equal(g.kind, "slow"); assert(!st.m[id]); assert.equal(st.w[id], 2);
  E.grade(st, id, true, 1, r); assert(!st.w[id], "quick resets weight");
});
t("cycle: every fact once per cycle, weighted twice; never back-to-back", () => {
  const st = E.newState(1), r = rngFrom(5), pool = E.poolFor(1);
  const missed = pool.slice(0, 20).map(f => f.id); missed.forEach(id => { st.w[id] = 2; });
  const counts = {}; let last = null;
  const cycle = pool.length + missed.length; // 216 draws per cycle
  for (let i = 0; i < cycle * 50; i++) { const f = E.pick(st, pool, r); assert.notEqual(f.id, last); last = f.id; counts[f.id] = (counts[f.id] || 0) + 1; }
  pool.forEach(f => assert.equal(counts[f.id], missed.includes(f.id) ? 100 : 50, f.id));
});
t("missed fact gets slipped back into the current cycle", () => {
  const st = E.newState(1), r = rngFrom(6), pool = E.poolFor(1);
  const f = E.pick(st, pool, r); E.grade(st, f.id, false, 1, r);
  assert(st.bag.includes(f.id));
});
t("level clears: pick returns null", () => {
  const st = E.newState(4), r = rngFrom(7), pool = E.poolFor(4); let safety = 0, f;
  while ((f = E.pick(st, pool, r)) && safety++ < 10000) E.grade(st, f.id, true, 1, r);
  assert.equal(E.conquered(st, pool), 169); assert.equal(E.pick(st, pool, r), null);
});
t("lives (placeholder): base 1 + time bonus (per 15 s) + perfect bonus", () => {
  assert.deepEqual(E.livesFor(true, 47.9, 100), { base: 1, time: 3, strength: 1, total: 5 });
  assert.deepEqual(E.livesFor(true, 14.9, 100), { base: 1, time: 0, strength: 1, total: 2 });
  assert.deepEqual(E.livesFor(true, 30, 90), { base: 1, time: 2, strength: 0, total: 3 });
  assert.deepEqual(E.livesFor(true, 15, 50), { base: 1, time: 1, strength: 0, total: 2 });
  assert.deepEqual(E.livesFor(false, 30, 100), { base: 1, time: 0, strength: 0, total: 1 });
});
console.log(n + " tests passed");
