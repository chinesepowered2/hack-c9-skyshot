#!/usr/bin/env python3
"""Offline GRID VALORANT benchmark pipeline for Sky Shot.

Streams the licensed GRID VALORANT feeds in memory (zstandard stream reader),
computes small cross-series aggregates per bucket, and writes:

- src/data/pro-benchmarks.json (aggregates only, no player names or ids)
- docs/benchmark-report.md (aggregates plus coverage counts)

Raw events, decompressed JSONL and per-player rows are never written anywhere.
Run with: uv run --with zstandard tools/benchmarks/benchmarks.py
"""

from __future__ import annotations

import argparse
import bisect
import csv
import io
import json
import math
import os
import re
import subprocess
import sys
from collections import deque
from collections.abc import Callable, Iterable, Iterator, Mapping, Sequence
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import zstandard

BUCKET_NAMES: tuple[str, ...] = ("americas", "gc", "c9", "c9gc")
DEFAULT_DATA_DIR = "../stl-hackathon-2026-grid-starter"
DEFAULT_OUT_PATH = "src/data/pro-benchmarks.json"
DEFAULT_REPORT_PATH = "docs/benchmark-report.md"

MAX_DAMAGE_GAP_MS = 2000
TRADE_WINDOW_MS = 5000
INSTAKILL_MS = 1
FLICK_WINDOW_MS = 1000
FLICK_SAMPLE_SERIES = 40
FLICK_COVERAGE_THRESHOLD = 0.6

WEAPON_CLASS_BY_NAME: dict[str, str] = {
    "classic": "sidearm",
    "shorty": "sidearm",
    "frenzy": "sidearm",
    "ghost": "sidearm",
    "sheriff": "sidearm",
    "stinger": "smg",
    "spectre": "smg",
    "bulldog": "rifle",
    "guardian": "rifle",
    "phantom": "rifle",
    "vandal": "rifle",
    "marshal": "sniper",
    "outlaw": "sniper",
    "operator": "sniper",
    "bucky": "shotgun",
    "judge": "shotgun",
    "ares": "heavy",
    "odin": "heavy",
    "melee": "melee",
}

_DISAMBIGUATION_RE = re.compile(r"\s+\(\d+\)$")
_EPOCH = datetime(1970, 1, 1, tzinfo=timezone.utc)


@dataclass(frozen=True)
class EngagementStart:
    killer_id: str
    timestamp_ms: int


@dataclass
class SeriesStats:
    duel_ms_by_class: dict[str, list[int]] = field(default_factory=dict)
    no_damage_kills: int = 0
    kills_total: int = 0
    traded_count: int = 0
    trade_ms: list[int] = field(default_factory=list)
    first_kill_ms: list[int] = field(default_factory=list)
    engagement_starts: list[EngagementStart] = field(default_factory=list)


@dataclass
class SessionOutcome:
    stats: SeriesStats
    valid: bool


@dataclass
class SeriesAnalysis:
    stats: SeriesStats | None
    sessions_total: int
    sessions_skipped: int
    chosen_session_index: int | None


@dataclass
class BucketAccumulator:
    series_used: int = 0
    series_skipped: int = 0
    sessions_skipped: int = 0
    duel_ms_by_class: dict[str, list[int]] = field(default_factory=dict)
    no_damage_kills: int = 0
    kills_total: int = 0
    traded_count: int = 0
    trade_ms: list[int] = field(default_factory=list)
    first_kill_ms: list[int] = field(default_factory=list)

    def add_series(self, stats: SeriesStats) -> None:
        for weapon_class_name, values in stats.duel_ms_by_class.items():
            self.duel_ms_by_class.setdefault(weapon_class_name, []).extend(values)
        self.no_damage_kills += stats.no_damage_kills
        self.kills_total += stats.kills_total
        self.traded_count += stats.traded_count
        self.trade_ms.extend(stats.trade_ms)
        self.first_kill_ms.extend(stats.first_kill_ms)


@dataclass
class PipelineResult:
    json_data: dict[str, Any]
    report_text: str


@dataclass
class _PendingDeath:
    timestamp_ms: int
    victim_id: str
    victim_team: str
    killer_id: str
    traded: bool = False


