"""장면 HTML → 편집 가능한 PPT 도형. 회사 발표 키트(발표자료 제안서 만들기)의 변환기를 그대로 쓴다.

  python -I tools/native.py extract [이름 ...]          comps/<이름>.html → assets/native/<이름>.json (+ _kp.png 미리보기)
  python -I tools/native.py inject <뼈대.pptx> <map.json> <결과.pptx>
        map.json: [{"slide": 5, "comp": "s05_route", "x": 0.6, "y": 1.7, "w": 12.13, "h": 5.12}]  (인치)

장면 HTML 규칙: <meta name="canvas" content="1280x540"> (없으면 1280x540), 사진·화면 시안·기사 캡처는 <img data-photo src="…">,
아이콘은 <i data-lucide="이름"></i>, 손글씨·도장은 data-pic data-keepfont. 경로는 comps/ 기준 상대경로.
"""
import json
import os
import re
import shutil
import sys
from pathlib import Path
from urllib.parse import urlparse
from urllib.request import url2pathname

ROOT = Path(__file__).resolve().parent.parent            # ppt/
COMPS = ROOT / "comps"
OUT = ROOT / "assets" / "native"
# 키트(변환기) 위치: 환경 변수 DECK_KIT > 이 폴더에서 위로 올라가며 '제안서를 잘써보자/하네스'를 찾음
def _find_kit():
    if os.environ.get("DECK_KIT"):
        return Path(os.environ["DECK_KIT"])
    for p in [ROOT, *ROOT.parents]:
        k = p / "제안서를 잘써보자" / "하네스"
        if (k / "deckkit" / "native.py").exists():
            return k
    sys.exit("키트를 못 찾음: '제안서를 잘써보자/하네스' 폴더를 이 프로젝트 위쪽에 두거나 환경 변수 DECK_KIT에 경로를 적으세요")


KIT = _find_kit()
JS = (KIT / "examples" / "native_extract.js").read_text(encoding="utf-8")

FONT_DIR = Path(os.path.expandvars(r"%LOCALAPPDATA%\Microsoft\Windows\Fonts"))
if not (FONT_DIR / "KoPub Dotum Medium.ttf").exists():
    FONT_DIR = Path(r"C:\Windows\Fonts")
# 서체: 아래 FONTS — 장면에서 속성(data-head 등)을 단 글자는 미리보기에서 그 서체로 그리고, 굵기 표지값으로 변환기를 통과시킨 뒤
# inject 에서 서체 이름(과 기울임)을 바꾼다(06 · 10 · 12 · 15 · 16 · 20 방식).
USER_FONTS = Path(os.path.expandvars(r"%LOCALAPPDATA%\Microsoft\Windows\Fonts"))
FONTS = {  # 속성: (CSS 별칭, 파일, 표지 굵기, PPT 글꼴 이름, 굵게, 기울임)
    # 줍파민 — 페이퍼로지 8 ExtraBold(제목 · 자막) · 원티드 산스 ExtraBlack(큰 숫자) · 갈무리11 Bold(게임 HUD · 도감 번호)
    #          · 베이글 팻 원(스티커 말, 드물게). 모두 fsType 0(포함 가능)
    "head": ("PLX", "Paperlogy-8ExtraBold.ttf", 901, "Paperlogy 8 ExtraBold", False, False),
    "num": ("WSX", "WantedSans-ExtraBlack.ttf", 841, "Wanted Sans ExtraBlack", False, False),
    "pix": ("GMB", "Galmuri11-Bold.ttf", 731, "Galmuri11 Bold", False, False),
    "pop": ("BFO", "BagelFatOne-Regular.ttf", 761, "Bagel Fat One", False, False),
}
HEAD_FONT = FONTS["head"][3]
sys.path.insert(0, str(Path(__file__).resolve().parent))
import hooks as HOOKS  # noqa: E402  새 기법 훅(휜 글자 · 클릭 목차 · 엠보싱 · 네이티브 차트)
FACE = {w: (face, bold, ital) for (_a, _f, w, face, bold, ital) in FONTS.values()}
HEAD_CSS = ("".join(f"@font-face{{font-family:'{a}';font-weight:100 1000;src:url('{(USER_FONTS / f).as_uri()}')}}" for a, f, _w, _n, _b, _i in FONTS.values())
            + "".join(f"html [data-{k}][data-{k}][data-{k}],html [data-{k}][data-{k}][data-{k}] *{{font-family:'{a}' !important;font-weight:{w} !important;font-style:{'italic' if _i else 'normal'} !important}}"
                      for k, (a, _f, w, _n, _b, _i) in FONTS.items())
            + "html [data-kp][data-kp][data-kp]{font-family:'KPN' !important;font-weight:500 !important}")
