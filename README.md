# NP-Complete Dailies

A daily dose of hard problems. Three browser puzzles — **Hamiltonian**,
**Partition**, and **3-SAT** — each serving three deterministic instances a day.
For every puzzle you make a yes/no call, then the truth (and a witness) is
revealed. Wordle-style: same puzzles for everyone each day, shareable results,
local streaks.

It's a **zero-dependency static site**. All puzzle generation, solving, and
rendering happen client-side in vanilla JS; there is no backend and no build
step.

## Layout

```
index.html          Hub: today's progress per game + midnight countdown
hamiltonian.html    ┐
partition.html      ├ Game pages (markup only; logic is in the JS below)
sat.html            ┘
404.html            Styled not-found page (served by Vercel on any miss)

styles.css          All styling (CSS custom properties, dark theme)
config.js           Optional share-link base URL override (empty by default)

daily.js            Shared daily-game framework: 3-puzzle flow, localStorage
                    persistence, streaks, midnight rollover, Free Play, sharing
graph.js            Hamiltonian engine: random graph + authoritative verifier
partition.js        Partition engine: subset-sum DP + witness recovery
sat.js              3-SAT engine: brute-force solver + witness recovery
ham-game.js         ┐
part-game.js        ├ Per-game config + DOM rendering, wired into daily.js
sat-game.js         ┘

test.js             Node test harness for the Hamiltonian engine
test-sat.js         Node test harness for the 3-SAT engine
calibrate.js        Tunes graph density toward a ~50/50 YES/NO split
calibrate-sat.js    Tunes clause count toward a ~50/50 SAT/UNSAT split

serve.py / host.bat Local dev server (no-cache static serving)
vercel.json         Production headers (security + caching) for Vercel
```

### How the daily puzzles work

Each game derives a deterministic seed from the local date (`hashStr` over
`"<game>-daily|<YYYY-MM-DD>"`), so everyone sees the same three instances and
the set rolls over at local midnight. Generated puzzles are cached in
`localStorage` (keyed by a `cacheVersion`); bump that version in the game config
to force regeneration after an engine change.

Every instance carries its own **authoritative answer plus a witness**:
- **Hamiltonian** — graphs are built randomly near the Hamiltonicity threshold
  and labelled by an exact pruned backtracking solver (`classify`), which also
  returns the cycle to highlight on reveal.
- **Partition** — an exact subset-sum DP decides the split and recovers one
  witnessing subset.
- **3-SAT** — brute force over all `2^vars` assignments decides satisfiability
  and recovers a satisfying assignment.

The test harnesses cross-check each engine against an **independent reference
solver**, verify invariants and witnesses, and confirm determinism.

## Develop

Requirements: **Node ≥ 18** for the tests; **Python 3** for the dev server
(any static server works).

```bash
# Serve locally with no-cache headers (edits show on refresh)
npm run dev            # → http://localhost:8000   (python serve.py 8000)

# Run the engine test harnesses
npm test               # both
npm run test:ham
npm run test:sat

# Re-tune the YES/NO balance after an engine change
npm run calibrate      # Hamiltonian density sweep
npm run calibrate:sat  # 3-SAT clause-count sweep
```

The tests are pure Node with no dependencies, so `npm test` runs without an
`npm install`.

## Deploy (Vercel)

The site is plain static files, so deployment is "upload the folder."

1. Push this repo to GitHub/GitLab and **import it into Vercel**, or run the CLI:
   ```bash
   npm i -g vercel
   vercel          # preview
   vercel --prod   # production
   ```
2. No framework, build command, or output directory is needed — Vercel serves
   the root as static files. `vercel.json` applies:
   - **Security headers** on every response: a strict `Content-Security-Policy`
     (`'self'` only — the app loads no third-party scripts, styles, or fonts),
     `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, and a
     locked-down `Permissions-Policy`.
   - **Caching**: HTML/JS/CSS/SVG use `max-age=0, must-revalidate` so a deploy
     propagates immediately (filenames aren't content-hashed).
3. `.vercelignore` keeps the dev/test tooling (`test*.js`, `calibrate*.js`,
   `serve.py`, CI config) out of the deployed bundle.

Share links ("Copy Results") build from the page's own URL, so they
automatically point at whatever domain Vercel serves — no configuration needed.
Set `window.NPC_BASE_URL` in `config.js` only if you serve the app under a
different public origin than browsers reach it by (e.g. behind a reverse proxy).

### Recommended follow-up

Add a 1200×630 PNG social image and reference it via `og:image` /
`twitter:image` (switch the cards to `summary_large_image`) for richer link
previews. The current cards use `summary` and fall back to the favicon.

## CI

`.github/workflows/ci.yml` runs `npm test` on Node 18/20/22 for every push to
`main` and every pull request.
