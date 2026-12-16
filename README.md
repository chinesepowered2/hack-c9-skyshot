# Sky Shot

A 60-second aim test for Cloud9 event booths, built for the Cloud9 x JetBrains hackathon 2026
(Category 3: booth-ready fan game). Three 20-second drills (Flick, Reaction, Track), an arcade
rank up to Cloud 9, a live second-screen leaderboard, a "Beat the Pro" mode benchmarked against
aggregates of official GRID pro data, and full offline operation after one load.

Mouse only. No accounts, no network at runtime, no staff resets. Built to survive a booth line:
60 fps, sub-10 ms input handling, auto-reset between players, errors recover to the attract screen.

## Status

In active hackathon development. Live now: the full 60-second run (Flick, Reaction, Track) with
sound, effects and seeded determinism; results/initials, leaderboards, Beat the Pro and offline
mode are landing milestone by milestone (see docs/build-log.md).

## Play it locally

```bash
pnpm install
pnpm dev        # dev server
# or the production build:
pnpm build && pnpm preview
```

Open the printed URL, click anywhere, play. Append `?seed=1234` for a deterministic run.

## How it was built

Junie (JetBrains' coding agent) wrote the application code headless on Fireworks Nexus; a conductor
(Qwen Code) planned tasks, reviewed every diff, ran the checks and wrote the docs. JetBrains Rider
and WebStorm ran on the build VM with their MCP servers wired into the agent loop: Junie inspects
its own changed files through WebStorm before finishing a task, and the IDE formatter is kept
idempotent with the committed .editorconfig. Evidence: docs/junie-log.md, docs/jetbrains.md,
docs/build-log.md.

## Checks

```bash
pnpm typecheck && pnpm lint && pnpm test && pnpm build && pnpm test:e2e
```

CI runs the same on every push to main (.github/workflows/ci.yml).

## Data and honesty

"Beat the Pro" numbers are bucket-level aggregates computed offline from GRID's official VALORANT
feeds (VCT Americas, Game Changers, Cloud9, Cloud9 GC). Raw data never enters this repository;
the method and its limits are documented in docs/methodology.md and docs/data-policy.md.

Match data is provided by GRID. This project is not endorsed by Riot Games.

## License

AGPL-3.0 (see LICENSE). All artwork, sounds and names are original; no Riot, Cloud9 or JetBrains
logos or assets are used.