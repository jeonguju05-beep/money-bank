"""머니 뱅크 API (FastAPI). Vercel에서는 /api/* 요청이 이 앱으로 온다."""

import os
from datetime import date

import httpx
from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.concurrency import run_in_threadpool

from bank import dialogue, ledger, ocr
from bank.config import COUNTER_BY_KEY, COUNTERS, DEPOSIT_CATEGORIES, FIXED_COSTS, MAX_AMOUNT, ROBBERY_CATEGORIES
from bank.ledger import Month
from bank import market as mk
from bank.market import CachedQuote, QuoteBook
from bank.portfolio import evaluate
from bank.schemas import BatchIn, HoldingIn, OwnerIn, SetupIn, TxIn, TxOut
from bank.store import Store, SupabaseStore


def _env(*names: str) -> str:
    for n in names:
        if v := os.environ.get(n):
            return v
    return ""


SUPABASE_URL = _env("SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL").rstrip("/")
SUPABASE_ANON_KEY = _env(
    "SUPABASE_ANON_KEY", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_PUBLISHABLE_KEY", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"
)
MAX_IMAGE_BYTES = 4 * 1024 * 1024  # Vercel 요청 본문 한도(4.5MB) 아래. 브라우저에서 줄여서 보낸다

app = FastAPI(title="머니 뱅크 API")
app.state.kospi = CachedQuote()
app.state.quotes = QuoteBook()
app.state.search = mk.search_stocks


# ---------------- 인증 ----------------


def get_store(authorization: str = Header(default="")) -> Store:
    """Supabase 로그인 토큰을 확인하고, 그 사용자 권한으로 동작하는 저장소를 돌려준다."""
    token = authorization.removeprefix("Bearer ").strip()
    if not token:
        raise HTTPException(status_code=401, detail="로그인이 필요해요.")
    if not (SUPABASE_URL and SUPABASE_ANON_KEY):
        raise HTTPException(status_code=500, detail="서버에 Supabase 설정이 없어요.")
    r = httpx.get(
        f"{SUPABASE_URL}/auth/v1/user",
        headers={"apikey": SUPABASE_ANON_KEY, "Authorization": f"Bearer {token}"},
        timeout=10,
    )
    if r.status_code != 200:
        raise HTTPException(status_code=401, detail="로그인이 만료됐어요. 다시 로그인해주세요.")
    return SupabaseStore(SUPABASE_URL, SUPABASE_ANON_KEY, token, r.json()["id"])


# ---------------- 공개 ----------------


@app.get("/api/config")
def config() -> dict:
    """프론트엔드가 Supabase 로그인에 쓰는 공개 설정 (anon 키는 공개용)."""
    return {"supabase_url": SUPABASE_URL, "supabase_anon_key": SUPABASE_ANON_KEY}


@app.get("/api/market/kospi")
def kospi(request: Request) -> dict:
    quote = request.app.state.kospi.get()
    return {"available": quote is not None, **(quote.to_dict() if quote else {})}


@app.get("/api/health")
def health() -> dict:
    return {"ok": True}


# ---------------- 은행 ----------------


@app.get("/api/bank")
def bank(store: Store = Depends(get_store)) -> dict:
    txs = store.list_txs()
    opening = store.get_opening()
    bal = ledger.balances(txs, opening)
    total = sum(bal.values())
    return {
        "owner_name": store.get_owner_name(),
        "counters": [{"key": c.key, "name": c.name, "teller_name": c.teller_name, "balance": bal[c.key]} for c in COUNTERS],
        "month": ledger.month_totals(txs),
        "total_balance": total,
        "opening": opening,
        "interior": ledger.interior(total),
        "today": date.today().isoformat(),
        "categories": {"deposit": DEPOSIT_CATEGORIES, "robbery": ROBBERY_CATEGORIES},
        "fixed_costs": FIXED_COSTS,
    }


@app.post("/api/owner")
def update_owner(body: OwnerIn, store: Store = Depends(get_store)) -> dict:
    return {"owner_name": store.set_owner_name(body.name)}


