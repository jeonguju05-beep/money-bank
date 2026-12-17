"""은행원봇·경찰봇 대사. 큰돈일수록 반응이 커진다."""

import random

from bank.config import Counter
from bank.ledger import Tx as Transaction
from bank.schemas import Line

NARRATOR = "상황"


def won(amount: int) -> str:
    return f"{amount:,}원"


def _tier(amount: int) -> int:
    if amount < 10_000:
        return 0
    if amount < 100_000:
        return 1
    if amount < 1_000_000:
        return 2
    return 3


_DEPOSIT_REACTIONS = [
    ["티끌 모아 태산이죠. 차곡차곡 잘 넣어둘게요.", "작은 돈도 소중하게 보관하겠습니다."],
    ["좋습니다! 든든해지셨네요.", "꾸준함이 최고예요. 잘 넣어드렸습니다."],
    ["와, 큰 금액이네요! 금고가 기뻐하고 있어요.", "멋져요! 미래의 내가 고마워할 거예요."],
    ["(박수) 지점장님 불러와야겠어요!", "오늘은 은행 역사에 남을 날입니다!"],
]

_POLICE_LINES = [
    ["잠깐! 거기 멈춰… 윽!", "또 너냐?! 으악!"],
    ["이번엔 좀 큰데?! 으아악!", "지원 요청… 크윽!"],
    ["이건 큰 사건이다! 크아악!", "본부, 대형 강도 발생… 윽!"],
    ["역대급 강도다!!! 으아아악!", "이건 감당이 안 돼… (털썩)"],
]

_TELLER_LINES = [
    ["으악! 이 정도면… 괜찮겠죠?", "또 조금씩 새어 나가네요…"],
    ["안 돼요! 그건 이번 달 계획에 없던 돈이에요!", "제발… 그 돈은 두고 가세요!"],
    ["금고가 휑해졌어요… 흑흑", "그 돈이면 몇 달을 모아야 하는데…!"],
    ["은행이 무너지고 있어요!!!", "지점장님… 저희 은행 끝났어요…"],
]


# 창구별 성격. 없으면 기본 은행원 대사를 쓴다.
# 털린 뒤, 내 돈이었다는 걸 곱씹게 하는 한마디
_REGRET = [
    "…그 돈, 다시는 이 금고로 돌아오지 않습니다.",
    "지켰어야 했는데… 빈 금고 칸이 하나 늘었습니다.",
    "숫자 몇 개가 사라졌을 뿐인데, 마음 한쪽이 휑합니다.",
    "이 돈이면 뭘 할 수 있었을까요…",
]

_UP, _DOWN = "(얼굴 화면: 빨간 웃음)", "(얼굴 화면: 파란 울상)"

# 투자 창구: 시장이 오르면 얼굴 LED 가 빨간 웃음, 내리면 파란 울상
_INVEST = {
    ("deposit", "up"): [
        f"{_UP} 오늘 장 좋아요! 매수 체결!", f"{_UP} 상한가 가즈아!",
        f"{_UP} 이 정도면 개미가 아니라 기관이에요!", f"{_UP} 와하하! 슈퍼개미 등장!",
    ],
    ("deposit", "down"): [
        f"{_DOWN} 흑… 물타기 하시는 거죠? 받을게요…", f"{_DOWN} 떨어질 때 사는 거라고 누가 그랬죠… 흑흑",
        f"{_DOWN} 이렇게 많이요? 오늘 시장 무서운데… 흐어엉", f"{_DOWN} 전 재산을요?! 제가 다 울어드릴게요…",
    ],
    ("robbery", "up"): [
        f"{_UP} 익절하시는 거죠?! 축하해요!", f"{_UP} 수익 실현! …이라고 믿을게요",
        f"{_UP} 하하… 하… 오르는 날 이렇게 많이요?", f"{_UP} 고점 매도…? 하하하… (얼굴 화면이 지직거린다)",
    ],
    ("robbery", "down"): [
        f"{_DOWN} 손절이에요?! 흐어엉…", f"{_DOWN} 지금 팔면 바닥인데… 흑흑",
        f"{_DOWN} 계좌가 파랗게 질렸어요…", f"{_DOWN} 하한가보다 무서운 게 여기 있었네… 엉엉",
    ],
}

_PERSONA_DEPOSIT = {
    "installment": [
        ["(팔짱을 끼며) 좋아. 만기까지 내가 지킨다.", "(끄덕) 넣는 건 언제나 환영이다. 빼는 건… 안 된다."],
        ["(우두둑 목을 꺾으며) 금고가 든든해졌다. 아무도 못 건드린다.", "(으르렁) 이 돈, 만기까지 내 거다."],
        ["(가슴을 쿵쿵) 크하! 훌륭하다!", "(이두근에 힘을 주며) 만기일까지 이 팔로 지킨다."],
        ["(프로틴 쉐이크를 내려놓으며) …존경한다.", "(가슴을 쿵쿵쿵) 금고 문, 용접해버리겠다!"],
    ],
}

