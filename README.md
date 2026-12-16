# 머니 뱅크

돈이 숫자로만 흘러가지 않도록, **쓰는 돈 = 내 은행을 터는 일**로 체감하게 만드는 가계부.

- 입구: "○○ 은행" 간판에 내 이름을 적고 문을 눌러 입장
- 사이버 가상세계 은행. 은행원·경찰은 로봇, 나는 해커 아바타 (레이저 블래스터)
- 창구 3개: 은행원을 눌러 **입금**(평화로운 대화) 또는 **털기**(지출)
  - 투자 로봇: 코스피가 오르면 빨간 웃는 얼굴, 내리면 파란 우는 얼굴 (네이버 증권 공개 시세, 30초 캐시, 실패 시 번갈아 표시)
  - 저축 로봇: 친절한 안내 로봇
  - 적금 금고지기: 근육질 사이보그. **10발**을 맞혀야 털리고, 중간에 포기하면 기록되지 않음
- 인테리어: 세 창구 잔액 합계가 5천만원 이상이면 고급, 1천만원 이상이면 중급, 그 아래는 하급 (`config.py`). `/hall?preview=low` 로 미리보기
- 기록 항목: 금액 · 항목 · 분류 · 날짜, 📷 영수증 사진으로 자동 채우기 (로컬 OCR, API 키 불필요)
- 가계부(`/history`): 월별 내역, 분류별 지출, 삭제
- 비교(`/report`): 월별 비교(지난달 대비), 연도별 비교(작년 대비), 창구별 합계

## 실행

```bash
uv sync
uv run money        # http://127.0.0.1:8000  (data/money.db 에 저장)
uv run money-demo   # http://127.0.0.1:8001  (샘플 데이터, data/demo.db 새로 생성)
uv run pytest
```

## 구조

```
src/money/
  main.py            앱 생성 (create_app)
  models.py          Setting, Counter(창구), Transaction(내역), 분류 목록
  services/ledger.py 잔액·월/연 집계 (돈 계산은 여기에만)
  services/dialogue.py 은행원·경찰 대사
  services/ocr.py    영수증 OCR + 해석 (RapidOCR 한국어)
  routers/           bank(입구·창구) / transactions / history / report / ocr
  templates/, static/ 화면, 임시 SVG 캐릭터, 애니메이션
```

캐릭터 이미지는 `static/img/` 의 임시 SVG입니다. 같은 파일 이름으로 교체하면 됩니다.
