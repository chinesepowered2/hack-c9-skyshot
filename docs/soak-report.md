# Booth soak report

Generated: 2026-12-16T06:59:18.389Z (UTC) by tools/soak/soak.mjs. Real measured numbers only.

Command: node tools/soak/soak.mjs --runs 500 --workers 2
Full run command: pnpm test:soak -- --runs 500 --workers 2

## Setup

- Runs: 500 (completed 500, failed 0)
- Workers: 2 parallel pages, one fresh page per run, one browser context per worker
- Machine: 4 vCPU (AMD EPYC), 15.6 GiB RAM, linux 6.1.158+ x64
- Node v24.22.3, headless Chromium 160.0.8195.19
- Build: production dist served by vite preview on http://127.0.0.1:4179 (port 4179, no other server)
- Page: http://127.0.0.1:4179/?fast=1&seed=<runIndex>, viewport 1280x720, devicePixelRatio 1
- Mode: fast=1 with an explicit seed runs the simulation at 4x, so one 60 s booth run takes about 15 s wall clock

## Aggregate numbers

| Metric | Value |
| --- | --- |
| Frame work p50 (median of per-run averages) | 0.21 ms |
| Frame work p95 (p95 of per-run p95s) | 0.50 ms |
| Frame work max (worst single frame) | 69.20 ms |
| FPS min | 59.6 |
| FPS median | 60.0 |
| FPS mean | 59.9 |
| Input latency avg (mean of per-run averages) | 7.58 ms |
| Input latency p95 (p95 of per-run p95s) | 19.40 ms |
| JS heap at attract, first quartile mean | 2.0 MB |
| JS heap at results, first quartile mean | 4.6 MB |
| JS heap at results, last quartile mean | 4.6 MB |
| JS heap max | 5.4 MB |
| Heap trend (linear fit) | -0.00 MB per 100 runs |
| Wall time total | 4718.1 s |
| Wall time per run, mean | 18.9 s |
| Console errors + pageerrors | 0 |
| Failed runs | 0 |
| Board untouched (no fast run persisted) | 500/500 probed, 0 skipped

## Assertions

| Check | Result |
| --- | --- |
| No console errors or pageerrors | PASS: 0 across 500 runs (0 runs affected) |
| Every run reached results | PASS: 500/500 |
| FPS >= 50 in every run | PASS: min 59.6 |
| Scores finite, >= 0, seed echoed | PASS: 500/500 runs |
| reactionHits > 0 and track onTargetMs > 0 | PASS: 500/500 runs |
| NEXT PLAYER returns to a zeroed attract state | PASS: 500/500 runs (0 via idle auto reset) |
| Fast runs never reach the board | PASS: 500/500 runs verified via direct IndexedDB probes, 0 skipped |

## Bot behavior (means per completed run)

- Flick clicks: 17.2 (deliberate misses 1.7)
- Reaction clicks: 5.7 (false starts 0.6)
- Track hold drops: 2.0
- Score: mean 5895, min 3759, max 8693
- sessionsPlayed increments observed: 500 (expected 500 from completed runs)

## Failures

None.

## Methodology

The harness serves the production build with vite preview on a dedicated port and never starts a dev server. Each run opens a fresh page at ?fast=1&seed=<runIndex>. Because the URL carries an explicit seed, the app honors fast mode and runs the simulation at 4x, so the full 60 s booth run (three 20 s drills plus intro cards) takes roughly 15 s of wall clock while the frame loop still renders every real frame.
The bot plays using only the window.__skyshot debug seams plus real Playwright mouse events: a center click starts the run from attract, flick clicks aim at flickTarget with 120 to 400 ms randomized human-ish delays and a 10% deliberate miss chance, reaction clicks fire 180 to 350 ms after the flash phase appears at reactionTarget with an 8% false start chance, and the track pointer follows trackTarget with a lerp plus jitter while dropping the hold about every 7 s of drill time. Intro cards auto-advance. The bot leaves results through the NEXT PLAYER button and verifies that attract comes back fully zeroed (seed, drill phases, drill stats, targets, results and initials views all null).
Per run the harness records the app frameStats window (600-frame rolling buffer: count, average, p95, max, fps), inputLatency from the app tracker, JS heap via performance.memory.usedJSHeapSize at attract before the run and at results after it, every console error and pageerror, and a direct read of the IndexedDB board stores plus localStorage before and after each run. Fast runs must never write to the board: the app flags them as test runs and the score sink refuses them, which the probes verify on disk. Aggregates: frame p50 is the median of per-run average frame work, p95 is the 95th percentile of per-run p95 values (nearest rank), max is the worst single frame observed in any run; heap trend is a least-squares slope over per-run results-heap samples; input latency avg is the mean of per-run averages and p95 is the 95th percentile of per-run p95 values.

## Interpretation

Frame pacing held up under 2 parallel headless workers: the worst per-run average fps was 59.6 and the worst single frame cost 69.20 ms. Heap shows no upward growth signal: the linear fit moves -0.00 MB per 100 runs, and first versus last quartile means at results are 4.6 MB and 4.6 MB. Console errors and pageerrors across all 500 runs: 0. Failed runs: 0. Fast-run board pollution detected by the IndexedDB probes: none. Caveats: these numbers come from headless Chromium on a 4 vCPU VM with software rendering, 2 pages in parallel, and 4x time compression. Booth hardware, a real display and one player at a time will behave differently, so treat this as an endurance and correctness proof, not a frame-rate prediction for the booth.
