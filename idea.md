# Sky Shot: project brief

Build **Sky Shot**, a fast, booth-ready aim game for Cloud9 events, for Category 3 of the Cloud9 x JetBrains "Sky's
The Limit" Hackathon 2026. A fan plays one 60-second run of three aim drills, puts their initials on a live
leaderboard on a second screen, and leaves. The game resets itself for the next person in line, runs offline all day,
and has a **Beat the Pro** mode that compares the fan's speed to real benchmarks from professional VALORANT matches.
Read this whole brief before starting. It is the only context you get.

You are the conductor agent (Qwen Code) running on a Linux VM, and you drive Junie to write the code. "The owner" is the person who gave you this brief.

## 1. The hackathon

- **Cloud9 x JetBrains: Sky's The Limit Hackathon 2026** (Devpost `cloud9`, cloud9.devpost.com). Submissions close
  **Tue Jan 12 2027, 11:00 AM PT**. Judging Jan 27 to Feb 3; winners about Feb 8. About 3,500 registrants. Online.
- **Category 3: Event Mini Game.** Best of category: $6,000, a GDC 2027 ticket with flight and hotel, a JetBrains All
  Products Pack, GRID media package, Cloud9 gift card. Runner-up: $2,000 plus extras. **Bonus prize** "Best
  AI-Powered Workflow Story": $1,000 (one winner across all categories). A project can win one category prize and one
  bonus prize.
- **Eligibility gate:** the project must be built with at least one JetBrains tool: a JetBrains IDE (IntelliJ IDEA,
  PyCharm, WebStorm, Rider, DataGrip), JetBrains Air (app, IDE plugin, web or CLI) or the AI coding agent Junie. For
  this category the host writes: "Rider is highly recommended for game development." See section 5.
- **Judging criteria:**
  - **Technological Implementation:** "How thoroughly and skillfully does the project use JetBrains tools? Does the
    project reflect genuine effort and a working, non-trivial implementation?"
  - **Design:** "Does the project deliver a complete, coherent product experience, not just a technical proof of
    concept?"
  - **Potential Impact:** "Does the project make a credible, specific case for solving a real problem for a real
    audience, and does the solution actually address that problem based on what's demonstrated?"
  - **Quality of the Idea:** "How creative and novel is the concept and does the project differ from existing
    concepts?"
  - **Presentation:** "Does the video clearly demonstrate the project working end-to-end? Does the pitch communicate
    what problem is solved, who it's for, and why it matters?"
- **Judges** include Cloud9's **senior events manager**, CEO, assistant GM, VP of business development and
  technology, software engineering manager, AI engineer, the League of Legends head coach, and JetBrains engineers and
  marketers. The events manager will judge whether this would really work at a booth.
- **What the host asked for in Category 3 (quoted from the Submission Specifics page):**
  - "Build a fun, engaging, and fast-paced mini-game ... that helps Cloud9 and JetBrains entertain fans at event
    booths." "Easy to pick up, fun to play, and capture the excitement of esports", playable "in just a few minutes
    while waiting in line".
  - "Be Fast & Engaging: A single play session should be quick, ideally under 3 minutes ... 'high replayability' to
    keep the booth line moving."
  - "Be Intuitive & Accessible: Use simple controls (e.g., mouse-only point-and-click, arrow keys, single-button
    mechanics) that anyone can understand instantly with no tutorial. (Think along the lines of an aim-trainer or a
    fast-paced reaction game)."
  - "Be Booth-Ready: ... reset cleanly between players and remain responsive during sustained use."
  - Theme: may draw on Cloud9, JetBrains, VALORANT or League of Legends, but "If you take inspiration from a Riot
    Games title, make the experience your own by using original names, artwork, assets, and presentation rather than
    directly recreating Riot content, and follow Riot Games' applicable developer policies."
  - Next level: "Showcase a Useful Gamer Skill" (a creative aim trainer, a flick-shot tester or a reaction-time
    drill), and "Implement a Local Live Leaderboard ... displayed on a separate monitor at the event booth ... stored
    and updated locally without Wi-Fi is a massive plus."
  - Judges look for "a complete playable loop (start, play, clear ending/score screen)" and proof of "suitability for
    repeated booth use (resetting cleanly between players and remaining responsive during sustained use)."
  - Any data may be used; games may optionally use the official GRID data.
