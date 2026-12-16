# Sky Shot demo video script

Target 2:30, hard cap 3:00. 1920x1080. Narration: ElevenLabs, Jessica
(cgSgspJ2msm6clMCkdW9). Captions are burned in and must match the narration audible in the
same window. Game audio ducks under narration. Footage: scripted page recordings of the app
only, visible fake cursor, plus one short Junie terminal clip.

## Shot list and narration

| # | Window | Shot | Narration (exact lines) |
| --- | --- | --- | --- |
| 1 | 0:00-0:14 | Attract screen: logo, top 5, the "Can you?" line | Booth lines are long. Attention spans are short. Sky Shot turns the wait into a sixty second esports moment. |
| 2 | 0:14-0:42 | Flick drill: cursor snapping to targets, streak counter climbing, one miss resetting it | Three drills. Flick: snap to the target. Streaks multiply your score, one miss resets them. Every click is measured, so your rank is honest. |
| 3 | 0:42-1:04 | Reaction drill: wait, flash, click; one false start shown | Reaction: wait for the flash. Jump early and it costs you. The clock never lies. |
| 4 | 1:04-1:24 | Track drill: cursor holding the drifting target, coverage bar filling | Track: stay on the mover. Smooth beats twitchy, and holding on pays exponentially. |
| 5 | 1:24-1:52 | Results card: score, rank reveal, Beat-the-Pro chips switching circuits | One card. Your rank on a nine step cloud ladder, and a real benchmark: two hundred seventy six thousand pro kills from eight hundred thirty three series, distilled on this machine. Pros end fifty three percent of rifle duels in one shot. The rest take about a quarter second. Can you? |
| 6 | 1:52-2:06 | Initials entry, then the second screen: new row animating onto the board | Tag your initials. The leaderboard updates live on the second screen next to the booth. |
| 7 | 2:06-2:18 | Operator panel: corner hold, PIN keypad, reset, CSV export | Operators get a hidden panel: PIN lock, one tap reset, CSV export, live health stats. No staff babysitting. |
| 8 | 2:18-2:30 | DevTools offline toggle, reload, game runs; Junie terminal clip 2 s; end card | It runs fully offline, all day: five hundred test runs, zero errors, sixty frames per second. Built end to end by JetBrains Junie, verified by WebStorm, Rider and Qodana. Sky Shot. See you at the booth. |

Number check, done before VO: beat 5 figures verified against the shipped aggregates.
Kills: 38,332 (americas) + 237,666 (gc) = 275,998 unique pro kills (Cloud9 buckets are
subsets of their tour buckets, never added again), spoken rounded to 276 thousand.
Series: 106 + 688 tour series used + 39 skipped = 833 in scope, per docs/benchmark-report.md
and the overlap rule in docs/methodology.md. Rifle copy matches the JSON-derived game copy.

## Vertical AI-workflow video, 45-60 s, 1080x1920, same narrator

| Window | Shot | Narration |
| --- | --- | --- |
| 0:00-0:08 | idea.md brief, conductor plan | One brief. One conductor agent. One coding agent: JetBrains Junie, headless, on Fireworks Nexus. |
| 0:08-0:22 | Junie terminal footage, task list, IDE inspections | Every feature written by Junie. Every diff inspected by WebStorm through its MCP server. Every milestone re verified by the conductor. |
| 0:22-0:36 | Corpus streaming footage, Qodana CI green | Even the pro benchmarks were streamed from eight hundred thirty three GRID series and cross checked by an independent implementation. |
| 0:36-0:52 | Soak progress footage, finished game flashes, end card | Five hundred consecutive test runs. Zero errors. Flat memory. Zero JetBrains credits spent. The full receipts are in the repo. Sky Shot. |

## Production checklist
1. Capture after final balance (done): scripted pages at normal speed with seed, fake cursor.
2. Generate VO per beat, measure real durations, adjust windows to the audio (never the reverse).
3. Mix: narration 1.0, game audio about 0.25, loudnorm.
4. Burn captions from these exact lines; transcribe the final render and check every window.
5. demo/video.mp4 (H.264 + AAC), demo/thumbnail.png 1280x720, demo/ai-workflow.mp4.
6. Ship mp4s via a GitHub release, link from README and AI_SHOWCASE.