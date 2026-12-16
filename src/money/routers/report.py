from datetime import date

from fastapi import APIRouter, Depends, Request
from sqlmodel import Session

from money.db import get_session
from money.services import ledger
from money.templating import templates

router = APIRouter()


@router.get("/report")
def report_page(request: Request, year: int | None = None, session: Session = Depends(get_session)):
    this_year = date.today().year
    if year is None or not 1900 <= year <= this_year:
        year = this_year
    months = ledger.monthly_series(session, year)
    years = ledger.yearly_series(session)
    return templates.TemplateResponse(
        request,
        "report.html",
        {
            "owner_name": ledger.get_owner_name(session),
            "year": year,
            "this_year": this_year,
            "months": months,
            "months_max": max([1, *(max(r["deposited"], r["robbed"]) for r in months)]),
            "years": years,
            "years_max": max([1, *(max(r["deposited"], r["robbed"]) for r in years)]),
            "counters": ledger.counter_year_totals(session, year),
        },
    )
