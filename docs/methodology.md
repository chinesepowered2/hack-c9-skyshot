# Pro benchmark methodology

How the "Beat the Pro" numbers in `src/data/pro-benchmarks.json` are computed from GRID's
official VALORANT feeds, and what they honestly mean. Raw events never enter this repository;
only the aggregate JSON does. The pipeline lives in `tools/benchmarks/` and can be rerun
against the licensed data repo (see docs/data-policy.md). Run counts and coverage numbers
are in docs/benchmark-report.md; this file defines the method.

## Source and scope

- GRID Sky's The Limit 2026 starter data, VALORANT title, `val/` event feeds
  (one `.jsonl.zst` per series, streamed, never decompressed to disk).
- Series selection: events whose name starts with `VCT Americas` or `Game Changers`.
  Masters Toronto (international) is excluded from every bucket.
- Buckets, each a set of series:
  - `americas`: VCT Americas events (shown as "Pro average").
  - `gc`: all Game Changers events (shown as "Game Changers average").
  - `c9`: series with team base name `Cloud9` (shown as "Cloud9 average").
  - `c9gc`: series with team base name `Cloud9 GC` (shown as "Cloud9 GC average").
  Team base names strip GRID's trailing disambiguation suffix like ` (1)`. Cloud9 series are
  also part of their tour bucket; buckets overlap by design.
- Feed sessions: files can contain several feed sessions. We use the last session that is not
  invalidated (`grid-invalidated-series` without a later `grid-validated-series`), per the data
  repo's rules. Skipped sessions and series are counted in the report.

## Times

All timestamps are the feed envelope `occurredAt` (millisecond ISO time). These are server-side
event times, not client frame times. The feed is the authoritative order; deltas within one
envelope share its timestamp.

## Duel time by weapon class

For each `player-killed-player` event (killer K, victim V, round R):

1. Collect K's `player-damaged-player` events against V within round R.
2. Walk backwards from the kill while consecutive damage events are at most 2.0 s apart.
   The earliest damage in that chain starts the engagement.
3. Duel time = kill time minus engagement start. Kills with no prior damage event
   (one-shot kills without a separate damage record) are excluded and counted as
   `no_damage_kills` so the exclusion is visible.

The 2.0 s gap is a judgment call: long enough to keep burst pauses in one engagement, short
enough to avoid gluing an early-round poke to a late-round execute. Weapon comes from the kill
event's `weaponKills` delta, mapped to classes: sidearm (classic, shorty, frenzy, ghost, sheriff),
smg (stinger, spectre), rifle (bulldog, guardian, phantom, vandal), sniper (marshal, outlaw,
operator), shotgun (bucky, judge), heavy (ares, odin), melee, ability (everything else).
Reported per class: median, p25, p75, count, **instakill fraction** (duel time ≤ 1 ms, i.e. the
kill shot is the only damage tick: one-tap headshots, operator body shots), and the median and
quartiles over the non-instant duels (duel time > 1 ms). Both views ship because they say
different true things:
the conductor's independent check on three VCT Americas series found 52% of rifle duels end in a
single tick, sniper duels are ~100% one-shot, and non-instant rifle duels resolve in ~250 ms
median. The UI presents it exactly that way ("Pros end half of rifle duels in one shot; the rest
are settled in about a quarter second"), never a bare "0.0 s average".

**What it means for the game:** a pro duel this fast includes movement, crosshair placement and
game sense, not just raw reaction. The results screen shows it side by side with your drill time
in plain words, never as a one-to-one comparison.

## Trade rate and trade time

When X (team A) is killed by Y (team B), any kill of Y by a player of team A within 5.0 s counts
as a trade (window inclusive at exactly 5.0 s). Simultaneous kills in the same feed timestamp
count as a 0 ms trade when the feed orders X's death before Y's. Each death is counted as traded
at most once, at the earliest qualifying kill of its killer. Denominator: all
`player-killed-player` events
(including final kills of a round, which cannot be traded; the rate is therefore a lower bound
on "tradeable deaths traded", stated plainly in the UI copy). Reported: rate, median trade time
among trades, counts.

## Time to first kill

Per round: first `player-killed-player` after `round-ended-freezetime` (fall back to
`game-started-round` when no freezetime event exists), minus that combat start. Suicides and team
kills are excluded. Reported: median, p25, p75, count. This measures how long pro rounds stay
quiet before the first duel, which is why the Reaction drill's stakes card mentions patience.

## Flick angle exploration (verdict)

idea.md asks us to explore a "flick angle" benchmark from view directions at engagement time and
use it only if sound. GRID's public movement supplement carries view vectors only at ability
casts, not continuously. The pipeline measures what fraction of engagement-start damages have a
killer view vector within ±1.0 s in the supplement (sampled series, count in the report). The
verdict and measured coverage are recorded in the JSON (`flick_angle`) and in the report. With
sparse coverage the benchmark would be biased toward ability-heavy engagements, so unless
coverage reaches 60 percent we ship no flick-angle number and say so. Check
docs/benchmark-report.md for the measured outcome.

## Independent verification

The conductor wrote a separate golden implementation (different code, float-second timing,
kill-events-only team caching, strict trade window ordering) and ran it on the first three
VCT Americas series before the pipeline existed. Comparing per-event multisets on those series:
kill counts, first-kill times and every weapon-class duel-time distribution match exactly; the
only trade difference was one 0 ms simultaneous-kill trade that the pipeline counts and the
golden's strict `t2 > t` rule missed, which is the documented intended behavior above. The
non-instant cutoff (> 1 ms) was likewise pinned down by this comparison. Unit tests additionally
cover the exact 5.0 s trade boundary, chain-gap boundaries and session invalidation.

## Honesty rules in the UI

- Always "Pro average", "Game Changers average", "Cloud9 average", "Cloud9 GC average" -
  aggregates only, never per-player stats, never player names.
- Duel time is not reaction time. The UI says what each number is in one plain sentence.
- Attribution (required on the results screen and README): "Match data is provided by GRID.
  This project is not endorsed by Riot Games."