# 적금 털기는 금고지기에게 10발을 맞혀야 끝난다. 이건 쓰러진 뒤의 대사.
_PERSONA_ROBBERY_TELLER = {
    "installment": [
        ["(무릎을 꿇으며) 열 발이나 맞혔는데… 고작 이 돈 때문에?", "(헉헉) 적금 깨면 이자도 날아간다… 알고 있지?"],
        ["(무릎을 꿇으며) 크윽… 그 돈은 만기용이었다…", "(헉헉) 몇 달을 참았는데… 결국 깼군…"],
        ["(쓰러지며) 해지 수수료… 생각은… 했나…", "(바닥을 치며) 이렇게 큰돈을…! 용서 못 한다…"],
        ["(쿠웅—) 만기… 만기까지 얼마 안 남았었는데…!", "(쓰러진 채로) 내 근육으로도… 못 지켰다…"],
    ],
}


def _teller_reaction(
    table: dict, default: list[list[str]], counter: Counter, tier: int, kind: str, market: str | None
) -> str:
    if counter.key == "investment":
        mood = market if market in ("up", "down") else random.choice(["up", "down"])
        return _INVEST[(kind, mood)][tier]
    return random.choice(table.get(counter.key, default)[tier])


def deposit_lines(
    counter: Counter, owner_name: str, tx: Transaction, balance: int, market: str | None = None
) -> list[Line]:
    amount = tx.amount
    tier = _tier(amount)
    return [
        Line(speaker=f"{owner_name}님", text=f"{won(amount)} 입금하러 왔어요. ({tx.item or tx.category})"),
        Line(speaker=counter.teller_name, text=f"네, {counter.name}에 {won(amount)} 입금되었습니다."),
        Line(speaker=counter.teller_name, text=_teller_reaction(_PERSONA_DEPOSIT, _DEPOSIT_REACTIONS, counter, tier, "deposit", market)),
        Line(speaker=counter.teller_name, text=f"현재 잔액은 {won(balance)}입니다. 좋은 하루 되세요!"),
    ]


def robbery_lines(
    counter: Counter, owner_name: str, tx: Transaction, balance: int, market: str | None = None
) -> list[Line]:
    amount = tx.amount
    tier = _tier(amount)
    reason = tx.item or tx.category
    lines = [
        Line(speaker=f"{owner_name}님", text=f"전부 엎드려! {counter.name} 금고 열어! ({reason} 값이다!)"),
        Line(speaker="경찰봇", text=random.choice(_POLICE_LINES[tier])),
        Line(speaker=counter.teller_name, text=_teller_reaction(_PERSONA_ROBBERY_TELLER, _TELLER_LINES, counter, tier, "robbery", market)),
        Line(speaker=NARRATOR, text=f"{owner_name} 은행 {counter.name}에서 {won(amount)}을 가져갔습니다. 금고가 털렸습니다…"),
        Line(speaker=NARRATOR, text=random.choice(_REGRET)),
    ]
    if balance < 0:
        lines.append(Line(speaker=NARRATOR, text=f"금고가 바닥났습니다. 적자 {won(-balance)}…"))
    else:
        lines.append(Line(speaker=NARRATOR, text=f"남은 금고: {won(balance)}"))
    return lines


def interior_change_line(before: str, after: str) -> Line | None:
    if before == after:
        return None
    order = ["low", "mid", "high"]
    names = {"low": "하급", "mid": "중급", "high": "고급"}
    if order.index(after) > order.index(before):
        text = f"은행이 {names[after]} 인테리어로 리모델링되었습니다! ✨"
    else:
        text = f"돈이 빠져나가 은행이 {names[after]} 인테리어로 초라해졌습니다…"
    return Line(speaker=NARRATOR, text=text)


_BILL_PLEAS = [
    "가지마… 제발 가지마…",
    "흐윽… 이번 달도 이렇게 보내야 해…?",
    "안 돼… 방금 들어온 돈이란 말이야…",
    "매달… 매달 이렇게 떠나가는구나…",
    "조금만… 조금만 더 있다 가면 안 돼…?",
]
_BILL_FAREWELL = [
    "…다음 달엔… 꼭 돌아와야 해…",
    "(훌쩍) …잘 가. 아프지 말고…",
    "또… 혼자 남았네…",
]


def bill_lines(counter: Counter, owner_name: str, tx: Transaction, balance: int) -> list[Line]:
    """월세·공과금 같은 고정비: 털어 가는 게 아니라 어쩔 수 없이 떠나보낸다."""
    reason = tx.item or tx.category
    lines = [
        Line(speaker=f"{owner_name}님", text=f"…{reason} 낼 날이야. 미안해, {won(tx.amount)} 꺼내 갈게."),
        Line(speaker=counter.teller_name, text=random.choice(_BILL_PLEAS)),
        Line(speaker=counter.teller_name, text=random.choice(_BILL_FAREWELL)),
        Line(speaker=NARRATOR, text=f"{counter.name}에서 {reason} {won(tx.amount)}이 빠져나갔습니다."),
    ]
    if balance < 0:
        lines.append(Line(speaker=NARRATOR, text=f"금고가 바닥났습니다. 적자 {won(-balance)}…"))
    else:
        lines.append(Line(speaker=NARRATOR, text=f"남은 금고: {won(balance)}"))
    return lines
