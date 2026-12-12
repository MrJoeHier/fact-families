const fs=require("fs");const s=fs.readFileSync(__dirname+"/../src/part2-cave-part.js","utf8");
const f=new Function("ArcadeKit","P2Art",s+";return {P2Cave,P2_CAVE_LAYOUTS};");const {P2Cave,P2_CAVE_LAYOUTS}=f({},{});let bad=0;
for(const [k,L] of Object.entries(P2_CAVE_LAYOUTS)){ const rows=L.map.length, w=L.map.every(r=>r.length===14); const r=P2Cave.solve(L); if(!r.ok||rows!==15||!w) bad++; console.log(k, rows, w?"w14":"WIDTH!", r.ok?"SOLVABLE":"NOT "+r.reason, r.states); }
process.exit(bad?1:0);