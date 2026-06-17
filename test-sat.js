/* Node test harness for the 3-SAT Daily engine.
   Run: node test-sat.js
   Checks: invariants, solver correctness vs an independent reference,
   YES/NO balance, witness validity, performance, and determinism. */
const S = require("./sat.js");

// Independent reference solver: recursive DPLL-free backtracking over
// variables (no shared code with engine's iterative brute force).
function refSat(clauses, vars) {
  const assign = new Array(vars).fill(null);
  function clauseStatus(cl) {
    let unassigned = false;
    for (const lit of cl) {
      const a = assign[lit.v];
      if (a === null) { unassigned = true; continue; }
      if (lit.neg ? a === false : a === true) return "sat";
    }
    return unassigned ? "open" : "unsat";
  }
  function dfs(v) {
    // prune: any fully-assigned clause that's unsat -> dead
    for (const cl of clauses) if (clauseStatus(cl) === "unsat") return null;
    if (v === vars) return assign.slice();
    for (const val of [false, true]) {
      assign[v] = val;
      const r = dfs(v + 1);
      if (r) return r;
    }
    assign[v] = null;
    return null;
  }
  return dfs(0);
}

function satisfies(clauses, assign) {
  return clauses.every((cl) =>
    cl.some((lit) => (lit.neg ? assign[lit.v] === false : assign[lit.v] === true))
  );
}

let yes = 0, no = 0, maxMs = 0, totMs = 0;
let mismatches = 0, badInvariant = 0, badWitness = 0;
const N = 5000;

for (let i = 0; i < N; i++) {
  const t0 = process.hrtime.bigint();
  const p = S.generatePuzzle((S.hashStr("seed") ^ S.hashStr("#" + i)) >>> 0);
  const t1 = process.hrtime.bigint();
  const ms = Number(t1 - t0) / 1e6;
  maxMs = Math.max(maxMs, ms); totMs += ms;

  // invariants: right counts, distinct clauses, 3 distinct vars each
  if (p.vars !== S.VARS) badInvariant++;
  if (p.clauses.length !== S.CLAUSES) badInvariant++;
  const keys = new Set();
  for (const cl of p.clauses) {
    if (cl.length !== S.K) badInvariant++;
    const vs = new Set(cl.map((l) => l.v));
    if (vs.size !== S.K) badInvariant++;
    keys.add(S.clauseKey(cl));
  }
  if (keys.size !== p.clauses.length) badInvariant++; // all distinct

  // label vs independent reference
  const ref = refSat(p.clauses, p.vars);
  const refAns = !!ref;
  if (refAns !== p.answer) {
    mismatches++;
    if (mismatches <= 5) console.log("MISMATCH seed", i, "engine", p.answer, "ref", refAns);
  }

  if (p.answer) {
    yes++;
    if (!p.assign || !satisfies(p.clauses, p.assign)) badWitness++;
  } else {
    no++;
  }
}

console.log("=== 3-SAT Daily engine tests ===");
console.log(`samples            : ${N}`);
console.log(`config             : ${S.VARS} vars, ${S.CLAUSES} clauses, ${S.K}-SAT`);
console.log(`YES / NO           : ${yes} / ${no}  (${(100 * yes / N).toFixed(1)}% yes)`);
console.log(`avg / max gen time : ${(totMs / N).toFixed(3)} ms / ${maxMs.toFixed(2)} ms`);
console.log(`invariant failures : ${badInvariant}`);
console.log(`bad SAT witnesses  : ${badWitness}`);
console.log(`ref-vs-engine mism.: ${mismatches}`);

// determinism: same day key -> identical puzzles
const a = S.dailyPuzzles("2026-06-15", 3);
const b = S.dailyPuzzles("2026-06-15", 3);
const same = JSON.stringify(a.map((p) => [p.clauses, p.answer])) ===
             JSON.stringify(b.map((p) => [p.clauses, p.answer]));
console.log(`determinism        : ${same ? "OK (identical)" : "FAIL"}`);
console.log("today (3 formulas) :", a.map((p) => `${p.answer ? "SAT" : "UNSAT"}`).join("  "));

const ok = badInvariant === 0 && badWitness === 0 && mismatches === 0 && same;
console.log(ok ? "\nALL CHECKS PASSED ✅" : "\nFAILURES PRESENT ❌");
process.exit(ok ? 0 : 1);
