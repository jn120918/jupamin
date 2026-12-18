# 줍파민 프로젝트

## 한눈에

- **대회**: 2026 서울 야간경제 활성화 해커톤(Dopamine Seoul 24, aifactory 9320), 주제 02 공공 상생. **1인 팀 '으라차차'**(소속 개인).
- **줍파민**: 금·토 밤 건대 골목의 쓰레기를 청년이 게임처럼 줍는 앱이다(사진 AI 인식, 도감, 리그(지금은 개인, 크루는 실증부터), 행사 클린 레이드). 비용은 기업, 행사 주최사, 서울시·자치구가 나누고, 포인트는 같은 골목 가게 쿠폰으로 돌아간다.
- **지금(2026.12.18. 밤, 본선 첫날)**: 본선은 12.18.(금) 15:00~12.19.(토) 13:00, KT&G 상상플래닛(성수), 40팀이다.
  - **최종 제출 12.19. 07:00**: 시연 URL, 발표 PDF, 데모 영상, 코드 저장소. 그 뒤 코드나 배포본을 고치면 실격이라 **07:00 뒤에는 main에 push하지 않는다**(push = 운영 배포).
  - 발표 7분 + Q&A 5분. 시연은 앱을 직접 켠다.
  - 규칙 요약은 `docs/5_대회_대회정보.md` 7-3, 본선 준비물과 할 일은 `docs/5_대회_본선준비물알림장.md`.
- **예선**: 12.7. 기획안(공식 서식 8쪽)을 냈고 12.14. 본선에 붙었다. 낸 기획안은 고치지 않는다. 본선 자료는 그 기획안과 방향만 같으면 된다.

## 기준 문서 (먼저 볼 것)

같은 내용을 문서마다 다르게 적은 일이 많았다. 아래가 기준이다. 위계는 기준(`0_기준`) → 근거(`1_사업`~`4_발표`: 기준에 없는 이유, 조사, 측정만) → 운영(`5_대회`, `6_출처`) → 기록(`docs/지난기록/`, 읽지 않음)이다. 자세한 것은 `docs/README.md` '위계'.
`docs/` 파일 이름은 `번호_성격_이름`이다(0 기준, 1 사업, 2 개발, 3 디자인, 4 발표, 5 대회, 6 출처). 코드 주석 등에 남은 옛 번호(예: `docs/15`)는 `docs/README.md` 맨 아래 대응표로 찾는다.
서로 다르면 기준 문서를 따르고, 내용을 바꿀 때는 기준 문서부터 고친다.

| 무엇 | 기준 문서 |
|---|---|
| 사업(고객, 상품, 가격, 돈의 흐름, 실증, 제도) | `docs/0_기준_사업기획안.md` |
| 개발(앱 기능, 규칙, 화면) | `docs/0_기준_개발기획안.md`(배포된 코드 기준. 문서와 코드가 다른 곳은 9-2) |
| 나중에 할 것(MVP 이후, Q&A 답 재료) | `docs/0_기준_MVP이후계획.md`(여기 있는 것을 '지금 된다'고 말하지 않음) |
| 바깥 사실과 숫자 | `docs/6_출처_출처보관함.md`(아래 '사실·숫자·출처') |
| 대회 규칙과 일정 | `docs/5_대회_대회정보.md`(사용자도 직접 고침) |
| 발표자료 글 | `docs/4_발표_발표자료지침.md` |
| 문서 전체 목록 | `docs/README.md` |

## 지금 진행 중인 일 (12.18. 밤)

- 7분 발표 덱을 다시 만드는 중이다. 흐름과 점검 결과는 `deck/research/기획안_7분.md`, 새로 그린 견본은 `deck/comps/v7_now.html`, `v7_brand.html`(아직 `deck/deck_7min.json`에 넣지 않음, json은 옛 `m_*` 장을 가리킴). 사업성 장은 `docs/0_기준_사업기획안.md`가 정해진 뒤 그린다.
- 미션 기부('금 나와라 뚝딱', `docs/1_사업_금나와라뚝딱기획.md`)는 12.18. 22:06에 운영에 배포됐다(main 05f913e).
- **세션 여럿이 같은 저장소를 동시에 고친다.**
  - 함께 쓰는 파일(`deck/deck_7min.json`, `docs/README.md`, `docs/sources/sources.json`, 이 파일 등)은 고치기 직전에 다시 읽고 정확 치환으로 고친다. 통째로 덮어쓰지 않는다.
  - 다른 세션이 만든 파일은 지우거나 옮기기 전에 사용자에게 묻는다.

## 폴더 지도

