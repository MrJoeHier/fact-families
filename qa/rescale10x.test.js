// One-time 10x top-up (Joe t463u). Run: node qa/rescale10x.test.js
const fs = require("fs"), path = require("path"), assert = require("assert");
const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const E = new Function(html.slice(html.indexOf("/*ENGINE-START*/"), html.indexOf("/*ENGINE-END*/")) + "; return FFEngine;")();
let n = 0; const t = (name, fn) => { fn(); n++; console.log("ok -", name); };
const KEY = E.RESCALE_KEY;
const old = (levels, coins, extra) => { const paid = {}; levels.forEach(([s, l]) => { paid["lv:" + s + "-" + l] = 1; }); Object.assign(paid, extra || {});
  return { points: { total: 5000, paid }, coins: coins }; };

t("new values", () => {
  assert.deepEqual(E.PTS.LEVEL, [2000, 4000, 6000, 8000]); assert.equal(E.PTS.COIN, 500); assert.equal(E.PTS.MISSION, 200000);
  assert.deepEqual(E.PTS.DUEL, { rex: 500, spin: 1000, flip: 3000, clash: 0, pete: 0, timeout: 0 });
  assert.deepEqual(E.OP_FIRST_BONUS, { add: 20000, sub: 20000, mul: 25000, div: 30000 });
  assert.deepEqual(E.OP_MASTERY_BONUS, { add: 35000, sub: 35000, mul: 40000, div: 45000 });
  assert.deepEqual([E.PTS.QUICK, E.PTS.OK, E.PTS.EXPLODE, E.PTS.PERFECT, E.PTS.PER_SEC], [100, 50, 300, 1000, 30]);
});
t("fresh save (no points object): flag only, nothing added", () => {
  const r = { coins: { "1-1": [1, 2] } }; assert.equal(E.rescale10x(r), 0); assert.equal(r.points.total, 0); assert.equal(r.points.paid[KEY], 1);
});
t("fresh save with an empty points object: nothing to add, flag set", () => {
  const r = { points: { total: 0, paid: {} } }; assert.equal(E.rescale10x(r), 0); assert.equal(r.points.paid[KEY], 1);
});
t("9 levels won (stops 1-2 + stop 3 L1) and 12 coins", () => {
  // landmark 1-2: levels 1-4 each (8 levels) + landmark 3 level 1 = 9 levels. Level extra: 2 x (1800+3600+5400+7200) + 1800 = 38,... computed below
  const lv = []; for (let s = 1; s <= 2; s++) for (let l = 1; l <= 4; l++) lv.push([s, l]); lv.push([3, 1]);
  const coins = { "1-1": [0, 1, 2], "1-2": [0, 1], "2-1": [0, 1, 2, 3], "3-1": [5, 6, 7] };   // 12
  const r = old(lv, coins), before = r.points.total;
  const extra = 2 * (1800 + 3600 + 5400 + 7200) + 1800 + 12 * 350;
  assert.equal(E.rescale10x(r), extra); assert.equal(r.points.total, before + extra); assert.equal(extra, 36000 + 1800 + 4200);
  assert.equal(E.rescale10x(r), 0, "second run adds nothing"); assert.equal(r.points.total, before + extra);
});
t("mastery bonuses and mission", () => {
  const r = old([], {}, { "opm1:add": 1, "opm1:sub": 1, "opm1:mul": 1, "opm1:div": 1, "opm:add": 1, "opm:sub": 1, "opm:mul": 1, "opm:div": 1, mission: 1 });
  const first = (20000 - 2500) * 2 + (25000 - 3500) + (30000 - 4500), fam = (35000 - 10000) * 2 + (40000 - 12500) + (45000 - 15000);
  assert.equal(E.rescale10x(r), first + fam + 180000); assert.equal(r.points.total, 5000 + first + fam + 180000);
  assert.equal(E.rescale10xParts(r).mission, 180000);
});
t("same coin listed twice counts once; unknown keys ignored; flag key itself adds nothing", () => {
  const r = old([[1, 1]], { "1-1": [3, 3, 4] }, { "weird:key": 1, "opm:xyz": 1 });
  assert.equal(E.rescale10x(r), 1800 + 2 * 350);
});
t("a save that already has the flag is never touched (e.g. made after the change)", () => {
  const r = old([[1, 1], [1, 2]], { "1-1": [1, 2, 3] }, { [KEY]: 1, mission: 1 }); const tot = r.points.total;
  assert.equal(E.rescale10x(r), 0); assert.equal(r.points.total, tot);
});
t("new-scale play after the top-up never re-triggers it", () => {
  const r = old([[1, 1]], {}); E.rescale10x(r); const tot = r.points.total;
  assert.equal(E.addPoints(r, E.levelPoints(2), "lv:1-2"), 4000); assert.equal(E.rescale10x(r), 0); assert.equal(r.points.total, tot + 4000);
});
t("teacher test / jump saves (journey.tp) get nothing, and are flagged so it never runs later", () => {
  const r = old([[1, 1], [1, 2]], { "1-1": [1, 2] }, { mission: 1 }); r.journey = { tp: 1 }; const tot = r.points.total;
  assert.equal(E.rescale10x(r), 0); assert.equal(r.points.total, tot); assert.equal(r.points.paid[KEY], 1);
});
t("treasure (coins found incl. perfect-minute coins) is never used: only rec.coins counts", () => {
  const r = old([], {}); r.treasure = 50; assert.equal(E.rescale10x(r), 0);
  const r2 = old([], { "1-1": [0, 1] }); r2.treasure = 50; assert.equal(E.rescale10x(r2), 700);
});
t("math points are never scaled: the total only gains the listed differences", () => {
  const r = old([[1, 1]], {}); r.points.total = 1000000; const t = E.rescale10xParts(r); assert.equal(E.rescale10x(r), 1800); assert.equal(r.points.total, 1001800); assert.equal(t.levels, 1800);
});
t("points only go up: total never decreases", () => {
  for (let i = 0; i < 50; i++) { const lv = []; for (let k = 0; k < i % 12; k++) lv.push([1 + (k >> 2), 1 + (k & 3)]); const r = old(lv, { "1-1": Array.from({ length: i % 9 }, (_, x) => x) }); const b = r.points.total; E.rescale10x(r); assert(r.points.total >= b); }
});
t("the top-up is silent: no \"Points update\" message in the game (Joe t476u)", () => { assert(!html.includes("Points update")); assert(!html.includes("for what you already earned")); });
console.log(n + " tests passed");
