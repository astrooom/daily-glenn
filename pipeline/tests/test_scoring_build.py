from datetime import date, datetime, timedelta, timezone

import numpy as np

from build_edition import assemble, edition_time, preselect, story_from, validate_edition, window_bounds
from clustering import build_clusters
from scoring import base_score, coverage_score
from summarizer.fake import FakeSummarizer
from summarizer.base import StoryResult


def test_coverage_tables(cfg):
    assert [coverage_score(n, "national", cfg) for n in (1, 2, 3, 4, 5, 9)] == [1, 2, 3, 4, 5, 5]
    assert [coverage_score(n, "local", cfg) for n in (1, 2, 3, 7)] == [2, 3.5, 5, 5]


def test_base_score(cfg):
    assert base_score(3.5, 3.7, cfg) == 3.6


def test_window_is_24h_delayed(cfg):
    T = edition_time(date(2026, 12, 11), cfg)
    start, end = window_bounds(T, cfg)
    assert T.isoformat() == "2026-12-11T07:00:00+01:00"
    assert end == T - timedelta(hours=24) and start == T - timedelta(hours=48)


def art(i, scope, outlet, t, title):
    return {"id": i, "feed_id": outlet, "outlet": outlet, "outlet_key": outlet, "short": outlet, "badge_color": "blue",
            "scope": scope, "title": title, "description": "", "url": f"https://x.se/{i}", "published_at": t.isoformat(),
            "image_url": None}


def test_clustering_and_window_selection(cfg):
    T = edition_time(date(2026, 12, 11), cfg)
    start, end = window_bounds(T, cfg)
    inwin, early, late = start + timedelta(hours=2), start - timedelta(hours=3), end + timedelta(hours=3)
    A, A2, AL = "Spårvagnshallen Majorna", "Spårvagnshallen Majorna uppdatering", "Spårvagnshallen Majorna lokalt"
    arts = [art(0, "national", "svt", inwin, A), art(1, "national", "dn", late, A2),
            art(2, "national", "svd", early, "Budget"), art(3, "local", "gp", inwin, "Cykelbana"),
            art(4, "local", "gt", inwin, AL)]
    e = np.eye(4, dtype=np.float32)
    vecs = np.stack([e[0], e[0], e[1], e[2], e[0] * 0.999 + e[3] * 0.01])
    vecs /= np.linalg.norm(vecs, axis=1, keepdims=True)
    clusters = build_clusters(arts, vecs, 0.18, 0.10)
    cands = preselect(clusters, cfg, start, end)
    titles = sorted(tuple(sorted(a["title"] for a in c["articles"])) for c in cands)
    # A + follow-up (and local A joined) is a candidate; B started before the window; C is local.
    assert tuple(sorted((A, A2, AL))) in titles
    assert not any("Budget" in t for t in titles)
    assert (("Cykelbana",) in titles) and ((AL,) in titles)  # local A recorded in both


def test_story_assembly_and_schema(cfg):
    T = edition_time(date(2026, 12, 11), cfg)
    start, _ = window_bounds(T, cfg)
    c = {"cluster_id": "abc", "scope": "local", "earliest": start + timedelta(hours=1), "coverage": 2.0,
         "articles": [art(1, "local", "gp", start + timedelta(hours=1), "T")]}
    r = StoryResult.model_validate(FakeSummarizer.story("abc", impact=0))
    s = story_from(c, r, cfg)
    assert s["base_score"] == 1.0 and s["single_source"] is True
    weak = dict(s, id="weak", base_score=0.5)
    kept = assemble([weak], cfg)  # below the floor, but the top local story is always exported
    assert [k["id"] for k in kept] == ["weak"]
    doc = {"edition_date": "2026-12-11", "published_at": T.isoformat(), "generated_at": T.isoformat(),
           "window": {"from": "a", "to": "b", "delay_hours": 24}, "pipeline_version": "0.1.0",
           "llm": {"backend": "fake", "model": "fake"}, "stories": [s]}
    validate_edition(doc)


def test_no_shared_word_penalty_splits_unrelated_teasers():
    from clustering import agglomerate, keywords
    assert keywords("Spårvagnshallen i Majorna") & keywords("spårvagnshallens framtid")
    v = np.array([[1.0, 0.0], [0.94, 0.341]], dtype=np.float32)  # cosine distance ≈ 0.06
    v /= np.linalg.norm(v, axis=1, keepdims=True)
    texts = ["Putin frös under tal", "Kyliga stämningen efter budgetbråket"]
    assert len(agglomerate(v, 0.12, "complete", texts, 0.0)) == 1   # embeddings alone merge them
    assert len(agglomerate(v, 0.12, "complete", texts, 0.08)) == 2  # no shared word → split
