# 줍파민 프로젝트

## 한눈에

- **대회**: 2026 서울 야간경제 활성화 해커톤(Dopamine Seoul 24, aifactory 9320), 주제 02 공공 상생. **1인 팀 '으라차차'**(소속 개인).
- **줍파민**: 금·토 밤 건대 골목의 쓰레기를 청년이 게임처럼 줍는 앱이다(사진 AI 인식, 도감, 크루 리그, 행사 클린 레이드). 비용은 기업, 행사 주최사, 구청이 나누고, 포인트는 같은 골목 가게 쿠폰으로 돌아간다.
- **지금 상태(2026.12.7.)**: 예선 기획안 최종본을 냈다(aifactory 제출 5회째, 12.7. 16:42, 마감 12.7. 23:59. 앱 주소 jupamin.vercel.app 링크를 3쪽과 6-2에 넣은 판). 예선 심사는 12.8.~12.11.이다. **12.14. 본선 진출 확정**(공지 268, 본선을 20팀에서 40팀으로 늘림). 본선은 12.18.(금) 15:00~12.19.(토) 13:00, KT&G 상상플래닛(성수), 40팀이다. 본선 규칙은 본선 페이지 https://arena.aifactory.space/sba (요약 `docs/00` 7-3): **최종 제출 12.19. 07:00**(시연 URL, 발표 PDF, 데모 영상, 코드 저장소), 그 뒤 코드나 배포본을 고치면 실격, 발표는 7분 + Q&A 5분. 본선 준비물과 할 일은 `docs/20_본선_준비물_알림장.md`.
- **이어서 볼 곳**: 본선에 붙으면 `docs/06_본선_MVP_준비계획.md` 10장 '본선 준비 점검표'. 최근에 정한 것은 `docs/19_12.3_정리와_내일_할일.md`. 문서 목록은 `docs/README.md`.

## 폴더 지도

| 결과물 | 고치는 곳(기준) | 만드는 법 |
|---|---|---|
| 예선 기획안(제출본, 공식 서식 8쪽) | `form/build_form.py` 위쪽 상수(글, 작성일 `WRITE_DATE`). 1쪽 대표 그림은 `deck/comps/f01_rep.html`, 3쪽 앱 화면은 `deck/comps/f02_screens.html` | 그림: `cd form && python -I -X utf8 render_rep.py`. 문서: `python -I -X utf8 build_form.py`(Word로 docx와 PDF를 만들고 `pages=8`이 찍혀야 함). 결과 `form/으라차차_줍파민_예선기획안.pdf`는 서명이 들어 있어 git에서 뺌. 서명 그림은 `form/sign.html`로 그린 `form/img/signature.png`(git 밖) |
| 본선 발표자료(32장) | `deck/deck.json`(장 순서, 발표 노트), `deck/comps/*.html`(한 장에 파일 하나). **장 번호와 파일 이름 번호가 다르다**(예: 21장 = `s20_kpi.html`). `deck.json`의 `slides` 순서를 볼 것 | `cd deck && DECK_KIT="C:/Users/cndrl/Desktop/TASK/발표PPT_키트/제안서를 잘써보자/하네스" timeout 590 python -I -X utf8 make.py` → 'All validations PASSED!'. 결과 `deck/줍파민_본선발표_으라차차.pptx`, 장 그림 `deck/out/png/sNN.png` |
| 발표자료 PDF | (위 pptx) | PowerShell: `& deck\tools\export_pdf.ps1 -src <pptx> -pdf <pdf> -notes <노트 글 파일>`(모두 전체 경로) |
| 앱 | `app/`(Next.js 16, Supabase, Vercel). 화면과 실행법은 `app/README.md` | GitHub main에 push하면 운영 https://jupamin.vercel.app 에 자동 배포 |
| 앱 데이터(위험 지수, 구청 화면 자료 등) | `pipeline/` | `build_risk.py`, `build_gu.py` → `app/public/data/`. `build_shops.py`는 시연 가게 JSON을 찍음(`app/src/lib/shops.ts`에 옮겨 적음). `make_qr.py` → `bins/` 수거함 QR |
| 발표자료와 기획안의 분석 숫자 | `analysis/pilot_evidence.py`, `analysis/deck_data.py`(원자료는 `data/`, 대부분 git 밖) | `deck_data.py`는 `deck/comps/data.js`를 만듦 |
| 바깥 사실 출처 | `docs/sources/sources.json` | `python -I -X utf8 docs/sources/archive.py S번호`, 보관함 `docs/18` 다시 만들기는 `--index` |

그 밖의 폴더:

- `supabase/migrations/`: DB 구조. `docs/screens/live/`: 운영 앱 화면 캡처(기획안 3쪽, 발표자료에서 씀).
- git 밖(디스크에만): `bins/` 수거함 QR 인쇄물(서명 포함), `video/` 시연 영상, `deck/out/` 빌드 결과와 발표자료 리뷰 페이지(`deck/out/review_20261203/`, 도구는 그 안 `_tools/`), `.playwright-mcp/` 브라우저 도구 기록(지워도 됨).
- 옛것(사실이나 구성을 가져오지 않음): `deck/deck_prelim.json`, `deck/research/`, `deck/줍파민_예선기획안_으라차차.pptx`와 `.pdf`(11.24. 25장 옛 예선 발표 파일, 제출본 아님).