- **Submission needs:** a judge-accessible build (we deploy a website and also document how to run it offline at a
  booth), a public code repository with an open-source LICENSE file at the root (committing `.idea`, `.junie` or
  `.air` folders is encouraged as evidence), a text description that names each JetBrains tool and what it did, a
  methodology write-up, a public YouTube video of **3 minutes or less** showing the gameplay loop, the category, and
  optionally the bonus prize link.

## 2. The product

**The problem.** Booth lines at esports events are long and the wait is dead time. Booth games are often slow to
explain, need staff to reset them, break when the venue Wi-Fi drops, and give fans nothing to come back for.

**The solution.** Sky Shot is a 60-second skill test anyone understands in two seconds: click the targets. It trains a
real competitive skill, shows the result next to a pro benchmark, puts the best scores on a big second screen so the
line starts competing, and never needs staff or Wi-Fi.

### 2.1 The run (mouse only, about 75 seconds door to door)

1. **Attract screen** (shown whenever idle): animated sky, today's top 5, "CLICK TO PLAY". One click starts. No menus
   in the way.
2. **Three 20-second drills, back to back,** with a 3-second animated intro card each (one line of text, no tutorial):
   - **Flick:** targets appear at random spots one at a time, getting smaller. Score by speed and accuracy, with a
     streak bonus.
   - **Reaction:** the screen waits a random delay, then the target flashes; click as fast as possible. A false start
     costs points ("too early!"). Reaction time is shown in milliseconds after each one.
   - **Track:** a target drifts on a smooth, unpredictable path; hold the mouse button while the cursor is on it.
     Score is time on target.
3. **Result screen:** total score, a rank title on a sky scale (for example Haze, Cirrus, Stratus, Cumulus, Storm,
   up to **Cloud 9** for the top tier), the best reaction time, accuracy, and how the fan compares to the pro benchmark
   ("Your reaction: 214 ms. Pro average: 188 ms."). Initials entry: three letters picked with the mouse (an on-screen
   arcade picker; no keyboard needed), with a profanity block list. Then a "you are #4 today" banner.
4. **Auto reset:** back to the attract screen after 15 seconds of no input on the result screen, or one click on
   "NEXT PLAYER". No state leaks between players.

**Game feel matters as much as features:** crisp hit effects, satisfying sounds (generated with the Web Audio API or
original sound files we create), screen shake within taste, readable typography from across the booth, and a steady
60 or more frames per second. Keep input latency low (pointer events, `requestAnimationFrame`, no layout work in the
game loop) and measure it.

### 2.2 Beat the Pro mode (uses the official GRID data)

A second mode, offered on the attract screen: the same drills, but the result screen benchmarks the fan against
professional play. The benchmarks are aggregates computed offline from the GRID VALORANT feeds, for example:
- the median time from first damage to kill in pro duels, by weapon class
- how quickly pro players trade a teammate's death
- the median time to the first kill of a round

Compute these for VCT Americas, Game Changers, Cloud9 and Cloud9 GC. Show them as "Pro average", "Cloud9 average" and
"Cloud9 GC average", never as per-player stats. Translate each benchmark honestly: a duel time is not the same as a
reaction time, so present them side by side with plain wording ("Pros finish a duel in 0.41 s on average"), not as a
false one-to-one comparison. Document the method in `docs/methodology.md`.

If the movement data includes aim or view direction for players at engagement time, explore a "flick angle"
benchmark (the typical angle a pro corrects when an opponent appears) and use it to set the Flick drill's target
spawn distances in Beat the Pro mode. Use it only if it is sound; document the result either way.

### 2.3 Booth operation (judged: "suitability for repeated booth use")

- **Second-screen leaderboard:** `/board` opens a full-screen live leaderboard for a second monitor: today's top 10,
  all-time top 10, the latest score animating in, a QR-free "Play at the booth" footer. It updates instantly from the
  game window through `BroadcastChannel`, and from storage after a reload. No network needed.
- **Local storage:** scores are saved in IndexedDB on the booth PC. A daily board resets at local midnight, or when
  the operator chooses; the all-time board is kept.