def parse_iso_ms(value: str) -> int:
    """Parse an ISO 8601 UTC timestamp with millisecond precision to epoch ms."""
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    delta = parsed - _EPOCH
    return delta.days * 86_400_000 + delta.seconds * 1000 + delta.microseconds // 1000


def normalize_team_name(name: str) -> str:
    """Strip GRID's trailing disambiguation suffix such as ' (1)' from a team name."""
    return _DISAMBIGUATION_RE.sub("", name.strip())


def series_team_names(teams_field: str) -> list[str]:
    """Split a series.csv teams column on ' vs ' and normalize both base names."""
    names: list[str] = []
    for part in teams_field.split(" vs "):
        base = normalize_team_name(part)
        if base:
            names.append(base)
    return names


def is_selected_event(event: str) -> bool:
    """Return True for events that belong to the benchmark scope."""
    return event.startswith("VCT Americas") or event.startswith("Game Changers")


def buckets_for_series(event: str, team_names: Sequence[str]) -> list[str]:
    """Return the buckets a series belongs to (a series can be in several)."""
    buckets: list[str] = []
    if event.startswith("VCT Americas"):
        buckets.append("americas")
    if event.startswith("Game Changers"):
        buckets.append("gc")
    if "Cloud9" in team_names:
        buckets.append("c9")
    if "Cloud9 GC" in team_names:
        buckets.append("c9gc")
    return buckets


def weapon_class(weapon: str | None) -> str:
    """Map a GRID weapon name to a benchmark weapon class."""
    if weapon is None:
        return "ability"
    return WEAPON_CLASS_BY_NAME.get(weapon, "ability")


def kill_weapon_name(event: Mapping[str, Any]) -> str | None:
    """Read the single weapon key from a kill event's round.weaponKills delta."""
    actor = event.get("actor")
    if not isinstance(actor, Mapping):
        return None
    delta = actor.get("stateDelta")
    if not isinstance(delta, Mapping):
        return None
    round_delta = delta.get("round")
    if not isinstance(round_delta, Mapping):
        return None
    weapon_kills = round_delta.get("weaponKills")
    if not isinstance(weapon_kills, Mapping) or len(weapon_kills) != 1:
        return None
    key = next(iter(weapon_kills))
    return key if isinstance(key, str) else None


def percentile(sorted_values: Sequence[int], fraction: float) -> float:
    """Linear-interpolated percentile over a non-empty sorted sequence."""
    count = len(sorted_values)
    if count == 0:
        raise ValueError("percentile requires at least one value")
    if count == 1:
        return float(sorted_values[0])
    position = fraction * (count - 1)
    lower = math.floor(position)
    upper = math.ceil(position)
    if lower == upper:
        return float(sorted_values[lower])
    weight = position - lower
    return sorted_values[lower] * (1.0 - weight) + sorted_values[upper] * weight


def _round_ms(value: float) -> float:
    return round(value, 1)


def _round_ratio(value: float) -> float:
    return round(value, 4)


def summarize_ms(values: Sequence[int]) -> dict[str, Any]:
    """Summarize a list of millisecond values with count, median, p25 and p75."""
    if not values:
        return {"count": 0, "median_ms": None, "p25_ms": None, "p75_ms": None}
    ordered = sorted(values)
    return {
        "count": len(ordered),
        "median_ms": _round_ms(percentile(ordered, 0.5)),
        "p25_ms": _round_ms(percentile(ordered, 0.25)),
        "p75_ms": _round_ms(percentile(ordered, 0.75)),
    }


