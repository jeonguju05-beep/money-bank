# 작업 인수인계 (2026-12-18)

다른 노트북에서 Claude Code를 새로 열면 이 파일을 먼저 읽게 하세요.
예: "HANDOFF.md 읽고 이어서 작업하자"

## 1. 새 노트북 준비

```bash
git clone https://github.com/jeonguju05-beep/money-bank.git
cd money-bank
git config user.email "307892681+jeonguju05-beep@users.noreply.github.com"   # 공개 저장소라 개인 메일 대신 noreply만 사용
npm i -g vercel@latest
vercel login
vercel link            # 팀 lemonwork, 프로젝트 money-bank 선택
vercel env pull .env.local   # Supabase 키 등 환경 변수(.env.local은 git에 없음)
cd apps/web && npm install && npm run dev   # http://localhost:5173
```

- 백엔드: apps/api (FastAPI, uv 사용). `cd apps/api && uv run ...`
- 이미 받아 둔 노트북이면 `git pull`만 하면 됩니다.

## 2. 프로젝트 개요

- 지출을 "내 은행 금고가 털리는 것"으로 느끼게 하는 가계부 게임
- 실제 3D(react-three-fiber), 1인칭 시점, 모든 캐릭터는 로봇
- 배포: https://money-bank.vercel.app (Vercel 팀 lemonwork, 프로젝트 money-bank)
  - main에 push하면 바로 프로덕션에 배포됩니다.
  - 배포 상태 확인: `vercel ls money-bank`
- DB: Supabase `money-bank-db` (Vercel Marketplace로 연결, 리전 icn1)
  - Auth URL 설정은 Supabase 대시보드에서만 바꿀 수 있습니다.
  - 스키마 변경: `.env.local`의 `POSTGRES_URL_NON_POOLING`으로 SQL 실행
- 기획 문서: prd.md

## 3. 코드 구조 (apps/web/src)

| 파일 | 역할 |
| --- | --- |
| pages/Entrance.tsx | 입구: 금고 문 정문, 로그인 뒤 양옆 정보창(오늘의 금고·공지 / 시계·내 창구) |
| pages/Hall.tsx | 창구 홀: 상단 "현재 위치 · 창구 홀" 문구만, 옆 패널 없음 |
| three/Backdrop3D.tsx | 입구 3D: 흰 유리 은행 건물, 금고 문, 날아다니는 경찰 드론 2대, 입장 카메라 다이브 |
| three/World3D.tsx | 홀 3D: `DIGI` 팔레트 + `DigitalSpace` (밝은 하늘색 디지털 공간) |
| three/Props.tsx | 소품: `CounterDesk`(회로·코드 비 뒷벽), `VaultDoor`, `BlackHole`, `Drone` 등 |
| three/Robot.tsx, android.ts, ledFace.ts | 흰 안드로이드 로봇, 검은 LED 얼굴 표정 |
| components/GlassHud.tsx | 유리 HUD 패널 |
| styles.css | 전체 스타일 (`.warp-flash` = 입장 때 하얀 플래시) |

## 4. 최근 작업 (모두 push·배포 완료)

| 커밋 | 내용 |
| --- | --- |
| c1dd0db | 홀 배경을 밝은 하늘색 디지털로. 금고 안 금괴를 빼고 보라·군청 그라데이션 블랙홀 추가 (문이 열리면 소용돌이가 빨라지고 커짐) |
| 781fec0 | 홀을 디지털 공간으로 (코드 비 기둥, 빛 격자 바닥, 떠 있는 데이터 패널). 창구 뒷벽은 회로 화면. 뱅크맵 삭제, 양옆 정보창은 입구에서 로그인 뒤에만 |
| 086982c | 입구 경비 로봇을 다시 날아다니는 경찰 드론으로 |
| 7e4c1d0 / de2052a | 창구 로봇·경비 로봇 바른 자세 |
| 72fc92d | 은행 외부·내부 컨셉 (유리 은행 건물, 유리 돔 홀, 반원 창구) |

## 5. 사용자가 정한 것 (바꾸지 말 것)

- 입장 장면: 카메라 회전 없이 정면으로 들어가다 하얗게 전환 (블랙홀 첫 버전의 회전·검은 전환은 거절됨)
- 블랙홀의 검은 부분은 보라 + 군청 그라데이션
- 홀 배경은 밝은 하늘색 + 디지털. 창구 뒷벽은 지금의 어두운 디지털 회로 화면 유지
- 금괴 더미 같은 소품은 넣지 않기
- 뱅크맵 없음. 정보창은 입구(로그인 뒤)에서만, 홀 로비에는 없음
- 창구에 01/02/03 번호 없음
- 지출을 "승리"로 표현하지 않기 (탈출 성공 X). 손실·아쉬움으로 ("금고가 털렸어요", −금액, "치킨 N마리 값")
- 고정비(월세·공과금·통신비)는 털기가 아니라 창구 로봇이 무릎 꿇고 "가지마"
- 첫 입장 때 설정한 창구 시작 잔액은 통계에서 수입으로 세지 않음

## 6. 작업 규칙

- 커밋·push는 사용자가 요청할 때만 (push = 바로 프로덕션 배포)
- 커밋 메일은 noreply 주소만, 커밋 끝에 `Co-Authored-By: Claude ...` 한 줄
- 확인: `apps/web`에서 `npx tsc -b --noEmit`, `npm run build`, `npx oxlint src`
- 변경 후 사이트가 예전 그대로면 `Ctrl + Shift + R`

## 7. 남은 작업

- 없음. 다음 요청을 기다리는 중입니다.
