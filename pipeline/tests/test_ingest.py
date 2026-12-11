from datetime import datetime, timezone

from db import insert_articles_ignore_duplicates, session_scope
from ingest import clean_text, normalise_link, parse_feed
from models import Article
from sqlalchemy import func, select


def test_normalise_link_strips_tracking_fragment_and_slash():
    assert normalise_link("HTTPS://WWW.SVT.se/nyheter/a/?utm_source=rss&utm_medium=x&id=3#top") == "https://www.svt.se/nyheter/a?id=3"
    assert normalise_link("https://gp.se/x/") == normalise_link("https://gp.se/x")


def test_clean_text_strips_html_and_entities():
    assert clean_text("<p>Hej &amp;amp; <b>d&aring;</b></p>") == "Hej & då"


def test_malformed_xml_still_parses(cfg, fixture_bytes):
    res = parse_feed(cfg, cfg.feed("svt"), fixture_bytes("malformed.xml"))
    assert res.bozo is True
    assert len(res.rows) >= 1
    assert all(r["title"] and r["link"].startswith("https://") for r in res.rows)


def test_real_feed_parses_with_times(cfg, fixture_bytes):
    res = parse_feed(cfg, cfg.feed("svt"), fixture_bytes("svt.xml"))
    assert len(res.rows) == 5
    assert res.excluded["live-chat"] == 1  # the real fixture holds one "Chatt:" item
    assert all(r["published_at"].tzinfo is not None for r in res.rows)


def test_tv4_video_only_items_are_skipped(cfg, fixture_bytes):
    res = parse_feed(cfg, cfg.feed("tv4"), fixture_bytes("tv4.xml"))
    assert res.excluded["video-only:no-description"] == 2
    assert len(res.rows) == 4
    assert all(r["description"] for r in res.rows)


def test_opinion_items_are_excluded(cfg, fixture_bytes):
    res = parse_feed(cfg, cfg.feed("dn"), fixture_bytes("dn.xml"))
    assert sum(v for k, v in res.excluded.items() if k.startswith("opinion")) == 2
    assert not any("/ledare/" in r["link"] or "/debatt/" in r["link"] for r in res.rows)


def test_exclusion_patterns(cfg):
    from ingest import exclusion_reason
    f = cfg.feed("ab")
    assert exclusion_reason(cfg, f, "https://x.se/kronika/a", "t", "d", []) == "opinion-kronika"
    assert exclusion_reason(cfg, f, "https://x.se/a", "Veckans quiz", "d", []) == "quiz"
    assert exclusion_reason(cfg, f, "https://x.se/a", "Dagens horoskop", "d", []) == "horoscope"
    assert exclusion_reason(cfg, f, "https://x.se/a", "t", "d", ["Debatt"]) == "opinion-category"
    assert exclusion_reason(cfg, f, "https://x.se/nyheter/a", "Regeringen sänker skatten", "d", ["Nyheter"]) is None


def test_duplicate_links_are_ignored(sqlite_db, cfg, fixture_bytes):
    rows = parse_feed(cfg, cfg.feed("svt"), fixture_bytes("svt.xml")).rows
    dup = dict(rows[0], link=rows[0]["link"] + "/?utm_source=x")
    dup["link"] = normalise_link(dup["link"])
    with session_scope() as s:
        assert insert_articles_ignore_duplicates(s, rows + [dup]) == 5
    with session_scope() as s:
        assert insert_articles_ignore_duplicates(s, rows) == 0
        assert s.execute(select(func.count()).select_from(Article)).scalar() == 5


def test_local_feed_claims_articles_the_national_feed_stored_first(sqlite_db, cfg, fixture_bytes):
    from db import claim_for_local_feed
    rows = parse_feed(cfg, cfg.feed("dn"), fixture_bytes("dn.xml")).rows
    with session_scope() as s:
        insert_articles_ignore_duplicates(s, rows)
    local_rows = [dict(r, feed_id="dngbg", scope="local") for r in rows[:2]]
    with session_scope() as s:
        assert insert_articles_ignore_duplicates(s, local_rows) == 0      # links already owned by dn
        assert claim_for_local_feed(s, local_rows, "dngbg", ["dn"]) == 2
    with session_scope() as s:
        owners = dict(s.execute(select(Article.link, Article.feed_id)).all())
        scopes = {a.scope for a in s.scalars(select(Article).where(Article.feed_id == "dngbg"))}
        assert sorted(owners[r["link"]] for r in local_rows) == ["dngbg", "dngbg"]
        assert scopes == {"local"}
        assert claim_for_local_feed(s, local_rows, "dngbg", []) == 0     # no national sibling: no-op
