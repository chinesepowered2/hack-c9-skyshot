# Booth requirements
- One 60 s run: three 20 s drills (flick, reaction, track) with 3 s intro cards; results, initials picker (mouse only),
  auto reset to attract after 15 s idle or NEXT PLAYER click.
- Every scene transition fully resets run state: no timers, sounds, particles, scores or initials leak between players.
- Window blur or visibilitychange mid-run pauses cleanly; a long blur ends the run back to attract.
- Any runtime error is caught by a top-level boundary that logs and returns to attract; never freeze.
- No context menu, no text selection, no scroll bounce, no pinch or double-tap zoom (touch-action, user-select, meta).
- Second screen /board: BroadcastChannel updates + IndexedDB rehydrate on load; works with zero network.
- Daily board resets at local midnight and via operator action; all-time board persists.
- Operator panel: hold top-left corner 3 s, 4-digit PIN set on first run; reset day, delete score, event name, sound
  toggle, reduced motion toggle, CSV export, health stats (sessions, FPS, memory).
- Readable at 3 m: large type, high contrast, color-blind-safe palette; reduced-motion disables shake.
