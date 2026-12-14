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
from scoring import base_score, coverage_score, reachable
from summarizer import (PROMPT_VERSION, ChainSummarizer, FatalSummarizerError, LoginError, QuotaError, StoryResult,
                        TriageResult, make_summarizer, summarize_clusters, triage_clusters)
from summarizer.base import fallback_result
from summarizer.prompt import TRIAGE_VERSION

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
def cache_key(cluster: dict, model: str, version: str = PROMPT_VERSION) -> str:
    links = "\n".join(sorted(a["url"] for a in cluster["articles"]))
    return hashlib.sha256(f"{version}\n{model}\n{links}".encode()).hexdigest()


def make_cache(summarizer, version: str = PROMPT_VERSION, cls=StoryResult):
    """Results are keyed by prompt version, model and the cluster's links. The model is read at call time,
    because a fallback chain can switch model in the middle of a build."""
    def get(cluster: dict):
        with session_scope() as s:
            row = s.get(SummaryCache, cache_key(cluster, summarizer.model, version))
            if row:
                r = cls.model_validate(row.result)
                r.cluster_id = cluster["cluster_id"]
                return r
        return None

    def put(cluster: dict, r) -> None:
        with session_scope() as s:
            s.merge(SummaryCache(key=cache_key(cluster, summarizer.model, version), prompt_version=version,
                                 model=summarizer.model, result=r.model_dump(), created_at=datetime.now(timezone.utc)))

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
    chosen, results, mode, quota = summarise(cands, cfg, summarizer)
    stories = assemble([story_from(c, results[c["cluster_id"]], cfg) for c in chosen], cfg)

    doc = {
        "edition_date": day.isoformat(),
        "published_at": T.isoformat(),
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "window": {"from": start.isoformat(), "to": end.isoformat(), "delay_hours": cfg["edition"]["delay_hours"]},
        "pipeline_version": cfg["pipeline_version"],
        "prompt_version": PROMPT_VERSION,
        "mode": mode,
        "llm": llm_info(summarizer, cands, chosen),
        "stories": stories,
    }
    validate_edition(doc)  # raises before anything is written
    editions = out_dir or (repo_dir() / "editions")
    write_atomic(editions / f"{day.isoformat()}.json", doc)
    update_index(editions)
    doc["_quota"] = quota  # not written: tells the caller when to retry
    return doc, summarizer.calls


def llm_info(summarizer, cands: list[dict], chosen: list[dict]) -> dict:
    usage = summarizer.all_usage if isinstance(summarizer, ChainSummarizer) else summarizer.usage
    backend = summarizer.used if isinstance(summarizer, ChainSummarizer) else summarizer.backend
    return {"backend": backend, "model": summarizer.model, "calls": summarizer.calls,
            "candidates": len(cands), "written": len(chosen), **usage}


