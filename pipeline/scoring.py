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


def reachable(stories: list[dict], ranking: dict, margin: int = 0) -> set[str]:
    """Ids of stories that some reader could get in their edition (mirrors web/src/lib/ranking.ts).

    Each story is tested in its best case: the reader marks its topic as More (marking other topics only
    pushes it down). It is reachable if fewer than its side's largest possible number of slots beat it.
    `stories` need id, scope, topic, base_score, source_count. `margin` adds extra slots per side for safety.
    """
    boost, cap, share = float(ranking["INTEREST_BOOST"]), int(ranking["MAX_STORIES"]), float(ranking["LOCAL_SHARE"])
    max_local = max(1, int(cap * share + 0.5))  # Math.round, n at most MAX_STORIES
    max_national = cap - 1                       # at least one slot is always local
    out: set[str] = set()
    for scope, slots, floor in (("local", max_local, float(ranking["LOCAL_MIN_SCORE"])),
                                ("national", max_national, float(ranking["NATIONAL_MIN_SCORE"]))):
        side = [s for s in stories if s["scope"] == scope]
        for s in side:
            def final(o: dict) -> float:
                return round(o["base_score"] + (boost if o["topic"] == s["topic"] else 0), 1)
            me = final(s)
            if me <= floor and not (scope == "local" and s is max(side, key=lambda o: (o["base_score"], o["source_count"]))):
                continue  # never eligible (the top local story is the exception: always shown)
            better = sum(1 for o in side if o is not s and (final(o), o["source_count"]) > (me, s["source_count"]))
            if better < slots + margin:
                out.add(s["id"])
    return out
