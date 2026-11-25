"""틀 미리보기(줍파민) — 장면 미리보기(assets/native/<장면>_kp.png)에 build.js 와 같은 좌표 · 같은 글꼴로 틀(단계 배지 · 키커 ·
제목 · 반딧불 HUD · 바닥)을 그려 out/kp_slides/<장면>.png 를 만든다. PowerPoint 없이 확인용.
  python -X utf8 -I tools/preview.py s03_night s04_nobin     고른 장면
  python -X utf8 -I tools/preview.py                         deck.json 의 모든 장
  python -X utf8 -I tools/preview.py --sheet                 + 4장씩 모아보기(out/kp_sheet_N.jpg)
"""
import json
import os
import re
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
DECK = json.loads((ROOT / "deck.json").read_text(encoding="utf-8"))
NAT = ROOT / "assets" / "native"
OUT = ROOT / "out" / "kp_slides"
FD = Path(os.path.expandvars(r"%LOCALAPPDATA%\Microsoft\Windows\Fonts"))
PX = 144                                   # 1인치 = 144px → 13.333in = 1920px
W, H = int(13.333 * PX), int(7.5 * PX)
PT = PX / 72


def font(f, pt):
    return ImageFont.truetype(str(FD / f), int(pt * PT))


F_H = lambda pt: font("Paperlogy-8ExtraBold.ttf", pt)        # noqa: E731
F_N = lambda pt: font("WantedSans-ExtraBlack.ttf", pt)       # noqa: E731
F_P = lambda pt: font("Galmuri11-Bold.ttf", pt)              # noqa: E731
F_L = lambda pt: font("KoPub Dotum Light.ttf", pt)           # noqa: E731
F_M = lambda pt: font("KoPub Dotum Medium.ttf", pt)          # noqa: E731
F_B = lambda pt: font("KoPub Dotum Bold.ttf", pt)            # noqa: E731
C = {"ink": "#0F1522", "paper": "#F2F3EE", "lime": "#D2F54A", "limeD": "#45700A", "coral": "#FF6B45", "coralD": "#C93C1B"}
TONE = {True: dict(bg=C["ink"], line="#2A3448", kicker="#AEB6C4", em=C["lime"], foot="#8791A4", todo="#34405C", label="#8791A4", title="#FFFFFF", brand=C["lime"]),
        False: dict(bg=C["paper"], line="#D5D8CE", kicker="#5E6676", em=C["coralD"], foot="#5E6676", todo="#D5D8CE", label="#868C98", title=C["ink"], brand=C["limeD"])}
PARTS = DECK.get("parts", ["어둠", "퀘스트", "엔진", "레이드", "정화"])


def I(v):
    return int(round(v * PX))


def hexpoly(x, y, w, h, dx=0, dy=0):
    a = h / 2 * 0.577 * (w / h) if False else min(w * 0.25, h * 0.577)   # PowerPoint 육각 기본 조정값(adj 25000)과 비슷하게
    a = w * 0.25 if w * 0.25 < h else h * 0.5
    return [(I(x + a + dx), I(y + dy)), (I(x + w - a + dx), I(y + dy)), (I(x + w + dx), I(y + h / 2 + dy)),
            (I(x + w - a + dx), I(y + h + dy)), (I(x + a + dx), I(y + h + dy)), (I(x + dx), I(y + h / 2 + dy))]


def ctext(d, box, s, f, fill):
    x, y, w, h = box
    bb = d.textbbox((0, 0), s, font=f)
    d.text((I(x) + (I(w) - (bb[2] - bb[0])) / 2 - bb[0], I(y) + (I(h) - (bb[3] - bb[1])) / 2 - bb[1]), s, font=f, fill=fill)


def runs(d, x, y, h, text, f, base, em):
    cx = I(x)
    bb = d.textbbox((0, 0), "가", font=f)
    ty = I(y) + (I(h) - (bb[3] - bb[1])) / 2 - bb[1]
    for part in re.split(r"(\[\[.*?\]\])", text):
        if not part:
            continue
        col = em if part.startswith("[[") else base
        s = part[2:-2] if part.startswith("[[") else part
        d.text((cx, ty), s, font=f, fill=col)
        cx += d.textlength(s, font=f)


