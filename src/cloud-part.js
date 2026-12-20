/*CLOUD-START*/
/* ================= FFCloud: accounts + scoreboard (same Firebase project and student accounts as Surviving Long Division) =================
   PUBLIC since 2026-12-05 (FF_PUBLIC = true). Before that the site was a TEACHER PREVIEW (2026-12-01): the rules are Joe's to publish; until students get access the live site is guest-only for everyone except a
   teacher who opens the site once with ?preview=1 (remembered on that device until ?preview=0). Without that switch no Firebase code is loaded
   and no account/board UI is drawn. With it, only the Sign-in button is shown; an account that isn't in admins/ is signed straight back out, and the
   board stays hidden. To open it to students later: FF_PUBLIC = true (nothing else changes).
   ?emu=1 on localhost talks to the Firebase emulators instead (tests; never the live project).
   Collections (only ff_*; Long Division's users/leaderboard/events are never written):
     ff_users/{uid}  private: { username, name, data (JSON string of the save record), ts, created }
     ff_board/{uid}  public:  { name, stop 1-11, level 1-4, done, points, facts, reach, ts, hidden, modName, outfit? }
   Reads (never written): users/{uid}.name (the kid's Long Division name) and admins/{uid} (teacher check).
   Quota care (shared free plan): saves go to the cloud only at milestones, and the board is only listened to while it's open. */
