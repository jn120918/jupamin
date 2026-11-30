# -*- coding: utf-8 -*-
"""공식 예선 기획안 서식(docx)에 줍파민 기획안을 채워 docx·PDF로 만든다.

    python -I form/build_form.py            # docx + PDF(Word) + 쪽수 확인
    python -I form/build_form.py --no-pdf   # docx만

입력: form/서식_원본.docx (대회 공지 261 서식, Google Docs → docx 내보내기)
      form/img/rep_main.png · app_screens.png (대표 이미지 · 실제 작동 화면, form/render_rep.py 로 먼저 렌더)
출력: form/{TEAM}_{SERVICE}_예선기획안.docx / .pdf
내용 근거: docs/04_기획안_줍파민.md, docs/11·12·14·15(구현 기록), analysis/*.py
뼈대: 줍는다 → 쌓인다 → 나눈다 → 돌아온다(2026-11-30, 기능 나열 대신 핵심 고리로)
"""
import copy
import re
import subprocess
import sys
from pathlib import Path

from docx import Document
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor
from docx.table import Table
from docx.text.paragraph import Paragraph

sys.stdout.reconfigure(encoding="utf-8")

# ------------------------------------------------------------------ 설정
TEAM = "으라차차"            # 대회 페이지 등록 팀명과 같아야 함
SERVICE = "줍파민"
LEADER_NAME = "이충기"        # 대표 이름
LEADER_ORG = "개인"          # 소속(학교·직장)
WRITE_DATE = ("2026", "11", "30")

FONT = "맑은 고딕"
NAVY = RGBColor(0x1F, 0x2A, 0x5A)
GRAY = RGBColor(0x66, 0x66, 0x66)
BODY_PT = 9.5   # 표·상자 본문
MARGIN_LR, MARGIN_TB = 1.8, 1.5   # cm (서식 2.54 → 분량 맞춤)
TEXT_W = 21.0 - 2 * MARGIN_LR    # 표 전체 폭(cm)
NOTE_PT = 8
LINE = 1.0     # 표·상자 안 줄 간격(배수)

ROOT = Path(__file__).resolve().parent.parent
FORM = ROOT / "form"
SRC = FORM / "서식_원본.docx"
OUT_DOCX = FORM / f"{TEAM}_{SERVICE}_예선기획안.docx"
OUT_PDF = OUT_DOCX.with_suffix(".pdf")
IMG = FORM / "img"


# ------------------------------------------------------------------ 그림
def crop_images():
    IMG.mkdir(exist_ok=True)
    # 대표 이미지(img/rep_main.png)와 실제 작동 화면(img/app_screens.png)은 form/render_rep.py 가 만든다
    for f in ("rep_main.png", "app_screens.png"):
        if not (IMG / f).exists():
            raise SystemExit(f"{f} 없음 — python -I form/render_rep.py 먼저")


# ------------------------------------------------------------------ 도우미
def set_run_font(run, size=None, bold=None, color=None):
    run.font.name = FONT
    rpr = run._r.get_or_add_rPr()
    rfonts = rpr.find(qn("w:rFonts"))
    if rfonts is None:
        rfonts = OxmlElement("w:rFonts")
        rpr.insert(0, rfonts)
    for a in ("w:ascii", "w:hAnsi", "w:eastAsia", "w:cs"):
        rfonts.set(qn(a), FONT)
    if size is not None:
        run.font.size = Pt(size)
    if bold is not None:
        run.font.bold = bold
    if color is not None:
        run.font.color.rgb = color


TOKEN = re.compile(r"(\*\*.+?\*\*|\[\[.+?\]\])")


def add_rich(par, text, size=BODY_PT, color=None):
    """**굵게**, [[남색 굵게]] 마크업을 런으로 쪼개 넣는다."""
    for piece in TOKEN.split(text):
        if not piece:
            continue
        if piece.startswith("**"):
            r = par.add_run(piece[2:-2]); set_run_font(r, size, True, color)
        elif piece.startswith("[["):
            r = par.add_run(piece[2:-2]); set_run_font(r, size, True, NAVY)
        else:
            r = par.add_run(piece); set_run_font(r, size, None, color)


def para_fmt(par, before=0, after=2, line=1.0, left=None, hanging=None, align=None):
    pf = par.paragraph_format
    pf.space_before = Pt(before)
    pf.space_after = Pt(after)
    pf.line_spacing = line
    if left is not None:
        pf.left_indent = Pt(left)
    if hanging is not None:
        pf.first_line_indent = Pt(-hanging)
    if align is not None:
        par.alignment = align


def write_lines(container_par_factory, items, size=BODY_PT):
    for item in items:
        par = container_par_factory()
        if item.startswith("• "):
            para_fmt(par, after=1, line=LINE, left=9, hanging=9)
            add_rich(par, item, size)
        elif item.startswith("§ "):
            para_fmt(par, before=1, after=0, line=LINE)
            add_rich(par, item[2:], NOTE_PT, GRAY)
        else:
            para_fmt(par, after=1, line=LINE)
            add_rich(par, item, size)


def write_cell(cell, items, size=BODY_PT, align=None, valign=None):
    """셀 안 문단을 모두 지우고 items(문자열 또는 리스트)로 다시 쓴다."""
    if isinstance(items, str):
        items = [items]
    tc = cell._tc
    first = tc.findall(qn("w:p"))
    keep_ppr = copy.deepcopy(first[0].pPr) if first and first[0].pPr is not None else None
    for p in first:
        tc.remove(p)

    def factory():
        p = OxmlElement("w:p")
        if keep_ppr is not None:
            ppr = copy.deepcopy(keep_ppr)
            for tag in ("w:numPr", "w:jc"):
                el = ppr.find(qn(tag))
                if el is not None:
                    ppr.remove(el)
            p.append(ppr)
        tc.append(p)
        par = Paragraph(p, cell)
        if align is not None:
            par.alignment = align
        return par

    write_lines(factory, items, size)
    # 셀 여백 줄이기
    tcpr = tc.get_or_add_tcPr()
    mar = tcpr.find(qn("w:tcMar"))
    if mar is not None:
        for side in mar:
            side.set(qn("w:w"), "30" if side.tag in (qn("w:top"), qn("w:bottom")) else "80")
    if valign:
        va = tcpr.find(qn("w:vAlign"))
        if va is None:
            va = OxmlElement("w:vAlign"); tcpr.append(va)
        va.set(qn("w:val"), valign)


def set_rows(table, n_data, header=1):
    """머리행 header개 + 데이터 n_data행이 되도록 마지막 행을 복제·삭제."""
    while len(table.rows) - header < n_data:
        table._tbl.append(copy.deepcopy(table.rows[-1]._tr))
    while len(table.rows) - header > n_data:
        table._tbl.remove(table.rows[-1]._tr)