# 그라데이션 글자(15 방식) — data-grad="N": 미리보기는 CSS, 변환 직전 표지색 rgb(1,2,N) → inject 에서 글자 그라데이션 채움.
#   [(위치 %, 색, 불투명 %)...], 각도(도: 0 = 왼→오, 90 = 위→아래)
GRADS = {
    1: ([(0, "FFFFFF", 100), (100, "FFFFFF", 40)], 0),     # (이 덱에서는 쓰지 않음)
}
GRAD_JS = """() => { let n = 0;
  for (const el of document.querySelectorAll('[data-grad]')) {
    const k = parseInt(el.getAttribute('data-grad'));
    for (const e of [el, ...el.querySelectorAll('*')]) {
      e.style.setProperty('background', 'none', 'important');
      e.style.setProperty('-webkit-text-fill-color', 'currentcolor', 'important');
      e.style.setProperty('color', `rgb(1, 2, ${k})`, 'important');
    }
    n++;
  }
  return n; }"""
FONT_CSS = "<style id='native-font'>" + "".join(
    f"@font-face{{font-family:'KPN';font-weight:{rng};src:url('{(FONT_DIR / f'KoPub Dotum {nm}.ttf').as_uri()}')}}"
    for rng, nm in (("100 350", "Light"), ("351 599", "Medium"), ("600 1000", "Bold"))
) + ("*:not([data-keepfont]):not([data-keepfont] *){font-family:'KPN' !important}"
   "*:not([data-ls]):not([data-keepfont]):not([data-keepfont] *){letter-spacing:-0.036em !important}"
   + HEAD_CSS + "</style>")

PSEUDO_JS = """() => {
  const found = [];
  for (const el of document.body.querySelectorAll('*')) {
    if (el instanceof SVGElement) continue;
    for (const which of ['::before', '::after']) {
      const cs = getComputedStyle(el, which);
      if (!cs || cs.content === 'none' || cs.content === 'normal' || cs.display === 'none') continue;
      const st = {};
      for (const p of cs) st[p] = cs.getPropertyValue(p);
      const m = cs.content.match(/^["'](.*)["']$/);
      found.push({el, which, st, text: m ? m[1] : ''});
    }
  }
  for (const f of found) {
    const s = document.createElement('span');
    for (const [k, v] of Object.entries(f.st)) s.style.setProperty(k, v);
    s.textContent = f.text;
    if (f.which === '::before') f.el.insertBefore(s, f.el.firstChild); else f.el.appendChild(s);
    f.el.setAttribute('data-pz', '1');
  }
  const st = document.createElement('style');
  st.textContent = '[data-pz]::before,[data-pz]::after{content:none!important;display:none!important}';
  document.head.appendChild(st);
  return found.length;
}"""
ISOLATE_CSS = ("html,body{background:transparent!important} body *{visibility:hidden!important}"
               "[data-nvis],[data-nvis] *{visibility:visible!important}"
               "[data-nvis-shallow]{visibility:visible!important;color:transparent!important}")


