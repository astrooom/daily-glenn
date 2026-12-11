"""Build one day's edition (SPEC §5): window → embed → cluster → score → summarise → JSON → publish.

    python build_edition.py                    # today's edition (Stockholm date)
    python build_edition.py --date 2026-12-11  # any day; re-running overwrites that date only
    python build_edition.py --no-push          # write files, don't commit/push
"""
from __future__ import annotations

import argparse
import hashlib
import json
import logging
import os
import sys
import tempfile
from datetime import date, datetime, time, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

import numpy as np
from sqlalchemy import select

from clustering import article_text, build_clusters, e5_embedder
from config import Config, load_config, repo_dir
from db import session_scope
from models import Article, Embedding, SummaryCache
from runlog import run_logged
from scoring import base_score, coverage_score
from summarizer import PROMPT_VERSION, StoryResult, make_summarizer, summarize_clusters

log = logging.getLogger("build")
_HERE = Path(__file__).resolve().parent
SCHEMA_PATH = next((p for p in (_HERE.parent / "docs" / "edition.schema.json", _HERE / "edition.schema.json") if p.exists()), _HERE / "edition.schema.json")


def edition_time(day: date, cfg: Config) -> datetime:
    hh, mm = map(int, cfg["schedule"]["edition_time"].split(":"))
    return datetime.combine(day, time(hh, mm), tzinfo=ZoneInfo(cfg["timezone"]))


def window_bounds(T: datetime, cfg: Config) -> tuple[datetime, datetime]:
    e = cfg["edition"]
    end = T - timedelta(hours=e["delay_hours"])
    return end - timedelta(hours=e["window_hours"]), end


# ---------- data loading ----------
def load_articles(cfg: Config, T: datetime) -> list[dict]:
    """Articles from one window before the candidate window up to T, so a story that started
    before the window is recognised (and excluded) and follow-ups up to T are included."""
    start, _ = window_bounds(T, cfg)
    lookback = start - timedelta(hours=cfg["edition"]["window_hours"])
    feeds = {f.id: f for f in cfg.feeds}
    with session_scope() as s:
        rows = s.execute(
            select(Article).where(Article.published_at >= lookback, Article.published_at < T).order_by(Article.published_at)
        ).scalars().all()
    out = []
    for r in rows:
        f = feeds.get(r.feed_id)
        if not f:
            continue
        pub = r.published_at if r.published_at.tzinfo else r.published_at.replace(tzinfo=timezone.utc)
        out.append(
            {
                "id": r.id, "feed_id": r.feed_id, "outlet": f.name, "outlet_key": f.outlet_key, "short": f.short,
                "badge_color": f.badge_color, "scope": r.scope, "title": r.title, "description": r.description or "",
                "url": r.link, "published_at": pub.astimezone(timezone.utc).isoformat(), "image_url": r.image_url,
            }
        )
    return out


def embed_articles(articles: list[dict], model_name: str) -> np.ndarray:
    ids = [a["id"] for a in articles]
    with session_scope() as s:
        cached = {
            e.article_id: e.vector
            for e in s.execute(select(Embedding).where(Embedding.model == model_name, Embedding.article_id.in_(ids))).scalars()
        }
    missing = [a for a in articles if a["id"] not in cached]
    if missing:
        vecs = e5_embedder(model_name)([article_text(a) for a in missing])
        with session_scope() as s:
            for a, v in zip(missing, vecs):
                vec = [round(float(x), 6) for x in v]
                cached[a["id"]] = vec
                s.add(Embedding(article_id=a["id"], model=model_name, vector=vec))
    log.info("embeddings: %d cached, %d computed", len(articles) - len(missing), len(missing))
    return np.asarray([cached[i] for i in ids], dtype=np.float32)


# ---------- LLM cache ----------
def cache_key(cluster: dict, model: str) -> str:
    links = "\n".join(sorted(a["url"] for a in cluster["articles"]))
    return hashlib.sha256(f"{PROMPT_VERSION}\n{model}\n{links}".encode()).hexdigest()


def make_cache(model: str):
    def get(cluster: dict) -> StoryResult | None:
        with session_scope() as s:
            row = s.get(SummaryCache, cache_key(cluster, model))
            if row:
                r = StoryResult.model_validate(row.result)
                r.cluster_id = cluster["cluster_id"]
                return r
        return None

    def put(cluster: dict, r: StoryResult) -> None:
        with session_scope() as s:
            s.merge(SummaryCache(key=cache_key(cluster, model), prompt_version=PROMPT_VERSION, model=model,
                                 result=r.model_dump(), created_at=datetime.now(timezone.utc)))

    return get, put


# ---------- selection & assembly ----------
def distinct_outlets(cluster: dict) -> int:
    return len({a["outlet_key"] for a in cluster["articles"]})


def preselect(clusters: list[dict], cfg: Config, start: datetime, end: datetime) -> list[dict]:
    """Candidates whose earliest article falls in the window; national capped by coverage (SPEC 5.5)."""
    cands = [c for c in clusters if start <= c["earliest"] < end]
    for c in cands:
        c["coverage"] = coverage_score(distinct_outlets(c), c["scope"], cfg)
    national = sorted((c for c in cands if c["scope"] == "national"),
                      key=lambda c: (-c["coverage"], -len(c["articles"]), c["earliest"]))
    local = [c for c in cands if c["scope"] == "local"]
    return national[: cfg["edition"]["export_max_national"]] + local


