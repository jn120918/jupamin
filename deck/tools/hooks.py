"""새 기법 훅(25 · 26 · 27 공통) — 장면 HTML의 표지 속성을 PowerPoint 기능으로 바꿔 넣는다. 모두 편집 가능한 채로.

  data-warp="textArchUp:160"   길 따라 휘는 글자(T1) — 그 상자 안 글자를 상자 크기의 호를 따라 휘게(bodyPr prstTxWarp).
                               종류: textArchUp · textArchDown · textCircle · textWave1 … , 숫자 = 호 각도(도, 생략 가능)
                               미리보기(_kp.png)는 kit.js 가 SVG 로 휜 모양을 그려 주고, 도형 뽑기 직전에 지운다.
  data-link="s08_wall"         클릭 목차(P4) — 상자 안 도형 · 글자를 누르면 그 장면이 있는 장으로(장면 이름 또는 장 번호).
  data-emboss="softRound:6:3"  엠보싱(X3) — 상자와 같은 크기의 도형에 입체 베벨(프리셋:폭px:높이px) + 3점 조명.
  data-stroke="11131D:6:3"     예능 자막(29) — 글자 뒤에 같은 글자를 한 벌 더 깔고 두꺼운 윤곽선(색:윤곽 px:아래 그림자 px)을 준다.
                               앞 글자는 그대로라 두 벌 모두 편집 가능. 미리보기는 kit.js 가 -webkit-text-stroke 로 흉내 내고 도형 뽑기 직전에 지운다.
  data-chart="sales8w"         네이티브 차트(P1) — 그 자리에 숫자를 고칠 수 있는 PowerPoint 차트(comps/charts.json 의 설정).
                               자리 상자는 data-nskip 을 같이 달아 도형으로 뽑히지 않게(미리보기용 SVG 는 그려 두어도 됨).

extract 단계: native.py 가 미리보기를 찍은 뒤 HOOKS_JS 를 돌려 data["hooks"] 에 자리(px)를 적는다.
inject 단계: native.py 가 장면을 그린 뒤 apply() 가 같은 자리의 도형을 찾아 XML 을 고친다(그룹 좌표 = 장 좌표).
"""
import json
from pathlib import Path

from lxml import etree

A = "http://schemas.openxmlformats.org/drawingml/2006/main"
P = "http://schemas.openxmlformats.org/presentationml/2006/main"
EMU_CM = 360000

HOOKS_JS = r"""() => {
  const out = [];
  for (const el of document.querySelectorAll('[data-warp],[data-link],[data-emboss],[data-chart],[data-stroke]')) {
    const r = el.getBoundingClientRect();
    for (const k of ['warp', 'link', 'emboss', 'chart', 'stroke']) {
      const v = el.getAttribute('data-' + k);
      if (v === null) continue;
      out.push({k, v, x: r.left, y: r.top, w: r.width, h: r.height, t: (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60)});
    }
  }
  document.querySelectorAll('.warp-prev').forEach(e => e.remove());          // 휜 글자 미리보기(그림)는 지우고
  document.querySelectorAll('[data-wp-op]').forEach(e => { e.style.opacity = ''; e.removeAttribute('data-wp-op'); });  // 평평한 글자를 되살린다
  document.querySelectorAll('[data-stroke]').forEach(e => { e.style.webkitTextStroke = '0px'; e.style.textShadow = 'none';
    e.querySelectorAll('*').forEach(c => { c.style.webkitTextStroke = '0px'; c.style.textShadow = 'none'; }); });   // 자막 미리보기 윤곽 지우기
  return out;
}"""


def _leaves(shapes):
    for s in shapes:
        if s.shape_type == 6:          # 그룹
            yield from _leaves(s.shapes)
        else:
            yield s


def _box(s):
    return s.left or 0, s.top or 0, s.width or 0, s.height or 0


def _inside(b, r, tol):
    x, y, w, h = b
    return x >= r[0] - tol and y >= r[1] - tol and x + w <= r[0] + r[2] + tol and y + h <= r[1] + r[3] + tol


