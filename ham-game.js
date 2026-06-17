/* Hamiltonian Daily — config for the shared daily framework. */
(() => {
  "use strict";
  const G = window.HamGraph;
  const SVGNS = "http://www.w3.org/2000/svg";
  function svgEl(name, attrs) {
    const e = document.createElementNS(SVGNS, name);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    return e;
  }

  function render(stage, p, ctx) {
    const showCycle = ctx.revealed && p.answer && p.cycle;
    const svg = svgEl("svg", {
      viewBox: "0 0 760 540",
      preserveAspectRatio: "xMidYMid meet",
      class: "graph-svg",
    });

    const cycleEdges = new Set();
    if (showCycle) {
      for (let i = 0; i < p.cycle.length; i++) {
        cycleEdges.add(G.edgeKey(p.cycle[i], p.cycle[(i + 1) % p.cycle.length]));
      }
    }
    for (const [u, v] of p.edges) {
      const onCycle = cycleEdges.has(G.edgeKey(u, v));
      svg.appendChild(svgEl("line", {
        x1: p.pos[u].x, y1: p.pos[u].y, x2: p.pos[v].x, y2: p.pos[v].y,
        class: "edge" + (onCycle ? " cycle" : ""),
      }));
    }
    const cycleSet = showCycle ? new Set(p.cycle) : new Set();
    for (let i = 0; i < p.n; i++) {
      svg.appendChild(svgEl("circle", {
        cx: p.pos[i].x, cy: p.pos[i].y, r: 13,
        class: "vertex" + (cycleSet.has(i) ? " cycle" : ""),
      }));
      const t = svgEl("text", { x: p.pos[i].x, y: p.pos[i].y, class: "vlabel" });
      t.textContent = String(i + 1);
      svg.appendChild(t);
    }
    stage.innerHTML = "";
    stage.appendChild(svg);
  }

  function why(p) {
    if (p.answer) return "A full cycle is highlighted in gold.";
    const adj = G.makeAdj(p.n, p.edges);
    if (G.hasArticulation(p.n, adj)) {
      return "There's a cut vertex — removing it splits the graph, so no single loop can cover everything.";
    }
    const bp = G.bipartiteParts(p.n, adj);
    if (bp && bp.a !== bp.b) {
      return `It's bipartite with unequal sides (${bp.a} vs ${bp.b}); a cycle must alternate sides, which needs equal sizes.`;
    }
    return "No loop visits every vertex exactly once — the solver exhausted all possibilities.";
  }

  window.createDaily({
    gameId: "hamiltonian",
    shareName: "Hamiltonian Daily",
    page: "hamiltonian.html",
    cacheVersion: 5,
    prompt: "Does this graph have a Hamiltonian cycle?",
    yesLabel: "Yes — it has one",
    noLabel: "No — it doesn't",
    truthYes: "It HAS a Hamiltonian cycle.",
    truthNo: "It has NO Hamiltonian cycle.",
    generate: (key) => G.dailyPuzzles(key, window.NPCDaily.PUZZLES_PER_DAY),
    generateOne: (seed) => G.generateGraph(seed),
    render,
    stats: (p) => `${p.n} vertices · ${p.edges.length} edges`,
    why,
  });
})();
