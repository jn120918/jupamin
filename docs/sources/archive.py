# -*- coding: utf-8 -*-
"""출처 원문 보관. sources.json 목록대로 원문을 열어 files/ 에 남기고 docs/6_출처_출처보관함.md 를 다시 만든다.

    python -I -X utf8 docs/sources/archive.py            # 전부
    python -I -X utf8 docs/sources/archive.py S20 S22    # 몇 개만 다시
    python -I -X utf8 docs/sources/archive.py --index    # 보관 없이 목록 문서만 다시

남기는 것(번호마다):
  files/Sxx.jpg        원문 화면(위에서부터 최대 6,000px). 인용 문장은 노란색으로 칠함
  files/Sxx_quote.jpg  첫 인용 문장 둘레만 확대
  files/Sxx.txt        본문 글자 전체(맨 위에 주소·제목·보관 시각)
  files/Sxx.pdf        원문이 PDF면 그대로 내려받음
archive_log.json 에 인용 문장이 원문에 실제로 있었는지(있음/없음)를 적는다.
"""
import datetime
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
OUT = HERE / "files"
LOG = HERE / "archive_log.json"
INDEX = ROOT / "docs" / "6_출처_출처보관함.md"
M = json.loads((HERE / "sources.json").read_text(encoding="utf-8"))
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
MAX_H = 6000

HILITE = """(q) => {
  const sel = window.getSelection(); sel.removeAllRanges(); window.scrollTo(0, 0);
  document.designMode = 'on';
  let rect = null;
  try {
    if (window.find(q, false, false, true, false, false, false)) {
      const r = sel.getRangeAt(0).getBoundingClientRect();
      rect = {y: r.top + window.scrollY, h: r.height};
      document.execCommand('hiliteColor', false, '#ffe14d');
    }
  } catch (e) {}
  document.designMode = 'off'; sel.removeAllRanges();
  return rect;
}"""


def nows(s):
    return re.sub(r"\s+", "", s)