- **Offline:** a service worker caches everything after the first load. Document the booth setup in
  `docs/booth-guide.md`:
  1. Open the site once.
  2. Install it as an app (PWA) or run it from a local folder.
  3. Unplug the network.
  4. Open the game window, and open `/board` on the second monitor.
  5. Use kiosk or fullscreen mode, with the browser's kiosk flag documented for Chrome and Edge on Windows.
- **Operator panel:** opened by holding the top-left corner for 3 seconds and entering a 4-digit PIN (set on first
  run). It can reset today's board, remove a score, set the event name shown on the board, toggle sound, export scores
  to CSV, and show health stats (sessions played, frames per second, memory use).
- **Robust:**
  - No right-click menu, no text selection, no scroll bounce, no accidental zoom.
  - The page survives the window losing focus mid-run (the run pauses or ends cleanly).
  - Errors are caught and the game returns to the attract screen instead of freezing.
- **Proof of endurance:** an automated soak test (Playwright) plays at least 500 consecutive simulated runs with
  random inputs. It checks that every run resets to a clean state, that memory stays flat (no growth trend), that
  frame time stays stable, and that the leaderboard stays correct. Commit the script and a summary report
  (`docs/soak-report.md`) with real numbers, and show them in the video and README.

### 2.4 Look and feel, without Riot or brand assets

All original: a sky and cloud world in Cloud9-like blues and whites, abstract targets (glowing orbs or drone-like
shapes), original fonts with suitable licenses (bundled, credited). Do not use Riot names, agents, weapons, maps,
sounds or art. Do not use the Cloud9 or JetBrains logos (their brand guidelines restrict use); the event name on the
board is configurable text set by the operator.

### 2.5 Demo story (the 3-minute video must show this)

A fan walks up (the attract screen), plays a full run (real gameplay recorded with a scripted cursor), sees their
rank and the pro comparison, and enters initials. The second-screen board animates their score in. The game resets
for the next player. Then Beat the Pro mode, the operator panel, the network unplugged, and the soak test numbers.

## 3. Data (GRID, official), for Beat the Pro only

- Clone **github.com/cloud9esports/stl-hackathon-2026-grid-starter** **next to** this repo, never inside it. A sparse
  checkout of `val` and `meta` is enough (add `val-ability-supplements` only if needed). Read its `README.md` and
  `AGENTS.md` in full first.
- **License (proprietary, hackathon use only):** never commit data files or anything derived from them that contains
  the data (decompressed JSONL, extracts, databases, caches, copies of `meta/`). **Aggregate results** (the benchmark
  numbers) are fine to commit and ship. No redistribution, no commercial use, no use after the hackathon. Add the data
  repo's recommended `.gitignore` block and run its `git ls-files` check before every push.
- **AI tools and the data:** the license requires that "If a tool lets you opt out of training on or retaining your
  inputs, you must turn that on." Do this for every tool you control in this VM, and put the owner's part in
  `docs/needs-user.md`.
- **Format facts:** each series is one zstd JSON Lines file of envelopes with `events`. Event types read
  `{actor}-{action}-{target}`, and `!` reverses an earlier event. Full states arrive only at structural moments; merge
  partial states by ID. IDs are strings. Positions are centimetres. Watch the caveats in the data README (rolled-back
  games, invalid series, VCT Americas 2025 movement sampled at 1 Hz).
- **Scale:** stream files and never decompress to disk. A small offline script (`tools/benchmarks/`, Python with
  `uv`) computes the benchmarks into one JSON file of aggregates (`src/data/pro-benchmarks.json`) with sample sizes.
  The game never reads the raw data at runtime.
- **Without the data** the game must still be complete; Beat the Pro is an extra mode.

## 4. Architecture and stack

- A static web game: Vite plus TypeScript strict, rendering with Canvas 2D or WebGL (PixiJS is fine), Web Audio for
  sound, IndexedDB for scores, BroadcastChannel for the second screen, and a service worker for offline play.
  Engine-style structure: a fixed-step game loop, scene state machine (attract, intro, drill, results, initials),
  input layer, and a deterministic random seed per run (so the soak test and the video are reproducible).
