# Credits and attribution

## Data

Match data is provided by GRID. This project is not endorsed by Riot Games.

Sky Shot's "Beat the Pro" benchmarks are computed offline from GRID's official VALORANT
esports data (VCT Americas and Game Changers series) and shipped only as small aggregate
statistics (medians, percentiles, counts, fractions) in src/data/pro-benchmarks.json.
No raw events, player names or player ids ship with the game. See docs/methodology.md for
exactly how each number is computed and docs/data-policy.md for the data handling rules.

VALORANT is a trademark of Riot Games. Sky Shot is an original fan game for a hackathon
booth; it uses no Riot Games, Cloud9 or JetBrains logos, artwork, names or audio.

## Art, audio, fonts

- All visuals are original procedural Canvas 2D drawing (sky gradient, glowing orbs,
  particles, rings, HUD). No image assets.
- All sound is original procedural Web Audio synthesis (pluck, thud, chirp, chord, hold
  tone). No audio files.
- Text uses the operating system's system-ui font stack; no fonts are bundled or fetched,
  so there are no font licenses to carry and no runtime network requests.

## Built with

- Junie (JetBrains coding agent) headless on Fireworks Nexus (custom:nexus) wrote the
  application code; a conductor agent planned tasks, reviewed diffs and ran the gates.
  Every run is logged in docs/junie-log.md.
- WebStorm and Rider (JetBrains IDE trials) provided MCP inspections and formatting in the
  quality loop (docs/jetbrains.md).
- Vite, TypeScript, Vitest, Playwright, pnpm. Python 3.13 + zstandard (uv) for the offline
  benchmarks pipeline. All OSS; see package.json for versions.

## License

The project code is licensed under the GNU Affero General Public License v3 (LICENSE).
GRID data remains GRID's; only derived aggregates are included, with attribution above.