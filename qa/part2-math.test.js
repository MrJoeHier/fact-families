// Part 2 math rules. Run: node qa/part2-math.test.js
const fs = require("fs"), path = require("path"), assert = require("assert");
const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const E = new Function(html.slice(html.indexOf("/*ENGINE-START*/"), html.indexOf("/*ENGINE-END*/")) + "; return FFEngine;")();
function rngFrom(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
let n = 0; const t = (name, fn) => { fn(); n++; console.log("ok -", name); };
const mkStates = () => { const S = {}; E.OP_ORDER.forEach(op => S[op] = E.newState(op)); return S; };
const master = (st, op) => { E.poolFor(op, 6).forEach(f => { st.done[f.id] = 1; }); };
t("fresh player: unmastered facts of the landmark's own operation, no 3-number problems", () => {
  const S = mkStates(), p = E.p2Plan(o => S[o], "add"); assert.equal(p.mode, "facts"); assert.deepEqual(p.ops, ["add"]); assert.equal(p.sub, false);
});
t("a mastered home operation lets the unmastered ones sub in", () => {
  const S = mkStates(); master(S.add, "add"); const p = E.p2Plan(o => S[o], "add");
  assert.equal(p.mode, "facts"); assert.equal(p.sub, true); assert(!p.ops.includes("add") && p.ops.length === 3, "ops " + p.ops);
});
t("mixed landmarks use every unmastered operation", () => {
  const S = mkStates(); master(S.mul, "mul"); const p = E.p2Plan(o => S[o], "mixed"); assert.deepEqual(p.ops.sort(), ["add", "div", "sub"]);
});
t("all four mastered -> three-term problems in the landmark's operation", () => {
  const S = mkStates(); E.OP_ORDER.forEach(o => master(S[o], o)); const p = E.p2Plan(o => S[o], "sub"); assert.equal(p.mode, "tri"); assert.equal(p.op, "sub");
});
t("three-term problems: whole numbers, never negative, clean division, answer matches left-to-right", () => {
  const r = rngFrom(7);
  for (const op of ["add", "sub", "mul", "div", "mixed"]) for (let i = 0; i < 400; i++) {
    const it = E.triItem(op, r); assert(it.tri && it.terms.length === 5);
    assert(Number.isInteger(it.ans) && it.ans >= 0, op + " " + it.terms.join(" "));
    assert.equal(E.triValue(it.terms), it.ans, op + " " + it.terms.join(" "));
    if (op === "div") assert(it.terms[0] % it.terms[2] === 0 && (it.terms[0] / it.terms[2]) % it.terms[4] === 0);
  }
});
t("quick window is about 3.0 s for three numbers (facts stay 2 s)", () => {
  assert.equal(E.TRI_QUICK_SECS, 3.0); const it = E.triItem("add", rngFrom(1));
  assert.equal(E.grade(E.newState("add"), it.id, true, 2.9).kind, "quick"); assert.equal(E.grade(E.newState("add"), it.id, true, 4).kind, "ok"); assert.equal(E.grade(E.newState("add"), it.id, false, 1).kind, "wrong");
  assert.equal(E.answerPoints(true, true, 2.5, true) > 0 && E.answerPoints(true, true, 2.5, false) === E.answerPoints(true, true, 2.5, false), true);
});
t("form B and C unlock together once form A is mastered", () => {
  const S = mkStates(), st = S.add, A = E.poolFor("add", 1); assert(A.every(f => f.form === "A"));
  A.forEach(f => { st.done[f.id] = 1; }); const pool = E.p2Pool(["add"]);
  assert(pool.some(f => f.pos === 0) && pool.some(f => f.pos === 1), "B (blank first) and C (blank second) both present");
});
console.log(n + " tests passed");
