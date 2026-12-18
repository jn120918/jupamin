# 줍파민 앱 (본선 MVP)

Next.js 16 · TypeScript · Tailwind 4 · MapLibre 6 · Supabase. 디자인은 `docs/3_디자인_디자인가이드.md`(예선 덱과 같은 색·글꼴).

## 실행

```bash
pnpm install
pnpm dev            # http://localhost:3000  (MapLibre worker 를 public/vendor 로 복사한 뒤 시작)
pnpm build && pnpm start -p 3100
pnpm test:e2e       # Playwright 모바일(Pixel 7 · iPhone 14) — 서버 자동 실행
pnpm lint
```

- 비밀값은 **프로젝트 루트 `.env.local`** 하나에서 읽는다(`next.config.ts` 의 `loadEnvConfig('..')`). 사진 인식 키 `GEMINI_API_KEY` 는 Windows 사용자 환경변수. 운영 콘솔 암호 `ADMIN_PASSCODE` 도 루트 `.env.local`(Vercel 운영·미리보기에도 같은 값).
- `app/.env.local` 은 `vercel link` 가 만든 `VERCEL_OIDC_TOKEN` 전용(커밋 금지).

## 화면

| 경로 | 누가 | 내용 |
|---|---|---|
| `/tour` | 심사위원 | 3분 둘러보기(제출한 시연 주소): 전광판, 청년, 기업, 구청 순서로 눌러 볼 것과 바로 가기. 정적 화면이라 로그인도 DB 쓰기도 없음 |
| `/` · `/join` | 참여자 | QR 진입 → 익명 로그인 → 화면에는 '내 별명'. 앱 속에서는 1인 크루가 자동으로 생김. 친구 부르기 단추(초대 링크 `?crew=`)는 실증 때 켬(`JoinView.tsx` 의 `INVITE`, 지금은 숨김. `?crew=` 주소로 합류하는 길은 그대로) |
| `/map` | 참여자 | 반딧불 맵: 위험 칸 + 치운 칸(연두) · 퀘스트 · 칸을 누르면 아래에 골목 한 줄(도깨비불, 소굴 서열) → '수배서 펼치기'로 골목 수배서(상인들이 붙인 방: 대장 깨비, 도깨비불, 소굴 서열, 현상금, 봉인 터, 현상금을 건 가게. 소굴 서열은 아직 안 치운 소굴끼리 세서 퀘스트 골목이 1위. 출동 단추는 창 아래에 늘 붙어 있음. 켜진 칸은 정화 도장, 정화 기록(퇴치 수 · 마지막 시각), 그 칸에서 잡힌 깨비, 도깨비불은 다 꺼짐. 점수 규칙은 새로 만들지 않고 있는 규칙과 자료만 보여 줌, DB 함수 `cell_items`) · 왼쪽 아래 순위 알약(내 순위) → 리그 창(내 순위와 바로 위 순위까지 남은 점수, 10등까지), 레이드 중엔 남은 시간 띠 · 레이드 순위. 줍기를 한 번도 안 찍은 사람은 아래 탭 '줍기 촬영'이 빛남 |
| `/capture` | 참여자 | 찍기 = 호리병 던지기('?' 줍깨비 겨누기 · 타이밍 원) → 들썩이는 동안 AI 인식(Gemini) → 부적 봉인(희귀하면 가끔 탈출 → 다시 던지기) · 8비트 소리·진동 → 결과 카드(흑백 줍깨비 · 진화 안내) · 후보 3개 · '버리기 인증 남음' |
| `/dex` | 참여자 | 도감 32칸 · 9계열(세트) · 칸마다 줍깨비(실루엣 → 흑백 → 컬러 → 진화) — 별 = 찾기 어려움(★★★ 는 '?'), 점수 = 계열마다 같음(10P · 유리·담배·음식 20P), 새 칸 +20P · 세트 완성 +50P · 진화 +30P(같은 품목 3번) · 칸을 누르면 도깨비 대장 말풍선·진화까지·내 사진·골목·수거함·브랜드·재질 메모 |
| `/scan` | 참여자 | 수거함 QR 찍기(앱 안): 육각 조준창 · 훑는 빛 → 찾으면 육각이 QR 에 달라붙고 '찾았다!' → `/bin` 으로. 기다리는 흑백 줍깨비 · 입장 QR·다른 QR 경고 · 손전등(되는 기기만) · 카메라를 못 쓰면 사진으로 읽기. 읽기는 기기 QR 기능(BarcodeDetector) 또는 jsQR. 아래 탭 '수거함 QR'(기다리는 줍기 수 빨간 숫자) · 촬영과 QR 찍기 화면 위 모드 전환(줍기 | 수거함 QR) · 줍기 결과 창 'QR 찍기'에서 들어옴 |
| `/bin/[id]?t=` | 참여자 | 수거함 QR 인증(최근 2시간 대기 줍기 한꺼번에) → 수집 완료 · 도깨비 대장 '뚝딱!' 줍깨비 정화(흑백 → 컬러) · 진화 띠 · '새 도감!' · 세트 완성 띠 · 칸 밝힘 · 골목 사진 한 장이 치운 골목 수만큼 한 단계 밝아지고 쓰레기가 줄어듦(0 흑백 → 4 원래 색), 골목 4곳 정화 현황 |
| `/bin/try` | 참여자 | 체험 수거함: QR 카드 없이 기다리는 줍기를 넣음(본선 시연용). 운영자가 보상 시간을 열었거나 레이드 중일 때만 '수거함 QR' 화면에 단추가 보임. 서버가 덜 치운 골목 수거함을 고름 |
| `/wallet` | 참여자 | 골목 쿠폰: 모은 포인트(다음 혜택까지 막대) → 내 쿠폰(번호를 가게에 보여 줌) → 달빛야장 골목 가게(시연용 가상 가게)에서 혜택 골라 받기. 쿠폰으로 바꿔도 리그 점수는 그대로 |
| `/stage/[raid]` · `/stage` | 무대 | 클린 레이드 전광판(1920×1080 기준, 화면에 맞춰 늘고 줆): 남은 시간 · 목표 칸 · 실시간 순위 · 최근 줍기 · 입장 QR · 골목 사진 한 장(정화 N/4 단계) · '정화 완료!' 때 한 단계 올라가는 사진 · 최종 순위와 되살린 골목 |
| `/admin` | 운영자 | 운영 암호 → 레이드 시작(5·10·30분) · 종료 · 현황 · 전광판 열기 |
| `/shop` | 골목 가게 | 상인 화면(운영 암호 뒤): 손님이 보여 준 쿠폰 번호로 사용 처리 · 이번 달 줍파민 손님 · 정산 예정 금액 |
| `/partner` | 기업·구청 | 시연 계정 고르기 → 암호 없이 그 계정 화면이 열림(`?demo=`) |
| `/report/brand` | 기업 | 클린 파트너 리포트: 회수된 자사 브랜드(운영 DB 실기록) · ESG 리포트 · CSV · 인쇄 · AI 브리핑. 위쪽 메뉴로 그 기업의 미션 화면과 오감. 화면의 기업·상표·로고는 모두 시연용 가상(실제 기업과 무관, `src/lib/partners.ts`), 시연 계정 주소는 `?demo=banjjak` 처럼 가상 slug |
| `/report/bounty` | 기업 | 자사 쓰레기 회수 후원: 확인된 회수 · 후원 효과 비교 · 사례금 내역(사례금 예산, 청년에게 간 사례금, 남은 예산. 1개당 청구 없음) |
| `/report/gold` | 기업 | 이웃 기부 미션('금 나와라 뚝딱'): 진행 단계 · 정화 수 · 참여한 사람 · 약속한 기부와 덤 · 미션 달성 증서(예시) |
| `/report/gu` | 구청 | 구청 대시보드: 남은 위험 칸 · 청결기동대 투입 시각과 동선 · 임시 휴지통 후보 · 쿠폰 사용 · AI 브리핑 |
| `/risk` | 발표 | 위험 지수 지도 — 건대맛의거리·뚝섬한강공원, 시간대 슬라이더·밤 재생·구역 전환 |

