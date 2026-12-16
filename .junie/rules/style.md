# Code and content style
- TypeScript strict; types model the domain (Scene, Drill, RunState, ScoreEntry). No casts; narrow with guards.
- Small modules with one concern; pure logic (scoring, rng, leaderboard math, benchmarks) separated from DOM/canvas.
- Every scoring rule, state-machine transition and store behavior gets a Vitest test.
- UI copy: short, plain, friendly; no em dashes; no tutorial paragraphs (one line per intro card).
- Fonts bundled locally (OFL or similar license), credited in docs/CREDITS.md. No runtime font fetches.
- Sky palette: deep blues to white; targets glow; keep contrast AA against background at all times.