def set_col_widths(table, cms, total=None):
    k = (total or TEXT_W) / sum(cms)
    tw = [int(c * k * 567) for c in cms]
    grid = table._tbl.tblGrid
    cols = grid.findall(qn("w:gridCol"))
    for gc, w in zip(cols, tw):
        gc.set(qn("w:w"), str(w))
    chg = grid.find(qn("w:tblGridChange"))
    if chg is not None:
        grid.remove(chg)
    for row in table.rows:
        for tc, w in zip(row._tr.findall(qn("w:tc")), tw):
            tcpr = tc.get_or_add_tcPr()
            tcw = tcpr.find(qn("w:tcW"))
            if tcw is None:
                tcw = OxmlElement("w:tcW"); tcpr.insert(0, tcw)
            tcw.set(qn("w:w"), str(w)); tcw.set(qn("w:type"), "dxa")
    tblw = table._tbl.tblPr.find(qn("w:tblW"))
    if tblw is not None:
        tblw.set(qn("w:w"), str(sum(tw))); tblw.set(qn("w:type"), "dxa")


def fill_table(table, rows, widths=None, sizes=None, first_col_bold=True):
    """rows: [[셀, 셀, ...], ...] 데이터 행 (머리행 제외)."""
    set_rows(table, len(rows))
    for r, data in enumerate(rows, start=1):
        for c, val in enumerate(data):
            v = val
            if c == 0 and first_col_bold and isinstance(v, str) and "**" not in v and "[[" not in v:
                v = f"**{v}**"
            write_cell(table.rows[r].cells[c], v, size=(sizes[c] if sizes else BODY_PT), valign="center" if c == 0 else "top")
    if widths:
        set_col_widths(table, widths)


def tight_margins(cell):
    mar = cell._tc.get_or_add_tcPr().find(qn("w:tcMar"))
    if mar is not None:
        for side in mar:
            side.set(qn("w:w"), "30" if side.tag in (qn("w:top"), qn("w:bottom")) else "80")


def shrink_header(table, size=BODY_PT):
    for cell in table.rows[0].cells:
        tight_margins(cell)
        for p in cell.paragraphs:
            para_fmt(p, before=1, after=1)
            for r in p.runs:
                set_run_font(r, size, True)


def label_cells(table, col=0, size=BODY_PT):
    for row in table.rows[1:]:
        tight_margins(row.cells[col])
        for p in row.cells[col].paragraphs:
            para_fmt(p, before=1, after=1, line=LINE)
            for r in p.runs:
                set_run_font(r, size, True)


def _tblpr_insert(tblpr, el, before_tags):
    """tblPr 자식 순서(스키마) 지키며 넣기: before_tags 중 처음 보이는 요소 앞."""
    for t in before_tags:
        ref = tblpr.find(qn(t))
        if ref is not None:
            ref.addprevious(el); return
    tblpr.append(el)


def nested_table(cell, head, rows, widths, sizes):
    """상자(1칸 표) 안에 작은 표를 넣는다. 머리행 음영은 서식과 같은 e6eaf3."""
    tbl = cell.add_table(rows=len(rows) + 1, cols=len(head))
    tc = cell._tc
    if tc[-1].tag == qn("w:p") and not text_of(tc[-1]).strip():
        tc.remove(tc[-1])                     # python-docx 가 붙이는 빈 문단 제거(뒤에 문단을 이어 씀)
    pr = tbl._tbl.tblPr
    bd = OxmlElement("w:tblBorders")
    for side in ("top", "left", "bottom", "right", "insideH", "insideV"):
        e = OxmlElement(f"w:{side}")
        for k_, v in (("w:val", "single"), ("w:sz", "4"), ("w:space", "0"), ("w:color", "B8BFCC")):
            e.set(qn(k_), v)
        bd.append(e)
    _tblpr_insert(pr, bd, ("w:shd", "w:tblLayout", "w:tblCellMar", "w:tblLook"))
    lay = OxmlElement("w:tblLayout"); lay.set(qn("w:type"), "fixed")
    _tblpr_insert(pr, lay, ("w:tblCellMar", "w:tblLook"))
    mar = OxmlElement("w:tblCellMar")
    for side, v in (("top", 25), ("left", 70), ("bottom", 25), ("right", 70)):
        e = OxmlElement(f"w:{side}"); e.set(qn("w:w"), str(v)); e.set(qn("w:type"), "dxa"); mar.append(e)
    _tblpr_insert(pr, mar, ("w:tblLook",))
    for c, h in enumerate(head):
        cl = tbl.rows[0].cells[c]
        write_cell(cl, f"**{h}**", size=sizes[c], align=1)
        tcpr = cl._tc.get_or_add_tcPr()
        shd = OxmlElement("w:shd"); shd.set(qn("w:val"), "clear"); shd.set(qn("w:color"), "auto"); shd.set(qn("w:fill"), "E6EAF3")
        tcpr.append(shd)
    for r, row in enumerate(rows, start=1):
        for c, v in enumerate(row):
            write_cell(tbl.rows[r].cells[c], v, size=sizes[c], valign="center" if c == 0 else "top")
    set_col_widths(tbl, widths, total=sum(widths))
    return tbl


SIGN_H, SIGN_DX, SIGN_DY = 0.7, -0.25, -0.15   # 서명 높이, '(서명)' 기준 가로·세로 위치(cm)


def float_picture(run, dx_cm, dy_cm):
    """줄 안 그림(wp:inline)을 글자 위에 떠 있는 그림(wp:anchor, 배치 없음)으로 바꾼다.
    위치는 그림이 놓인 글자 자리(character)·줄(line) 기준."""
    inline = run._r.find(".//" + qn("wp:inline"))
    anchor = OxmlElement("wp:anchor")
    for k_, v in (("distT", "0"), ("distB", "0"), ("distL", "0"), ("distR", "0"), ("simplePos", "0"),
                  ("relativeHeight", "251659264"), ("behindDoc", "0"), ("locked", "0"), ("layoutInCell", "1"), ("allowOverlap", "1")):
        anchor.set(k_, v)
    sp = OxmlElement("wp:simplePos"); sp.set("x", "0"); sp.set("y", "0"); anchor.append(sp)
    for tag, rel, val in (("wp:positionH", "character", dx_cm), ("wp:positionV", "line", dy_cm)):
        el = OxmlElement(tag); el.set("relativeFrom", rel)
        off = OxmlElement("wp:posOffset"); off.text = str(int(val * 360000)); el.append(off)
        anchor.append(el)
    anchor.append(inline.find(qn("wp:extent")))
    ee = OxmlElement("wp:effectExtent")
    for a_ in ("l", "t", "r", "b"):
        ee.set(a_, "0")
    anchor.append(ee)
    anchor.append(OxmlElement("wp:wrapNone"))
    for tag in ("wp:docPr", "wp:cNvGraphicFramePr", "a:graphic"):
        el = inline.find(qn(tag))
        if el is not None:
            anchor.append(el)
    inline.getparent().replace(inline, anchor)


