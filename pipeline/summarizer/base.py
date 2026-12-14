"""Summarizer interface, output schema and the batching/retry/fallback driver (SPEC §5.6)."""
from __future__ import annotations

import json
import logging
import re
import time
from abc import ABC, abstractmethod
from typing import Callable, Iterable

from pydantic import BaseModel, Field, ValidationError, field_validator

from .prompt import OUTPUT_SCHEMA, TRIAGE_SCHEMA, build_prompt, build_triage_prompt

log = logging.getLogger("summarizer")

TOPIC_KEYS = ("politics", "world", "business", "tech", "health", "society", "culture", "sports")
BANNED_WORDS = re.compile(r"\b(chock\w*|drama\w*|kaos\w*|shock\w*|chaos\w*)\b", re.I)


# ---------- errors: fatal ones stop the build, others trigger retries ----------
class SummarizerError(Exception):
    """A recoverable problem with one call (bad output, timeout)."""


class FatalSummarizerError(SummarizerError):
    """The CLI cannot work at all; retrying other batches is pointless. Message says what to do."""


class CLIMissingError(FatalSummarizerError):
    pass


class LoginError(FatalSummarizerError):
    pass


class QuotaError(FatalSummarizerError):
    """reset_seconds: when the CLI said the quota comes back ("Resets in 1h45m16s"), if it did."""

    def __init__(self, msg: str, reset_seconds: int | None = None):
        super().__init__(msg)
        self.reset_seconds = reset_seconds if reset_seconds is not None else parse_reset(msg)


RESET_RE = re.compile(r"resets? in\s+(?:(\d+)h)?\s*(?:(\d+)m)?\s*(?:(\d+)s)?", re.I)


def parse_reset(text: str) -> int | None:
    m = RESET_RE.search(text or "")
    if not m or not any(m.groups()):
        return None
    h, mi, se = (int(x or 0) for x in m.groups())
    return h * 3600 + mi * 60 + se


# ---------- schema ----------
class StoryText(BaseModel):
    headline: str = Field(min_length=3, max_length=120)
    summary: str = ""
    framing: str = ""

    @field_validator("headline", "summary", "framing")
    @classmethod
    def calm(cls, v: str) -> str:
        v = v.strip().replace("!", ".")
        v = re.sub(r"\.{2,}", ".", v)
        return v


class TriageResult(BaseModel):
    cluster_id: str
    topic: str
    impact: float = Field(ge=0, le=5)


class StoryResult(BaseModel):
    cluster_id: str
    topic: str
    impact: float = Field(ge=0, le=5)
    sv: StoryText
    en: StoryText
    fallback: bool = False


FENCE_RE = re.compile(r"^\s*```(?:json)?\s*|\s*```\s*$", re.I | re.M)


def extract_json(text: str):
    """Strip stray code fences/prose and parse the first JSON array or object found."""
    t = FENCE_RE.sub("", text or "").strip()
    try:
        return json.loads(t)
    except json.JSONDecodeError:
        pass
    # First complete JSON value, ignoring anything after it ("Extra data").
    for start in sorted(i for i in (t.find("["), t.find("{")) if i >= 0):
        try:
            return json.JSONDecoder().raw_decode(t[start:])[0]
        except json.JSONDecodeError:
            continue
    # Find the outermost array/object in surrounding prose.
    starts = [i for i in (t.find("["), t.find("{")) if i >= 0]
    if not starts:
        raise SummarizerError("no JSON found in model output")
    start = min(starts)
    end = max(t.rfind("]"), t.rfind("}"))
    if end <= start:
        raise SummarizerError("unterminated JSON in model output")
    try:
        return json.loads(t[start : end + 1])
    except json.JSONDecodeError as exc:
        raise SummarizerError(f"invalid JSON: {exc}") from exc