@app.post("/api/setup")
def setup(body: SetupIn, store: Store = Depends(get_store)) -> dict:
    """은행 개점: 이름과 지금 갖고 있는 창구별 잔액을 정한다. 이 잔액은 입금 통계에 잡히지 않는다."""
    opening = body.balances.model_dump()
    store.setup(body.name, opening)
    return {"owner_name": body.name, "opening": opening}


@app.post("/api/counters/{key}/{kind}")
def transact(key: str, kind: str, body: TxIn, request: Request, store: Store = Depends(get_store)) -> TxOut:
    return _transact(key, kind, [body], request, store)


@app.post("/api/counters/{key}/{kind}/batch")
def transact_batch(key: str, kind: str, body: BatchIn, request: Request, store: Store = Depends(get_store)) -> TxOut:
    """지출 여러 건을 한꺼번에: 기록은 한 건씩, 털기 장면은 합계로 한 번"""
    return _transact(key, kind, body.items, request, store)


def _transact(key: str, kind: str, items: list[TxIn], request: Request, store: Store) -> TxOut:
    counter = COUNTER_BY_KEY.get(key)
    if counter is None or kind not in ledger.KINDS:
        raise HTTPException(status_code=404, detail="없는 창구입니다.")
    try:
        for it in items:
            ledger.validate(kind, it.amount, it.category)
    except ledger.LedgerError as e:
        raise HTTPException(status_code=422, detail=str(e)) from e
    total_amount = sum(it.amount for it in items)
    if total_amount > MAX_AMOUNT:
        raise HTTPException(status_code=422, detail="한 번에 기록할 수 있는 금액을 넘었어요.")

    opening = store.get_opening()
    before = ledger.interior(ledger.total_balance(store.list_txs(), opening))
    today = date.today()
    rows = [(it.amount, it.category, it.item, it.occurred_on or today, it.account) for it in items]
    saved = store.insert_txs(key, kind, rows) if len(rows) > 1 else [store.insert_tx(key, kind, *rows[0])]
    txs = store.list_txs()
    bal = ledger.balances(txs, opening)[key]
    total = ledger.total_balance(txs, opening)
    after = ledger.interior(total)

    # 대사는 합계 한 건처럼: "점심 김밥 외 2건"
    first = saved[0]
    all_fixed = kind == ledger.ROBBERY and all(t.category in FIXED_COSTS for t in saved)
    same_cat = len({t.category for t in saved}) == 1
    category = first.category if (same_cat or all_fixed) else "여러 건"
    label = (first.item or first.category) + (f" 외 {len(saved) - 1}건" if len(saved) > 1 else "")
    tx = ledger.Tx(first.id, key, kind, total_amount, category, label if len(saved) > 1 else first.item, first.occurred_on)

    market = None
    if key == "investment":
        market = _market_direction(request, store)
    owner = store.get_owner_name() or "나의"
    if all_fixed:
        lines = dialogue.bill_lines(counter, owner, tx, bal)
    else:
        make = dialogue.deposit_lines if kind == ledger.DEPOSIT else dialogue.robbery_lines
        lines = make(counter, owner, tx, bal, market)
    if change := dialogue.interior_change_line(before, after):
        lines.append(change)
    month = ledger.month_totals(txs)
    return TxOut(
        id=tx.id, kind=kind, counter_key=key, amount=total_amount, category=category, occurred_on=tx.occurred_on,
        balance=bal, month_deposited=month["deposited"], month_robbed=month["robbed"],
        interior=after, total_balance=total, lines=lines, count=len(saved),
    )


# ---------------- 내 주식 ----------------


def _portfolio(request: Request, store: Store) -> dict:
    holdings = store.list_holdings()
    if not holdings:
        return evaluate([], {}, None)
    book: QuoteBook = request.app.state.quotes
    quotes = book.get([(h.code, h.nation) for h in holdings])
    usd = book.usdkrw() if any(h.nation != "KOR" for h in holdings) else None
    return evaluate(holdings, quotes, usd)