# 둥근 자르기 보정 — 변환기는 overflow:hidden(자르기)을 모른다. 휴대폰 화면처럼 '둥근 모서리 + 자르기' 상자 안에서
# 모서리에 닿는 자식에게 같은 둥근 모서리를 주고, 밖으로 넘치는 그림 · 장식은 잘린 모양 그대로 그림(data-pic)으로 바꾸고,
# 완전히 밖에 있는 요소는 뺀다. 미리보기(_kp.png)를 찍은 뒤, 도형을 뽑기 전에 실행한다.
CLIP_JS = r"""() => {
  const num = v => parseFloat(v) || 0;
  const W = document.documentElement.clientWidth, H = document.documentElement.clientHeight;
  const RK = ['borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomRightRadius', 'borderBottomLeftRadius'];
  const SIDE = [[3, 0], [1, 0], [1, 2], [3, 2]];
  const rpx = (cs, k, w, h) => { const v = String(cs[k]).split(' ')[0]; return v.endsWith('%') ? num(v) / 100 * Math.min(w, h) : num(v); };
  const clear = c => !c || c === 'transparent' || /rgba\([^)]*,\s*0(\.0+)?\s*\)$/.test(c);
  const painted = (el, cs) => el.tagName === 'IMG' || !clear(cs.backgroundColor) || cs.backgroundImage !== 'none'
    || ['Top', 'Right', 'Bottom', 'Left'].some(s => num(cs['border' + s + 'Width']) > 0 && cs['border' + s + 'Style'] !== 'none')
    || (cs.boxShadow && cs.boxShadow !== 'none');
  const label = el => el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : '')
    + (el.textContent.trim() ? ' "' + el.textContent.trim().slice(0, 14) + '"' : '');
  const cb = el => {                                   // 담는 블록(containing block)
    const p = getComputedStyle(el).position;
    if (p === 'fixed') return null;
    if (p !== 'absolute') return el.parentElement;
    for (let a = el.parentElement; a; a = a.parentElement) if (getComputedStyle(a).position !== 'static') return a;
    return null;
  };
  const clippedBy = (D, E) => { let x = D; while (x && x !== E) { x = cb(x); if (!x || !E.contains(x)) return false; } return x === E; };
  const notes = [];
  let svgop = 0;                                       // SVG fill-opacity · stroke-opacity → rgba(변환기는 색과 opacity만 읽는다)
  for (const el of document.querySelectorAll('svg *')) {
    const cs = getComputedStyle(el);
    for (const [p, o] of [['fill', 'fillOpacity'], ['stroke', 'strokeOpacity']]) {
      const a = parseFloat(cs[o]);
      if (!(a < 0.999)) continue;
      const m = String(cs[p]).match(/^rgba?\(([^)]+)\)$/);
      if (!m) continue;
      const v = m[1].split(/[\s,\/]+/).filter(Boolean).map(Number);
      el.style[p] = `rgba(${v[0]}, ${v[1]}, ${v[2]}, ${+((v.length > 3 ? v[3] : 1) * a).toFixed(3)})`;
      el.style[o] = '1';
      svgop++;
    }
  }
  if (svgop) notes.push('SVG 반투명 채움 ' + svgop + '곳 → rgba');
  const clippers = [...document.body.querySelectorAll('*')].filter(e => {
    if (e instanceof SVGElement || e.closest('[data-pic],[data-nskip]')) return false;
    const cs = getComputedStyle(e);
    if (!['hidden', 'clip'].includes(cs.overflowX) && !['hidden', 'clip'].includes(cs.overflowY)) return false;
    const r = e.getBoundingClientRect();
    return !(r.left <= 0.5 && r.top <= 0.5 && r.width >= W - 1 && r.height >= H - 1);   // 캔버스 전체(.a2)는 그대로
  });
  for (const E of clippers) {
    const cs = getComputedStyle(E), R = E.getBoundingClientRect();
    const bw = [num(cs.borderTopWidth), num(cs.borderRightWidth), num(cs.borderBottomWidth), num(cs.borderLeftWidth)];
    const C = {l: R.left + bw[3], t: R.top + bw[0], r: R.right - bw[1], b: R.bottom - bw[2]};
    const inner = RK.map((k, i) => Math.max(0, rpx(cs, k, R.width, R.height) - Math.max(bw[SIDE[i][0]], bw[SIDE[i][1]])));
    for (const D of E.querySelectorAll('*')) {
      if (D instanceof SVGElement && D.tagName.toLowerCase() !== 'svg') continue;
      const pic = D.closest('[data-pic]');
      if ((pic && pic !== D && E.contains(pic)) || D.closest('[data-nskip]')) continue;
      const dcs = getComputedStyle(D);
      if (dcs.display === 'none' || dcs.visibility === 'hidden' || !clippedBy(D, E)) continue;
      const r = D.getBoundingClientRect();
      if (r.width < 0.5 || r.height < 0.5) continue;
      if (r.right <= C.l + 0.5 || r.left >= C.r - 0.5 || r.bottom <= C.t + 0.5 || r.top >= C.b - 0.5) {
        D.setAttribute('data-nskip', '1'); notes.push('밖이라 뺌 ' + label(D)); continue;
      }
      const over = r.left < C.l - 0.5 || r.top < C.t - 0.5 || r.right > C.r + 0.5 || r.bottom > C.b + 0.5;
      const need = inner.map((Ri, i) => {                // 이 모서리에서 필요한 둥글기(0 = 필요 없음)
        if (Ri < 1) return 0;
        const dx = (i === 0 || i === 3) ? r.left - C.l : C.r - r.right, dy = i < 2 ? r.top - C.t : C.b - r.bottom;
        if (dx >= Ri - 0.5 || dy >= Ri - 0.5) return 0;
        const ex = Ri - Math.max(dx, 0), ey = Ri - Math.max(dy, 0);
        if (ex * ex + ey * ey <= Ri * Ri + 0.5) return 0;  // 모서리 점이 호 안쪽 — 잘릴 일 없음
        return Math.max(1, Ri - Math.max(dx, dy, 0));
      });
      if (!over && !need.some(Boolean)) continue;
      if (!painted(D, dcs)) { if (over && D.childNodes.length && [...D.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) notes.push('확인: 글자가 자르기 밖으로 넘침 ' + label(D)); continue; }
      const img = D.tagName === 'IMG';
      const evenAll = need.every(v => v > 0) && Math.max(...need) - Math.min(...need) < 1;
      if (over || (img && !evenAll)) {                  // 잘린 모양 그대로 그림으로(글자 없는 것만)
        if (!D.textContent.trim() && !D.querySelector('img[data-photo]:not([data-pic])')) {
          D.setAttribute('data-pic', ''); D.setAttribute('data-keepfont', ''); notes.push('잘린 모양 그대로 그림 ' + label(D)); continue;
        }
        if (over) notes.push('확인: 글자 있는 상자가 자르기 밖으로 넘침 ' + label(D));
      }
      need.forEach((v, i) => { if (v > 0 && rpx(dcs, RK[i], r.width, r.height) < v - 0.5) D.style[RK[i]] = v.toFixed(1) + 'px'; });
      notes.push('모서리 맞춤 ' + label(D));
    }
  }
  return notes;
}"""

