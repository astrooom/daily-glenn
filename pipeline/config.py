"""Load pipeline/config.yaml plus environment overrides."""
from __future__ import annotations

import os
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any

import yaml

PIPELINE_DIR = Path(__file__).resolve().parent
DEFAULT_CONFIG = PIPELINE_DIR / "config.yaml"


@dataclass(frozen=True)
class Feed:
    id: str
    name: str
    short: str
    badge_color: str
    scope: str  # national | local
    url: str
    enabled: bool = True
    brand: str | None = None  # feeds of one newsroom count as one outlet

    @property
    def outlet_key(self) -> str:
        return self.brand or self.id


class Config(dict):
    """The parsed YAML as a dict, with a few typed helpers."""

    @property
    def feeds(self) -> list[Feed]:
        return [Feed(**f) for f in self["feeds"]]

    def feed(self, feed_id: str) -> Feed:
        for f in self.feeds:
            if f.id == feed_id:
                return f
        raise KeyError(feed_id)

    @property
    def topic_keys(self) -> list[str]:
        return [t["key"] for t in self["topics"]]


@lru_cache(maxsize=4)
def load_config(path: str | None = None) -> Config:
    p = Path(path or os.environ.get("DG_CONFIG", DEFAULT_CONFIG))
    with p.open(encoding="utf-8") as fh:
        data: dict[str, Any] = yaml.safe_load(fh)
    # Env overrides for the bits operators change most.
    if os.environ.get("DG_LLM_BACKEND"):
        data["llm"]["backend"] = os.environ["DG_LLM_BACKEND"]
        if not os.environ.get("DG_LLM_MODEL"):  # the configured model belongs to the configured backend
            data["llm"]["model"] = data["llm"].get(f"{os.environ['DG_LLM_BACKEND']}_model", "")
    if os.environ.get("DG_LLM_MODEL"):
        data["llm"]["model"] = os.environ["DG_LLM_MODEL"]
    return Config(data)


def database_url() -> str:
    """Postgres in Compose; SQLite fallback for local tests."""
    return os.environ.get("DATABASE_URL", "sqlite:///" + str(Path.home() / ".local/share/daily-glenn/news.db"))


def repo_dir() -> Path:
    """Git checkout that editions are written to and pushed from."""
    return Path(os.environ.get("DG_REPO_DIR", PIPELINE_DIR.parent))


def cache_dir() -> Path:
    p = Path(os.environ.get("DG_CACHE_DIR", Path.home() / ".cache/daily-glenn"))
    p.mkdir(parents=True, exist_ok=True)
    return p
