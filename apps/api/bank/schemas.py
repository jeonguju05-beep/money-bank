from datetime import date
from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints

from bank.config import ITEM_MAX, MAX_AMOUNT, OWNER_NAME_MAX


class OwnerIn(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=OWNER_NAME_MAX)]


class OpeningIn(BaseModel):
    investment: int = Field(default=0, ge=0, le=MAX_AMOUNT)
    savings: int = Field(default=0, ge=0, le=MAX_AMOUNT)
    installment: int = Field(default=0, ge=0, le=MAX_AMOUNT)


class SetupIn(BaseModel):
    """처음 은행을 열 때: 은행 이름 + 지금 갖고 있는 창구별 잔액"""
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=OWNER_NAME_MAX)]
    balances: OpeningIn = OpeningIn()


class TxIn(BaseModel):
    amount: int = Field(gt=0, le=MAX_AMOUNT)
    category: str = "기타"
    item: Annotated[str, StringConstraints(strip_whitespace=True, max_length=ITEM_MAX)] = ""
    occurred_on: date | None = None
    account: Annotated[str, StringConstraints(strip_whitespace=True, max_length=20)] = ""  # 통장(은행)


class BatchIn(BaseModel):
    """여러 건을 한꺼번에: 털기 한 번으로 묶어서 기록한다"""
    items: list[TxIn] = Field(min_length=1, max_length=30)


class HoldingIn(BaseModel):
    code: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=20, pattern=r"^[A-Za-z0-9.\-]+$")]
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]
    nation: Literal["KOR", "USA"] = "KOR"
    quantity: float = Field(gt=0, le=1e12)
    avg_price: float = Field(default=0, ge=0, le=1e12)


class Line(BaseModel):
    speaker: str
    text: str


class TxOut(BaseModel):
    id: int
    kind: str
    counter_key: str
    amount: int
    category: str
    occurred_on: date
    balance: int
    month_deposited: int
    month_robbed: int
    interior: str
    total_balance: int
    lines: list[Line]
    count: int = 1
