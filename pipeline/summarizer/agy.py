"""Antigravity CLI backend: `agy --print` one-shot mode (no ACP client needed, see DECISIONS D-002)."""
from __future__ import annotations

import json

from .base import Summarizer, SummarizerError
from .cli import classify, run_cli
from .prompt import OUTPUT_SCHEMA


class AgyCliSummarizer(Summarizer):
    backend = "agy"

    def __init__(self, model: str, timeout: int = 240, binary: str = "agy"):
        super().__init__(model, timeout)
        self.binary = binary

    def _complete(self, prompt: str) -> str:
        args = [
            self.binary,
            "--print", prompt,
            "--output-format", "json",
            "--model", self.model,
            "--sandbox",                      # terminal restrictions on
            "--disable-slash-commands",
            "--json-schema", json.dumps(OUTPUT_SCHEMA),
            "--print-timeout", f"{max(self.timeout - 10, 30)}s",
        ]
        # No --dangerously-skip-permissions: tool requests are never auto-approved.
        out = run_cli(args, self.timeout, {"AGY_CLI_DISABLE_AUTO_UPDATE": "1"})
        try:
            envelope = json.loads(out)
        except json.JSONDecodeError:
            # Older/newer CLI printed plain text: let the parser try it.
            return out
        status = str(envelope.get("status", "SUCCESS")).upper()
        if status != "SUCCESS":
            raise classify(self.binary, f"status={status} {json.dumps(envelope)[:500]}")
        resp = envelope.get("response")
        if not isinstance(resp, str) or not resp.strip():
            raise SummarizerError("agy returned an empty response")
        return resp
