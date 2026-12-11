"""Shared subprocess handling for CLI backends: empty temp cwd, timeouts, error classification."""
from __future__ import annotations

import logging
import os
import re
import shutil
import subprocess
import tempfile

from .base import CLIMissingError, LoginError, QuotaError, SummarizerError

log = logging.getLogger("summarizer.cli")

LOGIN_RE = re.compile(r"(not (logged|signed) in|log ?in required|sign ?in|unauthenticated|unauthori[sz]ed|\b401\b|invalid_grant|token (has )?expired|reauth|oauth)", re.I)
QUOTA_RE = re.compile(r"(quota|rate.?limit|\b429\b|resource_exhausted|too many requests|usage limit)", re.I)
FLAG_RE = re.compile(r"(flag provided but not defined|unknown (flag|option|argument)|unrecognized (option|argument))", re.I)


def classify(binary: str, text: str) -> SummarizerError:
    if FLAG_RE.search(text):
        return CLIMissingError(
            f"{binary} rejected its command-line flags (was the CLI updated?). Check `{binary} --help` and update "
            f"pipeline/summarizer/{'agy' if 'agy' in binary else 'gemini'}.py. Output: {text[:300]}"
        )
    if LOGIN_RE.search(text):
        return LoginError(
            f"{binary} is not logged in or its login expired. Run `make agy-login` on the VPS (see README → "
            f"'When the agy login expires'). Output: {text[:300]}"
        )
    if QUOTA_RE.search(text):
        return QuotaError(f"{binary} reports a usage limit / quota. Wait or lower llm.batch_size. Output: {text[:300]}")
    return SummarizerError(f"{binary} failed: {text[:500]}")


def run_cli(args: list[str], timeout: int, extra_env: dict[str, str] | None = None) -> str:
    """Run a CLI in an empty, throw-away working directory and return stdout."""
    binary = args[0]
    if not shutil.which(binary):
        raise CLIMissingError(f"`{binary}` was not found on PATH inside the pipeline container. See README → AI backend.")
    env = dict(os.environ)
    env.update(extra_env or {})
    with tempfile.TemporaryDirectory(prefix="dg-llm-") as cwd:
        try:
            proc = subprocess.run(args, cwd=cwd, env=env, capture_output=True, text=True, timeout=timeout, stdin=subprocess.DEVNULL)
        except subprocess.TimeoutExpired as exc:
            raise SummarizerError(f"{binary} timed out after {timeout}s") from exc
        leftovers = os.listdir(cwd)
        if leftovers:
            log.warning("%s wrote files into its working dir (ignored): %s", binary, leftovers[:5])
    if proc.returncode != 0:
        raise classify(binary, (proc.stderr or "") + "\n" + (proc.stdout or ""))
    return proc.stdout
