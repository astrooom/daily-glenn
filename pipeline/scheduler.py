"""Long-running scheduler (replaces systemd timers; DECISIONS D-001).

Schedules are in Europe/Stockholm, so DST is handled. Each job runs as a subprocess, so a crash or
the embedding model's memory never affects the scheduler itself. On start it catches up a missed
build (like systemd's Persistent=true) and runs one ingest.
"""
from __future__ import annotations

import logging
import os
import subprocess
import sys
import threading
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from apscheduler.schedulers.blocking import BlockingScheduler
from apscheduler.triggers.cron import CronTrigger

from config import load_config, repo_dir
from runlog import setup_logging

log = logging.getLogger("scheduler")
HERE = Path(__file__).resolve().parent
_lock = threading.Lock()  # never run two jobs at once (build reads what ingest writes)


def run(script: str, *args: str) -> int:
    with _lock:
        log.info("starting %s %s", script, " ".join(args))
        p = subprocess.run([sys.executable, str(HERE / script), *args], cwd=HERE)
        log.info("finished %s exit=%d", script, p.returncode)
        return p.returncode


def needs_catch_up(cfg) -> bool:
    tz = ZoneInfo(cfg["timezone"])
    now = datetime.now(tz)
    hh, mm = map(int, cfg["schedule"]["build_time"].split(":"))
    if (now.hour, now.minute) < (hh, mm):
        return False
    return not (repo_dir() / "editions" / f"{now.date().isoformat()}.json").exists()


def main() -> None:
    setup_logging()
    cfg = load_config()
    tz = ZoneInfo(cfg["timezone"])
    sch = cfg["schedule"]
    bh, bm = map(int, sch["build_time"].split(":"))
    kh, km = map(int, sch["backup_time"].split(":"))

    s = BlockingScheduler(timezone=tz, job_defaults={"coalesce": True, "max_instances": 1, "misfire_grace_time": 3600})
    s.add_job(run, CronTrigger(minute=int(sch["ingest_minute"]), timezone=tz), args=["ingest.py"], id="ingest")
    s.add_job(run, CronTrigger(hour=bh, minute=bm, timezone=tz), args=["build_edition.py"], id="build")
    s.add_job(run, CronTrigger(hour=kh, minute=km, timezone=tz), args=["backup.py"], id="backup")

    log.info("scheduler up (tz=%s): ingest hourly at :%02d, build %s, backup %s",
             tz, int(sch["ingest_minute"]), sch["build_time"], sch["backup_time"])
    if os.environ.get("DG_SKIP_STARTUP_JOBS") != "1":
        run("ingest.py")
        if os.environ.get("DG_PUSH", "0") == "1":
            # The pipeline clone may not exist yet; build_edition prepares it. Check the published state.
            try:
                import publish
                publish.prepare_repo()
            except Exception as exc:  # noqa: BLE001
                log.warning("could not refresh repo clone: %s", exc)
        if needs_catch_up(cfg):
            log.info("today's edition is missing and build time has passed: catching up now")
            run("build_edition.py")
    for job in s.get_jobs():
        log.info("next run %-7s %s", job.id, job.trigger.get_next_fire_time(None, datetime.now(tz)))
    s.start()


if __name__ == "__main__":
    main()
