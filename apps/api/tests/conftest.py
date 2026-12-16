import pytest
from fastapi.testclient import TestClient

import main
from bank.market import CachedQuote, IndexQuote
from bank.store import MemoryStore

UP = IndexQuote("코스피", 2500.0, 12.3, 0.49, "OPEN", "2026-12-16T10:00:00+09:00")


@pytest.fixture
def store():
    return MemoryStore()


@pytest.fixture
def client(store):
    main.app.dependency_overrides[main.get_store] = lambda: store
    main.app.state.kospi = CachedQuote(lambda: UP)  # 네트워크 없이: 코스피는 항상 상승
    yield TestClient(main.app)
    main.app.dependency_overrides.clear()