## 작업 규칙

- 사용자에게 하는 답과 보고는 **쉬운 한국어**로 쓴다.
- **기획안, 발표자료, 앱에 같은 내용이 겹쳐 나온다.** 하나를 고치면 나머지 둘에 같은 말이 남아 있는지 찾아서 같이 맞춘다. 한쪽만 고쳐서 어긋난 일이 여러 번 있었다.
- 기획안 문체: '-함/-임'으로 끝나는 문장, 가운뎃점(·)이나 화살표로 낱말을 나열하지 않기 등. 기준은 `form/build_form.py`의 '문체 기준' 주석이다.
- 코드와 HTML은 prettier로 고치지 않는다(손으로 맞춘 정렬). 여러 곳을 고칠 때는 정확 치환 파이썬 스크립트를 쓴다. `--dry`로 먼저 돌려 바꿀 글이 정확히 1번 나오는지 보고, 줄바꿈(CRLF/LF)은 원래대로 둔다.
- 비밀값은 루트 `.env.local`에 있다(운영 암호 `ADMIN_PASSCODE`, Supabase 키 등). 값을 화면이나 기록에 찍지 않는다.
- **운영 DB 조심**: 운영 주소에 흐름 시험(flow 등)이나 `app/scripts/capture-screens.ts`를 돌리면 시험 기록이 운영 DB에 쌓인다. 배포 뒤 확인은 `cd app && E2E_BASE_URL=https://jupamin.vercel.app pnpm exec playwright test tests/css.spec.ts tests/gu.spec.ts tests/account.spec.ts`로 한다. 구청 화면 캡처만 바꿀 때는 `python -I -X utf8 app/scripts/capture-gu.py .`(기록을 남기지 않음).
- PowerPoint에 사용자의 다른 파일이 열려 있을 수 있다. 억지로 닫지 않는다. RPC 오류(0x800706BE)가 나면 잠시 뒤 다시 한다.
- 커밋은 이번에 바꾼 파일만 골라서 한다. 세션을 시작할 때 이미 바뀌어 있던 파일은 사용자가 고치는 중일 수 있으니 묻고 올린다(`docs/00`, `docs/06`은 사용자도 직접 고침).
- 기획안 제출은 aifactory 9320 '제출' 탭에 PDF 1개를 올린다. 카카오 QR 로그인이 필요해 사용자와 같이 한다. 파일을 고치면 마감 전에 다시 내야 평가에 들어간다.

## 사실·숫자·출처: 세션이 바뀌어도 같은 기준

세션마다 같은 사실을 다르게 적는 일이 있었다(예: 달빛상품권 예산을 9.10. 기사만 보고 '전액 삭감'으로 적었는데, 9.11.에 복원됐다).
그래서 원문을 저장소에 보관하고, 모든 세션이 같은 표를 본다.

1. 발표자료·기획안·앱 문구에 쓰는 **바깥 사실(기사·정책·예산·통계 숫자)은 `docs/18_출처_보관함.md` 에 있는 것만 쓴다.**
   그 표의 '상태' 칸이 기준이다. 이전 대화 요약이나 기억과 다르면 보관함을 따른다.
   앱 클린 파트너 화면(`app/src/lib/partners.ts`)의 기업 활동도 보관함에 있다.
   옛 기록(`docs/01`~`05`, `docs/16_기획안_리뷰.md`, `deck/research/`, `deck/deck_prelim.json`)은 그때 기록이라 사실이 낡았을 수 있으니 거기서 사실을 가져오지 않는다.
2. 새 사실을 쓰거나 고치기 전에 `docs/sources/sources.json` 에 넣는다(쓴 사실, 쓰는 곳, 원문 문장, 링크, 날짜, 상태).
   그다음 `python -I -X utf8 docs/sources/archive.py S번호` 로 원문 화면(jpg)·인용 확대·본문(txt)을 `docs/sources/files/` 에 남긴다.
   원문이 PDF면 PDF를 그대로 내려받는다. 로그인이 필요하면 사용자에게 말한다.
   원문 누리집이 안 열리면 웹 아카이브 사본 주소를 `mirror` 칸에 넣고 다시 돌린다.
   적어 둔 문장(quotes)이 원문에 실제로 있어야 한다. 보관함의 '인용 확인'이 ✗ 이면 그 사실은 쓰지 않는다.
3. 날짜가 붙은 사실(예산, 정책 발표, 행사 결과, '진행 중')은 기사 하나로 끝내지 않고 **그 뒤 소식까지 찾는다.** 바뀌었으면 상태 칸에 적는다.
4. 사실을 고치면 '쓰는 곳' 칸(발표자료 장 번호, 기획안)에 있는 곳을 모두 같이 고친다. 검증 경위는 `docs/17_숫자_출처_검증.md` 에 남긴다.
5. 공공데이터 분석 숫자는 `analysis/pilot_evidence.py`·`analysis/deck_data.py` 로 다시 계산해 맞춘다. 원자료 주소는 보관함 아래 표에 있다.
