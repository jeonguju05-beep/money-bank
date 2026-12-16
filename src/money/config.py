import os
from pathlib import Path

PACKAGE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = PACKAGE_DIR.parent.parent
TEMPLATES_DIR = PACKAGE_DIR / "templates"
STATIC_DIR = PACKAGE_DIR / "static"

DB_PATH = Path(os.environ.get("MONEY_DB_PATH", PROJECT_ROOT / "data" / "money.db"))

DEFAULT_OWNER_NAME = ""  # 비어 있으면 입구에서 이름부터 받는다
OWNER_NAME_MAX = 20
ITEM_MAX = 50
MAX_AMOUNT = 1_000_000_000_000  # 1조원

# 은행 인테리어: 세 창구 잔액 합계 기준 (이상)
INTERIOR_HIGH_MIN = 50_000_000  # 고급
INTERIOR_MID_MIN = 10_000_000  # 중급, 그 아래는 하급
