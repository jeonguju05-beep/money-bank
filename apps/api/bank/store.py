"""데이터 저장소.

SupabaseStore 는 로그인한 사용자의 토큰으로 Supabase REST(PostgREST)를 부른다.
그래서 DB의 RLS 정책이 그대로 적용되어, 남의 은행 내역은 읽을 수도 쓸 수도 없다.
MemoryStore 는 테스트용.
"""

from dataclasses import dataclass
from datetime import date, datetime
from itertools import count
from typing import Protocol

import httpx

from bank.ledger import Tx
from bank.portfolio import Holding

TIMEOUT = 10
# 창구 키 → profiles 테이블의 시작 잔액 컬럼
OPENING_COLS = {"investment": "opening_investment", "savings": "opening_savings", "installment": "opening_installment"}


class Store(Protocol):
    def get_owner_name(self) -> str: ...
    def set_owner_name(self, name: str) -> str: ...
    def get_opening(self) -> dict[str, int]: ...
    def setup(self, name: str, opening: dict[str, int]) -> None: ...
    def list_txs(self) -> list[Tx]: ...
    def insert_tx(self, counter_key: str, kind: str, amount: int, category: str, item: str, occurred_on: date, account: str = "") -> Tx: ...
    def delete_tx(self, tx_id: int) -> bool: ...
    def insert_txs(self, counter_key: str, kind: str, rows: list[tuple[int, str, str, date, str]]) -> list[Tx]: ...
    def list_holdings(self) -> list[Holding]: ...
    def add_holding(self, code: str, name: str, nation: str, quantity: float, avg_price: float) -> Holding: ...
    def delete_holding(self, holding_id: int) -> bool: ...


def _holding(row: dict) -> Holding:
    return Holding(int(row["id"]), row["code"], row["name"], row.get("nation") or "KOR", float(row["quantity"]), float(row.get("avg_price") or 0))


def _tx(row: dict) -> Tx:
    created = row.get("created_at")
    return Tx(
        id=int(row["id"]),
        counter_key=row["counter_key"],
        kind=row["kind"],
        amount=int(row["amount"]),
        category=row.get("category") or "기타",
        item=row.get("item") or "",
        occurred_on=date.fromisoformat(row["occurred_on"]),
        created_at=datetime.fromisoformat(created) if created else None,
        account=row.get("account") or "",
    )


