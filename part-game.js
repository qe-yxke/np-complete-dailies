/* Partition Daily — config for the shared daily framework. */
(() => {
  "use strict";
  const P = window.PartGraph;

  function render(stage, p, ctx) {
    stage.innerHTML = "";
    const chips = document.createElement("div");
    chips.className = "chips";
    const inSubset = ctx.revealed && p.answer && p.subset ? new Set(p.subset) : null;
    p.nums.forEach((num, idx) => {
      const chip = document.createElement("div");
      chip.className = "chip";
      if (inSubset) chip.classList.add(inSubset.has(idx) ? "chip-a" : "chip-b");
      chip.textContent = num;
      chips.appendChild(chip);
    });
    stage.appendChild(chips);

    if (ctx.revealed) {
      const f = document.createElement("div");
      f.className = "formula";
      if (p.answer) {
        f.innerHTML = `Total <b>${p.sum}</b> splits as <b>${p.target}</b> + <b>${p.target}</b>` +
          ` &nbsp;<span class="legend"><i class="sw-a"></i> group A &nbsp; <i class="sw-b"></i> group B</span>`;
      } else {
        f.innerHTML = `Total <b>${p.sum}</b>, so each half would need <b>${p.target}</b> — but no subset reaches it.`;
      }
      stage.appendChild(f);
    }
  }

  function why(p) {
    if (p.answer) return `The highlighted groups each sum to ${p.target}.`;
    return `No subset of the eight numbers sums to ${p.target}, so an even split is impossible.`;
  }

  window.createDaily({
    gameId: "partition",
    shareName: "Partition Daily",
    page: "partition.html",
    cacheVersion: 1,
    prompt: "Can these 8 numbers be split into two groups with equal sums?",
    yesLabel: "Yes — an equal split exists",
    noLabel: "No — it's impossible",
    truthYes: "It CAN be partitioned into two equal-sum subsets.",
    truthNo: "It CANNOT be split into two equal-sum subsets.",
    generate: (key) => P.dailyPuzzles(key, window.NPCDaily.PUZZLES_PER_DAY),
    generateOne: (seed) => P.generatePuzzle(seed),
    render,
    stats: (p) => `8 numbers · total ${p.sum}`,
    why,
  });
})();
