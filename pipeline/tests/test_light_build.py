"""Light builds (DECISIONS D-012): scoring pass, reachability, fallback chain, plain editions, retry info."""
import json
import re
from pathlib import Path

import pytest

import build_edition
from scoring import reachable
from summarizer import make_summarizer
from summarizer.base import ChainSummarizer, LoginError, QuotaError, parse_reset, triage_clusters
from summarizer.fake import FakeSummarizer

WEB_RANKING = Path(__file__).resolve().parents[2] / "web" / "src" / "lib" / "ranking.config.ts"


def row(i, scope="national", topic="politics", base=3.0, n=1):
    return {"id": i, "scope": scope, "topic": topic, "base_score": base, "source_count": n}


def test_ranking_mirror_matches_web(cfg):
    if not WEB_RANKING.exists():
        pytest.skip("web/ not mounted")
    ts = WEB_RANKING.read_text(encoding="utf-8")
    web = {k: float(v) for k, v in re.findall(r"^\s*([A-Z_]+):\s*([\d.]+)", ts, re.M)}
    for k, v in cfg["ranking"].items():
        assert web[k] == float(v), k


def test_reachable_keeps_top_per_side_and_best_case_topic(cfg):
    R = cfg["ranking"]
    nat = [row(f"n{i}", base=4.0 - i * 0.1) for i in range(20)]          # 20 politics stories
    nat.append(row("sport", topic="sports", base=2.0))                     # not eligible unboosted, alone in its topic
    nat.append(row("never", topic="sports", base=0.8))                     # 0.8 + 1.1 = 1.9: never eligible
    loc = [row(f"l{i}", scope="local", base=3.0 - i * 0.1) for i in range(10)]
    got = reachable(nat + loc, R)
    assert {f"n{i}" for i in range(14)} <= got and "n14" not in got      # 14 national slots at most
    assert "sport" in got                                                  # a sports fan sees it (3.1)
    assert "never" not in got
    assert {f"l{i}" for i in range(5)} <= got and "l5" not in got          # round(15 * 0.3) = 5 local slots
    assert "l5" in reachable(nat + loc, R, margin=1)


def test_top_local_always_reachable(cfg):
    got = reachable([row("n", base=4), row("weak", scope="local", base=0.5, topic="culture")], cfg["ranking"])
    assert got == {"n", "weak"}


def clusters(n, scope="national"):
    return [{"cluster_id": f"c{i}", "scope": scope, "coverage": 1.0, "articles": [
        {"outlet": "SVT", "outlet_key": "svt", "published_at": "2026-12-10T08:00:00+00:00", "title": f"T{i}",
         "description": "d", "url": f"https://x.se/{scope}{i}"}]} for i in range(n)]


def test_triage_batches_and_splits():
    fake = FakeSummarizer(script=["garbage", "garbage"])  # first batch fails twice, then halves succeed
    got = triage_clusters(clusters(10), fake, batch_size=10, pause=0, sleep=lambda _: None)
    assert len(got) == 10 and fake.calls == 4
    assert all("topic and impact" in p for p in fake.prompts)


def test_chain_switches_on_quota_and_reports():
    a = FakeSummarizer(model="a", script=[QuotaError("Individual quota reached. Resets in 1h45m16s.")])
    a.backend = "claude"
    b = FakeSummarizer(model="b")
    b.backend = "agy"
    chain = ChainSummarizer([a, b])
    out = chain.complete('CLUSTERS:\n[{"cluster_id": "x"}]')
    assert "x" in out and chain.model == "b" and chain.used == "claude+agy"
    assert chain.all_usage["chars_in"] > 0


def test_parse_reset():
    assert parse_reset("Resets in 137h45m54s.") == 137 * 3600 + 45 * 60 + 54
    assert parse_reset("resets in 12m") == 720
    assert parse_reset("no time here") is None
    assert QuotaError("x Resets in 1h0m0s").reset_seconds == 3600


def test_factory_builds_chain(cfg):
    llm = dict(cfg["llm"], backend="fake", fallback_backends=["fake"])
    assert isinstance(make_summarizer(llm), FakeSummarizer)  # duplicates dropped
    llm = dict(cfg["llm"], backend="claude", fallback_backends=["agy"])
    s = make_summarizer(llm)
    assert isinstance(s, ChainSummarizer) and [b.backend for b in s.backends] == ["claude", "agy"]
    assert s.backends[0].model == "claude-haiku-5-5" and s.backends[1].model == "gemini-4-neon-low"


@pytest.fixture()
def no_cache(monkeypatch):
    monkeypatch.setattr(build_edition, "make_cache", lambda *a, **k: (lambda c: None, lambda c, r: None))


def test_light_writes_only_reachable(cfg, no_cache):
    cands = clusters(40) + clusters(12, "local")
    for i, c in enumerate(cands):
        c["cluster_id"] = f"k{i}"
    # Pass 1 scores impact by position: the first ones matter most.
    def responder(ids):
        return json.dumps({"stories": [dict(FakeSummarizer.story(i), impact=max(0, 5 - int(i[1:]) // 4)) for i in ids]})
    fake = FakeSummarizer(responder=responder)
    chosen, results, mode, quota = build_edition.summarise(cands, cfg, fake)
    assert mode == "light" and quota is None
    assert len(chosen) < len(cands)
    assert fake.calls == 1 + -(-len(chosen) // cfg["llm"]["batch_size"])  # one scoring call + writing calls
    assert all(not results[c["cluster_id"]].fallback for c in chosen)


def test_plain_edition_when_all_backends_are_out(cfg, no_cache):
    cands = clusters(5) + clusters(3, "local")
    for i, c in enumerate(cands):
        c["cluster_id"] = f"p{i}"
    fake = FakeSummarizer(script=[QuotaError("quota reached. Resets in 2h0m0s")])
    chosen, results, mode, quota = build_edition.summarise(cands, cfg, fake)
    assert mode == "plain" and quota.reset_seconds == 7200
    assert chosen and all(results[c["cluster_id"]].fallback for c in chosen)
    assert all(results[c["cluster_id"]].impact == cfg["llm"]["plain_impact"] for c in chosen)


def test_login_error_without_plain_mode_raises(cfg, no_cache):
    llm = dict(cfg["llm"], plain_on_quota=False)
    with pytest.raises(LoginError):
        build_edition.summarise(clusters(2), dict(cfg, llm=llm), FakeSummarizer(script=[LoginError("expired")]))


def test_cache_versions_fit_the_column():
    from models import SummaryCache
    from summarizer import PROMPT_VERSION
    n = SummaryCache.__table__.c.prompt_version.type.length
    assert len(build_edition.TRIAGE_CACHE_VERSION) <= n and len(PROMPT_VERSION) <= n


def test_topic_keys_match_config(cfg):
    from summarizer.prompt import TOPIC_KEYS
    assert tuple(t["key"] for t in cfg["topics"]) == TOPIC_KEYS
    assert "world" not in TOPIC_KEYS  # dropped 2026-12-15 (DECISIONS D-013)
