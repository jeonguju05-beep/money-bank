from fastapi.templating import Jinja2Templates

from money.config import TEMPLATES_DIR


def won(value: int) -> str:
    return f"{value:,}원"


templates = Jinja2Templates(directory=TEMPLATES_DIR)
templates.env.filters["won"] = won