def story_from(cluster: dict, r: StoryResult, cfg: Config) -> dict:
    impact = float(r.impact)
    base = base_score(cluster["coverage"], impact, cfg)
    arts = cluster["articles"]
    seen, sources = set(), []
    for a in arts:
        if a["url"] in seen:
            continue
        seen.add(a["url"])
        sources.append({"feed_id": a["feed_id"], "outlet": a["outlet"], "short": a["short"], "badge_color": a["badge_color"],
                        "title": a["title"], "url": a["url"], "published_at": a["published_at"]})
    img = next(({"url": a["image_url"], "credit": a["outlet"]} for a in arts if a.get("image_url")), None)
    n_outlets = distinct_outlets(cluster)
    return {
        "id": cluster["cluster_id"],
        "scope": cluster["scope"],
        "topic": r.topic,
        "base_score": base,
        "score_parts": {"coverage": cluster["coverage"], "impact": impact},
        "source_count": n_outlets,
        "single_source": n_outlets == 1,
        "first_published": cluster["earliest"].astimezone(timezone.utc).isoformat(),
        "image": img,
        "sv": r.sv.model_dump(),
        "en": r.en.model_dump(),
        "sources": sources,
        "fallback": r.fallback,
    }


def assemble(stories: list[dict], cfg: Config) -> list[dict]:
    """Keep stories with base above the export floor, plus the top local story always."""
    floor = cfg["edition"]["export_min_base"]
    keep = [s for s in stories if s["base_score"] > floor]
    if cfg["edition"].get("always_export_top_local"):
        locals_ = sorted((s for s in stories if s["scope"] == "local"), key=lambda s: (-s["base_score"], -s["source_count"]))
        if locals_ and locals_[0] not in keep:
            keep.append(locals_[0])
    return sorted(keep, key=lambda s: (-s["base_score"], -s["source_count"]))


def validate_edition(doc: dict) -> None:
    import jsonschema

    schema = json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))
    jsonschema.validate(doc, schema)


def write_atomic(path: Path, data: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=".tmp-", suffix=".json")
    with os.fdopen(fd, "w", encoding="utf-8") as fh:
        json.dump(data, fh, ensure_ascii=False, indent=1)
        fh.write("\n")
    os.chmod(tmp, 0o644)
    os.replace(tmp, path)


def update_index(editions_dir: Path) -> dict:
    items = []
    for p in sorted(editions_dir.glob("????-??-??.json"), reverse=True):
        try:
            d = json.loads(p.read_text(encoding="utf-8"))
            items.append({"date": d["edition_date"], "published_at": d["published_at"], "story_count": len(d["stories"])})
        except (OSError, ValueError, KeyError) as exc:
            log.warning("skipping unreadable edition %s: %s", p.name, exc)
    index = {"generated_at": datetime.now(timezone.utc).isoformat(), "editions": items}
    write_atomic(editions_dir / "index.json", index)
    return index


def build(day: date, cfg: Config, summarizer=None, out_dir: Path | None = None) -> tuple[dict, int]:
    T = edition_time(day, cfg)
    start, end = window_bounds(T, cfg)
    articles = load_articles(cfg, T)
    log.info("edition=%s window=[%s, %s) articles_loaded=%d", day, start.isoformat(), end.isoformat(), len(articles))
    if not articles:
        raise RuntimeError("no articles in the window; is ingest running? (docker compose logs scheduler)")

    vectors = embed_articles(articles, cfg["clustering"]["model"])
    clusters = build_clusters(articles, vectors, cfg["clustering"]["distance_threshold"], cfg["clustering"]["local_join_national_threshold"],
                              cfg["clustering"].get("linkage", "complete"),
                              cfg["clustering"].get("no_overlap_penalty", 0.08))
    cands = preselect(clusters, cfg, start, end)
    log.info("clusters=%d candidates=%d (national=%d local=%d)", len(clusters), len(cands),
             sum(c["scope"] == "national" for c in cands), sum(c["scope"] == "local" for c in cands))
    if not cands:
        raise RuntimeError("no candidate stories in the window")

    summarizer = summarizer or make_summarizer(cfg["llm"])
    get, put = make_cache(summarizer.model)
    results = summarize_clusters(cands, summarizer, cfg["llm"]["batch_size"], cfg["llm"]["pause_seconds"], get, put)
    stories = assemble([story_from(c, results[c["cluster_id"]], cfg) for c in cands], cfg)

    doc = {
        "edition_date": day.isoformat(),
        "published_at": T.isoformat(),
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "window": {"from": start.isoformat(), "to": end.isoformat(), "delay_hours": cfg["edition"]["delay_hours"]},
        "pipeline_version": cfg["pipeline_version"],
        "prompt_version": PROMPT_VERSION,
        "llm": {"backend": summarizer.backend, "model": summarizer.model, "calls": summarizer.calls},
        "stories": stories,
    }
    validate_edition(doc)  # raises before anything is written
    editions = out_dir or (repo_dir() / "editions")
    write_atomic(editions / f"{day.isoformat()}.json", doc)
    update_index(editions)
    return doc, summarizer.calls


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--date", help="YYYY-MM-DD (default: today in Stockholm)")
    ap.add_argument("--no-push", action="store_true")
    args = ap.parse_args(argv)
    cfg = load_config()
    day = date.fromisoformat(args.date) if args.date else datetime.now(ZoneInfo(cfg["timezone"])).date()
    push = os.environ.get("DG_PUSH", "0") == "1" and not args.no_push

    def job():
        import publish

        if push:
            publish.prepare_repo()
        doc, calls = build(day, cfg)
        fallbacks = sum(s["fallback"] for s in doc["stories"])
        local = sum(s["scope"] == "local" for s in doc["stories"])
        pushed = publish.commit_and_push(day) if push else "skipped"
        return (f"date={day} stories={len(doc['stories'])} local={local} fallbacks={fallbacks} "
                f"llm_backend={doc['llm']['backend']} llm_calls={calls} push={pushed}", 0, calls)

    return run_logged("build", job)


if __name__ == "__main__":
    sys.exit(main())