def summarise(cands: list[dict], cfg: Config, summarizer) -> tuple[list[dict], dict[str, StoryResult], str, QuotaError | None]:
    """Return (stories to export, results by id, mode, the quota error if one stopped the AI).

    light: pass 1 scores every candidate (topic + impact, large batches); pass 2 writes summaries only
    for stories that can reach some reader's edition (scoring.reachable). full: every candidate is written.
    If every backend is out of quota (or logged out) and llm.plain_on_quota is set, the rest of the
    edition is 'plain': feed headlines and source links, impact from pass 1 or llm.plain_impact.
    """
    llm, ed = cfg["llm"], cfg["edition"]
    pause = llm["pause_seconds"]
    triage: dict[str, TriageResult] = {}
    results: dict[str, StoryResult] = {}
    quota: QuotaError | None = None
    light = llm.get("light", False)
    tget, tput = make_cache(summarizer, TRIAGE_CACHE_VERSION, TriageResult)
    get, put = make_cache(summarizer)
    try:
        if light:
            triage = triage_clusters(cands, summarizer, llm.get("triage_batch_size", 60), pause, tget, tput)
        chosen = pick(cands, triage, cfg) if light else cands
        results = summarize_clusters(chosen, summarizer, llm["batch_size"], pause, get, put)
    except FatalSummarizerError as exc:
        if not (llm.get("plain_on_quota") and isinstance(exc, (QuotaError, LoginError))):
            raise
        quota = exc if isinstance(exc, QuotaError) else QuotaError(str(exc))
        log.warning("no AI backend available (%s): publishing what is done, the rest plain", str(exc)[:200])
        # Batches finished before the error are in the cache: keep them.
        triage = {c["cluster_id"]: t for c in cands if (t := tget(c))} if light else {}
        chosen = pick(cands, triage, cfg, plain_impact=float(llm.get("plain_impact", 2.5)))
        results = {c["cluster_id"]: r for c in chosen if (r := get(c))}
    for c in chosen:
        cid = c["cluster_id"]
        t = triage.get(cid)
        r = results.get(cid) or fallback_result(c)
        if t:  # pass 1 decided what the story is worth; pass 2 only writes
            r.topic, r.impact = t.topic, t.impact
        elif r.fallback:
            r.impact = float(llm.get("plain_impact", 2.5))
        results[cid] = r
    written = sum(not results[c["cluster_id"]].fallback for c in chosen)
    mode = "plain" if quota and not written else ("partial" if quota else ("light" if light else "full"))
    log.info("mode=%s candidates=%d chosen=%d written=%d", mode, len(cands), len(chosen), written)
    return chosen, results, mode, quota


def pick(cands: list[dict], triage: dict[str, TriageResult], cfg: Config, plain_impact: float | None = None) -> list[dict]:
    """Candidates that can reach a reader. Unscored ones are kept (in light mode they get scored by pass 2)."""
    rows, unscored = [], []
    for c in cands:
        t = triage.get(c["cluster_id"])
        if t is None and plain_impact is None:
            unscored.append(c)
            continue
        impact = t.impact if t else plain_impact
        rows.append({"id": c["cluster_id"], "scope": c["scope"], "topic": t.topic if t else "society",
                     "base_score": base_score(c["coverage"], impact, cfg), "source_count": distinct_outlets(c)})
    keep = reachable(rows, cfg["ranking"], int(cfg["edition"].get("reach_margin", 0)))
    return [c for c in cands if c["cluster_id"] in keep] + unscored


TRIAGE_CACHE_VERSION = f"t{TRIAGE_VERSION}"  # fits SummaryCache.prompt_version (String(16))
RETRY_FILE = "retry-build.json"


def note_retry(day: date, reset_seconds: int | None) -> None:
    """Tell the scheduler when the AI quota comes back, so it can rebuild this edition then."""
    from config import cache_dir

    at = datetime.now(timezone.utc) + timedelta(seconds=reset_seconds + 300) if reset_seconds is not None else None
    path = cache_dir() / RETRY_FILE
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({"date": day.isoformat(), "retry_at": at.isoformat() if at else None}), encoding="utf-8")
    log.info("quota resets %s: retry noted", at.isoformat() if at else "at an unknown time")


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
        llm = doc["llm"]
        line = (f"date={day} mode={doc['mode']} stories={len(doc['stories'])} local={local} fallbacks={fallbacks} "
                f"llm_backend={llm['backend']} llm_model={llm['model']} llm_calls={calls} "
                f"chars_in={llm['chars_in']} chars_out={llm['chars_out']} tokens_in={llm['input_tokens']} "
                f"tokens_out={llm['output_tokens']} push={pushed}")
        q = doc.get("_quota")
        if q is not None:
            # Exit 75 (EX_TEMPFAIL): published, but the scheduler should retry once the quota is back.
            note_retry(day, q.reset_seconds)
            return line, 75, calls
        return line, 0, calls

    return run_logged("build", job)


if __name__ == "__main__":
    sys.exit(main())
