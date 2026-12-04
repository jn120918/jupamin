# -*- coding: utf-8 -*-
"""공식 예선 기획안 서식(docx)에 줍파민 기획안을 채워 docx·PDF로 만든다.

    python -I form/build_form.py            # docx + PDF(Word) + 쪽수 확인
    python -I form/build_form.py --no-pdf   # docx만

입력: form/서식_원본.docx (대회 공지 261 서식, Google Docs → docx 내보내기)
      form/img/rep_main.png · app_screens.png (대표 이미지 · 실제 작동 화면, form/render_rep.py 로 먼저 렌더)
출력: form/{TEAM}_{SERVICE}_예선기획안.docx / .pdf
내용 근거: docs/04_기획안_줍파민.md, docs/11·12·14·15(구현 기록), analysis/*.py
뼈대: 줍는다 → 쌓인다 → 나눈다 → 돌아온다. 문체 기준은 docs/16_기획안_리뷰.md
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
WRITE_DATE = ("2026", "12", "4")
PAGE_START = {"7. 사업화 및 확산 계획", "7-3. 확산 계획 (5줄 이내)", "9. 정책·제도 개선 제안 (선택)"}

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
# 문체 기준(2026-11-30 리뷰, docs/16): 항목마다 주어·서술어가 있는 문장 '-함/-임', 가운뎃점·화살표·괄호로 낱말을 잇지 않기,
# 처음 나오는 말은 그 자리에서 풀이, 같은 값은 한 가지로(열린데이터 12종 = 계산 5 + 실시간 3 + 분석·검증 4, 활동 시간 21시~새벽 3시)
ONE_LINER = "금·토 밤 건대 골목에 쌓인 쓰레기를 청년이 게임처럼 줍고 기업이 비용을 나누는 앱"   # 누가·언제·어디서·무엇을(50자 이내)

SUMMARY = [   # 서식 '5줄 이내' — 문제, 네 마디, 기대 효과. 한 항목이 한 줄
    "• [[문제]] 금·토 밤 건대 화양동에 청년 2.2만 명이 모이지만 술집 골목에는 휴지통이 없어 다음 날 주민이 치움",
    "• [[줍는다]] 청년이 쓰레기를 찍으면 AI가 품목과 브랜드를 알아보고, 수거함에 넣어야 포인트를 줌",
    "• [[쌓인다]] 서울 열린데이터 12종을 엮어 쓰레기 많을 골목을 예측하고, 어떤 쓰레기가 나왔는지 기록을 쌓음",
    "• [[나눈다, 돌아온다]] 기록으로 기업, 주최사, 구청이 비용을 나누고 포인트는 골목 가게에서 씀(쿠폰은 기업 지원)",
    "• [[기대 효과]] 4주 시범에서 골목 청결도 30% 개선, 아침 청소 20% 감소, 골목 쿠폰 1,000건 사용(목표)",
]

PROBLEM = [   # 서식 '10줄 이내'
    "• **누가 불편한가** 금·토 밤 건대 화양동에는 20~39세가 평균 [[2.2만 명]] 머묾(21~02시, 서울 427개 동 가운데 5위). 이들이 두고 간 컵과 캔, 꽁초는 다음 날 아침 주민과 상인, 미화원이 치움",
    "• **골목에는 휴지통이 없음** 건대맛의거리 일대 10개 도로에 밤 술집이 128곳인데 가로휴지통은 [[0개]]임. 서울 휴지통의 54.2%는 정류소에 있고 상가지역에는 7.6%뿐임",
    "• **한강과 축제는 더 큼** 뚝섬한강공원에서는 2023년 한 해 [[589톤]]이 나옴. 2026 서울세계불꽃축제 이틀 동안 나온 49톤은 한화 임직원 1,200명이 밤늦게까지, 서울시와 용역 100명이 이튿날 아침까지 치움",
    "• **기존 방식의 한계** 과태료와 CCTV는 한 사람을 잡는 방식이라, 행사가 끝나 한꺼번에 흩어지는 사람들에게는 힘을 못 씀. 버리는 사람과 치우는 사람, 돈 내는 사람이 다르고 [[포장재를 만든 기업은 청소비를 나눠 낼 의무가 없음]]. 어느 골목을 먼저 치울지 정할 자료도 없음",
    "§ 출처: 서울 열린데이터광장 생활인구(OA-23016, 2026.10, 출처: 서울특별시·KT, 서울시 통신데이터), 음식점 인허가(OA-23056·23059), 가로휴지통(OA-15069), 한강공원 쓰레기(OA-22371)를 직접 분석함. 불꽃축제는 뉴데일리와 아시아경제(2026.9.7.)",
]

POLICY = [
    ["질서 있는 밤, 안심 서울 (주제 02 연계 정책)",
     "단속 대신 [[청년 참여와 기업 분담]]으로 밤 쓰레기를 줄임. 사람들이 흩어질 시각을 미리 알려 주고, 안전을 위해 2인 이상 함께 다니도록 권함"],
    ["24시간 활력경제도시 서울의 '청결' 축",
     "청결기동대가 언제 어디부터 갈지, 임시 휴지통을 어디 둘지 추천함. 줍기 기록은 '청결' 성과를 재는 자료가 됨"],
    ["서울 달빛야장(건대맛의거리 선정, 2028년 25곳), 상생협약",
     "첫 시범지가 달빛야장임. 청년이 받은 포인트를 야장 가게에서 쓰게 해 골목 매출로 돌려줌"],
    ["행사폐기물 감량 조례(표준안 2026.3), 수도권 직매립 금지(2026.1)",
     "주최사가 감량계획을 실행하고 성과를 재는 도구가 됨. 행사가 끝나면 치운 양과 남은 곳을 리포트로 줌"],
    ["손목닥터9988 야간 챌린지, 1365 자원봉사",
     "앱의 줍기 기록을 야간 챌린지와 봉사시간으로 인정받도록 연계함(본선 이후)"],
]

TARGET = [
    ["주 이용 대상", [
        "• [[청년 크루]](함께 줍는 모임): 금·토 밤 건대입구를 찾는 20~30대와 건국대, 세종대 학생",
        "• 함께 쓰는 곳: 건대맛의거리 상인회(쿠폰 가게), 광진구 청소과, 후원 기업, 행사 주최사",
    ]],
    ["적용 장소", [
        "• **시범**: 광진구 건대맛의거리와 뚝섬한강공원(지하철 한 정거장)",
        "• **행사**: 서울세계불꽃축제(여의도 한강공원). **확장**: 홍대, 이후 달빛야장 25곳",
    ]],
    ["이용 시간대", [
        "• **평소**: 금·토 [[21시~새벽 3시]]. 화양동은 밤 10시에도 유동인구가 하루 최고치의 72%임",
        "• **행사**: 끝난 직후 30분. 구청과 기업은 다음 날 아침에 결과를 봄",
    ]],
]

SCENARIO = [   # 서식 '5단계 이내' — 첫 접점부터 문제 해결까지
    "**접속** — 21:30, 크루 '새벽세탁소' 4명이 건대입구역 거점에서 QR을 찍어 설치 없이 들어오고 집게와 봉투를 받음",
    "**줍는다** — 지도에서 쓰레기가 많은 골목을 찾아가 주운 것을 찍음. AI가 \"맥주 캔, 알루미늄, 브랜드 A\"를 알아보고 쓰레기 도깨비 '줍깨비'가 도감에 잡힘",
    "**쌓인다** — 수거함에 넣고 QR을 찍어야 점수를 받음. 지도에서 그 골목이 반딧불처럼 밝아지고 크루 순위가 오름",
    "**나눈다** — 기록이 구청 화면과 기업 리포트에 바로 올라감. 구청은 다음 청소 순서를 정하고, 기업은 자사 포장재를 치운 비용을 후원함",
    "**돌아온다** — 23:30, 포인트로 받은 쿠폰을 근처 달빛야장 가게에서 씀. 가게는 쿠폰 값을 후원 예산에서 정산받음",
]
SCREEN_CAPTION = "§ 실제로 작동하는 화면(2026.11.30). 시험 기록이며 가게 이름은 가상이고 사진은 생성형 AI로 연출함"

FEATURES = [
    ["줍는다: 반딧불 맵과 도감",
     "쓰레기가 많을 골목을 시간대별로 지도에 보여 줌. 사진을 찍으면 AI가 품목 32종과 재질, 브랜드를 알아보고 도감에 모음. 사람이 붐빌 때 치우면 점수를 1.5배나 2배로 줌",
     "생활인구, S-DoT 유동인구, 음식점 인허가, 가로휴지통, 실시간 도시데이터"],
    ["줍는다: 클린 레이드",
     "행사가 끝난 뒤 30분 동안 크루끼리 구역을 나눠 치우는 게임임. 사람들이 흩어질 시각을 예측해 시작 시각을 추천하고 전광판에 순위를 실시간으로 띄움. 주최사는 남은 곳에만 수거팀을 보냄",
     "실시간 도시데이터, 문화행사 정보"],
    ["쌓인다: 진짜로 치운 기록",
     "촬영과 수거함 QR을 모두 거쳐야 점수를 줌. 점수는 21시~새벽 3시, 레이드와 행사 시간에만, 한 사람이 하룻밤 30개까지 받음. 다 치운 골목에 더 넣으면 0점임. 같은 사진과 집 쓰레기는 막고, 얼굴과 번호판은 흐려서 저장함",
     "수거함 위치, 위험 지수(쓰레기가 쌓일 가능성을 0~1로 나타낸 값)"],
    ["나눈다: 구청 화면, 기업 리포트",
     "구청은 치운 곳과 남은 곳을 보고 청결기동대를 언제 어디로 보낼지, 임시 휴지통을 어디 둘지 정함. 기업은 자사 포장재가 언제 어디서 얼마나 회수됐는지 리포트로 받고, 브랜드 수치는 그 기업에만 보여 줌",
     "줍기 기록, 불편신고, 공중화장실, 실시간 도시데이터"],
    ["돌아온다: 골목 쿠폰",
     "포인트를 같은 골목 가게 쿠폰으로 바꿔 씀. 가게는 쿠폰 번호로 사용 처리하고 이번 달 손님 수와 정산 금액을 봄",
     "줍기 기록, 음식점 인허가"],
]

DIFF = [   # 서식 '5줄 이내'
    "• **기존은 한 부분만 함** Litterati는 기록, 원더플은 한 기업의 회수, 서울시 줍깅 서포터즈는 분기 행사에 그침",
    "• **줍파민은 끝까지 이음** 쓰레기 많을 곳을 예측해 줍고, 그 기록으로 [[기업이 비용을 나누고]], 보상이 [[같은 골목 가게]]로 돌아감",
    "• **개발 방법** 줍기 기록은 공공데이터에 없던 '실제 쓰레기 발생' 자료임. 이것으로 예측을 다시 학습시킴",
]

DATA = [
    ["[내국인] 행정동별 서울 생활인구(250m)", "서울 열린데이터광장 OA-23016 (서울특별시·KT, 서울시 통신데이터)", "파일, 2026.10",
     "금·토 밤 20~39세 인구로 시범지를 고르고, 위험 지수의 시간대 값을 만듦"],
    ["일반·휴게음식점 인허가 정보", "서울 열린데이터광장 OA-23056·23059", "파일, 2026.11.24 영업 중",
     "밤 술집과 편의점 위치로 칸마다 쓰레기가 나올 정도를 계산함. 쿠폰 가게 위치에도 씀"],
    ["가로휴지통 설치정보", "서울 열린데이터광장 OA-15069", "파일, 2025.11",
     "가장 가까운 휴지통까지 거리를 재어 위험 지수에 반영함"],
    ["S-DoT(도시데이터 센서) 유동인구", "서울 열린데이터광장 OA-15964", "파일, 2026.11.9~15",
     "10분 단위 실측으로 시간대 값을 보정함(화양동 밤 10시 72%)"],
    ["서울시 실시간 도시데이터", "서울 열린데이터광장 OA-21285", "Open API, 연동 완료",
     "지금 붐비는 정도로 점수 배수를 정하고, 12시간 예측으로 레이드와 청결기동대 시각을 추천함"],
    ["서울시 문화행사 정보", "서울 열린데이터광장 OA-15486", "Open API, 연동 완료",
     "가까운 오늘 행사를 함께 보여 주어 레이드 시각을 정하게 함"],
    ["공중화장실 위치정보", "서울 열린데이터광장 OA-22586", "Open API, 2026.11.29 받음",
     "주운 뒤 손 씻을 곳을 안내함. 위험한 칸 7곳 모두 150m 안에 있어 안내 표지를 제안함"],
    ["한강공원 11개 센터 쓰레기 처리량", "서울 열린데이터광장 OA-22371", "파일, 2022~2023 월별",
     "뚝섬이 한강공원 2위임을 확인하고(2023년 589톤), 시범 뒤 수거량과 견줄 기준으로 씀"],
    ["스마트 불편신고 분야별·위치별 현황", "서울 열린데이터광장 OA-12051·12053", "파일, 2026.7판(월별)",
     "청소 민원의 계절 변화를 보고 구청 화면 비교 기준으로 씀(위치별은 광진구 값이 튀어 뺌)"],
    ["상권분석서비스(점포-행정동)", "서울 열린데이터광장 OA-22172", "파일, 2026년 2분기",
     "행정동 이름과 코드를 맞춰 자료를 연결함"],
    ["공개 쓰레기 사진 32장", "위키미디어 공용 (라이선스 확인)", "파일, 2026.11",
     "AI 인식 정확도를 잼(모델 5종 비교, 품목 계열 97~100%)"],
]
DATA_NOTE = [
    "• **쓰임** 서울 열린데이터 [[12종]] 가운데 5종(생활인구, S-DoT, 음식점 인허가 2종, 가로휴지통)으로 위험 지수를 계산하고, 3종은 현장 안내에, 4종은 문제 분석과 검증에 씀",
    "• **결합 방법** 모든 자료를 [[한 변 40m 육각 칸과 1시간]] 단위로 모음. 건대 칸의 기본값은 밤 술집에 3, 편의점에 2, 그 밖 음식점에 0.3을 곱해 더하고, 휴지통이 300m보다 멀면 1.2배 함(뚝섬은 매점과 역에 가까울수록 높임). 여기에 시간대별 인구를 곱해 0에서 1 사이 위험 지수로 만듦(앱에 적용함)",
    "• **한계와 보완** 생활인구는 동 단위라 골목별 차이가 안 보임. 골목별 차이는 음식점과 휴지통 위치로 만들고, 시범 운영 뒤에는 실제 수거량을 학습시켜 고침",
    "• **수집과 이용 조건** 파일은 2026.11.24, Open API는 11.29에 받음(실시간 2종 연동). 생활인구는 서울시와 KT가 함께 만든 자료라 분석 결과만 쓰고 '서울특별시·KT, 서울시 통신데이터' 출처를 적음",
]

STACK = [
    ["형태 (웹·앱·챗봇 등)", "설치 없이 QR로 여는 모바일 웹앱, 운영 웹(행사, 구청, 기업, 상인 화면), 무대 전광판. 한 코드로 모두 만듦"],
    ["주요 기술 (프론트엔드·백엔드·DB)", "화면은 Next.js와 TypeScript, 지도는 MapLibre, 저장과 실시간 순위는 Supabase(PostgreSQL), 배포는 Vercel을 씀. 위험 지수는 Python으로 미리 계산해 파일로 올림. 점수와 쿠폰은 데이터베이스 함수에서 한 번에 처리해 [[여러 명이 동시에 눌러도 두 번 지급되지 않음]]"],
    ["AI·외부 API", "Gemini API로 사진 속 품목과 재질, 브랜드를 알아봄. 공개 사진 32장 시험에서 모델 5종이 품목 계열을 97~100% 맞혔고(쓰는 모델 100%), 답은 보통 약 1.5초 걸림. 확신이 낮으면 사용자가 고르고, 얼굴과 번호판은 따로 찾아 흐림. 서울 열린데이터 Open API 3종을 씀(2종은 실시간)"],
    ["개발 도구 (AI 코딩 도구 포함)", "[[Claude Code로 설계부터 시험까지 혼자 개발함]]. 예선의 데이터 분석과 화면 제작에도 AI 도구를 씀. GitHub와 Playwright(화면 자동 시험)를 함께 씀"],
]

MVP = [
    ["본선에서 반드시 구현", [
        "[[심사위원이 5분 안에 한 바퀴를 직접 돌아 봄]]",
        "① QR로 들어와 빈 캔을 찍으면 AI가 알아보고 도감에 담음",
        "② 수거함 QR을 찍으면 골목이 밝아지고 무대 전광판의 순위가 바뀜",
        "③ 방금 주운 것이 구청 화면과 기업 리포트에 올라감",
        "④ 포인트로 쿠폰을 받아 상인 화면에서 사용 처리함",
    ]],
    ["시간이 남으면 구현", "본선장 조명에서 찍은 사진으로 인식 정확도를 다시 재고, 공유 카드와 상인의 '가게 앞 청소 요청'을 추가함"],
    ["본선 이후 고도화", "실증 사진으로 한국 포장재 인식 모델을 학습시키고 위험 지수를 실제 수거량으로 고침. 기업과 상인의 로그인과 정산, 1365와 손목닥터 연계, 미성년자 22시 이후 제한을 넣음"],
    ["사전 준비 현황 (선택)", [
        "• **만든 것**(2026.11.30 기준): 위 ①~④가 모두 이어지는 웹앱, 위험 지수, Open API 3종(실시간 2종)",
        "• **시험한 것**: 자동 시험 52건을 통과함. 30명이 동시에 찍어도 모두 인식했고, 점수와 쿠폰을 직접 조작해 보았으나 모두 막힘",
        "• **위험 관리**: 1인 개발이라 12.17에 코드를 동결하고 본선에서는 시연 안정화에 집중함",
    ]],
]

BUSINESS_LEAD = "**목표 고객과 수익 모델** 청년과 상인은 무료로 쓰고 세 고객이 돈을 냄. 계약이 빠른 기업과 행사에서 먼저 매출을 내고, 실증 성과로 자치구에 납품함"
BUSINESS_HEAD = ["고객", "상품", "가격 (가정)", "가격 근거"]
BUSINESS_ROWS = [
    ["[[기업]] (음료, 주류, 담배, 배달, 편의점)", "퀘스트(기업이 거는 줍기 과제) 후원과 클린 파트너 리포트", "**4주 1구역 3,000만 원**",
     "자사 포장재 회수 기록을 ESG 보고에 쓰고, EU와 독일처럼 생산자가 길거리 청소비를 내는 흐름에 먼저 대비함"],
    ["[[행사 주최사]]", "클린 레이드 운영과 감량 성과 리포트", "**1회 5,000만 원**",
     "수거 인력 1,300명이 8시간씩 일했다고 보고(가정) 30%인 3,120시간을 줄이면 야간 시급 15,480원으로 약 4,830만 원을 아끼고 감량 성과 리포트를 받음"],
    ["[[서울시와 자치구]]", "위험 지수와 청결기동대 배치 추천 화면", "**연 2,400만 원**",
     "청소 인력 1명의 연 인건비(최저임금 기준 2,588만 원)보다 낮음"],
]
BUSINESS_AFTER = [
    "**시장 규모(가정)** 첫해(2027) 서울 매출은 [[약 2.9억 원]]임(기업 4건 1.2억, 레이드 2회 1.0억, 자치구 3곳 0.72억). 서울 전체는 [[연 26억 원]]임(달빛야장 25곳에서 연 2회 퀘스트 15억, 25개 구 화면 6억, 대형 야간 행사 10회 5억)",
    "**시장 근거** 전국 지역축제는 2019년 884개에서 [[2026년 1,266개]]로 늘었고 예산은 6,071억 원임(문체부). 담배 폐기물부담금은 2024년 [[1,017억 원]]인데 정부도 꽁초 수거에 얼마가 쓰이는지 구분하지 못함. 독일은 일회용 플라스틱 제조사가 낸 부담금으로 지자체의 공공장소 청소비를 나눠 주는 기금을 만들었고, 첫 지급 약 [[2억 유로]]가 2027년 초에 나갈 예정임(연방환경청 2026.10.)",
    "**수요 근거** 플라스틱을 모아 보내는 코카콜라 원더플 캠페인에 2020년부터 2025년 7월까지 15.5만 명이 참여했고, 걸으면 포인트를 주는 서울시 손목닥터9988에는 [[303만 명]]이 가입함(2026.10). 서울의 '청소' 불편신고는 2025년 5.5만 건이 넘음",
    "**돈의 쓰임** 퀘스트 1건 3,000만 원은 청년 보상 40%, 거점과 수거 20%, AI와 서버 8%, 보험과 안전 5%, 영업과 공통비 10%, [[이익 17%]]로 나눔. 쿠폰 값은 기업이 퀘스트 예산으로 지원함",
]

POC = [
    ["한화 (불꽃축제 주최)", "2027 서울세계불꽃축제에서 클린 레이드를 1회 엶", "밤샘 수거 인력과 시간을 30% 줄이고 관람객이 참여하는 ESG 활동을 얻음"],
    ["한국코카콜라 (음료)", "원더플 캠페인과 캔, 페트 퀘스트를 함께 운영함", "시즌마다 기간을 정해 하던 회수 캠페인이 지역과 시간대 자료가 쌓이는 상시 회수로 바뀜"],
    ["오비맥주, 하이트진로, 롯데칠성 (주류, 음료)", "건대맛의거리에서 병과 캔 퀘스트를 열고 골목 쿠폰으로 보상함", "주로 팔리는 상권을 깨끗이 하고 자사 포장재 회수 기록을 얻음"],
    ["KT&G, 한국필립모리스 (담배)", "꽁초 퀘스트를 열고 꽁초가 많은 곳의 자료를 나눔", "꽁초 투기를 줄인 실적을 얻고 지자체 꽁초 수거함 사업과 이음"],
    ["수퍼빈(회수기), 배민(배달), GS리테일(편의점), KT(데이터)", "회수기로 버리기를 인증하고 뚝섬 배달 용기 반납 퀘스트를 엶. 편의점에서 쿠폰을 쓰고 생활인구 예측을 함께 함", "인증 기기와 쿠폰 사용처를 얻고 한강 배달 쓰레기를 줄임"],
]
POC_NOTE = "§ 후보 기업이며 협업 의사는 아직 확인하지 않음. 본선 뒤 실증 제안서로 접촉할 예정임"

SPREAD = [   # 서식 '5줄 이내'
    "• **지역** 2027년 상반기 건대와 뚝섬, 하반기 불꽃축제와 홍대를 거쳐 2028년 달빛야장 25곳으로 넓힘",
    "• **전국과 해외** 행사폐기물 조례를 도입하는 지역 축제와 대학 축제에 레이드를 팔고, 해외 야간 축제로 넓힘",
    "• **창업과 투자** 2027년 상반기에 창업하고, 시범 성과와 기업 계약 2건을 갖춘 뒤 초기 투자를 받음",
    "• **투자 가능성** 같은 자원순환 분야의 수퍼빈(회수 로봇)은 누적 610억 원을 투자받음. 줍파민은 기기 없이 시작함",
]

PILOT = [
    ["운영 장소", "광진구 화양동 [[건대맛의거리]] 일대 10개 도로와 [[뚝섬한강공원]]. 2단계는 여의도 한강공원(서울세계불꽃축제). 수거함은 건대는 상인회가, 뚝섬은 미래한강본부가 정한 자리에 두고 실증 기간에는 줍파민 운영사가 비움"],
    ["운영 기간", "준비 2026.12~2027.3(기준값 측정과 협의), [[1단계 2027.4~5 중 4주]](금·토 21시~새벽 3시), 2단계 2027.9~10(행사 레이드 1회)"],
    ["참여 대상·규모", "청년 [[300명]](크루 20팀), 참여 상점 [[20곳]], 후원 기업 1곳 이상. 2단계 레이드는 100팀을 미리 모집하고 현장 참여도 받음"],
    ["협력 기관", "광진구 청소과, 건대맛의거리 상인회, 서울시 미래한강본부, 후원 기업, 건국대와 세종대 동아리, 행사 주최사"],
]

KPI = [
    ["골목 청결도", "고정 관찰 지점 20곳을 금·토 23시와 다음 날 07시에 찍고, AI로 쓰레기 개수를 세어 시범 전과 비교함", "30% 개선"],
    ["야간 수거량", "운영사가 수거함을 비울 때 무게를 잼", "4주 1톤"],
    ["아침 청소 부담", "광진구 미화원의 아침 수거 시간과 인력을 기록함", "20% 감소"],
    ["참여와 유지", "앱 기록으로 참여자 수와 4주 재참여율을 셈", "300명, 40%"],
    ["골목 소비", "상인 화면에 남은 쿠폰 사용 건수와 금액을 셈", "1,000건"],
    ["행사 효과(2단계)", "밤샘 수거 인력과 시간, 행사 2시간 뒤 쓰레기가 남은 칸 수를 잼", "인력 30% 절감"],
]
KPI_NOTE = "§ 목표치는 가정이며 준비 기간에 기준값을 잰 뒤 확정함"

REFORM = [
    ["길거리 쓰레기 생산자 책임 (서울시 자발적 협약, 자원재활용법)",
     "포장재를 만든 기업에는 길거리 쓰레기 청소비를 나눠 낼 의무가 없음. 담배 폐기물부담금은 특별회계에 섞여 꽁초 수거에 쓰인 몫을 알 수 없음",
     "[[서울형 길거리 쓰레기 생산자 참여제]]: 브랜드별 수거 비중에 맞춰 청소비를 나누는 자발적 협약을 먼저 맺고, 성과를 공개한 뒤 법 개정을 건의함",
     "뚝섬 589톤(2023, OA-22371), 담배 폐기물부담금 1,017억 원(2024), EU 지침 2019/904 제8조, 독일 기금 첫 지급 약 2억 유로(2027년 초 예정)"],
    ["행사폐기물 감량 조례 (서울시 조례와 자치구 표준 조례)",
     "민간 행사는 감량계획이 권고에 그치고, 관람객이 치운 몫을 인정하는 기준도 없음",
     "감량계획에 [[관람객 참여형 청소]]를 인정하고 민간 대형 행사로 넓혀, 치운 양과 남은 쓰레기에 따라 청소비를 정산함",
     "불꽃축제 이틀 49톤, 수거 인력 1,300명, 조례(2024.9)와 표준안(2026.3)"],
    ["가로휴지통 설치와 관리 기준 (자치구)",
     "서울 휴지통의 54.2%가 정류소에 있고 건대 술집 골목 10개 도로에는 하나도 없음",
     "밤 술집과 편의점 수, 위험 지수로 [[설치 위치를 정하고]] 야간 상권 골목에 임시 휴지통을 먼저 둠",
     "OA-15069, OA-23056·23059. 광진구는 밤 술집에 견준 휴지통 설치 지점이 25개 구 중 두 번째로 적음"],
    ["야간 줍기 인정과 민간 재원 (1365, 손목닥터, 달빛야장 지침)",
     "줍기는 일회성 행사에 머물고, 달빛상품권(100억 원)은 시의회에서 실효성 지적을 받았다가 복원됨",
     "앱 인증을 1365 봉사시간으로 인정하고, 기업 보상을 달빛상품권 가맹점에서 쓰게 해 [[공공 할인에 민간 재원을 더함]](쓴 곳 기록)",
     "손목닥터 303만 명, 원더플 15.5만 명, 건대맛의거리 달빛야장 선정"],
]


REF_NOTE = ("참고 자료: 뉴데일리와 아시아경제(2026.9.7. 불꽃축제 수거), 뉴데일리(9.14. 달빛야장 선정), 서울신문(9.10. 시의회 실효성 지적, 9.11. 복원), 파이낸셜뉴스(10.7. 상생협약), "
            "내 손안에 서울(8.24. 야간경제 계획, 10.19. 달빛상품권, 10월 밤 산책 챌린지), 서울시(3.24. 행사폐기물 표준 조례안, 직매립 금지), 줍깅 서포터즈 모집 공고(2026.2.), "
            "경향신문(11.10. 문체부 지역축제), 더퍼블릭(10.20. 담배 폐기물부담금), 딜사이트(11.13. 수퍼빈), 아시아투데이(11.1. 손목닥터9988), 한국코카콜라(2025.7.1. 원더플), "
            "독일 연방환경청(10.2. 플라스틱 기금), 2026 최저임금 고시(시급 10,320원), 근로기준법 제56조(야간 근로 가산)")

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
    write_cell(row[3], "기획과 개발 총괄 (데이터 분석, AI, 웹앱, 사업 모델)")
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
    pic_par.add_run().add_picture(str(IMG / "rep_main.png"), width=Cm(14.2))  # REP: 1쪽에 들어가는 최대 폭(요약 5줄 기준)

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
    # 시나리오 뒤에 실제 화면(행사 모드는 4-3 '클린 레이드' 칸에 — 5단계 이내)
    img_p = OxmlElement("w:p"); kids[60].addnext(img_p)
    ip = Paragraph(img_p, doc._body); para_fmt(ip, before=2, after=0); ip.alignment = 1
    ip.add_run().add_picture(str(IMG / "app_screens.png"), width=Cm(15.2))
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

    # --- 표가 쪽 끝에서 끊기지 않게: 7장과 9장은 새 쪽에서 시작(8쪽 안에서)
    for i, k in enumerate(kids):
        if k.tag == qn("w:p") and text_of(k).strip() in PAGE_START:
            P(i).paragraph_format.page_break_before = True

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