- No server, no accounts, no keys, no network after the first load. Deploys as a static site.
- Tests: Vitest for scoring, the state machine, the leaderboard store and the daily reset; Playwright for the full
  loop, the second-screen sync, offline mode, and the soak test.

## 5. JetBrains tooling (judged: "how thoroughly and skillfully does the project use JetBrains tools?")

Use JetBrains tools for real work and leave evidence a judge can check. The owner has a JetBrains **All Products
Pack** (every JetBrains IDE) and **JetBrains AI Ultimate** (AI credits for Junie and Air). Record what worked and what
did not in `docs/build-log.md`.

**Who does the work.** The owner runs this brief in **Qwen Code** (the conductor harness on the VM). Qwen Code sets
up the VM, installs Junie and the other JetBrains tools, and drives **Junie headless** (item 1) so that **Junie writes
the application code** (the game, the leaderboard, the board screen, the benchmark script and the tests). Qwen Code plans the work, writes Junie's task prompts, reviews every diff,
playtests through Playwright, runs the checks, and writes the docs and the video. Qwen Code may make small fixes itself (a typo, a config line,
a failing import), but features and real logic go to Junie, so the JetBrains work is real and visible in the logs.
Junie's model follows the model rule below (Gemini 4 Neon through JetBrains AI, or Fireworks Nexus when the owner says
so or the credits run out). Qwen Code's own model is separate from Junie's and never uses the JetBrains credits.

1. **Junie, the main builder:**
   - **Install:** `curl -fsSL https://junie.jetbrains.com/install.sh | bash`.
   - **Authenticate:** `JUNIE_API_KEY` from `.env`, the owner's personal token tied to the JetBrains AI
     subscription.
   - **Run headless from the repo root:** `junie --trust-project --skip-update-check --model <model>
     --output-format json --log-prompt-usage "<task>"`. Add `--session-id ... --resume` to continue a session.
     `junie --help` and junie.jetbrains.com/docs/parameters.html list every flag.
   - **Model rule, strict:** the JetBrains credits must **never be spent on Claude or any other Anthropic model**.
     - **Model source, in this order:**
       1. **If the owner's prompt names a model source, follow it.** "Neon" means `--model gemini-4-neon` through
          JetBrains AI; "Nexus" means `--model custom:nexus` (see item 5).
       2. Otherwise, use **`gemini-4-neon`** (Gemini 4 Neon) through JetBrains AI while AI credits are available.
       3. When the credits run out, or the owner says so, switch to **`custom:nexus`** (Fireworks Nexus Auto) for
          everything.
     - Always pin the model with `--model` (or `JUNIE_MODEL`). Never run on the default or on a `mix.*` preset
       (`mix.lite`, `mix.normal`, `mix.hard`, `mix.frontier`): JetBrains curates and changes those, and they may use
       Claude.
     - **Forbidden:** `sonnet`, `opus`, `fable` and any other Anthropic model.
     - Run `junie list-models` at stage 0, confirm `gemini-4-neon` is listed, and record the output in
       `docs/build-log.md`. The aliases in Junie's online docs are out of date; trust `list-models`.
     - Junie's internal helper model comes from the same provider as the primary model, so pinning Gemini keeps the
       helpers off Claude.
     - Leave the reasoning effort at its default (`medium`) unless a task clearly needs more (`high` or `xhigh`).
     - Write the model id in every log entry, and check the usage logs to confirm that no Anthropic model was used.
   - **Guidelines:** write Junie's guidelines in `AGENTS.md` at the root (Junie reads it), with domain rules in
     `.junie/rules/` (for example game-loop performance rules and the booth requirements), and commit `.junie/`
     without secrets.
   - **Tasks:** give Junie real, well-scoped features with acceptance tests, for example the fixed-step loop and scene
     machine, each drill, the leaderboard store with daily reset, the second-screen sync, the operator panel, the
     service worker, or the soak test. Run Junie's code review agent on each milestone diff and act on what it finds.
   - **Log:** record every run in `docs/junie-log.md`: date, task, model, session id, files changed, tests, outcome,
     tokens and cost.
