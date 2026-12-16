from datetime import date

from bank.market import CachedQuote, IndexQuote, parse_naver
from bank.ocr import OcrLine, group_rows, guess_category, parse_receipt


def test_parse_receipt():
    g = parse_receipt(["행복 치킨 강남점", "사업자123-45-67890", "2026-12-14 19:32", "후라이드치킨 1 18,000", "합계 40,000", "부가세 3,636", "받은금액 40,000"])
    assert (g.amount, g.occurred_on, g.item, g.category) == (40_000, date(2026, 12, 14), "행복 치킨 강남점", "식비")


def test_total_on_next_line_and_short_date():
    g = parse_receipt(["스타벅스 역삼점", "26.03.05 08:10", "아메리카노 4,500", "결제금액", "9,000"])
    assert (g.amount, g.occurred_on, g.category) == (9_000, date(2026, 3, 5), "카페/간식")


def test_group_rows_and_category():
    lines = [OcrLine("40,000", 240, 391, 30), OcrLine("합계", 18, 386, 30), OcrLine("부가세", 19, 432, 30)]
    assert group_rows(lines) == ["합계 40,000", "부가세"]
    assert guess_category("OO약국") == "의료"


def test_market():
    q = parse_naver({"datas": [{"closePriceRaw": "5015.66", "compareToPreviousClosePriceRaw": "-5.62", "fluctuationsRatioRaw": "-0.11"}]})
    assert (q.price, q.direction) == (5015.66, "down")
    calls = []
    cache = CachedQuote(lambda: calls.append(1) or IndexQuote("코스피", 1, 1, 1, "OPEN", ""), ttl=60)
    cache.get(); cache.get()
    assert len(calls) == 1
