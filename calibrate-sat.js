/* Calibration for the 3-SAT generator.
   1) Sweep number of clauses -> measure SAT (YES) fraction (find ~50%).
   2) Measure the live generatePuzzle() YES fraction over many seeds.
   Run: node calibrate-sat.js */
const S = require("./sat.js");

function sweep() {
  console.log(`=== SAT fraction vs clause count (VARS=${S.VARS}, 3-SAT) ===`);
  const seedRng = S.mulberry32(987654321);
  const per = 4000;
  for (let m = 28; m <= 46; m++) {
    let yes = 0;
    for (let i = 0; i < per; i++) {
      const rng = S.mulberry32((seedRng() * 4294967296) >>> 0);
      const clauses = S.buildClauses(rng, S.VARS, m);
      if (S.solve(clauses, S.VARS).answer) yes++;
    }
    const pct = (100 * yes / per).toFixed(1);
    const bar = "#".repeat(Math.round((yes / per) * 40));
    console.log(`clauses ${String(m).padStart(2)} | yes ${pct.padStart(5)}%  ${bar}`);
  }
}

function live() {
  const N = 20000;
  let yes = 0, maxMs = 0, totMs = 0;
  for (let i = 0; i < N; i++) {
    const t0 = process.hrtime.bigint();
    const p = S.generatePuzzle((S.hashStr("cal") ^ S.hashStr("#" + i)) >>> 0);
    const t1 = process.hrtime.bigint();
    const ms = Number(t1 - t0) / 1e6;
    totMs += ms; maxMs = Math.max(maxMs, ms);
    if (p.answer) yes++;
  }
  console.log(`\n=== live generatePuzzle() (CLAUSES=${S.CLAUSES}) ===`);
  console.log(`samples ${N} | YES ${(100 * yes / N).toFixed(1)}% | avg ${(totMs / N).toFixed(3)}ms | max ${maxMs.toFixed(1)}ms`);
}

sweep();
live();