def archive(ids):
    from playwright.sync_api import sync_playwright
    OUT.mkdir(exist_ok=True)
    log = json.loads(LOG.read_text(encoding="utf-8")) if LOG.exists() else {}
    with sync_playwright() as pw:
        br = pw.chromium.launch(headless=True)
        def newctx(b):
            return b.new_context(viewport={"width": 1280, "height": 900}, user_agent=UA, locale="ko-KR", accept_downloads=True)
        ctx = newctx(br)
        ctx2 = None  # HTTP/2 오류가 나는 곳만 HTTP/1.1 브라우저로 다시 연다
        for s in M["sources"] + M["datasets"]:  # 데이터 누리집(이름·이용 조건)도 같은 방식으로
            sid = s["id"]
            if (ids and sid not in ids) or not s.get("url"):
                continue
            now = datetime.datetime.now().strftime("%Y-%m-%d %H:%M")
            rec = {"url": s["url"], "archived": now}
            page = ctx.new_page()
            resp = None
            try:
                try:
                    resp = page.goto(s["url"], wait_until="domcontentloaded", timeout=45000)
                except Exception as e:
                    # 원문이 안 열리면: HTTP/2 오류는 HTTP/1.1 로 다시, 그래도 막히면 sources.json 의 mirror(웹 아카이브 사본)로
                    err = e
                    if "HTTP2" in str(e):
                        page.close()
                        if ctx2 is None:
                            ctx2 = newctx(pw.chromium.launch(headless=True, args=["--disable-http2"]))
                        page = ctx2.new_page()
                        try:
                            resp = page.goto(s["url"], wait_until="domcontentloaded", timeout=45000)
                            err = None
                        except Exception as e2:
                            err = e2
                    if err is not None:
                        if not s.get("mirror"):
                            raise err
                        rec["via"] = s["mirror"]
                        print(sid, "원문 접속 안 됨 → 사본", s["mirror"])
                        try:
                            resp = page.goto(s["mirror"], wait_until="domcontentloaded", timeout=60000)
                        except Exception as e3:  # 사본 누리집은 스스로 한 번 더 이동하기도 함
                            if "interrupted" not in str(e3):
                                raise
                            page.wait_for_load_state("domcontentloaded", timeout=60000)
                            resp = None
                ct = (resp.headers.get("content-type", "") if resp else "").lower()
                if "pdf" in ct or s["url"].lower().endswith(".pdf"):
                    (OUT / f"{sid}.pdf").write_bytes(resp.body() if resp else ctx.request.get(s["url"]).body())
                    rec.update(kind="pdf", files=[f"{sid}.pdf"])
                    log[sid] = rec
                    print(sid, "pdf")
                    continue
                page.wait_for_timeout(3000)
                for _ in range(8):  # 늦게 뜨는 그림 불러오기
                    page.mouse.wheel(0, 900)
                    page.wait_for_timeout(200)
                page.evaluate("window.scrollTo(0, 0)")
                page.wait_for_timeout(500)
                texts = []
                for f in page.frames:
                    try:
                        texts.append(f.evaluate("document.body ? document.body.innerText : ''"))
                    except Exception:
                        pass
                text = "\n".join(t for t in texts if t)
                found = {}
                for q in s.get("quotes", []):
                    found[q] = nows(q) in nows(text)
                    page.evaluate(HILITE, q)
                title = page.title()
                head = f"주소: {s['url']}\n최종 주소: {page.url}\n제목: {title}\n보관: {now}\n인용 확인: {json.dumps(found, ensure_ascii=False)}\n{'=' * 60}\n"
                (OUT / f"{sid}.txt").write_text(head + text, encoding="utf-8")
                # 전체 화면: 위에서부터 최대 MAX_H. 안쪽 칸만 스크롤되는 페이지(법령 등)는 보이는 화면만
                page.evaluate("window.scrollTo(0, 0)")
                page.wait_for_timeout(1000)
                h = page.evaluate("document.documentElement.scrollHeight")
                if h > 900:
                    page.screenshot(path=str(OUT / f"{sid}.jpg"), type="jpeg", quality=60, full_page=True,
                                    clip={"x": 0, "y": 0, "width": 1280, "height": min(h, MAX_H)})
                else:
                    page.screenshot(path=str(OUT / f"{sid}.jpg"), type="jpeg", quality=60)
                files = [f"{sid}.jpg", f"{sid}.txt"]
                # 인용 확대: 첫 노란 칸을 화면 가운데로 옮겨 찍음
                hit = page.evaluate("""() => {
                  const e = [...document.querySelectorAll('span[style*="255, 225, 77"]')].find(x => x.getBoundingClientRect().height > 0);
                  if (!e) return false; e.scrollIntoView({block: 'center'}); return true;
                }""")
                if hit:
                    page.wait_for_timeout(1000)
                    page.screenshot(path=str(OUT / f"{sid}_quote.jpg"), type="jpeg", quality=75)
                    files.insert(1, f"{sid}_quote.jpg")
                rec.update(kind="web", final_url=page.url, title=title, status=resp.status if resp else None, quotes=found, files=files)
                print(sid, resp.status if resp else "-", "인용", found)
            except Exception as e:
                rec.update(error=str(e)[:300])
                print(sid, "ERROR", str(e)[:120])
            finally:
                page.close()
            log[sid] = rec
            LOG.write_text(json.dumps(log, ensure_ascii=False, indent=1), encoding="utf-8")
        br.close()


def label(f):
    return "인용" if f.endswith("_quote.jpg") else "화면" if f.endswith(".jpg") else "본문" if f.endswith(".txt") else "PDF"


def checked(s, r):
    q = r.get("quotes", {})
    if q:
        return "<br>".join(f"{'✓' if ok else '✗'} {k}" for k, ok in q.items())
    return "PDF" if r.get("kind") == "pdf" else ("보관 실패: " + r["error"][:60] if r.get("error") else ("—" if not s.get("url") else "아직"))


