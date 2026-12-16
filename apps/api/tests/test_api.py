from datetime import date

from fastapi.testclient import TestClient

import main


def test_requires_login():
    c = TestClient(main.app)
    assert c.get("/api/bank").status_code == 401
    assert c.get("/api/health").json() == {"ok": True}


def test_bank_starts_empty(client):
    body = client.get("/api/bank").json()
    assert body["owner_name"] == ""
    assert [c["key"] for c in body["counters"]] == ["investment", "savings", "installment"]
    assert body["interior"] == "low"


def test_owner_name(client):
    assert client.post("/api/owner", json={"name": "  홍길동 "}).json() == {"owner_name": "홍길동"}
    assert client.post("/api/owner", json={"name": "  "}).status_code == 422
    assert client.get("/api/bank").json()["owner_name"] == "홍길동"


def test_deposit_and_robbery(client):
    client.post("/api/owner", json={"name": "홍길동"})
    body = client.post("/api/counters/savings/deposit", json={"amount": 12_000_000, "category": "월급", "item": "12월 월급"}).json()
    assert body["balance"] == 12_000_000 and body["interior"] == "mid"
    assert "리모델링" in body["lines"][-1]["text"]

    body = client.post("/api/counters/savings/robbery", json={"amount": 5_000_000, "category": "쇼핑", "item": "노트북"}).json()
    assert body["balance"] == 7_000_000 and body["month_robbed"] == 5_000_000 and body["interior"] == "low"
    assert any("5,000,000원을 가져갔습니다" in l["text"] for l in body["lines"])
    assert any("노트북" in l["text"] for l in body["lines"])

    h = client.get("/api/history").json()
    assert [r["item"] for r in h["rows"]] == ["노트북", "12월 월급"]
    assert h["next"] is None
    r = client.get("/api/report").json()
    assert r["months"][date.today().month - 1]["robbed"] == 5_000_000


def test_validation(client):
    assert client.post("/api/counters/savings/robbery", json={"amount": 0}).status_code == 422
    assert client.post("/api/counters/savings/robbery", json={"amount": 100, "category": "월급"}).status_code == 422
    assert client.post("/api/counters/nope/deposit", json={"amount": 100}).status_code == 404
    assert client.post("/api/counters/savings/steal", json={"amount": 100}).status_code == 404
    assert client.post("/api/counters/savings/deposit", json={"amount": 100, "item": "x" * 51}).status_code == 422


def test_delete(client):
    t = client.post("/api/counters/investment/deposit", json={"amount": 1_000}).json()
    assert client.delete(f"/api/transactions/{t['id']}").status_code == 200
    assert client.delete(f"/api/transactions/{t['id']}").status_code == 404


def test_investment_lines_follow_kospi(client):
    from bank.dialogue import _INVEST, _PERSONA_ROBBERY_TELLER

    lines = client.post("/api/counters/investment/deposit", json={"amount": 5_000}).json()["lines"]
    assert lines[2]["text"] == _INVEST[("deposit", "up")][0]
    lines = client.post("/api/counters/installment/robbery", json={"amount": 5_000, "category": "식비"}).json()["lines"]
    assert lines[2]["text"] in _PERSONA_ROBBERY_TELLER["installment"][0]
    assert client.get("/api/market/kospi").json()["direction"] == "up"


def test_ocr_rejects_bad_input(client):
    assert client.post("/api/ocr/receipt", content=b"hi", headers={"content-type": "text/plain"}).status_code == 415
    assert client.post("/api/ocr/receipt", content=b"", headers={"content-type": "image/png"}).status_code == 422
    assert client.post("/api/ocr/receipt", content=b"nope", headers={"content-type": "image/png"}).status_code == 422


def test_setup_opening_balances_count_in_balance_not_in_stats(client):
    r = client.post("/api/setup", json={"name": " 지니 ", "balances": {"investment": 1_000_000, "savings": 500_000}})
    assert r.status_code == 200
    assert r.json()["owner_name"] == "지니"
    bank = client.get("/api/bank").json()
    bal = {c["key"]: c["balance"] for c in bank["counters"]}
    assert bal == {"investment": 1_000_000, "savings": 500_000, "installment": 0}
    assert bank["total_balance"] == 1_500_000
    assert bank["month"]["deposited"] == 0  # 시작 잔액은 입금으로 잡히지 않는다

    out = client.post("/api/counters/savings/robbery", json={"amount": 20_000, "category": "식비"}).json()
    assert out["balance"] == 480_000
    assert out["total_balance"] == 1_480_000


def test_setup_rejects_negative_and_blank(client):
    assert client.post("/api/setup", json={"name": "a", "balances": {"savings": -1}}).status_code == 422
    assert client.post("/api/setup", json={"name": "  "}).status_code == 422