def is_blue(par_el):
    runs = [r for r in par_el.iter(qn("w:r")) if "".join(t.text or "" for t in r.iter(qn("w:t"))).strip()]
    if not runs:
        return False
    for r in runs:
        c = r.find(qn("w:rPr") + "/" + qn("w:color"))
        if c is None or c.get(qn("w:val")).upper() != "0000FF":
            return False
    return True


def text_of(el):
    return "".join(t.text or "" for t in el.iter(qn("w:t")))


# ------------------------------------------------------------------ 내용
ONE_LINER = "청년이 밤 골목을 게임처럼 줍고, 기업이 나눈 비용이 골목 가게로 돌아오는 앱"

SUMMARY = [   # 서식 '5줄 이내' — 한 마디에 한 줄
    "• [[① 줍는다]] 청년이 QR 웹앱으로 어두운 칸의 쓰레기를 줍고 찍으면 AI가 품목·브랜드를 알아봄, 축제 뒤엔 레이드",
    "• [[② 쌓인다]] 수거함 QR까지 찍은 기록만 남아, 열린데이터 10종 위험 지수 위에 브랜드 쓰레기 지도로 쌓임",
    "• [[③ 나눈다]] 포장재 기업·행사 주최사·자치구가 리포트·레이드·대시보드로 비용을 나눔(보상 재원 세금 0원)",
    "• [[④ 돌아온다]] 포인트를 같은 골목 가게 쿠폰으로 쓰고 가게는 정산받음 → 깨끗해진 골목에 손님이 다시 옴",
]

REP_CAPTION = "§ 왼쪽: 건대맛의거리 문제(공공데이터 직접 분석) · 오른쪽: 줍파민 한 바퀴(줍는다 → 쌓인다 → 나눈다 → 돌아온다)"

PROBLEM = [
    "• **누가 불편한가** 금·토 밤(21~02시) 건대 화양동에 20~39세 [[2.2만 명]](서울 427개 동 중 5위, 청년 비중 2위), 밤 10시에도 유동인구가 하루 최고치의 72%. 해산 뒤 버려진 컵·캔·꽁초는 다음 날 주민·상인·미화원의 몫",
    "• **쓰레기는 골목에, 휴지통은 정류장에** 건대맛의거리 골목 10개 도로에 밤 술집 128곳·편의점 15곳, 가로휴지통 [[0개]](2022 보도: 모퉁이마다 컵·캔, 꽁초 민원 다발). 서울 휴지통의 54.2%는 정류소, 상가지역은 7.6%뿐",
    "• **한강·축제는 더 큼** 뚝섬한강공원 연 [[589톤]](한강공원 2위), 2026 불꽃축제 이틀 49톤을 1,300명이 밤새 수거. 서울 '청소' 불편신고 연 5.5만 건(4~11월이 한겨울의 2.2배)",
    "• **기존 방식의 한계** ① 과태료·CCTV·신고 포상금은 한 명을 잡는 구조라 해산 군중 앞에서 무력 ② 버리는 사람·치우는 사람·비용 내는 사람(세금·주최사)이 다르고 [[포장재를 만든 기업은 빠져 있음]] ③ 휴지통·인력 배치를 정할 칸 단위 데이터가 없음 ④ 청년 줍깅 수요(원더플 15.5만 명)는 있으나 1회성 행사",
    "§ 출처: 서울 열린데이터광장 생활인구(OA-23016, 2026.10), S-DoT(OA-15964, 2026.11.9~15), 음식점 인허가(OA-23056·23059), 가로휴지통(OA-15069), 한강공원 쓰레기(OA-22371), 불편신고(OA-12051) 직접 분석 / 서울신문(2022.8.23.), 뉴데일리(2026.9.7.)",
]

POLICY = [
    ["질서 있는 밤 · 안심 서울 (주제 02 연계 정책)",
     "밤마다 반복되는 쓰레기를 단속 대신 [[청년 참여·기업 분담]]으로 해결. 해산 시간대 핫스팟을 미리 예측하고, 안전 구역·2인 이상 크루·미성년 22시 이후 제한으로 안전한 야간 활동"],
    ["24시간 활력경제도시 서울 — '청결' 축 (청결기동대, 자치구·상인회 공동 관리)",
     "칸별 위험 지수로 청결기동대 동선·임시 휴지통 위치 추천, 청년 크루와 상인회의 골목 공동 관리. 줍기 기록이 '청결' 성과를 재는 데이터가 됨"],
    ["서울 달빛야장 (건대맛의거리 선정, 2028년 25곳) · 상생협약",
     "첫 시범지가 곧 달빛야장. 포인트를 야장 가게 쿠폰으로 써 골목 소비로 환류, 상인회 자체 점검을 청년 참여로 보완"],
    ["행사폐기물 감량 조례(표준안 2026.3) · 수도권 직매립 금지(2026.1)",
     "주최사 감량계획의 실행·성과 측정 도구(클린 레이드 수거량·잔존 쓰레기 리포트). 거리 쓰레기 분리 회수로 감량 기여"],
    ["손목닥터9988 야간 챌린지 · 1365 자원봉사",
     "앱 인증 기록으로 클린 미션·봉사시간 연동 → 기존 보상·인정 체계 재사용"],
]

TARGET = [
    ["주 이용 대상", [
        "• [[청년 크루]](핵심): 금·토 밤 건대입구를 찾는 20~30대, 건국대·세종대 학생, 러닝크루·동아리",
        "• 건대맛의거리 상인회(쿠폰 사용처) · 광진구 청소행정과·청결기동대 · 후원 브랜드(음료·주류·담배·배달·편의점) · 행사 주최사",
    ]],
    ["적용 장소", [
        "• **시범**: 광진구 건대맛의거리(화양동, 달빛야장 선정지) + 뚝섬한강공원(7호선 한 정거장)",
        "• **행사 모드**: 서울세계불꽃축제(여의도 한강공원) / **확장**: 홍대(서교동, 금·토 밤 청년 생활인구 서울 1위) → 달빛야장 25곳",
    ]],
    ["이용 시간대", [
        "• 평소 모드 금·토 [[21:00~02:00]](밤 10시 유동인구 유지율 72% 근거) / 행사 모드 종료 직후 30분 / 구청·브랜드 리포트는 다음 날 아침",
    ]],
]

