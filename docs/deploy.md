# Deploying Sky Shot

Sky Shot is a fully static site: `pnpm build` produces `dist/` with relative asset paths, so it
works at a domain root or any subpath, on any static host, with no server rewrites and no
runtime network calls. The owner deploys (the build VM cannot reach hosting dashboards).

## Build

```bash
pnpm install
pnpm build
```

Upload the contents of `dist/` (not the folder itself unless the host expects a folder).

## Host options

- GitHub Pages: push `dist/` to a `gh-pages` branch (or use an action), Pages serves it at
  `https://<user>.github.io/hack-c9-skyshot/`. The relative base (`base: './'` in
  vite.config.ts) makes the subpath work with no extra config.
- Netlify / Cloudflare Pages / Vercel: build command `pnpm build`, output directory `dist`,
  Node 24. No environment variables are needed or read at runtime.

## After deploying

1. Open the URL once while online: the service worker caches everything for offline booth use
   (available after the operator/PWA milestone).
2. The second-screen leaderboard lives at `/board/` on the same origin (available after the
   leaderboard milestone); open it on the second monitor.
3. Send the URL back in the thread; the conductor updates README and the demo video links.

## Booth kiosk quick start

Chromium/Chrome kiosk mode on the booth machine:

```bash
chromium --kiosk --autoplay-policy=no-user-gesture-required "<deployed URL>"
```

Operator corner-hold, PIN, CSV export and event-name setup are documented in docs/booth-guide.md
(written with the operator milestone).

## Verifying a deployment

- Page loads with no console errors, click to play, full 60 s run reaches results.
- Reload with the network disabled: the game still loads (after the PWA milestone).
- `?seed=1234` produces the same target sequence on two machines (determinism check).