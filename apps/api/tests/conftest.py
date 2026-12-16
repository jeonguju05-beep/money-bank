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


from bank.market import QuoteBook, StockQuote  # noqa: E402

QUOTES = {"005930": StockQuote("005930", 70000.0, 2.0), "AAPL.O": StockQuote("AAPL.O", 200.0, -1.0)}


@pytest.fixture(autouse=True)
def offline_quotes():
    """시세·환율·검색을 네트워크 없이 고정값으로."""
    main.app.state.quotes = QuoteBook(lambda codes: {c: QUOTES[c] for c, _ in codes if c in QUOTES}, lambda: 1400.0)
    main.app.state.search = lambda q: [{"code": "005930", "symbol": "005930", "name": "삼성전자", "market": "코스피", "nation": "KOR"}] if "삼성" in q else []
    yield
