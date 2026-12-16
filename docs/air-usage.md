# Air CLI usage

**Status: skipped by owner decision.** On 2026-12-16 the owner said "we'll skip air" when asked
whether to do the browser login (the login only feeds Air's quota/request-log view; all model
traffic already runs on Fireworks Nexus via the custom:nexus profile, no JetBrains credits).

What this means for idea.md section 5 item 2: the Air steps (`air login`, `air agents add junie`,
`air limit`, `air gateway log`) are intentionally not performed. Eligibility and the tooling
criterion are covered by Rider, WebStorm, Junie (headless, every feature commit), IDE MCP
integration (docs/jetbrains.md) and Qodana CI.

Evidence of what was set up before the decision:

- Air CLI 3.2.0 installed via the official install script.
- `air login` was driven through a PTY harness; the OAuth URL was published for the owner but
  the listener expired unused (no account was ever connected).
- `air status` (unauthenticated): Auth "not connected", Proxy "stopped",
  Agents: Junie "installed, not configured", Claude Agent "not installed", Codex "not installed".
  Claude was never connected (forbidden by the brief regardless).

Usage accounting therefore lives entirely in docs/junie-log.md (per-run tokens, model wire name,
session ids; Fireworks bills the API key directly, JetBrains AI quota untouched at zero).