"""Fetch every enabled RSS feed and upsert its items (SPEC §4).

    python ingest.py              # fetch all enabled feeds
    python ingest.py --validate   # fetch ignoring cache headers, report dead/empty feeds
"""
from __future__ import annotations

import argparse
import html
import logging
import re
import sys
from collections import Counter
from dataclasses import dataclass, field
from datetime import datetime, timezone
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

import feedparser
import httpx

from config import Config, Feed, load_config
from db import claim_for_local_feed, insert_articles_ignore_duplicates, session_scope
from models import FeedState
from runlog import run_logged

log = logging.getLogger("ingest")

TRACKING_PARAMS = re.compile(r"^(utm_.*|fbclid|gclid|mc_cid|mc_eid|ref|cmpid|xtor)$", re.I)
TAG_RE = re.compile(r"<[^>]+>")
WS_RE = re.compile(r"\s+")


def normalise_link(url: str) -> str:
    """Strip tracking params, fragments and trailing slashes; lower-case scheme and host."""
    url = (url or "").strip()
    parts = urlsplit(url)
    query = [(k, v) for k, v in parse_qsl(parts.query, keep_blank_values=True) if not TRACKING_PARAMS.match(k)]
    path = parts.path.rstrip("/") or ""
    return urlunsplit((parts.scheme.lower() or "https", parts.netloc.lower(), path, urlencode(query), ""))


def clean_text(raw: str | None) -> str:
    """Strip HTML and decode entities (twice, for double-encoded feeds)."""
    text = html.unescape(TAG_RE.sub(" ", raw or ""))
    text = html.unescape(text)
    return WS_RE.sub(" ", text).strip()


def _entry_time(entry) -> datetime | None:
    for key in ("published_parsed", "updated_parsed", "created_parsed"):
        t = entry.get(key)
        if t:
            return datetime(*t[:6], tzinfo=timezone.utc)
    return None


def _entry_image(entry) -> str | None:
    for m in entry.get("media_content", []) or []:
        url = m.get("url")
        if url and (m.get("medium") in (None, "image") or (m.get("type") or "").startswith("image")):
            return url
    for m in entry.get("media_thumbnail", []) or []:
        if m.get("url"):
            return m["url"]
    for enc in entry.get("enclosures", []) or []:
        if (enc.get("type") or "").startswith("image") and enc.get("href"):
            return enc["href"]
    return None


def _categories(entry) -> list[str]:
    return [t.get("term", "") for t in entry.get("tags", []) or [] if t.get("term")]


@dataclass
class ParseResult:
    rows: list[dict] = field(default_factory=list)
    excluded: Counter = field(default_factory=Counter)
    bozo: bool = False


def exclusion_reason(cfg: Config, feed: Feed, link: str, title: str, description: str, categories: list[str]) -> str | None:
    rules = cfg["ingest"]
    vo = rules.get("video_only") or {}
    if feed.id in vo.get("feeds", []):
        if not description:
            return "video-only:no-description"
        if vo.get("link") and re.search(vo["link"], link, re.I):
            return "video-only:link"
        if vo.get("title") and re.search(vo["title"], title, re.I):
            return "video-only:title"
    for rule in rules.get("exclude", []):
        if rule.get("link") and re.search(rule["link"], link, re.I):
            return rule["name"]
        if rule.get("title") and re.search(rule["title"], title, re.I):
            return rule["name"]
        if rule.get("category") and any(re.search(rule["category"], c.strip(), re.I) for c in categories):
            return rule["name"]
    return None


def parse_feed(cfg: Config, feed: Feed, content: bytes | str, now: datetime | None = None) -> ParseResult:
    """Parse feed XML (tolerant of broken XML) into article rows."""
    now = now or datetime.now(timezone.utc)
    parsed = feedparser.parse(content)
    res = ParseResult(bozo=bool(parsed.get("bozo")))
    for e in parsed.entries:
        raw_link = e.get("link") or e.get("id") or ""
        title = clean_text(e.get("title"))
        if not raw_link or not title:
            res.excluded["missing-link-or-title"] += 1
            continue
        link = normalise_link(raw_link)
        description = clean_text(e.get("summary") or e.get("description"))
        reason = exclusion_reason(cfg, feed, link, title, description, _categories(e))
        if reason:
            res.excluded[reason] += 1
            continue
        res.rows.append(
            {
                "link": link,
                "feed_id": feed.id,
                "scope": feed.scope,
                "title": title,
                "description": description,
                "published_at": _entry_time(e) or now,
                "first_seen_at": now,
                "image_url": _entry_image(e),
            }
        )
    return res


