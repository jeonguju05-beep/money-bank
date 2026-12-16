from datetime import date
from typing import Annotated

from pydantic import BaseModel, Field, StringConstraints

from money.config import MAX_AMOUNT, ITEM_MAX, OWNER_NAME_MAX


class OwnerIn(BaseModel):
    name: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=OWNER_NAME_MAX)
    ]


class TxIn(BaseModel):
    amount: int = Field(gt=0, le=MAX_AMOUNT)
    category: str = "기타"
    item: Annotated[str, StringConstraints(strip_whitespace=True, max_length=ITEM_MAX)] = ""
    occurred_on: date | None = None  # 비우면 오늘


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
    interior: str  # high / mid / low
    total_balance: int
    lines: list[Line]
