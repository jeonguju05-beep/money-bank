from datetime import UTC, date, datetime
from enum import StrEnum

from sqlmodel import Field, SQLModel


class TxKind(StrEnum):
    DEPOSIT = "deposit"  # 입금: 은행원과 평화로운 대화
    ROBBERY = "robbery"  # 지출: 은행 털기


# 가계부 분류
DEPOSIT_CATEGORIES = ["월급", "용돈", "부수입", "이자/배당", "기타"]
ROBBERY_CATEGORIES = ["식비", "카페/간식", "교통", "쇼핑", "주거/공과금", "통신", "문화/여가", "의료", "경조사", "기타"]


def categories_for(kind: TxKind) -> list[str]:
    return DEPOSIT_CATEGORIES if kind is TxKind.DEPOSIT else ROBBERY_CATEGORIES


class Setting(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    owner_name: str


class Counter(SQLModel, table=True):
    """은행 창구 (투자 / 저축 / 적금)."""

    id: int | None = Field(default=None, primary_key=True)
    key: str = Field(unique=True, index=True)
    name: str
    teller_name: str
    sort_order: int = 0


class Transaction(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    counter_id: int = Field(foreign_key="counter.id", index=True)
    kind: str  # TxKind 값
    amount: int
    category: str = "기타"
    item: str = ""  # 항목: 무엇에 썼는지/받았는지
    occurred_on: date = Field(default_factory=date.today, index=True)  # 실제 쓴/받은 날
    created_at: datetime = Field(default_factory=lambda: datetime.now(UTC))  # 기록한 시각 (UTC)
