# Junie run log

Every Junie run, newest first. Model is custom:nexus (Fireworks Nexus Auto) unless noted; runs started with
env -u JUNIE_API_KEY so no JetBrains credits are used.

| # | Date (UTC) | Task | Model | Session | Files changed | Tests | Outcome | Tokens / cost |
|---|------------|------|-------|---------|---------------|-------|---------|---------------|
| 0 | 2026-12-16 00:38 | Stage 0 Nexus smoke test: create .env.example | custom:nexus (Fireworks auto) | session-261216-003816-1gc0 | .env.example (new) | n/a, text file | Success in 8 s, 5 model calls, correct content, no secrets | 14079 in (12036 cached) / 734 out, cost field 0 (custom provider) |
| 1 | 2026-12-16 01:05-01:24 | Task 1: scaffold + core engine (Vite 7, TS strict, 120 Hz loop, scene machine, attract scene, tests) | custom:nexus (Fireworks auto) | session-261216-010530-ghc8 | 31 new files (configs, src/engine, src/scenes, tests, e2e) | 38 unit + 1 e2e pass; typecheck/lint/build clean | Success in 18 m 51 s, 154 calls. Verified independently by conductor incl. 60 fps / p95 0.3 ms headless. Junie logged "Too many MCP tools (187)" with both IDE servers registered; config trimmed to webstorm only for next runs | 537817 in + 6511761 cached / 71519 out, cost field 0 (custom provider) |
