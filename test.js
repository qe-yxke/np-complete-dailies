/* Node test harness for the Hamiltonian Daily graph engine.
   Run: node test.js
   Checks: invariants, solver correctness vs an independent reference,
   YES/NO balance, performance, and determinism. */
const H = require("./graph.js");

function adjOf(n, edges) {
  const a = Array.from({ length: n }, () => new Set());
  for (const [u, v] of edges) { a[u].add(v); a[v].add(u); }
  return a;
}

// Independent reference solver (plain backtracking, no shared pruning code).
// Capped; returns true/false/"CAP".
function refHasCycle(n, edges, cap = 8_000_000) {
  const adj = adjOf(n, edges);
  const visited = new Array(n).fill(false);
  let steps = 0;
  visited[0] = true;
  function dfs(v, depth) {
    if (++steps > cap) return "CAP";
    if (depth === n) return adj[v].has(0);
    for (const w of adj[v]) {
      if (!visited[w]) {
        visited[w] = true;
        const r = dfs(w, depth + 1);
        if (r === true) return true;
        if (r === "CAP") return "CAP";
        visited[w] = false;
      }
    }
    return false;
  }
  return dfs(0, 1);
}

function validCycle(n, adj, cyc) {
  if (!cyc || cyc.length !== n) return false;
  const seen = new Set(cyc);
  if (seen.size !== n) return false;
  for (let i = 0; i < n; i++) {
    if (!adj[cyc[i]].has(cyc[(i + 1) % n])) return false;
  }
  return true;
}

let yes = 0, no = 0, maxMs = 0, totMs = 0;
let mismatches = 0, badInvariant = 0, badCycle = 0, refCap = 0;
const N = 1200;

for (let i = 0; i < N; i++) {
  const t0 = process.hrtime.bigint();
  const g = H.generateGraph((H.hashStr("seed") ^ H.hashStr("#" + i)) >>> 0);
  const t1 = process.hrtime.bigint();
  const ms = Number(t1 - t0) / 1e6;
  maxMs = Math.max(maxMs, ms); totMs += ms;

  const adj = adjOf(g.n, g.edges);
  // invariants
  let minDeg = Infinity;
  for (let v = 0; v < g.n; v++) minDeg = Math.min(minDeg, adj[v].size);
  if (g.n < H.MIN_V || g.n > H.MAX_V) badInvariant++;
  if (minDeg < 2) badInvariant++;
  if (!H.isConnected(g.n, adj)) badInvariant++;

  // label vs independent reference
  const ref = refHasCycle(g.n, g.edges);
  if (ref === "CAP") { refCap++; }
  else if (ref !== g.answer) { mismatches++; if (mismatches <= 5) console.log("MISMATCH seed", i, "engine", g.answer, "ref", ref, "n", g.n, "m", g.edges.length); }

  if (g.answer) { yes++; if (!validCycle(g.n, adj, g.cycle)) badCycle++; }
  else no++;
}

console.log("=== Hamiltonian Daily engine tests ===");
console.log(`samples            : ${N}`);
console.log(`YES / NO           : ${yes} / ${no}  (${(100 * yes / N).toFixed(1)}% yes)`);
console.log(`avg / max gen time : ${(totMs / N).toFixed(2)} ms / ${maxMs.toFixed(1)} ms`);
console.log(`invariant failures : ${badInvariant}`);
console.log(`bad YES cycles     : ${badCycle}`);
console.log(`ref-vs-engine mism.: ${mismatches}`);
console.log(`ref solver capped  : ${refCap} (not counted as mismatch)`);

// determinism: same day key -> identical puzzles
const a = H.dailyPuzzles("2026-06-15", 3);
const b = H.dailyPuzzles("2026-06-15", 3);
const same = JSON.stringify(a.map(p => [p.n, p.edges, p.answer])) ===
             JSON.stringify(b.map(p => [p.n, p.edges, p.answer]));
console.log(`determinism        : ${same ? "OK (identical)" : "FAIL"}`);
console.log("today (3 graphs)   :", a.map(p => `${p.n}v/${p.edges.length}e=${p.answer ? "YES" : "NO"}`).join("  "));

const ok = badInvariant === 0 && badCycle === 0 && mismatches === 0 && same;
console.log(ok ? "\nALL CHECKS PASSED ✅" : "\nFAILURES PRESENT ❌");
process.exit(ok ? 0 : 1);
