"""운영 앱 구청 화면(/report/gu?p=month)만 다시 찍어 docs/screens/live/gu_full.jpg 를 바꿈.
기획안 3쪽 그림(deck/comps/f02_screens.html)이 이 파일을 씀. 운영 DB 에 아무것도 쓰지 않음
(capture-screens.ts 는 놀이 기록을 운영 DB 에 남기므로 구청 화면만 바꿀 때는 이것을 씀).
운영 암호는 루트 .env.local 의 ADMIN_PASSCODE 를 읽어 쓰고 화면에 찍지 않음.
쓰는 법(저장소 맨 위에서): python -I -X utf8 app/scripts/capture-gu.py . [주소]
필요: pip 의 playwright(chromium 설치), Pillow"""
import sys, re, tempfile
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(sys.argv[1])
BASE = sys.argv[2] if len(sys.argv) > 2 else "https://jupamin.vercel.app"
OUT = ROOT / "docs" / "screens" / "live"
env = (ROOT / ".env.local").read_text(encoding="utf-8")
ADMIN = re.search(r"^ADMIN_PASSCODE=(.*)$", env, re.M).group(1).strip().strip('"').strip("'")
TMP = Path(tempfile.mkdtemp(prefix="capture_gu_"))

with sync_playwright() as pw:
    br = pw.chromium.launch()
    ctx = br.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=2)
    d = ctx.new_page()
    d.goto(f"{BASE}/shop?s=S03")
    d.evaluate("(c) => sessionStorage.setItem('jupamin-admin', c)", ADMIN)
    d.goto(f"{BASE}/report/gu?p=month")
    d.wait_for_selector('[data-testid="gu-page"][data-ready="1"]', timeout=30_000)
    d.wait_for_timeout(3500)
    body = d.inner_text("body")
    print("청소과" in body, "청소행정과" in body)
    d.screenshot(path=str(TMP / "gu.png"))
    d.screenshot(path=str(TMP / "gu_full.png"), full_page=True)
    br.close()

for name in ["gu_full"]:   # 기획안 3쪽(f02_screens.html)이 쓰는 것은 gu_full 하나
    old = Image.open(OUT / f"{name}.jpg")
    im = Image.open(TMP / f"{name}.png").convert("RGB")
    print(name, "old", old.size, "png", im.size)
    if name == "gu_full":
        w = old.size[0]
        im = im.resize((w, round(im.size[1] * w / im.size[0])), Image.LANCZOS)
    else:  # 위쪽 화면을 옛 비율 그대로 잘라 같은 크기로
        ow, oh = old.size
        cw = im.size[0]; ch = round(cw * oh / ow)
        im = im.crop((0, 0, cw, min(ch, im.size[1]))).resize((ow, oh), Image.LANCZOS)
    im.save(OUT / f"{name}.jpg", quality=88)
    print(name, "saved", im.size)