| 결과물 | 고치는 곳(기준) | 만드는 법 |
|---|---|---|
| 예선 기획안(제출본, 공식 서식 8쪽, 고치지 않음) | `form/build_form.py` 위쪽 상수. 1쪽 대표 그림은 `deck/comps/f01_rep.html`, 3쪽 앱 화면은 `deck/comps/f02_screens.html` | 그림: `cd form && python -I -X utf8 render_rep.py`. 문서: `python -I -X utf8 build_form.py`(Word로 docx와 PDF를 만들고 `pages=8`이 찍혀야 함). 결과 PDF는 서명이 들어 있어 git에서 뺌. 서명 그림 `form/img/signature.png`(git 밖) |
| 본선 발표자료 | 32장 원본 `deck/deck.json`(지금은 Q&A와 부록 재료), 7분용 `deck/deck_7min.json`(다시 만드는 중). 장면은 `deck/comps/*.html`(한 장에 파일 하나). **장 번호와 파일 이름 번호가 다르다**(예: 32장 덱의 21장 = `s20_kpi.html`). json의 `slides` 순서를 볼 것 | `cd deck && DECK_KIT="C:/Users/cndrl/Desktop/TASK/발표PPT_키트/제안서를 잘써보자/하네스" timeout 590 python -I -X utf8 make.py` → 'All validations PASSED!'. 7분용은 앞에 `DECK_JSON=deck_7min.json`을 붙임. pptx 이름은 json의 `file`. 장 그림 `deck/out/png/sNN.png`은 **두 덱이 같은 `deck/out`을 덮어씀** |
| 발표자료 PDF | (위 pptx) | PowerShell: `& deck\tools\export_pdf.ps1 -src <pptx> -pdf <pdf> -notes <노트 글 파일>`(모두 전체 경로) |
| 앱 | `app/`(Next.js 16, Supabase, Vercel). 화면과 실행법은 `app/README.md` | GitHub main에 push하면 운영 https://jupamin.vercel.app 에 자동 배포 |
| 앱 데이터(위험 지수, 구청 화면 자료 등) | `pipeline/` | `build_risk.py`, `build_gu.py` → `app/public/data/`. `build_shops.py`는 시연 가게 JSON을 찍음(`app/src/lib/shops.ts`에 옮겨 적음). `make_qr.py` → `bins/` 수거함 QR |
| 발표자료와 기획안의 분석 숫자 | `analysis/pilot_evidence.py`, `analysis/deck_data.py`(원자료는 `data/`, 대부분 git 밖) | `deck_data.py`는 `deck/comps/data.js`를 만듦 |
| 바깥 사실 출처 | `docs/sources/sources.json` | `python -I -X utf8 docs/sources/archive.py S번호`, 보관함 `docs/6_출처_출처보관함.md` 다시 만들기는 `--index` |

그 밖의 폴더:

- `supabase/migrations/`: DB 구조. `docs/screens/live/`: 운영 앱 화면 캡처(기획안 3쪽, 발표자료에서 씀).
- git 밖(디스크에만): `bins/` 수거함 QR 인쇄물(서명 포함), `video/` 시연 영상과 멘토용 페이지 `video/멘토_시연.html`, 생성 그림 원본(`video/gourd`, `kkaebi_raw`, `alleys_raw`, `shops_raw`, `sfx_raw`), `deck/out/` 빌드 결과, `.playwright-mcp/` 브라우저 도구 기록(지워도 됨).
- 옛것(사실이나 구성을 가져오지 않음): `deck/지난덱/`(11.24. 옛 예선 발표 파일, 12.18. 첫 7분 덱), `deck/deck_prelim.json`, `deck/research/`(`기획안_7분.md`만 지금 것), `docs/지난기록/`(11.24.~12.4. 문서).

## 작업 규칙

