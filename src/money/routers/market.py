from fastapi import APIRouter, Request

router = APIRouter(prefix="/api/market")


@router.get("/kospi")
def kospi(request: Request) -> dict:
    quote = request.app.state.kospi.get()
    return {"available": quote is not None, **(quote.to_dict() if quote else {})}
