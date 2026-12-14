"""Claude Code CLI backend (`claude -p`), logged in with a subscription token from `claude setup-token`.

The token comes from CLAUDE_CODE_OAUTH_TOKEN (set in .env, never committed). Every call runs in an empty
temporary directory with no tools, no MCP servers, no settings files, no slash commands and no saved
session, and with a one-line system prompt instead of Claude Code's large default one, so a call
costs only the prompt we send (SPEC §5.6, DECISIONS D-012).
"""
from __future__ import annotations

import json

from .base import Summarizer, SummarizerError
from .cli import classify, run_cli

SYSTEM = ("You are a JSON-only function inside a news pipeline. You have no tools. "
          "Follow the instructions in the user message exactly and return only the requested JSON.")

QUIET_ENV = {
    "DISABLE_AUTOUPDATER": "1",
    "DISABLE_TELEMETRY": "1",
    "DISABLE_ERROR_REPORTING": "1",
    "CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC": "1",
}


class ClaudeCliSummarizer(Summarizer):
    backend = "claude"

    def __init__(self, model: str, timeout: int = 240, binary: str = "claude"):
        super().__init__(model, timeout)
        self.binary = binary

    def args(self, schema: dict) -> list[str]:
        return [
            self.binary, "-p",
            "--output-format", "json",
            "--model", self.model,
            "--system-prompt", SYSTEM,
            "--tools", "",                    # no built-in tools at all
            "--strict-mcp-config",            # no MCP servers
            "--setting-sources", "",          # ignore any settings files
            "--disable-slash-commands",
            "--no-session-persistence",
            "--permission-mode", "default",   # nothing is ever auto-approved
            "--effort", "low",                # little hidden reasoning: scoring and rewriting need none
            "--json-schema", json.dumps(schema),
        ]

    def _complete(self, prompt: str, schema: dict) -> str:
        out = run_cli(self.args(schema), self.timeout, QUIET_ENV, stdin_text=prompt)
        try:
            env = json.loads(out)
        except json.JSONDecodeError:
            return out
        if isinstance(env, list):  # some versions print the whole event list
            env = next((e for e in reversed(env) if isinstance(e, dict) and e.get("type") == "result"), {})
        u = env.get("usage") or {}
        self.add_tokens(
            (u.get("input_tokens") or 0) + (u.get("cache_creation_input_tokens") or 0) + (u.get("cache_read_input_tokens") or 0),
            u.get("output_tokens") or 0,
        )
        if env.get("is_error") or env.get("subtype") not in (None, "success"):
            raise classify(self.binary, f"{env.get('subtype')} {str(env.get('result', ''))[:400]}")
        structured = env.get("structured_output")
        if structured is not None:
            return json.dumps(structured, ensure_ascii=False)
        resp = env.get("result")
        if not isinstance(resp, str) or not resp.strip():
            raise SummarizerError("claude returned an empty response")
        return resp
