# Build log

Newest first. Decisions, problems, what was verified.

## 2026-12-16 Media pass complete: videos, screenshots, release v1.0.0 (conductor)
- demo/video.mp4 (2:34, 1920x1080 H.264+AAC) and demo/ai-workflow.mp4 (0:47, 1080x1920)
  shipped via GitHub release v1.0.0 (mp4s stay out of git). demo/thumbnail.png 1280x720 and
  six final 1920x1080 screenshots committed. demo/script.md carries the final cut windows
  and the production record.
- Capture route: headful kiosk Chromium on a dedicated Xvfb, pulse null sink for real game
  audio, ffmpeg x11grab with draw_mouse 0 and a script-injected cursor. First pass was
  rejected in conductor frame review (browser chrome visible, superhuman bot 18660); fixed
  with a persistent-context app window (verified inner 1920x1080) and a human-pace bot
  tuned against the scoring formulas (final demo run 7796, Tempest, next rank shown).
- Board recorded separately (headless recordVideo, live BroadcastChannel rows), operator
  panel and true offline reload (server killed, service worker boot) captured on the final
  build. Fresh live footage replaced weak banked clips: pipeline streaming shows the real
  833 denominator; Junie run 13 (read-only explainer, json-stream) provides the terminal
  moments. The filmed pipeline run is progress footage, not a completed-run claim.
- Narration: ElevenLabs Jessica, 12 tracks, measured durations drive the cut. Captions
  burned from the exact committed script; faster-whisper transcripts of the final renders
  verify every window (99.4% / 100% ordered token match, residuals are ASR artifacts
  confirmed by hand and logged in demo/script.md).
- Run 13 logged; totals now 14 sessions, 3294 calls. README/devpost/AI_SHOWCASE link the
  release assets; self-review Presentation rescored 5 -> 8 after the fixes.

## 2026-12-16 Final soak passed on the final balance (conductor run)
- Full 500 runs, 2 workers, 4718.1 s: 500/500 passed on the shipped balance. Zero console
  errors, fps min 59.6 / median 60.0, frame p50 0.21 ms p95 0.50 ms, worst single frame
  69.2 ms, input latency avg 7.58 ms p95 19.4 ms, heap slope -0.00 MB per 100 runs (first
  and last quartile means both 4.6 MB, max 5.4 MB), board pollution 0/500, sessionsPlayed
  +500 exactly. docs/soak-report.md now matches the shipped code.
- Bot scores on the final balance: mean 5895, min 3759, max 8693 (the M8 pre-balance mean
  was 4832), consistent with the M9 16-run sample and the intended Storm/Tempest bot
  territory.
- README, devpost and self-review figures reconciled to this report. Media capture
  (screenshots, demo video, vertical AI-workflow video) started right after this run
  released the CPU.

## 2026-12-16 Review pass complete (Junie task 12a/12b + conductor)
- Dedicated read-only review session over the full diff: no high-severity defects. Game
  loop, scoring and style PASS; one accepted design note (seeded fast mode on production,
  guarded by the score sink and proven unpolluting in 500/500 soak probes). Areas the
  session could not re-verify after its step cap are marked UNVERIFIED and covered by the
  conductor's direct reads; docs/review.md records who verified what.
- Suite green at review time, tree untouched by the review.
- Next: final 500-run soak on the final build so the shipped soak report matches the
  shipped code, then screenshots, README/self-review refresh and the two videos.

## 2026-12-16 Milestone 9: score balance + copy polish (Junie task 11)
- Track scoring is now a coverage-quality curve: round(2500 * (onTargetMs / 20000)^2).
  Full hold 2500, 80% coverage 1600, 95% 2256: sustained smooth tracking is rewarded
  superlinearly, and track finally matters next to flick/reaction (~4000-5000 practical
  ceilings each).
- Rank ladder rechecked against the new distribution and kept: verified with a 16-run soak
  sample, bot mean moved 4832 -> 6223 (min 4393, max 7819), so Storm/Tempest is strong-bot
  territory and Cloud 9 (10000) stays an excellent human run. Scale doc in ranks.ts updated.
- Copy: trade line now "24% of pro kills get traded, usually within 1.4 s.", "Your typical
  reaction click", results label "Typical reaction". No jargon or em dashes left in UI copy.