SCENARIO = [
    "**21:30 퀘스트** — 크루 '새벽세탁소' 4명이 QR로 바로 접속(설치 없음). 반딧불 맵이 \"동일로22길 쪽이 제일 지저분, 건대입구역 붐빔 → 점수 2배\"를 알려 줌",
    "**22:00 출발** — 건대입구역 파트너 거점에서 집게·장갑·봉투 키트를 받고 2인 이상으로 출발",
    "**① 줍는다** — 쓰레기를 찍으면 AI가 \"맥주 캔 · 알루미늄 · 브랜드 A\"로 알아보고 쓰레기 도깨비 '줍깨비'를 잡음(아직 흑백, 점수 없음)",
    "**② 쌓인다** — 수거함 QR을 찍어야 수집 완료. 줍깨비가 색을 찾고 칸이 반딧불처럼 밝아지며 포인트·크루 순위·칸별 기록이 쌓임",
    "**③ 나눈다 · ④ 돌아온다** — 23:30 포인트로 받은 쿠폰 번호를 달빛야장 가게에 보여 주면 사용 처리(값은 후원 브랜드 예산에서 정산). 다음 날 구청은 청결기동대 동선을, 브랜드는 자사 포장재 리포트를 받음",
]
SCENARIO_RAID = "**행사 모드(클린 레이드)**: 불꽃쇼 종료 10분 전 공지 → 30분간 크루가 구역 칸을 나눠 치우고 무대 전광판에 순위 → 주최사 콘솔은 남은 칸에만 수거팀 투입"
SCREEN_CAPTION = "§ 실제 작동 화면(2026.11.30 개발본, 시험 기록 · 가게 이름은 가상 · 화면 속 사진은 생성형 AI 연출)"

FEATURES = [
    ["① 줍는다: 반딧불 맵·AI 도감",
     "한 변 40m 육각 칸의 시간대별 위험을 색으로 보여 주고, 붐빌 때 치우면 점수 ×1.5·×2(인파 보너스). 사진 한 장으로 품목 32종·재질·브랜드를 알아보고 '줍깨비' 도감에 모음",
     "생활인구, S-DoT, 음식점 인허가, 가로휴지통, 실시간 도시데이터"],
    ["① 줍는다: 클린 레이드(행사 모드)",
     "12시간 인구 예측에서 해산 시각을 찾아 시작 시각 추천 → 30분 타임어택, 칸 차지·전광판 실시간 순위, 주최사는 남은 칸에만 수거팀 투입",
     "실시간 도시데이터, 문화행사 정보, 한강공원 쓰레기"],
    ["② 쌓인다: 진짜로 치운 기록만",
     "촬영 + 수거함 QR 2단계. 점수는 21~03시·레이드 때만, 1인 하룻밤 30개, 위험에 비례한 칸별 몫까지(다 치운 칸은 0점). 같은 사진·생활 쓰레기는 막고 얼굴·번호판은 흐림",
     "칸 위치, 수거함 QR, 위험 지수"],
    ["③ 나눈다: 클린 파트너 리포트·구청 대시보드",
     "기업: 자사 포장재가 언제 어디서 얼마나 회수됐나(참여 기업에만) / 구청: 칸별 수거·잔존, 청결기동대 동선·투입 시각, 임시 휴지통·화장실 안내 후보",
     "줍기 기록, 불편신고, 공중화장실, 실시간 도시데이터"],
    ["④ 돌아온다: 골목 쿠폰·상인 화면",
     "포인트를 같은 골목 가게 쿠폰으로 바꿔 번호로 사용 → 상인 화면에 이번 달 손님·정산 금액, 구청 화면에 '골목으로 돌아간 금액'이 잡힘",
     "줍기 기록, 음식점 인허가(가게 위치)"],
]

DIFF = [
    "• **기존은 한 칸씩만**: Litterati·Pirika(기록 앱), 코카콜라 원더플(단일 브랜드), 서울시 줍깅 서포터즈(분기 1회)",
    "• **줍파민은 한 바퀴를 이음**: ① 공공데이터로 [[밤 핫스팟을 예측]]해 줍고 ② 진짜로 치운 기록만 쌓아 ③ [[브랜드 쓰레기 지도]]로 기업이 정화비를 나누고 ④ 보상이 [[같은 골목 소비]]로 돌아옴",
    "• **개발 방법**: 규칙 기반 위험 지수에서 시작해 칸별 실제 수거량을 정답으로 학습하는 [[데이터 선순환]] — 공공데이터에 없던 '실제 쓰레기 발생' 데이터를 만듦",
]

DATA = [
    ["서울 생활인구(행정동별, 250m 격자 기반)", "서울 열린데이터광장 OA-23016 (서울시·KT)", "파일(일별 CSV) · 2026.10 데이터",
     "금·토 21~02시 20~39세 인구로 시범지 선정, 위험 지수 '사람' 가중치(동 단위 → 칸에 배분)"],
    ["일반·휴게음식점 인허가 정보", "서울 열린데이터광장 OA-23056·23059", "파일 · 2026.11.24 영업 중",
     "좌표·업태로 밤 술집(호프·소주방 등)·편의점 밀도 → 칸별 '가게' 입력, 쿠폰 가게 위치"],
    ["가로휴지통 설치정보", "서울 열린데이터광장 OA-15069", "파일 · 2025.11 설치정보, 2013~2024 연도별",
     "칸별 가장 가까운 휴지통 거리(휴지통 공백), 설치 기준 제안 근거"],
    ["S-DoT 유동인구", "서울 열린데이터광장 OA-15964", "파일 · 2026.11.9~15",
     "10분 단위 실측으로 시간대 가중치 보정(화양동 밤 10시 72%)"],
    ["서울시 실시간 도시데이터", "서울 열린데이터광장 OA-21285", "Open API · 연동 완료(5분마다)",
     "지금 혼잡도 → 인파 보너스 ×1.5·×2, 12시간 예측 → 해산·레이드 추천·청결기동대 투입 시각"],
    ["서울시 문화행사 정보", "서울 열린데이터광장 OA-15486", "Open API · 연동 완료",
     "2.5km 안 오늘 행사 → 레이드 추천 시각 참고"],
    ["11개 한강공원 쓰레기 처리현황", "서울 열린데이터광장 OA-22371", "파일 · 2022~2023 월별",
     "뚝섬 구역 예측값 검증(정답 데이터), 성수기 가중치"],
    ["공중화장실 위치정보", "서울 열린데이터광장 OA-22586", "Open API · 연동 완료",
     "수거 뒤 손 씻는 곳 안내, 위험 칸 7곳 모두 150m 안 → 새로 짓기보다 안내 표지 제안"],
    ["스마트 불편신고 분야별·위치별 현황", "서울 열린데이터광장 OA-12051·12053", "파일 · 2025 연간, 2026.6~7",
     "청소 민원 계절 추이(문제 근거), 구청 대시보드 기준선(급증 구간은 확인 후 사용)"],
    ["상권분석서비스(점포-행정동)", "서울 열린데이터광장 OA-22172", "파일 · 2026.11",
     "행정동 코드·명칭 대조(데이터 결합 키)"],
    ["공개 쓰레기 사진 32장", "위키미디어 공용 (라이선스 확인)", "파일 · 2026.11",
     "AI 인식 평가셋 → 품목 97~100% 맞힘(모델 5종 비교)"],
]
DATA_NOTE = [
    "• **수집**: 파일 데이터는 모두 2026.11.24 서울 열린데이터광장에서 내려받음(표의 날짜는 데이터 기준 기간), Open API 3종은 2026.11.29 앱에 연동",
    "• **데이터 수**: 위험 지수 입력·검증 10종 + 문제 분석·결합 키 2종(OA-12051·22172) = 서울 열린데이터 [[총 12종]]",
    "• **결합 방법**: 모든 데이터를 [[한 변 40m 육각 칸 × 1시간]]으로 모음. 기본값 = 밤 술집×3 + 편의점×2 + 기타 음식점×0.3, 휴지통 300m 밖 ×1.2 → [[v1(완료)]] = 시간대 인구(생활인구·S-DoT) 가중 → v2(실증 후) = 칸별 실제 수거량으로 가중치 학습",
    "• **해상도 보완**: 생활인구는 동 단위라 칸 사이 차이는 음식점·휴지통 좌표가 만들고, 인구는 시간대·동 단위 보정에 씀",
    "• **이용 조건**: 생활인구는 서울시·KT 공동 저작물 — 분석 결과만 서비스에 쓰고 원본은 재판매하지 않음. 모든 화면·결과물에 출처(서울 열린데이터광장) 표기",
]

