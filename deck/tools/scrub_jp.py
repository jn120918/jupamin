"""줍파민 생성 사진의 글자 지우기 — 원본은 <이름>_raw.jpg 로 한 번만 보관하고, 늘 원본에서 다시 만든다.
  1) 연두 완장 글자: 연두 덩어리 중 안에 어두운 글자 화소가 박힌 것(완장)만 흐림. 글자 없는 비니는 그대로
  2) 간판 · 표지 글자: BOX 칸(가로 · 세로 비율 좌표)을 흐림
  python -I tools/scrub_jp.py alley kit drop ...      (이름을 빼면 전부)
"""
import shutil
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ART = Path(__file__).resolve().parent.parent / "assets" / "art"
BOX = {   # (x0, y0, x1, y1 비율, 흐림 반경 px@2752)
    "alley": [(0.46, 0.0, 1.0, 0.36, 22), (0.10, 0.18, 0.36, 0.34, 14)],
    "kit": [(0.50, 0.0, 1.0, 0.33, 16), (0.0, 0.0, 0.22, 0.30, 12)],
    "drop": [(0.25, 0.0, 0.75, 0.22, 14)],
    "second": [(0.55, 0.12, 1.0, 0.40, 10)],
    "pickup": [(0.70, 0.0, 1.0, 0.22, 14)],
    "selfie": [(0.30, 0.0, 0.75, 0.20, 12)],
}
LIME = ["kit", "pickup", "drop", "second", "raid", "selfie"]


def armband_mask(im):
    """연두 덩어리 중 안에 어두운 글자 화소가 박힌 것(완장)만 고른다. 비니(글자 없음)는 건드리지 않는다."""
    from scipy import ndimage
    hsv = np.asarray(im.convert("HSV")).astype(np.int16)
    h, s, v = hsv[..., 0] * 360 / 255, hsv[..., 1], hsv[..., 2]
    # 완장 = 채도가 낮은 연한 초록 판(채도 중앙값 90~115). 비니 = 형광 연두(채도 중앙값 170)라 여기서 빠진다.
    band = (h > 58) & (h < 115) & (s > 40) & (s < 145) & (v > 120)
    closed = ndimage.binary_closing(band, structure=np.ones((25, 25)))
    filled = ndimage.binary_fill_holes(closed)
    text = filled & ~band & (v < 95)                             # 판 속의 어두운 화소 = 글자
    lab, n = ndimage.label(filled)
    keep = np.zeros(band.shape, bool)
    info = []
    for i in range(1, n + 1):
        comp = lab == i
        area = int(comp.sum())
        if area < 400:
            continue
        t = int((text & comp).sum())
        if t / area > 0.04 and t > 80 and area < 60000:
            # 완장 글자 쪽이 더 하얗게 떠서 덩어리 밖으로 빠지는 일이 있다 → 둘레 상자를 가로 60%, 세로 35% 넓혀 통째로
            ys, xs = np.nonzero(comp)
            y0, y1, x0, x1 = ys.min(), ys.max(), xs.min(), xs.max()
            if (x1 - x0) > 320 or (y1 - y0) > 220:      # 완장(가로 100~250px)보다 큰 덩어리는 오검출(전광판 · 간판 등)
                continue
            dx, dy = int((x1 - x0) * 0.6), int((y1 - y0) * 0.35)
            keep[max(0, y0 - dy):y1 + dy, max(0, x0 - dx):x1 + dx] = True
            info.append(f"{area}px/{t / area:.2f}")
    m = Image.fromarray(keep.astype(np.uint8) * 255, "L")
    return m.filter(ImageFilter.GaussianBlur(6)), info


def run(name):
    src = ART / f"{name}.jpg"
    raw = ART / f"{name}_raw.jpg"
    if not raw.exists():
        shutil.copy(src, raw)
    im = Image.open(raw).convert("RGB")
    W, H = im.size
    done = []
    if name in LIME:
        mk, info = armband_mask(im)
        im.paste(im.filter(ImageFilter.GaussianBlur(14)), (0, 0), mk)
        done.append(f"완장 {len(info)}곳")
    for x0, y0, x1, y1, r in BOX.get(name, []):
        m = Image.new("L", (W, H), 0)
        m.paste(255, (int(x0 * W), int(y0 * H), int(x1 * W), int(y1 * H)))
        m = m.filter(ImageFilter.GaussianBlur(24))
        im.paste(im.filter(ImageFilter.GaussianBlur(r)), (0, 0), m)
        done.append(f"칸{x0:.2f},{y0:.2f}")
    im.save(src, quality=93)
    return f"{name}: " + " ".join(done)


if __name__ == "__main__":
    names = [a for a in sys.argv[1:] if not a.startswith("-")] or sorted(set(LIME) | set(BOX))
    for n in names:
        print(run(n), flush=True)
