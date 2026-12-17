"""돈 계산 (순수 함수). 저장소에서 읽어 온 내역 목록만 받아서 계산한다."""

from collections import defaultdict
from dataclasses import dataclass
from datetime import date, datetime

from bank.config import (
    COUNTERS,
    DEPOSIT_CATEGORIES,
    INTERIOR_HIGH_MIN,
    INTERIOR_MID_MIN,
    ROBBERY_CATEGORIES,
)

DEPOSIT, ROBBERY = "deposit", "robbery"
KINDS = (DEPOSIT, ROBBERY)
INTERIORS = {"high": "고급", "mid": "중급", "low": "하급"}


class LedgerError(ValueError):
    pass


@dataclass(frozen=True)
class Tx:
    id: int
    counter_key: str
    kind: str
    amount: int
    category: str
    item: str
    occurred_on: date
    created_at: datetime | None = None
    account: str = ""  # 실제 통장(은행)

    @property
    def signed(self) -> int:
        return self.amount if self.kind == DEPOSIT else -self.amount


@dataclass(frozen=True)
class Month:
    year: int
    month: int

    @classmethod
    def of(cls, d: date) -> "Month":
        return cls(d.year, d.month)

    @classmethod
    def parse(cls, text: str | None, default: date | None = None) -> "Month":
        """'2026-12' 형식. 잘못된 값이면 기본(이번 달)."""
        if text:
            try:
                y, m = (int(p) for p in text.split("-", 1))
                if 1 <= m <= 12 and 1900 <= y <= 9999:
                    return cls(y, m)
            except ValueError:
                pass
        return cls.of(default or date.today())

    def contains(self, d: date) -> bool:
        return d.year == self.year and d.month == self.month

    def next(self) -> "Month":
        return Month(self.year + self.month // 12, self.month % 12 + 1)

    def prev(self) -> "Month":
        return Month(self.year - (self.month == 1), (self.month - 2) % 12 + 1)

    def __str__(self) -> str:
        return f"{self.year:04d}-{self.month:02d}"

    @property
    def label(self) -> str:
        return f"{self.year}년 {self.month}월"


def categories_for(kind: str) -> list[str]:
    return DEPOSIT_CATEGORIES if kind == DEPOSIT else ROBBERY_CATEGORIES


def validate(kind: str, amount: int, category: str) -> None:
    if kind not in KINDS:
        raise LedgerError("알 수 없는 거래입니다.")
    if amount <= 0:
        raise LedgerError("금액은 0보다 커야 합니다.")
    if category not in categories_for(kind):
        raise LedgerError(f"알 수 없는 분류입니다: {category}")


def balances(txs: list[Tx], opening: dict[str, int] | None = None) -> dict[str, int]:
    """창구별 잔액 = 처음 설정한 시작 잔액 + 입금 − 털림"""
    out = {c.key: (opening or {}).get(c.key, 0) for c in COUNTERS}
    for t in txs:
        out[t.counter_key] = out.get(t.counter_key, 0) + t.signed
    return out


def total_balance(txs: list[Tx], opening: dict[str, int] | None = None) -> int:
    return sum(balances(txs, opening).values())


def interior(total: int) -> str:
    """잔액 합계에 따른 은행 인테리어 등급: high / mid / low"""
    if total >= INTERIOR_HIGH_MIN:
        return "high"
    if total >= INTERIOR_MID_MIN:
        return "mid"
    return "low"


def _row(**key: int) -> dict[str, int]:
    return {**key, "deposited": 0, "robbed": 0, "net": 0}


def _add(row: dict[str, int], t: Tx) -> None:
    row["deposited" if t.kind == DEPOSIT else "robbed"] += t.amount
    row["net"] += t.signed


def month_totals(txs: list[Tx], month: Month | None = None) -> dict[str, int]:
    month = month or Month.of(date.today())
    row = _row()
    for t in txs:
        if month.contains(t.occurred_on):
            _add(row, t)
    return row


def category_totals(txs: list[Tx], month: Month, kind: str) -> list[tuple[str, int]]:
    """분류별 합계, 큰 순서대로."""
    sums: dict[str, int] = defaultdict(int)
    for t in txs:
        if t.kind == kind and month.contains(t.occurred_on):
            sums[t.category] += t.amount
    return sorted(sums.items(), key=lambda r: -r[1])


def month_entries(txs: list[Tx], month: Month) -> list[Tx]:
    rows = [t for t in txs if month.contains(t.occurred_on)]
    return sorted(rows, key=lambda t: (t.occurred_on, t.id), reverse=True)


def _with_change(rows: list[dict]) -> list[dict]:
    """직전 기간 대비 지출 증감(원, %)을 붙인다."""
    out, prev = [], None
    for row in rows:
        change = pct = None
        if prev is not None:
            change = row["robbed"] - prev["robbed"]
            pct = round(change / prev["robbed"] * 100) if prev["robbed"] else None
        out.append({**row, "robbed_change": change, "robbed_change_pct": pct})
        prev = row
    return out


def monthly_series(txs: list[Tx], year: int) -> list[dict]:
    """한 해의 1~12월. 1월의 전월 비교는 전년 12월과 한다."""
    rows = {m: _row(month=m) for m in range(1, 13)}
    prev_dec = _row(month=0)
    for t in txs:
        d = t.occurred_on
        if d.year == year:
            _add(rows[d.month], t)
        elif d.year == year - 1 and d.month == 12:
            _add(prev_dec, t)
    return _with_change([prev_dec, *rows.values()])[1:]


def yearly_series(txs: list[Tx], today: date | None = None) -> list[dict]:
    """기록이 있는 첫 해부터 올해까지."""
    this_year = (today or date.today()).year
    years = [t.occurred_on.year for t in txs]
    first, last = min(years, default=this_year), max([this_year, *years])
    rows = {y: _row(year=y) for y in range(first, last + 1)}
    for t in txs:
        _add(rows[t.occurred_on.year], t)
    return _with_change(list(rows.values()))


def counter_year_totals(txs: list[Tx], year: int) -> list[dict]:
    rows = {c.key: {"key": c.key, "name": c.name, "deposited": 0, "robbed": 0, "net": 0} for c in COUNTERS}
    for t in txs:
        if t.occurred_on.year == year and t.counter_key in rows:
            _add(rows[t.counter_key], t)
    return list(rows.values())