def parse_results(text: str, expected_ids: Iterable[str]) -> tuple[dict[str, StoryResult], set[str], set[str]]:
    """Return (valid results by id, ids with a wrong topic, ids missing or invalid)."""
    data = extract_json(text)
    if isinstance(data, dict):
        data = data.get("stories", data.get("results", [data] if "cluster_id" in data else []))
    if not isinstance(data, list):
        raise SummarizerError("model output is not a list")
    expected = set(expected_ids)
    ok: dict[str, StoryResult] = {}
    wrong_topic: set[str] = set()
    for obj in data:
        if not isinstance(obj, dict) or obj.get("cluster_id") not in expected:
            continue
        try:
            r = StoryResult.model_validate(obj)
        except ValidationError as exc:
            log.warning("cluster=%s invalid object: %s", obj.get("cluster_id"), exc.errors()[:2])
            continue
        r.topic = r.topic.strip().lower()
        if r.topic not in TOPIC_KEYS:
            wrong_topic.add(r.cluster_id)
        for t in (r.sv, r.en):
            if len(t.headline) > 70:
                log.info("cluster=%s headline over 70 chars (%d)", r.cluster_id, len(t.headline))
            if BANNED_WORDS.search(t.headline):
                log.info("cluster=%s headline uses a banned word: %s", r.cluster_id, t.headline)
        ok[r.cluster_id] = r
    missing = expected - set(ok)
    return ok, wrong_topic, missing


def parse_triage(text: str, expected_ids: Iterable[str]) -> dict[str, TriageResult]:
    data = extract_json(text)
    if isinstance(data, dict):
        data = data.get("stories", data.get("results", []))
    if not isinstance(data, list):
        raise SummarizerError("model output is not a list")
    expected, ok = set(expected_ids), {}
    for obj in data:
        if not isinstance(obj, dict) or obj.get("cluster_id") not in expected:
            continue
        try:
            r = TriageResult.model_validate(obj)
        except ValidationError:
            continue
        r.topic = r.topic.strip().lower()
        if r.topic not in TOPIC_KEYS:
            r.topic = "society"
        ok[r.cluster_id] = r
    return ok


# ---------- interface ----------
class Summarizer(ABC):
    backend = "abstract"

    def __init__(self, model: str, timeout: int = 240):
        self.model = model
        self.timeout = timeout
        self.calls = 0
        # What we sent and got back, for the run log and before/after comparisons.
        self.usage = {"chars_in": 0, "chars_out": 0, "input_tokens": 0, "output_tokens": 0}

    @abstractmethod
    def _complete(self, prompt: str, schema: dict) -> str:
        """Send one prompt, return the raw model text. Raise *Error classes above."""

    def complete(self, prompt: str, schema: dict | None = None) -> str:
        self.calls += 1
        self.usage["chars_in"] += len(prompt)
        out = self._complete(prompt, schema or OUTPUT_SCHEMA)
        self.usage["chars_out"] += len(out or "")
        return out

    def add_tokens(self, input_tokens: int, output_tokens: int) -> None:
        self.usage["input_tokens"] += int(input_tokens or 0)
        self.usage["output_tokens"] += int(output_tokens or 0)


class ChainSummarizer(Summarizer):
    """Try backends in order; when one is out of quota or logged out, use the next for the rest of the build."""

    def __init__(self, backends: list[Summarizer]):
        super().__init__(backends[0].model, backends[0].timeout)
        self.backends = backends
        self.i = 0
        self.errors: list[str] = []

    @property
    def current(self) -> Summarizer:
        return self.backends[self.i]

    @property
    def backend(self) -> str:  # type: ignore[override]
        return self.current.backend

    @property
    def used(self) -> str:
        return "+".join(b.backend for b in self.backends[: self.i + 1] if b.calls or b is self.current)

    def _complete(self, prompt: str, schema: dict) -> str:
        while True:
            b = self.current
            try:
                return b.complete(prompt, schema)
            except FatalSummarizerError as exc:
                self.errors.append(f"{b.backend}: {exc}")
                if self.i + 1 >= len(self.backends):
                    raise
                log.warning("backend %s unavailable (%s); switching to %s", b.backend, str(exc)[:160], self.backends[self.i + 1].backend)
                self.i += 1
                self.model = self.current.model

    @property
    def all_usage(self) -> dict:
        tot = {k: 0 for k in self.usage}
        for b in self.backends:
            for k, v in b.usage.items():
                tot[k] += v
        return tot


