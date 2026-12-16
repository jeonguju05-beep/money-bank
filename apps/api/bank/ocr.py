"""영수증 OCR. 이미지는 저장하지 않고 메모리에서만 읽는다 (API 키 불필요, 오프라인).

엔진: RapidOCR (PP-OCRv5 한국어 모델, onnxruntime). 첫 호출 때 모델을 올리므로 몇 초 걸린다.
"""

import re
from dataclasses import dataclass, field
from datetime import date
from functools import lru_cache

from pathlib import Path

from bank.config import ROBBERY_CATEGORIES

KOREAN_REC_MODEL = Path(__file__).resolve().parent.parent / "models" / "korean_PP-OCRv5_rec_mobile.onnx"


@dataclass
class OcrLine:
    text: str
    x: float
    y: float
    height: float
    score: float = 1.0


@dataclass
class ReceiptGuess:
    amount: int | None = None
    occurred_on: date | None = None
    item: str = ""
    category: str = "기타"
    rows: list[str] = field(default_factory=list)  # 인식된 줄 (확인용)


@lru_cache(maxsize=1)
def _engine():
    from rapidocr import LangRec, ModelType, OCRVersion, RapidOCR

    return RapidOCR(
        params={
            "Rec.lang_type": LangRec.KOREAN,
            "Rec.ocr_version": OCRVersion.PPOCRV5,
            "Rec.model_type": ModelType.MOBILE,
            "Rec.model_path": str(KOREAN_REC_MODEL),  # 저장소에 포함 (서버 파일시스템은 읽기 전용)
            "Global.log_level": "error",
        }
    )


def read_lines(image: bytes) -> list[OcrLine]:
    result = _engine()(image)
    if not result.txts:
        return []
    lines = []
    for text, score, box in zip(result.txts, result.scores, result.boxes):
        xs = [p[0] for p in box]
        ys = [p[1] for p in box]
        lines.append(OcrLine(text=text.strip(), x=min(xs), y=(min(ys) + max(ys)) / 2, height=max(ys) - min(ys), score=float(score)))
    return lines


# ---------------- 영수증 해석 (순수 함수) ----------------

TOTAL_KEYWORDS = ["받을금액", "결제금액", "청구금액", "총결제", "총금액", "합계금액", "판매금액", "총액", "합계", "받은금액", "결제"]
SKIP_ROW = re.compile(r"부가세|과세|면세|공급가|할인|거스름|잔돈|포인트|사업자|전화|TEL|tel|승인번호|카드번호")
MONEY = re.compile(r"(?<![\d-])(\d{1,3}(?:[,.]\d{3})+|\d{3,9})(?![\d-])")
DATE_PATTERNS = [
    re.compile(r"(20\d{2})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})"),
    re.compile(r"(?<!\d)(\d{2})[-./](\d{1,2})[-./](\d{1,2})(?!\d)"),
]
STORE_SKIP = re.compile(r"영수증|사업자|대표|주소|전화|TEL|매출|일시|번호|카드|결제|합계|부가세|\d{2,}[-./]\d")
HANGUL = re.compile(r"[가-힣]")

CATEGORY_KEYWORDS: list[tuple[str, list[str]]] = [
    ("카페/간식", ["카페", "커피", "스타벅스", "투썸", "이디야", "메가", "빽다방", "베이커리", "제과", "빵", "편의점", "CU", "GS25", "세븐일레븐", "이마트24", "아이스크림", "디저트"]),
    ("식비", ["치킨", "피자", "버거", "김밥", "분식", "식당", "한식", "중식", "일식", "고기", "국밥", "족발", "마트", "식자재", "반찬", "떡볶이", "초밥", "푸드"]),
    ("교통", ["택시", "주유", "버스", "철도", "코레일", "고속", "주차", "카카오T", "티머니", "충전소"]),
    ("의료", ["약국", "병원", "의원", "치과", "한의원", "의료"]),
    ("문화/여가", ["CGV", "메가박스", "롯데시네마", "영화", "서점", "문고", "노래", "PC방", "볼링", "헬스"]),
    ("쇼핑", ["다이소", "올리브영", "백화점", "아울렛", "의류", "무신사", "쿠팡"]),
    ("전기비", ["한국전력", "한전", "전기요금"]),
    ("가스비", ["도시가스", "가스요금", "가스공사"]),
    ("수도비", ["수도요금", "상수도", "수도사업"]),
    ("인터넷비", ["인터넷", "브로드밴드"]),
    ("통신비", ["통신", "SKT", "KT", "LG U+", "유플러스"]),
]


def group_rows(lines: list[OcrLine]) -> list[str]:
    """같은 높이에 있는 글자 상자들을 한 줄로 묶는다."""
    rows: list[list[OcrLine]] = []
    for line in sorted(lines, key=lambda l: l.y):
        if rows:
            last = rows[-1]
            ref = sum(l.y for l in last) / len(last)
            tol = max(8.0, 0.5 * max(l.height for l in last))
            if abs(line.y - ref) <= tol:
                last.append(line)
                continue
        rows.append([line])
    return [" ".join(l.text for l in sorted(row, key=lambda l: l.x)) for row in rows]


def _money_values(text: str) -> list[int]:
    values = []
    for m in MONEY.finditer(text):
        raw = m.group(1).replace(",", "").replace(".", "")
        if raw.isdigit():
            values.append(int(raw))
    return values


def _find_amount(rows: list[str]) -> int | None:
    compact = [r.replace(" ", "") for r in rows]
    for kw in TOTAL_KEYWORDS:
        for i, row in enumerate(compact):
            if kw in row and not SKIP_ROW.search(row):
                values = [v for v in _money_values(rows[i]) if v >= 10]
                if not values and i + 1 < len(rows):  # 금액이 다음 줄에 있는 영수증
                    values = [v for v in _money_values(rows[i + 1]) if v >= 10]
                if values:
                    return max(values)
    # 키워드가 없으면 가장 큰 쉼표 금액
    candidates = [
        v for r in rows if not SKIP_ROW.search(r) and not _find_date_in(r)
        for m in MONEY.finditer(r) if "," in m.group(1)
        for v in [int(m.group(1).replace(",", ""))]
    ]
    return max(candidates) if candidates else None


def _find_date_in(text: str) -> date | None:
    for pattern in DATE_PATTERNS:
        for m in pattern.finditer(text):
            y, mo, d = (int(g) for g in m.groups())
            if y < 100:
                y += 2000
            try:
                found = date(y, mo, d)
            except ValueError:
                continue
            if 2000 <= found.year <= date.today().year + 1:
                return found
    return None


def _find_store(rows: list[str]) -> str:
    for row in rows[:6]:
        if HANGUL.search(row) and not STORE_SKIP.search(row) and len(row) <= 30:
            return row.strip()
    return ""


def guess_category(text: str) -> str:
    upper = text.upper()
    for category, keywords in CATEGORY_KEYWORDS:
        if any(k.upper() in upper for k in keywords):
            assert category in ROBBERY_CATEGORIES
            return category
    return "기타"


def parse_receipt(rows: list[str]) -> ReceiptGuess:
    store = _find_store(rows)
    occurred_on = next((d for d in map(_find_date_in, rows) if d), None)
    return ReceiptGuess(
        amount=_find_amount(rows),
        occurred_on=occurred_on,
        item=store,
        category=guess_category(" ".join(rows[:8])),
        rows=rows,
    )


def scan_receipt(image: bytes) -> ReceiptGuess:
    return parse_receipt(group_rows(read_lines(image)))
