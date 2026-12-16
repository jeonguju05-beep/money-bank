import pytest
from fastapi.testclient import TestClient
from sqlmodel import Session

from money.main import create_app
from money.services.market import CachedQuote, IndexQuote

UP = IndexQuote("코스피", 2500.0, 12.3, 0.49, "OPEN", "2026-12-16T10:00:00+09:00")


@pytest.fixture
def app(tmp_path):
    # 네트워크 없이: 코스피는 항상 상승으로 고정
    return create_app(f"sqlite:///{tmp_path / 'test.db'}", kospi=CachedQuote(lambda: UP))


@pytest.fixture
def client(app):
    return TestClient(app)


@pytest.fixture
def session(app):
    with Session(app.state.engine) as s:
        yield s