def _center_in(b, r):
    cx, cy = b[0] + b[2] / 2, b[1] + b[3] / 2
    return r[0] <= cx <= r[0] + r[2] and r[1] <= cy <= r[1] + r[3]


def _sppr_insert(sppr, el, after=("xfrm", "custGeom", "prstGeom", "noFill", "solidFill", "gradFill", "blipFill", "pattFill", "grpFill", "ln",
                                  "effectLst", "effectDag", "scene3d")):
    idx = 0
    for i, ch in enumerate(sppr):
        if etree.QName(ch).localname in after:
            idx = i + 1
    sppr.insert(idx, el)


def _warp(shape, val, r):
    prst, _, ang = val.partition(":")
    body = shape._element.find(f".//{{{A}}}bodyPr")
    if body is None:
        return False
    for old in body.findall(f"{{{A}}}prstTxWarp"):
        body.remove(old)
    w = etree.Element(f"{{{A}}}prstTxWarp", {"prst": prst or "textArchUp"})
    av = etree.SubElement(w, f"{{{A}}}avLst")
    if ang:
        etree.SubElement(av, f"{{{A}}}gd", {"name": "adj", "fmla": f"val {int(float(ang) * 60000)}"})
    body.insert(0, w)
    body.set("wrap", "none")
    body.set("anchor", "t" if "Up" in prst or prst == "textCircle" else "b")
    for k in ("lIns", "tIns", "rIns", "bIns"):
        body.set(k, "0")
    for auto in ("normAutofit", "spAutoFit"):
        for el in body.findall(f"{{{A}}}{auto}"):
            body.remove(el)
    shape.left, shape.top, shape.width, shape.height = (int(v) for v in r)
    for p in shape._element.findall(f".//{{{A}}}p"):     # 호의 가운데에 오도록 가운데 정렬
        ppr = p.find(f"{{{A}}}pPr")
        if ppr is None:
            ppr = etree.SubElement(p, f"{{{A}}}pPr")
            p.insert(0, ppr)
        ppr.set("algn", "ctr")
    return True


def _emboss(shape, val):
    prst, _, rest = val.partition(":")
    wpx, _, hpx = rest.partition(":")
    sppr = shape._element.find(f"{{{P}}}spPr")
    if sppr is None:
        return False
    for tag in ("scene3d", "sp3d"):
        for old in sppr.findall(f"{{{A}}}{tag}"):
            sppr.remove(old)
    sc = etree.Element(f"{{{A}}}scene3d")
    etree.SubElement(sc, f"{{{A}}}camera", {"prst": "orthographicFront"})
    etree.SubElement(sc, f"{{{A}}}lightRig", {"rig": "threePt", "dir": "t"})
    _sppr_insert(sppr, sc)
    sp = etree.Element(f"{{{A}}}sp3d", {"prstMaterial": "warmMatte"})
    etree.SubElement(sp, f"{{{A}}}bevelT", {"w": str(int(float(wpx or 6) * 12700)), "h": str(int(float(hpx or 3) * 12700)), "prst": prst or "softRound"})
    _sppr_insert(sppr, sp, after=("xfrm", "custGeom", "prstGeom", "noFill", "solidFill", "gradFill", "blipFill", "pattFill", "grpFill", "ln",
                                  "effectLst", "effectDag", "scene3d"))
    return True


