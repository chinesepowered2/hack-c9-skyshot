# Sky Shot booth guide

Everything an operator needs for a full event day. No network required after the first load.

## Starting the booth machine
1. Serve the built app once (see docs/deploy.md for static hosting, or run
   `pnpm build && pnpm exec vite preview --host 0.0.0.0 --port 4173` on the booth laptop).
2. Open the game in Chrome or Edge and let the first load finish. The service worker
   precaches every asset, so from this point the machine can be fully offline.
3. Go fullscreen with the FULLSCREEN (F11) button or the kiosk flags below.

Kiosk mode (verified on Chrome 159):

```
google-chrome --kiosk --app=https://YOUR-HOST/ --no-first-run --disable-features=Translate --autoplay-policy=no-user-gesture-required
```

Edge equivalent (same Chromium switches):

```
msedge --kiosk https://YOUR-HOST/ --edge-kiosk-type=fullscreen --no-first-run --disable-features=Translate --autoplay-policy=no-user-gesture-required
```

## Second screen
Open `https://YOUR-HOST/board/` on the display next to the booth. It shows TODAY and
ALL-TIME top 10, updates live from the game machine when both run in the same browser
profile, and falls back to a 5 s refresh otherwise. For a separate laptop, point it at the
same URL: scores live in the playing machine's browser storage, so run the board in another
tab or window of the same browser for live sync.

## Operator panel
- Press and hold the top-left corner (48x48 px) for 3 seconds. Opening the panel ends any
  run in progress and returns to attract, so players cannot lose a score to a peek.
- First open asks you to set a 4-digit PIN. It is stored as a salted SHA-256 hash, never in
  plain text. Every later open asks for it.
- Event name: shown on the board header, up to 40 characters.
- Health: sessions played, live FPS, frame p95 and heap, checked at a glance between players.
- Booth settings: sound on/off and reduced motion on/off (persist across reloads).
- Today's scores: delete a single entry or reset today's board. Both broadcast to the second
  screen immediately.
- Export scores CSV: all-time export with proper quoting, safe to open in any spreadsheet.
- Close with Escape or the X button.

## Between players
Nothing required. The results screen idles back to attract, and attract is the ready state.
If someone wanders off mid-run, the idle timeout resets to attract on its own.

## Day rollover
The TODAY board follows the machine's local date. Leave the machine on overnight and the
new day starts with an empty TODAY board; ALL-TIME keeps everything.

## Updates
Deploy the new build to the same URL. On the next reload the service worker installs the
new version, precaches it and drops the old cache. Scores in IndexedDB are untouched.

## If something looks wrong
- Blank screen after a deploy: reload once. Navigation is network-first, so one reload
  always picks up the newest build when online.
- Browser blocked storage (private mode): the game still plays and says scores are not
  persisted. Use a normal profile for the booth.
- Full reset: operator panel, Reset today's board. For a factory reset, clear site data in
  the browser settings (this also clears the PIN).