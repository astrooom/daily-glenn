"""Commit and push editions/ from the pipeline's own clone (SPEC §3.3), using the deploy key."""
from __future__ import annotations

import logging
import os
import subprocess
from datetime import date
from pathlib import Path

from config import repo_dir

log = logging.getLogger("publish")
BOT = ["-c", "user.name=Daily Glenn bot", "-c", "user.email=daily-glenn-bot@users.noreply.github.com"]


def git(*args: str, cwd: Path | None = None, check: bool = True) -> subprocess.CompletedProcess:
    where = cwd or repo_dir()
    # The volume mount point is root-owned; trust exactly this directory, nothing wider.
    safe = ["-c", f"safe.directory={Path(where).resolve()}"]
    p = subprocess.run(["git", *safe, *BOT, *args], cwd=where, capture_output=True, text=True)
    if check and p.returncode != 0:
        raise RuntimeError(f"git {' '.join(args)} failed: {p.stderr.strip() or p.stdout.strip()}")
    return p


def prepare_repo() -> None:
    """Clone if needed, then hard-reset to origin/main so the build starts from the published state."""
    repo = repo_dir()
    url = os.environ.get("DG_REPO_URL", "git@github.com:astrooom/daily-glenn.git")
    if not (repo / ".git").exists():
        # Works for an empty or non-empty directory (e.g. a volume that already holds editions/).
        log.info("initialising clone of %s in %s", url, repo)
        repo.mkdir(parents=True, exist_ok=True)
        git("init", "-b", "main")
    # Also repairs a half-initialised clone and follows a changed DG_REPO_URL.
    if git("remote", "get-url", "origin", check=False).returncode != 0:
        git("remote", "add", "origin", url)
    else:
        git("remote", "set-url", "origin", url)
    git("fetch", "--depth", "50", "origin", "main")
    git("checkout", "-f", "-B", "main", "origin/main")
    git("reset", "--hard", "origin/main")
    git("clean", "-fd", "editions")


def commit_and_push(day: date, attempts: int = 3) -> str:
    git("add", "editions")
    if not git("status", "--porcelain", "editions").stdout.strip():
        return "no-changes"
    git("commit", "-m", f"Edition {day.isoformat()}")
    for i in range(attempts):
        p = git("push", "origin", "HEAD:main", check=False)
        if p.returncode == 0:
            return "pushed"
        log.warning("push attempt %d rejected: %s", i + 1, p.stderr.strip()[:300])
        git("pull", "--rebase", "origin", "main")
    raise RuntimeError("push failed after retries; check the deploy key (README → Deploy key)")
