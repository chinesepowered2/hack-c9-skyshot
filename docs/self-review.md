# Self review: Sky Shot against the judging criteria

Checkpoint review after the twelve build milestones and the final 500-run soak on the final
balance, updated after the media pass. Method: a dedicated read-only review-agent session
(docs/review.md), the conductor's independent full-suite reruns at every milestone, measured
soak data (docs/soak-report.md) and direct evidence for every claim below. Scores out of 10.
The weakest criterion is fixed first, per the brief.

## Technological Implementation: 9/10

Every line of application code was written by Junie, headless, on Fireworks Nexus only:
14 sessions, 3294 model calls, every attempt including failures logged with tokens in
docs/junie-log.md. WebStorm and Rider were not decoration: Junie called their MCP inspection
tools on its own diffs inside its task loop, and the conductor gates every milestone on a
formatter fixed point plus a full independent rerun of typecheck, lint, 137 unit tests,
11 Playwright e2e and 56 pipeline tests. Qodana gates the Python pipeline in CI at a zero
problem threshold. The game itself is hand-rolled Canvas 2D, Web Audio, IndexedDB,
BroadcastChannel and a self-written service worker, strict TypeScript with no type
assertions anywhere, zero runtime network calls.
Points off: full Qodana JS/TS analysis needs a paid token (owner item in docs/needs-user.md,
the free Python gate covers the pipeline); Air was skipped by an explicit owner decision,
documented in docs/air-usage.md rather than silently dropped.

## Design: 8/10

A complete product loop, not a demo: attract screen with live top 5, three drills inside a
choreographed 60-second run, one results card with the rank reveal and the Beat-the-Pro
comparison, initials entry, a live second screen, an operator panel with PIN, reset, CSV
export and health stats, full offline support, sound with mute, reduced-motion support.
One weather identity carries from the Haze-to-Cloud-9 ladder to every screen's copy.
Points off, stated honestly: game feel has been verified by bots, assertions and
screenshots, not human hands. The balance pass was tuned on measured bot samples (track
coverage curve, sample mean moved 4832 to 6223), but no human playtest has happened; that
is the main residual risk in this criterion.

## Potential Impact: 8/10

The problem is specific and real: dead time in Cloud9 booth and watch-party lines. The
audience is a fan who has sixty seconds and a mouse or a thumb. The solution addresses it
end to end: the attract loop sells the game to the queue, a run needs no explanation beyond
the on-screen drill instructions, the second screen turns waiting into spectating, and the
operator panel plus offline PWA means no staff babysitting. Endurance is demonstrated, not
claimed: 500 consecutive full runs on the final production build with zero failures, zero
console errors and flat memory (500/500, fps min 59.6, input latency avg 7.6 ms, heap slope
-0.00 MB per 100 runs, board untouched in all 500 probes).
Points off: no real-event booth shakedown yet. The public build is live at
https://hack-c9-skyshot.vercel.app; booth setup stays owner-side with docs/deploy.md,
docs/booth-guide.md and kiosk flags verified on a real Chrome.

## Quality of the Idea: 8/10

Aim trainers exist. What is different here: the bar is real. "Can you beat a pro" is backed
by 833 in-scope GRID series (237,666 player kills in the largest circuit bucket), aggregated
on the build machine with a published methodology and an independent cross-check, not a
made-up number.
The Cloud9 identity is the game's own ladder: the top rank is literally Cloud 9. The
second-screen scoreboard makes a solo sixty-second game into a crowd moment.
Points off: the core genre is established; the novelty is the honest pro-data benchmark and
the booth packaging, not a brand-new mechanic.

## Presentation: 8/10 after the media pass (was 5/10, the weakest, fixed first)

Shipped: the 2:34 demo and the 0:47 vertical AI-workflow video, both public on YouTube with
Jessica narration, real game audio, burned captions verified against faster-whisper
transcripts of the final renders (ordered token match 99.4% horizontal, 100% vertical; the
single residual is the ASR hearing "e-sports" for "esports", confirmed by hand). Footage is
app-pages-only with a scripted visible cursor, plus genuine live recordings of the GRID
pipeline streaming and a real Junie json-stream session (run 13). Six final 1920x1080
screenshots are committed in docs/screenshots and linked from the README.
The build is live at https://hack-c9-skyshot.vercel.app (deployed by the owner on 2026-12-17).
Remaining gap: no human playtest yet (recorded under Design).

## The brief's five questions

- Events manager: yes. Operator guide, PIN panel, reset, export, health, offline and a soak
  receipt; the demo video doubles as a staff briefing aid.
- First play: almost certainly yes (per-drill instructions, one input, instant feedback),
  but honestly unproven by a human first-timer.
- Endurance: yes, demonstrated on 500 consecutive runs, flat heap, no leaks, board untouched
  by test runs.
- JetBrains: yes and visible: Junie logs with failures, IDE MCP receipts, Qodana gate in CI,
  Rider usage documented, zero credit spend on the owner's chosen model route.
- Video: yes. 2:34 end-to-end demo plus a 47-second build story, both captioned and
  transcript-verified, public on YouTube, with the AI-workflow video submitted for the
  bonus prize.