"""코스피 지수 (네이버 증권 공개 시세, API 키 불필요). 30초 캐시."""

import json
import threading
import time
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
