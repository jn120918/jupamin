"""생성 사진의 간판 · 표지 글자 지우기(29). 원본은 <이름>_raw.jpg 로 한 번만 보관.
  상자 좌표는 '가로 950 기준' 값(x0, y0, x1, y1). mode: ink = 바탕과 다른 글자 화소만 메움(간판을 빈 판으로) · blur = 그 칸을 흐림
  python -I tools/scrub.py   (아래 JOBS 를 처리)
"""
import shutil
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
ART = ROOT / "assets" / "art"
JOBS = {   # (mode, box, 흐림 세기)
    "mystery": [("ink", (530, 95, 562, 170), 0), ("blur", (526, 164, 568, 182), 18), ("blur", (493, 158, 529, 194), 16),
                ("ink", (812, 190, 842, 244), 0), ("blur", (854, 168, 876, 200), 14)],
    "station": [("blur", (596, 182, 764, 204), 26)],
    "chase": [("blur", (772, 322, 824, 392), 9)],
    "pd": [("blur", (396, 110, 516, 145), 14), ("blur", (716, 128, 784, 180), 14)],
}


def ink(img, box, s):
    x0, y0, x1, y1 = (int(v * s) for v in box)
    reg = img[y0:y1, x0:x1].astype(np.int16)
    lab = cv2.cvtColor(img[y0:y1, x0:x1], cv2.COLOR_BGR2LAB).astype(np.int16)
    med = np.median(lab.reshape(-1, 3), axis=0)
    d = np.sqrt(((lab - med) ** 2).sum(-1))
    m = (d > 28).astype(np.uint8) * 255
    m = cv2.dilate(m, np.ones((5, 5), np.uint8), iterations=2)
    full = np.zeros(img.shape[:2], np.uint8)
    full[y0:y1, x0:x1] = m
    out = cv2.inpaint(img, full, 7, cv2.INPAINT_TELEA)
    soft = cv2.GaussianBlur(out[y0:y1, x0:x1], (0, 0), 2.2)
    out[y0:y1, x0:x1] = np.where(m[..., None] > 0, soft, out[y0:y1, x0:x1])
    return out


def blur(img, box, s, sig=14):
    x0, y0, x1, y1 = (int(v * s) for v in box)
    out = img.copy()
    pad = int(sig * 1.6)
    a0, b0, a1, b1 = max(x0 - pad, 0), max(y0 - pad, 0), min(x1 + pad, img.shape[1]), min(y1 + pad, img.shape[0])
    bl = cv2.GaussianBlur(img[b0:b1, a0:a1], (0, 0), sig)
    mask = np.zeros((b1 - b0, a1 - a0), np.float32)
    mask[y0 - b0:y1 - b0, x0 - a0:x1 - a0] = 1
    mask = cv2.GaussianBlur(mask, (0, 0), 6)[..., None]
    out[b0:b1, a0:a1] = (bl * mask + img[b0:b1, a0:a1] * (1 - mask)).astype(np.uint8)
    return out


for name, jobs in JOBS.items():
    src = ART / f"{name}.jpg"
    raw = ART / f"{name}_raw.jpg"
    if not raw.exists():
        shutil.copy(src, raw)
    img = cv2.imdecode(np.fromfile(str(raw), np.uint8), cv2.IMREAD_COLOR)   # 한글 경로
    s = img.shape[1] / 950
    for mode, box, sig in jobs:
        img = ink(img, box, s) if mode == "ink" else blur(img, box, s, sig)
    cv2.imencode('.jpg', img, [cv2.IMWRITE_JPEG_QUALITY, 94])[1].tofile(str(src))
    print("scrub", name, len(jobs))
