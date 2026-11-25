"""장면 미리보기(assets/native/*_kp.png)를 아스팔트 바닥(bg_asphalt.jpg) 위에 얹고, 17 자박 뼈대(왼쪽 위 STEP 라벨 · 바닥 차선 레일 ·
로고 · 쪽 번호)를 build.js와 같은 좌표 · 같은 글꼴로 그려 장별 미리보기(out/kp_slides/sNN.png)와 모아보기(미리보기_kp.jpg)를 만든다.
PowerPoint 없이 확인용.
  python -X utf8 -I tools/preview_sheet.py                 전부(장면이 없는 장은 바닥만)
  python -X utf8 -I tools/preview_sheet.py 1 10 15 --sheet research/컨셉_견본.jpg   고른 장만 + 그 장들로 모아보기
"""
import json
import os
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
DECK = json.loads((ROOT / "deck.json").read_text(encoding="utf-8"))
NAT = ROOT / "assets" / "native"
FD = Path(os.path.expandvars(r"%LOCALAPPDATA%\Microsoft\Windows\Fonts"))
S = 1.5                       # 1280 → 1920
IN = 96 * S                   # 1인치
SL = DECK["slides"]
TOTAL = len(SL)
CH = DECK.get("chapters", [])
C = DECK["colors"]
WORN, WORN2 = "#8E8A82", "#6F6C66"


def font(name, pt):
    return ImageFont.truetype(str(FD / name), int(round(pt / 72 * IN)))


F_STEP = font("SpaceMono-Bold.ttf", 9.5)
F_CH = font("KoPub Dotum Medium.ttf", 9.5)
F_X = font("KoPub Dotum Medium.ttf", 9)
F_LB, F_LM = font("KoPub Dotum Bold.ttf", 8), font("KoPub Dotum Medium.ttf", 8)
F_NOTE = font("KoPub Dotum Light.ttf", 8)
F_PG = font("Anton-Regular.ttf", 18)
F_PGS = font("KoPub Dotum Medium.ttf", 8.5)
LOGO_C = Image.open(ROOT / DECK["logos"]["client_white"]).convert("RGBA")
LOGO_A = Image.open(ROOT / DECK["logos"]["company_white"]).convert("RGBA")
BG = Image.open(ROOT / DECK["background"]).convert("RGBA")


def R(x, y, w, h):
    return [x * IN, y * IN, (x + w) * IN, (y + h) * IN]


def chrome(im, d, sd, no):
    ch = sd.get("ch")
    st = CH.index(ch) + 1 if ch in CH else 0
    d.rectangle(R(0.58, 0.43, 0.26, 0.07), fill="#" + C["blue"])
    d.text((0.93 * IN, (0.33 + 0.135) * IN), f"STEP {st:02d}", font=F_STEP, fill="#" + C["ink"], anchor="lm")
    d.text((1.78 * IN, (0.33 + 0.135) * IN), f"{ch or ''}{'  —  ' + sd['topic'] if sd.get('topic') else ''}", font=F_CH, fill="#" + C["sky"], anchor="lm")
    y = 7.0
    for lg, x, w in ((LOGO_C, 0.56, 0.6), (LOGO_A, 1.4, 0.74)):
        h = w * lg.height / lg.width
        r = lg.resize((int(w * IN), int(h * IN)), Image.LANCZOS)
        im.alpha_composite(r, (int(x * IN), int((y + 0.07 - h / 2) * IN)))
    d.text((1.28 * IN, (y + 0.07) * IN), "×", font=F_X, fill=WORN, anchor="mm")
    x0, x1 = 2.75, 10.15
    pitch = (x1 - x0) / TOTAL
    dw = pitch * 0.64
    first = {}
    for i, s2 in enumerate(SL):
        on, same = i + 1 == no, s2.get("ch") and s2.get("ch") == ch
        if s2.get("ch") and s2["ch"] not in first:
            first[s2["ch"]] = i
        d.rectangle(R(x0 + i * pitch, y - 0.015 if on else y, dw, 0.08 if on else 0.05),
                    fill="#" + C["blue"] if on else ("#" + C["ink"] if same else WORN2))
    for c in CH:
        if c not in first:
            continue
        on = c == ch
        d.text(((x0 + first[c] * pitch) * IN, (y + 0.2) * IN), c, font=F_LB if on else F_LM, fill="#" + C["ink"] if on else WORN, anchor="lm")
    d.text(((10.3 + 1.62) * IN, (y + 0.07) * IN), "가상 사례 · 수치는 예시", font=F_NOTE, fill="#" + C["gray"], anchor="rm")
    d.text(((12.0 + 0.42) * IN, (y + 0.06) * IN), f"{no:02d}", font=F_PG, fill="#" + C["ink"], anchor="rm")
    d.text((12.46 * IN, (y + 0.07) * IN), f"/ {TOTAL}", font=F_PGS, fill="#" + C["gray"], anchor="lm")


def render(i):
    sd = SL[i - 1]
    W, H = int(13.333 * IN), int(7.5 * IN)
    im = BG.resize((W, H), Image.LANCZOS).copy()
    f = NAT / f"{sd['comp']}_kp.png"
    if f.exists():
        im.alpha_composite(Image.open(f).convert("RGBA").resize((W, H), Image.LANCZOS))
    if sd.get("chrome") is not False:
        chrome(im, ImageDraw.Draw(im), sd, i)
    return im.convert("RGB")


if __name__ == "__main__":
    args = sys.argv[1:]
    sheet_out = None
    if "--sheet" in args:
        k = args.index("--sheet")
        sheet_out = ROOT / args[k + 1]
        args = args[:k] + args[k + 2:]
    nos = [int(a) for a in args] or list(range(1, TOTAL + 1))
    out = ROOT / "out" / "kp_slides"
    out.mkdir(parents=True, exist_ok=True)
    thumbs = []
    for i in nos:
        im = render(i)
        im.save(out / f"s{i:02d}.png")
        thumbs.append(im)
    if sheet_out:                                       # 견본 모아보기: 큰 장 1 + 작은 장 2(세로)
        big = thumbs[0].resize((1600, 900), Image.LANCZOS)
        sm = [t.resize((800, 450), Image.LANCZOS) for t in thumbs[1:3]]
        g = 16
        sh = Image.new("RGB", (g + 1600 + g + 800 + g, g + 900 + g), "#2A2A28")
        sh.paste(big, (g, g))
        for j, t in enumerate(sm):
            sh.paste(t, (g + 1600 + g, g + j * (450)))
        sh.save(sheet_out, quality=90)
        print("견본", sheet_out)
    else:
        cols = 3
        rows = (len(thumbs) + cols - 1) // cols
        sheet = Image.new("RGB", (cols * 640 + (cols + 1) * 12, rows * 360 + (rows + 1) * 12), "#2A2A28")
        for j, t in enumerate(thumbs):
            sheet.paste(t.resize((640, 360), Image.LANCZOS), (12 + (j % cols) * 652, 12 + (j // cols) * 372))
        sheet.save(ROOT / "미리보기_kp.jpg", quality=86)
    print("ok", len(thumbs), "장 → out/kp_slides")