- The conductor's 500-run soak report was protected during Junie's sample runs (backup and
  restore, zero diff verified). The full soak will be re-run on the final build after the
  review pass so the shipped report matches the shipped code.
- Verification: 137 unit + 11 e2e green in conductor rerun, IDE 0 findings on all 7 changed
  files, reformat no-op. One transient operator-spec timing flake investigated: passed
  standalone and in both full runs.

## 2026-12-16 Milestone 8: 500-run booth soak passed (Junie task 9a/9b + conductor run)
- tools/soak/soak.mjs: production-build harness, own preview on 4179, human-ish seeded bots
  through the debug seams only, per-run assertions (11 reset-leak checks, seed echo, fps
  floor, zero console errors, IndexedDB/localStorage signatures unchanged, test-run flag).
- Conductor ran the full 500 runs, 2 workers, 4719.6 s total (18.9 s/run at 4x): 500/500
  passed, 0 console errors, fps min 59.6 / median 60.0, frame p50 0.22 ms p95 0.50 ms,
  worst single frame 65.6 ms, input latency avg 7.51 ms p95 18.4 ms, heap slope 0.01 MB per
  100 runs (max 5.3 MB), board pollution 0/500, sessionsPlayed +500 exactly as expected.
- Bot score distribution (pre-balance build): mean 4832, min 2855, max 7270. Feeds the next
  balance task: track is underweighted, and rank calibration should keep Cloud 9 (10000)
  an excellent-run target after the fix.
- Footage: live soak progress recorded during the conductor smoke (8/8 while recording,
  fps min 58.4 even with the encoder running), banked for the AI-workflow video.
- Task 9 attempt history: 9a burned its step budget re-reading scenes (logged), 9b resumed
  with a zero-exploration prompt and finished in ~9 minutes including two smoke runs.

## 2026-12-16 Milestone 7: operator panel + offline PWA (Junie task 8)
- Operator panel: 3 s corner hold opens (mid-run open safely aborts to attract), 4-digit PIN
  stored as salted SHA-256 with constant-time compare, event name, per-entry delete, reset
  today, CSV export with proper escaping, health stats (fps/p95/heap/sessions), sound and
  reduced-motion toggles persisted in board meta. Reset and event-name changes broadcast to
  the second screen.
- Offline: hand-rolled public/sw.js, versioned by a Vite build plugin that hashes every dist
  file into a precache manifest. Cache-first same-origin GETs, network-first navigations
  with cached index/board fallbacks, old caches dropped on activate. Production-only
  registration on both entries. Manifest + original generated PNG icons (scripts/icons.mjs).
- Booth hardening: blur pause with long-blur reset, context-menu/selection guards, fullscreen
  affordance, error boundary, reduced-motion disables shake. Kiosk flags launch-verified on
  Chrome 159 (Edge documented, binary absent here).
- Conductor wrote docs/booth-guide.md from the verified behavior: kiosk commands, second
  screen setup, PIN/reset/export, day rollover, update flow, troubleshooting.
- Verification: 136 unit + 11 e2e green (offline spec reloads game and board with networking
  disabled and zero external requests), IDE 0 findings across all 29 changed files,
  reformat no-op. eslint change is scoped: .mjs scripts get the same non-type-checked
  treatment .js already had.

## 2026-12-16 Milestone 6: Beat-the-Pro live data (Junie task 10)
- Build-time JSON import (resolveJsonModule) with a typed, null-safe per-bucket provider:
  Pro average (americas), Game Changers, Cloud9, Cloud9 GC. All figures render from
  src/data/pro-benchmarks.json, nothing hardcoded, duelMedianMs intentionally null and never
  displayed (duel time is not reaction time, standing note explains why).
- Results card: four selector chips, human headline "Pros end 53% of rifle duels in one shot.",
  detail 0.27 s, player's median reaction click alongside, trade line, GRID attribution kept.
  Attract gains "53% of pro rifle duels end in one shot. Can you?" under the title; the old
  static Beat the Pro chip is gone. Coming-soon chip remains only as the null-data fallback.
- Bundle verified: aggregates inlined in the main chunk (esbuild numeric minification), zero
  fetch calls there; the only fetch in dist is Vite's same-origin modulepreload polyfill.
- Verification: conductor full suite EXIT 0 (119 unit + 5 e2e), screenshots confirm bucket
  switching changes values (53% vs 51%) with no overflow, IDE 0 findings, reformat no-op.
