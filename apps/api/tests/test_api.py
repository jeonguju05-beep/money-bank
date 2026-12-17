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
    assert any("5,000,000원을 가져갔습니다. 금고가 털렸습니다" in l["text"] for l in body["lines"])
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


def test_fixed_cost_bill_has_plea_lines(client, store):
    store.setup("지니", {"savings": 1_000_000})
    cats = client.get("/api/bank").json()
    assert "월세" in cats["fixed_costs"] and "월세" in cats["categories"]["robbery"]
    r = client.post("/api/counters/savings/robbery", json={"amount": 500_000, "category": "월세"})
    assert r.status_code == 200
    body = r.json()
    assert body["balance"] == 500_000
    assert any("가지마" in l["text"] or "보내" in l["text"] or "떠나" in l["text"] or "돈이란" in l["text"] or "있다 가면" in l["text"] for l in body["lines"])
    assert not any("엎드려" in l["text"] for l in body["lines"])


def test_portfolio_values_holdings_with_live_quotes(client):
    assert client.get("/api/stocks/search", params={"q": "삼성"}).json()["items"][0]["code"] == "005930"
    assert client.get("/api/portfolio").json()["holdings"] == []
    client.post("/api/portfolio", json={"code": "005930", "name": "삼성전자", "nation": "KOR", "quantity": 10, "avg_price": 60000})
    p = client.post("/api/portfolio", json={"code": "AAPL.O", "name": "애플", "nation": "USA", "quantity": 2, "avg_price": 150}).json()
    kr, us = p["holdings"]
    assert kr["value_krw"] == 700_000 and kr["pl_krw"] == 100_000
    assert us["value_krw"] == 560_000 and us["cost_krw"] == 420_000 and us["currency"] == "USD"
    assert p["total_value"] == 1_260_000 and p["total_pl"] == 240_000
    # 오늘 등락: 삼성 +2%, 애플 -1% 가중 → 상승
    assert p["direction"] == "up" and p["day_change_pct"] > 0
    left = client.delete(f"/api/portfolio/{us['id']}").json()
    assert [h["code"] for h in left["holdings"]] == ["005930"]


def test_portfolio_rejects_bad_input(client):
    assert client.post("/api/portfolio", json={"code": "0059 30", "name": "x", "quantity": 1}).status_code == 422
    assert client.post("/api/portfolio", json={"code": "005930", "name": "x", "quantity": 0}).status_code == 422
    assert client.post("/api/portfolio", json={"code": "7203.T", "name": "토요타", "nation": "JPN", "quantity": 1}).status_code == 422


def test_market_parsers():
    from bank.market import parse_quotes
    q = parse_quotes({"datas": [{"itemCode": "005930", "closePrice": "173,900", "fluctuationsRatio": "-1.28"}]}, "itemCode")
    assert q["005930"].price == 173_900 and q["005930"].change_pct == -1.28


def test_batch_records_each_item_and_robs_once(client, store):
    store.setup("지니", {"savings": 100_000})
    r = client.post("/api/counters/savings/robbery/batch", json={"items": [
        {"amount": 9_000, "category": "식비", "item": "점심 김밥", "occurred_on": "2026-12-15"},
        {"amount": 4_500, "category": "카페/간식", "item": "커피"},
        {"amount": 30_000, "category": "가스비"},
    ]})
    assert r.status_code == 200
    out = r.json()
    assert out["count"] == 3 and out["amount"] == 43_500 and out["balance"] == 56_500
    assert out["category"] == "여러 건"
    assert any("점심 김밥 외 2건" in l["text"] for l in out["lines"])
    rows = client.get("/api/history", params={"month": "2026-12"}).json()["rows"]
    assert sorted(x["amount"] for x in rows) == [4_500, 9_000, 30_000]


def test_batch_of_fixed_costs_is_a_bill_and_validates_all(client, store):
    store.setup("지니", {"savings": 2_000_000})
    out = client.post("/api/counters/savings/robbery/batch", json={"items": [
        {"amount": 500_000, "category": "월세"}, {"amount": 40_000, "category": "전기비"},
    ]}).json()
    assert out["category"] == "월세" and not any("엎드려" in l["text"] for l in out["lines"])
    bad = client.post("/api/counters/savings/robbery/batch", json={"items": [{"amount": 1000, "category": "식비"}, {"amount": 1000, "category": "없는분류"}]})
    assert bad.status_code == 422
    assert len(store.txs) == 2  # 잘못된 묶음은 하나도 기록되지 않는다
    assert client.post("/api/counters/savings/robbery/batch", json={"items": []}).status_code == 422


def test_deposit_records_which_bank_account(client, store):
    store.setup("지니", {"savings": 0})
    client.post("/api/counters/savings/deposit", json={"amount": 1_200_000, "category": "정부지원금", "item": "근로장려금", "account": "카카오뱅크", "occurred_on": "2026-12-10"})
    client.post("/api/counters/savings/deposit/batch", json={"items": [
        {"amount": 3_000_000, "category": "월급", "account": "KB국민", "occurred_on": "2026-12-10"},
        {"amount": 50_000, "category": "용돈", "occurred_on": "2026-12-10"},
    ]})
    rows = client.get("/api/history", params={"month": "2026-12"}).json()["rows"]
    assert sorted(x["account"] for x in rows) == ["", "KB국민", "카카오뱅크"]
    assert client.post("/api/counters/savings/deposit", json={"amount": 1, "account": "가" * 21}).status_code == 422