STACK = [
    ["형태 (웹·앱·챗봇 등)", "모바일 웹앱(설치 없이 QR 접속·카메라) + 운영 웹(행사 콘솔·구청·기업·상인) + 무대 전광판 — 웹 코드 하나로 모든 화면"],
    ["주요 기술 (프론트엔드·백엔드·DB)", "TypeScript · Next.js·Tailwind·three.js / 지도 MapLibre GL + 40m 육각 칸(GeoJSON) / Supabase(PostgreSQL·PostGIS, 익명 로그인, Realtime 레이드 순위, 사진 저장) / 위험 지수는 Python(pandas)으로 미리 계산해 시간대별 파일로 배포 / [[점수·쿠폰은 DB 함수가 한 번에 처리해 동시 요청에도 새지 않음]] / 배포 Vercel(서울)"],
    ["AI·외부 API", "Gemini API 비전(사진 → 품목·재질·브랜드 JSON, 확신이 낮으면 사용자 확인, 과부하 때 예비 모델) — 별도 학습 없이 품목 97~100%, 답까지 약 1.5초 / 얼굴·번호판은 따로 찾아 흐려서 저장 / 수거함 QR은 서명된 인증 링크 / 서울 열린데이터 Open API 3종 / 지도 타일"],
    ["개발 도구 (AI 코딩 도구 포함)", "[[Claude Code(AI 코딩 에이전트)로 1인 풀스택 개발]](설계·코드·테스트) — 예선 기간 데이터 분석 코드와 화면 시안도 AI 도구로 제작 / GitHub · Playwright(모바일 화면 자동 테스트)"],
]

MVP = [
    ["본선에서 반드시 구현", [
        "[[한 바퀴를 심사위원이 5분 안에 직접]]: ① QR 접속·크루 생성 → 빈 캔·컵·꽁초 모형을 찍어 AI 인식·도감(줍는다) ② 수거함 QR → 칸 밝아짐, 미니 레이드 전광판 순위(쌓인다) ③ 방금 기록이 구청·기업 화면에 반영(나눈다) ④ 포인트 → 골목 쿠폰 → 상인 화면 사용 처리(돌아온다)",
    ]],
    ["시간이 남으면 구현", "시연 소품·밤 조명 사진으로 인식 재측정, 숏폼 공유 카드, 상인의 '가게 앞 클린 퀘스트' 요청, 실증 관찰 지점 촬영 도구"],
    ["본선 이후 고도화", "실증 사진으로 한국 포장재 자체 인식 모델 학습(호출 비용 절감), 위험 지수 v2(실제 수거량 학습), 수퍼빈 회수기·1365·손목닥터 연동, 기업·상인별 로그인과 정산, 미성년 시간 제한"],
    ["사전 준비 현황 (선택)", [
        "• **완료(2026.11.30, 11.23 공지로 허용된 사전 개발)**: 네 마디가 모두 이어지는 웹앱을 만들어 운영 중 — 참가자 앱·레이드 콘솔·전광판·구청 대시보드·클린 파트너 리포트·상인 화면, 위험 지수 v1, Open API 3종",
        "• **검증**: 자동 테스트 52건 통과, 30명 동시 촬영 시험에서 인식 모두 성공, 점수·쿠폰 조작 시도 차단 확인",
        "• **1인 개발 리스크 관리**: 12.17 코드 동결, 본선은 시연 안정화와 현장 데이터에 집중",
    ]],
]

BUSINESS_LEAD = "**목표 고객·수익 모델(③ 나눈다)** — 청년·상인은 무료, 돈은 세 곳에서 냄. 계약이 빠른 브랜드·행사로 첫 매출 → 실증 성과로 자치구 조달(B2G)"
BUSINESS_HEAD = ["고객", "상품", "가격 (가정)", "가격 근거 = 고객이 아끼는 비용"]
BUSINESS_ROWS = [
    ["[[브랜드]] (음료·주류·담배·배달·편의점)", "퀘스트 후원 + 클린 파트너 리포트 (브랜드별 수치는 참여사에만 비공개)", "**4주·1구역 3,000만 원**",
     "ESG·생산자책임(EPR) 실적, 청년 접점, 길거리 쓰레기 비용 분담 규제에 대한 선제 대응"],
    ["[[행사 주최사]]", "클린 레이드 운영 + 행사폐기물 감량계획 성과 리포트", "**1회 5,000만 원**",
     "밤샘 수거 1,300명×8시간의 30% = 3,120시간 × 야간 시급 15,480원 ≈ 4,830만 원 절감"],
    ["[[서울시·자치구]] (B2G)", "위험 지수·청결기동대 배치 추천 대시보드", "**연 2,400만 원**",
     "청소 인력 1명 연 인건비(최저임금 기준 2,588만 원)보다 낮음"],
]
BUSINESS_AFTER = [
    "**시장 규모 (가정)** — 첫해 서울 시범 [[약 2.9억 원]](브랜드 4건 1.2억 + 레이드 2회 1.0억 + 자치구 3곳 0.72억) → 서울 전체 [[연 26억 원]](달빛야장 25곳×연 2회 퀘스트 15억 + 25개 구 대시보드 6억 + 대형 야간 행사 10회 5억) → 전국 축제·대학가·해외 야간 축제",
    "**단위 경제(④ 돌아온다)** — 퀘스트 1건 3,000만 원 = 청년 보상 40%(골목 쿠폰·굿즈, 가게로 정산) + 거점·키트·수거 20% + AI·서버·리포트 8% + 보험·안전 5% + 영업·공통 10% + [[이익 17%]]. 보상 재원이 브랜드 예산이라 서울시 세금 0원, 쿠폰은 같은 골목에서 소비",
]

