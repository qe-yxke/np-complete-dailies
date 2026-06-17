/* 3-SAT Daily — config for the shared daily framework.
   Includes an interactive panel: toggle each variable T/F and the clauses
   light up green/red live, so you can hunt for a satisfying assignment. */
(() => {
  "use strict";
  const S = window.SatGraph;
  const NAMES = "ABCDEFGH";

  // Remember each puzzle's current toggle state across re-renders (nav/reveal).
  // WeakMap so free-play puzzles can be garbage-collected.
  const userAssign = new WeakMap();

  const litTrue = (lit, a) => (lit.neg ? a[lit.v] === false : a[lit.v] === true);
  const clauseSat = (cl, a) => cl.some((lit) => litTrue(lit, a));

  function render(stage, p, ctx) {
    stage.innerHTML = "";

    let assign = userAssign.get(p);
    if (!assign) { assign = new Array(p.vars).fill(true); userAssign.set(p, assign); }
    // On reveal of a satisfiable formula, snap the panel to a real witness.
    if (ctx.revealed && p.answer && p.assign) {
      assign = p.assign.slice();
      userAssign.set(p, assign);
    }

    // ---- variable toggle panel ----
    const panel = document.createElement("div");
    panel.className = "sat-vars";
    for (let v = 0; v < p.vars; v++) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "var-toggle";
      b.disabled = !!ctx.revealed;
      const paint = () => {
        b.innerHTML = `${NAMES[v]} <small>=</small> ${assign[v] ? "T" : "F"}`;
        b.classList.toggle("on", assign[v]);
        b.classList.toggle("off", !assign[v]);
      };
      paint();
      b.addEventListener("click", () => { assign[v] = !assign[v]; paint(); update(); });
      panel.appendChild(b);
    }
    stage.appendChild(panel);

    // ---- clause grid ----
    const wrap = document.createElement("div");
    wrap.className = "sat-formula";
    const clauseEls = p.clauses.map((cl) => {
      const pill = document.createElement("div");
      pill.className = "clause";

      const mark = document.createElement("span");
      mark.className = "clause-mark";
      pill.appendChild(mark);

      const body = document.createElement("span");
      body.className = "clause-body";
      const lp = document.createElement("span");
      lp.className = "paren"; lp.textContent = "("; body.appendChild(lp);
      const litEls = [];
      cl.forEach((lit, k) => {
        const span = document.createElement("span");
        span.className = "lit";
        span.textContent = (lit.neg ? "¬" : "") + NAMES[lit.v];
        body.appendChild(span);
        litEls.push({ span, lit });
        if (k < cl.length - 1) {
          const or = document.createElement("span");
          or.className = "op"; or.textContent = "∨"; body.appendChild(or);
        }
      });
      const rp = document.createElement("span");
      rp.className = "paren"; rp.textContent = ")"; body.appendChild(rp);
      pill.appendChild(body);

      wrap.appendChild(pill);
      return { pill, mark, litEls, cl };
    });
    stage.appendChild(wrap);

    // ---- live status ----
    const status = document.createElement("div");
    status.className = "sat-status";
    stage.appendChild(status);

    function update() {
      let satCount = 0;
      clauseEls.forEach(({ pill, mark, litEls, cl }) => {
        const ok = clauseSat(cl, assign);
        if (ok) satCount++;
        pill.classList.toggle("sat", ok);
        pill.classList.toggle("unsat", !ok);
        mark.textContent = ok ? "✓" : "✗";
        litEls.forEach(({ span, lit }) => span.classList.toggle("lit-true", litTrue(lit, assign)));
      });
      const all = satCount === p.clauses.length;
      const asgTxt = assign.map((b, v) => `${NAMES[v]}=${b ? "T" : "F"}`).join(" ");
      if (ctx.revealed) {
        status.className = "sat-status " + (p.answer ? "good" : "bad");
        status.innerHTML = p.answer
          ? `✓ Satisfiable — <b>${asgTxt}</b> makes all ${p.clauses.length} clauses true.`
          : `✗ Unsatisfiable — no assignment satisfies all ${p.clauses.length} clauses at once.`;
      } else {
        status.className = "sat-status " + (all ? "good" : "");
        status.innerHTML = all
          ? `✓ <b>All ${p.clauses.length} clauses satisfied!</b> You found a satisfying assignment.`
          : `<b>${satCount} / ${p.clauses.length}</b> clauses satisfied — toggle the variables to chase all of them.`;
      }
    }
    update();
  }

  function why(p) {
    if (p.answer) return "A satisfying assignment exists (shown above), so the formula is satisfiable.";
    return "No true/false assignment of the variables makes every clause true simultaneously.";
  }

  window.createDaily({
    gameId: "sat",
    shareName: "3-SAT Daily",
    page: "sat.html",
    cacheVersion: 1,
    prompt: "Is this 3-CNF formula satisfiable?",
    yesLabel: "Yes — satisfiable",
    noLabel: "No — unsatisfiable",
    truthYes: "The formula IS satisfiable.",
    truthNo: "The formula is UNSATISFIABLE.",
    generate: (key) => S.dailyPuzzles(key, window.NPCDaily.PUZZLES_PER_DAY),
    generateOne: (seed) => S.generatePuzzle(seed),
    render,
    stats: (p) => `${p.vars} variables · ${p.clauses.length} clauses`,
    why,
  });
})();