def summarize_class_duels(values: Sequence[int]) -> dict[str, Any]:
    """Summarize duel times for one weapon class, including both instakill views."""
    if not values:
        return {
            "count": 0,
            "median_ms": None,
            "p25_ms": None,
            "p75_ms": None,
            "instakill_fraction": 0.0,
            "nonzero_count": 0,
            "nonzero_median_ms": None,
            "nonzero_p25_ms": None,
            "nonzero_p75_ms": None,
        }
    ordered = sorted(values)
    nonzero = sorted(value for value in values if value > INSTAKILL_MS)
    instakills = sum(1 for value in values if value <= INSTAKILL_MS)
    return {
        "count": len(ordered),
        "median_ms": _round_ms(percentile(ordered, 0.5)),
        "p25_ms": _round_ms(percentile(ordered, 0.25)),
        "p75_ms": _round_ms(percentile(ordered, 0.75)),
        "instakill_fraction": _round_ratio(instakills / len(ordered)),
        "nonzero_count": len(nonzero),
        "nonzero_median_ms": _round_ms(percentile(nonzero, 0.5)) if nonzero else None,
        "nonzero_p25_ms": _round_ms(percentile(nonzero, 0.25)) if nonzero else None,
        "nonzero_p75_ms": _round_ms(percentile(nonzero, 0.75)) if nonzero else None,
    }


def engagement_start_ms(damages: Sequence[int], kill_timestamp_ms: int) -> int | None:
    """Walk a killer->victim damage history backwards from the kill.

    Consecutive gaps must be at most MAX_DAMAGE_GAP_MS. Damage at the kill
    timestamp belongs to the chain. Returns the earliest damage timestamp in
    the chain, or None when no damage chain exists.
    """
    earliest: int | None = None
    previous = kill_timestamp_ms
    for damage_timestamp in reversed(damages):
        if damage_timestamp > kill_timestamp_ms:
            continue
        if previous - damage_timestamp <= MAX_DAMAGE_GAP_MS:
            earliest = damage_timestamp
            previous = damage_timestamp
        else:
            break
    return earliest


def _player_team_id(player_object: Mapping[str, Any]) -> str | None:
    state = player_object.get("state")
    if isinstance(state, Mapping):
        team_id = state.get("teamId")
        if isinstance(team_id, str):
            return team_id
    delta = player_object.get("stateDelta")
    if isinstance(delta, Mapping):
        team_id = delta.get("teamId")
        if isinstance(team_id, str):
            return team_id
    return None


