"""Gemini CLI fallback backend (`gemini -p`), used only if agy cannot work headless."""
from __future__ import annotations

import json

from .base import Summarizer, SummarizerError
from .cli import run_cli


class GeminiCliSummarizer(Summarizer):
    backend = "gemini"

    def __init__(self, model: str, timeout: int = 240, binary: str = "gemini"):
        super().__init__(model, timeout)
        self.binary = binary

    def _complete(self, prompt: str, schema: dict) -> str:
        args = [self.binary, "-p", prompt, "--output-format", "json"]
        if self.model:
            args += ["-m", self.model]
        out = run_cli(args, self.timeout, {"GEMINI_CLI_DISABLE_AUTO_UPDATE": "1"})
        try:
            envelope = json.loads(out)
        except json.JSONDecodeError:
            return out
        if envelope.get("error"):
            raise SummarizerError(f"gemini error: {envelope['error']}")
        return envelope.get("response") or ""
