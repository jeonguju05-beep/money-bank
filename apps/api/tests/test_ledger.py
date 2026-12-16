from datetime import date

import pytest

from bank import ledger
from bank.ledger import Month, Tx


def tx(i, key, kind, amount, d, category="기타", item=""):
    return Tx(i, key, kind, amount, category, item, d)


def test_balances_per_counter_can_go_negative():
    txs = [
        tx(1, "savings", "deposit", 100_000, date(2026, 1, 1)),
        tx(2, "savings", "robbery", 130_000, date(2026, 1, 2)),
        tx(3, "investment", "deposit", 50_000, date(2026, 1, 3)),
    ]
    assert ledger.balances(txs) == {"investment": 50_000, "savings": -30_000, "installment": 0}
    assert ledger.total_balance(txs) == 20_000


def test_validate():
    ledger.validate("deposit", 1, "월급")
    for args in [("deposit", 0, "월급"), ("deposit", 1, "식비"), ("steal", 1, "기타")]:
        with pytest.raises(ledger.LedgerError):
            ledger.validate(*args)


def test_interior_tiers():
    assert [ledger.interior(v) for v in (-1, 0, 10_000_000, 49_999_999, 50_000_000)] == ["low", "low", "mid", "mid", "high"]


def test_month_totals_and_categories():
    txs = [
        tx(1, "savings", "robbery", 10_000, date(2026, 3, 31), "식비"),
        tx(2, "savings", "robbery", 7_000, date(2026, 4, 1), "교통"),
        tx(3, "savings", "robbery", 9_000, date(2026, 4, 2), "식비"),
        tx(4, "savings", "deposit", 50_000, date(2026, 4, 25), "월급"),
    ]
    assert ledger.month_totals(txs, Month(2026, 4)) == {"deposited": 50_000, "robbed": 16_000, "net": 34_000}
    assert ledger.category_totals(txs, Month(2026, 4), "robbery") == [("식비", 9_000), ("교통", 7_000)]
    assert [t.id for t in ledger.month_entries(txs, Month(2026, 4))] == [4, 3, 2]


def test_monthly_series_compares_with_previous_month():
    txs = [
        tx(1, "savings", "robbery", 40_000, date(2025, 12, 5)),
        tx(2, "savings", "robbery", 50_000, date(2026, 1, 5)),
        tx(3, "savings", "robbery", 25_000, date(2026, 2, 5)),
    ]
    rows = ledger.monthly_series(txs, 2026)
    assert len(rows) == 12
    assert (rows[0]["robbed_change"], rows[0]["robbed_change_pct"]) == (10_000, 25)
    assert (rows[1]["robbed_change"], rows[1]["robbed_change_pct"]) == (-25_000, -50)
    assert rows[2]["robbed_change_pct"] == -100


def test_yearly_series_fills_gap_years():
    txs = [tx(1, "savings", "robbery", 100, date(2023, 6, 1)), tx(2, "savings", "robbery", 300, date(2025, 6, 1))]
    rows = ledger.yearly_series(txs, today=date(2026, 1, 1))
    assert [r["year"] for r in rows] == [2023, 2024, 2025, 2026]
    assert rows[2]["robbed_change"] == 300 and rows[2]["robbed_change_pct"] is None


def test_month_parse_and_navigation():
    assert Month.parse("2026-01").prev() == Month(2025, 12)
    assert Month.parse("2026-12").next() == Month(2027, 1)
    assert Month.parse("garbage", default=date(2026, 7, 9)) == Month(2026, 7)
