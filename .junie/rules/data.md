# GRID data license rules
- GRID data lives only in ../stl-hackathon-2026-grid-starter (never inside this repo).
- Never commit raw data, decompressed JSONL, extracts, databases, caches or copies of meta/.
- Only aggregate benchmark numbers (with sample sizes, no per-player stats) may be committed, in
  src/data/pro-benchmarks.json.
- tools/benchmarks/ streams .zst in memory (zstandard), never writes decompressed data to disk.
- Aggregates only: medians/means over duels, trades, first kills, grouped by league/team bucket
  (VCT Americas, Game Changers, Cloud9, Cloud9 GC). Never per-player rows in committed files.
- Presentation must be honest: duel time is not reaction time; side-by-side wording, see docs/methodology.md.