- Polish note for the next pass: trade line grammar "Trades: 24% within 1.4 s median." reads
  awkwardly; rephrase during the balance/polish task.

## 2026-12-16 Milestone 5: local leaderboard + live second screen (Junie task 7)
- IndexedDB db "skyshot" (scores + meta), daily dateKey filtering with natural local-midnight
  rollover, all-time board, rank = countTodayAbove + 1. Quota/private-mode failures copy into
  an in-memory fallback and the UI honestly reports "not persisted".
- /board/ is a real second Vite entry (dist/board/index.html), no server rewrites: TODAY and
  ALL-TIME top 10 side by side, leader highlight, animated fresh rows via
  BroadcastChannel("skyshot-board") with 5 s IndexedDB polling fallback, read-only, cursor
  hides when idle. Attract shows today's top 5 and live-updates.
- Soak/e2e pollution guard: non-normal time scale can never persist ("Test run: not ranked"
  note on results); the two-page e2e asserts both the live update path (debug seed-gated
  submit at normal time scale) and the rejection path.
- First fresh-session task with the read-once file list: no step cap (260 calls), confirming
  the fix for the 5a/6a over-exploration pattern.
- Verification: 116 unit (fake-indexeddb store/sink/protocol suites) + 5 e2e green twice
  (before/after IDE formatting), WebStorm 0 findings on 14 files, reformat fixed point.
  Qodana python now gates at --fail-threshold 0 (baseline scan found 0 problems).

## 2026-12-16 Milestone 4: results flow + GRID benchmarks (Junie tasks 6, 4)
- Results screen: animated rank reveal on the Haze..Cloud 9 sky scale with fanfare, five stat
  rows from the run records, Beat the Pro seam (null provider shows "coming soon", no fake
  numbers), ENTER INITIALS / NEXT PLAYER, 15 s idle auto-reset, GRID attribution footer.
  Initials: mouse-only A-Z grid, profanity shake block, CONFIRM gated on 3 letters, honest
  persistence banners (no-op sink says "GG!", never claims a save). ScoreSink + RankToday seam
  ready for IndexedDB.
- Task 6a hit the step cap re-reading files (second occurrence); the resumed-session recovery
  worked again (302 s). Fresh-session task prompts now carry explicit read-once file lists.
- GRID pipeline (task 4): 833 series streamed in 21 m 48 s -> 12 KB of aggregates. Americans
  rifle duels: 52.9% single-tick instakills, nonzero median 270 ms; trade rate 24.4% (median
  1.36 s); first-kill median 24.8 s. GC 688 series used / 39 invalid feeds skipped. Cloud9:
  19 series, Cloud9 GC: 9. No names/ids anywhere (regex-verified).
- Verification beyond unit tests: conductor's independent golden implementation matched the
  pipeline per-event on duels/first kills; the only diff was one legitimate 0 ms simultaneous
  trade the golden excluded (documented in methodology). Flick angle: 4.8% coverage over
  14348 engagement starts, verdict unsound, number NOT shipped (idea.md requires the verdict
  either way; report carries it).
- Qodana Community for Python added to CI scoped to tools/benchmarks (qodana-js still needs a
  paid token, owner item). 108 unit + 4 e2e green, IDE 0 findings, reformat fixed point.

## 2026-12-16 Milestone 3: Reaction + Track + the full 60 s run (Junie task 5)
- The full booth run is playable end to end: attract, intro card, Flick 20 s, Reaction 20 s
  (rng wait 0.8-2.2 s, false starts penalized, big color-graded ms readout), Track 20 s
  (smoothstep waypoint wander + sum-of-sines wobble, hold-to-track with ring fill and sustained
  hold tone), then results. Score accumulates across drills and attract resets everything.
- Pure logic is unit-tested apart from rendering: reaction scoring ramp (0 pts at 500 ms to 500
  pts at 150 ms), track path bounds/speed over 10k steps, 120 Hz on-target accumulation with
  coalesced pointer sampling, choreography with fake clocks. The speed test caught a real
  start-of-path teleport; Junie fixed it within the resumed session.
- Conductor verified independently: typecheck, lint, 87 unit tests, build, 3 e2e (full-run spec
  drives all three drills through the debug seams in 18 s), then the full suite again after IDE
  formatting. WebStorm lint_files 0 findings on 20 files; reformat fixed point (byte-identical
  repeat pass). 60.0 fps, frame p95 0.30 ms during a track hold.
