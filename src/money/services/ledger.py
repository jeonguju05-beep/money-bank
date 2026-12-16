"""돈 계산과 가계부 로직. 화면 연출과 분리해 둔다."""

from dataclasses import dataclass
from datetime import date

from sqlalchemy import case, func
from sqlmodel import Session, select

from money.config import DEFAULT_OWNER_NAME, INTERIOR_HIGH_MIN, INTERIOR_MID_MIN
from money.models import Counter, Setting, Transaction, TxKind, categories_for

DEFAULT_COUNTERS = [
    # key, 창구 이름, 은행원 이름
    ("investment", "투자 창구", "김투자"),
    ("savings", "저축 창구", "이저축"),
    ("installment", "적금 창구", "박적금"),
]

_signed_amount = case(
    (Transaction.kind == TxKind.DEPOSIT.value, Transaction.amount),
    else_=-Transaction.amount,
)


class LedgerError(ValueError):
    pass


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

    @property
    def start(self) -> date:
        return date(self.year, self.month, 1)

    @property
    def end(self) -> date:  # 다음 달 1일 (미포함)
        return self.next().start

    def next(self) -> "Month":
        return Month(self.year + self.month // 12, self.month % 12 + 1)

    def prev(self) -> "Month":
        return Month(self.year - (self.month == 1), (self.month - 2) % 12 + 1)

    def __str__(self) -> str:
        return f"{self.year:04d}-{self.month:02d}"

    @property
    def label(self) -> str:
        return f"{self.year}년 {self.month}월"


def seed(session: Session) -> None:
    if session.get(Setting, 1) is None:
        session.add(Setting(id=1, owner_name=DEFAULT_OWNER_NAME))
    existing = set(session.exec(select(Counter.key)).all())
    for order, (key, name, teller) in enumerate(DEFAULT_COUNTERS):
        if key not in existing:
            session.add(Counter(key=key, name=name, teller_name=teller, sort_order=order))
    session.commit()


def get_owner_name(session: Session) -> str:
    setting = session.get(Setting, 1)
    return setting.owner_name if setting else DEFAULT_OWNER_NAME


def set_owner_name(session: Session, name: str) -> str:
    setting = session.get(Setting, 1) or Setting(id=1, owner_name=name)
    setting.owner_name = name
    session.add(setting)
    session.commit()
    return name


def list_counters(session: Session) -> list[Counter]:
    return list(session.exec(select(Counter).order_by(Counter.sort_order)).all())


def get_counter(session: Session, key: str) -> Counter | None:
    return session.exec(select(Counter).where(Counter.key == key)).first()


def balances(session: Session) -> dict[int, int]:
    rows = session.exec(
        select(Transaction.counter_id, func.sum(_signed_amount)).group_by(Transaction.counter_id)
    ).all()
    return {counter_id: int(total or 0) for counter_id, total in rows}


def total_balance(session: Session) -> int:
    return sum(balances(session).values())


INTERIORS = {"high": "고급", "mid": "중급", "low": "하급"}


def interior(total: int) -> str:
    """잔액 합계에 따른 은행 인테리어 등급: high / mid / low"""
    if total >= INTERIOR_HIGH_MIN:
        return "high"
    if total >= INTERIOR_MID_MIN:
        return "mid"
    return "low"


def balance(session: Session, counter_id: int) -> int:
    return balances(session).get(counter_id, 0)


def record(
    session: Session,
    counter: Counter,
    kind: TxKind,
    amount: int,
    *,
    category: str = "기타",
    item: str = "",
    occurred_on: date | None = None,
) -> Transaction:
    if amount <= 0:
        raise LedgerError("금액은 0보다 커야 합니다.")
    if category not in categories_for(kind):
        raise LedgerError(f"알 수 없는 분류입니다: {category}")
    tx = Transaction(
        counter_id=counter.id,
        kind=kind.value,
        amount=amount,
        category=category,
        item=item,
        occurred_on=occurred_on or date.today(),
    )
    session.add(tx)
    session.commit()
    session.refresh(tx)
    return tx


def delete(session: Session, tx_id: int) -> bool:
    tx = session.get(Transaction, tx_id)
    if tx is None:
        return False
    session.delete(tx)
    session.commit()
    return True


def month_totals(session: Session, month: Month | None = None) -> dict[str, int]:
    """그 달의 입금 총액과 털린(지출) 총액."""
    month = month or Month.of(date.today())
    rows = session.exec(
        select(Transaction.kind, func.sum(Transaction.amount))
        .where(Transaction.occurred_on >= month.start, Transaction.occurred_on < month.end)
        .group_by(Transaction.kind)
    ).all()
    totals = {kind: int(total or 0) for kind, total in rows}
    deposited = totals.get(TxKind.DEPOSIT.value, 0)
    robbed = totals.get(TxKind.ROBBERY.value, 0)
    return {"deposited": deposited, "robbed": robbed, "net": deposited - robbed}


def category_totals(session: Session, month: Month, kind: TxKind) -> list[tuple[str, int]]:
    """분류별 합계, 큰 순서대로."""
    rows = session.exec(
        select(Transaction.category, func.sum(Transaction.amount))
        .where(
            Transaction.kind == kind.value,
            Transaction.occurred_on >= month.start,
            Transaction.occurred_on < month.end,
        )
        .group_by(Transaction.category)
    ).all()
    return sorted(((c, int(t or 0)) for c, t in rows), key=lambda r: -r[1])


def month_entries(session: Session, month: Month) -> list[tuple[Transaction, Counter]]:
    rows = session.exec(
        select(Transaction, Counter)
        .join(Counter, Counter.id == Transaction.counter_id)
        .where(Transaction.occurred_on >= month.start, Transaction.occurred_on < month.end)
        .order_by(Transaction.occurred_on.desc(), Transaction.id.desc())
    ).all()
    return list(rows)


# ---------------- 비교 (월별 / 연도별) ----------------


def _empty_row(**key: int) -> dict[str, int]:
    return {**key, "deposited": 0, "robbed": 0, "net": 0}


def _add(row: dict[str, int], kind: str, amount: int) -> None:
    if kind == TxKind.DEPOSIT.value:
        row["deposited"] += amount
        row["net"] += amount
    else:
        row["robbed"] += amount
        row["net"] -= amount


def _with_change(rows: list[dict[str, int]]) -> list[dict[str, int | None]]:
    """직전 기간 대비 지출 증감(원, %)을 붙인다."""
    out: list[dict[str, int | None]] = []
    prev: dict[str, int] | None = None
    for row in rows:
        change = pct = None
        if prev is not None:
            change = row["robbed"] - prev["robbed"]
            pct = round(change / prev["robbed"] * 100) if prev["robbed"] else None
        out.append({**row, "robbed_change": change, "robbed_change_pct": pct})
        prev = row
    return out


def monthly_series(session: Session, year: int) -> list[dict[str, int | None]]:
    """한 해의 1~12월 입금/지출. 1월의 전월 비교는 전년 12월과 한다."""
    rows = {m: _empty_row(month=m) for m in range(1, 13)}
    prev_dec = _empty_row(month=0)
    txs = session.exec(
        select(Transaction.occurred_on, Transaction.kind, Transaction.amount).where(
            Transaction.occurred_on >= date(year - 1, 12, 1),
            Transaction.occurred_on < date(year + 1, 1, 1),
        )
    ).all()
    for occurred_on, kind, amount in txs:
        target = prev_dec if occurred_on.year < year else rows[occurred_on.month]
        _add(target, kind, amount)
    return _with_change([prev_dec, *rows.values()])[1:]


def yearly_series(session: Session, today: date | None = None) -> list[dict[str, int | None]]:
    """기록이 있는 첫 해부터 올해까지 연도별 입금/지출."""
    this_year = (today or date.today()).year
    txs = session.exec(select(Transaction.occurred_on, Transaction.kind, Transaction.amount)).all()
    first = min((t[0].year for t in txs), default=this_year)
    last = max([this_year, *(t[0].year for t in txs)])
    rows = {y: _empty_row(year=y) for y in range(first, last + 1)}
    for occurred_on, kind, amount in txs:
        _add(rows[occurred_on.year], kind, amount)
    return _with_change(list(rows.values()))


def counter_year_totals(session: Session, year: int) -> list[dict]:
    """창구별 그 해 입금/지출."""
    counters = list_counters(session)
    rows = {c.id: {"name": c.name, "deposited": 0, "robbed": 0, "net": 0} for c in counters}
    txs = session.exec(
        select(Transaction.counter_id, Transaction.kind, Transaction.amount).where(
            Transaction.occurred_on >= date(year, 1, 1), Transaction.occurred_on < date(year + 1, 1, 1)
        )
    ).all()
    for counter_id, kind, amount in txs:
        _add(rows[counter_id], kind, amount)
    return list(rows.values())
