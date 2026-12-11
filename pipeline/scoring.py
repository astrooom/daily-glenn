"""Base importance (SPEC §5.4): coverage (distinct outlets, per scope) + LLM impact."""
from __future__ import annotations


def coverage_score(distinct_outlets: int, scope: str, cfg: dict) -> float:
    table = cfg["scoring"]["coverage_local" if scope == "local" else "coverage_national"]
    table = {int(k): float(v) for k, v in table.items()}
    if distinct_outlets <= 0:
        return 0.0
    top = max(table)
    return table[min(distinct_outlets, top)]


def base_score(coverage: float, impact: float, cfg: dict) -> float:
    s = cfg["scoring"]
    return round(float(s["w_coverage"]) * coverage + float(s["w_impact"]) * impact, 1)