def _stroke(slide, shape, val, k):
    """예능 자막: 글자 도형을 한 벌 복사해 뒤에 깔고, 복사본 글자 = 윤곽색 채움 + 두꺼운 둥근 윤곽선(+ 아래 그림자)."""
    import copy
    col, _, rest = val.partition(":")
    wpx, _, dpx = rest.partition(":")
    col = (col or "11131D").lstrip("#").upper()
    lnw = int(2 * float(wpx or 6) * k * EMU_CM)
    dist = int(float(dpx or 0) * k * EMU_CM)
    el = shape._element
    cp = copy.deepcopy(el)
    ids = [int(v) for v in slide._element.xpath(".//p:cNvPr/@id")]
    cnv = cp.find(f".//{{{P}}}cNvPr")
    if cnv is not None:
        cnv.set("id", str(max(ids or [1]) + 1))
        cnv.set("name", (cnv.get("name") or "text") + " 자막윤곽")
    for r in cp.iter(f"{{{A}}}r"):
        if r.find(f"{{{A}}}rPr") is None:
            r.insert(0, etree.Element(f"{{{A}}}rPr"))
    for rpr in cp.iter(f"{{{A}}}rPr", f"{{{A}}}endParaRPr"):
        for tag in ("ln", "noFill", "solidFill", "gradFill", "blipFill", "pattFill", "grpFill", "effectLst", "effectDag", "highlight"):
            for old in rpr.findall(f"{{{A}}}{tag}"):
                rpr.remove(old)
        ln = etree.Element(f"{{{A}}}ln", {"w": str(lnw), "cap": "rnd"})
        sf = etree.SubElement(ln, f"{{{A}}}solidFill")
        etree.SubElement(sf, f"{{{A}}}srgbClr", {"val": col})
        etree.SubElement(ln, f"{{{A}}}round")
        fill = etree.Element(f"{{{A}}}solidFill")
        etree.SubElement(fill, f"{{{A}}}srgbClr", {"val": col})
        rpr.insert(0, ln)
        rpr.insert(1, fill)
        if dist:
            ef = etree.Element(f"{{{A}}}effectLst")
            sh = etree.SubElement(ef, f"{{{A}}}outerShdw", {"blurRad": "0", "dist": str(dist), "dir": "5400000", "algn": "t", "rotWithShape": "0"})
            etree.SubElement(sh, f"{{{A}}}srgbClr", {"val": col})
            rpr.insert(2, ef)
    el.addprevious(cp)
    return True


