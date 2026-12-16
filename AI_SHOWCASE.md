# AI showcase: how Sky Shot was built

Sky Shot is a two-agent build: a conductor (planning, review, verification, docs, media) and
Junie, JetBrains' coding agent, running headless on Fireworks Nexus for every application-code
task. No human wrote the game code; the owner set direction and made the product calls.

## The loop

1. The conductor reads the brief, explores constraints first-hand (data schema, licenses,
   tooling), and writes a task prompt with acceptance criteria, hard rules and a required
   workflow (checks, IDE inspections, screenshots, summary).
2. Junie runs headless: `junie --model custom:nexus --share-anonymous-statistics=false
   --output-format json --log-prompt-usage`. `JUNIE_API_KEY` is removed from its environment,
   so every model call, including helper prompts, goes to Fireworks Nexus. JetBrains AI
   credits stayed at zero for the whole build.
3. WebStorm and Rider run on the same VM and expose their MCP servers to Junie. Inside its
   own task loop Junie calls `get_file_problems` and `lint_files` on the files it changed and
   fixes findings before declaring done: the IDE is part of the agent's quality loop, not
   just a human tool afterwards.
4. The conductor independently re-runs the full gate (typecheck, lint, Vitest, build,
   Playwright), runs WebStorm `lint_files` plus a `reformat_file` idempotency check
   (a committed .editorconfig makes the IDE formatter a fixed point), reviews every diff,
   scans for secrets/em dashes/raw data, then commits and pushes to main. CI repeats the
   whole gate on every push.

## Receipts

- docs/junie-log.md: every run with session id, model, tokens, outcome, including failures
  (an invalid --effort flag, a 150-step cap hit) and how they were recovered (session resume
  with a tighter prompt).
- docs/jetbrains.md: IDE-side evidence, inspection counts, formatter policy.
- docs/build-log.md: decisions and independently measured numbers (fps, frame p95, input
  latency) per milestone.
- A machine-readable MCP call log from the conductor's own IDE calls
  (~/.capy/work/ide-mcp-calls.jsonl on the build VM, summarized in the docs).

## Trust, but verify: the data pipeline

For the GRID pro benchmarks the conductor did not trust the agent's summary. It wrote its own
independent Python "golden" implementation over the first three series first, discovered that
over half of pro rifle duels are single-tick one-taps (so a naive median duel time is 0 ms and
would be a dishonest benchmark), amended the methodology and the task prompt to require
instakill fractions plus a nonzero-duel distribution, and then checked Junie's pipeline output
against the golden numbers before shipping aggregates. Only aggregates ship; raw GRID data
never enters the repo.

## What the agent caught on its own

Junie's generated track-path speed test (bounds and velocity over 10k simulated steps) caught
a real start-of-path teleport in its own implementation, and Junie fixed it inside the same
resumed session before handing back. Tests written by the agent, catching the agent's bugs,
verified again by the conductor.

## Why this setup

- Headless + JSON output makes every run reproducible, scriptable and auditable.
- Fireworks Nexus only: one model source, no data retention, no vendor credit burn
  (an owner decision, recorded as an override of the brief's default).
- IDE MCP keeps a professional inspection/formatting bar without a human in the IDE.
- Two-agent separation means no diff is merged by its author.