- 사용자에게 하는 답과 보고는 **쉬운 한국어**로 쓴다.
- **기획안, 발표자료, 앱에 같은 내용이 겹쳐 나온다.** 하나를 고치면 나머지 둘에 같은 말이 남아 있는지 찾아서 같이 맞춘다. 한쪽만 고쳐서 어긋난 일이 여러 번 있었다.
- 기획안 문체: '-함/-임'으로 끝나는 문장, 가운뎃점(·)이나 화살표로 낱말을 나열하지 않기 등. 기준은 `form/build_form.py`의 '문체 기준' 주석이다.
- 발표자료 글(제목, 화면 글, 노트) 기준은 `docs/4_발표_발표자료지침.md`: 본문은 개조식 문어체, 구어체는 다섯 자리만, AI 말투 거르기. 검사는 `cd deck && python -I -X utf8 tools/style_check.py`(기본은 32장 `deck.json`, 7분 덱은 `--json deck_7min.json`을 붙임. `make.py` 끝에서도 보고).
- 코드와 HTML은 prettier로 고치지 않는다(손으로 맞춘 정렬). 여러 곳을 고칠 때는 정확 치환 파이썬 스크립트를 쓴다. `--dry`로 먼저 돌려 바꿀 글이 정확히 1번 나오는지 보고, 줄바꿈(CRLF/LF)은 원래대로 둔다.
- 비밀값은 루트 `.env.local`에 있다(운영 암호 `ADMIN_PASSCODE`, Supabase 키 등). 값을 화면이나 기록에 찍지 않는다.
- **운영 DB 조심**: 운영 주소에 흐름 시험(flow, raid, trial, wallet 등)이나 `app/scripts/capture-screens.ts`, `capture-raid.ts`, `record-film.ts`를 돌리면 시험 기록이 운영 DB에 쌓인다. 배포 뒤 확인은 `cd app && E2E_BASE_URL=https://jupamin.vercel.app pnpm exec playwright test tests/css.spec.ts tests/gu.spec.ts tests/account.spec.ts`로 한다. 구청 화면 캡처만 바꿀 때는 `python -I -X utf8 app/scripts/capture-gu.py .`(기록을 남기지 않음).
- PowerPoint에 사용자의 다른 파일이 열려 있을 수 있다. 억지로 닫지 않는다. RPC 오류(0x800706BE)가 나면 잠시 뒤 다시 한다.
- 커밋은 이번에 바꾼 파일만 골라서 한다. 세션을 시작할 때 이미 바뀌어 있던 파일은 사용자가 고치는 중일 수 있으니 묻고 올린다(`docs/5_대회_대회정보.md`는 사용자도 직접 고침).
- aifactory 제출은 카카오 QR 로그인이 필요해 사용자와 같이 한다. 본선 제출물과 방법은 `docs/5_대회_대회정보.md` 7-3.

## 사실·숫자·출처: 세션이 바뀌어도 같은 기준

세션마다 같은 사실을 다르게 적는 일이 있었다(예: 달빛상품권 예산을 9.10. 기사만 보고 '전액 삭감'으로 적었는데, 9.11.에 복원됐다).
그래서 원문을 저장소에 보관하고, 모든 세션이 같은 표를 본다.

1. 발표자료·기획안·앱 문구에 쓰는 **바깥 사실(기사·정책·예산·통계 숫자)은 `docs/6_출처_출처보관함.md` 에 있는 것만 쓴다.**
   그 표의 '상태' 칸이 기준이다. 이전 대화 요약이나 기억과 다르면 보관함을 따른다.
   앱 클린 파트너 화면(`app/src/lib/partners.ts`)의 기업 활동도 보관함에 있다.
   옛 기록(`docs/지난기록/`, `deck/지난덱/`, `deck/research/`(`기획안_7분.md` 빼고), `deck/deck_prelim.json`)은 그때 기록이라 사실이 낡았을 수 있으니 거기서 사실을 가져오지 않는다.
2. 새 사실을 쓰거나 고치기 전에 `docs/sources/sources.json` 에 넣는다(쓴 사실, 쓰는 곳, 원문 문장, 링크, 날짜, 상태).
   그다음 `python -I -X utf8 docs/sources/archive.py S번호` 로 원문 화면(jpg)·인용 확대·본문(txt)을 `docs/sources/files/` 에 남긴다.
   원문이 PDF면 PDF를 그대로 내려받는다. 로그인이 필요하면 사용자에게 말한다.
   원문 누리집이 안 열리면 웹 아카이브 사본 주소를 `mirror` 칸에 넣고 다시 돌린다.
   적어 둔 문장(quotes)이 원문에 실제로 있어야 한다. 보관함의 '인용 확인'이 ✗ 이면 그 사실은 쓰지 않는다.
3. 날짜가 붙은 사실(예산, 정책 발표, 행사 결과, '진행 중')은 기사 하나로 끝내지 않고 **그 뒤 소식까지 찾는다.** 바뀌었으면 상태 칸에 적는다.
4. 사실을 고치면 '쓰는 곳' 칸(발표자료 장 번호, 기획안)에 있는 곳을 모두 같이 고친다. 검증 경위는 `docs/6_출처_숫자출처검증.md` 에 남긴다.
5. 공공데이터 분석 숫자는 `analysis/pilot_evidence.py`·`analysis/deck_data.py` 로 다시 계산해 맞춘다. 원자료 주소는 보관함 아래 표에 있다.