POC = [
    ["한화 (불꽃축제 주최)", "2027 서울세계불꽃축제 클린 레이드 1회", "밤샘 수거 인력·시간 30% 절감, 관람객 참여형 ESG 콘텐츠"],
    ["한국코카콜라 (음료)", "원더플 캠페인과 캔·페트 도감 퀘스트 공동 운영, 건국대·세종대 연계", "단일 회수 캠페인 → 지역·시간대 데이터를 갖춘 상시 회수"],
    ["오비맥주·하이트진로·롯데칠성 (주류·음료)", "건대맛의거리 병·캔 리턴 퀘스트, 보상은 같은 골목 쿠폰", "주력 판매 상권의 청결·평판 관리, 생산자책임 실적"],
    ["KT&G·한국필립모리스 (담배)", "꽁초 퀘스트, 흡연 핫스팟 데이터 공유", "꽁초 투기 감소 실적, 지자체 꽁초 수거함 사업과 연계"],
    ["수퍼빈(회수기)·배민(배달)·GS리테일(편의점)·KT(데이터)", "회수기 버리기 인증 / 뚝섬 배달 용기 반납 퀘스트 / 편의점 리워드 사용처 / 생활인구 예측 고도화", "인증 인프라·사용처 확보, 한강 배달 쓰레기(60~70%) 감축"],
]
POC_NOTE = "§ 후보 기업이며 협업 의사는 아직 확인하지 않음. 본선 이후 실증 제안서로 접촉 예정"

SPREAD = [
    "• **지역 확대**: 2027 상반기 건대·뚝섬 → 하반기 불꽃축제 레이드 → 홍대 → 2028 달빛야장 25곳",
    "• **전국·해외**: 행사폐기물 조례가 퍼지는 지역·대학 축제에 레이드 판매, 해외 야간 축제로 수출",
    "• **창업·투자**: 2027 상반기 창업 → 실증 지표와 브랜드 계약 2건으로 시드 투자, 서울시 시범사업 연계",
]

PILOT = [
    ["운영 장소", "광진구 화양동 [[건대맛의거리]](능동로13·16·19길 등 골목 10개 도로) + [[뚝섬한강공원]] / 2단계 여의도 한강공원(서울세계불꽃축제)"],
    ["운영 기간", "0단계 2026.12~2027.3 기준선 측정·협의 → [[1단계 2027.4~5 중 4주]](금·토 21~02시) → 2단계 2027.9~10 행사 레이드 1회"],
    ["참여 대상·규모", "청년 [[300명]](크루 20팀), 참여 상점 [[20곳]](달빛야장 가게), 후원 기업 1곳 이상 / 레이드 사전 등록 100팀 + 현장 참여"],
    ["협력 기관", "광진구(청소행정과·청결기동대), 건대맛의거리 상인회, 서울시 미래한강본부, 후원 브랜드, 건국대·세종대 동아리, 행사 주최사"],
]

KPI = [
    ["칸 청결도 지수", "고정 관찰 지점 20곳을 금·토 23시·다음 날 07시 촬영 → AI로 쓰레기 개수 집계, 시범 전 기준선과 비교", "30% 개선"],
    ["야간 수거량", "앱 인증 봉투 무게(kg) 합계", "4주 1톤"],
    ["아침 청소 부담", "광진구 미화원·청결기동대 아침 수거 시간·인력 기록", "20% 감소"],
    ["참여·유지", "참여자 수, 4주 재참여율(앱 기록)", "300명 / 40%"],
    ["골목 소비", "쿠폰 사용 건수·금액(상인 화면 기록)", "1,000건"],
    ["행사 효과(2단계)", "밤샘 수거 인력·시간, 종료 2시간 뒤 남은 쓰레기 칸 수", "인력 30% 절감"],
]
KPI_NOTE = "§ 목표치는 가정이며 0단계 기준선 측정 후 확정"

REFORM = [
    ["길거리 쓰레기 생산자 책임 (서울시 자발적 협약 → 자원재활용법)",
     "포장재를 만든 기업은 길거리 쓰레기 정화 비용에서 빠져 있음. 처벌은 해산 시간 군중 앞에서 무력",
     "[[서울형 길거리 쓰레기 생산자 참여제]]: 브랜드별 수거 비중에 맞춰 정화 재원(보상·수거비)을 분담하는 자발적 협약(야간경제 상생특구 시범) → 성과 공개 → 법 개정 건의",
     "뚝섬 연 589톤(OA-22371), 한강 쓰레기 60~70% 배달 용기, EU 일회용플라스틱 지침(2019/904) 제8조, 줍파민 브랜드 쓰레기 지도"],
    ["행사폐기물 감량 조례 (서울시·자치구 표준 조례)",
     "감량계획 수립·평가는 의무화됐지만 관람객 참여 방식·성과 정산 기준이 없음",
     "감량계획에 [[관람객 참여형 클린업]] 인정 + 수거량·잔존 쓰레기 성과에 따른 청소비 정산·인센티브",
     "불꽃축제 이틀 49톤·밤샘 수거 1,300명, 표준 조례안(2026.3)"],
    ["가로휴지통 설치·관리 기준 (자치구)",
     "서울 휴지통 54.2%가 정류소·상가지역 7.6%. 건대 술집 골목 10개 도로 휴지통 0개",
     "밤 술집·편의점 밀도와 위험 지수로 [[설치 위치 결정]], 야간 상권 골목에 임시·스마트 휴지통 우선 배치",
     "OA-15069, OA-23056·23059, 광진구 밤 술집 대비 휴지통 25개 구 중 2번째로 적음"],
    ["야간 줍깅 인정·민간 재원 (1365·손목닥터·달빛야장 지침)",
     "줍깅은 1회성 행사, 달빛상품권 예산 10.57억 원 전액 삭감(2026.9)",
     "앱 인증 기반 1365 봉사시간·손목닥터 '클린 미션' 인정, 브랜드 보상을 [[달빛상품권으로 매칭]]해 세금 없이 골목 소비 지원",
     "러닝순찰대 200명, 원더플 15.5만 명 참여, 건대맛의거리 달빛야장 선정"],
]


REF_NOTE = ("참고 자료: 뉴데일리(2026.9.7., 불꽃축제 49톤·1,300명 수거), 뉴시스(2026.4.16., 한강 배달 용기 60~70%), "
            "서울신문(2026.9.10., 달빛상품권 예산 삭감), 서울시(2026.3, 행사폐기물 감량 표준 조례안), 한국코카콜라 원더플 캠페인, "
            "내 손안에 서울(러닝순찰대), EU 일회용플라스틱 지침 2019/904, 2026 최저임금 고시(시급 10,320원)")

