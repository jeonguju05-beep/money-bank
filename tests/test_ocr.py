import io
from datetime import date
from pathlib import Path

import pytest

from money.services.ocr import OcrLine, group_rows, guess_category, parse_receipt

RECEIPT_ROWS = [
    "행복 치킨 강남점",
    "사업자123-45-67890",
    "2026-12-14 19:32",
    "후라이드치킨 1 18,000",
    "양념치킨 1 19,000",
    "콜라1.25L 1 3,000",
    "합계 40,000",
    "부가세 3,636",
    "받은금액 40,000",
    "카드결제 신한카드",
]


def test_parse_receipt_finds_total_date_store_category():
    g = parse_receipt(RECEIPT_ROWS)
    assert g.amount == 40_000
    assert g.occurred_on == date(2026, 12, 14)
    assert g.item == "행복 치킨 강남점"
    assert g.category == "식비"


def test_total_on_next_line_and_short_date():
    g = parse_receipt(["스타벅스 역삼점", "26.03.05 08:10", "아메리카노 4,500", "결제금액", "9,000"])
    assert g.amount == 9_000
    assert g.occurred_on == date(2026, 3, 5)
    assert g.category == "카페/간식"


def test_no_keyword_falls_back_to_largest_comma_amount():
    assert parse_receipt(["무명상점", "1,200", "12,500", "TEL 02-123-4567"]).amount == 12_500


def test_nothing_found():
    g = parse_receipt([])
    assert (g.amount, g.occurred_on, g.item, g.category) == (None, None, "", "기타")


def test_group_rows_merges_same_height_boxes():
    lines = [OcrLine("40,000", 240, 391, 30), OcrLine("합계", 18, 386, 30), OcrLine("부가세", 19, 432, 30)]
    assert group_rows(lines) == ["합계 40,000", "부가세"]


def test_guess_category():
    assert guess_category("OO약국") == "의료"
    assert guess_category("GS25 편의점") == "카페/간식"
    assert guess_category("알수없음") == "기타"


def test_ocr_endpoint_rejects_non_image(client):
    assert client.post("/api/ocr/receipt", content=b"hi", headers={"content-type": "text/plain"}).status_code == 415
    assert client.post("/api/ocr/receipt", content=b"", headers={"content-type": "image/png"}).status_code == 422
    assert client.post("/api/ocr/receipt", content=b"not an image", headers={"content-type": "image/png"}).status_code == 422


FONT = Path("C:/Windows/Fonts/malgun.ttf")


@pytest.mark.skipif(not FONT.exists(), reason="한글 폰트 없음")
def test_ocr_endpoint_reads_real_image(client):
    from PIL import Image, ImageDraw, ImageFont

    font = ImageFont.truetype(str(FONT), 28)
    img = Image.new("RGB", (520, 360), "white")
    d = ImageDraw.Draw(img)
    for i, text in enumerate(["행복 치킨 강남점", "2026-12-14 19:32", "후라이드치킨 18,000", "합계 18,000"]):
        d.text((24, 20 + i * 60), text, fill="black", font=font)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    res = client.post("/api/ocr/receipt", content=buf.getvalue(), headers={"content-type": "image/png"})
    assert res.status_code == 200
    body = res.json()
    assert body["amount"] == 18_000
    assert body["occurred_on"] == "2026-12-14"
    assert body["category"] == "식비"
