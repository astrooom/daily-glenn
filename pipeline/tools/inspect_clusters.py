"""Print the clusters for one edition window, for tuning clustering.distance_threshold.

    docker compose run --rm pipeline python tools/inspect_clusters.py --date 2026-12-11 [--threshold 0.18] [--all]
"""
from __future__ import annotations

import argparse
import sys
from collections import Counter
from datetime import date, datetime
from pathlib import Path
from zoneinfo import ZoneInfo

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from build_edition import distinct_outlets, edition_time, embed_articles, load_articles, preselect, window_bounds  # noqa: E402
from clustering import build_clusters  # noqa: E402
from config import load_config  # noqa: E402
from runlog import setup_logging  # noqa: E402


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--date")
    ap.add_argument("--threshold", type=float)
    ap.add_argument("--linkage")
    ap.add_argument("--penalty", type=float)
    ap.add_argument("--all", action="store_true", help="also print single-article clusters")
    args = ap.parse_args()
    setup_logging()
    cfg = load_config()
    day = date.fromisoformat(args.date) if args.date else datetime.now(ZoneInfo(cfg["timezone"])).date()
    thr = args.threshold if args.threshold is not None else cfg["clustering"]["distance_threshold"]
    T = edition_time(day, cfg)
    start, end = window_bounds(T, cfg)
    arts = load_articles(cfg, T)
    vecs = embed_articles(arts, cfg["clustering"]["model"])
    clusters = build_clusters(arts, vecs, thr, cfg["clustering"]["local_join_national_threshold"],
                              args.linkage or cfg["clustering"].get("linkage", "complete"),
                              args.penalty if args.penalty is not None else cfg["clustering"].get("no_overlap_penalty", 0.08))
    cands = preselect(clusters, cfg, start, end)
    sizes = Counter(len(c["articles"]) for c in cands)
    print(f"\nedition {day}  threshold {thr}  articles {len(arts)}  clusters {len(clusters)}  candidates {len(cands)}")
    print("max cluster size:", max(len(c["articles"]) for c in cands))
    print("candidate sizes:", dict(sorted(sizes.items())))
    print("outlets per candidate:", dict(sorted(Counter(distinct_outlets(c) for c in cands).items())))
    for c in sorted(cands, key=lambda c: (-distinct_outlets(c), -len(c["articles"]))):
        if len(c["articles"]) < 2 and not args.all:
            continue
        print(f"\n[{c['scope']}] {c['cluster_id']}  outlets={distinct_outlets(c)} coverage={c['coverage']}")
        for a in c["articles"]:
            print(f"   {a['published_at'][5:16]} {a['feed_id']:8} {a['title'][:100]}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
