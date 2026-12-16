"""데모용 샘플 데이터로 서버 띄우기: uv run money-demo"""

import random
from datetime import date, timedelta

from sqlmodel import Session

from money.config import PROJECT_ROOT
from money.models import TxKind
from money.services import ledger

DEMO_DB = PROJECT_ROOT / "data" / "demo.db"

_SPENDS = [
    ("식비", ["점심 김밥", "저녁 치킨", "마트 장보기", "배달 떡볶이"], 8_000, 45_000),
    ("카페/간식", ["아메리카노", "편의점 간식", "빵집"], 2_000, 9_000),
    ("교통", ["지하철", "택시", "버스"], 1_400, 25_000),
    ("쇼핑", ["운동화", "티셔츠", "생활용품"], 15_000, 120_000),
    ("문화/여가", ["영화", "넷플릭스", "책"], 9_000, 30_000),
    ("통신", ["휴대폰 요금"], 55_000, 55_000),
]


def seed_demo(session: Session, today: date | None = None) -> None:
    today = today or date.today()
    rng = random.Random(42)
    ledger.set_owner_name(session, "홍길동")
    counters = {c.key: c for c in ledger.list_counters(session)}
    for back in range(23, -1, -1):  # 최근 24개월
        y, m = today.year, today.month - back
        while m < 1:
            y, m = y - 1, m + 12
        last_day = (date(y + (m == 12), m % 12 + 1, 1) - timedelta(days=1)).day
        days = min(last_day, today.day) if (y, m) == (today.year, today.month) else last_day
        if days >= 25 or (y, m) != (today.year, today.month):
            salary = 2_900_000 if y < today.year else 3_200_000
            ledger.record(session, counters["savings"], TxKind.DEPOSIT, salary,
                          category="월급", item=f"{m}월 월급", occurred_on=date(y, m, min(25, days)))
        ledger.record(session, counters["installment"], TxKind.DEPOSIT, 500_000,
                      category="기타", item="적금 이체", occurred_on=date(y, m, 1))
        ledger.record(session, counters["investment"], TxKind.DEPOSIT, rng.choice([200_000, 300_000, 500_000]),
                      category="기타", item="ETF 매수", occurred_on=date(y, m, min(10, days)))
        for _ in range(rng.randint(10, 22) * days // last_day):
            cat, items, lo, hi = rng.choice(_SPENDS)
            amount = round(rng.randint(lo, hi), -2)
            ledger.record(session, counters["savings"], TxKind.ROBBERY, amount,
                          category=cat, item=rng.choice(items), occurred_on=date(y, m, rng.randint(1, days)))
    ledger.record(session, counters["investment"], TxKind.ROBBERY, 1_200_000,
                  category="쇼핑", item="노트북", occurred_on=today.replace(day=max(1, today.day - 3)))


def main() -> None:
    import uvicorn

    from money.main import create_app

    DEMO_DB.unlink(missing_ok=True)
    url = f"sqlite:///{DEMO_DB}"
    app = create_app(url)
    with Session(app.state.engine) as session:
        seed_demo(session)
    uvicorn.run(app, host="127.0.0.1", port=8001)
