"""Summarizer backends, selected by llm.backend in config. The pipeline only sees `Summarizer`."""
from __future__ import annotations

from .base import (CLIMissingError, FatalSummarizerError, LoginError, QuotaError, StoryResult, Summarizer,
                   SummarizerError, summarize_clusters)
from .prompt import PROMPT_VERSION


def make_summarizer(llm_cfg: dict) -> Summarizer:
    backend = llm_cfg.get("backend", "agy")
    timeout = int(llm_cfg.get("timeout_seconds", 240))
    if backend == "agy":
        from .agy import AgyCliSummarizer
        return AgyCliSummarizer(llm_cfg["model"], timeout, llm_cfg.get("agy_binary", "agy"))
    if backend == "gemini":
        from .gemini import GeminiCliSummarizer
        return GeminiCliSummarizer(llm_cfg.get("gemini_model", ""), timeout, llm_cfg.get("gemini_binary", "gemini"))
    if backend == "fake":
        from .fake import FakeSummarizer
        return FakeSummarizer()
    raise ValueError(f"unknown llm.backend {backend!r}")


__all__ = ["make_summarizer", "summarize_clusters", "Summarizer", "StoryResult", "SummarizerError",
           "FatalSummarizerError", "LoginError", "QuotaError", "CLIMissingError", "PROMPT_VERSION"]
