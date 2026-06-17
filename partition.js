/* ============================================================
   Partition Daily — pure engine (no DOM).
   8 random integers in [1,100] whose total is even. Question: can the
   multiset be split into two subsets with equal sum (the classic PARTITION
   problem)? Decided exactly with a subset-sum DP, with one witnessing
   subset recovered for the reveal.
   ============================================================ */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PartGraph = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const COUNT = 8;
  const MINV = 1;
  const MAXV = 100;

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
  const intIn = (rng, lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));

  // Exact subset-sum: is there a subset summing to total/2? Returns the
  // witnessing subset (vertex indices) when yes.
  function solve(nums) {
    const sum = nums.reduce((a, b) => a + b, 0);
    const target = sum / 2;
    const n = nums.length;
    // can[i][s] = some subset of the first i items sums to s
    const can = Array.from({ length: n + 1 }, () => new Uint8Array(target + 1));
    can[0][0] = 1;
    for (let i = 1; i <= n; i++) {
      const v = nums[i - 1];
      const prev = can[i - 1], cur = can[i];
      for (let s = 0; s <= target; s++) {
        if (prev[s]) { cur[s] = 1; if (s + v <= target) cur[s + v] = 1; }
      }
    }
    if (!can[n][target]) return { answer: false, subset: null, sum, target };
    const subset = [];
    let s = target;
    for (let i = n; i >= 1; i--) {
      const v = nums[i - 1];
      if (s >= v && can[i - 1][s - v]) { subset.push(i - 1); s -= v; }
    }
    return { answer: true, subset: subset.reverse(), sum, target };
  }

  // Deterministic puzzle from a seed.
  function generatePuzzle(seed) {
    const rng = mulberry32(seed >>> 0);
    let nums, sum;
    do {
      nums = Array.from({ length: COUNT }, () => intIn(rng, MINV, MAXV));
      sum = nums.reduce((a, b) => a + b, 0);
    } while (sum % 2 !== 0); // enforce an even total so a split is conceivable
    const res = solve(nums);
    return { nums, sum: res.sum, target: res.target, answer: res.answer, subset: res.subset };
  }

  function dailyPuzzles(key, count) {
    const base = hashStr("partition-daily|" + key);
    const out = [];
    for (let i = 0; i < count; i++) {
      out.push(generatePuzzle((base ^ hashStr("#" + i)) >>> 0));
    }
    return out;
  }

  return { COUNT, MINV, MAXV, hashStr, solve, generatePuzzle, dailyPuzzles };
});
