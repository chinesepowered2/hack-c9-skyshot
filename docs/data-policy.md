# GRID data policy (how this project touches licensed data)

The Sky's The Limit 2026 GRID dataset is licensed for the hackathon, not redistribution.
These rules are enforced by tooling, not goodwill.

## What never enters this repository

- Raw event files (`*.jsonl.zst`), the data repo itself, or any decompressed/extracted copy.
- Per-player rows, names, ids, or anything that identifies an individual player.
- Any file matching `*.zst`, `*.jsonl`, `*.parquet`, `*.sqlite`, `*.duckdb` (enforced by
  `.gitignore` plus a pre-push scan of staged files and history).

The only data-derived artifact in git is `src/data/pro-benchmarks.json`: bucket-level
aggregates (medians, quartiles, counts, coverage). Its schema has no place to put a name.

## How the pipeline reads the data

- The cloned data repo lives outside this checkout (on the build VM at
  `/workspace/stl-hackathon-2026-grid-starter`), sparse-checked to `val/` + `meta/`.
- `tools/benchmarks/benchmarks.py` streams `.zst` frames through `zstandard.stream_reader`.
  Nothing is ever written to disk decompressed, not even to /tmp.
- Rerunning the pipeline requires your own licensed copy of the data repo; the game itself
  needs nothing but the committed aggregates.

## Training and retention opt-outs (license requirement)

- Model calls go to Fireworks (Nexus) with zero data retention; no GRID content is used as
  model training input anywhere in this project's tooling.
- Junie runs with `--share-anonymous-statistics=false`; IDE usage statistics are declined.
- The owner applies the account-side JetBrains privacy opt-outs (docs/needs-user.md item 3).
- `.junie/rules/data.md` repeats the never-commit rules for the coding agent on every run.

## Required attribution

Shown on the results screen and in the README:

> Match data is provided by GRID. This project is not endorsed by Riot Games.

No Riot names, agents, weapons, maps, sounds or art anywhere in the game. No Cloud9 or
JetBrains logos (brand guidelines restrict them); the board's event name is operator-set text.