const FFCloud = (() => {
  const FF_CLOUD_LIVE = true;    // the ff_ rules are published in the Firebase console (Joe, 2026-12-01)
  const FF_PUBLIC = true;        // true = every student sees sign-in, accounts and the shared scoreboard (false = teacher preview only, see the top note)
  const CONFIG = { apiKey: "AIzaSyDcZ1XqvYAf1EBHN8qkW3SD9UWFftmbja4", authDomain: "man-vs-math.firebaseapp.com", projectId: "man-vs-math", appId: "1:482940249931:web:5e5cf17987ddf9b8fd2ace" };
  const FB_VER = "11.10.0", MAIL_DOMAIN = "mvm.local", FACTS_MAX = 2243, END_STOP = 11;
  const qs = (() => { try { return new URLSearchParams(location.search); } catch (e) { return new URLSearchParams(""); } })();
  const EMU = !!qs.get("emu") && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  // ?preview=1 turns the teacher preview on for this device, ?preview=0 off again
  let PREVIEW = false;
  try { if (qs.has("preview")) { if (qs.get("preview") === "1") localStorage.setItem("ff.preview.v1", "1"); else localStorage.removeItem("ff.preview.v1"); } PREVIEW = localStorage.getItem("ff.preview.v1") === "1"; } catch (e) {}
  const GATED = !FF_PUBLIC && !(EMU && qs.get("public") === "1");   // teacher-only until FF_PUBLIC (tests on the emulator can pass &public=1)
  const enabled = () => EMU || (FF_CLOUD_LIVE && (FF_PUBLIC || PREVIEW));

  /* ---- one-time clean-up of old device saves (Joe t446u-t448u) ----
     Joe cleared the Fact Families scores on 2026-12-07. A device could still hold progress from before that (the ~11 AM PT session):
     a signed-in student's offline copy (ff.acct.v1, which wins over the cloud when it is newer) or the device's guest save (ff.guest.v2).
     On the first load of this version, any of those two saves last updated before SAVE_CUTOFF (or with no time on it) is removed, once
     per device (ff.purge.v1 remembers the cutoff it ran for). Saves made after the cutoff are kept. Only these two ff.* progress keys are
     touched: never settings / intro / preview, never Long Division's mvm.* keys, never the Firebase sign-in. Cloud saves stay the source of truth. */
  const SAVE_CUTOFF = 1796680560000;   // 2026-12-07 13:56:00 PT (after Joe's score clear; nothing on the public board is older than 13:54 PT)
  const PURGE_KEY = "ff.purge.v1";
  const purgeOldSaves = () => {
    try {
      if (localStorage.getItem(PURGE_KEY) === String(SAVE_CUTOFF)) return [];
      const gone = [];
      const old = rec => !rec || typeof rec !== "object" || !(+rec.ts > 0) || +rec.ts < SAVE_CUTOFF;
      const read = k => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return undefined; } };
      const a = read("ff.acct.v1"); if (localStorage.getItem("ff.acct.v1") !== null && (!a || old(a.rec))) { localStorage.removeItem("ff.acct.v1"); gone.push("ff.acct.v1"); }
      const g = read("ff.guest.v2"); if (localStorage.getItem("ff.guest.v2") !== null && old(g)) { localStorage.removeItem("ff.guest.v2"); gone.push("ff.guest.v2"); }
      localStorage.setItem(PURGE_KEY, String(SAVE_CUTOFF));
      return gone;
    } catch (e) { return []; }
  };
  const PURGED = purgeOldSaves();

  /* ---- names (copied from Long Division so the same name signs in to the same account) ---- */
  const normUser = s => String(s || "").trim().toLowerCase();
  const userEmail = u => normUser(u) + "@" + MAIL_DOMAIN;
  const cleanNick = s => String(s || "").replace(/\s+/g, " ").trim();
  const BAD_PARTS = ["fuck", "fuk", "phuck", "shit", "bitch", "biatch", "cunt", "pussy", "nigg", "niga", "faggot", "slut", "whore", "bastard", "asshole", "porn", "penis", "vagina", "rapist", "nazi", "hitler", "retard", "boob", "titty", "horny", "wank", "jizz", "dildo", "butthole", "suicide", "milf", "molest", "stfu", "dick"];
  const BAD_WORDS = ["ass", "asses", "cum", "tit", "tits", "fag", "fags", "hell", "sht", "fk", "fck", "fu", "wtf", "bj", "damn", "crap", "piss", "sex", "sexy", "rape", "anal", "anus", "cock", "hoe", "hoes", "kill", "kys", "pee", "poop", "pedo", "kkk", "nude", "naked", "balls", "die", "stupid", "idiot", "loser", "ugly", "fat", "dumb"];
  function badWords(raw) {
    const leet = { "0": "o", "1": "i", "!": "i", "|": "i", "3": "e", "4": "a", "@": "a", "5": "s", "$": "s", "7": "t", "+": "t", "8": "b", "9": "g" };
    const low = String(raw || "").replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase().replace(/[01!|3457@$+89]/g, c => leet[c]);
    const squash = s => s.replace(/(.)\1+/g, "$1");
    const joined = low.replace(/[^a-z]/g, ""), words = low.split(/[^a-z]+/).filter(Boolean);
    if (BAD_PARTS.some(b => joined.indexOf(b) >= 0 || squash(joined).indexOf(squash(b)) >= 0)) return true;
    return words.some(w => BAD_WORDS.some(b => w === b || (w.length > b.length && squash(w) === squash(b))));
  }
  function accountUser(raw) {
    const s = String(raw || "").trim().toLowerCase().replace(/[.\s]+/g, "_").replace(/[^a-z0-9_.-]+/g, "");
    return s.replace(/_+/g, "_").replace(/^_+|_+$/g, "");
  }
  function accountUserCandidates(raw) {
    const derived = accountUser(raw), plain = normUser(raw), out = [];
    if (derived) out.push(derived);
    if (plain && plain !== derived && /^[a-z0-9][a-z0-9_.-]{0,19}$/.test(plain)) out.push(plain);
    return out;
  }
  function prettyAccountName(raw) {
    const s = cleanNick(raw), m = s.match(/^(.*\S)\s+([A-Za-z])\.?$/);
    if (m) return m[1].split(" ").filter(Boolean).map(w => (w.length <= 3 && w === w.toUpperCase()) ? w : (w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())).join(" ") + " " + m[2].toUpperCase() + ".";
    return s;
  }
  // "sam_t" -> "Sam T." (only used when an account has no saved name anywhere)
  const nameFromUser = u => prettyAccountName(String(u || "").replace(/[_.-]+/g, " ")).slice(0, 16) || "Player";
  function checkAccountName(n) {
    n = prettyAccountName(n);
    if (n.length < 2) return "Type your first name and last initial, like Sam T.";
    if (n.length > 16) return "Names can be up to 16 characters.";
    if (!/^[A-Za-z0-9][A-Za-z0-9 _.-]*$/.test(n)) return "Use only letters, numbers, spaces, or a period.";
    if (/\d{6,}/.test(n)) return "Please don't put long numbers in your name.";
    if (badWords(n)) return "That name isn't allowed. Please pick a different one.";
    const u = accountUser(n);
    if (!u || u.length < 3) return "Type your first name and last initial, like Sam T.";
    if (u.length > 20) return "That name is too long. Try a shorter one.";
    if (!/^[a-z0-9][a-z0-9_.-]*$/.test(u)) return "Use only letters, numbers, spaces, or a period.";
    return null;
  }
  const okBoardName = n => typeof n === "string" && n.length >= 2 && n.length <= 16 && /^[A-Za-z0-9][A-Za-z0-9 _.-]*$/.test(n);
  function authErr(e) {
    const c = (e && e.code) || "";
    if (/email-already-in-use/.test(c)) return "That name is taken. If it's you, tap Sign in and use your password. If not, try adding a number, like Sam T2.";
    if (/invalid-credential|wrong-password|user-not-found|invalid-login|invalid-email/.test(c)) return "That name or password isn't right.";
    if (/weak-password/.test(c)) return "Passwords need at least 6 characters.";
    if (/too-many-requests/.test(c)) return "Too many tries. Wait a minute and try again.";
    if (/network-request-failed|unavailable/.test(c)) return "Can't reach the internet. Check the connection and try again.";
    if (/ff\/not-teacher/.test(c)) return "The scoreboard isn't open to students yet. Ask your teacher.";
    if (/ff\/preview/.test(c)) return "New accounts can't be made here yet.";
    if (/user-disabled/.test(c)) return "This account is turned off. Ask your teacher.";
    return "Something went wrong (" + (c || (e && e.message) || e) + ").";
  }

  /* ---- pure helpers: facts, board rows, ranking, guest merge (unit-tested) ---- */
  const OPS = ["add", "sub", "mul", "div"];
  function factsOf(rec) { let n = 0; OPS.forEach(op => { const st = rec && rec.pools && rec.pools[op]; if (st && st.done) n += Object.keys(st.done).length; }); return Math.min(FACTS_MAX, n); }
  const pointsOf = rec => Math.max(0, Math.floor((rec && rec.points && rec.points.total) || 0));
  // board position uses the FURTHEST spot ever reached (journey.best, never goes down; going back to replay a landmark never lowers rank):
  // beating Pete (done) ranks top, then landmark, then arcade level. Older saves without best use where Rex stands.
  const clampN = (v, lo, hi) => Math.max(lo, Math.min(hi, v | 0 || lo));
  function bestOf(rec) {
    const j = (rec && rec.journey) || {}, b = j.best && typeof j.best === "object" ? j.best : j;
    return { stop: b.done ? END_STOP : clampN(b.stop, 1, END_STOP), level: clampN(b.level, 1, 4), done: !!b.done };
  }
  const bestPosOf = b => b.done ? 1000 : b.stop * 10 + b.level;
  function posOf(rec) { return bestPosOf(bestOf(rec)); }
  function rowOf(rec, name) {
    const b = bestOf(rec);
    return { name: String(name || "Player").slice(0, 16), stop: b.stop, level: b.level, done: b.done,
      points: Math.min(1e8, pointsOf(rec)), facts: factsOf(rec), reach: Math.round((rec && rec.reach) || (rec && rec.ts) || Date.now()), ts: Math.round((rec && rec.ts) || Date.now()),
      outfit: outfitTag(rec) };
  }
  // Joe t637u/t638u: the scoreboard shows Part 2 progress (+1-+44) and the Ruby Treasure. The published ff_board rules only allow the
  // existing fields, so the Part 2 level won (0-44; 0 = ruby recovered but no Part 2 level beaten yet) rides on the end of the outfit id
  // as "-wNN". Only players who beat Pete (done) carry it. The board strips it before drawing the outfit (boardOutfit).
  function p2WonOf(rec) {
    const p = rec && rec.p2; if (!p || typeof p !== "object") return 0;
    const b = p.best && typeof p.best === "object" ? p.best : (p.v === 3 ? p : null); if (!b) return 0;
    if (b.done) return 44;
    return Math.max(0, Math.min(43, (clampN(b.stop, 1, 11) - 1) * 4 + clampN(b.level, 1, 4) - 1));
  }
  function outfitTag(rec) {
    const o = outfitOf(rec);
    return bestOf(rec).done ? o + "-w" + String(p2WonOf(rec)).padStart(2, "0") : o;
  }
  const boardOutfit = o => typeof o === "string" ? o.replace(/-w\d{2}$/, "") : o;
  function boardP2Won(r) { const m = r && typeof r.outfit === "string" && r.outfit.match(/-w(\d{2})$/); return m ? Math.min(44, +m[1]) : 0; }
  // the outfit Rex wears, for the public row (Joe t453u: other players' boards show it). The rules allow an optional string of
  // 1-32 letters, digits, _ or - (published by Joe 2026-12-07); anything else is sent as "default" (the classic look).
  const OUTFIT_RE = /^[A-Za-z0-9_-]{1,32}$/;
  function outfitOf(rec) {
    if (rec && rec.p2 && rec.p2.here && rec.p2.bike) {
      const w2 = rec.shop2 && rec.shop2.wearing;
      return typeof w2 === "string" && OUTFIT_RE.test(w2) && /^r_/.test(w2) ? w2 : "r_classic";
    }
    const w = rec && rec.shop && rec.shop.wearing; return typeof w === "string" && OUTFIT_RE.test(w) ? w : "default";
  }
  function cmpRows(a, b) {
    return (+!!b.done - +!!a.done) || (b.stop - a.stop) || (b.level - a.level) || (b.points - a.points) || ((b.reach || 0) - (a.reach || 0)) || String(a.name).localeCompare(String(b.name));
  }
  const rankRows = rows => rows.slice().sort(cmpRows);
  // remember when the board position last went up (most recent on top for ties)
  function touchReach(rec, now) { const p = posOf(rec); if (!rec.reachPos || p > rec.reachPos) { rec.reachPos = p; rec.reach = now || Date.now(); } return rec; }
  // Guest progress played on this device folded into an account. Nothing is ever lost and nothing counts twice:
  // furthest journey spot wins (with its lives), every fact keeps its best state (exploded beats steps), coins are united,
  // stats add up, points = the larger total, paid level passes are united, treasure = the larger.
  function mergeRecs(acct, guest) {
    if (!guest) return acct;
    if (!acct) return JSON.parse(JSON.stringify(guest));
    const out = JSON.parse(JSON.stringify(acct)), g = JSON.parse(JSON.stringify(guest));
    // Joe t463u: bring both copies to the 10x scale BEFORE they are united, so a merge never double-adds the one-time top-up (it can only run once per copy)
    if (typeof FFEngine !== "undefined" && FFEngine.rescale10x) { FFEngine.rescale10x(out); FFEngine.rescale10x(g); }
    if (posOf(g) > posOf(acct) && g.journey) out.journey = JSON.parse(JSON.stringify(g.journey));
    { const ba = bestOf(acct), bg = bestOf(g), top = bestPosOf(bg) > bestPosOf(ba) ? bg : ba; if (out.journey) out.journey.best = { stop: top.stop, level: top.level, done: top.done }; }   // furthest reached = the max of both, wherever Rex stands now
    out.pools = out.pools || {};
    OPS.forEach(op => {
      const a = out.pools[op], b = g.pools && g.pools[op]; if (!b) return;
      if (!a) { out.pools[op] = JSON.parse(JSON.stringify(b)); return; }
      a.done = a.done || {}; a.m = a.m || {}; a.w = a.w || {};
      Object.keys(b.done || {}).forEach(id => { a.done[id] = 1; delete a.m[id]; delete a.w[id]; });
      Object.keys(b.m || {}).forEach(id => { if (!a.done[id] && (b.m[id] || 0) > (a.m[id] || 0)) a.m[id] = b.m[id]; });
      a.rounds = (a.rounds || 0) + (b.rounds || 0); a.wins = (a.wins || 0) + (b.wins || 0); a.bag = []; a.bagKey = null;
    });
    out.coins = out.coins || {};
    Object.keys(g.coins || {}).forEach(k => { const s = new Set((out.coins[k] || []).concat(g.coins[k] || [])); out.coins[k] = Array.from(s).sort((x, y) => x - y); });
    out.stats = out.stats || {};
    Object.keys(g.stats || {}).forEach(k => { const a = out.stats[k] || (out.stats[k] = {}); Object.keys(g.stats[k]).forEach(f => { a[f] = (a[f] || 0) + (g.stats[k][f] || 0); }); });
    const ap = out.points || { total: 0, paid: {} }, gp = g.points || { total: 0, paid: {} };
    out.points = { total: Math.max(ap.total || 0, gp.total || 0), paid: Object.assign({}, gp.paid || {}, ap.paid || {}) };
    out.treasure = Math.max(out.treasure || 0, g.treasure || 0);
    if (g.shop) {   // Outfit Shop: outfits and opened collections are united, coins spent = the larger, keep the account's outfit unless it is the classic one
      const as = out.shop || {}, gs = g.shop, uni = (x, y) => Array.from(new Set((x || []).concat(y || [])));
      out.shop = { spent: Math.max(as.spent || 0, gs.spent || 0), owned: uni(as.owned, gs.owned), open: uni(as.open, gs.open).sort(), seen: uni(as.seen, gs.seen).sort(), wearing: as.wearing && as.wearing !== "classic" ? as.wearing : (gs.wearing || as.wearing || "classic") };
    }
    if (g.shop2) {   // Reginald's Part 2 Outfit Shop: separate owned/open/seen/wearing, shared wallet (spent lives in shop)
      const as2 = out.shop2 || {}, gs2 = g.shop2, uni = (a, b) => Array.from(new Set([].concat(a || [], b || [])));
      out.shop2 = { owned: uni(as2.owned, gs2.owned), open: uni(as2.open, gs2.open).sort(), seen: uni(as2.seen, gs2.seen).sort(), wearing: as2.wearing && as2.wearing !== "r_classic" ? as2.wearing : (gs2.wearing || as2.wearing || "r_classic") };
    }
    out.reach = Math.max(out.reach || 0, g.reach || 0); out.reachPos = Math.max(out.reachPos || 0, g.reachPos || 0);
    { const pp = j => j ? (j.bike ? 1 : 0) + (j.best ? (j.best.done ? 999 : (j.best.stop || 0) * 10 + (j.best.level || 1)) : 0) : -1;   // Part 2 (the West map): keep the further-along copy
      const g2 = guest && guest.p2, a2 = acct && acct.p2; if (g2 || a2) out.p2 = pp(g2) > pp(a2) ? g2 : a2; }
    out.ts = Date.now();
    return out;
  }
  const hasProgress = r => !!r && (pointsOf(r) > 0 || factsOf(r) > 0 || posOf(r) > 11 || !!(r.treasure));

  /* ---- Firebase (lazy-loaded from gstatic, only when enabled) ---- */
  let A, S, auth, db, initP = null, boardUnsub = null, last = { points: 0, facts: 0 }, noOutfit = false;
  const listeners = new Set();
  const rawUser = () => auth && auth.currentUser;
  const allowedUser = () => { const u = rawUser(); return u && (!GATED || C.teacher) ? u : null; };   // in the teacher preview a non-teacher session counts as signed out
  const C = {
    SAVE_CUTOFF, PURGED,
    enabled, EMU, get live() { return FF_CLOUD_LIVE; }, get gated() { return GATED; }, get preview() { return PREVIEW; }, boardVisible() { return enabled() && (!GATED || (C.ready && C.teacher && !!allowedUser())); }, ready: false, down: false, teacher: false, name: "", board: {},
    normUser, userEmail, cleanNick, badWords, accountUser, accountUserCandidates, prettyAccountName, nameFromUser, checkAccountName, authErr, okBoardName,
    factsOf, pointsOf, posOf, bestOf, rowOf, outfitOf, boardOutfit, boardP2Won, p2WonOf, cmpRows, rankRows, mergeRecs, touchReach, hasProgress, FACTS_MAX,
    onChange(cb) { listeners.add(cb); return () => listeners.delete(cb); },
    emit() { listeners.forEach(cb => { try { cb(); } catch (e) {} }); },
    init() {
      if (!enabled()) return Promise.resolve(false);
      if (initP) return initP;
      initP = (async () => {
        const base = "https://www.gstatic.com/firebasejs/" + FB_VER + "/";
        const app = await import(base + "firebase-app.js"); A = await import(base + "firebase-auth.js"); S = await import(base + "firebase-firestore.js");
        const cfg = EMU ? { apiKey: "demo-key", authDomain: "demo-mvm.firebaseapp.com", projectId: "demo-mvm", appId: "demo" } : CONFIG;
        const fa = (app.getApps && app.getApps().length) ? app.getApp() : app.initializeApp(cfg);
        auth = A.getAuth(fa);
        // same school-Wi-Fi settings as Long Division: long-polling, memory cache
        try { db = S.initializeFirestore(fa, { experimentalForceLongPolling: true, localCache: S.memoryLocalCache() }); } catch (e) { db = S.getFirestore(fa); }
        if (EMU) { A.connectAuthEmulator(auth, "http://" + location.hostname + ":9099", { disableWarnings: true }); S.connectFirestoreEmulator(db, location.hostname, 8080); }
        await (auth.authStateReady ? auth.authStateReady() : new Promise(r => { const u = A.onAuthStateChanged(auth, () => { u(); r(); }); }));
        C.ready = true; C.down = false;
        if (auth.currentUser) C.teacher = await C.checkTeacher();
        C.emit(); return true;
      })().catch(e => { initP = null; C.down = true; C.emit(); throw e; });
      return initP;
    },
    get user() { return allowedUser(); },
    get uid() { const u = allowedUser(); return u ? u.uid : null; },
    get username() { const u = allowedUser(); return u && u.email ? u.email.split("@")[0] : ""; },
    async signIn(raw, password) {
      const cands = accountUserCandidates(raw); if (!cands.length) { const e = new Error("name"); e.code = "invalid-email"; throw e; }
      const bad = e => /invalid-credential|wrong-password|user-not-found|invalid-login|invalid-email/.test((e && e.code) || "");
      let lastE = null;
      for (let i = 0; i < cands.length; i++) {
        try { await A.signInWithEmailAndPassword(auth, userEmail(cands[i]), password); C.teacher = await C.checkTeacher();
          if (GATED && !C.teacher) { try { await A.signOut(auth); } catch (x) {} C.emit(); const ne = new Error("not a teacher"); ne.code = "ff/not-teacher"; throw ne; }   // preview: teachers only
          C.emit(); return; }
        catch (e) { lastE = e; if (i < cands.length - 1 && bad(e)) continue; throw e; }
      }
      throw lastE;
    },
    // new account (sign-up stays open, Joe 2026-12-01): only the Auth user + this game's ff_ docs are created
    async signUp(name, password) {
      if (GATED) { const e = new Error("preview"); e.code = "ff/preview"; throw e; }
      const nm = prettyAccountName(name), cred = await A.createUserWithEmailAndPassword(auth, userEmail(accountUser(nm)), password);
      C.name = nm; C.teacher = false; C.emit(); return cred.user.uid;
    },
    async signOut() { C.teacher = false; C.name = ""; C.stopBoard(); try { await A.signOut(auth); } catch (e) {} C.emit(); },
    async checkTeacher() { const u = rawUser(); if (!u) return false; try { return (await S.getDoc(S.doc(db, "admins", u.uid))).exists(); } catch (e) { return false; } },
    // the account's save record (or null) and its scoreboard name; an offline save newer than the server copy wins
    async loadMine() {
      const u = allowedUser(); if (!u) return null;
      let s = null; try { s = await S.getDoc(S.doc(db, "ff_users", u.uid)); } catch (e) { s = null; }
      let rec = null, name = "";
      if (s && s.exists()) { const d = s.data(); name = d.name || ""; try { rec = JSON.parse(d.data); } catch (e) { rec = null; } }
      if (!name) { try { const dd = await S.getDoc(S.doc(db, "users", u.uid)); if (dd.exists() && okBoardName(dd.data().name)) name = dd.data().name; } catch (e) {} }   // the Long Division name, read only
      if (!name) name = C.name || nameFromUser(C.username);
      try { const b = await S.getDoc(S.doc(db, "ff_board", u.uid)); if (b.exists()) last = { points: b.data().points || 0, facts: b.data().facts || 0 }; } catch (e) {}
      const cached = C.cacheGet(); if (cached && cached.uid === u.uid && cached.rec && (+cached.rec.ts || 0) >= SAVE_CUTOFF && (!rec || (cached.rec.ts || 0) > (rec.ts || 0))) rec = cached.rec;
      C.name = name.slice(0, 16); return { rec, name: C.name };
    },
    cacheGet() { try { return JSON.parse(localStorage.getItem("ff.acct.v1") || "null"); } catch (e) { return null; } },
    cacheSet(rec) { const u = allowedUser(); if (!u) return; try { localStorage.setItem("ff.acct.v1", JSON.stringify({ uid: u.uid, rec })); } catch (e) {} },
    // Milestone save: private record + public row. Saves made offline are kept in ff.acct.v1 and sent when the connection is back.
    async saveMine(rec, opts) {
      const u = allowedUser(); if (!u) throw new Error("not signed in");
      C.cacheSet(rec);
      const now = Date.now(), created = rec.created || now; rec.created = created;
      const w1 = S.setDoc(S.doc(db, "ff_users", u.uid), { username: C.username, name: C.name, data: JSON.stringify(rec), ts: Math.round(rec.ts || now), created: Math.round(created) });
      let w2 = Promise.resolve();
      if (!(opts && opts.skipBoard)) {
        const row = rowOf(rec, C.name); row.points = Math.max(row.points, last.points); row.facts = Math.max(row.facts, last.facts);   // never lower than the server row (rules check it too)
        const ref = S.doc(db, "ff_board", u.uid), perm = e => /permission/.test((e && e.code) || "");
        if (noOutfit) delete row.outfit;
        const put = r => S.setDoc(ref, r, { merge: true }).catch(e => perm(e) ? S.setDoc(ref, Object.assign({}, r, { hidden: false, modName: null })) : Promise.reject(e));
        // fail safe: if the live rules ever refuse the outfit field, send the row again without it (points always save) and stop sending it this session
        w2 = put(row).catch(e => perm(e) && "outfit" in row ? (noOutfit = true, delete row.outfit, put(row)) : Promise.reject(e))
          .then(() => { last = { points: row.points, facts: row.facts }; });
      }
      await Promise.all([w1, w2]);
      const c = C.cacheGet(); if (c && c.uid === u.uid && c.rec.ts === rec.ts) try { localStorage.removeItem("ff.acct.v1"); } catch (e) {}
    },
    // the public board, live only while it's on screen
    watchBoard(cb) {
      C.stopBoard();
      const q = C.teacher ? S.collection(db, "ff_board") : S.query(S.collection(db, "ff_board"), S.where("hidden", "==", false), S.limit(1000));
      boardUnsub = S.onSnapshot(q, snap => {
        const b = {}; snap.forEach(d => { const v = d.data(); b[d.id] = Object.assign({ uid: d.id }, v, { name: v.modName || v.name, realName: v.name }); });
        C.board = b; cb && cb(b);
      }, e => { console.warn("scoreboard", e); cb && cb(null, e); });
      return () => C.stopBoard();
    },
    stopBoard() { if (boardUnsub) { try { boardUnsub(); } catch (e) {} boardUnsub = null; } },
    // teacher (admins/{uid}): hide/show, rename, remove — Fact Families rows only
    async setMod(uid, patch) { await S.updateDoc(S.doc(db, "ff_board", uid), patch); },
    async removeStudent(uid) { await Promise.all([S.deleteDoc(S.doc(db, "ff_board", uid)), S.deleteDoc(S.doc(db, "ff_users", uid))]); },
    // teacher: clear the whole Fact Families scoreboard (Joe t435u). Same two deletes as Remove, for every row: every ff_board row and
    // the matching ff_users save, plus any ff_users save without a row. Long Division's users / leaderboard / events and the accounts
    // (sign-ins) are never touched.
    async clearAllScores() {
      if (!C.teacher || !allowedUser()) throw new Error("teacher only");
      const ids = new Set();
      for (const col of ["ff_board", "ff_users"]) { const snap = await S.getDocs(S.collection(db, col)); snap.forEach(d => ids.add(d.id)); }
      const list = Array.from(ids);
      for (let i = 0; i < list.length; i += 200) {
        const batch = S.writeBatch(db);
        list.slice(i, i + 200).forEach(uid => { batch.delete(S.doc(db, "ff_board", uid)); batch.delete(S.doc(db, "ff_users", uid)); });
        await batch.commit();
      }
      C.board = {}; return list.length;
    }
  };
  return C;
})();
/*CLOUD-END*/
