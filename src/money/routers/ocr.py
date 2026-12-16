from datetime import date

from fastapi import APIRouter, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel

from money.services import ocr

router = APIRouter(prefix="/api/ocr")

MAX_IMAGE_BYTES = 15 * 1024 * 1024


class ReceiptOut(BaseModel):
    amount: int | None
    occurred_on: date | None
    item: str
    category: str
    rows: list[str]


@router.post("/receipt")
async def scan_receipt(request: Request) -> ReceiptOut:
    """본문에 이미지 바이트를 그대로 받는다 (Content-Type: image/*)."""
    if not request.headers.get("content-type", "").startswith("image/"):
        raise HTTPException(status_code=415, detail="이미지 파일만 올릴 수 있어요.")
    image = await request.body()
    if not image:
        raise HTTPException(status_code=422, detail="빈 파일이에요.")
    if len(image) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="사진이 너무 커요. (15MB까지)")
    try:
        guess = await run_in_threadpool(ocr.scan_receipt, image)
    except Exception as e:  # 손상된 이미지 등
        raise HTTPException(status_code=422, detail="사진을 읽지 못했어요. 다른 사진으로 시도해주세요.") from e
    return ReceiptOut(**guess.__dict__)
