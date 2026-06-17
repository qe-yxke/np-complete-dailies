/* Calibration for the Hamiltonian generator.
   1) Sweep fixed target average degree -> measure YES fraction (find ~50%).
   2) Measure the live generateGraph() YES fraction over many seeds.
   Run: node calibrate.js */
const H = require("./graph.js");

function acceptedGraph(rng, avgDeg) {
  // mimic generateGraph's acceptance, but with a FIXED target avg degree
  let salt = 0;
  while (salt < 400) {
    const h = H.rngHelpers(H.mulberry32((rng() * 4294967296) >>> 0));
    const n = h.int(H.MIN_V, H.MAX_V);
    const edges = H.buildRandomGraph(n, h, avgDeg);
    const adj = H.makeAdj(n, edges);
    let minDeg = Infinity;
    for (let v = 0; v < n; v++) minDeg = Math.min(minDeg, adj[v].size);
    if (minDeg < 2 || !H.isConnected(n, adj)) { salt++; continue; }
    const t = H.classify(n, edges);
    if (t.ham === null) { salt++; continue; }
    return { n, ham: t.ham, m: edges.length };
  }
  return null;
}

function sweep() {
  console.log("=== YES fraction vs fixed target average degree (n in 12-18) ===");
  const seedRng = H.mulberry32(12345);
  const per = 600;
  for (let d = 2.0; d <= 6.01; d += 0.25) {
    let yes = 0, tot = 0, sumN = 0, sumM = 0;
    for (let i = 0; i < per; i++) {
      const g = acceptedGraph(seedRng, d);
      if (!g) continue;
      tot++; if (g.ham) yes++; sumN += g.n; sumM += g.m;
    }
    const pct = (100 * yes / tot).toFixed(1);
    const bar = "#".repeat(Math.round(yes / tot * 40));
    console.log(`avgDeg ${d.toFixed(2)} | yes ${pct.padStart(5)}%  (n~${(sumN/tot).toFixed(1)}, m~${(sumM/tot).toFixed(1)})  ${bar}`);
  }
}

function live(label) {
  let yes = 0;
  const N = 5000;
  let maxMs = 0, totMs = 0;
  for (let i = 0; i < N; i++) {
    const t0 = process.hrtime.bigint();
    const g = H.generateGraph((H.hashStr("cal") ^ H.hashStr("#" + i)) >>> 0);
    const t1 = process.hrtime.bigint();
    const ms = Number(t1 - t0) / 1e6;
    totMs += ms; maxMs = Math.max(maxMs, ms);
    if (g.answer) yes++;
  }
  console.log(`\n=== live generateGraph() ${label} ===`);
  console.log(`samples ${N} | YES ${(100*yes/N).toFixed(1)}% | avg ${(totMs/N).toFixed(2)}ms | max ${maxMs.toFixed(1)}ms`);
}

sweep();
live("(current settings)");