## 본선 준비 명령

```bash
python -I pipeline/make_qr.py          # 수거함 QR(서명 포함) → bins/ (git 제외)
pnpm print:qr                          # 입장 QR 포스터 + 수거함 QR 카드 4장 → bins/print_a4.pdf
python -I pipeline/db.py reset-play    # 테스트·연습 기록 정리 — 기본은 미리 보기, --apply 로 지움('지우기' 확인)
pnpm demo:video                        # 시연 영상: 운영 주소에서 클린 레이드 한 판 녹화 → video/줍파민_시연_클린레이드.mp4 (약 1분 30초)
pnpm alleys                            # 골목 사진(AI 연출, Gemini 이미지) 쓰레기 단계 다시 만들기 → public/alleys/street-0..4 — 'base' 는 원본 사진부터, 'webp' 는 변환만
pnpm kkaebi                            # 줍깨비 그림(Gemini 이미지) 없는 것만 그리기 → public/kkaebi (투명 webp) — 'pnpm kkaebi <id…>' 골라서 다시, 'evo' 진화만, 'webp' 변환만
pnpm demo:live                         # 시연 한 판을 녹화 없이 화면 창으로 구경(운영 주소 · 운영 DB 에 기록이 남음)
```

## 데이터

- 위험 지수: `python -I pipeline/build_risk.py` → `public/data/risk.geojson`, `risk_meta.json` (원본은 루트 `data/`, git 제외)
- DB: `python -I pipeline/db.py migrate | seed-cells | seed-bins | status | reset-play` (Supabase `jupamin`, 마이그레이션은 루트 `supabase/migrations/`)

## 배포 (Vercel `lck3/jupamin`, GitHub `jn120918/jupamin` 연결)

- **자동 배포**: `main` 에 푸시 → 운영(https://jupamin.vercel.app), 다른 브랜치·PR → 미리보기. 프로젝트 루트 폴더는 `app`, Node 24.
- git 커밋 이메일은 이 저장소에만 `jn120918@gmail.com` — Vercel 계정·GitHub 로그인 연결(jn120918)과 같아야 Hobby 플랜이 배포를 막지 않는다(`TEAM_ACCESS_REQUIRED`).
- 미리보기는 Vercel 로그인 보호. 보호된 미리보기 검사: `E2E_BASE_URL=<미리보기 주소> vercel env run --scope lck3 -- pnpm exec playwright test`
  (OIDC 토큰은 미리보기 주소로 가는 요청에만 붙는다 — `tests/risk.spec.ts`).
- 운영 주소에서는 읽기 전용 시험 3개만 돌린다: `E2E_BASE_URL=https://jupamin.vercel.app pnpm exec playwright test tests/css.spec.ts tests/gu.spec.ts tests/account.spec.ts`.
  흐름·레이드·체험·지갑(flow, raid, trial, wallet) 같은 기록을 남기는 시험과 `scripts/capture-*.ts`, `scripts/record-*.ts` 는 운영 주소에 돌리지 않는다. 로컬과 운영이 같은 운영 Supabase DB 를 써서 시험 기록이 운영 DB 에 쌓인다.