2. **JetBrains Air CLI** (routes Junie through the owner's JetBrains account and shows quota and request logs):
   - Install it with `curl -fsSL https://download.jetbrains.com/air-cli/stable/install.sh | bash`, then run
     `air login`.
   - The login needs a browser approval by the owner. If it prints a URL or a code, put it at the top of
     `docs/needs-user.md`, mention it in your reply, and keep working with plain Junie and `JUNIE_API_KEY` meanwhile.
   - Once logged in:
     - Run `air agents add junie` so Junie's requests go through Air.
     - After each milestone, run `air limit` (credits left) and save `air gateway log` metadata to
       `docs/air-usage.md`.
     - Optionally add Google Antigravity (`air agents add agy`, Gemini) for a second opinion on hard problems.
   - **Never connect Claude through Air** (`air agents add claude` is forbidden).
   - Docs: jetbrains.com/help/air/cli-about.html.
3. **JetBrains IDEs on the VM (stage 0, before product code):**
   - The host recommends **Rider** for game development. Install **Rider** and **WebStorm** from
     download.jetbrains.com. The All Products Pack licenses them. Activation needs the owner's JetBrains account: if
     it needs a browser, add it to `docs/needs-user.md` and continue meanwhile.
   - Use Rider as the project's IDE (it includes full TypeScript and web support). Run its command-line inspections
     headless on the TypeScript code; if Rider's command-line tools do not cover TypeScript, use WebStorm's
     `inspect.sh` and say so. Also run the formatter (`format.sh`). Fix the findings, and commit the inspection
     profiles and the shareable `.idea/` files (not workspace or user files).
   - Try to start an IDE headless (the remote development backend, or the IDE under Xvfb) with its **built-in MCP
     server** enabled, and connect Junie and yourself to it as MCP clients. If it works, use the IDE's tools (run
     configurations, inspections, refactorings, search, the JavaScript debugger or profiler for frame-time work) for
     real tasks and log each use.
   - If an IDE runs under Xvfb, record short clips (window only) of Rider showing Sky Shot's code, inspections, run
     configurations and Junie at work, for the video and the bonus write-up (`demo/footage/ide-*.mp4`).
   - Report the outcome of each stage 0 step in your first reply.