class _SessionAccumulator:
    """Accumulate one feed session without retaining raw events."""

    def __init__(self) -> None:
        self.invalidated = False
        self.stats = SeriesStats()
        self.team_by_player: dict[str, str] = {}
        self.combat_start_ms: int | None = None
        self.first_kill_recorded = False
        self.damage_history: dict[tuple[str, str], list[int]] = {}
        self.pending_deaths: deque[_PendingDeath] = deque()

    def finish(self) -> SessionOutcome:
        return SessionOutcome(stats=self.stats, valid=not self.invalidated)

    def handle_event(self, timestamp_ms: int, event: Mapping[str, Any]) -> None:
        event_type = event.get("type")
        if event_type == "grid-invalidated-series":
            self.invalidated = True
        elif event_type == "grid-validated-series":
            self.invalidated = False
        elif event_type == "game-started-round":
            self.damage_history.clear()
            self.pending_deaths.clear()
            self.combat_start_ms = timestamp_ms
            self.first_kill_recorded = False
        elif event_type == "round-ended-freezetime":
            self.combat_start_ms = timestamp_ms
        elif event_type == "player-damaged-player":
            self._handle_damage(timestamp_ms, event)
        elif event_type == "player-killed-player":
            self._handle_kill(timestamp_ms, event)

    def _cache_player_team(self, player_object: Any) -> str | None:
        if not isinstance(player_object, Mapping) or player_object.get("type") != "player":
            return None
        player_id = player_object.get("id")
        if not isinstance(player_id, str):
            return None
        team_id = _player_team_id(player_object)
        if team_id is not None:
            self.team_by_player[player_id] = team_id
            return team_id
        return self.team_by_player.get(player_id)

    def _handle_damage(self, timestamp_ms: int, event: Mapping[str, Any]) -> None:
        actor = event.get("actor")
        target = event.get("target")
        self._cache_player_team(actor)
        self._cache_player_team(target)
        if not isinstance(actor, Mapping) or not isinstance(target, Mapping):
            return
        killer_id = actor.get("id")
        victim_id = target.get("id")
        if not isinstance(killer_id, str) or not isinstance(victim_id, str):
            return
        history = self.damage_history.setdefault((killer_id, victim_id), [])
        history.append(timestamp_ms)

    def _handle_kill(self, timestamp_ms: int, event: Mapping[str, Any]) -> None:
        actor = event.get("actor")
        target = event.get("target")
        killer_team = self._cache_player_team(actor)
        victim_team = self._cache_player_team(target)
        if not isinstance(actor, Mapping) or not isinstance(target, Mapping):
            return
        killer_id = actor.get("id")
        victim_id = target.get("id")
        if not isinstance(killer_id, str) or not isinstance(victim_id, str):
            return

        self.stats.kills_total += 1

        damages = self.damage_history.get((killer_id, victim_id), [])
        chain_start = engagement_start_ms(damages, timestamp_ms)
        class_name = weapon_class(kill_weapon_name(event))
        if chain_start is None:
            self.stats.no_damage_kills += 1
        else:
            duel_ms = timestamp_ms - chain_start
            self.stats.duel_ms_by_class.setdefault(class_name, []).append(duel_ms)
            self.stats.engagement_starts.append(
                EngagementStart(killer_id=killer_id, timestamp_ms=chain_start)
            )

        self._record_trade(timestamp_ms, killer_id, victim_id, killer_team, victim_team)
        self._record_first_kill(timestamp_ms)

    def _record_trade(
        self,
        timestamp_ms: int,
        killer_id: str,
        victim_id: str,
        killer_team: str | None,
        victim_team: str | None,
    ) -> None:
        while (
            self.pending_deaths
            and timestamp_ms - self.pending_deaths[0].timestamp_ms > TRADE_WINDOW_MS
        ):
            self.pending_deaths.popleft()

        if killer_team is not None:
            for death in self.pending_deaths:
                if death.traded:
                    continue
                if death.killer_id != victim_id:
                    continue
                if death.victim_team != killer_team:
                    continue
                elapsed = timestamp_ms - death.timestamp_ms
                if 0 <= elapsed <= TRADE_WINDOW_MS:
                    death.traded = True
                    self.stats.traded_count += 1
                    self.stats.trade_ms.append(elapsed)

        if victim_team is not None:
            self.pending_deaths.append(
                _PendingDeath(
                    timestamp_ms=timestamp_ms,
                    victim_id=victim_id,
                    victim_team=victim_team,
                    killer_id=killer_id,
                )
            )

    def _record_first_kill(self, timestamp_ms: int) -> None:
        if self.first_kill_recorded or self.combat_start_ms is None:
            return
        if timestamp_ms < self.combat_start_ms:
            return
        self.first_kill_recorded = True
        self.stats.first_kill_ms.append(timestamp_ms - self.combat_start_ms)


def analyze_series(envelopes: Iterable[Mapping[str, Any]]) -> SeriesAnalysis:
    """Analyze an iterable of GRID envelopes, picking the last valid session."""
    sessions: list[SessionOutcome] = []
    accumulator = _SessionAccumulator()
    session_open = False
    for envelope in envelopes:
        occurred_at = envelope.get("occurredAt")
        events = envelope.get("events")
        if not isinstance(occurred_at, str) or not isinstance(events, list):
            continue
        timestamp_ms = parse_iso_ms(occurred_at)
        for event in events:
            if not isinstance(event, Mapping):
                continue
            if event.get("type") == "grid-started-feed":
                if session_open:
                    sessions.append(accumulator.finish())
                accumulator = _SessionAccumulator()
                session_open = True
                continue
            if not session_open:
                session_open = True
            accumulator.handle_event(timestamp_ms, event)
    if session_open:
        sessions.append(accumulator.finish())

    sessions_total = len(sessions)
    sessions_skipped = sum(1 for session in sessions if not session.valid)
    last_valid_index: int | None = None
    for index, session in enumerate(sessions):
        if session.valid:
            last_valid_index = index
    if last_valid_index is None:
        return SeriesAnalysis(
            stats=None,
            sessions_total=sessions_total,
            sessions_skipped=sessions_skipped,
            chosen_session_index=None,
        )
    return SeriesAnalysis(
        stats=sessions[last_valid_index].stats,
        sessions_total=sessions_total,
        sessions_skipped=sessions_skipped,
        chosen_session_index=last_valid_index,
    )