- Junie task 5a hit the default 150-step cap (over-exploration); resumed with --session-id +
  --resume --max-steps 200 and a no-re-exploration prompt, done in 230 s. Both runs logged.
- ?fast=1 time scale is dev/seeded-only (src/engine/timescale.ts); booth URLs stay real time.
  Leaderboard task will refuse to persist non-normal time scale runs so soak/e2e cannot pollute
  the board.
- Also in this milestone: README, CI actions bumped (checkout v7, setup-node v7, action-setup
  v6) to clear the Node 20 deprecation annotations, and the methodology amendment describing
  duel instakill fractions (over half of pro rifle duels end in a single tick, so medians alone
  would mislead).

## 2026-12-16 Milestone 2: Flick drill (Junie task 3)
- Flick drill fully playable: seeded shrinking targets with near/far spawn mixing, speed + streak
  scoring with miss penalty, pooled particle/ring bursts, tasteful shake, canvas crosshair, and
  procedural Web Audio (hit pluck pitched by streak, miss thud, milestone chirp, end chord) with
  click-free envelopes and gesture-gated AudioContext.
- Measured in headless Chromium (Junie + conductor): 60.3 fps, frame work p95 0.5 ms,
  input latency (pointer timeStamp to consuming sim step) avg 9.9 ms / p95 12 ms.
- Junie ran WebStorm MCP get_file_problems on each of its changed files plus lint_files inside the
  task (all zero findings), the first real IDE-in-the-loop coding workflow. Conductor gate after:
  IDE reformat wrapped 3 files at the 100-char limit (kept, tests green, second pass zero diff).
- RunState now carries typed per-drill records; window.__skyshot exposes drill phase, target,
  stats and input latency for e2e and the upcoming soak test.
- --effort high is not a valid flag for custom:nexus (supported: none). Recorded as run 3a; all
  runs use the profile default.
- CI added (.github/workflows/ci.yml): install, typecheck, lint, unit, build, Playwright on
  Node 24 + pnpm 12. Qodana python job comes with the benchmarks task.
- Owner decision mid-milestone: skip Air (see entry below); docs updated accordingly.

## 2026-12-16 Owner decision: skip Air
- Owner: "we'll skip air". Air login only feeds the Air gateway's quota/request-log view; all model
  traffic already runs on Fireworks Nexus, so nothing else changes. The Air steps in idea.md section 5
  item 2 are intentionally not performed; docs/air-usage.md records the decision and the setup evidence.
  This overrides the brief the same way the Nexus-only instruction does.

## 2026-12-16 Milestone 1: scaffold + core engine (Junie task 1)
- Junie task 1 (18 m 51 s, 154 Nexus calls) produced the full scaffold: Vite 7 + TypeScript strict
  (noUncheckedIndexedAccess, exactOptionalPropertyTypes), ESLint strict-type-checked with bans on
  `as` (except `as const`), `any` and non-null assertions, fixed-step 120 Hz loop with 100 ms delta
  clamp and a 600-frame timing ring buffer, mulberry32 seeded RNG, scene machine
  (attract/intro/drill/results/initials) with full run reset, coalesced pointer input, DPR-aware
  canvas, error boundary back to attract, visibility/blur pause, ?seed= determinism.
- Conductor verification (independent rerun): typecheck, lint, 38 unit tests, build, Playwright
  smoke test all pass. Headless Chromium measured 60 fps with p95 frame work 0.3 ms at 1280x720.
- WebStorm MCP quality gate: lint_files over all 21 TS files = 0 findings; reformat_file made
  idempotent by committing .editorconfig (first pass had exposed 4-space IDE defaults; restored
  and re-ran to zero diff). Details in docs/jetbrains.md.
- Junie with both IDE MCP servers registered reported "Too many MCP tools (187)"; its config now
  keeps WebStorm only (61 tools). Rider MCP remains for conductor calls.
- pnpm 12 no longer reads the package.json pnpm field; build approvals live in pnpm-workspace.yaml
  (allowBuilds: esbuild). Junie found and fixed this itself during install.

## 2026-12-16 Stage 0 results (running notes)
- Junie CLI 26.12.2 (4327.4) installed. `junie list-models` lists gemini-4-neon (plus many others); saved to
  the build record. Owner instruction pins every run to custom:nexus, so Neon is listed but not used.