def _chart(slide, key, r, root):
    from pptx.chart.data import CategoryChartData
    from pptx.dml.color import RGBColor
    from pptx.enum.chart import XL_CHART_TYPE, XL_LEGEND_POSITION, XL_LABEL_POSITION
    from pptx.util import Pt
    specs = json.loads((root / "comps" / "charts.json").read_text(encoding="utf-8"))
    sp = specs[key]
    cd = CategoryChartData()
    cd.categories = sp["categories"]
    for s in sp["series"]:
        cd.add_series(s["name"], s["values"], number_format=sp.get("number_format"))
    kind = {"col": XL_CHART_TYPE.COLUMN_CLUSTERED, "colstack": XL_CHART_TYPE.COLUMN_STACKED, "bar": XL_CHART_TYPE.BAR_CLUSTERED,
            "line": XL_CHART_TYPE.LINE_MARKERS, "doughnut": XL_CHART_TYPE.DOUGHNUT}[sp.get("type", "col")]
    gf = slide.shapes.add_chart(kind, *(int(v) for v in r), cd)
    gf.name = f"차트 {key}"
    ch = gf.chart
    ch.font.name = sp.get("font", "KoPub돋움체 Medium")
    ch.font.size = Pt(sp.get("font_size", 11))
    ch.font.color.rgb = RGBColor.from_string(sp.get("ink", "333333"))
    ch.has_legend = bool(sp.get("legend", True))
    if ch.has_legend:
        ch.legend.position = {"top": XL_LEGEND_POSITION.TOP, "bottom": XL_LEGEND_POSITION.BOTTOM, "right": XL_LEGEND_POSITION.RIGHT}[sp.get("legend_pos", "top")]
        ch.legend.include_in_layout = False
        ch.legend.font.size = Pt(sp.get("font_size", 11))
    plot = ch.plots[0]
    if hasattr(plot, "gap_width") and sp.get("gap_width") is not None:
        plot.gap_width = sp["gap_width"]
    if hasattr(plot, "overlap") and sp.get("overlap") is not None:
        plot.overlap = sp["overlap"]
    for s, ss in zip(plot.series, sp["series"]):
        if sp.get("type") == "line":
            s.format.line.color.rgb = RGBColor.from_string(ss["color"])
            s.format.line.width = Pt(ss.get("width", 2.5))
            s.smooth = False
            s.marker.format.fill.solid()
            s.marker.format.fill.fore_color.rgb = RGBColor.from_string(ss["color"])
            s.marker.format.line.color.rgb = RGBColor.from_string("FFFFFF")
            s.marker.size = ss.get("marker", 7)
        else:
            s.format.fill.solid()
            s.format.fill.fore_color.rgb = RGBColor.from_string(ss["color"])
            s.format.line.fill.background()
        if ss.get("labels"):
            s.data_labels.show_value = True
            s.data_labels.number_format = sp.get("label_format", sp.get("number_format", "General"))
            s.data_labels.number_format_is_linked = False
            s.data_labels.font.size = Pt(sp.get("label_size", sp.get("font_size", 11)))
            s.data_labels.font.bold = True
            s.data_labels.font.color.rgb = RGBColor.from_string(ss.get("label_color", ss["color"]))
            if sp.get("type") in ("col", "bar"):
                s.data_labels.position = XL_LABEL_POSITION.OUTSIDE_END
            elif sp.get("type") == "line":
                s.data_labels.position = XL_LABEL_POSITION.ABOVE
    C_NS = "http://schemas.openxmlformats.org/drawingml/2006/chart"   # chart_nofill: 차트 · 그림 영역 바탕을 비워 장 바탕이 보이게
    cs = ch._chartSpace
    for host, before in ((cs, ("txPr", "externalData", "printSettings", "userShapes", "extLst")), (cs.find(f"{{{C_NS}}}chart/{{{C_NS}}}plotArea"), ("extLst",))):
        if host is None:
            continue
        for old in host.findall(f"{{{C_NS}}}spPr"):
            host.remove(old)
        sp_ = etree.Element(f"{{{C_NS}}}spPr")
        etree.SubElement(sp_, f"{{{A}}}noFill")
        ln_ = etree.SubElement(sp_, f"{{{A}}}ln")
        etree.SubElement(ln_, f"{{{A}}}noFill")
        nxt = next((c for c in host if etree.QName(c).localname in before), None)
        (nxt.addprevious(sp_) if nxt is not None else host.append(sp_))
    face = sp.get("font", "KoPub돋움체 Medium")          # 한글(ea)까지 덱 글꼴로 — python-pptx 의 font.name 은 latin 만 바꾼다
    for rp in ch._chartSpace.iter(f"{{{A}}}defRPr", f"{{{A}}}rPr"):
        for tag in ("latin", "ea"):
            el = rp.find(f"{{{A}}}{tag}")
            if el is None:
                el = etree.SubElement(rp, f"{{{A}}}{tag}")
            el.set("typeface", face)
    if sp.get("type") != "doughnut":
        va, ca = ch.value_axis, ch.category_axis
        va.has_major_gridlines = sp.get("grid", True)
        if va.has_major_gridlines:
            va.major_gridlines.format.line.color.rgb = RGBColor.from_string(sp.get("grid_color", "E5E1D8"))
            va.major_gridlines.format.line.width = Pt(0.75)
        va.format.line.fill.background()
        va.visible = sp.get("value_axis", True)
        if sp.get("max") is not None:
            va.maximum_scale = sp["max"]
        if sp.get("min") is not None:
            va.minimum_scale = sp["min"]
        va.tick_labels.font.size = Pt(sp.get("font_size", 11))
        va.tick_labels.font.color.rgb = RGBColor.from_string(sp.get("muted", "8A857A"))
        ca.format.line.color.rgb = RGBColor.from_string(sp.get("axis_color", "B9B3A6"))
        ca.tick_labels.font.size = Pt(sp.get("font_size", 11))
        ca.tick_labels.font.color.rgb = RGBColor.from_string(sp.get("ink", "333333"))
        from pptx.enum.chart import XL_TICK_MARK
        ca.major_tick_mark = XL_TICK_MARK.NONE
        va.major_tick_mark = XL_TICK_MARK.NONE
    for rp in ch._chartSpace.iter(f"{{{A}}}defRPr", f"{{{A}}}rPr"):
        for tag in ("latin", "ea"):
            el = rp.find(f"{{{A}}}{tag}")
            if el is None:
                el = etree.SubElement(rp, f"{{{A}}}{tag}")
            el.set("typeface", face)
    return True


