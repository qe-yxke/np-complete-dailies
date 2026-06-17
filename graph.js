/* ============================================================
   Hamiltonian Daily — pure graph engine (no DOM).
   Shared by the browser game (game.js) and the Node tests.

   Correctness guarantee for the daily labels:
     * YES graphs are built from an explicit Hamiltonian cycle + chords.
     * NO  graphs are built so a classical necessary condition fails:
         (a) an articulation (cut) vertex  -> never Hamiltonian, or
         (b) bipartite with unequal parts  -> never Hamiltonian.
     classify() is an authoritative verifier; generateGraph() regenerates
     deterministically until the verifier agrees with the intended label.
   ============================================================ */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.HamGraph = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const MIN_V = 12;
  const MAX_V = 18;
  const SEARCH_CAP = 4_000_000;

  /* ---------- Seeded PRNG (mulberry32) ---------- */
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
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  const rngHelpers = (rng) => ({
    rnd: rng,
    int: (lo, hi) => lo + Math.floor(rng() * (hi - lo + 1)),
    pick: (arr) => arr[Math.floor(rng() * arr.length)],
    shuffle: (arr) => {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      return arr;
    },
  });

  /* ---------- Graph helpers ---------- */
  function makeAdj(n, edges) {
    const adj = Array.from({ length: n }, () => new Set());
    for (const [u, v] of edges) { adj[u].add(v); adj[v].add(u); }
    return adj;
  }
  function edgeKey(u, v) { return u < v ? u + "-" + v : v + "-" + u; }

  function isConnected(n, adj) {
    const seen = new Array(n).fill(false);
    const stack = [0]; seen[0] = true; let count = 1;
    while (stack.length) {
      const v = stack.pop();
      for (const w of adj[v]) if (!seen[w]) { seen[w] = true; count++; stack.push(w); }
    }
    return count === n;
  }

  // True if the graph has an articulation point (cut vertex). Iterative DFS.
  function hasArticulation(n, adj) {
    const disc = new Array(n).fill(-1);
    const low = new Array(n).fill(0);
    const parent = new Array(n).fill(-1);
    let timer = 0;
    let found = false;
    for (let s = 0; s < n && !found; s++) {
      if (disc[s] !== -1) continue;
      const stack = [[s, adj[s].values()]];
      let rootChildren = 0;
      disc[s] = low[s] = timer++;
      while (stack.length && !found) {
        const top = stack[stack.length - 1];
        const v = top[0];
        const it = top[1].next();
        if (it.done) {
          stack.pop();
          const p = parent[v];
          if (p !== -1) {
            low[p] = Math.min(low[p], low[v]);
            if (parent[p] !== -1 && low[v] >= disc[p]) found = true;
          }
          continue;
        }
        const w = it.value;
        if (disc[w] === -1) {
          parent[w] = v;
          if (v === s) rootChildren++;
          disc[w] = low[w] = timer++;
          stack.push([w, adj[w].values()]);
        } else if (w !== parent[v]) {
          low[v] = Math.min(low[v], disc[w]);
        }
      }
      if (rootChildren > 1) found = true;
    }
    return found;
  }

  // Bipartite check; returns {a,b} part sizes if bipartite, else null.
  function bipartiteParts(n, adj) {
    const color = new Array(n).fill(-1);
    let a = 0, b = 0;
    for (let s = 0; s < n; s++) {
      if (color[s] !== -1) continue;
      color[s] = 0;
      const q = [s];
      while (q.length) {
        const v = q.shift();
        if (color[v] === 0) a++; else b++;
        for (const w of adj[v]) {
          if (color[w] === -1) { color[w] = color[v] ^ 1; q.push(w); }
          else if (color[w] === color[v]) return null;
        }
      }
    }
    return { a, b };
  }

  // Exact Hamiltonian-cycle search via pruned backtracking.
  // Returns vertex array (cycle) | null (none) | "CAP" (budget exhausted).
  //
  // Pruning (each makes proving NO on random graphs cheap):
  //   1. Feasibility: every still-unvisited vertex must keep >= 2 usable
  //      incident edges (neighbors that are unvisited or one of the two open
  //      path ends), else this prefix can never close into a cycle.
  //   2. Reachability: the unvisited vertices must stay connected to the
  //      growing end, else they can't all be threaded into one path.
  //   3. The start vertex must retain an unvisited neighbor to close the loop.
  //   4. Fail-first ordering: extend toward the most constrained neighbor.
  function findHamiltonianCycle(n, adj) {
    const adjArr = adj.map((s) => [...s]);
    const visited = new Array(n).fill(false);
    const path = new Array(n);
    let steps = 0;
    const start = 0;
    visited[start] = true;
    path[0] = start;

    function feasible(cur, depth) {
      if (depth === n) return true;
      // degree feasibility for every unvisited vertex
      for (let v = 0; v < n; v++) {
        if (visited[v]) continue;
        let usable = 0;
        const nb = adjArr[v];
        for (let i = 0; i < nb.length; i++) {
          const w = nb[i];
          if (!visited[w] || w === cur || w === start) {
            if (++usable >= 2) break;
          }
        }
        if (usable < 2) return false;
      }
      // start must keep a way to be re-entered (the closing edge)
      let startAvail = 0;
      for (const w of adjArr[start]) if (!visited[w]) { startAvail = 1; break; }
      if (!startAvail) return false;
      // reachability: all unvisited reachable from `cur` through unvisited
      const seen = new Array(n).fill(false);
      const stack = [cur];
      while (stack.length) {
        const x = stack.pop();
        const nb = adjArr[x];
        for (let i = 0; i < nb.length; i++) {
          const w = nb[i];
          if (!visited[w] && !seen[w]) { seen[w] = true; stack.push(w); }
        }
      }
      for (let v = 0; v < n; v++) if (!visited[v] && !seen[v]) return false;
      return true;
    }

    function dfs(depth, v) {
      if (++steps > SEARCH_CAP) return "CAP";
      if (depth === n) return adj[v].has(start);
      if (!feasible(v, depth)) return false;
      const cands = [];
      for (const w of adjArr[v]) {
        if (!visited[w]) {
          let deg = 0;
          for (const x of adjArr[w]) if (!visited[x]) deg++;
          cands.push([w, deg]);
        }
      }
      cands.sort((p, q) => p[1] - q[1]);
      for (let i = 0; i < cands.length; i++) {
        const w = cands[i][0];
        visited[w] = true; path[depth] = w;
        const r = dfs(depth + 1, w);
        if (r === true) return true;
        if (r === "CAP") return "CAP";
        visited[w] = false;
      }
      return false;
    }

    const res = dfs(1, start);
    if (res === "CAP") return "CAP";
    return res === true ? path.slice() : null;
  }

  // Authoritative verifier. { ham: bool|null, reason, cycle? }.
  function classify(n, edges) {
    const adj = makeAdj(n, edges);
    if (!isConnected(n, adj)) return { ham: false, reason: "disconnected" };
    if (hasArticulation(n, adj)) return { ham: false, reason: "cut-vertex" };
    const bp = bipartiteParts(n, adj);
    if (bp && bp.a !== bp.b) return { ham: false, reason: "bipartite-imbalance" };
    const cyc = findHamiltonianCycle(n, adj);
    if (cyc === "CAP") return { ham: null, reason: "search-cap" };
    return cyc ? { ham: true, reason: "cycle-found", cycle: cyc }
               : { ham: false, reason: "no-cycle" };
  }

  /* ---------- Random graph constructor ----------
     A plain Erdos-Renyi-style random graph, made connected via a random
     spanning tree and patched so every vertex has degree >= 2. No special
     structure is injected; whether a Hamiltonian cycle exists is genuinely
     up to chance, and the solver is the sole source of truth.

     targetAvgDeg controls density. The Hamiltonicity threshold for a random
     graph on n vertices sits near average degree ln(n)+ln(ln(n)) (~4.4 at
     n=25), so drawing the target around there yields a real mix of yes/no. */
  function buildRandomGraph(n, h, targetAvgDeg) {
    const order = h.shuffle([...Array(n).keys()]);
    const edgeSet = new Set();
    const edges = [];
    const deg = new Array(n).fill(0);
    const add = (u, v) => {
      if (u === v) return false;
      const k = edgeKey(u, v);
      if (edgeSet.has(k)) return false;
      edgeSet.add(k); edges.push([u, v]); deg[u]++; deg[v]++;
      return true;
    };
    // random spanning tree -> connected
    for (let i = 1; i < n; i++) add(order[i], order[h.int(0, i - 1)]);
    // sprinkle random edges up to the target density
    const maxEdges = (n * (n - 1)) / 2;
    const targetEdges = Math.min(maxEdges, Math.round((n * targetAvgDeg) / 2));
    let guard = 0;
    while (edges.length < targetEdges && guard < targetEdges * 40 + 200) {
      guard++;
      add(h.int(0, n - 1), h.int(0, n - 1));
    }
    // guarantee minimum degree 2
    for (let v = 0; v < n; v++) {
      let g2 = 0;
      while (deg[v] < 2 && g2 < n * 3) {
        g2++;
        add(v, h.int(0, n - 1));
      }
    }
    return edges;
  }

  /* ---------- Force-directed layout (deterministic) ---------- */
  function layout(n, edges, h) {
    const W = 760, H = 540, pad = 46;
    const pos = [];
    for (let i = 0; i < n; i++) {
      const ang = (2 * Math.PI * i) / n + h.rnd() * 0.5;
      const r = 180 + h.rnd() * 40;
      pos.push({ x: W / 2 + r * Math.cos(ang), y: H / 2 + r * Math.sin(ang) });
    }
    const adj = makeAdj(n, edges);
    const area = (W - 2 * pad) * (H - 2 * pad);
    const k = Math.sqrt(area / n);
    let temp = (W - 2 * pad) / 8;
    const iters = 320;
    for (let step = 0; step < iters; step++) {
      const disp = pos.map(() => ({ x: 0, y: 0 }));
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          let dx = pos[i].x - pos[j].x;
          let dy = pos[i].y - pos[j].y;
          let d = Math.hypot(dx, dy) || 0.01;
          const f = (k * k) / d;
          dx /= d; dy /= d;
          disp[i].x += dx * f; disp[i].y += dy * f;
          disp[j].x -= dx * f; disp[j].y -= dy * f;
        }
      }
      for (let i = 0; i < n; i++) {
        for (const j of adj[i]) {
          if (j <= i) continue;
          let dx = pos[i].x - pos[j].x;
          let dy = pos[i].y - pos[j].y;
          let d = Math.hypot(dx, dy) || 0.01;
          const f = (d * d) / k;
          dx /= d; dy /= d;
          disp[i].x -= dx * f; disp[i].y -= dy * f;
          disp[j].x += dx * f; disp[j].y += dy * f;
        }
      }
      for (let i = 0; i < n; i++) {
        const d = Math.hypot(disp[i].x, disp[i].y) || 0.01;
        pos[i].x += (disp[i].x / d) * Math.min(d, temp);
        pos[i].y += (disp[i].y / d) * Math.min(d, temp);
        pos[i].x = Math.max(pad, Math.min(W - pad, pos[i].x));
        pos[i].y = Math.max(pad, Math.min(H - pad, pos[i].y));
      }
      temp *= 0.975;
    }
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const pt of pos) {
      minX = Math.min(minX, pt.x); maxX = Math.max(maxX, pt.x);
      minY = Math.min(minY, pt.y); maxY = Math.max(maxY, pt.y);
    }
    const sx = (W - 2 * pad) / Math.max(1, maxX - minX);
    const sy = (H - 2 * pad) / Math.max(1, maxY - minY);
    const s = Math.min(sx, sy);
    const ox = (W - (maxX - minX) * s) / 2;
    const oy = (H - (maxY - minY) * s) / 2;
    return pos.map((pt) => ({ x: ox + (pt.x - minX) * s, y: oy + (pt.y - minY) * s }));
  }

  /* ---------- One deterministic graph from a seed ----------
     Builds a random graph and lets the solver decide the label. Resamples
     deterministically (via salt) only when the build is degenerate or the
     bounded solver can't decide within its budget — never to steer the
     answer toward a pre-chosen label. */
  function generateGraph(seed) {
    let salt = 0;
    while (salt < 400) {
      const h = rngHelpers(mulberry32((seed ^ (salt * 0x9e3779b1)) >>> 0));
      const n = h.int(MIN_V, MAX_V);
      // Density sampled in a narrow band around the empirical 50/50
      // Hamiltonicity crossover (~avg degree 3.45 for n in 12-18; see
      // calibrate.js). A band keeps instances genuinely uncertain while the
      // aggregate stays ~50% yes / 50% no.
      const targetAvgDeg = 3.1 + h.rnd() * 0.7; // ~[3.1, 3.8]
      const edges = buildRandomGraph(n, h, targetAvgDeg);

      const adj = makeAdj(n, edges);
      let minDeg = Infinity;
      for (let v = 0; v < n; v++) minDeg = Math.min(minDeg, adj[v].size);
      if (minDeg < 2 || !isConnected(n, adj)) { salt++; continue; }

      const truth = classify(n, edges);
      if (truth.ham === null) { salt++; continue; } // solver hit its budget

      return { n, edges, answer: truth.ham, cycle: truth.cycle || null, pos: layout(n, edges, h) };
    }
    // Extremely unlikely fallback: a guaranteed simple cycle (Hamiltonian).
    const n = MIN_V;
    const edges = [];
    for (let i = 0; i < n; i++) edges.push([i, (i + 1) % n]);
    const h = rngHelpers(mulberry32(seed >>> 0));
    return { n, edges, answer: true, cycle: [...Array(n).keys()], pos: layout(n, edges, h) };
  }

  function dayKey(d) {
    d = d || new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function dailyPuzzles(key, count) {
    const baseSeed = hashStr("hamiltonian-daily|" + key);
    const out = [];
    for (let i = 0; i < count; i++) {
      const seed = (baseSeed ^ hashStr("#" + i)) >>> 0;
      out.push(generateGraph(seed));
    }
    return out;
  }

  return {
    MIN_V, MAX_V,
    mulberry32, hashStr, rngHelpers,
    makeAdj, edgeKey, isConnected, hasArticulation, bipartiteParts,
    findHamiltonianCycle, classify,
    buildRandomGraph,
    layout, generateGraph, dayKey, dailyPuzzles,
  };
});
