"""코스피 지수 (네이버 증권 공개 시세, API 키 불필요). 30초 캐시."""

import json
import threading
import time
import urllib.parse
import urllib.request
from collections.abc import Callable
from dataclasses import asdict, dataclass

KOSPI_URL = "https://polling.finance.naver.com/api/realtime/domestic/index/KOSPI"
CACHE_SECONDS = 30
TIMEOUT_SECONDS = 3


@dataclass(frozen=True)
class IndexQuote:
    name: str
    price: float
    change: float
    change_pct: float
    market_status: str  # OPEN / CLOSE ...
    traded_at: str

    @property
    def direction(self) -> str:
        """up / down / flat"""
        if self.change > 0:
            return "up"
        if self.change < 0:
            return "down"
        return "flat"

    def to_dict(self) -> dict:
        return {**asdict(self), "direction": self.direction}


def _num(raw: str | None) -> float:
    return float(str(raw).replace(",", "")) if raw not in (None, "") else 0.0


def parse_naver(payload: dict) -> IndexQuote:
    d = payload["datas"][0]
    return IndexQuote(
        name=d.get("stockName", "코스피"),
        price=_num(d.get("closePriceRaw") or d.get("closePrice")),
        change=_num(d.get("compareToPreviousClosePriceRaw") or d.get("compareToPreviousClosePrice")),
        change_pct=_num(d.get("fluctuationsRatioRaw") or d.get("fluctuationsRatio")),
        market_status=d.get("marketStatus", ""),
        traded_at=d.get("localTradedAt", ""),
    )


def fetch_kospi() -> IndexQuote:
    req = urllib.request.Request(KOSPI_URL, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=TIMEOUT_SECONDS) as res:
        return parse_naver(json.load(res))


class CachedQuote:
    """실패하면 None (앱은 가면을 번갈아 쓰는 기본 모드로)."""

    def __init__(self, fetch: Callable[[], IndexQuote] = fetch_kospi, ttl: float = CACHE_SECONDS):
        self._fetch = fetch
        self._ttl = ttl
        self._lock = threading.Lock()
        self._value: IndexQuote | None = None
        self._at = float("-inf")

    def get(self) -> IndexQuote | None:
        with self._lock:
            if time.monotonic() - self._at >= self._ttl:
                try:
                    self._value = self._fetch()
                except Exception:
                    self._value = None
                self._at = time.monotonic()
            return self._value


# ---------------- 내 주식: 종목 검색 · 현재가 · 환율 ----------------

SEARCH_URL = "https://ac.stock.naver.com/ac"
DOMESTIC_URL = "https://polling.finance.naver.com/api/realtime/domestic/stock/"
WORLD_URL = "https://polling.finance.naver.com/api/realtime/worldstock/stock/"
USDKRW_URL = "https://api.stock.naver.com/marketindex/exchange/FX_USDKRW"
NATIONS = ("KOR", "USA")


@dataclass(frozen=True)
class StockQuote:
    code: str
    price: float  # 그 나라 통화
    change_pct: float


def _get_json(url: str, params: dict | None = None) -> dict:
    if params:
        url = f"{url}?{urllib.parse.urlencode(params)}"
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=TIMEOUT_SECONDS) as res:
        return json.load(res)


def search_stocks(q: str, limit: int = 8) -> list[dict]:
    """종목 이름·코드로 검색 (한국·미국 주식만)."""
    q = q.strip()
    if not q:
        return []
    items = _get_json(SEARCH_URL, {"q": q, "target": "stock"}).get("items", [])
    out = []
    for it in items:
        if it.get("nationCode") not in NATIONS:
            continue
        out.append({
            "code": it.get("reutersCode") or it.get("code"),
            "symbol": it.get("code"),
            "name": it.get("name"),
            "market": it.get("typeName", ""),
            "nation": it["nationCode"],
        })
        if len(out) >= limit:
            break
    return out


def parse_quotes(payload: dict, key: str) -> dict[str, StockQuote]:
    out = {}
    for d in payload.get("datas", []):
        code = d.get(key)
        if not code:
            continue
        out[code] = StockQuote(code, _num(d.get("closePriceRaw") or d.get("closePrice")), _num(d.get("fluctuationsRatioRaw") or d.get("fluctuationsRatio")))
    return out


def fetch_quotes(codes: list[tuple[str, str]]) -> dict[str, StockQuote]:
    """[(code, nation)] → 현재가. 실패한 쪽은 빠진다."""
    out: dict[str, StockQuote] = {}
    kor = [c for c, n in codes if n == "KOR"]
    world = [c for c, n in codes if n != "KOR"]
    for url, group, key in ((DOMESTIC_URL, kor, "itemCode"), (WORLD_URL, world, "reutersCode")):
        for i in range(0, len(group), 20):
            chunk = group[i : i + 20]
            try:
                out |= parse_quotes(_get_json(url + ",".join(urllib.parse.quote(c) for c in chunk)), key)
            except Exception:
                pass
    return out


def fetch_usdkrw() -> float:
    info = _get_json(USDKRW_URL)["exchangeInfo"]
    return _num(info.get("calcPrice") or info.get("closePrice"))


class QuoteBook:
    """종목별 30초 캐시. 네트워크 함수는 테스트에서 바꿔 끼운다."""

    def __init__(self, quotes=fetch_quotes, fx=fetch_usdkrw, ttl: float = CACHE_SECONDS):
        self._quotes, self._fx, self._ttl = quotes, fx, ttl
        self._lock = threading.Lock()
        self._cache: dict[str, tuple[float, StockQuote]] = {}
        self._usd: tuple[float, float | None] = (float("-inf"), None)

    def get(self, codes: list[tuple[str, str]]) -> dict[str, StockQuote]:
        now = time.monotonic()
        with self._lock:
            stale = [(c, n) for c, n in codes if now - self._cache.get(c, (float("-inf"),))[0] >= self._ttl]
        fresh = self._quotes(stale) if stale else {}
        with self._lock:
            for c, q in fresh.items():
                self._cache[c] = (now, q)
            return {c: self._cache[c][1] for c, _ in codes if c in self._cache}

    def usdkrw(self) -> float | None:
        with self._lock:
            at, v = self._usd
            if time.monotonic() - at < self._ttl and v:
                return v
        try:
            v = self._fx()
        except Exception:
            v = self._usd[1]
        with self._lock:
            self._usd = (time.monotonic(), v)
        return v
