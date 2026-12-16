"""Unit tests for the GRID benchmark pipeline.

All event streams are synthetic in-memory dicts: no GRID data files are read.
Run with: uv run --with zstandard --with pytest pytest tools/benchmarks -q
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

import pytest

import benchmarks


def iso_at(offset_ms: int) -> str:
    """Format a synthetic timestamp, milliseconds after 2025-01-01T00:00:00Z."""
    moment = datetime(2025, 1, 1, tzinfo=timezone.utc) + timedelta(milliseconds=offset_ms)
    return moment.isoformat(timespec="milliseconds").replace("+00:00", "Z")


def envelope(offset_ms: int, *events: dict[str, Any]) -> dict[str, Any]:
    return {"occurredAt": iso_at(offset_ms), "events": list(events)}


def player(
    player_id: str,
    team_id: str | None = None,
    weapon: str | None = None,
) -> dict[str, Any]:
    state: dict[str, Any] = {}
    if team_id is not None:
        state["teamId"] = team_id
    delta: dict[str, Any] = {}
    if weapon is not None:
        delta["round"] = {"weaponKills": {weapon: 1}}
    return {"type": "player", "id": player_id, "state": state, "stateDelta": delta}


def damage(offset_ms: int, killer: str, victim: str, killer_team: str, victim_team: str) -> dict[str, Any]:
    return {
        "type": "player-damaged-player",
        "actor": player(killer, killer_team),
        "target": player(victim, victim_team),
    }


def kill(
    offset_ms: int,
    killer: str,
    victim: str,
    killer_team: str,
    victim_team: str,
    weapon: str | None = "vandal",
) -> dict[str, Any]:
    return {
        "type": "player-killed-player",
        "actor": player(killer, killer_team, weapon),
        "target": player(victim, victim_team),
    }


def round_start() -> dict[str, Any]:
    return {
        "type": "game-started-round",
        "actor": {"type": "game", "id": "game-1", "stateDelta": {}},
        "target": {"type": "round", "id": "round-1"},
    }


def freezetime_end() -> dict[str, Any]:
    return {
        "type": "round-ended-freezetime",
        "actor": {"type": "round", "id": "round-1"},
        "target": {"type": "freezetime", "id": "freezetime-1"},
    }


def feed_start() -> dict[str, Any]:
    return {"type": "grid-started-feed"}


def feed_end() -> dict[str, Any]:
    return {"type": "grid-ended-feed"}


def invalidate() -> dict[str, Any]:
    return {"type": "grid-invalidated-series"}


def validate() -> dict[str, Any]:
    return {"type": "grid-validated-series"}


class TestDuelChain:
    def test_chain_gaps_and_kill_timestamp_damage(self) -> None:
        events = [
            envelope(0, feed_start(), round_start(), freezetime_end()),
            envelope(2999, damage(2999, "k1", "v1", "A", "B")),
            envelope(5000, damage(5000, "k1", "v1", "A", "B")),
            envelope(7000, damage(7000, "k1", "v1", "A", "B")),
            envelope(9000, damage(9000, "k1", "v1", "A", "B")),
            envelope(11000, kill(11000, "k1", "v1", "A", "B", "vandal")),
            # Final damage at the kill timestamp belongs to the chain: duel is 0 ms.
            envelope(12000, damage(12000, "k3", "v3", "A", "B")),
            envelope(12000, kill(12000, "k3", "v3", "A", "B", "operator")),
            # No prior damage at all: excluded and counted as no_damage_kills.
            envelope(13000, kill(13000, "k5", "v5", "A", "B", "vandal")),
        ]
        analysis = benchmarks.analyze_series(events)
        assert analysis.stats is not None
        assert analysis.stats.duel_ms_by_class["rifle"] == [6000]
        assert analysis.stats.duel_ms_by_class["sniper"] == [0]
        assert analysis.stats.no_damage_kills == 1
        assert analysis.stats.kills_total == 3
        assert analysis.stats.engagement_starts[0].timestamp_ms == benchmarks.parse_iso_ms(
            iso_at(5000)
        )

    def test_gap_over_two_seconds_breaks_the_chain(self) -> None:
        events = [
            envelope(0, feed_start(), round_start(), freezetime_end()),
            envelope(1000, damage(1000, "k1", "v1", "A", "B")),
            # Gap of 2001 ms from the kill to the latest damage: no chain.
            envelope(2999, damage(2999, "k1", "v1", "A", "B")),
            envelope(5000, kill(5000, "k1", "v1", "A", "B", "vandal")),
        ]
        analysis = benchmarks.analyze_series(events)
        assert analysis.stats is not None
        assert analysis.stats.duel_ms_by_class == {}
        assert analysis.stats.no_damage_kills == 1

    def test_round_start_resets_damage_history(self) -> None:
        events = [
            envelope(0, feed_start(), round_start(), freezetime_end()),
            envelope(1000, damage(1000, "k1", "v1", "A", "B")),
            # New round: the previous round's damage must not count.
            envelope(20000, round_start(), freezetime_end()),
            envelope(25000, kill(25000, "k1", "v1", "A", "B", "vandal")),
        ]
        analysis = benchmarks.analyze_series(events)
        assert analysis.stats is not None
        assert analysis.stats.duel_ms_by_class == {}
        assert analysis.stats.no_damage_kills == 1


class TestWeaponClass:
    @pytest.mark.parametrize(
        ("weapon", "expected"),
        [
            ("classic", "sidearm"),
            ("shorty", "sidearm"),
            ("frenzy", "sidearm"),
            ("ghost", "sidearm"),
            ("sheriff", "sidearm"),
            ("stinger", "smg"),
            ("spectre", "smg"),
            ("bulldog", "rifle"),
            ("guardian", "rifle"),
            ("phantom", "rifle"),
            ("vandal", "rifle"),
            ("marshal", "sniper"),
            ("outlaw", "sniper"),
            ("operator", "sniper"),
            ("bucky", "shotgun"),
            ("judge", "shotgun"),
            ("ares", "heavy"),
            ("odin", "heavy"),
            ("melee", "melee"),
            ("turret", "ability"),
            (None, "ability"),
        ],
    )
    def test_mapping(self, weapon: str | None, expected: str) -> None:
        assert benchmarks.weapon_class(weapon) == expected

    def test_kill_event_weapon_and_empty_delta(self) -> None:
        kill_event = kill(0, "k", "v", "A", "B", "operator")
        assert benchmarks.kill_weapon_name(kill_event) == "operator"
        ability_kill = kill(0, "k", "v", "A", "B", None)
        assert benchmarks.kill_weapon_name(ability_kill) is None
        multi_weapon = kill(0, "k", "v", "A", "B", None)
        multi_weapon["actor"]["stateDelta"]["round"] = {"weaponKills": {"vandal": 1, "ghost": 1}}
        assert benchmarks.kill_weapon_name(multi_weapon) is None


class TestTrade:
    def test_trade_at_exactly_five_seconds_counts(self) -> None:
        events = [
            envelope(0, feed_start(), round_start(), freezetime_end()),
            envelope(1000, kill(1000, "p2", "p1", "B", "A")),
            envelope(6000, kill(6000, "p3", "p2", "A", "B")),
        ]
        analysis = benchmarks.analyze_series(events)
        assert analysis.stats is not None
        assert analysis.stats.traded_count == 1
        assert analysis.stats.trade_ms == [5000]
        assert analysis.stats.kills_total == 2

    def test_trade_at_five_point_one_seconds_does_not_count(self) -> None:
        events = [
            envelope(0, feed_start(), round_start(), freezetime_end()),
            envelope(1000, kill(1000, "p2", "p1", "B", "A")),
            envelope(6100, kill(6100, "p3", "p2", "A", "B")),
        ]
        analysis = benchmarks.analyze_series(events)
        assert analysis.stats is not None
        assert analysis.stats.traded_count == 0
        assert analysis.stats.trade_ms == []

    def test_trade_requires_a_teammate_of_the_victim(self) -> None:
        events = [
            envelope(0, feed_start(), round_start(), freezetime_end()),
            envelope(1000, kill(1000, "p2", "p1", "B", "A")),
            # p4 is on team B, the killer's own team: not a trade.
            envelope(2000, kill(2000, "p4", "p2", "B", "B")),
        ]
        analysis = benchmarks.analyze_series(events)
        assert analysis.stats is not None
        assert analysis.stats.traded_count == 0

    def test_trade_bucket_aggregate(self) -> None:
        accumulator = benchmarks.BucketAccumulator()
        accumulator.kills_total = 8
        accumulator.traded_count = 2
        accumulator.trade_ms = [1000, 3000]
        bucket_json = benchmarks.build_bucket_json(accumulator)
        assert bucket_json["trade"]["traded_count"] == 2
        assert bucket_json["trade"]["total_non_last_kills"] == 8
        assert bucket_json["trade"]["trade_rate"] == 0.25
        assert bucket_json["trade"]["median_trade_ms"] == 2000.0


class TestFirstKill:
    def test_first_kill_after_freezetime_ignores_self_and_team_kills(self) -> None:
        self_kill = {
            "type": "player-selfkilled-player",
            "actor": player("p1", "A"),
            "target": player("p1", "A"),
        }
        team_kill = {
            "type": "player-teamkilled-player",
            "actor": player("p5", "A"),
            "target": player("p6", "A"),
        }
        events = [
            envelope(0, feed_start(), round_start()),
            envelope(15000, freezetime_end()),
            envelope(16000, self_kill),
            envelope(17000, team_kill),
            envelope(20000, kill(20000, "p2", "p3", "B", "A")),
            envelope(25000, kill(25000, "p2", "p4", "B", "A")),
        ]
        analysis = benchmarks.analyze_series(events)
        assert analysis.stats is not None
        assert analysis.stats.first_kill_ms == [5000]

    def test_first_kill_falls_back_to_round_start(self) -> None:
        events = [
            envelope(0, feed_start(), round_start()),
            envelope(12000, kill(12000, "p2", "p3", "B", "A")),
        ]
        analysis = benchmarks.analyze_series(events)
        assert analysis.stats is not None
        assert analysis.stats.first_kill_ms == [12000]

    def test_first_kill_resets_per_round(self) -> None:
        events = [
            envelope(0, feed_start(), round_start(), freezetime_end()),
            envelope(20000, kill(20000, "p2", "p3", "B", "A")),
            envelope(30000, round_start()),
            envelope(45000, freezetime_end()),
            envelope(49000, kill(49000, "p4", "p1", "A", "B")),
        ]
        analysis = benchmarks.analyze_series(events)
        assert analysis.stats is not None
        assert analysis.stats.first_kill_ms == [20000, 4000]


class TestSessions:
    def test_last_valid_session_is_used(self) -> None:
        events = [
            envelope(0, feed_start(), round_start(), freezetime_end()),
            envelope(5000, kill(5000, "k1", "v1", "A", "B")),
            envelope(6000, feed_end()),
            envelope(60000, feed_start(), round_start(), freezetime_end()),
            envelope(65000, kill(65000, "k2", "v2", "A", "B")),
            envelope(66000, kill(66000, "k2", "v3", "A", "B")),
            envelope(67000, invalidate()),
            envelope(68000, feed_end()),
        ]
        analysis = benchmarks.analyze_series(events)
        assert analysis.stats is not None
        assert analysis.stats.kills_total == 1
        assert analysis.sessions_total == 2
        assert analysis.sessions_skipped == 1
        assert analysis.chosen_session_index == 0

    def test_first_session_invalid_second_used(self) -> None:
        events = [
            envelope(0, feed_start(), round_start(), freezetime_end()),
            envelope(5000, kill(5000, "k1", "v1", "A", "B")),
            envelope(6000, invalidate()),
            envelope(7000, feed_end()),
            envelope(60000, feed_start(), round_start(), freezetime_end()),
            envelope(65000, kill(65000, "k2", "v2", "A", "B")),
            envelope(66000, feed_end()),
        ]
        analysis = benchmarks.analyze_series(events)
        assert analysis.stats is not None
        assert analysis.stats.kills_total == 1
        assert analysis.chosen_session_index == 1

    def test_all_sessions_invalid_skips_series(self) -> None:
        events = [
            envelope(0, feed_start(), round_start(), freezetime_end()),
            envelope(5000, kill(5000, "k1", "v1", "A", "B")),
            envelope(6000, invalidate()),
            envelope(7000, feed_end()),
        ]
        analysis = benchmarks.analyze_series(events)
        assert analysis.stats is None
        assert analysis.sessions_total == 1
        assert analysis.sessions_skipped == 1
        assert analysis.chosen_session_index is None

    def test_validation_after_invalidation_restores_session(self) -> None:
        events = [
            envelope(0, feed_start(), round_start(), freezetime_end()),
            envelope(5000, invalidate()),
            envelope(6000, validate()),
            envelope(7000, kill(7000, "k1", "v1", "A", "B")),
            envelope(8000, feed_end()),
        ]
        analysis = benchmarks.analyze_series(events)
        assert analysis.stats is not None
        assert analysis.stats.kills_total == 1
        assert analysis.sessions_skipped == 0

    def test_late_invalidation_after_validation_is_invalid(self) -> None:
        events = [
            envelope(0, feed_start(), round_start(), freezetime_end()),
            envelope(5000, invalidate()),
            envelope(6000, validate()),
            envelope(7000, kill(7000, "k1", "v1", "A", "B")),
            envelope(8000, invalidate()),
            envelope(9000, feed_end()),
        ]
        analysis = benchmarks.analyze_series(events)
        assert analysis.stats is None


class TestTeamNormalization:
    @pytest.mark.parametrize(
        ("raw", "expected"),
        [
            ("Cloud9 (1)", "Cloud9"),
            ("Cloud9 GC (2)", "Cloud9 GC"),
            ("Evil Geniuses", "Evil Geniuses"),
            ("Shopify Rebellion Gold (10)", "Shopify Rebellion Gold"),
            ("LOUD ", "LOUD"),
        ],
    )
    def test_normalize_team_name(self, raw: str, expected: str) -> None:
        assert benchmarks.normalize_team_name(raw) == expected

    def test_series_team_names_splits_on_vs(self) -> None:
        assert benchmarks.series_team_names("Evil Geniuses (1) vs LOUD") == [
            "Evil Geniuses",
            "LOUD",
        ]

    def test_bucket_assignment(self) -> None:
        assert benchmarks.buckets_for_series("VCT Americas - Kickoff 2025", ["Cloud9"]) == [
            "americas",
            "c9",
        ]
        assert benchmarks.buckets_for_series(
            "Game Changers NA - Split 1 2026", ["Cloud9 GC"]
        ) == ["gc", "c9gc"]
        assert benchmarks.buckets_for_series("Game Changers BR - Kickoff 2025", ["X", "Y"]) == [
            "gc"
        ]
        assert benchmarks.buckets_for_series(
            "VALORANT Masters - Masters Toronto", ["Cloud9"]
        ) == ["c9"]

    def test_selected_events(self) -> None:
        assert benchmarks.is_selected_event("VCT Americas - Stage 1 2025")
        assert benchmarks.is_selected_event("Game Changers Championship - 2025")
        assert not benchmarks.is_selected_event("VALORANT Masters - Masters Toronto")


class TestPercentilesAndSummary:
    def test_percentile_interpolation(self) -> None:
        assert benchmarks.percentile([0, 100, 200, 300], 0.5) == 150.0
        assert benchmarks.percentile([0, 100, 200, 300], 0.25) == 75.0
        assert benchmarks.percentile([5], 0.5) == 5.0

    def test_summarize_class_duels_both_views(self) -> None:
        summary = benchmarks.summarize_class_duels([0, 1, 100, 200])
        assert summary["count"] == 4
        assert summary["instakill_fraction"] == 0.5
        assert summary["median_ms"] == 50.5
        assert summary["nonzero_count"] == 2
        assert summary["nonzero_median_ms"] == 150.0
        assert summary["nonzero_p25_ms"] == 125.0
        assert summary["nonzero_p75_ms"] == 175.0

    def test_summarize_empty(self) -> None:
        summary = benchmarks.summarize_class_duels([])
        assert summary["count"] == 0
        assert summary["median_ms"] is None
        assert summary["instakill_fraction"] == 0.0


class TestFlickCoverage:
    def test_coverage_window_boundaries(self) -> None:
        starts = [
            benchmarks.EngagementStart(killer_id="k1", timestamp_ms=10000),
            benchmarks.EngagementStart(killer_id="k1", timestamp_ms=12000),
            benchmarks.EngagementStart(killer_id="k2", timestamp_ms=10000),
        ]
        views = {"k1": [9000], "k2": [8999]}
        covered, total = benchmarks.count_flick_coverage(starts, views)
        assert (covered, total) == (1, 3)

    def test_inclusive_window_at_exactly_one_second(self) -> None:
        starts = [benchmarks.EngagementStart(killer_id="k1", timestamp_ms=10000)]
        assert benchmarks.count_flick_coverage(starts, {"k1": [9000]}) == (1, 1)
        assert benchmarks.count_flick_coverage(starts, {"k1": [11000]}) == (1, 1)
        assert benchmarks.count_flick_coverage(starts, {"k1": [8999]}) == (0, 1)

    def test_flick_json_verdicts(self) -> None:
        unsound = benchmarks.build_flick_json(covered=59, sample_size=100)
        assert unsound["sound"] is False
        assert unsound["coverage"] == 0.59
        assert "unsound" in unsound["reason"]

        sound = benchmarks.build_flick_json(covered=60, sample_size=100)
        assert sound["sound"] is True
        assert sound["coverage"] == 0.6
        assert "sound" in sound["reason"]

        empty = benchmarks.build_flick_json(covered=0, sample_size=0)
        assert empty["sound"] is False
        assert empty["sample_size"] == 0
        assert "no engagement-start damages" in empty["reason"]


class TestOutputPrivacy:
    def test_bucket_json_contains_no_player_ids_or_names(self) -> None:
        accumulator = benchmarks.BucketAccumulator()
        accumulator.series_used = 1
        accumulator.kills_total = 3
        accumulator.traded_count = 1
        accumulator.trade_ms = [900]
        accumulator.duel_ms_by_class["rifle"] = [0, 0, 250]
        accumulator.first_kill_ms = [12000]
        bucket_json = benchmarks.build_bucket_json(accumulator)
        rendered = repr(bucket_json)
        assert "k1" not in rendered
        assert "v1" not in rendered
        assert "player" not in rendered

    def test_report_contains_no_player_ids_or_names(self) -> None:
        accumulator = benchmarks.BucketAccumulator()
        accumulator.series_used = 1
        accumulator.kills_total = 3
        accumulator.duel_ms_by_class["rifle"] = [0, 0, 250]
        accumulator.first_kill_ms = [12000]
        buckets_json = {"americas": benchmarks.build_bucket_json(accumulator)}
        flick_json = benchmarks.build_flick_json(covered=1, sample_size=10)
        report = benchmarks.build_report(buckets_json, flick_json, "2026-12-16")
        assert "k1" not in report
        assert "v1" not in report
        assert "Verdict: unsound-with-coverage-numbers" in report
        assert "Generated date (UTC): 2026-12-16" in report


class TestSelectSeries:
    def test_limit_applies_per_bucket(self) -> None:
        rows = [
            {"event": "VCT Americas - Kickoff 2025", "teams": "A vs B"},
            {"event": "VCT Americas - Kickoff 2025", "teams": "C vs D"},
            {"event": "Game Changers BR - Kickoff 2025", "teams": "E vs F"},
            {"event": "VCT Americas - Stage 1 2025", "teams": "Cloud9 vs G"},
        ]
        selected, union = benchmarks.select_series(
            rows, ["americas", "gc", "c9"], limit=2
        )
        assert selected["americas"] == [0, 1]
        assert selected["c9"] == [3]
        assert selected["gc"] == [2]
        assert union == [0, 1, 2, 3]

    def test_unlimited_selection(self) -> None:
        rows = [
            {"event": "Game Changers NA - Split 1 2025", "teams": "Cloud9 GC vs X"},
            {"event": "VCT Americas - Kickoff 2025", "teams": "A vs B"},
        ]
        selected, union = benchmarks.select_series(rows, benchmarks.BUCKET_NAMES, None)
        assert selected["americas"] == [1]
        assert selected["gc"] == [0]
        assert selected["c9"] == []
        assert selected["c9gc"] == [0]
        assert union == [0, 1]


class TestTimestampParsing:
    def test_parse_iso_ms_roundtrip(self) -> None:
        assert benchmarks.parse_iso_ms("1970-01-01T00:00:00.000Z") == 0
        assert benchmarks.parse_iso_ms("2025-01-01T00:00:00.000Z") == (
            benchmarks.parse_iso_ms(iso_at(0))
        )
        assert benchmarks.parse_iso_ms(iso_at(1234)) - benchmarks.parse_iso_ms(
            iso_at(0)
        ) == 1234