def analyze_series_file(path: Path) -> SeriesAnalysis:
    """Stream a .jsonl.zst series feed and analyze it without writing to disk."""

    def envelopes() -> Iterator[dict[str, Any]]:
        with zstandard.open(path, "rt", encoding="utf-8") as handle:
            for line in handle:
                stripped = line.strip()
                if not stripped:
                    continue
                yield json.loads(stripped)

    return analyze_series(envelopes())


def _record_has_view(record: Mapping[str, Any]) -> bool:
    interpolated = record.get("interpolated")
    if isinstance(interpolated, Mapping) and isinstance(interpolated.get("view"), Mapping):
        return True
    for key in ("frame_before", "frame_after"):
        frame = record.get(key)
        if isinstance(frame, Mapping) and isinstance(frame.get("view"), Mapping):
            return True
    return False


def _git_blob_lines(data_dir: Path, relative_path: str) -> Iterator[str]:
    """Stream a git blob from HEAD when a sparse checkout excludes the file."""
    repo_path = relative_path.replace("\\", "/")
    try:
        process = subprocess.Popen(
            ["git", "-C", str(data_dir), "show", f"HEAD:{repo_path}"],
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
        )
    except OSError:
        return
    if process.stdout is None:
        process.wait()
        return
    try:
        reader = zstandard.ZstdDecompressor().stream_reader(process.stdout)
        with io.BufferedReader(reader) as buffered:
            for raw_line in buffered:
                yield raw_line.decode("utf-8")
    except (zstandard.ZstdError, UnicodeDecodeError, OSError):
        return
    finally:
        process.stdout.close()
        process.wait()


def _supplement_lines(data_dir: Path, relative_path: str) -> Iterator[str]:
    path = data_dir / relative_path
    if path.is_file():
        with zstandard.open(path, "rt", encoding="utf-8") as handle:
            for line in handle:
                yield line
        return
    yield from _git_blob_lines(data_dir, relative_path)


def load_supplement_views(data_dir: Path, relative_path: str) -> dict[str, list[int]]:
    """Load player view-vector timestamps from a supplement, sorted ascending."""
    views: dict[str, list[int]] = {}
    for line in _supplement_lines(data_dir, relative_path):
        stripped = line.strip()
        if not stripped:
            continue
        try:
            record = json.loads(stripped)
        except json.JSONDecodeError:
            continue
        if not isinstance(record, Mapping) or not _record_has_view(record):
            continue
        player_id = record.get("player_id")
        occurred_at = record.get("occurred_at")
        if isinstance(player_id, str) and isinstance(occurred_at, str):
            views.setdefault(player_id, []).append(parse_iso_ms(occurred_at))
    for timestamps in views.values():
        timestamps.sort()
    return views


def count_flick_coverage(
    engagement_starts: Sequence[EngagementStart],
    views_by_player: Mapping[str, Sequence[int]],
) -> tuple[int, int]:
    """Count engagement starts with a killer view vector within the flick window."""
    covered = 0
    for start in engagement_starts:
        timestamps = views_by_player.get(start.killer_id)
        if timestamps and _has_timestamp_within(timestamps, start.timestamp_ms, FLICK_WINDOW_MS):
            covered += 1
    return covered, len(engagement_starts)


def _has_timestamp_within(timestamps: Sequence[int], target_ms: int, window_ms: int) -> bool:
    index = bisect.bisect_left(timestamps, target_ms - window_ms)
    return index < len(timestamps) and timestamps[index] <= target_ms + window_ms


def build_flick_json(covered: int, sample_size: int) -> dict[str, Any]:
    """Build the flick-angle verdict block from measured supplement coverage."""
    coverage = _round_ratio(covered / sample_size) if sample_size else 0.0
    sound = sample_size > 0 and coverage >= FLICK_COVERAGE_THRESHOLD
    if sample_size == 0:
        reason = (
            "no engagement-start damages sampled from americas series; "
            "flick-angle benchmark not shipped"
        )
    elif sound:
        reason = (
            f"sound: {coverage * 100:.1f}% of engagement-start damages have a killer view "
            "vector within 1.0 s (threshold 60%)"
        )
    else:
        reason = (
            f"unsound: only {coverage * 100:.1f}% of engagement-start damages have a killer "
            "view vector within 1.0 s (threshold 60%); supplement view vectors exist only at "
            "ability casts, so a flick-angle benchmark would be biased"
        )
    return {
        "sound": sound,
        "coverage": coverage,
        "sample_size": sample_size,
        "reason": reason,
    }