@dataclass
class SupabaseStore:
    url: str
    anon_key: str
    token: str
    user_id: str

    def _client(self) -> httpx.Client:
        return httpx.Client(
            base_url=f"{self.url}/rest/v1",
            headers={"apikey": self.anon_key, "Authorization": f"Bearer {self.token}"},
            timeout=TIMEOUT,
        )

    def get_owner_name(self) -> str:
        with self._client() as c:
            r = c.get("/profiles", params={"select": "owner_name", "user_id": f"eq.{self.user_id}"})
            r.raise_for_status()
            rows = r.json()
        return rows[0]["owner_name"] if rows else ""

    def set_owner_name(self, name: str) -> str:
        with self._client() as c:
            r = c.post(
                "/profiles",
                params={"on_conflict": "user_id"},
                headers={"Prefer": "resolution=merge-duplicates,return=minimal"},
                json={"user_id": self.user_id, "owner_name": name},
            )
            r.raise_for_status()
        return name

    def get_opening(self) -> dict[str, int]:
        with self._client() as c:
            r = c.get("/profiles", params={"select": ",".join(OPENING_COLS.values()), "user_id": f"eq.{self.user_id}"})
            r.raise_for_status()
            rows = r.json()
        row = rows[0] if rows else {}
        return {k: int(row.get(col) or 0) for k, col in OPENING_COLS.items()}

    def setup(self, name: str, opening: dict[str, int]) -> None:
        body = {"user_id": self.user_id, "owner_name": name} | {col: int(opening.get(k, 0)) for k, col in OPENING_COLS.items()}
        with self._client() as c:
            r = c.post(
                "/profiles",
                params={"on_conflict": "user_id"},
                headers={"Prefer": "resolution=merge-duplicates,return=minimal"},
                json=body,
            )
            r.raise_for_status()

    def list_txs(self) -> list[Tx]:
        rows: list[dict] = []
        page = 1000
        with self._client() as c:
            while True:
                r = c.get(
                    "/transactions",
                    params={"select": "*", "order": "id.asc"},
                    headers={"Range-Unit": "items", "Range": f"{len(rows)}-{len(rows) + page - 1}"},
                )
                r.raise_for_status()
                batch = r.json()
                rows.extend(batch)
                if len(batch) < page:
                    break
        return [_tx(row) for row in rows]

    def insert_tx(self, counter_key, kind, amount, category, item, occurred_on, account="") -> Tx:
        with self._client() as c:
            r = c.post(
                "/transactions",
                headers={"Prefer": "return=representation"},
                json={
                    "counter_key": counter_key,
                    "kind": kind,
                    "amount": amount,
                    "category": category,
                    "item": item,
                    "occurred_on": occurred_on.isoformat(),
                    "account": account,
                },
            )
            r.raise_for_status()
            return _tx(r.json()[0])

    def insert_txs(self, counter_key, kind, rows) -> list[Tx]:
        """여러 건을 한 번의 요청으로 넣는다 (전부 들어가거나 전부 실패)"""
        body = [
            {"counter_key": counter_key, "kind": kind, "amount": a, "category": c, "item": i, "occurred_on": d.isoformat(), "account": acc}
            for a, c, i, d, acc in rows
        ]
        with self._client() as c:
            r = c.post("/transactions", headers={"Prefer": "return=representation"}, json=body)
            r.raise_for_status()
            return sorted((_tx(row) for row in r.json()), key=lambda t: t.id)

    def delete_tx(self, tx_id: int) -> bool:
        with self._client() as c:
            r = c.delete("/transactions", params={"id": f"eq.{tx_id}"}, headers={"Prefer": "return=representation"})
            r.raise_for_status()
            return bool(r.json())

    def list_holdings(self) -> list[Holding]:
        with self._client() as c:
            r = c.get("/holdings", params={"select": "*", "order": "id.asc"})
            r.raise_for_status()
            return [_holding(row) for row in r.json()]

    def add_holding(self, code, name, nation, quantity, avg_price) -> Holding:
        with self._client() as c:
            r = c.post(
                "/holdings",
                headers={"Prefer": "return=representation"},
                json={"code": code, "name": name, "nation": nation, "quantity": quantity, "avg_price": avg_price},
            )
            r.raise_for_status()
            return _holding(r.json()[0])

    def delete_holding(self, holding_id: int) -> bool:
        with self._client() as c:
            r = c.delete("/holdings", params={"id": f"eq.{holding_id}"}, headers={"Prefer": "return=representation"})
            r.raise_for_status()
            return bool(r.json())


class MemoryStore:
    def __init__(self) -> None:
        self.owner_name = ""
        self.opening: dict[str, int] = {}
        self.txs: list[Tx] = []
        self.holdings: list[Holding] = []
        self._ids = count(1)

    def get_owner_name(self) -> str:
        return self.owner_name

    def set_owner_name(self, name: str) -> str:
        self.owner_name = name
        return name

    def get_opening(self) -> dict[str, int]:
        return dict(self.opening)

    def setup(self, name: str, opening: dict[str, int]) -> None:
        self.owner_name = name
        self.opening = dict(opening)

    def list_txs(self) -> list[Tx]:
        return list(self.txs)

    def insert_tx(self, counter_key, kind, amount, category, item, occurred_on, account="") -> Tx:
        tx = Tx(next(self._ids), counter_key, kind, amount, category, item, occurred_on, datetime.now(), account)
        self.txs.append(tx)
        return tx

    def insert_txs(self, counter_key, kind, rows) -> list[Tx]:
        return [self.insert_tx(counter_key, kind, *r) for r in rows]

    def delete_tx(self, tx_id: int) -> bool:
        before = len(self.txs)
        self.txs = [t for t in self.txs if t.id != tx_id]
        return len(self.txs) < before

    def list_holdings(self) -> list[Holding]:
        return list(self.holdings)

    def add_holding(self, code, name, nation, quantity, avg_price) -> Holding:
        h = Holding(next(self._ids), code, name, nation, float(quantity), float(avg_price))
        self.holdings.append(h)
        return h

    def delete_holding(self, holding_id: int) -> bool:
        before = len(self.holdings)
        self.holdings = [h for h in self.holdings if h.id != holding_id]
        return len(self.holdings) < before
