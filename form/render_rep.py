# -*- coding: utf-8 -*-
"""대표 이미지 장면(deck/comps/f01_rep.html, 1280x480)을 3배로 렌더해 form/img/rep_main.png 로 저장한다.

    python -I form/render_rep.py
"""
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "deck" / "comps" / "f01_rep.html"
OUT = ROOT / "form" / "img" / "rep_main.png"


def main():
    OUT.parent.mkdir(exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch()
        page = b.new_page(viewport={"width": 1280, "height": 480}, device_scale_factor=3)
        page.goto(SRC.as_uri(), wait_until="networkidle")
        page.evaluate("document.fonts.ready")
        page.wait_for_function("document.querySelectorAll('svg.lucide').length >= 7", timeout=15000)
        page.wait_for_timeout(300)
        page.locator("#stage").screenshot(path=str(OUT))
        b.close()
    print("saved", OUT)


if __name__ == "__main__":
    main()
