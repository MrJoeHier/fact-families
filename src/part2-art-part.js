/* ===== PART 2 art (Joe t498u-t503u, 2026-12-11): young bearded Reginald Ranger, Barnacle Bart, Princess Rosabella,
   old Grandpa Reginald and Grandma Rose. Pure pixel sprites (char grids), shared by the Part 2 arcade games, duels and cutscenes. ===== */
const P2Art = (() => {
  const K = ArcadeKit, S = K.SPR;
  // young Reginald: the same body as Rex, but grown up with a full dark beard (B pixels stay beard), a blue shirt and a red bandana
  const HERO_PAL = Object.assign({}, K.PAL, { H: "#6b4226", B: "#6b4226", K: "#2f5f9a", k: "#1f4472", G: "#c0392b", P: "#5a4632", O: "#24160a" });
  const BANDANA = ["...rrrrr....", "..rrrrrrrr..", ".rrrRrrrrrrr", "..........rr"];
  const BAND_PAL = { r: "#c0392b", R: "#f4f0e8" };
  const TOP = S.stand.slice(0, 12);
  const DUCK = TOP.slice(0, 8).concat(["..KKKKKKK.", ".KKKkKKKKS", "PPPPPPPP..", "OOO..OOOO."]);
  let dresser = typeof ReginaldWardrobe !== "undefined" ? ReginaldWardrobe.dress : null;
  const setDresser = fn => { dresser = fn; };
  function hero(c, pose, x, y, flip, opt) {   // (x, y) = top-left of the 10-wide body, 16 tall (duck: 12 tall)
    if (dresser && dresser(c, pose, x, y, flip, opt)) return;
    const s = pose === "duck" ? DUCK : S[pose] || S.stand;
    K.spr(c, s, x, y, flip, HERO_PAL);
    if (pose !== "climb") K.spr(c, BANDANA, x - 1 + (flip ? -1 : 0), y - 1, flip, BAND_PAL);
    else K.spr(c, ["..rrrrr...", ".rrrrrrr.."], x, y - 1, false, BAND_PAL);
    if (pose !== "climb" && typeof ReginaldWardrobe !== "undefined" && ReginaldWardrobe.beard) ReginaldWardrobe.beard(c, x, y, flip, null);   // Joe t622u: full bushy beard
  }
  function heroSprite(c, s, x, y, flip, opt) {   // for Castle Duel / raw sprite poses
    if (dresser && dresser(c, s, x, y, flip, opt)) return;
    K.spr(c, s, x, y, flip, HERO_PAL);
    if (s && s.length >= 10) K.spr(c, BANDANA, x - 1 + (flip ? -1 : 0), y - 1, flip, BAND_PAL);
    if (s !== S.climb && typeof ReginaldWardrobe !== "undefined" && ReginaldWardrobe.beard) ReginaldWardrobe.beard(c, x, y, flip, null);
  }
  // feet-centre helper like ArcadeKit's drawRex: state = stand | walk | jump | climb | hang | duck
  function heroAt(c, state, x, y, flip, anim) {
    let p = state;
    if (state === "walk") p = ((anim >> 3) & 1) ? "walk" : "stand";
    if (state === "climb" || state === "hang") flip = ((anim >> 3) & 1) === 1;
    hero(c, p, Math.round(x) - 5, Math.round(y) - (p === "duck" ? 12 : 16), flip);
  }
  // Barnacle Bart (Joe t557u): tall, skinny and mean: long black captain's coat with silver trim, black plumed hat, thin black moustache and pointed goatee, a silver hook; no parrot
  const BART = ["...PPTTTT.....", "..PPTTTTTTT...", ".TTTTTTWTTTTT.", "..YYYYYYYYYY..", "....SSSSSS....", "....DDSSDD....", "....SESSES....", "...MMMMMMMM...", "....SSmmSS....", "......GG......", "....gRccRg....", "...SRRccRRH...", "....RgRRgR.H..", "....LLQQLL....", "....RRRRRR....", "...gRR..RRg...", "...rrN..Nrr...", ".....N..N.....", "....OO..OO...."];
  const BART_RUN = BART.slice(0, 15).concat(["...gRN..NRg...", "..rrN....Nrr..", "..N........N..", ".OO........OO."]);
  const BART_PAL = Object.assign({}, K.PAL, { T: "#15151c", Y: "#c8ccd8", P: "#3a3a48", W: "#f4f0e8", S: "#e0a870", D: "#101010", E: "#101010", n: "#c08050", M: "#141418", m: "#6a1a14", G: "#141418", R: "#1f1f28", r: "#34343f", g: "#c8ccd8", c: "#efe8d0", L: "#3a2a1a", Q: "#c8ccd8", N: "#2a2a34", O: "#101014", H: "#c8ccd8" });
  function bart(c, run, x, y, flip) { K.spr(c, run ? BART_RUN : BART, Math.round(x) - 7, Math.round(y) - 19, flip, BART_PAL); }   // (x, y) = feet centre
  // Princess Rosabella: auburn hair, a little gold crown, a rose-pink gown
  const PRIN = ["...y.y.y....", "...yyyyy....", "..AAAAAAA...", ".AASSSSSAA..", ".ASSESSESA..", ".ASSSSSSSA..", ".AASSmSSAA..", ".AA.SSS.AA..",
    "..ppppppp...", ".pppWpppppp.", "SpppppppppS.", "Sppppppppp S".replace(" ", "p"), ".pppppppppp.", ".PPPPPPPPPP.", "pppppppppppp", "pppppppppppp", "pppppppppppp", "PPPPPPPPPPPP", "...OO..OO..."];
  const PRIN_ARMS = PRIN.slice(0, 8).concat(["S.ppppppp.S.", "SppWpppppppS", ".ppppppppp..", ".pppppppppp.", ".pppppppppp.", ".PPPPPPPPPP.", "pppppppppppp", "pppppppppppp", "pppppppppppp", "PPPPPPPPPPPP", "...OO..OO..."]);
  const PRIN_PAL = Object.assign({}, K.PAL, { y: "#ffd23f", A: "#a0451f", p: "#ff7eb6", P: "#d94f8f", W: "#fff4f8", m: "#c0392b", O: "#7a2a4a" });
  function princess(c, x, y, wave, flip) { K.spr(c, wave ? PRIN_ARMS : PRIN, Math.round(x) - 6, Math.round(y) - PRIN.length, flip, PRIN_PAL); }
  // Grandma Rose: silver hair in a bun, little glasses, a rose-pink cardigan with a rose pinned on (no other hints)
  const GMA = ["....aaa.....", "...aaaaa....", "..aaaaaaa...", ".aaSSSSSaa..", ".aSoSSoSSa..", ".aSSSSSSSa..", ".aaSSmSSaa..", "..aSSSSSa...", "....SSS.....",
    "..ppppppp...", ".ppprpppppp.", "SpppppppppS.", "SpppppppppS.", ".pppppppppp.", ".llllllllll.", ".llllllllll.", ".llllllllll.", "llllllllllll", "llllllllllll", "...SS..SS...", "..OOO..OOO.."];
  const GMA_PAL = Object.assign({}, K.PAL, { a: "#d8d8e0", o: "#4a4a5a", p: "#e8789e", r: "#c0392b", l: "#7a5aa0", m: "#b0503a", O: "#3a2a3a" });
  function grandma(c, x, y, flip) { K.spr(c, GMA, Math.round(x) - 6, Math.round(y) - GMA.length, flip, GMA_PAL); }
  // old Grandpa Reginald: bald on top, white hair and a long white beard, cardigan; sits in a rocking chair
  const GPA = ["..........", "...SSSS...", "..aSSSSa..", ".aSSSSSSa.", ".aSESSESa.", ".aSSSSSSa.", ".aaaSSaaa.", "..aaaaaa..", "..aaaaaa..", "...aaaa...",
    "..KKaaKK..", ".KKKKKKKK.", "SKKKKKKKKS", ".KKKKKKKK.", ".KKKKKKKK.", ".PPPPPPPP.", "PPPPPPPPPP", "PP......PP", "OO......OO"];
  const GPA_PAL = Object.assign({}, K.PAL, { a: "#f2f2f2", K: "#7a4a2a", P: "#4a4a58", O: "#2a1a0e" });
  function grandpa(c, x, y, flip) { K.spr(c, GPA, Math.round(x) - 5, Math.round(y) - GPA.length, flip, GPA_PAL); }
  // a deckhand of Bart's (striped shirt, red bandana): used in the village raid and the vault hatch
  const CREW = ["..rrrrrr..", ".rrrrrrrr.", "..SSSSSS..", "..SESSES..", "..SSSSSS..", "...SSSS...", "..WbWbWb..", ".WbWbWbWb.", "SbWbWbWbS.", "..WbWbWb..", "..NNNNNN..", "..NN..NN..", "..NN..NN..", "..OO..OO.."];
  const CREW_PAL = Object.assign({}, K.PAL, { r: "#c0392b", b: "#2c3e6b", W: "#f2f2f2", N: "#4a3a2a" });
  function crew(c, x, y, flip) { K.spr(c, CREW, Math.round(x) - 5, Math.round(y) - CREW.length, flip, CREW_PAL); }
  // a friendly old helper (ice pilot / hermit / harbor master): grey beard, hooded coat
  const HELPER = ["...hhhh...", "..hhhhhh..", ".hhSSSShh.", ".hSESSESh.", ".hSSSSSSh.", ".haaaaaah.", "..aaaaaa..", "..hhhhhh..", ".hhhhhhhh.", "Shhhhhhhh.", ".hhhhhhhhS", ".hhhhhhhh.", "..NN..NN..", "..OO..OO.."];
  function helper(c, x, y, flip, coat) { K.spr(c, HELPER, Math.round(x) - 5, Math.round(y) - HELPER.length, flip, Object.assign({}, K.PAL, { h: coat || "#6a7a8a", a: "#e8e8e8", N: "#3a3a3a" })); }
  // a lantern flame / spark (kid-safe: a bouncy little fire sprite with eyes)
  function flame(c, x, y, f) {
    const R = (dx, dy, w, h, col) => { c.fillStyle = col; c.fillRect(Math.round(x) + dx, Math.round(y) + dy, w, h); };
    const k = (f >> 3) & 1;
    R(-3, -8 - k, 6, 8 + k, "#ff7a1a"); R(-2, -10 - k, 4, 3, "#ff9a2a"); R(-1, -12 - k, 2, 2, "#ffd23f"); R(-2, -6, 4, 5, "#ffd23f"); R(-1, -4, 2, 3, "#fff6c8");
    R(-2, -7, 1, 1, "#1a1a1a"); R(1, -7, 1, 1, "#1a1a1a");
  }
  // a speech bubble on any 2d context (shared look with the arcade): "\n" splits lines
  function bubble(c, x, y, text, W) {
    if (!text) return; c.font = K.fontS; const lines = String(text).split("\n"), hh = 4 + 8 * lines.length, w = Math.ceil(Math.max(...lines.map(l => c.measureText(l).width))) + 8;
    const bx = Math.max(2, Math.min((W || 224) - w - 2, Math.round(x - w / 2))), by = Math.max(2, Math.round(y - hh));
    c.fillStyle = "#fff"; c.fillRect(bx, by, w, hh); c.fillStyle = "#000"; c.fillRect(bx, by, w, 1); c.fillRect(bx, by + hh - 1, w, 1); c.fillRect(bx, by, 1, hh); c.fillRect(bx + w - 1, by, 1, hh);
    lines.forEach((l, i) => c.fillText(l, bx + 4, by + 9 + 8 * i));
  }
  // a small heads-up clock + seconds left (same spot as the Part 1 arcade clock)
  function hudClock(b, secs) { K.spr(b, S.clock, 96, 2, false); b.font = K.font; b.fillStyle = secs <= 10 ? "#ff8a6a" : "#fff"; b.fillText(String(Math.max(0, Math.ceil(secs))), 108, 10); }
  // the kit's dying / falling animations call G.paintRex: in Part 2 they paint young Reginald instead of Rex
  function useHero(G) { G.paintRex = (c, s, x, y, flip, opt) => heroSprite(c, s, x, y, flip, opt); return G; }
  return { useHero, HERO_PAL, hero, heroAt, heroSprite, setDresser, bart, princess, grandma, grandpa, crew, helper, flame, bubble, hudClock, BART, BART_RUN, BART_PAL, BANDANA, BAND_PAL, PRIN, GMA, GPA };
})();