- Nexus profile .junie/models/nexus.json created per brief (key stays an env reference). Smoke test task
  (create .env.example) succeeded in 8 s via Fireworks: session-261216-003816-1gc0, model wire name "auto",
  provider Custom, no JetBrains credits, no Anthropic model anywhere in the usage log.
- Air CLI 3.2.0 installed. `air login` is a Bubble Tea TUI that hangs on terminals which do not answer its
  capability queries (plain PTY, xterm under Xvfb); solved with a Python PTY driver (pyte) that answers
  DECRQM/kitty queries. Login URL captured and posted at the top of docs/needs-user.md. Callback lands on
  127.0.0.1:19515 on this VM, so the owner pastes the final address-bar URL back and we feed it to the CLI.
- Rider 2026.3.1 and WebStorm 2026.3.1 installed under ~/ide. Xvfb :99 at 1920x1080 for headless GUI runs.
- GRID data repo cloned next to the project (sparse val + meta, 857 val series, 815 MB compressed).
  README.md and AGENTS.md read in full. Streaming only, never decompress to disk, aggregates only in git.
- Qodana: qodana-js (JS/TS) needs a paid Qodana license (not part of All Products Pack). Per brief, the free
  Qodana Community for Python linter will run in CI on tools/benchmarks/; noted in docs/needs-user.md.
- JetBrains telemetry: Junie runs get --share-anonymous-statistics=false; IDE consent/statistics declined;
  Fireworks Nexus keeps zero data retention (GRID license requirement).
- IDE activation without owner login: Rider started a 30-day trial automatically; WebStorm's trial was
  started from its Manage Licenses > Start trial tab. Both valid through January 14, 2027. The earlier
  browser-login plan for the IDEs (and its URL in needs-user.md) is retired.
- IDE MCP servers enabled in both IDEs (Settings > AI > MCP Server > Enable, security confirm accepted).
  Rider serves http://127.0.0.1:64342/stream, WebStorm http://127.0.0.1:64542/stream (/sse also available).
  The requested port 64342 was taken by Rider, so WebStorm fell back to 64542. Local clients connect
  tokenless with only the IJ_MCP_SERVER_PROJECT_PATH header identifying the project. Verified from a CLI
  MCP client: initialize + notifications/initialized + tools/list on both servers (Rider exposes .NET and
  Unreal toolchains plus the shared set; WebStorm exposes lint_files, get_file_problems, reformat_file,
  rename_refactoring, run configurations, and the shared set). Call log: docs/jetbrains.md.
- Junie MCP wiring lives in user scope (~/.junie/mcp/mcp.json) with rider and webstorm entries, never in
  the repo, so a judge's checkout never inherits dead server addresses. The IDE's Auto-Configure Junie
  button reported success but did not rewrite the file (verified twice by mtime + content), so the
  conductor writes the config directly.
- Both IDEs render correctly headless only with software rendering (-Dskiko.renderApi=SOFTWARE plus
  java2d flags); consent pref files and vmoptions flags boot them straight into the project without
  dialogs (trust-all, privacy policy accepted, no splash).

## 2026-12-16 Stage 0: environment and tooling
- Owner instruction overrides idea.md default: **Fireworks Nexus only** for Junie (custom:nexus), from the first run.
  No JetBrains credits will be spent on model calls; JUNIE_API_KEY is removed from Junie's environment on every run
  (env -u JUNIE_API_KEY) so built-in helper models cannot use JetBrains AI either.
- VM: Ubuntu 24.04, 4 vCPU, 16 GB RAM (15.6 GiB reported), 57 GB free disk. Node v24.22.3, pnpm 12.11.2,
  git 2.56.1, gh 2.106.1 (logged in as chinesepowered2). Python 3.13.16 installed via uv 0.13.4.
- Network checks: github.com, registry.npmjs.org, download.jetbrains.com, junie.jetbrains.com,
  plugins.jetbrains.com, api.fireworks.ai, api.elevenlabs.io all reachable.
- Repo checkout at /workspace/hack-c9-skyshot with ~/c9/hack-c9-skyshot symlink. Keys written to .env (chmod 600),
  git check-ignore .env passes. Git identity set repo-locally to chinesepowered <22500229+chinesepowered@users.noreply.github.com>.
