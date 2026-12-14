"""Deterministic fake backend for tests and offline UI work."""
from __future__ import annotations

import json
import re
from typing import Callable

from .base import Summarizer


class FakeSummarizer(Summarizer):
    """Returns plausible JSON for every cluster in the prompt, or scripted raw outputs."""

    backend = "fake"

    def __init__(self, model: str = "fake", timeout: int = 1, script: list[str | Exception] | None = None,
                 responder: Callable[[list[str]], str] | None = None):
        super().__init__(model, timeout)
        self.script = list(script or [])
        self.responder = responder
        self.prompts: list[str] = []

    @staticmethod
    def ids_in(prompt: str) -> list[str]:
        return re.findall(r'"cluster_id":\s*"([^"]+)"', prompt.split("CLUSTERS:", 1)[-1])

    def _complete(self, prompt: str, schema: dict) -> str:
        self.prompts.append(prompt)
        ids = self.ids_in(prompt)
        if self.script:
            item = self.script.pop(0)
            if isinstance(item, Exception):
                raise item
            return item
        if self.responder:
            return self.responder(ids)
        return json.dumps({"stories": [self.story(i) for i in ids]}, ensure_ascii=False)

    @staticmethod
    def story(cid: str, topic: str = "society", impact: int = 3) -> dict:
        return {
            "cluster_id": cid, "topic": topic, "impact": impact,
            "sv": {"headline": f"Rubrik {cid}", "summary": "Något hände i Göteborg.", "framing": "Inget ändras för dig i dag."},
            "en": {"headline": f"Headline {cid}", "summary": "Something happened in Gothenburg.", "framing": "Nothing changes for you today."},
        }