def kept(r):
    fs = " ".join(f"[{label(f)}](sources/files/{f})" for f in r.get("files", []))
    if r.get("via"):
        fs += f"<br>원문 접속 안 됨, [웹 아카이브 사본]({r['via']})에서 보관"
    return fs + (('<br>' + r['archived']) if r.get('archived') else '')


def index():
    log = json.loads(LOG.read_text(encoding="utf-8")) if LOG.exists() else {}
    L = ["# 출처 보관함", "",
         "> 역할: 운영 자료 — 바깥 사실과 숫자의 기준표. 발표자료(`deck/`), 기획안, 앱 문구에 쓰는 바깥 사실은 이 표에 있는 것만 쓰고, '상태' 칸을 따른다.", "",
         "발표자료(`deck/`)와 기획안(`form/build_form.py`), 앱 문구에 쓴 **바깥 사실은 모두 이 표에 있어야 한다.** 세션이 바뀌어도 이 표가 기준이다.",
         "목록 원본은 `docs/sources/sources.json`, 보관 파일은 `docs/sources/files/`, 이 문서는 `python -I -X utf8 docs/sources/archive.py` 가 다시 만든다(손으로 고치지 말 것).", "",
         "- **화면**: 원문 페이지를 위에서부터 찍은 것(인용 문장은 노란색). **인용**: 인용 문장 둘레만 확대. **본문**: 페이지 글자 전체(검색용).",
         "- **인용 확인**: 보관할 때 적어 둔 원문 문장이 페이지에 실제로 있었는지. ✗ 면 원문이 바뀌었거나 막힌 것이니 다시 확인한다.",
         "- **상태**: 기사 이후 바뀐 사실이 있으면 여기에 적는다(예: 달빛상품권 삭감 → 복원). 날짜 붙은 사실은 쓰기 전에 그 뒤 소식까지 찾는다. 자세한 검증 경위는 `docs/6_출처_숫자출처검증.md`.", "",
         "| 번호 | 쓴 사실 | 쓰는 곳 | 상태 | 출처(날짜) | 인용 확인 | 보관 파일 |", "|---|---|---|---|---|---|---|"]
    for s in M["sources"]:
        r = log.get(s["id"], {})
        L.append(f"| {s['id']} | {s['claim']} | {s['used']} | {s['status']} | {(f"[{s['src']} {s['date']}]({s['url']})" if s.get('url') else s['src'] + ' ' + s['date'] + ' (링크 없음)')} | {checked(s, r)} | {kept(r)} |")
    L += ["", "## 서울 열린데이터광장 원자료", "",
          "원자료 파일은 용량 때문에 저장소에 올리지 않는다(`.gitignore` 의 `data/*`). 같은 파일은 아래 주소에서 다시 받는다. 분석 코드는 `analysis/pilot_evidence.py`·`analysis/deck_data.py`.",
          "데이터 누리집 화면도 기사처럼 보관한다. **확인** 칸은 공식 이름과 이용 조건 문장이 누리집에 실제로 있었는지다. 기획안·발표자료의 데이터 이름과 출처 표시는 이 칸을 따른다.", "",
          "| 번호 | 데이터(공식 이름) | 받은 파일 | 쓰는 곳 | 확인 | 보관 파일 |", "|---|---|---|---|---|---|"]
    for d in M["datasets"]:
        r = log.get(d["id"], {})
        url = d.get("url") or f"https://data.seoul.go.kr/dataList/{d['oa']}/S/1/datasetView.do"
        L.append(f"| {d['id']} | [{d['oa']} {d['name']}]({url}) | `{d['file']}` | {d['used']} | {checked(d, r)} | {kept(r)} |")
    INDEX.write_text("\n".join(L) + "\n", encoding="utf-8")
    print("index", INDEX)


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if "--index" not in sys.argv:
        archive(set(args))
    index()