def _market_direction(request: Request, store: Store) -> str | None:
    """투자봇 가면: 내 주식이 있으면 내 주식의 오늘 등락, 없으면 코스피."""
    try:
        p = _portfolio(request, store)
        if p["holdings"] and p["total_value"] > 0:
            return p["direction"]
    except Exception:
        pass
    quote = request.app.state.kospi.get()
    return quote.direction if quote else None


@app.get("/api/stocks/search")
def stock_search(q: str, request: Request, store: Store = Depends(get_store)) -> dict:
    try:
        return {"items": request.app.state.search(q[:40])}
    except Exception:
        raise HTTPException(status_code=502, detail="종목 검색에 실패했어요. 잠시 뒤 다시 시도해 주세요.")


@app.get("/api/portfolio")
def portfolio(request: Request, store: Store = Depends(get_store)) -> dict:
    return _portfolio(request, store)


@app.post("/api/portfolio")
def add_holding(body: HoldingIn, request: Request, store: Store = Depends(get_store)) -> dict:
    if len(store.list_holdings()) >= 50:
        raise HTTPException(status_code=422, detail="종목은 50개까지 등록할 수 있어요.")
    store.add_holding(body.code, body.name, body.nation, body.quantity, body.avg_price)
    return _portfolio(request, store)


@app.delete("/api/portfolio/{holding_id}")
def delete_holding(holding_id: int, request: Request, store: Store = Depends(get_store)) -> dict:
    if not store.delete_holding(holding_id):
        raise HTTPException(status_code=404, detail="없는 종목입니다.")
    return _portfolio(request, store)


@app.delete("/api/transactions/{tx_id}")
def delete_transaction(tx_id: int, store: Store = Depends(get_store)) -> dict:
    if not store.delete_tx(tx_id):
        raise HTTPException(status_code=404, detail="없는 내역입니다.")
    return {"deleted": True}


# ---------------- 가계부 / 비교 ----------------


@app.get("/api/history")
def history(month: str | None = None, store: Store = Depends(get_store)) -> dict:
    txs = store.list_txs()
    m = Month.parse(month)
    current = Month.of(date.today())
    return {
        "month": str(m),
        "label": m.label,
        "prev": str(m.prev()),
        "next": None if m == current else str(m.next()),
        "totals": ledger.month_totals(txs, m),
        "robbed_by_cat": ledger.category_totals(txs, m, ledger.ROBBERY),
        "deposited_by_cat": ledger.category_totals(txs, m, ledger.DEPOSIT),
        "rows": [
            {
                "id": t.id, "occurred_on": t.occurred_on.isoformat(), "counter_key": t.counter_key,
                "counter_name": COUNTER_BY_KEY[t.counter_key].name, "kind": t.kind,
                "category": t.category, "item": t.item, "amount": t.amount, "account": t.account,
            }
            for t in ledger.month_entries(txs, m)
        ],
    }


@app.get("/api/report")
def report(year: int | None = None, store: Store = Depends(get_store)) -> dict:
    txs = store.list_txs()
    this_year = date.today().year
    if year is None or not 1900 <= year <= this_year:
        year = this_year
    return {
        "year": year,
        "this_year": this_year,
        "months": ledger.monthly_series(txs, year),
        "years": ledger.yearly_series(txs),
        "counters": ledger.counter_year_totals(txs, year),
    }


# ---------------- 영수증 OCR ----------------


@app.post("/api/ocr/receipt")
async def scan_receipt(request: Request, store: Store = Depends(get_store)) -> dict:
    if not request.headers.get("content-type", "").startswith("image/"):
        raise HTTPException(status_code=415, detail="이미지 파일만 올릴 수 있어요.")
    image = await request.body()
    if not image:
        raise HTTPException(status_code=422, detail="빈 파일이에요.")
    if len(image) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="사진이 너무 커요. (4MB까지)")
    try:
        g = await run_in_threadpool(ocr.scan_receipt, image)
    except Exception as e:
        raise HTTPException(status_code=422, detail="사진을 읽지 못했어요. 다른 사진으로 시도해주세요.") from e
    return {
        "amount": g.amount, "occurred_on": g.occurred_on.isoformat() if g.occurred_on else None,
        "item": g.item, "category": g.category, "rows": g.rows,
    }