def apply(prs, slide, data, e, entries, root):
    """장면 하나를 그린 직후 부른다. e = comp_map 항목(인치), data = 장면 JSON."""
    hooks = data.get("hooks") or []
    if not hooks:
        return []
    W, H = data["W"], data["H"]
    x, y, w, h = (e[k] * 2.54 for k in ("x", "y", "w", "h"))
    k = min(w / W, h / H)
    ox, oy = x + (w - W * k) / 2, y
    R = lambda hk: ((ox + hk["x"] * k) * EMU_CM, (oy + hk["y"] * k) * EMU_CM, hk["w"] * k * EMU_CM, hk["h"] * k * EMU_CM)  # noqa: E731
    tol = 3 * k * EMU_CM
    grp = [s for s in slide.shapes if s.shape_type == 6 and s.name == f"[도식] {e['comp']}"]
    leaves = list(_leaves(grp[-1].shapes)) if grp else []
    slide_of = {en["comp"]: en["slide"] for en in entries}
    log = []
    used = set()
    for hk in hooks:
        r = R(hk)
        if hk["k"] == "warp":
            norm = lambda t: "".join(str(t).split())  # noqa: E731
            hits = [s for s in leaves if s.has_text_frame and s.text_frame.text.strip() and id(s) not in used and _center_in(_box(s), r)]
            exact = [s for s in hits if norm(s.text_frame.text) == norm(hk["t"])] or [s for s in hits if norm(hk["t"]).startswith(norm(s.text_frame.text)[:6])]
            for s in (exact or hits)[:1]:
                _warp(s, hk["v"], r)
                used.add(id(s))
            log.append(f"휜 글자 {hk['v']} '{hk['t'][:12]}' {len(hits)}")
        elif hk["k"] == "link":
            n = slide_of.get(hk["v"]) or (int(hk["v"]) if str(hk["v"]).isdigit() else None)
            if not n or n > len(prs.slides):
                log.append(f"링크 대상 없음 {hk['v']}")
                continue
            hits = [s for s in leaves if _center_in(_box(s), r)]
            for s in hits:
                try:
                    s.click_action.target_slide = prs.slides[n - 1]
                except Exception:
                    pass
            log.append(f"링크 → {n}장 ({len(hits)}개)")
        elif hk["k"] == "emboss":
            area = r[2] * r[3]
            hits = [s for s in leaves if not s.has_text_frame or not s.text_frame.text.strip()]
            hits = [s for s in hits if s.shape_type != 13 and _inside(_box(s), r, tol) and _box(s)[2] * _box(s)[3] >= 0.45 * area]
            for s in hits:
                _emboss(s, hk["v"])
            log.append(f"엠보싱 {hk['v']} ({len(hits)}개)")
        elif hk["k"] == "stroke":
            hits = [s for s in leaves if s.has_text_frame and s.text_frame.text.strip() and _center_in(_box(s), r)]
            for s in hits:
                _stroke(slide, s, hk["v"], k)
            log.append(f"자막 윤곽 {hk['v']} '{hk['t'][:12]}' ({len(hits)}개)")
        elif hk["k"] == "chart":
            _chart(slide, hk["v"], r, root)
            log.append(f"차트 {hk['v']}")
    return log


def extract(page):
    return page.evaluate(HOOKS_JS)


if __name__ == "__main__":
    print(__doc__)
    _ = Path