def canvas(src: str):
    m = re.search(r'<meta name="canvas" content="(\d+)x(\d+)"', src)
    return (int(m.group(1)), int(m.group(2))) if m else (1280, 540)


def extract_one(browser, name: str):
    f = COMPS / f"{name}.html"
    src = f.read_text(encoding="utf-8")
    w, h = canvas(src)
    tmp = COMPS / f"_native_{name}.html"
    tmp.write_text(src.replace("</head>", FONT_CSS + "</head>", 1), encoding="utf-8")
    OUT.mkdir(parents=True, exist_ok=True)
    try:
        page = browser.new_page(viewport={"width": w, "height": h}, device_scale_factor=3)
        page.goto(tmp.as_uri(), wait_until="networkidle")
        page.evaluate("document.fonts.ready")
        page.evaluate("() => window.lucide && lucide.createIcons()")
        page.wait_for_timeout(700)
        page.evaluate("document.fonts.ready")
        # 미리보기 바탕색(<meta name="pagebg">): 장 바탕(아이보리 등)을 미리보기에만 깐다 — html/body 배경은 도형으로 뽑히지 않음
        page.evaluate("() => { const m = document.querySelector('meta[name=pagebg]');"
                      " if (m) { document.documentElement.style.background = m.content; document.body.style.background = m.content; } }")
        page.screenshot(path=str(OUT / f"{name}_kp.png"), omit_background=True)   # pagebg 가 없으면 투명 — 뼈대 바탕 위에 얹어 본다
        hk = HOOKS.extract(page)                       # 새 기법 훅 자리(px) — 휜 글자 미리보기는 여기서 지운다
        ng = page.evaluate(GRAD_JS)                     # 그라데이션 글자 → 표지색
        if ng:
            print(f'  그라데이션 글자 {name}: {ng}곳', flush=True)
        clipfix = page.evaluate(CLIP_JS)                 # 둥근 자르기 보정(휴대폰 화면 · 카드 등)
        if clipfix:
            print(f"  자르기 보정 {name}: {len(clipfix)}건 — " + " · ".join(clipfix[:6]) + (" …" if len(clipfix) > 6 else ""), flush=True)
        page.evaluate(PSEUDO_JS)
        data = page.evaluate(JS)
        pics = [it for it in data["items"] if it["k"] == "pic"]
        pdir = OUT / name
        if pdir.exists():
            shutil.rmtree(pdir)
        pdir.mkdir(parents=True)
        if pics:
            page.add_style_tag(content=ISOLATE_CSS)
            for it in pics:
                page.evaluate("([id, sh]) => { document.querySelectorAll('[data-nvis],[data-nvis-shallow]').forEach(e =>"
                              " { e.removeAttribute('data-nvis'); e.removeAttribute('data-nvis-shallow'); });"
                              " document.querySelector(`[data-nid=\"${id}\"]`).setAttribute(sh ? 'data-nvis-shallow' : 'data-nvis', '1'); }",
                              [it["id"], bool(it.get("shallow"))])
                x0, y0 = max(it["x"] - 1, 0), max(it["y"] - 1, 0)
                x1, y1 = min(it["x"] + it["w"] + 1, w), min(it["y"] + it["h"] + 1, h)
                if x1 - x0 < 1 or y1 - y0 < 1:
                    it["k"] = "skip"
                    continue
                pf = pdir / f"p{it['id']:03d}.png"
                page.screenshot(path=str(pf), clip={"x": x0, "y": y0, "width": x1 - x0, "height": y1 - y0}, omit_background=True)
                it.update(x=x0, y=y0, w=x1 - x0, h=y1 - y0, path=pf.relative_to(ROOT).as_posix())
        for it in data["items"]:
            if it["k"] == "photo":
                p = Path(url2pathname(urlparse(it.pop("src")).path)).resolve()
                it["path"] = os.path.relpath(p, ROOT).replace("\\", "/")
        data["items"] = [it for it in data["items"] if it["k"] != "skip"]
        data["name"] = name
        data["hooks"] = hk
        (OUT / f"{name}.json").write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
        page.close()
        kinds = {}
        for it in data["items"]:
            kinds[it["k"]] = kinds.get(it["k"], 0) + 1
        return kinds
    finally:
        tmp.unlink(missing_ok=True)