4. **Qodana in GitHub Actions** (JetBrains' inspection engine in CI): a workflow with a linter for JavaScript and
   TypeScript (check JetBrains' docs for which Qodana linters are free; if the JavaScript linter needs a paid token,
   say so in `docs/needs-user.md` and run a free linter on `tools/benchmarks/` instead). Keep the report clean and
   commit `qodana.yaml`.
5. **Credits, and Fireworks Nexus as the fallback model source:**
   - AI Ultimate is generous but finite, and the owner will not buy more. Check `air limit` or Junie's usage after
     every milestone, and record it in `docs/air-usage.md`.
   - **Nexus profile.** If `FIREWORKS_API_KEY` is in `.env`, create a Junie custom model profile at stage 0 so the
     fallback is ready: `.junie/models/nexus.json`. Commit it; the key stays an environment reference, never a
     literal: `{"id": "auto", "displayName": "Fireworks Nexus Auto", "providerName": "Fireworks", "baseUrl":
     "https://api.fireworks.ai/inference/v1/chat/completions", "apiType": "OpenAICompletion", "apiKey":
     "${FIREWORKS_API_KEY}"}`.
     - Select it with `--model custom:nexus`.
     - Test it once with a tiny task.
     - Docs: junie.jetbrains.com/docs/custom-llm-models.html and docs.fireworks.ai/nexus/apis-and-sdks.md.
     - Nexus Auto picks a Fireworks open model per turn. Never add Anthropic or OpenAI provider keys to it.
     - Nexus keeps zero data retention, which satisfies the GRID license.
   - **Running on Nexus:** start Junie **without** `JUNIE_API_KEY` in its environment
     (`env -u JUNIE_API_KEY junie --model custom:nexus ...`). That way no JetBrains credits are used and no JetBrains
     built-in model handles helper tasks.
   - **Switch to Nexus** only when:
     - the owner's prompt says so, or
     - the JetBrains credits are exhausted, or Junie returns quota errors.

     Write the switch, its date and the reason in `docs/build-log.md` and `docs/needs-user.md`.
   - **Quality on Nexus:** if Nexus Auto output is weaker on a task (failed tool calls, loops, wrong edits), break the
     task into smaller steps with tighter acceptance tests, and review its diffs more strictly.
   - **When Nexus pauses:** Nexus Pro has a usage cap that pauses until its window resets. If that happens, wait for
     the reset (or until the owner says the credits are back), and note it in the build log. Never buy anything.
6. **Data license:** turn off every option in JetBrains tools that shares or retains inputs for training (the GRID
   license requires it).
7. **The record:** `docs/jetbrains.md` lists every JetBrains tool used, what it did, and links to the evidence:
   - commits written by Junie, `.junie/` and `docs/junie-log.md`
   - Air usage logs
   - `.idea/` and inspection reports
   - Qodana runs
   - IDE MCP calls and IDE footage

   This feeds the README, the Devpost "which JetBrains tools and what each did" answer, and the bonus prize
   write-up. Every claim must be true and match the logs.

## 6. The VM: needs and limits

- **Needs:**
  - Linux with at least 16 GB of RAM and 40 GB of free disk, with long-running jobs allowed.
  - Network access to:
    - **Code and packages:** github.com, raw.githubusercontent.com, registry.npmjs.org, pypi.org,
      files.pythonhosted.org
    - **JetBrains:** download.jetbrains.com, download-cdn.jetbrains.com, plugins.jetbrains.com,
      junie.jetbrains.com, account.jetbrains.com, and the JetBrains AI endpoints Junie and Air call (*.jetbrains.com,
      *.jetbrains.ai)
    - **Second model source:** api.fireworks.ai (Fireworks Nexus, for Junie's custom model profile)
    - **Narration:** api.elevenlabs.io

  The harness's own model provider (for example Fireworks Nexus) is the owner's choice and outside this brief.

  If something essential is blocked, say so in your first reply and continue with what works.
- **You cannot deploy.** The owner's local session deploys the game to Vercel from `docs/deploy.md` (exact build
  command, output directory, no environment variables needed) and sends you the URL. Then update the README, docs and
  video plan with it.
- **Keys** in the paste file go in `.env` (git-ignored) and nowhere else: never committed, printed, put in a URL, a
  log, a screenshot or a video frame.

## 7. Engineering rules

- Git identity: `chinesepowered <22500229+chinesepowered@users.noreply.github.com>` for every commit, including any
  commits Junie makes (set it in the repo config). No Co-Authored-By lines. Work on `main`; commit and push after
  every working milestone. Do not leave extra branches on the remote.
- Build, type check, lint and tests pass before every push. TypeScript strict, no type casts.
- No em dashes anywhere: UI copy, docs, README, Devpost text, commit messages.
- Before every push, scan the whole history for keys and for data files (section 3).
- Never use Vercel Blob, Vercel KV or any hosted storage: the owner's Blob quota is used up. Everything ships as static
  files in the build output, and per-user state lives in the browser.
- Keep `docs/build-log.md` (decisions, problems, what was verified) and `docs/needs-user.md` (only things that need
  the owner), newest first.
- No analytics, no third-party scripts, no external fonts or assets at runtime (bundle everything).
- Accessibility: high-contrast targets, a color-blind-safe palette, a reduced-motion option for screen shake in the
  operator panel, readable text at booth distance.
- License: AGPL-3.0 (already in the repo). Add a short trademark note in the README: "Sky Shot" name and logo are
  reserved by the author. Credit third-party libraries, fonts and sounds in `docs/CREDITS.md`. For Beat the Pro, add
  the attribution from the data repo's license section ("Match data is provided by GRID. This project is not endorsed
  by Riot Games.").

## 8. Deliverables

1. The game, the board screen, the operator panel, the benchmark script, and tests (unit, end-to-end, soak).
2. `README.md` written for the judges. The owner's rule for every README: "make the readme.md for the judges. 3-4
   sentence description of our project. the problem we're solving and our solution. summary table of sponsors used.
   detailed section for each sponsor. maybe an architecture diagram somewhere too. it should pitch our project well to
   judges reading." Here the "sponsors" are JetBrains (each tool separately: Junie, Air CLI, Rider and WebStorm with
   their MCP server, Qodana), GRID data (Beat the Pro), and the Cloud9 booth experience. Use a table, a section per
   item, and a Mermaid architecture diagram. The live URL and the video link go on their own line near the top. **No
   caveats** in the README or Devpost text; caveats belong in `docs/build-log.md`. Keep every claim true and lead with
   the strongest measured results (soak test numbers, frame rate, session length).
