from datetime import date


def test_entrance_asks_for_name_first(client):
    res = client.get("/")
    assert res.status_code == 200
    assert "이름부터 정해주세요" in res.text
    # 이름 없이 홀로 가면 입구로 돌려보낸다
    res = client.get("/hall", follow_redirects=False)
    assert res.status_code == 303 and res.headers["location"] == "/"


def test_set_name_then_enter_hall(client):
    assert client.post("/api/owner", json={"name": "  홍길동 "}).json() == {"owner_name": "홍길동"}
    res = client.get("/hall")
    assert res.status_code == 200
    assert "홍길동" in res.text
    for name in ("투자 창구", "저축 창구", "적금 창구"):
        assert name in res.text


def test_rejects_empty_name(client):
    assert client.post("/api/owner", json={"name": "   "}).status_code == 422


def test_deposit_and_robbery_flow(client):
    client.post("/api/owner", json={"name": "홍길동"})
    today = date.today().isoformat()
    res = client.post("/api/counters/savings/deposit", json={"amount": 50_000, "category": "월급", "item": "용돈", "occurred_on": today})
    assert res.status_code == 200
    body = res.json()
    assert body["balance"] == 50_000 and body["month_deposited"] == 50_000
    assert any("50,000원" in line["text"] for line in body["lines"])

    res = client.post("/api/counters/savings/robbery", json={"amount": 12_000, "category": "식비", "item": "치킨"})
    body = res.json()
    assert body["balance"] == 38_000 and body["month_robbed"] == 12_000
    assert any("12,000원을 가져갔습니다" in line["text"] for line in body["lines"])
    assert any("치킨" in line["text"] for line in body["lines"])

    history = client.get("/history").text
    assert "치킨" in history and "식비" in history

    report = client.get("/report").text
    assert "월별 비교" in report and "연도별 비교" in report


def test_validation_errors(client):
    assert client.post("/api/counters/savings/robbery", json={"amount": 0}).status_code == 422
    assert client.post("/api/counters/savings/robbery", json={"amount": 100, "category": "월급"}).status_code == 422
    assert client.post("/api/counters/nope/deposit", json={"amount": 100}).status_code == 404
    assert client.post("/api/counters/savings/deposit", json={"amount": 100, "item": "x" * 51}).status_code == 422


def test_delete_transaction(client):
    tx = client.post("/api/counters/investment/deposit", json={"amount": 1_000}).json()
    assert client.delete(f"/api/transactions/{tx['id']}").status_code == 200
    assert client.delete(f"/api/transactions/{tx['id']}").status_code == 404


def test_report_year_navigation(client):
    assert client.get("/report?year=2020").status_code == 200
    assert "2020년 월별 비교" in client.get("/report?year=2020").text
    assert client.get("/report?year=3000").status_code == 200  # 미래는 올해로


def test_persona_lines_for_investment_and_installment(client):
    from money.services.dialogue import _INVEST, _PERSONA_ROBBERY_TELLER

    client.post("/api/owner", json={"name": "홍길동"})
    lines = client.post("/api/counters/installment/robbery", json={"amount": 5_000, "category": "식비"}).json()["lines"]
    assert lines[2]["text"] in _PERSONA_ROBBERY_TELLER["installment"][0]  # 금고지기
    lines = client.post("/api/counters/investment/deposit", json={"amount": 5_000}).json()["lines"]
    assert lines[2]["text"] == _INVEST[("deposit", "up")][0]  # conftest: 코스피 상승


def test_investment_mask_follows_kospi_down(tmp_path):
    from fastapi.testclient import TestClient

    from money.main import create_app
    from money.services.dialogue import _INVEST
    from money.services.market import CachedQuote, IndexQuote

    down = IndexQuote("코스피", 2500.0, -12.3, -0.49, "OPEN", "")
    client = TestClient(create_app(f"sqlite:///{tmp_path / 'd.db'}", kospi=CachedQuote(lambda: down)))
    lines = client.post("/api/counters/investment/robbery", json={"amount": 5_000, "category": "식비"}).json()["lines"]
    assert lines[2]["text"] == _INVEST[("robbery", "down")][0]
    assert client.get("/api/market/kospi").json()["direction"] == "down"


def test_market_unavailable_falls_back(tmp_path):
    from fastapi.testclient import TestClient

    from money.main import create_app
    from money.services.market import CachedQuote

    def boom():
        raise OSError("offline")

    client = TestClient(create_app(f"sqlite:///{tmp_path / 'e.db'}", kospi=CachedQuote(boom)))
    assert client.get("/api/market/kospi").json() == {"available": False}
    assert client.post("/api/counters/investment/deposit", json={"amount": 1_000}).status_code == 200


def test_interior_tier_changes_with_total(client):
    from money.services.ledger import interior

    assert (interior(0), interior(10_000_000), interior(50_000_000)) == ("low", "mid", "high")
    client.post("/api/owner", json={"name": "홍길동"})
    body = client.post("/api/counters/savings/deposit", json={"amount": 12_000_000, "category": "월급"}).json()
    assert body["interior"] == "mid"
    assert "리모델링" in body["lines"][-1]["text"]
    body = client.post("/api/counters/savings/robbery", json={"amount": 5_000_000, "category": "쇼핑"}).json()
    assert body["interior"] == "low"
    assert "초라해졌습니다" in body["lines"][-1]["text"]
    assert "interior-low" in client.get("/hall").text
    assert "interior-high" in client.get("/hall?preview=high").text
