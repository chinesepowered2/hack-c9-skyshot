# Sky Shot: agent guidelines

Sky Shot is a booth-ready 60-second aim game for Cloud9 events (Cloud9 x JetBrains hackathon 2026, Category 3).
Read idea.md for the full brief. You (Junie) write the application code. Qwen Code, the conductor, plans tasks,
reviews every diff, runs the checks and writes the docs.

## Stack
- Vite + TypeScript (strict), Canvas 2D rendering, Web Audio sound, IndexedDB storage,
  BroadcastChannel second screen, service worker offline. No UI framework, no runtime network calls.
- Package manager: pnpm. Tests: Vitest (unit) and Playwright (e2e + soak).
- Source in src/, e2e in e2e/, benchmark tooling in tools/benchmarks/ (Python, uv).

## Commands (run before you call a task done)
- pnpm install
- pnpm typecheck (tsc --noEmit, strict)
- pnpm lint
- pnpm test (Vitest)
- pnpm build
- pnpm test:e2e (Playwright, when e2e exists)

## Hard rules
- Never read, print, copy or commit .env or any API key. Keys never appear in code, docs, URLs or logs.
- Never copy GRID data (stl-hackathon-2026-grid-starter/, *.zst, *.jsonl, extracts, caches) into this repo.
  The game only reads the aggregate file src/data/pro-benchmarks.json. See .junie/rules/data.md.
- TypeScript strict. No type assertions (as), no any, no non-null assertions (!) to silence errors. as const is fine.
- No em dashes anywhere (code, UI copy, docs, commit text). Use commas, colons or periods.
- No analytics, no third-party scripts, no external fonts or assets at runtime. Bundle everything.
- All artwork, names and sounds are original. No Riot, Cloud9 or JetBrains logos or assets.
- Do not run git commit or git push. Leave changes in the working tree for conductor review.
- Read .junie/rules/ before writing game code: game-loop.md, booth.md, style.md, data.md.
