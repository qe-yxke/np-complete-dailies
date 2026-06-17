/* ============================================================
   Shared daily-game framework for NP-Complete Dailies.

   Owns everything common to the games: the daily 3-puzzle flow
   (deterministic, cached in localStorage, persisted guesses, results,
   streak, local-midnight rollover) AND an unlimited Free Play mode.

   Config shape:
   {
     gameId, shareName, cacheVersion,
     prompt, yesLabel, noLabel, truthYes, truthNo,
     generate(dateKey) -> [puzzle, puzzle, puzzle]   // each puzzle has .answer:bool
     generateOne(seed) -> puzzle                       // for Free Play
     render(stageEl, puzzle, ctx)                      // ctx = { revealed }
     stats(puzzle) -> string
     why(puzzle) -> string
   }
   ============================================================ */
(function () {
  "use strict";

  const PUZZLES_PER_DAY = 3;
  const ADVANCE_MS = 2200;

  function loadJSON(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }
  function saveJSON(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } }
  function dayKey(d) {
    d = d || new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }
  function randomSeed() {
    if (window.crypto && window.crypto.getRandomValues) {
      return window.crypto.getRandomValues(new Uint32Array(1))[0] >>> 0;
    }
    return (Math.random() * 4294967296) >>> 0;
  }

  function stateKey(gameId, key) { return `npc:${gameId}:state:${key}`; }
  function streakKey(gameId) { return `npc:${gameId}:streak`; }

  // Expose helpers so the hub page can read per-game progress.
  window.NPCDaily = { dayKey, loadJSON, PUZZLES_PER_DAY, stateKey, streakKey };

  window.createDaily = function createDaily(cfg) {
    const cacheKeyFor = (k) => `npc:${cfg.gameId}:puzzles:${k}`;
    const VER = cfg.cacheVersion || 1;

    const dom = {
      stage: document.getElementById("stage"),
      nav: document.getElementById("puzzleNav"),
      puzzleLabel: document.getElementById("puzzleLabel"),
      statsLine: document.getElementById("statsLine"),
      prompt: document.getElementById("prompt"),
      guessYes: document.getElementById("guessYes"),
      guessNo: document.getElementById("guessNo"),
      verdict: document.getElementById("verdict"),
      post: document.getElementById("post"),
      prevBtn: document.getElementById("prevBtn"),
      nextBtn: document.getElementById("nextBtn"),
      freePost: document.getElementById("freePost"),
      newBtn: document.getElementById("newBtn"),
      results: document.getElementById("results"),
      resultsGrid: document.getElementById("resultsGrid"),
      copyBtn: document.getElementById("copyBtn"),
      copyFeedback: document.getElementById("copyFeedback"),
      countdown: document.getElementById("countdown"),
      streakInfo: document.getElementById("streakInfo"),
      freeBtn: document.getElementById("freeBtn"),
      helpBtn: document.getElementById("helpBtn"),
      helpModal: document.getElementById("helpModal"),
      helpClose: document.getElementById("helpClose"),
    };

    let DAY = dayKey();
    let puzzles = getPuzzles(DAY);
    let state = getState(DAY);
    let current = firstUnanswered();

    let mode = "daily"; // "daily" | "free"
    const free = { puzzle: null, guess: null, played: 0, correct: 0 };

    function getPuzzles(key) {
      const c = loadJSON(cacheKeyFor(key));
      if (c && c.version === VER && Array.isArray(c.puzzles) && c.puzzles.length === PUZZLES_PER_DAY) {
        return c.puzzles;
      }
      const p = cfg.generate(key);
      saveJSON(cacheKeyFor(key), { version: VER, generatedAt: new Date().toISOString(), puzzles: p });
      return p;
    }
    function getState(key) {
      const s = loadJSON(stateKey(cfg.gameId, key));
      if (s && Array.isArray(s.guesses) && s.guesses.length === PUZZLES_PER_DAY) return s;
      return { guesses: [null, null, null] };
    }
    function saveState() { saveJSON(stateKey(cfg.gameId, DAY), state); }
    function firstUnanswered() {
      for (let i = 0; i < PUZZLES_PER_DAY; i++) if (!state.guesses[i]) return i;
      return 0;
    }
    function allAnswered() { return state.guesses.every((g) => g); }

    /* ---------- generic verdict painting ---------- */
    function paintVerdict(p, g) {
      dom.verdict.hidden = false;
      dom.verdict.className = "verdict " + (g.correct ? "right" : "wrong");
      const truth = p.answer ? cfg.truthYes : cfg.truthNo;
      const why = cfg.why ? cfg.why(p) : "";
      dom.verdict.innerHTML =
        `${g.correct ? "✅ Correct!" : "❌ Not quite."} ${truth}` +
        (why ? `<span class="why">${why}</span>` : "");
    }

    /* ---------- render dispatch ---------- */
    function show() { mode === "free" ? renderFree() : renderDaily(current); }

    function renderDaily(idx) {
      const g = state.guesses[idx];
      const p = puzzles[idx];
      dom.guessYes.className = "guess-btn yes";
      dom.guessNo.className = "guess-btn no";
      dom.guessYes.disabled = !!g;
      dom.guessNo.disabled = !!g;
      dom.prompt.textContent = cfg.prompt;
      dom.guessYes.textContent = cfg.yesLabel;
      dom.guessNo.textContent = cfg.noLabel;

      cfg.render(dom.stage, p, { revealed: !!g });
      dom.puzzleLabel.textContent = `Puzzle ${idx + 1} of ${PUZZLES_PER_DAY}`;
      dom.statsLine.textContent = cfg.stats ? cfg.stats(p) : "";

      dom.nav.hidden = false;
      dom.freePost.hidden = true;
      if (!g) {
        dom.verdict.hidden = true;
        dom.post.hidden = true;
      } else {
        if (g.pick) dom.guessYes.classList.add("picked"); else dom.guessNo.classList.add("picked");
        paintVerdict(p, g);
        dom.post.hidden = false;
      }
      dom.prevBtn.disabled = idx === 0;
      dom.nextBtn.disabled = idx === PUZZLES_PER_DAY - 1;
      renderNav();
      renderResults();
      renderStreak();
      updateCountdownLabel();
    }

    function renderFree() {
      if (!free.puzzle) free.puzzle = cfg.generateOne(randomSeed());
      const p = free.puzzle;
      const g = free.guess;
      dom.guessYes.className = "guess-btn yes";
      dom.guessNo.className = "guess-btn no";
      dom.guessYes.disabled = !!g;
      dom.guessNo.disabled = !!g;
      dom.prompt.textContent = cfg.prompt;
      dom.guessYes.textContent = cfg.yesLabel;
      dom.guessNo.textContent = cfg.noLabel;

      cfg.render(dom.stage, p, { revealed: !!g });
      dom.puzzleLabel.textContent = "Free play";
      dom.statsLine.textContent = cfg.stats ? cfg.stats(p) : "";

      dom.nav.hidden = true;
      dom.post.hidden = true;
      dom.results.hidden = true;
      if (!g) {
        dom.verdict.hidden = true;
        dom.freePost.hidden = true;
      } else {
        if (g.pick) dom.guessYes.classList.add("picked"); else dom.guessNo.classList.add("picked");
        paintVerdict(p, g);
        dom.freePost.hidden = false;
      }
      dom.streakInfo.textContent = free.played
        ? `Free play · ${free.correct}/${free.played} correct`
        : "Free play · unlimited puzzles";
      dom.countdown.textContent = "🎲 Free play mode";
    }

    function renderNav() {
      dom.nav.innerHTML = "";
      for (let i = 0; i < PUZZLES_PER_DAY; i++) {
        const d = document.createElement("button");
        d.type = "button";
        d.className = "dot";
        d.textContent = String(i + 1);
        if (i === current) d.classList.add("active");
        const g = state.guesses[i];
        if (g) d.classList.add(g.correct ? "correct" : "wrong");
        d.addEventListener("click", () => { current = i; renderDaily(current); });
        dom.nav.appendChild(d);
      }
    }

    function renderResults() {
      if (mode === "free" || !allAnswered()) { dom.results.hidden = true; return; }
      dom.results.hidden = false;
      dom.resultsGrid.innerHTML = "";
      state.guesses.forEach((g, i) => {
        const cell = document.createElement("div");
        cell.className = "result-cell";
        cell.innerHTML = `${g.correct ? "🟩" : "🟥"}<small>Puzzle ${i + 1}</small>`;
        dom.resultsGrid.appendChild(cell);
      });
    }

    /* ---------- guesses ---------- */
    function dailyGuess(pick) {
      if (state.guesses[current]) return;
      const correct = pick === puzzles[current].answer;
      state.guesses[current] = { pick, correct };
      saveState();
      if (allAnswered()) updateStreak();
      renderDaily(current);
      if (!allAnswered()) {
        const next = firstUnanswered();
        setTimeout(() => { current = next; renderDaily(current); }, ADVANCE_MS);
      }
    }
    function freeGuess(pick) {
      if (free.guess) return;
      const correct = pick === free.puzzle.answer;
      free.guess = { pick, correct };
      free.played += 1;
      if (correct) free.correct += 1;
      renderFree();
    }
    function guess(pick) { mode === "free" ? freeGuess(pick) : dailyGuess(pick); }

    function newFreePuzzle() {
      free.puzzle = cfg.generateOne(randomSeed());
      free.guess = null;
      renderFree();
    }

    function toggleMode() {
      mode = mode === "free" ? "daily" : "free";
      dom.freeBtn.textContent = mode === "free" ? "← Back to daily" : "🎲 Free play";
      dom.copyFeedback.textContent = "";
      if (mode === "free" && !free.puzzle) free.puzzle = cfg.generateOne(randomSeed());
      show();
    }

    /* ---------- streak ---------- */
    function updateStreak() {
      const score = state.guesses.filter((g) => g.correct).length;
      const sk = streakKey(cfg.gameId);
      const s = loadJSON(sk) || { lastDay: null, streak: 0, played: 0, totalCorrect: 0 };
      if (s.lastDay === DAY) { renderStreak(s); return; }
      const y = new Date(); y.setDate(y.getDate() - 1);
      s.streak = s.lastDay === dayKey(y) ? s.streak + 1 : 1;
      s.lastDay = DAY;
      s.played += 1;
      s.totalCorrect += score;
      saveJSON(sk, s);
      renderStreak(s);
    }
    function renderStreak(s) {
      if (mode === "free") return;
      s = s || loadJSON(streakKey(cfg.gameId));
      dom.streakInfo.textContent = (s && s.played) ? `🔥 ${s.streak}-day streak` : "";
    }

    /* ---------- copy results (daily only) ---------- */
    function shareUrl() {
      // base URL is injected at serve time (config.js); fall back to the
      // current page's own location when opened directly.
      let base = (window.NPC_BASE_URL || "").trim();
      if (!base) {
        const u = new URL(window.location.href);
        base = u.origin + u.pathname.replace(/[^/]*$/, "");
      }
      if (!base.endsWith("/")) base += "/";
      return base + (cfg.page || "");
    }
    function shareText() {
      const score = state.guesses.filter((g) => g.correct).length;
      const squares = state.guesses.map((g) => (g.correct ? "🟩" : "🟥")).join("");
      return `${cfg.shareName} — ${DAY}\n${squares}  ${score}/${PUZZLES_PER_DAY}\nPlay: ${shareUrl()}`;
    }
    async function copyResults() {
      const text = shareText();
      let ok = false;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(text); ok = true;
        }
      } catch { /* fall through */ }
      if (!ok) {
        const ta = document.createElement("textarea");
        ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select();
        try { ok = document.execCommand("copy"); } catch { ok = false; }
        document.body.removeChild(ta);
      }
      dom.copyFeedback.textContent = ok ? "Copied to clipboard!" : "Copy failed — select and copy manually.";
      setTimeout(() => { dom.copyFeedback.textContent = ""; }, 2500);
    }

    /* ---------- countdown + rollover ---------- */
    function updateCountdownLabel() {
      if (mode === "free") return;
      const now = new Date();
      const mid = new Date(now); mid.setHours(24, 0, 0, 0);
      let ms = mid - now;
      const hh = String(Math.floor(ms / 3.6e6)).padStart(2, "0"); ms %= 3.6e6;
      const mm = String(Math.floor(ms / 6e4)).padStart(2, "0"); ms %= 6e4;
      const ss = String(Math.floor(ms / 1000)).padStart(2, "0");
      dom.countdown.textContent = `Next puzzles in ${hh}:${mm}:${ss}`;
    }
    function tick() {
      const now = new Date();
      if (dayKey(now) !== DAY) {
        DAY = dayKey(now);
        puzzles = getPuzzles(DAY);
        state = getState(DAY);
        current = firstUnanswered();
        dom.copyFeedback.textContent = "";
        if (mode === "daily") renderDaily(current);
      }
      updateCountdownLabel();
    }

    /* ---------- wire up ---------- */
    dom.guessYes.addEventListener("click", () => guess(true));
    dom.guessNo.addEventListener("click", () => guess(false));
    dom.prevBtn.addEventListener("click", () => { if (current > 0) { current--; renderDaily(current); } });
    dom.nextBtn.addEventListener("click", () => { if (current < PUZZLES_PER_DAY - 1) { current++; renderDaily(current); } });
    dom.newBtn.addEventListener("click", newFreePuzzle);
    dom.copyBtn.addEventListener("click", copyResults);
    dom.freeBtn.addEventListener("click", toggleMode);
    dom.helpBtn.addEventListener("click", () => { dom.helpModal.hidden = false; });
    dom.helpClose.addEventListener("click", () => { dom.helpModal.hidden = true; });
    dom.helpModal.addEventListener("click", (e) => { if (e.target === dom.helpModal) dom.helpModal.hidden = true; });

    show();
    tick();
    setInterval(tick, 1000);
  };
})();
