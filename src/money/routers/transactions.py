from fastapi import APIRouter, Depends, HTTPException, Request
from sqlmodel import Session

from money.db import get_session
from money.models import Counter, TxKind
from money.schemas import TxIn, TxOut
from money.services import dialogue, ledger

router = APIRouter(prefix="/api")


def _counter_or_404(session: Session, key: str) -> Counter:
    counter = ledger.get_counter(session, key)
    if counter is None:
        raise HTTPException(status_code=404, detail="없는 창구입니다.")
    return counter


def _respond(request: Request, session: Session, counter: Counter, kind: TxKind, body: TxIn) -> TxOut:
    interior_before = ledger.interior(ledger.total_balance(session))
    try:
        tx = ledger.record(
            session,
            counter,
            kind,
            body.amount,
            category=body.category,
            item=body.item,
            occurred_on=body.occurred_on,
        )
    except ledger.LedgerError as e:
        raise HTTPException(status_code=422, detail=str(e)) from e
    owner = ledger.get_owner_name(session)
    bal = ledger.balance(session, counter.id)
    market = None
    if counter.key == "investment":
        quote = request.app.state.kospi.get()
        market = quote.direction if quote else None
    if kind is TxKind.DEPOSIT:
        lines = dialogue.deposit_lines(counter, owner, tx, bal, market)
    else:
        lines = dialogue.robbery_lines(counter, owner, tx, bal, market)
    total = ledger.total_balance(session)
    interior_after = ledger.interior(total)
    if change := dialogue.interior_change_line(interior_before, interior_after):
        lines.append(change)
    month = ledger.month_totals(session)
    return TxOut(
        id=tx.id,
        kind=kind.value,
        counter_key=counter.key,
        amount=tx.amount,
        category=tx.category,
        occurred_on=tx.occurred_on,
        balance=bal,
        month_deposited=month["deposited"],
        month_robbed=month["robbed"],
        interior=interior_after,
        total_balance=total,
        lines=lines,
    )


@router.post("/counters/{key}/deposit")
def deposit(key: str, body: TxIn, request: Request, session: Session = Depends(get_session)) -> TxOut:
    return _respond(request, session, _counter_or_404(session, key), TxKind.DEPOSIT, body)


@router.post("/counters/{key}/robbery")
def robbery(key: str, body: TxIn, request: Request, session: Session = Depends(get_session)) -> TxOut:
    return _respond(request, session, _counter_or_404(session, key), TxKind.ROBBERY, body)


@router.delete("/transactions/{tx_id}")
def delete_transaction(tx_id: int, session: Session = Depends(get_session)) -> dict[str, bool]:
    if not ledger.delete(session, tx_id):
        raise HTTPException(status_code=404, detail="없는 내역입니다.")
    return {"deleted": True}
