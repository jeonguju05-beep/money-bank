from datetime import date

from fastapi import APIRouter, Depends, Request
from fastapi.responses import RedirectResponse
from sqlmodel import Session

from money.db import get_session
from money.models import DEPOSIT_CATEGORIES, ROBBERY_CATEGORIES
from money.schemas import OwnerIn
from money.services import ledger
from money.templating import templates

router = APIRouter()


@router.get("/")
def entrance_page(request: Request, session: Session = Depends(get_session)):
    """은행 외관. 이름을 먼저 정하고, 문을 눌러 들어간다."""
    return templates.TemplateResponse(
        request, "entrance.html", {"owner_name": ledger.get_owner_name(session)}
    )


@router.get("/hall")
def hall_page(request: Request, preview: str | None = None, session: Session = Depends(get_session)):
    """preview=high|mid|low 로 인테리어 미리보기 (저장 안 됨)."""
    owner_name = ledger.get_owner_name(session)
    if not owner_name:
        return RedirectResponse("/", status_code=303)
    counters = ledger.list_counters(session)
    bal = ledger.balances(session)
    interior = preview if preview in ledger.INTERIORS else ledger.interior(sum(bal.values()))
    return templates.TemplateResponse(
        request,
        "bank.html",
        {
            "owner_name": owner_name,
            "interior": interior,
            "interior_label": ledger.INTERIORS[interior],
            "counters": [(c, bal.get(c.id, 0)) for c in counters],
            "month": ledger.month_totals(session),
            "today": date.today().isoformat(),
            "categories": {"deposit": DEPOSIT_CATEGORIES, "robbery": ROBBERY_CATEGORIES},
        },
    )


@router.post("/api/owner")
def update_owner(body: OwnerIn, session: Session = Depends(get_session)) -> dict[str, str]:
    return {"owner_name": ledger.set_owner_name(session, body.name)}
