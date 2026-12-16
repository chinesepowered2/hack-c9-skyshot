# Self review: Sky Shot against the judging criteria

Checkpoint review after the twelve build milestones, written while the final 500-run soak
re-runs on the final balance. Method: a dedicated read-only review-agent session
(docs/review.md), the conductor's independent full-suite reruns at every milestone, measured
soak data (docs/soak-report.md) and direct evidence for every claim below. Scores out of 10.
The weakest criterion is fixed first, per the brief.

## Technological Implementation: 9/10

Every line of application code was written by Junie, headless, on Fireworks Nexus only:
13 sessions, 3285 model calls, every attempt including failures logged with tokens in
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
claimed: 500 consecutive full runs on the production build with zero failures, zero console
errors and flat memory (first soak passed 500/500; the final-balance rerun is in flight and
its numbers will be reconciled into this doc and the report before delivery).
Points off: no real booth deployment yet. Deployment is owner-side and fully prepared:
docs/deploy.md, docs/booth-guide.md, kiosk flags verified on a real Chrome.

## Quality of the Idea: 8/10

Aim trainers exist. What is different here: the bar is real. "Can you beat a pro" is backed
by 275,998 professional kills across 833 in-scope GRID series, aggregated on the build
machine with a published methodology and an independent cross-check, not a made-up number.
The Cloud9 identity is the game's own ladder: the top rank is literally Cloud 9. The
second-screen scoreboard makes a solo sixty-second game into a crowd moment.
Points off: the core genre is established; the novelty is the honest pro-data benchmark and
the booth packaging, not a brand-new mechanic.

## Presentation: 5/10 at this checkpoint, the weakest criterion, fixed first

Done: judge-facing README, devpost draft with testing instructions, committed shot list and
exact narration lines (demo/script.md) with every spoken number verified against the
shipped aggregates, raw footage banked (live Junie terminal, corpus streaming, soak
progress). Missing at this checkpoint: the final demo video, the vertical AI-workflow
video, final screenshots of the final UI, and the live URL (owner-side deploy).
Fix order, already scheduled: finish the final soak, capture all scenes on the final build
at normal speed with the scripted cursor, record narration (ElevenLabs Jessica), burn
captions and verify them against a transcript of the render, cut both videos, ship them via
a GitHub release, recapture docs/screenshots at 1920x1080, add the video line to the README
top, and the live URL line once the owner deploys.

## The brief's five questions

- Events manager: yes. Operator guide, PIN panel, reset, export, health, offline and a soak
  receipt; the remaining nicety is the video as a staff briefing aid.
- First play: almost certainly yes (per-drill instructions, one input, instant feedback),
  but honestly unproven by a human first-timer.
- Endurance: yes, demonstrated on 500 consecutive runs, flat heap, no leaks, board untouched
  by test runs.
- JetBrains: yes and visible: Junie logs with failures, IDE MCP receipts, Qodana gate in CI,
  Rider usage documented, zero credit spend on the owner's chosen model route.
- Video: not yet, which is exactly why Presentation is being fixed first.