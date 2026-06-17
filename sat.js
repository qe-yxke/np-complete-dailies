/* ============================================================
   3-SAT Daily — pure engine (no DOM).
   A random 3-CNF formula over VARS boolean variables with CLAUSES
   distinct clauses, each an OR of 3 literals on 3 distinct variables
   (each negated with probability 1/2). Question: is the formula
   satisfiable? Decided exactly by brute force over all 2^VARS
   assignments (cheap for VARS<=5), with a witnessing satisfying
   assignment recovered for the reveal.

   CLAUSES is calibrated so YES/NO split ~50/50 — random 3-SAT is a
   coin flip near the satisfiability threshold (~4.27 clauses/var).
   See calibrate-sat.js.
   ============================================================ */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.SatGraph = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const VARS = 8;       // variables A..H (2^8 = 256 assignments — not hand-enumerable)
  const K = 3;          // literals per clause (3-SAT)
  const CLAUSES = 39;   // calibrated for ~50/50 (see calibrate-sat.js)

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashStr(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  // A literal is { v: variable index, neg: boolean }.
  // A clause is an array of K literals over K distinct variables.
  function randClause(rng, vars) {
    const pool = [];
    for (let i = 0; i < vars; i++) pool.push(i);
    const lits = [];
    for (let k = 0; k < K; k++) {
      const j = Math.floor(rng() * pool.length);
      lits.push({ v: pool[j], neg: rng() < 0.5 });
      pool.splice(j, 1);
    }
    lits.sort((a, b) => a.v - b.v);
    return lits;
  }
  function clauseKey(cl) {
    return cl.map((l) => l.v * 2 + (l.neg ? 1 : 0)).join(",");
  }

  // Build `count` DISTINCT clauses (no duplicate clause shown twice).
  function buildClauses(rng, vars, count) {
    const clauses = [];
    const seen = new Set();
    let guard = 0;
    while (clauses.length < count && guard < count * 200) {
      guard++;
      const cl = randClause(rng, vars);
      const key = clauseKey(cl);
      if (seen.has(key)) continue;
      seen.add(key);
      clauses.push(cl);
    }
    return clauses;
  }

  // Exact decision: brute force over all 2^vars assignments. Returns the
  // first satisfying assignment (as a boolean[] indexed by variable) when SAT.
  function solve(clauses, vars) {
    const total = 1 << vars;
    for (let a = 0; a < total; a++) {
      let ok = true;
      for (let c = 0; c < clauses.length; c++) {
        const cl = clauses[c];
        let sat = false;
        for (let k = 0; k < cl.length; k++) {
          const lit = cl[k];
          const val = (a >> lit.v) & 1; // 1 => variable is true
          if (lit.neg ? val === 0 : val === 1) { sat = true; break; }
        }
        if (!sat) { ok = false; break; }
      }
      if (ok) {
        const assign = [];
        for (let v = 0; v < vars; v++) assign.push(((a >> v) & 1) === 1);
        return { answer: true, assign };
      }
    }
    return { answer: false, assign: null };
  }

  // Deterministic puzzle from a seed.
  function generatePuzzle(seed) {
    const rng = mulberry32(seed >>> 0);
    const clauses = buildClauses(rng, VARS, CLAUSES);
    const res = solve(clauses, VARS);
    return { vars: VARS, clauses, answer: res.answer, assign: res.assign };
  }

  function dailyPuzzles(key, count) {
    const base = hashStr("sat-daily|" + key);
    const out = [];
    for (let i = 0; i < count; i++) {
      out.push(generatePuzzle((base ^ hashStr("#" + i)) >>> 0));
    }
    return out;
  }

  return {
    VARS, K, CLAUSES, mulberry32, hashStr,
    randClause, clauseKey, buildClauses, solve, generatePuzzle, dailyPuzzles,
  };
});
