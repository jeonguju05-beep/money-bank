from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

from money.config import STATIC_DIR
from money.db import init_db, make_engine
from money.routers import bank, history, market, ocr, report, transactions
from money.services.market import CachedQuote


def create_app(db_url: str | None = None, kospi: CachedQuote | None = None) -> FastAPI:
    engine = make_engine(db_url)
    init_db(engine)

    app = FastAPI(title="머니 뱅크")
    app.state.engine = engine
    app.state.kospi = kospi or CachedQuote()
    app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")
    app.include_router(bank.router)
    app.include_router(transactions.router)
    app.include_router(history.router)
    app.include_router(report.router)
    app.include_router(ocr.router)
    app.include_router(market.router)
    return app


def main() -> None:
    import uvicorn

    uvicorn.run("money.main:create_app", factory=True, host="127.0.0.1", port=8000)
