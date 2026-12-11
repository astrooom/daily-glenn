"""Prove the configured LLM backend works from wherever this runs (SPEC §10).

    docker compose exec scheduler python check_llm.py
"""
from __future__ import annotations

import sys

from config import load_config
from runlog import setup_logging
from summarizer import FatalSummarizerError, make_summarizer, summarize_clusters

SAMPLE = [
    {"cluster_id": "check-1", "scope": "local", "articles": [
        {"outlet": "Göteborgs-Posten", "published_at": "2026-12-10T08:00:00+00:00",
         "title": "Spårvagnshallen i Majorna blir kulturhus",
         "description": "Göteborgs stad renoverar den gamla vagnhallen från 1904. Där ska det bli scener, kaféer och ateljéer. Bygget börjar i höst."}]},
    {"cluster_id": "check-2", "scope": "national", "articles": [
        {"outlet": "SVT Nyheter", "published_at": "2026-12-10T09:00:00+00:00",
         "title": "Riksbanken lämnar räntan oförändrad", "description": "Styrräntan ligger kvar på samma nivå, meddelar Riksbanken."},
        {"outlet": "Dagens Nyheter", "published_at": "2026-12-10T09:05:00+00:00",
         "title": "Räntan oförändrad – Riksbanken avvaktar", "description": "Riksbanken väntar med att ändra styrräntan."}]},
]


def main() -> int:
    setup_logging()
    cfg = load_config()
    s = make_summarizer(cfg["llm"])
    try:
        res = summarize_clusters(SAMPLE, s, batch_size=8, pause=0)
    except FatalSummarizerError as exc:
        print(f"LLM CHECK FAILED ({s.backend}): {exc}")
        return 2
    bad = [k for k, v in res.items() if v.fallback]
    for k, v in res.items():
        print(f"{k}: topic={v.topic} impact={v.impact} sv={v.sv.headline!r} en={v.en.headline!r}")
    ok = not bad
    print(f"LLM CHECK {'OK' if ok else 'FAILED'} backend={s.backend} model={s.model} calls={s.calls} fallbacks={bad}")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
