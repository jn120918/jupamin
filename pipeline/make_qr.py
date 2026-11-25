# -*- coding: utf-8 -*-
"""시연용 수거함 인증 QR 만들기 — 휴대폰 기본 카메라로 찍으면 /bin/{id}?t={서명} 이 열린다.

    python -I pipeline/make_qr.py                      # 운영 주소(https://jupamin.vercel.app)
    python -I pipeline/make_qr.py --base http://localhost:3100

서명 t = HMAC-SHA256(수거함별 비밀값 bins.secret, "jupamin-bin:{id}") 앞 24자리 — 서버(app/src/lib/bin-token.ts)와 같은 규칙.
출력(git 제외 — 서명이 들어 있음):
  bins/qr/{id}_{골목}.png     수거함에 붙일 QR 카드(골목 이름 · 줍파민 표기)
  bins/print_sheet.png        A4 한 장에 4개
  bins/bins.local.json        테스트용 경로 목록(id, label, cell_id, path)
"""
import argparse
import hashlib
import hmac
import json
import sys
from pathlib import Path

import qrcode
from PIL import Image, ImageDraw, ImageFont

sys.stdout.reconfigure(encoding="utf-8")
sys.path.insert(0, str(Path(__file__).resolve().parent))
import db  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "bins"
INK, LIME = (15, 21, 34), (210, 245, 74)


def token(secret: str, bin_id: str) -> str:
    return hmac.new(secret.encode(), f"jupamin-bin:{bin_id}".encode(), hashlib.sha256).hexdigest()[:24]


def font(size, bold=True):
    for f in ("C:/Windows/Fonts/malgunbd.ttf" if bold else "C:/Windows/Fonts/malgun.ttf", "C:/Windows/Fonts/malgun.ttf"):
        try:
            return ImageFont.truetype(f, size)
        except OSError:
            continue
    return ImageFont.load_default()


def card(bin_id, label, url):
    W, H = 900, 1200
    im = Image.new("RGB", (W, H), INK)
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((40, 40, W - 40, 150), radius=24, fill=LIME)
    d.text((W // 2, 95), "줍파민 수거함", font=font(54), fill=INK, anchor="mm")
    q = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, box_size=12, border=2)
    q.add_data(url)
    q.make(fit=True)
    qi = q.make_image(fill_color="black", back_color="white").convert("RGB").resize((640, 640), Image.NEAREST)
    im.paste(qi, ((W - 640) // 2, 200))
    d.text((W // 2, 905), label, font=font(76), fill=(255, 255, 255), anchor="mm")
    d.text((W // 2, 990), f"수거함 {bin_id} · 버리고 휴대폰 카메라로 찍으세요", font=font(34, False), fill=(180, 188, 203), anchor="mm")
    d.text((W // 2, 1060), "줍기 인증 → 골목 칸이 반딧불처럼 켜져요", font=font(34, False), fill=LIME, anchor="mm")
    return im


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="https://jupamin.vercel.app")
    a = ap.parse_args()
    (OUT / "qr").mkdir(parents=True, exist_ok=True)
    with db.connect() as conn, conn.cursor() as cur:
        cur.execute("select id, label, cell_id, secret from public.bins order by id")
        bins = cur.fetchall()
    rows, cards = [], []
    for bin_id, label, cell_id, secret in bins:
        path = f"/bin/{bin_id}?t={token(secret, bin_id)}"
        im = card(bin_id, label, a.base.rstrip("/") + path)
        im.save(OUT / "qr" / f"{bin_id}_{label}.png")
        cards.append(im)
        rows.append({"id": bin_id, "label": label, "cell_id": cell_id, "path": path})
    sheet = Image.new("RGB", (2480, 3508), (255, 255, 255))   # A4 300dpi
    for i, im in enumerate(cards[:4]):
        x, y = 140 + (i % 2) * 1140, 260 + (i // 2) * 1580
        sheet.paste(im.resize((1050, 1400)), (x, y))
    sheet.save(OUT / "print_sheet.png")
    (OUT / "bins.local.json").write_text(json.dumps({"base": a.base, "bins": rows}, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"QR {len(rows)}개 → bins/qr/, 인쇄용 bins/print_sheet.png, 경로 bins/bins.local.json (주소 {a.base})")


if __name__ == "__main__":
    main()