def triage_clusters(
    clusters: list[dict],
    summarizer: Summarizer,
    batch_size: int = 50,
    pause: float = 2.0,
    cache_get: Callable[[dict], TriageResult | None] | None = None,
    cache_put: Callable[[dict, TriageResult], None] | None = None,
    sleep: Callable[[float], None] = time.sleep,
) -> dict[str, TriageResult]:
    """Pass 1 of a light build: topic + impact only, in large batches. A batch that fails twice is split
    in half; a single cluster that still fails is left out (the caller decides what that means)."""
    out: dict[str, TriageResult] = {}
    todo = []
    for c in clusters:
        hit = cache_get(c) if cache_get else None
        if hit:
            out[c["cluster_id"]] = hit
        else:
            todo.append(c)
    first = [True]

    def run(batch: list[dict]) -> None:
        for _ in range(2):
            if not first[0]:
                sleep(pause)
            first[0] = False
            try:
                got = parse_triage(summarizer.complete(build_triage_prompt(batch), TRIAGE_SCHEMA), [c["cluster_id"] for c in batch])
            except FatalSummarizerError:
                raise
            except SummarizerError as exc:
                log.warning("triage batch of %d failed: %s", len(batch), exc)
                continue
            for c in batch:
                r = got.get(c["cluster_id"])
                if r:
                    out[c["cluster_id"]] = r
                    if cache_put:
                        cache_put(c, r)
            missing = [c for c in batch if c["cluster_id"] not in got]
            if not missing:
                return
            batch = missing
        if len(batch) > 1:
            mid = len(batch) // 2
            run(batch[:mid])
            run(batch[mid:])
        else:
            log.warning("cluster=%s could not be scored", batch[0]["cluster_id"])

    for i in range(0, len(todo), batch_size):
        run(todo[i : i + batch_size])
    log.info("triage: %d scored (%d cached), calls so far=%d", len(out), len(clusters) - len(todo), summarizer.calls)
    return out


def fallback_result(cluster: dict) -> StoryResult:
    top = cluster["articles"][0]
    # model_construct: a feed title can be shorter than a written headline may be (or empty).
    text = StoryText.model_construct(headline=(top["title"] or "").strip()[:120] or "—", summary="", framing="")
    return StoryResult(cluster_id=cluster["cluster_id"], topic="society", impact=0, sv=text, en=text.model_copy(), fallback=True)


def summarize_clusters(
    clusters: list[dict],
    summarizer: Summarizer,
    batch_size: int = 8,
    pause: float = 2.0,
    cache_get: Callable[[dict], StoryResult | None] | None = None,
    cache_put: Callable[[dict, StoryResult], None] | None = None,
    sleep: Callable[[float], None] = time.sleep,
) -> dict[str, StoryResult]:
    """Summarise clusters in batches with retry → one-by-one → fallback. Fatal errors propagate."""
    results: dict[str, StoryResult] = {}
    todo = []
    for c in clusters:
        hit = cache_get(c) if cache_get else None
        if hit:
            results[c["cluster_id"]] = hit
        else:
            todo.append(c)
    if len(results):
        log.info("cache hits=%d, to summarise=%d", len(results), len(todo))

    first_call = [True]

    def call(batch: list[dict]) -> tuple[dict[str, StoryResult], set[str], set[str]]:
        if not first_call[0]:
            sleep(pause)
        first_call[0] = False
        text = summarizer.complete(build_prompt(batch))
        return parse_results(text, [c["cluster_id"] for c in batch])

    def attempt(batch: list[dict]) -> tuple[dict[str, StoryResult], set[str], set[str]] | None:
        try:
            return call(batch)
        except FatalSummarizerError:
            raise
        except SummarizerError as exc:
            log.warning("batch of %d failed: %s", len(batch), exc)
            return None

    by_id = {c["cluster_id"]: c for c in todo}
    for i in range(0, len(todo), batch_size):
        batch = todo[i : i + batch_size]
        got: dict[str, StoryResult] = {}
        out = attempt(batch) or attempt(batch)  # retry the batch once
        pending = {c["cluster_id"] for c in batch}
        wrong: set[str] = set()
        if out:
            ok, wrong, _missing = out
            got.update({k: v for k, v in ok.items() if k not in wrong})
            pending -= set(got)
        # One by one for whatever is left (missing, invalid or wrong topic).
        for cid in sorted(pending):
            single = attempt([by_id[cid]])
            if single and cid in single[0]:
                r = single[0][cid]
                if cid in single[1]:
                    log.info("cluster=%s topic %r invalid twice, mapping to society", cid, r.topic)
                    r.topic = "society"
                got[cid] = r
            elif out and cid in wrong and cid in out[0]:
                r = out[0][cid]
                r.topic = "society"
                got[cid] = r
            else:
                log.warning("cluster=%s using fallback (original title, no summary)", cid)
                got[cid] = fallback_result(by_id[cid])
        for cid, r in got.items():
            results[cid] = r
            if cache_put and not r.fallback:
                cache_put(by_id[cid], r)
    log.info("summarizer backend=%s model=%s calls=%d", summarizer.backend, summarizer.model, summarizer.calls)
    return results
