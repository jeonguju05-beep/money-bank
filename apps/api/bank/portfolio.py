"""내 주식 평가: 보유 수량 × 현재가 (미국 주식은 원화로 환산)."""

from dataclasses import dataclass

from bank.market import StockQuote


@dataclass(frozen=True)
class Holding:
    id: int
    code: str
    name: str
    nation: str
    quantity: float
    avg_price: float


def evaluate(holdings: list[Holding], quotes: dict[str, StockQuote], usdkrw: float | None) -> dict:
    rows = []
    value = cost = prev = 0.0
    for h in holdings:
        q = quotes.get(h.code)
        fx = 1.0 if h.nation == "KOR" else (usdkrw or 0.0)
        price = q.price if q else None
        pct = q.change_pct if q else None
        v = (price or 0) * h.quantity * fx
        c = h.avg_price * h.quantity * fx
        rows.append({
            "id": h.id, "code": h.code, "name": h.name, "nation": h.nation,
            "quantity": h.quantity, "avg_price": h.avg_price,
            "currency": "KRW" if h.nation == "KOR" else "USD",
            "price": price, "change_pct": pct,
            "value_krw": round(v), "cost_krw": round(c),
            "pl_krw": round(v - c) if price is not None else None,
            "pl_pct": round((v - c) / c * 100, 2) if price is not None and c > 0 else None,
        })
        if price is not None and fx:
            value += v
            cost += c
            prev += v / (1 + (pct or 0) / 100)
    day_pct = round((value - prev) / prev * 100, 2) if prev > 0 else 0.0
    return {
        "holdings": rows,
        "total_value": round(value),
        "total_cost": round(cost),
        "total_pl": round(value - cost),
        "total_pl_pct": round((value - cost) / cost * 100, 2) if cost > 0 else 0.0,
        "day_change_pct": day_pct,
        "direction": "up" if day_pct > 0 else "down" if day_pct < 0 else "flat",
        "usdkrw": usdkrw,
    }
