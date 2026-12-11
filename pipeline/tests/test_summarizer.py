import json

import pytest

from summarizer.base import (LoginError, SummarizerError, extract_json, parse_results, summarize_clusters)
from summarizer.fake import FakeSummarizer


def clusters(n):
    return [{"cluster_id": f"c{i}", "scope": "local", "articles": [
        {"outlet": "GP", "published_at": "2026-12-10T08:00:00+00:00", "title": f"Titel {i}", "description": "Text."}]}
        for i in range(n)]


def test_code_fences_are_stripped():
    raw = "```json\n" + json.dumps({"stories": [FakeSummarizer.story("a")]}) + "\n```"
    ok, wrong, missing = parse_results(raw, ["a"])
    assert "a" in ok and not wrong and not missing


def test_bare_array_and_prose_around_json():
    raw = "Here you go:\n" + json.dumps([FakeSummarizer.story("a")]) + "\nThanks"
    ok, _, _ = parse_results(raw, ["a"])
    assert ok["a"].en.headline == "Headline a"


def test_bad_json_raises():
    with pytest.raises(SummarizerError):
        extract_json("{not json")


def test_exclamation_marks_removed():
    s = FakeSummarizer.story("a"); s["en"]["headline"] = "Big news!"
    ok, _, _ = parse_results(json.dumps([s]), ["a"])
    assert "!" not in ok["a"].en.headline


def test_batch_retry_then_one_by_one_then_fallback():
    cs = clusters(3)
    good = lambda ids: json.dumps({"stories": [FakeSummarizer.story(i) for i in ids if i != "c2"]})
    # batch fails twice (bad JSON), then singles: c0 ok, c1 ok, c2 omitted -> fallback
    fake = FakeSummarizer(script=["nope", "{broken"], responder=good)
    res = summarize_clusters(cs, fake, batch_size=8, pause=0, sleep=lambda _: None)
    assert fake.calls == 2 + 3
    assert not res["c0"].fallback and not res["c1"].fallback
    assert res["c2"].fallback and res["c2"].sv.headline == "Titel 2" and res["c2"].sv.summary == ""


def test_wrong_topic_retried_once_then_mapped_to_society():
    bad = lambda ids: json.dumps({"stories": [FakeSummarizer.story(i, topic="opinion") for i in ids]})
    fake = FakeSummarizer(responder=bad)
    res = summarize_clusters(clusters(1), fake, pause=0, sleep=lambda _: None)
    assert fake.calls == 2
    assert res["c0"].topic == "society" and not res["c0"].fallback


def test_wrong_topic_fixed_on_retry():
    script = [json.dumps([FakeSummarizer.story("c0", topic="sport")]), json.dumps([FakeSummarizer.story("c0", topic="sports")])]
    res = summarize_clusters(clusters(1), FakeSummarizer(script=script), pause=0, sleep=lambda _: None)
    assert res["c0"].topic == "sports"


def test_login_error_is_fatal():
    fake = FakeSummarizer(script=[LoginError("expired")])
    with pytest.raises(LoginError):
        summarize_clusters(clusters(2), fake, pause=0, sleep=lambda _: None)


def test_cache_avoids_calls():
    store = {}
    fake = FakeSummarizer()
    get = lambda c: store.get(c["cluster_id"])
    put = lambda c, r: store.__setitem__(c["cluster_id"], r)
    summarize_clusters(clusters(3), fake, pause=0, cache_get=get, cache_put=put, sleep=lambda _: None)
    assert fake.calls == 1
    summarize_clusters(clusters(3), fake, pause=0, cache_get=get, cache_put=put, sleep=lambda _: None)
    assert fake.calls == 1


def test_batching_respects_batch_size():
    fake = FakeSummarizer()
    summarize_clusters(clusters(17), fake, batch_size=8, pause=0, sleep=lambda _: None)
    assert fake.calls == 3


def test_cli_error_classification():
    from summarizer.cli import classify
    from summarizer.base import CLIMissingError, QuotaError
    assert isinstance(classify("agy", "Error: not logged in, please sign in"), LoginError)
    assert isinstance(classify("agy", "429 RESOURCE_EXHAUSTED"), QuotaError)
    assert isinstance(classify("agy", "flag provided but not defined: -print"), CLIMissingError)


def test_extra_data_after_json_is_ignored():
    raw = json.dumps({"stories": [FakeSummarizer.story("a")]}) + "\n" + json.dumps({"note": "x"})
    ok, _, _ = parse_results(raw, ["a"])
    assert "a" in ok