def fetch(cfg: Config, feed: Feed, state: FeedState | None, use_cache: bool = True) -> httpx.Response:
    headers = {"User-Agent": cfg["ingest"]["user_agent"], "Accept": "application/rss+xml, application/xml;q=0.9, */*;q=0.5"}
    if use_cache and state:
        if state.etag:
            headers["If-None-Match"] = state.etag
        if state.last_modified:
            headers["If-Modified-Since"] = state.last_modified
    with httpx.Client(timeout=cfg["ingest"]["timeout_seconds"], follow_redirects=True) as client:
        return client.get(feed.url, headers=headers)


def ingest(cfg: Config, validate: bool = False) -> dict:
    totals = {"feeds": 0, "fetched": 0, "not_modified": 0, "failed": 0, "items": 0, "inserted": 0, "excluded": Counter(), "problems": []}
    for feed in cfg.feeds:
        if not feed.enabled and not validate:
            continue
        totals["feeds"] += 1
        with session_scope() as s:
            state = s.get(FeedState, feed.id) or FeedState(feed_id=feed.id)
            s.add(state)
            now = datetime.now(timezone.utc)
            state.last_fetched_at = now
            try:
                resp = fetch(cfg, feed, state, use_cache=not validate)
            except httpx.HTTPError as exc:
                totals["failed"] += 1
                state.last_status = f"error:{type(exc).__name__}"
                totals["problems"].append(f"{feed.id}: {type(exc).__name__}: {exc}")
                log.warning("feed=%s fetch failed: %s", feed.id, exc)
                continue
            if resp.status_code == 304:
                totals["not_modified"] += 1
                state.last_status = "304"
                log.info("feed=%s not modified", feed.id)
                continue
            if resp.status_code >= 400:
                totals["failed"] += 1
                state.last_status = f"http:{resp.status_code}"
                totals["problems"].append(f"{feed.id}: HTTP {resp.status_code} from {feed.url}")
                log.warning("feed=%s HTTP %s", feed.id, resp.status_code)
                continue
            totals["fetched"] += 1
            state.etag = resp.headers.get("ETag")
            state.last_modified = resp.headers.get("Last-Modified")
            res = parse_feed(cfg, feed, resp.content, now)
            state.last_status = "ok" + (" (malformed xml)" if res.bozo else "")
            state.last_item_count = len(res.rows)
            inserted = insert_articles_ignore_duplicates(s, res.rows)
            claimed = 0
            if feed.scope == "local" and feed.brand:
                national = [f.id for f in cfg.feeds if f.brand == feed.brand and f.scope == "national"]
                claimed = claim_for_local_feed(s, res.rows, feed.id, national)
            totals["items"] += len(res.rows)
            totals["inserted"] += inserted
            totals["excluded"].update(res.excluded)
            if not res.rows:
                totals["problems"].append(f"{feed.id}: feed returned no usable items ({feed.url})")
            log.info(
                "feed=%s items=%d new=%d%s excluded=%s%s",
                feed.id, len(res.rows), inserted, f" claimed_from_national={claimed}" if claimed else "",
                dict(res.excluded) or "{}", " bozo" if res.bozo else "",
            )
    for rule, n in totals["excluded"].most_common():
        log.info("exclude rule=%s count=%d", rule, n)
    return totals


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--validate", action="store_true", help="ignore cache headers and report dead/empty feeds")
    args = ap.parse_args(argv)
    cfg = load_config()

    def job():
        t = ingest(cfg, validate=args.validate)
        msg = (
            f"feeds={t['feeds']} fetched={t['fetched']} 304={t['not_modified']} failed={t['failed']} "
            f"items={t['items']} new={t['inserted']} excluded={sum(t['excluded'].values())}"
        )
        if t["problems"]:
            msg += " problems=" + "; ".join(t["problems"])
        return msg, (1 if t["failed"] == t["feeds"] else 0)

    return run_logged("ingest", job)


if __name__ == "__main__":
    sys.exit(main())
