# Sky Shot

Booth lines are long and attention spans are short: Sky Shot turns the wait into a 60-second
esports moment. Three aim drills (Flick, Reaction, Track), one score, a nine-rank cloud ladder,
instant pro comparison from real GRID match data, and a live leaderboard on a second screen.
Fans play while they queue, fully offline, with zero staff needed between players.

**Demo video (2:34):** https://github.com/chinesepowered2/hack-c9-skyshot/releases/download/v1.0.0/video.mp4  
**How it was built (0:47, vertical):** https://github.com/chinesepowered2/hack-c9-skyshot/releases/download/v1.0.0/ai-workflow.mp4

**Measured, not promised:** 500/500 consecutive simulated runs on the final build passed with
zero console errors, minimum 59.6 fps, a flat memory profile (no measurable heap growth across
the run) and 7.6 ms average input
latency ([soak report](docs/soak-report.md)). 137 unit tests, 11 end-to-end specs and 56 pipeline
tests run in CI on every push.

## Play it

```bash
pnpm install
pnpm build && pnpm preview
```

Open the printed URL, click anywhere, play. Mouse only, 60 seconds, no explanation needed.
`/board/` is the second screen. Press and hold the top-left corner for 3 seconds for the
operator panel (set your own 4-digit PIN on first open). Booth setup, kiosk flags and day-two
operations: [docs/booth-guide.md](docs/booth-guide.md). Static hosting: [docs/deploy.md](docs/deploy.md).

## What it looks like

![Attract screen with today's top 5](docs/screenshots/attract.png)
![Results card with rank and Beat-the-Pro](docs/screenshots/results-pro.png)
![Live second-screen leaderboard](docs/screenshots/board.png)

All six final screenshots (1920x1080): [docs/screenshots](docs/screenshots).

## Sponsors and tools

| Tool / data | What it did on this project | Evidence |
| --- | --- | --- |
| Junie (JetBrains coding agent) | Wrote every feature headless on a VM, model routed to Fireworks Nexus: engine, drills, board, operator panel, offline, tests | [docs/junie-log.md](docs/junie-log.md), every task + token count logged |
| WebStorm + MCP server | In-loop inspections and canonical formatting for every milestone: zero findings before commit, two-pass reformat fixed point | [docs/jetbrains.md](docs/jetbrains.md) |
| Rider + MCP server | Second IDE perspective on the workspace during setup and review | [docs/jetbrains.md](docs/jetbrains.md) |
| Qodana | CI quality gate on the benchmark pipeline, fail threshold 0, public scan history | GitHub Actions on every push |
| GRID open data | Beat-the-Pro benchmarks: 833 pro series distilled into anonymized per-circuit aggregates | [docs/methodology.md](docs/methodology.md), [docs/benchmark-report.md](docs/benchmark-report.md) |

### Junie
Fourteen logged sessions, ten feature tasks, one dedicated review pass. Junie works from staged
task prompts, inspects its own diffs through WebStorm's MCP server, runs the full check suite
and screenshots its own UI before reporting done. Failures are logged too: four step-budget
stalls, each recovered by resuming the same session with a tighter prompt. The conductor
(planning agent) never lets a milestone ship without an independent full-suite rerun.

### WebStorm and Rider
Both IDEs ran on the build VM with their MCP servers wired into the agent loop. Every
milestone passed `lint_files` at warning severity with zero items across all changed files
(TS, CSS, HTML, service worker), and the IDE formatter was proven idempotent (a second pass
changes zero bytes) before commit. This is IDE-grade static analysis in the loop, not a
one-off scan.

### Qodana
The Python benchmark pipeline is gated in CI by Qodana Community at `--fail-threshold 0`.
Every push to main carries a public scan. The scan baseline found zero problems and the gate
keeps it that way.

### GRID data: Beat the Pro
The results card compares you against four circuits (pro average, Game Changers, Cloud9,
Cloud9 GC): 53% of pro rifle duels end in one shot, the rest settle in about 0.27 s. Those
numbers come from 833 professional series streamed and aggregated locally, cross-checked
against an independent implementation per event. Only a 12 KB aggregate JSON ships; no player
identifiers exist anywhere in the repo. Duel time is not reaction time, and the UI says so.

Match data is provided by GRID. This project is not endorsed by Riot Games.

## Architecture

```mermaid
flowchart LR
  subgraph Browser["One browser, one origin, zero network"]
    Engine["120 Hz fixed-step engine<br/>seeded RNG, rAF render"] --> Scenes["Scenes: attract, drills,<br/>results, initials"]
    Scenes --> Sink["Score sink<br/>(rejects test runs)"]
    Sink --> IDB[("IndexedDB<br/>scores + meta")]
    IDB --> Board["/board/ second screen<br/>BroadcastChannel + 5 s poll"]
    Operator["Operator panel<br/>PIN, reset, CSV, health"] --> IDB
    SW["Service worker<br/>versioned precache"] -. offline .-> Engine
    SW -. offline .-> Board
  end
  GRID["GRID open data<br/>833 series, streamed"] --> Pipeline["Python pipeline<br/>(tools/benchmarks, Qodana-gated)"]
  Pipeline --> JSON["12 KB aggregates JSON<br/>build-time import"] --> Scenes
```

Deterministic simulation (every run reproducible from its seed), measured input latency,
honest storage fallbacks, and an eligibility gate that keeps test runs off the board: the
soak verified board integrity with direct database probes in all 500 runs.

## Checks

```bash
pnpm typecheck && pnpm lint && pnpm test && pnpm build && pnpm test:e2e
pnpm test:soak -- --runs 500 --workers 2   # the full endurance proof
```

## How it was built

An agent pair built this end to end: the conductor planned tasks, reviewed every diff, ran
independent verification and wrote the docs; Junie wrote the application code and tests.
The full story, with real numbers and honest failures: [AI_SHOWCASE.md](AI_SHOWCASE.md),
[docs/build-log.md](docs/build-log.md), [docs/review.md](docs/review.md).

## License

AGPL-3.0 (see LICENSE). The "Sky Shot" name and logo are reserved by the author. All artwork,
sounds and names are original; no Riot, Cloud9 or JetBrains logos or assets are used.
Credits: [docs/CREDITS.md](docs/CREDITS.md).