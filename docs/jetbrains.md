# JetBrains tooling: how it was used

Evidence trail for the JetBrains half of the hackathon. Junie's per-run log lives in
docs/junie-log.md; Air usage in docs/air-usage.md. This file covers the IDEs and their MCP servers.

## IDEs

| Tool | Version | Role |
| --- | --- | --- |
| JetBrains Rider | 2026.3.1 (build 263) | Project IDE on the VM, hosts one MCP server for agent tooling |
| WebStorm | 2026.3.1 (build 263.8311.213) | TypeScript inspections and formatting via MCP and CLI |
| Junie CLI | 26.12.2 (4327.4) | Headless coding agent, Fireworks Nexus only (custom:nexus) |
| Air CLI | 3.2.0 | Installed; skipped by owner decision (docs/air-usage.md) |

Both IDEs run on free 30-day trials activated on the VM (valid through January 14, 2027),
so the project builds without spending owner subscription seats. They run headless under
Xvfb at 1920x1080 with software rendering; screenshots and clips for the videos are
captured from the same sessions.

## MCP servers (IDE > agent integration)

Enabled via Settings > AI > MCP Server in both IDEs (security confirmation accepted).

| Server | Endpoint | Protocol | Tools exposed |
| --- | --- | --- | --- |
| Rider | http://127.0.0.1:64342/stream (and /sse) | MCP streamable HTTP | 126 |
| WebStorm | http://127.0.0.1:64542/stream (and /sse) | MCP streamable HTTP | 61 |

Local connections are tokenless: the client sends the `IJ_MCP_SERVER_PROJECT_PATH`
header naming the project root. Verified from a CLI MCP client on 2026-12-16T01:19Z with
initialize + notifications/initialized + tools/list against both servers.

Highlights actually used in this project (full call log below):

- WebStorm: `get_file_problems` (per-file inspection findings), `lint_files`,
  `reformat_file`, `get_project_modules`, `list_directory_tree`, `search_symbol`.
- Rider: shared inspection/refactor tools, run configurations, terminal execution.

## Junie wiring

`~/.junie/mcp/mcp.json` (user scope on the VM, intentionally not committed) registers the
servers with their project-path headers, so Junie can call IDE tools during tasks. Keeping
this out of the repo means a judge's checkout never inherits dead localhost addresses.
The IDE's Auto-Configure Junie button claimed success but did not modify the file, so the
conductor maintains it directly (verified twice). With both servers registered Junie
reported "Too many MCP tools (187)" (126 + 61), so Junie's config keeps WebStorm only
(61 tools, the right set for this TS codebase); Rider stays available to the conductor.

## Call log

Every MCP call made by the conductor or verified for Junie is appended to
`~/.capy/work/ide-mcp-calls.jsonl` on the VM (timestamp, port, method, tool, args).
Milestone summaries are added here as the build progresses.

### 2026-12-16 Stage 0
- 01:19Z tools/list on Rider (64342): 126 tools.
- 01:19Z tools/list on WebStorm (64542): 61 tools.

### 2026-12-16 Milestone 1 (scaffold + engine, Junie task 1)
- 01:25Z WebStorm `lint_files` over all 21 TS files (src, tests, e2e), min severity
  warning: **0 findings**.
- 01:26Z WebStorm `reformat_file` over the same files: first pass exposed a style clash
  (IDE defaults are 4-space). Fixed by committing `.editorconfig` (2-space, single quotes,
  brace spacing via ij_ properties). After IDE sync, a second `reformat_file` pass produced
  a **zero-diff**: the IDE formatter is idempotent on the committed style.
- Shared IDE config committed: `.editorconfig`, `.idea/` code style flag, Git mapping,
  and the SkyShot inspection profile.
- 01:33Z Junie task 2 proved the Junie-side integration: it ran
  `webstorm/get_project_modules` and `webstorm/get_file_problems` (src/main.ts, 0 findings)
  through its MCP client, read-only, 8 model calls. Workflow requirement from the flick
  task onward: Junie runs WebStorm `get_file_problems` on its own changed files before
  finishing.

### 2026-12-16 Milestone 2 (Flick drill, Junie task 3)
- Junie itself called WebStorm `get_file_problems` on 18 changed files and `lint_files` once
  during the task, all clean: the IDE is now part of the agent's own quality loop, not just the
  conductor's gate.
- Conductor `reformat_file` pass: 3 files wrapped at the 100-char style limit, all checks green
  after, and a second pass confirmed zero diff (idempotent formatter).

### 2026-12-16 Milestone 3 (Reaction + Track + full run, Junie task 5)
- Task 5a hit Junie's default 150-step cap mid-task (298 model calls; the model spent roughly
  90 steps re-reading known files). Implementation landed and typecheck + lint passed, but no
  tests had run. Lesson recorded: resume with --session-id + --resume and a tight
  "no re-exploration" prompt, and raise --max-steps for large tasks.
- Resumed run 5b (--max-steps 200) finished in 230 s and ~100 further calls: 87 unit tests,
  3 e2e, WebStorm get_file_problems on every changed file (0 findings). Its track-path speed
  test caught a real bug (initial-position wobble teleport) which Junie fixed before finishing.
- Conductor gate: lint_files over the 20 changed/new TS files, 0 findings; reformat_file passes
  now reach a fixed point (third pass byte-identical), .editorconfig style stable.

### 2026-12-16 Milestone 4 (results flow + benchmarks, Junie tasks 6, 4)
- Junie's in-loop get_file_problems: clean on all 18 changed TS files (task 6b); task 4 changed
  only Python, honestly reported as outside the WebStorm project (Qodana python-community in CI
  covers it instead).
- Conductor gate: lint_files 0 findings, reformat second pass byte-identical.
- Step-cap recurrence on a fresh session (6a) confirmed the recovery playbook: resume with
  --session-id + --resume and a no-re-exploration prompt; new task prompts now include explicit
  read-once file lists. fps re-measured after the CPU-sharing corpus run: 59.4 fps, p95 0.2 ms.

### 2026-12-16 Milestone 5 (leaderboard + second screen, Junie task 7)
- Junie in-loop: get_file_problems clean on all changed TS, lint_files clean on the new
  CSS/HTML too. Conductor: lint_files 0 findings on 14 files (including the untracked
  src/board/ modules, which needed explicit enumeration), reformat second pass byte-identical.
- Read-once prompt budget: first fresh-session task without a step-cap hit (260 calls).

### 2026-12-16 Milestone 6 (Beat-the-Pro data, Junie task 10)
- Junie ran WebStorm lint_files itself mid-task (clean). Conductor gate: 0 findings on the
  6 changed TS files, reformat pass 1 changed zero bytes (first task already IDE-canonical).

### 2026-12-16 Milestone 7 (operator + PWA, Junie task 8)
- Junie used WebStorm MCP mid-task (get_file_problems per new module, lint_files) and caught
  a non-null assertion its own lint run flagged; fixed without touching rules. Conductor:
  lint_files 0 findings on all 29 files (TS, CSS, HTML, sw.js, icons script), two-pass
  reformat changed zero bytes.

## Inspections and formatting policy

TypeScript is inspected with WebStorm (Rider's TS support is the same platform, but the
WebStorm profile is the canonical one for this JS/TS codebase). After each milestone the
conductor runs IDE inspections over the changed files, fixes findings, and commits the
shareable .idea files and the inspection profile. CI additionally runs Qodana Community
for Python on tools/benchmarks (qodana-js needs a paid token, see docs/needs-user.md).