"""유리 카드 밑 흐린 사진 조각 굽기(29 · 글래스모피즘) — PPT 도형은 backdrop-filter 를 못 하므로, 카드 밑에 보이는 장면을
그대로 찍어 흐리게 구운 그림을 카드 아래 깐다(kit.js 가 <img class="glass-under">로 자동 배치). 사진 · 덧칠 · 다른 도형까지 실제 보이는 그대로.

  python -I tools/glass.py                 .glass 가 있는 장면 전부
  python -I tools/glass.py c00_cover s03   그 장면만

유리 카드 속성(선택):
  data-blur="16"      흐림 반경(장면 px, 기본 16)
  data-sat="1.12"     채도(기본 1.12 — 유리 너머 색이 살짝 진해 보이게)
  data-bright="0.9"   밝기(기본 0.9 — 어두운 유리, 밝은 유리 .lt 는 1.06)
  data-noblur         굽지 않음(밑 그림 없이 반투명 판만)
  [data-over]         유리보다 위에 올라가는 요소(스티커 등) — 찍을 때 같이 숨김
결과: assets/glass/<장면>_<n>.jpg (장면 px × 2배)
"""
import re
import sys
from pathlib import Path

from PIL import Image, ImageEnhance, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
COMPS = ROOT / "comps"
OUT = ROOT / "assets" / "glass"
SCALE = 2

JS_RECTS = r"""() => {
  const out = [];
  for (const g of document.querySelectorAll('.glass')) {
    if (g.hasAttribute('data-noblur')) continue;
    const r = g.getBoundingClientRect();
    out.push({x: r.left, y: r.top, w: r.width, h: r.height, blur: +(g.dataset.blur || 16), sat: +(g.dataset.sat || 1.12),
              bright: +(g.dataset.bright || (g.classList.contains('lt') ? 1.06 : 0.9))});
  }
  const st = document.createElement('style');
  st.textContent = '.glass, .glass *, .glass-under, [data-over], [data-over] * { visibility: hidden !important; }';
  document.head.appendChild(st);
  return out;
}"""


def canvas(src):
    m = re.search(r'<meta name="canvas" content="(\d+)x(\d+)"', src)
    return (int(m.group(1)), int(m.group(2))) if m else (1280, 540)


def bake(browser, name):
    f = COMPS / f"{name}.html"
    src = f.read_text(encoding="utf-8")
    if 'class="glass' not in src:
        return f"{name}: 유리 없음"
    w, h = canvas(src)
    tmp = COMPS / f"_glass_{name}.html"
    tmp.write_text(src, encoding="utf-8")
    try:
        page = browser.new_page(viewport={"width": w, "height": h}, device_scale_factor=SCALE)
        page.goto(tmp.as_uri(), wait_until="networkidle")
        page.evaluate("document.fonts.ready")
        page.wait_for_timeout(400)
        page.evaluate("() => { const m = document.querySelector('meta[name=pagebg]');"
                      " if (m) { document.documentElement.style.background = m.content; document.body.style.background = m.content; } }")
        rects = page.evaluate(JS_RECTS)
        page.wait_for_timeout(150)
        shot = OUT / f"_{name}_bg.png"
        OUT.mkdir(parents=True, exist_ok=True)
        page.screenshot(path=str(shot), omit_background=False)
        page.close()
    finally:
        tmp.unlink(missing_ok=True)
    full = Image.open(shot).convert("RGB")
    done = []
    for i, r in enumerate(rects):
        pad = int(r["blur"] * 3 * SCALE)
        x0, y0 = int(r["x"] * SCALE), int(r["y"] * SCALE)
        x1, y1 = int((r["x"] + r["w"]) * SCALE), int((r["y"] + r["h"]) * SCALE)
        big = full.crop((max(x0 - pad, 0), max(y0 - pad, 0), min(x1 + pad, full.width), min(y1 + pad, full.height)))
        big = big.filter(ImageFilter.GaussianBlur(r["blur"] * SCALE))
        big = ImageEnhance.Color(big).enhance(r["sat"])
        if r["bright"] != 1.0:
            big = ImageEnhance.Brightness(big).enhance(r["bright"])
        ox, oy = x0 - max(x0 - pad, 0), y0 - max(y0 - pad, 0)
        piece = big.crop((ox, oy, ox + (x1 - x0), oy + (y1 - y0)))
        piece.save(OUT / f"{name}_{i}.jpg", quality=90)
        done.append(f"{i}:{int(r['w'])}x{int(r['h'])}")
    shot.unlink(missing_ok=True)
    return f"{name}: 유리 {len(done)}장 " + " ".join(done)


def main(names):
    from playwright.sync_api import sync_playwright
    if not names:
        names = sorted(p.stem for p in COMPS.glob("*.html") if not p.stem.startswith("_") and 'class="glass' in p.read_text(encoding="utf-8"))
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for n in names:
            print(bake(browser, n), flush=True)
        browser.close()


if __name__ == "__main__":
    getattr(sys.stdout, "reconfigure", lambda **k: None)(encoding="utf-8")
    main([a for a in sys.argv[1:] if not a.startswith("-")])
