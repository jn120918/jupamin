# -*- coding: utf-8 -*-
"""기획안에 넣는 그림 두 장을 렌더한다.

    python -I form/render_rep.py

  deck/comps/f01_rep.html     (1280x480, 3배)  → form/img/rep_main.png    대표 이미지
  deck/comps/f02_screens.html (1600x560, 2배)  → form/img/app_screens.png 실제 작동 화면(docs/screens/live, app/scripts/capture-*.ts 로 찍음)
"""
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
COMPS = ROOT / "deck" / "comps"
IMG = ROOT / "form" / "img"
JOBS = [("f01_rep.html", 1280, 480, 3, "rep_main.png", 7), ("f02_screens.html", 1600, 560, 2, "app_screens.png", 0)]


def main():
    IMG.mkdir(exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch()
        for src, w, h, k, out, icons in JOBS:
            page = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=k)
            page.goto((COMPS / src).as_uri(), wait_until="networkidle")
            page.evaluate("document.fonts.ready")
            if icons:
                page.wait_for_function(f"document.querySelectorAll('svg.lucide').length >= {icons}", timeout=15000)
            page.wait_for_timeout(300)
            page.locator("#stage").screenshot(path=str(IMG / out))
            page.close()
            print("saved", IMG / out)
        b.close()


if __name__ == "__main__":
    main()
