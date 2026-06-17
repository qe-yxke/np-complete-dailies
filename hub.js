/* Hub page: show each game's today-progress and a shared midnight countdown. */
(() => {
  "use strict";
  const D = window.NPCDaily;
  const PER_DAY = D.PUZZLES_PER_DAY;
  const today = D.dayKey();

  document.querySelectorAll(".hub-status").forEach((el) => {
    const gameId = el.getAttribute("data-game");
    const state = D.loadJSON(D.stateKey(gameId, today));
    const streak = D.loadJSON(D.streakKey(gameId));
    const streakTxt = streak && streak.played ? ` · 🔥 ${streak.streak}` : "";

    if (!state || !Array.isArray(state.guesses)) {
      el.innerHTML = `<span class="pill todo">Not started</span>${streakTxt}`;
      return;
    }
    const answered = state.guesses.filter(Boolean).length;
    const correct = state.guesses.filter((g) => g && g.correct).length;
    if (answered < PER_DAY) {
      el.innerHTML = `<span class="pill progress">${answered}/${PER_DAY} done</span>${streakTxt}`;
    } else {
      el.innerHTML = `<span class="pill done">✓ ${correct}/${PER_DAY} today</span>${streakTxt}`;
    }
  });

  function tick() {
    const now = new Date();
    const mid = new Date(now); mid.setHours(24, 0, 0, 0);
    let ms = mid - now;
    const hh = String(Math.floor(ms / 3.6e6)).padStart(2, "0"); ms %= 3.6e6;
    const mm = String(Math.floor(ms / 6e4)).padStart(2, "0"); ms %= 6e4;
    const ss = String(Math.floor(ms / 1000)).padStart(2, "0");
    const elc = document.getElementById("hubCountdown");
    if (elc) elc.textContent = `Next puzzles in ${hh}:${mm}:${ss}`;
  }
  tick();
  setInterval(tick, 1000);
})();
