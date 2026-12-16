# Sky Shot Devpost submission

## Project name
Sky Shot

Demo video (2:34): https://github.com/chinesepowered2/hack-c9-skyshot/releases/download/v1.0.0/video.mp4
AI-workflow video (0:47, vertical): https://github.com/chinesepowered2/hack-c9-skyshot/releases/download/v1.0.0/ai-workflow.mp4

## Tagline (under 200 characters)
A 60-second esports aim challenge for Cloud9 event booths: three drills, live pro benchmarks from GRID match data, a second-screen leaderboard, fully offline.

## Description

Booth lines are long and attention spans are short. Sky Shot turns the wait into a 60-second
esports moment: Flick, Reaction and Track, one score, one rank, instant "can you beat the
pros?" comparison. Fans play while they queue, the line becomes a leaderboard, and the
second screen gives the crowd something to watch.

Every visitor gets a complete loop: attract screen, three 20-second drills, a results card
with their rank on a nine-step cloud ladder, arcade initials entry, and a live leaderboard
on a second screen. Beat-the-Pro numbers are real: 833 professional series from GRID's
open data distilled into per-circuit aggregates on this machine, with the full methodology
and an independent cross-check documented. Pros end 53% of rifle duels in one shot; the
results card asks if you can keep up.

Built for an unattended booth day: fully offline after first load (service worker precache),
PIN-locked operator panel with one-tap reset and CSV export, local-midnight day rollover,
self-resetting idle flow, and a soak test of 500 consecutive simulated full runs on the final
build: zero failures, zero console errors, minimum 59.6 fps, and a flat memory profile
(no measurable heap growth, heap max 5.4 MB).

One coding agent wrote every feature (Junie, headless, on Fireworks Nexus), one conductor
agent planned and verified every milestone, WebStorm and Rider inspected and formatted every
change through their MCP servers, and Qodana gates the benchmark pipeline in CI at zero
findings. Proof in the repo: 136 unit tests, 11 end-to-end specs, 56 pipeline tests, the
500-run soak report, and every milestone push green in public CI.

## Which JetBrains tools did you use, and what did each do?
- Junie (CLI, headless on a VM, custom model routed to Fireworks Nexus): wrote all game,
  board, operator, offline and test code across 10 logged tasks; every run, token count and
  failure is recorded in docs/junie-log.md.
- WebStorm + MCP server: every milestone passed get_file_problems / lint_files with zero
  findings and a two-pass reformat fixed-point check before commit (docs/jetbrains.md).
- Rider + MCP server: second IDE perspective on the TypeScript workspace during setup and
  reviews.
- Qodana (Community for Python): CI job gates tools/benchmarks at --fail-threshold 0 on every
  push; the scan history is public in GitHub Actions.
- IntelliJ-platform IDE formatting and inspections defined the project's canonical style;
  ESLint enforces it in CI.

## Methodology summary
Fixed-step 120 Hz simulation with seeded RNG (every run reproducible from its seed), rAF
rendering, input-latency tracking at the event seam. GRID aggregates: streamed 833 series
(106 americas, 688 gc, 19 c9, 9 c9gc; 41 invalidated sessions excluded), per-event duel and
trade extraction verified against an independent golden implementation, only anonymized
aggregates ship in a 12 KB JSON. Soak: 500 full runs through production builds, headless
Chromium, per-run assertions on frame pacing, heap, resets and board integrity; numbers in
docs/soak-report.md. Full write-up: docs/methodology.md.

## Built with
typescript, vite, canvas-2d, web-audio, indexeddb, broadcastchannel, service-worker,
playwright, vitest, junie, webstorm, rider, qodana, fireworks, grid-data, pwa

## Testing instructions for judges
1. Open the live URL (works on desktop Chrome/Edge; mouse or trackpad).
2. Click to play: 60 seconds, three drills, no instructions needed. Read your rank and the
   Beat-the-Pro card; tap the four chips to compare circuits.
3. Enter three initials; watch them land on the leaderboard. Open `/board/` in a second
   window for the live second screen (same browser).
4. Operator panel: press and hold the top-left corner for 3 seconds. The first open lets you
   set any 4-digit PIN (there is no default; it is your booth, your PIN). Try reset today,
   CSV export, sound and reduced-motion toggles.
5. Offline: open DevTools, Network, set Offline, reload. The game and board still work.
6. Reproduce the numbers: `pnpm install && pnpm typecheck && pnpm lint && pnpm test &&
   pnpm build && pnpm test:e2e`, then `pnpm test:soak -- --runs 500 --workers 2`.
   Benchmarks: `uv run --with zstandard tools/benchmarks/benchmarks.py` (streams GRID
   supplements, writes the aggregate JSON and report).