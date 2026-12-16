# Review pass

Two reviewers looked at the whole build before delivery: Junie in a dedicated read-only
review session (attempt and resume logged as 12a/12b in docs/junie-log.md), and the
conductor, who verified every milestone as it landed and re-checked the risky surfaces
directly. This file records what each of them actually verified, and the one design note
the review raised.

## Junie review session verdicts
| Area | Verdict | Basis |
| --- | --- | --- |
| Game loop | PASS with one design note | Fixed-step 120 Hz, 100 ms delta clamp, blur/visibility pause, error recovery all read and test-backed |
| Scoring | PASS | Non-finite guards, clamps, rounding at boundaries, zero-input paths return 0 |
| Style rules | PASS | strict tsc + eslint green; no as/any/non-null assertions, no em dashes in inspected files |
| Storage, operator, offline, data policy, accessibility | marked UNVERIFIED by the review session (step budget); conductor coverage below |

Suite at review time: typecheck, lint, 137 unit tests, build, 11 e2e, all green, tree
untouched.

## The design note (accepted, not a defect)
`src/engine/timescale.ts`: production builds honor `?fast=1` when an explicit `?seed=` is
present. This is the deliberate test seam that makes e2e and the 500-run soak possible on
production builds. It cannot pollute the leaderboard: the score sink rejects every
non-normal time scale ("test-run"), the results screen says "Test run: not ranked", and the
soak verified board integrity by direct IndexedDB probes in 500/500 runs. Documented in
docs/methodology.md.

## Conductor verification of the remaining areas
- Storage: store.ts read in full at milestone 5 (quota/private-mode fallback copies into
  memory and the UI reports "not persisted"; dateKey from local Date components, boards
  re-filter on every poll so midnight rolls over naturally). Soak probed score/meta/
  localStorage signatures before and after every run: zero changes in 500/500.
- Operator: pin.ts read in full (4 digits, 16-byte random salt, SHA-256, constant-time
  compare, no plaintext anywhere); csv.ts escaping unit-tested including quotes and
  commas; hold.ts 3 s corner hold; opening mid-run aborts to attract (e2e-asserted), so no
  accidental peek can eat a player's score.
- Offline: sw.js read in full (same-origin only, cache-first GET, network-first navigation
  with cached fallbacks, version from a content hash of every dist file, old caches dropped
  on activate). The offline e2e reloads game and board with networking disabled and asserts
  zero external requests.
- Data policy: pre-push scans on every commit (secrets in staged bytes and full history,
  em dashes, data/media file types); aggregates JSON regex-checked for identifiers at
  milestone 4; golden-implementation cross-check of the pipeline per event documented in
  docs/methodology.md.
- Accessibility/booth: contrast issues found and fixed from screenshots during milestone 4;
  reduced-motion disables shake (unit + e2e); blur pause and long-blur reset e2e-asserted;
  idle timers return results/initials to attract; pointer targets are large canvas buttons
  sized off viewport height.

## Conclusion
No high-severity defects. One accepted design note (seeded fast mode, guarded by the sink).
The only fixes the review process produced were during the milestones themselves (a
service-worker Vary bug, two contrast issues, a track-path start teleport, one lint
violation), each caught by the builder or the gates before the milestone shipped.