from datetime import date
from typing import Annotated

from pydantic import BaseModel, Field, StringConstraints

from bank.config import ITEM_MAX, MAX_AMOUNT, OWNER_NAME_MAX


class OwnerIn(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=OWNER_NAME_MAX)]


class TxIn(BaseModel):
    amount: int = Field(gt=0, le=MAX_AMOUNT)
    category: str = "기타"
    item: Annotated[str, StringConstraints(strip_whitespace=True, max_length=ITEM_MAX)] = ""
    occurred_on: date | None = None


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
