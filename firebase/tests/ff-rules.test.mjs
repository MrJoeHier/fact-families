// Fact Families rules tests (ff_users, ff_board). Run with Long Division's own tests (dd-rules.test.mjs, copied verbatim):
//   cd firebase/tests && npm i && npm test
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, query, where } from "firebase/firestore";

let env;
const user = (u, extra) => Object.assign({ username: u, name: "Test Z.", data: JSON.stringify({ journey: { stop: 2 } }), ts: 1700000000001, created: 1700000000000 }, extra || {});
const row = extra => Object.assign({ name: "Test Z.", stop: 2, level: 1, done: false, points: 500, facts: 3, reach: 1700000000001, ts: 1700000000001, hidden: false, modName: null }, extra || {});
const as = (uid, u) => env.authenticatedContext(uid, { email: u + "@mvm.local" }).firestore();
const anon = () => env.unauthenticatedContext().firestore();

before(async () => {
  env = await initializeTestEnvironment({ projectId: "demo-mvm", firestore: { rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8"), host: "127.0.0.1", port: 8080 } });
});
after(async () => { await env.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async c => {
    const db = c.firestore();
    await setDoc(doc(db, "admins/teach"), { note: "teacher" });
    await setDoc(doc(db, "ff_users/bob"), user("test_b", { name: "Test B." }));
    await setDoc(doc(db, "ff_board/bob"), row({ name: "Test B." }));
    await setDoc(doc(db, "ff_board/hid"), row({ name: "Test H.", hidden: true }));
  });
});

test("ff_users: a student creates and updates only their own progress, with their own username", async () => {
  const z = as("zed", "test_z");
  await assertSucceeds(setDoc(doc(z, "ff_users/zed"), user("test_z")));
  await assertSucceeds(setDoc(doc(z, "ff_users/zed"), user("test_z", { ts: 1700000009999, data: "{}" })));
  await assertFails(setDoc(doc(z, "ff_users/bob"), user("test_z")));                       // someone else's doc
  await assertFails(setDoc(doc(z, "ff_users/zed"), user("test_b")));                       // someone else's username
  await assertFails(setDoc(doc(z, "ff_users/zed"), user("test_z", { created: 5 })));       // created can't change
  await assertFails(setDoc(doc(z, "ff_users/zed"), user("test_z", { extra: 1 })));         // no extra fields
  await assertFails(setDoc(doc(z, "ff_users/zed"), user("test_z", { name: "x" })));        // name rules
  await assertFails(setDoc(doc(z, "ff_users/zed"), user("test_z", { data: 42 })));         // data must be a string
  await assertFails(setDoc(doc(anon(), "ff_users/zed"), user("test_z")));
});
test("ff_users: private — only that student and the teacher can read; only the teacher deletes", async () => {
  await assertSucceeds(getDoc(doc(as("bob", "test_b"), "ff_users/bob")));
  await assertSucceeds(getDoc(doc(as("teach", "mister_h"), "ff_users/bob")));
  await assertSucceeds(getDocs(collection(as("teach", "mister_h"), "ff_users")));
  await assertFails(getDoc(doc(as("zed", "test_z"), "ff_users/bob")));
  await assertFails(getDocs(collection(as("zed", "test_z"), "ff_users")));
  await assertFails(getDoc(doc(anon(), "ff_users/bob")));
  await assertFails(deleteDoc(doc(as("bob", "test_b"), "ff_users/bob")));
  await assertSucceeds(deleteDoc(doc(as("teach", "mister_h"), "ff_users/bob")));
});
test("ff_board: public rows anyone can read; hidden rows only the teacher (and the student)", async () => {
  await assertSucceeds(getDoc(doc(anon(), "ff_board/bob")));
  await assertSucceeds(getDocs(query(collection(anon(), "ff_board"), where("hidden", "==", false))));
  await assertFails(getDocs(collection(anon(), "ff_board")));                               // must ask for visible rows only
  await assertFails(getDoc(doc(anon(), "ff_board/hid")));
  await assertSucceeds(getDoc(doc(as("hid", "test_h"), "ff_board/hid")));
  await assertSucceeds(getDocs(collection(as("teach", "mister_h"), "ff_board")));
});
test("ff_board: a student creates their own visible row with valid fields", async () => {
  const z = as("zed", "test_z");
  await assertFails(setDoc(doc(z, "ff_board/zed"), row({ hidden: true })));
  await assertFails(setDoc(doc(z, "ff_board/zed"), row({ modName: "Cool Z." })));
  await assertFails(setDoc(doc(z, "ff_board/zed"), row({ stop: 12 })));
  await assertFails(setDoc(doc(z, "ff_board/zed"), row({ level: 0 })));
  await assertFails(setDoc(doc(z, "ff_board/zed"), row({ facts: 2244 })));
  await assertFails(setDoc(doc(z, "ff_board/zed"), row({ points: -1 })));
  await assertFails(setDoc(doc(z, "ff_board/zed"), row({ points: 1.5 })));
  await assertFails(setDoc(doc(z, "ff_board/zed"), row({ stars: 3 })));
  await assertFails(setDoc(doc(z, "ff_board/bob"), row()));
  await assertSucceeds(setDoc(doc(z, "ff_board/zed"), row({ stop: 11, level: 4, done: true, facts: 2243 })));
});
test("ff_board: points and facts never go down; a student can't unhide or undo a rename", async () => {
  const b = as("bob", "test_b");
  await assertSucceeds(setDoc(doc(b, "ff_board/bob"), row({ name: "Test B.", points: 900, facts: 4, stop: 3 })));
  await assertFails(setDoc(doc(b, "ff_board/bob"), row({ name: "Test B.", points: 800, facts: 4 })));
  await assertFails(setDoc(doc(b, "ff_board/bob"), row({ name: "Test B.", points: 900, facts: 3 })));
  await assertFails(updateDoc(doc(b, "ff_board/bob"), { modName: "Boss" }));
  const h = as("hid", "test_h");
  await assertFails(updateDoc(doc(h, "ff_board/hid"), { hidden: false }));
  await assertSucceeds(updateDoc(doc(h, "ff_board/hid"), { points: 600 }));
  await assertFails(deleteDoc(doc(b, "ff_board/bob")));
});
test("ff_board: an optional outfit id (1-32 letters, digits, _ or -) on a student's own row; nothing else changes", async () => {
  const z = as("zed", "test_z"), b = as("bob", "test_b");
  await assertSucceeds(setDoc(doc(z, "ff_board/zed"), row({ outfit: "red-knight_2" })));
  await assertFails(setDoc(doc(z, "ff_board/zed"), row({ outfit: "" })));
  await assertFails(setDoc(doc(z, "ff_board/zed"), row({ outfit: "a".repeat(33) })));
  await assertFails(setDoc(doc(z, "ff_board/zed"), row({ outfit: "red knight" })));
  await assertFails(setDoc(doc(z, "ff_board/zed"), row({ outfit: 5 })));
  await assertSucceeds(updateDoc(doc(b, "ff_board/bob"), { outfit: "default" }));     // an old row without outfit can gain one
  await assertSucceeds(setDoc(doc(b, "ff_board/bob"), { outfit: "emerald" }, { merge: true }));
  await assertFails(updateDoc(doc(z, "ff_board/bob"), { outfit: "x" }));              // only your own row
  await assertFails(updateDoc(doc(b, "ff_board/bob"), { outfit: "ok", points: 1 }));  // points still never go down
  await assertSucceeds(setDoc(doc(b, "ff_board/bob"), row({ name: "Test B." })));     // and a row without outfit is still fine
});
test("ff_board: the teacher can only hide/show and rename, and can remove", async () => {
  const t = as("teach", "mister_h");
  await assertSucceeds(updateDoc(doc(t, "ff_board/bob"), { hidden: true }));
  await assertSucceeds(updateDoc(doc(t, "ff_board/bob"), { modName: "Test R." }));
  await assertSucceeds(updateDoc(doc(t, "ff_board/bob"), { modName: null, hidden: false }));
  await assertFails(updateDoc(doc(t, "ff_board/bob"), { points: 99999 }));
  await assertFails(updateDoc(doc(t, "ff_board/bob"), { modName: "x" }));
  await assertFails(updateDoc(doc(as("zed", "test_z"), "ff_board/bob"), { hidden: true }));   // not a teacher
  await assertSucceeds(deleteDoc(doc(t, "ff_board/bob")));
});
test("Long Division's collections are untouched by Fact Families players, and other collections stay closed", async () => {
  const z = as("zed", "test_z");
  await assertFails(setDoc(doc(z, "leaderboard/zed"), row()));                            // an ff row shape never fits Long Division's board
  await assertFails(setDoc(doc(z, "ff_scores/zed"), { a: 1 }));                           // anything not listed is still denied
  await assertFails(getDoc(doc(anon(), "ff_scores/zed")));
  await assertFails(setDoc(doc(z, "admins/zed"), { note: "me" }));
});
