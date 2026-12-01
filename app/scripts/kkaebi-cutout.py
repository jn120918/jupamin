# 줍깨비 그림 배경 지우기 — 흰 배경(가장자리에서 이어진 밝은 무채색)을 투명하게, 발밑 회색 그림자는 반투명 검정으로, 외곽선 가장자리의 흰 번짐을 걷어 낸다.
# 캐릭터 안쪽의 흰색(눈·거품·종이 몸)은 검은 외곽선에 막혀 남는다 — 외곽선을 2칸 두껍게 본 '벽'으로 막아 가는 틈으로 새지 않게.
#   python -I scripts/kkaebi-cutout.py <원본.png> <출력.webp> [<원본.png> <출력.webp> …]
#   출력 뒤 '#x,y;x,y'(512px 자리) = 선으로 둘러싸여 가장자리에서 닿지 않는 바탕(다리 사이·팔 사이)도 지운다
import sys

import numpy as np
from PIL import Image

SIZE = 512


def dilate(m):
    d = m.copy()
    d[1:, :] |= m[:-1, :]
    d[:-1, :] |= m[1:, :]
    d[:, 1:] |= m[:, :-1]
    d[:, :-1] |= m[:, 1:]
    return d


def grow(n, m):
    for _ in range(n):
        m = dilate(m)
    return m


def flood(seed, ok):
    # 가장자리에서 시작해 ok 안에서만 번진다(한 번에 여러 칸씩 — 512px 에서 충분히 빠름)
    m = seed & ok
    while True:
        nxt = grow(4, m) & ok
        if (nxt == m).all():
            return m
        m = nxt


def cutout(src, dst):
    im = Image.open(src).convert("RGB").resize((SIZE, SIZE), Image.Resampling.LANCZOS)
    a = np.asarray(im).astype(np.float32)
    lo, hi = a.min(axis=2), a.max(axis=2)
    lum = a.mean(axis=2)
    light = (lo >= 150) & (hi - lo <= 26)  # 밝은 무채색(흰 배경 · 연회색 그림자)
    edge = np.zeros_like(light)
    edge[0, :] = edge[-1, :] = edge[:, 0] = edge[:, -1] = True
    # 외곽선(어두운 선)을 2칸 두껍게 본 벽으로 틈을 막는다. 회색 선이라 새면(배경이 5%p 넘게 커지면) 더 밝은 선까지 벽으로
    dst, _, holes = dst.partition("#")
    bg = flood(edge, light & ~grow(2, lum < 110))
    strict = flood(edge, light & ~grow(2, lum < 170))
    if bg.mean() - strict.mean() > 0.05:
        bg = strict
    if holes:
        seed = np.zeros_like(light)
        for x, y in (h.split(",") for h in holes.split(";")):
            seed[int(y), int(x)] = True
        assert (light & seed).sum() == seed.sum(), "구멍 자리가 흰 바탕이 아님"
        bg = bg | flood(seed, light & (lum >= 236))

    alpha = np.ones(lum.shape, np.float32)
    rgb = a.copy()
    # 배경: 흰색은 투명, 회색 그림자는 반투명 검정
    alpha[bg] = np.clip((255 - lum[bg]) / 255 * 1.8, 0, 0.55)
    rgb[bg] = 15
    # 배경과 외곽선 사이 3칸: 흰 바탕과 섞인 색을 풀어 낸다(흰 번짐 제거). 밝은 무채색만 — 색 있는 몸은 그대로
    ring = grow(3, bg) & ~bg & (hi - lo <= 40)
    ar = np.clip((255 - lum[ring]) / (255 - 50), 0, 1)
    alpha[ring] = ar
    safe = np.maximum(ar, 1e-3)[:, None]
    rgb[ring] = np.clip((a[ring] - 255 * (1 - safe)) / safe, 0, 255)

    out = np.dstack([rgb, alpha * 255]).round().astype(np.uint8)
    Image.fromarray(out, "RGBA").save(dst, "WEBP", quality=82, method=6)


if __name__ == "__main__":
    args = sys.argv[1:]
    for i in range(0, len(args) - 1, 2):
        cutout(args[i], args[i + 1])