def extract(names):
    from playwright.sync_api import sync_playwright
    names = names or sorted(p.stem for p in COMPS.glob("*.html") if not p.stem.startswith("_"))
    with sync_playwright() as p:
        b = p.chromium.launch()
        for n in names:
            print("ok", n, extract_one(b, n), flush=True)
        b.close()


def inject(src_pptx, map_json, out_pptx):
    sys.path.insert(0, str(KIT))
    from pptx import Presentation
    from deckkit import native as nat
    from deckkit.base import A as _A
    from lxml import etree as _et
    _orig_run = nat._run
    def _run(p, it, pt, op):
        _orig_run(p, it, pt, op)
        rpr = p.runs[-1]._r.get_or_add_rPr()
        fw = int(round(it.get("fw", 400)))
        face, bold, ital = FACE.get(fw, (HEAD_FONT if fw >= 850 else None, fw >= 850, False))
        if face:
            for tag in ("latin", "ea", "cs"):
                for el in rpr.findall(f"{{{_A}}}{tag}"):
                    el.set("typeface", face)
            rpr.set("b", "1" if bold else "0")
            if ital:
                rpr.set("i", "1")
        c = it.get("c") or []
        if len(c) >= 3 and round(c[0]) == 1 and round(c[1]) == 2 and round(c[2]) in GRADS:
            stops, ang = GRADS[round(c[2])]
            for el in rpr.findall(f"{{{_A}}}solidFill"):
                rpr.remove(el)
            g = _et.Element(f"{{{_A}}}gradFill", {"rotWithShape": "1"})
            gl = _et.SubElement(g, f"{{{_A}}}gsLst")
            for pos, hexc, alpha in stops:
                gs = _et.SubElement(gl, f"{{{_A}}}gs", {"pos": str(pos * 1000)})
                clr = _et.SubElement(gs, f"{{{_A}}}srgbClr", {"val": hexc})
                if alpha < 100:
                    _et.SubElement(clr, f"{{{_A}}}alpha", {"val": str(alpha * 1000)})
            _et.SubElement(g, f"{{{_A}}}lin", {"ang": str(ang * 60000), "scaled": "0"})
            ln = rpr.find(f"{{{_A}}}ln")
            if ln is not None:
                ln.addnext(g)
            else:
                rpr.insert(0, g)
    nat._run = _run
    prs = Presentation(src_pptx)
    entries = json.loads(Path(map_json).read_text(encoding="utf-8"))
    warn = []
    for e in entries:
        slide = prs.slides[e["slide"] - 1]
        jf = OUT / f"{e['comp']}.json"
        if not jf.exists():
            print(f"slide {e['slide']:>2} ← {e['comp']}  (아직 없음 — 건너뜀)")
            continue
        data = json.loads(jf.read_text(encoding="utf-8"))
        cm = 2.54
        hh = nat.draw(slide.shapes, data, e["x"] * cm, e["y"] * cm, e["w"] * cm, e["h"] * cm, ROOT, name=e["comp"], warn=warn)
        tree = slide.shapes._spTree                       # 뼈대(차선 레일 · 쪽 번호 'chrome-*')는 장면 위로 — 꽉 찬 사진에 가리지 않게
        top = [sp for sp in list(tree) if (sp.find(".//{http://schemas.openxmlformats.org/presentationml/2006/main}cNvPr") is not None
               and sp.find(".//{http://schemas.openxmlformats.org/presentationml/2006/main}cNvPr").get("name", "").startswith("chrome-"))]
        for sp in top:
            tree.remove(sp); tree.append(sp)
        hl = HOOKS.apply(prs, slide, data, e, entries, ROOT)
        print(f"slide {e['slide']:>2} ← {e['comp']}  ({hh:.2f} cm){'  · 바닥 줄 위로 ' + str(len(top)) if top else ''}{'  · 훅: ' + ' · '.join(hl) if hl else ''}")
    prs.save(out_pptx)
    for w in warn:
        print("경고:", w)


if __name__ == "__main__":
    getattr(sys.stdout, "reconfigure", lambda **k: None)(encoding="utf-8")
    cmd, *rest = sys.argv[1:]
    if cmd == "extract":
        extract(rest)
    elif cmd == "inject":
        inject(*rest)
