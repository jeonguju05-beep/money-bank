from datetime import date

import pytest

from money.models import TxKind
from money.services import ledger
from money.services.ledger import Month


def test_seed_creates_three_counters_and_no_name(session):
    assert [c.key for c in ledger.list_counters(session)] == ["investment", "savings", "installment"]
    assert ledger.get_owner_name(session) == ""


def test_balance_per_counter(session):
    savings = ledger.get_counter(session, "savings")
    invest = ledger.get_counter(session, "investment")
    ledger.record(session, savings, TxKind.DEPOSIT, 100_000, category="월급")
    ledger.record(session, savings, TxKind.ROBBERY, 30_000, category="식비", item="점심")
    ledger.record(session, invest, TxKind.DEPOSIT, 50_000, category="기타")
    assert ledger.balance(session, savings.id) == 70_000
    assert ledger.balance(session, invest.id) == 50_000


def test_balance_can_go_negative(session):
    savings = ledger.get_counter(session, "savings")
    ledger.record(session, savings, TxKind.ROBBERY, 5_000, category="식비")
    assert ledger.balance(session, savings.id) == -5_000


def test_rejects_bad_amount_and_category(session):
    savings = ledger.get_counter(session, "savings")
    with pytest.raises(ledger.LedgerError):
        ledger.record(session, savings, TxKind.DEPOSIT, 0)
    with pytest.raises(ledger.LedgerError):
        ledger.record(session, savings, TxKind.DEPOSIT, 1_000, category="식비")  # 지출 분류


def test_month_totals_use_occurred_date(session):
    savings = ledger.get_counter(session, "savings")
    ledger.record(session, savings, TxKind.ROBBERY, 10_000, category="식비", occurred_on=date(2026, 3, 31))
    ledger.record(session, savings, TxKind.ROBBERY, 7_000, category="교통", occurred_on=date(2026, 4, 1))
    ledger.record(session, savings, TxKind.DEPOSIT, 50_000, category="월급", occurred_on=date(2026, 4, 25))
    assert ledger.month_totals(session, Month(2026, 3)) == {"deposited": 0, "robbed": 10_000, "net": -10_000}
    assert ledger.month_totals(session, Month(2026, 4)) == {"deposited": 50_000, "robbed": 7_000, "net": 43_000}


def test_category_totals_sorted_desc(session):
    savings = ledger.get_counter(session, "savings")
    d = date(2026, 5, 3)
    ledger.record(session, savings, TxKind.ROBBERY, 1_000, category="교통", occurred_on=d)
    ledger.record(session, savings, TxKind.ROBBERY, 9_000, category="식비", occurred_on=d)
    ledger.record(session, savings, TxKind.ROBBERY, 2_000, category="교통", occurred_on=d)
    assert ledger.category_totals(session, Month(2026, 5), TxKind.ROBBERY) == [("식비", 9_000), ("교통", 3_000)]


def test_monthly_series_compares_with_previous_month(session):
    savings = ledger.get_counter(session, "savings")
    ledger.record(session, savings, TxKind.ROBBERY, 40_000, category="식비", occurred_on=date(2025, 12, 5))
    ledger.record(session, savings, TxKind.ROBBERY, 50_000, category="식비", occurred_on=date(2026, 1, 5))
    ledger.record(session, savings, TxKind.ROBBERY, 25_000, category="식비", occurred_on=date(2026, 2, 5))
    rows = ledger.monthly_series(session, 2026)
    assert len(rows) == 12
    jan, feb, mar = rows[0], rows[1], rows[2]
    assert (jan["robbed"], jan["robbed_change"], jan["robbed_change_pct"]) == (50_000, 10_000, 25)  # 전년 12월 대비
    assert (feb["robbed_change"], feb["robbed_change_pct"]) == (-25_000, -50)
    assert (mar["robbed"], mar["robbed_change_pct"]) == (0, -100)


def test_yearly_series_fills_gap_years(session):
    savings = ledger.get_counter(session, "savings")
    ledger.record(session, savings, TxKind.ROBBERY, 100, category="식비", occurred_on=date(2023, 6, 1))
    ledger.record(session, savings, TxKind.ROBBERY, 300, category="식비", occurred_on=date(2025, 6, 1))
    rows = ledger.yearly_series(session, today=date(2026, 1, 1))
    assert [r["year"] for r in rows] == [2023, 2024, 2025, 2026]
    assert rows[0]["robbed_change"] is None
    assert rows[2]["robbed_change"] == 300 and rows[2]["robbed_change_pct"] is None  # 전년 0원


def test_month_parse_and_navigation():
    assert Month.parse("2026-01").prev() == Month(2025, 12)
    assert Month.parse("2026-12").next() == Month(2027, 1)
    assert Month.parse("garbage", default=date(2026, 7, 9)) == Month(2026, 7)
    assert str(Month(2026, 3)) == "2026-03"
