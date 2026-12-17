# Sky Shot

At esports events, fans spend more time in booth lines than at the booths, and staffed demos
cannot keep up with the crowd. Sky Shot turns that wait into play: a 60-second aim challenge
with three drills (Flick, Reaction, Track), one score and a nine-rank cloud ladder, while a
second screen broadcasts a live leaderboard that gives the whole line something to watch.
The bar is real, not invented: Beat-the-Pro benchmarks are distilled from 833 professional
series of GRID match data, so every player instantly learns how close they are to a pro.
It runs fully offline with zero staff needed between players, proven by 500 consecutive
simulated runs without a single failure.

**Play it live:** https://hack-c9-skyshot.vercel.app  
**Demo video (2:34):** https://www.youtube.com/watch?v=2IKt5N1BUZM  
**AI-workflow video (0:47, vertical, bonus prize entry):** https://www.youtube.com/watch?v=kw0vsXz-IPU

**Measured, not promised:** 500/500 consecutive runs on the final production build, zero
console errors, minimum 59.6 fps, flat memory (no measurable heap growth), 7.6 ms average
input latency ([soak report](docs/soak-report.md)). 137 unit tests, 11 end-to-end specs and
56 pipeline tests run in CI on every push.

## What it looks like

![Attract screen with today's top 5](docs/screenshots/attract.png)
![Results card with rank and Beat-the-Pro](docs/screenshots/results-pro.png)
![Live second-screen leaderboard](docs/screenshots/board.png)

All six final screenshots (1920x1080): [docs/screenshots](docs/screenshots).

## Play it

Live build: https://hack-c9-skyshot.vercel.app. Or run it locally:

```bash
pnpm install
pnpm build && pnpm preview
```

Click anywhere, play. Mouse only, 60 seconds, no explanation needed. `/board/` is the second
screen. Press and hold the top-left corner for 3 seconds for the operator panel (set your own
4-digit PIN on first open). Booth setup, kiosk flags and day-two operations:
[docs/booth-guide.md](docs/booth-guide.md). Static hosting: [docs/deploy.md](docs/deploy.md).

## Sponsors at a glance

| Sponsor / tool | What it did on this project | Evidence |
| --- | --- | --- |
| Junie (JetBrains) | Wrote every feature and test, headless on a VM: engine, drills, board, operator panel, offline | [docs/junie-log.md](docs/junie-log.md) |
| Fireworks Nexus | Model source for every Junie call via the `custom:nexus` profile, zero JetBrains credits | [docs/junie-log.md](docs/junie-log.md), [AI_SHOWCASE.md](AI_SHOWCASE.md) |
| WebStorm + MCP server | IDE-grade inspections and formatting inside the agent loop, zero findings before every commit | [docs/jetbrains.md](docs/jetbrains.md) |
| Rider + MCP server | Second IDE perspective on the workspace during setup and review | [docs/jetbrains.md](docs/jetbrains.md) |
| Qodana | CI quality gate on the data pipeline, fail threshold 0, public scan on every push | GitHub Actions history |
| Air CLI | Planned launch route; owner chose direct headless Junie instead | [docs/air-usage.md](docs/air-usage.md) |
| GRID open data | Beat-the-Pro: 833 pro series distilled into anonymized per-circuit aggregates | [docs/methodology.md](docs/methodology.md), [docs/benchmark-report.md](docs/benchmark-report.md) |
| ElevenLabs | Jessica narration for both videos, captions verified against transcripts | [demo/script.md](demo/script.md) |
| Cloud9 booth experience | The design brief itself: the queue becomes the audience, the ladder climbs to Cloud 9 | [docs/booth-guide.md](docs/booth-guide.md), [docs/methodology.md](docs/methodology.md) |

### Junie: the builder
Fourteen logged sessions, 3294 model calls, ten feature tasks plus a dedicated adversarial
review pass. Junie works from staged task prompts with acceptance criteria, inspects its own
diffs through WebStorm's MCP server, runs the full check suite and screenshots its own UI
before reporting done. Failures are in the log too: four step-budget stalls, each recovered
by resuming the same session with a tighter prompt. The conductor (planning agent) reruns
the entire suite independently before any milestone ships. Every session, token count and
outcome: [docs/junie-log.md](docs/junie-log.md).

### Fireworks Nexus: the model source
All 3294 model calls, including Junie's internal helper prompts, ran on Fireworks open models
through Nexus Auto: a Junie custom model profile pointed at the Fireworks inference API, with
`JUNIE_API_KEY` removed from the environment so nothing could fall back to JetBrains AI.
Totals: 7.9M input + 108.4M cached input tokens, 0.91M output tokens, zero JetBrains AI
credits spent. The route also satisfies the GRID license's zero-retention preference
([AI_SHOWCASE.md](AI_SHOWCASE.md), [docs/needs-user.md](docs/needs-user.md)).

### WebStorm + MCP server: analysis in the loop
WebStorm ran on the build VM with its MCP server wired into Junie's workflow. Every milestone
passed `lint_files` at warning severity with zero items across all changed files (TS, CSS,
HTML, service worker), and the IDE formatter was proven idempotent (a second pass changes
zero bytes) before commit. That is continuous IDE-grade static analysis inside the agent
loop, not a one-off scan ([docs/jetbrains.md](docs/jetbrains.md)).

### Rider + MCP server: the second pair of eyes
Rider ran alongside WebStorm on the same workspace with its own MCP server, providing a second
IDE's project model and inspections during setup and review passes
([docs/jetbrains.md](docs/jetbrains.md)).

### Qodana: the quality gate
Qodana Community gates the Python benchmark pipeline in CI at `--fail-threshold 0`. Every
push to main carries a public scan; the baseline found zero problems and the gate keeps it
that way.

### Air CLI: the road not taken
The run plan included Air CLI as a launch route. The owner chose direct headless Junie
invocations on Fireworks Nexus instead; the decision and rationale are recorded in
[docs/air-usage.md](docs/air-usage.md).

### GRID open data: Beat the Pro
The results card compares every player against four circuits (pro average, Game Changers,
Cloud9, Cloud9 GC): 53% of pro rifle duels end in one shot, the rest settle in about 0.27 s.
Those numbers come from 833 professional series streamed and aggregated on the build
machine (the Game Changers bucket alone covers 237,666 player kills), cross-checked against
an independent per-event implementation. Only
a 12 KB aggregate JSON ships; no player identifiers exist anywhere in the repo, and the UI
labels duel time as duel time, never as reaction time. Full method:
[docs/methodology.md](docs/methodology.md).

Match data is provided by GRID. This project is not endorsed by Riot Games.

### ElevenLabs: the voice
Both videos are narrated by ElevenLabs Jessica. Burned captions were verified against
faster-whisper transcripts of the final renders (ordered token match 99.4% on the demo,
100% on the vertical video); the production record lives in [demo/script.md](demo/script.md).

### Cloud9 booth experience: the product thesis
Sky Shot is built for the person running the booth as much as the player: the attract screen
sells the game to the queue, the second screen turns waiting into spectating, the rank ladder
literally tops out at Cloud 9, and the operator panel plus offline PWA means no staff
babysitting between players. One-page staff guide: [docs/booth-guide.md](docs/booth-guide.md).
Endurance is demonstrated: 500 consecutive full runs, flat memory, board integrity probed in
every run ([docs/soak-report.md](docs/soak-report.md)).

## Architecture

```mermaid
flowchart LR
  subgraph Browser["One browser, one origin, zero runtime network"]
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

## How it was built

An agent pair built this end to end: the conductor planned tasks, reviewed every diff, ran
independent verification and made the media; Junie wrote the application code and tests. The
full story, with real numbers and honest failures: [AI_SHOWCASE.md](AI_SHOWCASE.md),
[docs/build-log.md](docs/build-log.md), [docs/review.md](docs/review.md).

## Checks

```bash
pnpm typecheck && pnpm lint && pnpm test && pnpm build && pnpm test:e2e
pnpm test:soak -- --runs 500 --workers 2   # the full endurance proof
```

## License

AGPL-3.0 (see LICENSE). The "Sky Shot" name and logo are reserved by the author. All artwork,
sounds and names are original; no Riot, Cloud9 or JetBrains logos or assets are used.
Credits: [docs/CREDITS.md](docs/CREDITS.md).