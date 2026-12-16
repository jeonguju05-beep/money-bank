from datetime import date

from fastapi import APIRouter, Depends, Request
from sqlmodel import Session

from money.db import get_session
from money.models import TxKind
from money.services import ledger
from money.services.ledger import Month
from money.templating import templates

router = APIRouter()


@router.get("/history")
def history_page(request: Request, month: str | None = None, session: Session = Depends(get_session)):
    m = Month.parse(month)
    robbed_by_cat = ledger.category_totals(session, m, TxKind.ROBBERY)
    top = robbed_by_cat[0][1] if robbed_by_cat else 0
    return templates.TemplateResponse(
        request,
        "history.html",
        {
            "owner_name": ledger.get_owner_name(session),
            "month": m,
            "is_current": m == Month.of(date.today()),
            "totals": ledger.month_totals(session, m),
            "robbed_by_cat": robbed_by_cat,
            "deposited_by_cat": ledger.category_totals(session, m, TxKind.DEPOSIT),
            "top": top,
            "rows": ledger.month_entries(session, m),
        },
    )
