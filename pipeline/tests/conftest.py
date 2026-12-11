import os
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
FIXTURES = Path(__file__).resolve().parent / "fixtures"


@pytest.fixture()
def sqlite_db(tmp_path, monkeypatch):
    url = f"sqlite:///{tmp_path}/test.db"
    monkeypatch.setenv("DATABASE_URL", url)
    import db
    db.get_engine.cache_clear()
    yield url
    db.get_engine.cache_clear()


@pytest.fixture()
def cfg():
    from config import load_config
    return load_config()


@pytest.fixture()
def fixture_bytes():
    return lambda name: (FIXTURES / name).read_bytes()
