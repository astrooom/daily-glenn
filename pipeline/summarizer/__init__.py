"""Summarizer backends, selected by llm.backend in config. The pipeline only sees `Summarizer`."""
from __future__ import annotations

from .base import (ChainSummarizer, CLIMissingError, FatalSummarizerError, LoginError, QuotaError, StoryResult,
                   Summarizer, SummarizerError, TriageResult, summarize_clusters, triage_clusters)
from .prompt import PROMPT_VERSION


def make_summarizer(llm_cfg: dict) -> Summarizer:
    """llm.backend, then each of llm.fallback_backends in order if one runs out of quota or is logged out."""
    names = [llm_cfg.get("backend", "agy"), *[b for b in llm_cfg.get("fallback_backends", []) if b != llm_cfg.get("backend")]]
    backends = [make_backend(n, llm_cfg, primary=(i == 0)) for i, n in enumerate(names)]
    return backends[0] if len(backends) == 1 else ChainSummarizer(backends)


def make_backend(backend: str, llm_cfg: dict, primary: bool = True) -> Summarizer:
    timeout = int(llm_cfg.get("timeout_seconds", 240))
    # llm.model applies to the primary backend (DG_LLM_MODEL overrides it); others use <backend>_model.
    model = llm_cfg["model"] if primary and llm_cfg.get("model") else llm_cfg.get(f"{backend}_model", "")
    if backend == "claude":
        from .claude import ClaudeCliSummarizer
        return ClaudeCliSummarizer(model or "claude-haiku-5-5", timeout, llm_cfg.get("claude_binary", "claude"))
    if backend == "agy":
        from .agy import AgyCliSummarizer
        return AgyCliSummarizer(model or "gemini-4-neon-low", timeout, llm_cfg.get("agy_binary", "agy"))
    if backend == "gemini":
        from .gemini import GeminiCliSummarizer
        return GeminiCliSummarizer(model, timeout, llm_cfg.get("gemini_binary", "gemini"))
    if backend == "fake":
        from .fake import FakeSummarizer
        return FakeSummarizer()
    raise ValueError(f"unknown llm.backend {backend!r}")


__all__ = ["make_summarizer", "summarize_clusters", "triage_clusters", "Summarizer", "ChainSummarizer", "StoryResult",
           "TriageResult", "SummarizerError",
           "FatalSummarizerError", "LoginError", "QuotaError", "CLIMissingError", "PROMPT_VERSION"]