# ------------------------------------------------------------------ 조립
def build():
    assert len(ONE_LINER) <= 50, f"한 줄 소개 {len(ONE_LINER)}자"
    crop_images()
    doc = Document(str(SRC))
    body = doc.element.body
    kids = list(body.iterchildren())          # 원본 서식 기준 인덱스 (inspect 덤프와 같음)
    P = lambda i: Paragraph(kids[i], doc._body)
    T = lambda i: Table(kids[i], doc._body)

    # --- 글꼴 통일 (서식 글꼴 Arial Unicode MS 미설치 → 맑은 고딕)
    for el in doc.element.iter(qn("w:rFonts")):
        for a in ("w:ascii", "w:hAnsi", "w:eastAsia", "w:cs"):
            el.set(qn(a), FONT)
    for el in doc.styles.element.iter(qn("w:rFonts")):
        for a in ("w:ascii", "w:hAnsi", "w:eastAsia", "w:cs"):
            el.set(qn(a), FONT)

    # --- 제목 정리
    t1 = P(1)
    for r in t1.runs[1:]:
        r._r.getparent().remove(r._r)
    t1.runs[0].text = f"예선 기획안 — {SERVICE}"
    for i in (0, 1):
        for r in P(i).runs:
            r.font.size = Pt(18)
        para_fmt(P(i), before=0, after=0, line=1.1)
    para_fmt(P(1), before=0, after=4, line=1.1)

    # --- 머리글 스타일 간격 줄이기
    st = doc.styles
    st["Heading 2"].paragraph_format.space_before = Pt(10)
    st["Heading 2"].paragraph_format.space_after = Pt(3)
    st["Heading 3"].paragraph_format.space_before = Pt(6)
    st["Heading 3"].paragraph_format.space_after = Pt(2)
    for i, k in enumerate(kids):
        if k.tag == qn("w:p") and P(i).style.name in ("Heading 2", "Heading 3"):
            for r in P(i).runs:
                r.font.size = Pt(14 if P(i).style.name == "Heading 2" else 11.5)

    # --- 1. 팀 정보
    team = T(18)
    write_cell(team.rows[1].cells[1], f"**{TEAM}**")
    write_cell(team.rows[2].cells[1], f"**{SERVICE}** (서울의 밤을 줍는 도파민)")
    write_cell(team.rows[3].cells[1], "☐ 01 골목 연결     [[☑ 02 공공 상생]]     ☐ 03 청년라이프&홍보")
    write_cell(team.rows[4].cells[1], "**1** 명 (최대 5인)")
    shrink_header(team); label_cells(team)
    mem = T(20)
    set_rows(mem, 1)
    row = mem.rows[1].cells
    write_cell(row[1], LEADER_NAME, align=1)
    write_cell(row[2], LEADER_ORG, align=1)
    write_cell(row[3], "기획·개발 총괄 (데이터 분석·AI·웹앱·사업 모델)")
    write_cell(row[4], "☑ 가능 (AI 코딩 도구 활용)", align=1)
    shrink_header(mem); label_cells(mem)
    set_col_widths(mem, [1.4, 2.4, 3.6, 6.2, 3.0])

    # --- 2. 아이디어 개요
    write_cell(T(26).rows[0].cells[0], f"[[{ONE_LINER}]]", size=10.5)
    write_cell(T(31).rows[0].cells[0], SUMMARY, size=BODY_PT)
    rep = T(35).rows[0].cells[0]
    write_cell(rep, [""])
    pic_par = rep.paragraphs[0]
    pic_par.alignment = 1
    pic_par.add_run().add_picture(str(IMG / "rep_main.png"), width=Cm(16.0))  # REP: 1쪽에 들어가는 최대 폭

    # --- 3. 문제 정의
    write_cell(T(42).rows[0].cells[0], [x for x in PROBLEM if not x.startswith("§ ")])
    src = OxmlElement("w:p"); kids[42].addnext(src)
    sp = Paragraph(src, doc._body); para_fmt(sp, before=1, after=0)
    add_rich(sp, [x for x in PROBLEM if x.startswith("§ ")][0][2:], NOTE_PT, GRAY)
    pol = T(47)
    fill_table(pol, POLICY, widths=[5.3, 11.2])
    shrink_header(pol)

    # --- 4. 서비스 내용
    tgt = T(51)
    fill_table(tgt, TARGET, widths=[2.6, 13.9])
    shrink_header(tgt)
    for i, text in zip(range(56, 61), SCENARIO):
        par = P(i)
        para_fmt(par, before=0, after=1, line=1.0)
        add_rich(par, text, BODY_PT)
    # 시나리오 뒤에 행사 모드 한 줄 + 화면 시안
    anchor = kids[60]
    raid = OxmlElement("w:p"); anchor.addnext(raid)
    rp = Paragraph(raid, doc._body); para_fmt(rp, before=2, after=2); add_rich(rp, SCENARIO_RAID, BODY_PT)
    img_p = OxmlElement("w:p"); raid.addnext(img_p)
    ip = Paragraph(img_p, doc._body); para_fmt(ip, before=2, after=0); ip.alignment = 1
    ip.add_run().add_picture(str(IMG / "app_screens.png"), width=Cm(16.4))
    cap = OxmlElement("w:p"); img_p.addnext(cap)
    cp = Paragraph(cap, doc._body); para_fmt(cp, before=1, after=2); cp.alignment = 1
    add_rich(cp, SCREEN_CAPTION[2:], NOTE_PT, GRAY)

    feat = T(62)
    fill_table(feat, FEATURES, widths=[3.0, 8.6, 4.9], sizes=[BODY_PT, BODY_PT, 8.5])
    shrink_header(feat)
    write_cell(T(66).rows[0].cells[0], DIFF)

    # --- 5. 데이터
    data = T(72)
    for row in DATA:
        if row[1].startswith("서울 열린데이터광장 "):
            row[1] = ["서울 열린데이터광장", row[1].split(" ", 2)[2]]
    fill_table(data, DATA, widths=[3.6, 3.4, 3.2, 6.3], sizes=[8.5, 8, 8, 8.5])
    shrink_header(data, 9)
    note = OxmlElement("w:p"); kids[72].addnext(note)
    npar = Paragraph(note, doc._body)
    para_fmt(npar, before=3, after=0)
    # 표 아래 메모 3줄
    last = note
    for i, line in enumerate(DATA_NOTE):
        if i == 0:
            par = npar
        else:
            el = OxmlElement("w:p"); last.addnext(el); last = el
            par = Paragraph(el, doc._body)
        para_fmt(par, before=0, after=1, left=9, hanging=9)
        add_rich(par, line, 9)

    # --- 6. 구현 계획
    stack = T(78)
    fill_table(stack, STACK, widths=[3.9, 12.6])
    shrink_header(stack)
    mvp = T(81)
    fill_table(mvp, MVP, widths=[3.3, 13.2])
    shrink_header(mvp)

    # --- 7. 사업화
    biz = T(87).rows[0].cells[0]
    write_cell(biz, [BUSINESS_LEAD])
    nested_table(biz, BUSINESS_HEAD, BUSINESS_ROWS, widths=[3.0, 4.3, 2.6, 6.8], sizes=[9, 9, 9, 9])
    for line in BUSINESS_AFTER:
        p_ = OxmlElement("w:p"); biz._tc.append(p_)
        par = Paragraph(p_, biz)
        para_fmt(par, before=2 if line is BUSINESS_AFTER[0] else 0, after=1, line=LINE)
        add_rich(par, line, BODY_PT)
    poc = T(90)
    fill_table(poc, POC, widths=[4.6, 6.2, 5.7], sizes=[9, 9, 9])
    shrink_header(poc)
    pn = OxmlElement("w:p"); kids[90].addnext(pn)
    pnp = Paragraph(pn, doc._body); para_fmt(pnp, before=1, after=0); add_rich(pnp, POC_NOTE[2:], NOTE_PT, GRAY)
    write_cell(T(93).rows[0].cells[0], SPREAD)

    # --- 8. 시범 운영
    pil = T(98)
    fill_table(pil, PILOT, widths=[2.9, 13.6])
    shrink_header(pil)
    kpi = T(100)
    fill_table(kpi, KPI, widths=[3.2, 10.2, 3.1])
    shrink_header(kpi)
    kn = OxmlElement("w:p"); kids[100].addnext(kn)
    knp = Paragraph(kn, doc._body); para_fmt(knp, before=1, after=0); add_rich(knp, KPI_NOTE[2:], NOTE_PT, GRAY)

    # --- 9. 정책 제안
    ref = T(106)
    fill_table(ref, REFORM, widths=[3.3, 3.9, 5.2, 4.3], sizes=[9, 9, 9, 8.5])
    shrink_header(ref, 9)
    rn = OxmlElement("w:p"); kids[106].addnext(rn)
    rnp = Paragraph(rn, doc._body); para_fmt(rnp, before=2, after=0)
    add_rich(rnp, REF_NOTE, NOTE_PT, GRAY)

    # --- 10. 확인 및 서약
    for i in range(111, 116):
        par = P(i)
        for r in par.runs:
            r.text = r.text.replace("☐", "☑")
        para_fmt(par, before=0, after=1)
    para_fmt(P(109), before=0, after=2)
    sign = T(117)
    y, m, d = WRITE_DATE
    write_cell(sign.rows[0].cells[1], f"{y}년 {m}월 {d}일")
    write_cell(sign.rows[1].cells[1], TEAM)
    sig = IMG / "signature.png"               # form/sign.html 로 그린 서명(있으면 넣음)
    if sig.exists():
        cell = sign.rows[2].cells[1]
        write_cell(cell, f"{LEADER_NAME}                              ", valign="center")
        sp_ = cell.paragraphs[0]
        pic = sp_.add_run()
        pic.add_picture(str(sig), height=Cm(SIGN_H))
        float_picture(pic, dx_cm=SIGN_DX, dy_cm=SIGN_DY)   # '(서명)' 글자 위에 겹쳐 올림
        r_ = sp_.add_run("(서명)"); set_run_font(r_, BODY_PT)
    else:
        write_cell(sign.rows[2].cells[1], f"{LEADER_NAME}                              (서명)")
    label_cells(sign)
    # 10번(서약·서명)은 한 쪽에 모아 둠
    for i in (109, 111, 112, 113, 114, 115):
        P(i).paragraph_format.keep_with_next = True
    for row in sign.rows[:-1]:
        for c in row.cells:
            for par in c.paragraphs:
                par.paragraph_format.keep_with_next = True

    # --- 파란 안내문·안내 표·빈 문단 정리
    drop = set(range(2, 17))                  # 작성 안내 ~ 평가 기준 표·주석
    for i, k in enumerate(kids):
        if k.tag == qn("w:p") and is_blue(k):
            drop.add(i)
    # 표 뒤·머리글 앞의 빈 문단 (표 두 개가 붙는 자리 19, 99와 맨 끝 하나는 남김)
    for i in (27, 32, 36, 43, 48, 52, 67, 73, 79, 82, 88, 94, 101, 107, 110, 116, 119, 120):
        if kids[i].tag == qn("w:p") and not text_of(kids[i]).strip():
            drop.add(i)
    for i in sorted(drop):
        if kids[i].getparent() is not None:
            body.remove(kids[i])
    for i in (19, 99, 118):
        para_fmt(P(i), before=0, after=0, line=0.6)
        for r in P(i).runs:
            r.font.size = Pt(4)

    # 남은 셀 런 중 서식 글꼴 지정 없는 것까지 맑은 고딕
    for r in doc.element.iter(qn("w:r")):
        rpr = r.find(qn("w:rPr"))
        if rpr is None:
            rpr = OxmlElement("w:rPr"); r.insert(0, rpr)
        rf = rpr.find(qn("w:rFonts"))
        if rf is None:
            rf = OxmlElement("w:rFonts"); rpr.insert(0, rf)
        for a in ("w:ascii", "w:hAnsi", "w:eastAsia", "w:cs"):
            rf.set(qn(a), FONT)

    # 쪽 여백: 서식 2.54cm → 2.0cm (A4 유지)
    for s in doc.sections:
        s.left_margin = s.right_margin = Cm(MARGIN_LR)
        s.top_margin = s.bottom_margin = Cm(MARGIN_TB)

    # 표 행 나눔: 1칸 상자는 쪽을 넘겨 나뉘게(머리글 반복 해제), 여러 칸 표는 행이 쪼개지지 않게
    for tbl in doc.tables:
        ncols = len(tbl._tbl.tblGrid.findall(qn("w:gridCol")))
        if ncols == 1:
            set_col_widths(tbl, [1])
        for ri, tr in enumerate(tbl._tbl.findall(qn("w:tr"))):
            trpr = tr.get_or_add_trPr()
            is_sign = tbl._tbl is doc.tables[-1]._tbl
            for tag, val in (("w:tblHeader", "1" if (ncols > 1 and ri == 0 and not is_sign) else "0"),
                             ("w:cantSplit", "1" if ncols > 1 else "0")):
                el = trpr.find(qn(tag))
                if el is None:
                    el = OxmlElement(tag); trpr.append(el)
                el.set(qn("w:val"), val)

    doc.save(str(OUT_DOCX))
    print("saved", OUT_DOCX)