def build_bucket_json(accumulator: BucketAccumulator) -> dict[str, Any]:
    """Build the aggregate JSON object for one bucket."""
    classes: dict[str, Any] = {}
    for class_name in sorted(accumulator.duel_ms_by_class):
        values = accumulator.duel_ms_by_class[class_name]
        if values:
            classes[class_name] = summarize_class_duels(values)

    total_kills = accumulator.kills_total
    trade_rate = _round_ratio(accumulator.traded_count / total_kills) if total_kills else 0.0
    sorted_trade = sorted(accumulator.trade_ms)
    median_trade = _round_ms(percentile(sorted_trade, 0.5)) if sorted_trade else None
    return {
        "series_used": accumulator.series_used,
        "series_skipped": accumulator.series_skipped,
        "sessions_skipped": accumulator.sessions_skipped,
        "kills_total": total_kills,
        "no_damage_kills": accumulator.no_damage_kills,
        "duel_ms_by_weapon_class": classes,
        "trade": {
            "traded_count": accumulator.traded_count,
            "total_non_last_kills": total_kills,
            "trade_rate": trade_rate,
            "median_trade_ms": median_trade,
        },
        "first_kill_ms": summarize_ms(accumulator.first_kill_ms),
    }


def _format_ms(value: float | None) -> str:
    return "n/a" if value is None else f"{value:.1f}"


def _format_ratio(value: float | None) -> str:
    return "n/a" if value is None else f"{value:.4f}"


def build_report(
    buckets_json: Mapping[str, Any],
    flick_json: Mapping[str, Any],
    generated_date: str | None,
) -> str:
    """Build the deterministic markdown coverage report (aggregates only)."""
    lines: list[str] = [
        "# GRID benchmark report",
        "",
        "Aggregates only. Computed offline by tools/benchmarks/benchmarks.py from GRID "
        "VALORANT feeds. No player names or ids.",
        "",
    ]
    if generated_date:
        lines.extend([f"Generated date (UTC): {generated_date}", ""])

    for bucket_name in sorted(buckets_json):
        bucket = buckets_json[bucket_name]
        lines.extend(
            [
                f"## Bucket: {bucket_name}",
                "",
                f"- Series used: {bucket['series_used']}",
                f"- Series skipped: {bucket['series_skipped']}",
                f"- Sessions skipped: {bucket['sessions_skipped']}",
                f"- Player kills: {bucket['kills_total']}",
                f"- No-damage kills excluded from duels: {bucket['no_damage_kills']}",
                "",
                "### Duel time by weapon class",
                "",
            ]
        )
        classes = bucket["duel_ms_by_weapon_class"]
        if not classes:
            lines.extend(["No duels with a damage chain.", ""])
        else:
            lines.extend(
                [
                    "| Class | Count | Instakill % | Median ms | P25 ms | P75 ms | "
                    "Nonzero count | Nonzero median ms | Nonzero P25 ms | Nonzero P75 ms |",
                    "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
                ]
            )
            for class_name in sorted(classes):
                stats = classes[class_name]
                lines.append(
                    "| "
                    + " | ".join(
                        [
                            class_name,
                            str(stats["count"]),
                            f"{stats['instakill_fraction'] * 100:.1f}",
                            _format_ms(stats["median_ms"]),
                            _format_ms(stats["p25_ms"]),
                            _format_ms(stats["p75_ms"]),
                            str(stats["nonzero_count"]),
                            _format_ms(stats["nonzero_median_ms"]),
                            _format_ms(stats["nonzero_p25_ms"]),
                            _format_ms(stats["nonzero_p75_ms"]),
                        ]
                    )
                    + " |"
                )
            lines.append("")

        trade = bucket["trade"]
        first_kill = bucket["first_kill_ms"]
        lines.extend(
            [
                "### Trade",
                "",
                f"- Traded kills: {trade['traded_count']}",
                f"- Total player kills (denominator): {trade['total_non_last_kills']}",
                f"- Trade rate: {_format_ratio(trade['trade_rate'])}",
                f"- Median trade time ms: {_format_ms(trade['median_trade_ms'])}",
                "",
                "### Time to first kill",
                "",
                f"- Count: {first_kill['count']}",
                f"- Median ms: {_format_ms(first_kill['median_ms'])}",
                f"- P25 ms: {_format_ms(first_kill['p25_ms'])}",
                f"- P75 ms: {_format_ms(first_kill['p75_ms'])}",
                "",
            ]
        )

    verdict = "sound" if flick_json["sound"] else "unsound-with-coverage-numbers"
    lines.extend(
        [
            "## Flick angle exploration",
            "",
            f"- Verdict: {verdict}",
            f"- Sound: {'yes' if flick_json['sound'] else 'no'}",
            f"- Coverage: {_format_ratio(flick_json['coverage'])} "
            f"({flick_json['coverage'] * 100:.1f}%)",
            f"- Sample size: {flick_json['sample_size']} engagement-start damages",
            f"- Reason: {flick_json['reason']}",
            "",
        ]
    )
    return "\n".join(lines)


