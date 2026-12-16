# 머니 뱅크

돈이 현금에서 화면 속 숫자로 바뀌면서, 쓰는 돈이 물 흐르듯 빠져나가는 걸 막기 위한 가계부.
내 이름으로 된 은행을 만들고, **입금은 은행원과의 평화로운 대화**, **지출은 은행 털기**로 기록한다.

- 창구 3개: 투자 · 저축 · 적금
  - 투자 창구 은행원은 코스피가 오르면 빨간 웃는 가면, 내리면 파란 우는 가면을 쓴다 (실시간 시세)
  - 적금 금고는 잠금장치 10개를 모두 부숴야 털린다. 중간에 포기하면 기록되지 않는다
- 금고 잔액에 따라 은행 인테리어가 바뀐다: 고급(5천만 원↑) · 중급(1천만 원↑) · 하급
- 항목·분류·날짜 기록, 달마다/해마다 비교
- 영수증 사진 OCR로 금액·날짜·가게 이름 자동 입력 (서버에서 오프라인 OCR, 외부 API 키 불필요)

## 구조

```
apps/
  web/                React + Vite + TypeScript (프론트엔드)
  api/                FastAPI (Python 3.12, uv)
    main.py           /api/* 라우트
    bank/             계산(ledger), 대사(dialogue), 영수증 OCR, 코스피 시세, Supabase 저장소
    models/           한국어 OCR 인식 모델 (배포 서버 파일시스템이 읽기 전용이라 함께 넣음)
supabase/migrations/  DB 스키마 + RLS (본인 데이터만 읽고 쓰기)
vercel.json           Vercel Services: /api/* → FastAPI, 나머지 → React
```

- 로그인: Supabase Auth (이메일/비밀번호)
- API는 사용자의 로그인 토큰으로 Supabase를 호출하므로, DB의 RLS가 그대로 적용된다

## 로컬 실행

```bash
# API (http://127.0.0.1:8000)
cd apps/api
uv sync
SUPABASE_URL=... SUPABASE_ANON_KEY=... uv run uvicorn main:app --reload

# 웹 (http://localhost:5173, /api 는 8000으로 프록시)
cd apps/web
npm install
npm run dev
```

또는 저장소 루트에서 `vercel env pull` 후 `vercel dev`.

## 테스트

```bash
cd apps/api && uv run pytest
cd apps/web && npm run build
```

## 배포

GitHub `main` 브랜치에 푸시하면 Vercel이 프론트엔드와 API를 함께 배포한다.
Supabase는 Vercel Marketplace 연동으로 만들었고, 환경변수(`SUPABASE_URL`, `SUPABASE_ANON_KEY` 등)는 Vercel이 자동으로 넣는다.
DB 스키마는 `supabase/migrations/0001_init.sql` 을 Supabase SQL 편집기에서 한 번 실행한다.