def to_pdf():
    # PDF 뷰어가 결과 파일을 열고 있으면 Word가 덮어쓰지 못하므로, 임시 파일로 내보낸 뒤 내용을 덮어쓴다
    tmp = FORM / "_export_tmp.pdf"
    ps = f"""
$ErrorActionPreference = 'Stop'
$w = New-Object -ComObject Word.Application
$w.Visible = $false
try {{
  $d = $w.Documents.Open('{OUT_DOCX}', $false, $true)
  $d.ExportAsFixedFormat('{tmp}', 17)
  'pages=' + $d.ComputeStatistics(2)
  $d.Close($false)
}} finally {{ $w.Quit() }}
"""
    r = subprocess.run(["powershell", "-NoProfile", "-Command", ps], capture_output=True, text=True, encoding="cp949", errors="replace")
    print(r.stdout.strip(), r.stderr.strip())
    if tmp.exists():
        try:
            OUT_PDF.write_bytes(tmp.read_bytes())
            print("pdf", OUT_PDF)
        except PermissionError:
            print("PDF가 다른 프로그램에서 잠겨 있음 — 뷰어를 닫고 다시 실행. 새 PDF:", tmp)
            return
        tmp.unlink()


if __name__ == "__main__":
    build()
    if "--no-pdf" not in sys.argv:
        to_pdf()
