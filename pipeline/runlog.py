"""Logging setup and a wrapper that records each job run with a one-line result."""
from __future__ import annotations

import logging
import os
import sys
import traceback
from datetime import datetime, timezone
from typing import Callable

_configured = False


def setup_logging() -> None:
    global _configured
    if _configured:
        return
    logging.basicConfig(
        level=os.environ.get("DG_LOG_LEVEL", "INFO"),
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
        stream=sys.stdout,
    )
    for noisy in ("httpx", "httpcore", "sentence_transformers", "urllib3", "filelock", "huggingface_hub"):
        logging.getLogger(noisy).setLevel(logging.WARNING)
    _configured = True


def run_logged(kind: str, fn: Callable[[], tuple[str, int]]) -> int:
    """Run fn, print 'RESULT kind=… status=… …' and store a BuildRun row. Returns exit code."""
    setup_logging()
    log = logging.getLogger(kind)
    from db import session_scope  # local import: keep tests free of DB until needed
    from models import BuildRun

    started = datetime.now(timezone.utc)
    run_id = None
    try:
        with session_scope() as s:
            run = BuildRun(kind=kind, started_at=started)
            s.add(run)
            s.flush()
            run_id = run.id
    except Exception as exc:  # DB down must not hide the real error
        log.error("could not record run start: %s", exc)

    status, code, summary, llm_calls = "ok", 0, "", 0
    try:
        out = fn()
        summary, code = out[0], out[1]
        llm_calls = out[2] if len(out) > 2 else 0
        status = "ok" if code == 0 else ("retry" if code == 75 else "failed")
    except Exception as exc:
        status, code = "failed", 1
        summary = f"{type(exc).__name__}: {exc}"
        log.error("%s failed:\n%s", kind, traceback.format_exc())

    secs = (datetime.now(timezone.utc) - started).total_seconds()
    print(f"RESULT kind={kind} status={status} duration={secs:.0f}s {summary}", flush=True)
    if run_id is not None:
        try:
            with session_scope() as s:
                run = s.get(BuildRun, run_id)
                run.finished_at = datetime.now(timezone.utc)
                run.status = status
                run.summary = summary[:4000]
                run.llm_calls = llm_calls
        except Exception as exc:
            log.error("could not record run end: %s", exc)
    return code
