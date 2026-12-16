from money.services.market import CachedQuote, IndexQuote, parse_naver

SAMPLE = {"datas": [{"stockName": "코스피", "closePrice": "5,015.66", "closePriceRaw": "5015.66",
                     "compareToPreviousClosePriceRaw": "-5.62", "fluctuationsRatioRaw": "-0.11",
                     "marketStatus": "OPEN", "localTradedAt": "2026-12-16T11:54:22+09:00"}]}


def test_parse_naver():
    q = parse_naver(SAMPLE)
    assert (q.price, q.change, q.change_pct, q.direction) == (5015.66, -5.62, -0.11, "down")


def test_direction_flat():
    assert IndexQuote("코스피", 1, 0, 0, "CLOSE", "").direction == "flat"


def test_cache_calls_fetch_once_within_ttl():
    calls = []

    def fetch():
        calls.append(1)
        return IndexQuote("코스피", 1, 1, 1, "OPEN", "")

    cache = CachedQuote(fetch, ttl=60)
    cache.get(); cache.get()
    assert len(calls) == 1