def load_series_rows(data_dir: Path) -> list[dict[str, str]]:
    """Read val/series.csv and keep rows in benchmark scope, in CSV order."""
    series_path = data_dir / "val" / "series.csv"
    with series_path.open(newline="", encoding="utf-8") as handle:
        rows = list(csv.DictReader(handle))
    return [row for row in rows if is_selected_event(row["event"])]


def select_series(
    rows: Sequence[Mapping[str, str]],
    buckets: Sequence[str],
    limit: int | None,
) -> tuple[dict[str, list[int]], list[int]]:
    """Select up to limit series per bucket, returning per-bucket and union indices."""
    selected_by_bucket: dict[str, list[int]] = {bucket: [] for bucket in buckets}
    for index, row in enumerate(rows):
        team_names = series_team_names(row["teams"])
        row_buckets = buckets_for_series(row["event"], team_names)
        for bucket in buckets:
            if bucket not in row_buckets:
                continue
            if limit is None or len(selected_by_bucket[bucket]) < limit:
                selected_by_bucket[bucket].append(index)
    union_indices = sorted({index for indices in selected_by_bucket.values() for index in indices})
    return selected_by_bucket, union_indices


def run_pipeline(
    data_dir: Path,
    buckets: Sequence[str],
    limit: int | None,
    generated_date: str | None,
    progress_callback: Callable[[int, int], None] | None = None,
) -> PipelineResult:
    """Run the full benchmark pipeline and return JSON data plus report text."""
    rows = load_series_rows(data_dir)
    selected_by_bucket, union_indices = select_series(rows, buckets, limit)
    accumulators: dict[str, BucketAccumulator] = {
        bucket: BucketAccumulator() for bucket in buckets
    }
    membership: dict[int, list[str]] = {}
    for bucket, indices in selected_by_bucket.items():
        for index in indices:
            membership.setdefault(index, []).append(bucket)

    flick_covered = 0
    flick_sample_size = 0
    flick_series_count = 0
    sample_americas = "americas" in accumulators

    for processed_count, index in enumerate(union_indices, start=1):
        row = rows[index]
        row_buckets = membership.get(index, [])
        feed_path = data_dir / row["file"]
        if not feed_path.is_file():
            for bucket in row_buckets:
                accumulators[bucket].series_skipped += 1
        else:
            analysis = analyze_series_file(feed_path)
            for bucket in row_buckets:
                accumulator = accumulators[bucket]
                accumulator.sessions_skipped += analysis.sessions_skipped
                if analysis.stats is None:
                    accumulator.series_skipped += 1
                else:
                    accumulator.series_used += 1
                    accumulator.add_series(analysis.stats)

            if (
                sample_americas
                and "americas" in row_buckets
                and analysis.stats is not None
                and flick_series_count < FLICK_SAMPLE_SERIES
            ):
                flick_series_count += 1
                supplement_path = row.get("ability_supplement") or (
                    f"val-ability-supplements/{row['series_id']}.jsonl.zst"
                )
                views = load_supplement_views(data_dir, supplement_path)
                covered, total = count_flick_coverage(
                    analysis.stats.engagement_starts, views
                )
                flick_covered += covered
                flick_sample_size += total

        if progress_callback is not None and processed_count % 50 == 0:
            progress_callback(processed_count, len(union_indices))

    if progress_callback is not None and union_indices:
        progress_callback(len(union_indices), len(union_indices))

    buckets_json: dict[str, Any] = {}
    for bucket in sorted(accumulators):
        buckets_json[bucket] = build_bucket_json(accumulators[bucket])
    flick_json = build_flick_json(flick_covered, flick_sample_size)

    json_data: dict[str, Any] = {
        "schema_version": 1,
        "buckets": buckets_json,
        "flick_angle": flick_json,
    }
    if generated_date:
        json_data["generated_date"] = generated_date
    report_text = build_report(buckets_json, flick_json, generated_date)
    return PipelineResult(json_data=json_data, report_text=report_text)


