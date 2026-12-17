"""창구·분류·등급 같은 고정 설정."""

from dataclasses import dataclass


@dataclass(frozen=True)
class Counter:
    key: str
    name: str
    teller_name: str


COUNTERS = [
    Counter("investment", "투자 창구", "투자봇 K-7"),
    Counter("savings", "저축 창구", "저축봇 S-2"),
    Counter("installment", "적금 창구", "금고봇 G-10"),
]
COUNTER_BY_KEY = {c.key: c for c in COUNTERS}

DEPOSIT_CATEGORIES = ["월급", "용돈", "부수입", "정부지원금", "이자/배당", "기타"]
# 매달 어쩔 수 없이 나가는 고정비: 총격전 대신 은행원봇이 무릎 꿇고 우는 장면
FIXED_COSTS = ["월세", "전세", "관리비", "가스비", "전기비", "수도비", "인터넷비", "통신비", "보험료", "구독료"]
ROBBERY_CATEGORIES = ["식비", "카페/간식", "교통", "쇼핑", *FIXED_COSTS, "문화/여가", "의료", "경조사", "기타"]

OWNER_NAME_MAX = 20
ITEM_MAX = 50
MAX_AMOUNT = 1_000_000_000_000

# 은행 인테리어 등급: 세 창구 잔액 합계 기준 (이상)
INTERIOR_HIGH_MIN = 50_000_000
INTERIOR_MID_MIN = 10_000_000
