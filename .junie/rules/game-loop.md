# Game loop performance rules
- Fixed-step simulation (accumulator, 120 Hz step) inside requestAnimationFrame rendering; clamp frame delta to
  100 ms so a background tab never fast-forwards the game.
- Deterministic seeded RNG per run (mulberry32 or similar); seed shown in results footer for the soak test and video.
- No DOM layout reads or writes in the loop (no getBoundingClientRect, offsetWidth, style writes per frame).
  Canvas draws everything in the play area; DOM only for scene chrome and results.
- Pointer events only (pointerdown/up/move), no mouse events, no click-delay paths. getCoalescedEvents for tracking.
- Preallocate and pool particles and targets; no per-frame allocation of arrays, objects, closures or gradients.
- Budget: frame time p95 under 12 ms at 1080p on this VM; log with performance.now, expose FPS to the operator panel.
- All sounds via a single AudioContext created on first user gesture; short synthesized envelopes, pooled nodes.
- devicePixelRatio-aware canvas sizing with a resize observer outside the loop.
