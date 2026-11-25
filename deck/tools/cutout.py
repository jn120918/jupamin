"""초록 배경(#00FF00)에 만든 그림을 투명 PNG로 오려 낸다.
  python -X utf8 -I tools/cutout.py people coach      → assets/art/<이름>_cut.png (투명 여백을 잘라 낸 것)

20 사흘의 cutout.py 를 고친 판(2026-11-20): 그때는 초록 정도의 문턱이 고정(12~52)이라 민트 · 연두 옷이 반투명해졌다.
이제 문턱을 그림의 바탕 초록 정도에 맞춰 잡는다(key 함수 설명). 색 거리 방식은 초록 재킷 · 초록 방패를 지워서 버렸다.
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

ART = Path(__file__).resolve().parent.parent / "assets" / "art"


def key(name, edge=6):
    """투명도 = '바탕만큼 초록인가'. 초록 정도 gs = G - max(R, B) 를 바탕의 초록 정도에 견줘
    80% 이상이면 투명, 45% 이하면 불투명. 민트 옷(gs 10~30) · 초록 재킷(40) · 초록 방패(50)는 남고,
    바탕(gs 150~190)과 머리카락 사이에 갇힌 바탕도 같은 규칙으로 빠진다. 가장자리는 1px 줄이고 번짐을 지운다."""
    a = np.asarray(Image.open(ART / f"{name}.png").convert("RGB")).astype(float)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mx = np.maximum(r, b)
    gs = g - mx
    pure = (g > 80) & (g > 1.8 * mx)
    gbg = float(np.median(gs[pure])) if pure.sum() > 1000 else 150.0
    hi, lo = 0.8 * gbg, 0.45 * gbg
    alpha = np.clip((hi - gs) / (hi - lo), 0, 1)
    alpha = ndimage.grey_erosion(alpha, size=(3, 3))      # 가장자리 1px 줄여 초록 테를 없앤다
    # 번짐 제거 — 바탕에서 edge px 안쪽만
    solid = alpha > 0.98
    dist_to_bg = ndimage.distance_transform_edt(solid)
    rim = (dist_to_bg <= edge) & (alpha > 0)
    g2 = np.where(rim & (g > mx), np.minimum(g, mx + 2), g)
    out = np.dstack([r, g2, b, alpha * 255]).astype(np.uint8)
    im = Image.fromarray(out, "RGBA")
    al = im.getchannel("A").filter(ImageFilter.GaussianBlur(0.6))
    im.putalpha(al)
    return im


def crop(im, pad=12):
    bb = im.getchannel("A").point(lambda v: 255 if v > 20 else 0).getbbox()
    x0, y0, x1, y1 = bb
    return im.crop((max(x0 - pad, 0), max(y0 - pad, 0), min(x1 + pad, im.width), min(y1 + pad, im.height)))


if __name__ == "__main__":
    getattr(sys.stdout, "reconfigure", lambda **k: None)(encoding="utf-8")
    for n in sys.argv[1:]:
        c = crop(key(n))
        c.save(ART / f"{n}_cut.png")
        print(n, c.size)