def parse_args(argv: Sequence[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Compute Sky Shot pro benchmarks from GRID VALORANT feeds."
    )
    parser.add_argument(
        "--limit",
        type=int,
        default=None,
        help="Process at most N series per bucket (for fast selftests).",
    )
    parser.add_argument(
        "--out",
        type=Path,
        default=Path(DEFAULT_OUT_PATH),
        help=f"Output JSON path (default: {DEFAULT_OUT_PATH}).",
    )
    parser.add_argument(
        "--report",
        type=Path,
        default=Path(DEFAULT_REPORT_PATH),
        help=f"Output report path (default: {DEFAULT_REPORT_PATH}).",
    )
    parser.add_argument(
        "--generated-date",
        default=None,
        help="UTC date string recorded in outputs, for example 2026-12-16.",
    )
    parser.add_argument(
        "--data-dir",
        type=Path,
        default=None,
        help="GRID data repo path (default: STL_DATA_DIR or ../stl-hackathon-2026-grid-starter).",
    )
    parser.add_argument(
        "--buckets",
        default=",".join(BUCKET_NAMES),
        help=f"Comma-separated buckets to compute (default: {','.join(BUCKET_NAMES)}).",
    )
    return parser.parse_args(argv)


def main(argv: Sequence[str] | None = None) -> int:
    args = parse_args(argv)
    buckets = [bucket.strip() for bucket in args.buckets.split(",") if bucket.strip()]
    unknown = [bucket for bucket in buckets if bucket not in BUCKET_NAMES]
    if unknown:
        print(f"Unknown bucket(s): {', '.join(unknown)}", file=sys.stderr)
        return 2
    if not buckets:
        print("No buckets selected", file=sys.stderr)
        return 2
    if args.limit is not None and args.limit < 0:
        print("--limit must be zero or positive", file=sys.stderr)
        return 2

    if args.data_dir is not None:
        data_dir = args.data_dir
    else:
        data_dir = Path(os.environ.get("STL_DATA_DIR", DEFAULT_DATA_DIR))

    def report_progress(done: int, total: int) -> None:
        print(f"[benchmarks] processed {done}/{total} series", flush=True)

    result = run_pipeline(
        data_dir=data_dir,
        buckets=buckets,
        limit=args.limit,
        generated_date=args.generated_date,
        progress_callback=report_progress,
    )

    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(
        json.dumps(result.json_data, indent=2, sort_keys=True) + "\n",
        encoding="utf-8",
    )
    args.report.parent.mkdir(parents=True, exist_ok=True)
    args.report.write_text(result.report_text, encoding="utf-8")

    flick = result.json_data["flick_angle"]
    print(
        f"[benchmarks] wrote {args.out} and {args.report}; "
        f"flick sound={flick['sound']} coverage={flick['coverage']} "
        f"sample={flick['sample_size']}",
        flush=True,
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
