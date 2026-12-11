"""Nightly database backup, keeping N days (Postgres: pg_dump -Fc; SQLite: online backup API)."""
from __future__ import annotations

import os
import sqlite3
import subprocess
import sys
import time
from datetime import datetime
from pathlib import Path
from urllib.parse import urlsplit

from config import database_url, load_config
from runlog import run_logged


def backup() -> tuple[str, int]:
    cfg = load_config()
    keep_days = int(cfg["schedule"]["backup_keep_days"])
    out_dir = Path(os.environ.get("DG_BACKUP_DIR", Path.home() / ".local/share/daily-glenn/backups"))
    out_dir.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now().strftime("%Y%m%d-%H%M")
    url = database_url()
    if url.startswith("postgresql"):
        u = urlsplit(url.replace("+psycopg", ""))
        target = out_dir / f"dailyglenn-{stamp}.dump"
        env = dict(os.environ, PGPASSWORD=u.password or "")
        subprocess.run(["pg_dump", "-Fc", "-h", u.hostname, "-p", str(u.port or 5432), "-U", u.username,
                        "-d", u.path.lstrip("/"), "-f", str(target)], check=True, env=env)
    else:
        target = out_dir / f"news-{stamp}.db.bak"
        src = sqlite3.connect(url.removeprefix("sqlite:///"))
        dst = sqlite3.connect(target)
        src.backup(dst)
        dst.close(); src.close()
    cutoff = time.time() - keep_days * 86400
    removed = 0
    for p in out_dir.glob("dailyglenn-*.dump"):
        if p.stat().st_mtime < cutoff:
            p.unlink(); removed += 1
    for p in out_dir.glob("news-*.db.bak"):
        if p.stat().st_mtime < cutoff:
            p.unlink(); removed += 1
    return f"file={target.name} size={target.stat().st_size} removed_old={removed}", 0


if __name__ == "__main__":
    sys.exit(run_logged("backup", backup))
