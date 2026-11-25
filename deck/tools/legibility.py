"""사진 위 글자 읽힘 검사(29) — 글자를 지운 장면을 찍고, 글자마다 그 밑 바탕과의 명암비(WCAG)를 잰다.
  python -I tools/legibility.py            모든 장면
  python -I tools/legibility.py c00_cover   그 장면만
기준: 작은 글자(18.5px 미만, 굵은 글자는 14px 미만) 4.5 : 1, 큰 글자 3 : 1. 바탕 화소 중 어두운/밝은 쪽 10%까지 따져서(얼룩진 사진 대비)
data-stroke(자막 윤곽)를 단 글자와 data-nolegi 를 단 글자는 건너뜀.
결과: 기준 미달 목록 + out/legi/<장면>.png(빨간 상자)
"""
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
COMPS = ROOT / "comps"
OUT = ROOT / "out" / "legi"
S = 2

JS = r"""() => {
  const out = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = walker.nextNode())) {
    const t = n.textContent.replace(/\s+/g, ' ').trim();
    if (!t) continue;
    const el = n.parentElement;
    if (!el || el.closest('[data-stroke],[data-nolegi],svg,script,style')) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || +cs.opacity === 0) continue;
    const rg = document.createRange(); rg.selectNodeContents(n);
    for (const r of rg.getClientRects()) {
      if (r.width < 2 || r.height < 2) continue;
      out.push({t: t.slice(0, 24), x: r.left, y: r.top, w: r.width, h: r.height, c: cs.color, fs: parseFloat(cs.fontSize), fw: +cs.fontWeight || 400});
    }
  }
  const st = document.createElement('style');
  st.textContent = '*{color:transparent !important;-webkit-text-stroke:0 !important;text-shadow:none !important;caret-color:transparent !important}';
  document.head.appendChild(st);
  return out;
}"""


def lum(rgb):
    c = rgb / 255.0
    c = np.where(c <= 0.03928, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    return 0.2126 * c[..., 0] + 0.7152 * c[..., 1] + 0.0722 * c[..., 2]


def parse_rgba(s):
    v = [float(x) for x in re.findall(r"[\d.]+", s)]
    return (v + [1.0])[:4] if len(v) >= 3 else [0, 0, 0, 1]


def check(browser, name):
    f = COMPS / f"{name}.html"
    src = f.read_text(encoding="utf-8")
    m = re.search(r'<meta name="canvas" content="(\d+)x(\d+)"', src)
    w, h = (int(m.group(1)), int(m.group(2))) if m else (1280, 540)
    tmp = COMPS / f"_legi_{name}.html"
    tmp.write_text(src, encoding="utf-8")
    try:
        page = browser.new_page(viewport={"width": w, "height": h}, device_scale_factor=S)
        page.goto(tmp.as_uri(), wait_until="networkidle")
        page.evaluate("document.fonts.ready")
        page.wait_for_timeout(400)
        page.evaluate("() => { const m = document.querySelector('meta[name=pagebg]');"
                      " if (m) { document.documentElement.style.background = m.content; document.body.style.background = m.content; } }")
        items = page.evaluate(JS)
        page.wait_for_timeout(100)
        OUT.mkdir(parents=True, exist_ok=True)
        shot = OUT / f"_{name}.png"
        page.screenshot(path=str(shot))
        page.close()
    finally:
        tmp.unlink(missing_ok=True)
    img = Image.open(shot).convert("RGB")
    arr = np.asarray(img).astype(np.float64)
    bad = []
    for it in items:
        x0, y0 = int(it["x"] * S), int(it["y"] * S)
        x1, y1 = int((it["x"] + it["w"]) * S), int((it["y"] + it["h"]) * S)
        reg = arr[max(y0, 0):min(y1, arr.shape[0]), max(x0, 0):min(x1, arr.shape[1])]
        if reg.size == 0:
            continue
        r, g, b, a = parse_rgba(it["c"])
        bg_mean = reg.reshape(-1, 3).mean(0)
        tc = np.array([r, g, b]) * a + bg_mean * (1 - a)
        lt = lum(tc[None, None, :])[0, 0]
        lb = lum(reg).ravel()
        hi, lo = np.maximum(lt, lb), np.minimum(lt, lb)
        cr = np.percentile((hi + 0.05) / (lo + 0.05), 10)
        large = it["fs"] >= 24 or (it["fs"] >= 18.5 and it["fw"] >= 600)
        need = 3.0 if large else 4.5
        if cr < need:
            bad.append((it, cr, need))
    if bad:
        d = ImageDraw.Draw(img)
        for it, cr, need in bad:
            d.rectangle([it["x"] * S, it["y"] * S, (it["x"] + it["w"]) * S, (it["y"] + it["h"]) * S], outline=(255, 40, 40), width=3)
        img.save(OUT / f"{name}.png")
    shot.unlink(missing_ok=True)
    lines = [f"  ✕ {cr:.1f}<{need:.1f}  {it['fs']:.0f}px  '{it['t']}'" for it, cr, need in bad]
    return f"{name}: 글자 {len(items)} · 미달 {len(bad)}" + ("\n" + "\n".join(lines) if lines else "")


def main(names):
    from playwright.sync_api import sync_playwright
    if not names:
        names = sorted(p.stem for p in COMPS.glob("*.html") if not p.stem.startswith("_"))
    with sync_playwright() as p:
        b = p.chromium.launch()
        for n in names:
            print(check(b, n), flush=True)
        b.close()


if __name__ == "__main__":
    getattr(sys.stdout, "reconfigure", lambda **k: None)(encoding="utf-8")
    main([a for a in sys.argv[1:] if not a.startswith("-")])
