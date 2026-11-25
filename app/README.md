# 줍파민 앱 (본선 MVP)

Next.js 16 · TypeScript · Tailwind 4 · MapLibre 6 · Supabase. 디자인은 `docs/07_디자인_가이드.md`(예선 덱과 같은 색·글꼴).

## 실행

```bash
pnpm install
pnpm dev            # http://localhost:3000  (MapLibre worker 를 public/vendor 로 복사한 뒤 시작)
pnpm build && pnpm start -p 3100
pnpm test:e2e       # Playwright 모바일(Pixel 7 · iPhone 14) — 서버 자동 실행
pnpm lint
```

- 비밀값은 **프로젝트 루트 `.env.local`** 하나에서 읽는다(`next.config.ts` 의 `loadEnvConfig('..')`). 사진 인식 키 `GEMINI_API_KEY` 는 Windows 사용자 환경변수.
- `app/.env.local` 은 `vercel link` 가 만든 `VERCEL_OIDC_TOKEN` 전용(커밋 금지).

## 화면

| 경로 | 내용 |
|---|---|
| `/` | 임시 첫 화면(2단계에서 QR 진입으로 바뀜) |
| `/risk` | 반딧불 맵 — 건대맛의거리·뚝섬한강공원 40m 육각 칸 위험 지수, 시간대 슬라이더·밤 재생·구역 전환 |

## 데이터

- 위험 지수: `python -I pipeline/build_risk.py` → `public/data/risk.geojson`, `risk_meta.json` (원본은 루트 `data/`, git 제외)
- DB: `python -I pipeline/db.py migrate | seed-cells | status` (Supabase `jupamin`, 마이그레이션은 루트 `supabase/migrations/`)

## 배포 (Vercel `lck3/jupamin`, GitHub `jn120918/jupamin` 연결)

- **자동 배포**: `main` 에 푸시 → 운영(https://jupamin.vercel.app), 다른 브랜치·PR → 미리보기. 프로젝트 루트 폴더는 `app`, Node 24.
- git 커밋 이메일은 이 저장소에만 `jn120918@gmail.com` — Vercel 계정·GitHub 로그인 연결(jn120918)과 같아야 Hobby 플랜이 배포를 막지 않는다(`TEAM_ACCESS_REQUIRED`).
- 미리보기는 Vercel 로그인 보호. 보호된 미리보기 검사: `E2E_BASE_URL=<미리보기 주소> vercel env run --scope lck3 -- pnpm exec playwright test`
  (OIDC 토큰은 미리보기 주소로 가는 요청에만 붙는다 — `tests/risk.spec.ts`). 운영 주소는 공개라 `E2E_BASE_URL=https://jupamin.vercel.app pnpm exec playwright test`.