def frame(sl, no):
    dark = bool(sl.get("dark"))
    t = TONE[dark]
    im = Image.new("RGB", (W, H), t["bg"])
    d = ImageDraw.Draw(im)
    if sl["type"] == "full":
        kp = NAT / f"{sl['comp']}_kp.png"
        if kp.exists():
            k = Image.open(kp).convert("RGBA").resize((W, H), Image.LANCZOS)
            im.paste(k, (0, 0), k)
        return im
    # 단계 배지
    x, y, w, h = 0.6, 0.34, 1.34, 0.98
    d.polygon(hexpoly(x, y, w, h, 0.035, 0.05), fill="#000000" if dark else C["ink"])
    d.polygon(hexpoly(x, y, w, h), fill=C["lime"], outline=C["ink"], width=3)
    stage, name = sl.get("tag", ["", PARTS[sl.get("part", 1) - 1]])
    ctext(d, (x + 0.12, y + 0.13, w - 0.24, 0.24), stage, F_P(10.5), C["ink"])
    ctext(d, (x + 0.06, y + 0.38, w - 0.12, 0.48), name, F_H(19 if len(name) > 2 else 23), C["ink"])
    # 키커 · 제목
    hx = 0.6 + 1.34 + 0.26
    if sl.get("kicker"):
        d.rounded_rectangle([I(hx), I(0.39), I(hx + 0.3), I(0.61)], radius=I(0.05), fill=C["coral"])
        d.polygon([(I(hx + 0.05), I(0.6)), (I(hx + 0.13), I(0.6)), (I(hx + 0.03), I(0.68))], fill=C["coral"])
        ctext(d, (hx, 0.39, 0.3, 0.22), "?", F_H(11), "#FFFFFF")
        runs(d, hx + 0.4, 0.36, 0.3, sl["kicker"], F_L(13.5), t["kicker"], t["kicker"])
    em = t["em"] if dark else (C["coralD"] if sl.get("part", 0) == 1 else C["limeD"])
    if sl.get("em"):
        em = "#" + DECK["colors"].get(sl["em"], sl["em"]).lstrip("#")
    if sl.get("title"):
        runs(d, hx, 0.72, 0.62, sl["title"], F_H(26), t["title"], em)
    # 반딧불 HUD
    cur = sl.get("part", 0)
    cw, ch, gap, x0, yy = 0.4, 0.3, 0.1, 8.0, 0.4
    for i, nm in enumerate(PARTS):
        k = i + 1
        xx = x0 + i * (cw + gap)
        lit, isc = k <= cur, k == cur
        d.polygon(hexpoly(xx, yy, cw, ch), fill=C["lime"] if lit else t["bg"], outline=C["coral"] if isc else (C["lime"] if lit else t["todo"]), width=4 if isc else 2)
        ctext(d, (xx - 0.12, 0.15, cw + 0.24, 0.22), nm, F_B(9.5) if isc else F_M(9.5), ("#FFFFFF" if dark else C["ink"]) if isc else t["label"])
    lx = x0 + len(PARTS) * (cw + gap) + 0.06
    d.text((I(lx), I(0.17)), "밝힌 칸", font=F_P(9), fill=t["label"])
    d.text((I(lx), I(0.39)), f"{max(0, cur)}/{len(PARTS)}", font=F_P(17), fill=C["lime"] if dark else C["limeD"])
    # 본문 장면
    kp = NAT / f"{sl['comp']}_kp.png"
    if kp.exists():
        k = Image.open(kp).convert("RGBA")
        bw = I(12.133)
        k = k.resize((bw, int(bw * k.height / k.width)), Image.LANCZOS)
        im.paste(k, (I(0.6), I(1.68)), k)
    # 바닥
    d.line([I(0.6), I(6.98), I(12.733), I(6.98)], fill=t["line"], width=2)
    runs(d, 0.6, 7.05, 0.26, DECK.get("brand", "줍파민"), F_H(11), t["brand"], t["brand"])
    runs(d, 1.5, 7.05, 0.26, f"{DECK.get('crumbTitle', '')}  ▸  {sl.get('crumb', '')}", F_M(9), t["foot"], t["foot"])
    pg = f"{no:02d} / {len(DECK['slides'])}"
    f = F_N(10)
    d.text((I(13.333 - 0.6 - 2.6) - d.textlength(pg, font=f), I(7.07)), pg, font=f, fill=t["foot"])
    tm = DECK.get("team", "")
    f = F_B(9)
    d.text((I(12.733) - d.textlength(tm, font=f), I(7.08)), tm, font=f, fill=t["foot"])
    return im


def main(names, sheet):
    OUT.mkdir(parents=True, exist_ok=True)
    made = []
    for no, sl in enumerate(DECK["slides"], 1):
        if names and sl.get("comp") not in names:
            continue
        p = OUT / f"{no:02d}_{sl['comp']}.png"
        frame(sl, no).save(p)
        made.append(p)
        print("미리보기", p)
    if sheet:
        for old in (ROOT / "out").glob("kp_sheet_*.jpg"):
            old.unlink()
        for k in range(0, len(made), 4):
            sh = Image.new("RGB", (2000, 1135), "#888")
            for j, f in enumerate(made[k:k + 4]):
                sh.paste(Image.open(f).convert("RGB").resize((995, 560)), ((j % 2) * 1005, (j // 2) * 570))
            sh.save(ROOT / "out" / f"kp_sheet_{k // 4 + 1}.jpg", quality=88)
            print("모아보기", ROOT / "out" / f"kp_sheet_{k // 4 + 1}.jpg")


if __name__ == "__main__":
    getattr(sys.stdout, "reconfigure", lambda **k: None)(encoding="utf-8")
    main([a for a in sys.argv[1:] if not a.startswith("-")], "--sheet" in sys.argv)