3. `docs/methodology.md`: the host requires a methodology write-up. Cover the design goals and how each booth
   requirement is met, the scoring design and tuning, latency and performance measurements, the soak test, and the
   Beat the Pro benchmark method with sample sizes.
4. `docs/devpost.md`, ready to paste: project name, tagline (200 characters at most), the description in the
   README's order, the "which JetBrains tools and what each did" answer, the methodology summary, "built with" tags,
   and testing instructions for judges (including how to open `/board` and the operator panel PIN for judging).
5. `docs/booth-guide.md` (one page an events team can follow) and `docs/soak-report.md`.
6. `AI_SHOWCASE.md`, the bonus prize entry: how AI and JetBrains tools built this project. Cover Qwen Code as the
   conductor and Junie as the main builder on a VM, driven headless and routed through Air CLI, plus Rider and its MCP tools and Qodana. Say what
   each one solved, give real numbers from the logs (tasks, commits, tests, credits), and say what a human decided.
   Honest and specific.
7. `docs/screenshots/`: 5 or 6 PNGs at 1920x1080 (attract screen, each drill, result with pro comparison, the board
   screen, the operator panel).
8. **The demo video, 3:00 at most** (aim for 2:30):
   - **Script:** `demo/script.md` with a shot list and narration following section 2.5. Open with the problem in one
     sentence, end with why it works at a Cloud9 booth.
   - **Footage:** record with Playwright against the deployed site at 1920x1080 (game window and board window as
     separate page recordings, composed side by side where useful), using a visible fake cursor. Record only the app
     pages, never a desktop capture. Add an IDE or Junie clip of 5 to 10 seconds if available.
   - **Narration:** ElevenLabs, voice **Jessica `cgSgspJ2msm6clMCkdW9`, a young female narrator**. Always this
     young female voice; never a male voice. Use the key in `.env`. Game sounds stay under the narration.
   - **Captions:** burned in. Every caption must have the matching narration audible at that moment. Transcribe the
     final render and check each caption window before calling it done.
   - **Output:** `demo/video.mp4` (H.264, AAC), plus `demo/thumbnail.png` at 1280x720.
   - Rendered media is git-ignored: keep the scripts and the lines in git, and put the mp4 in a GitHub release.
9. A short vertical video (9:16, 45 to 60 s, same narrator) for the bonus prize showing the AI workflow (Junie runs,
   Rider, playtests). `demo/ai-workflow.mp4`.
10. `docs/CREDITS.md`, `docs/data-policy.md`, `docs/jetbrains.md`, `docs/deploy.md`, `LICENSE`.

## 9. Order of work and the quality bar

The goal is to **win Category 3**, not just submit. Quality beats speed. The only date is the hard deadline:
Tue Jan 12 2027, 11:00 AM PT.

Stages, in order:
1. Stage 0: VM, Junie, Air, IDEs.
2. The core loop and one drill that feels great.
3. All three drills, results and initials.
4. The leaderboard and second screen.
5. Offline mode and the operator panel.
6. The soak test.
7. Beat the Pro benchmarks.
8. Polish of game feel.
9. The owner deploys.
10. Docs, screenshots, AI showcase and videos.

Playtest constantly: record short Playwright clips of each drill, watch them, and tune until the game is fun, fair
and readable at a glance.

Before calling the work done, review it as the judges would, and improve until each answer is a clear yes:
- **Events manager:** would Cloud9's events manager put this at a booth tomorrow?
- **First play:** would a first-time fan get it with no explanation and want another go?
- **Endurance:** does it survive a full day with no staff?
- **JetBrains:** is the JetBrains work real and visible?
- **Video:** does the video sell it in under 3 minutes?

Write the review in `docs/self-review.md`, scored against the five judging criteria. Fix the weakest criterion first.
