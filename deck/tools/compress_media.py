"""pptx 안 그림을 장표에 놓인 크기에 맞게 줄인다(기본 220ppi). 파일 이름·위치·잘라내기는 그대로.

  python -I tools/compress_media.py deck.pptx [--ppi 220]

- assets/keep 에 넣은 그림(공공누리 제4유형처럼 변형 금지인 사진)은 원본 그대로 둔다(바이트가 같으면 건너뜀).
- 더 커지거나 거의 안 줄면 원래 것을 둔다. 늘리지 않는다.
"""
import hashlib
import io
import math
import os
import sys
import tempfile
import zipfile
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from media_report import need_px, placements  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
KEEP = {hashlib.md5(p.read_bytes()).hexdigest() for p in (ROOT / "assets" / "keep").glob("*") if p.is_file()}
MIN_SIDE = 160


def shrink(data, inch, ppi):
    im = Image.open(io.BytesIO(data))
    fmt = im.format
    im.load()
    w, h = im.size
    tw = max(math.ceil(inch * ppi), 1) if inch else w
    if tw * h / w < MIN_SIDE and h > MIN_SIDE:
        tw = math.ceil(MIN_SIDE * w / h)
    if tw < MIN_SIDE and w > MIN_SIDE:
        tw = MIN_SIDE
    if tw < w * 0.9:
        im = im.resize((tw, max(1, round(h * tw / w))), Image.LANCZOS)
    buf = io.BytesIO()
    if fmt == "PNG":
        if im.mode == "RGBA" and im.getchannel("A").getextrema()[0] == 255:
            im = im.convert("RGB")   # 투명한 곳이 없으면 알파 채널을 뺀다
        if im.mode == "P":
            im = im.convert("RGBA")
        im.save(buf, "PNG", optimize=True)
    elif fmt == "JPEG":
        if im.mode not in ("RGB", "L"):
            im = im.convert("RGB")
        im.save(buf, "JPEG", quality=88, optimize=True, progressive=True)
    else:
        return None
    out = buf.getvalue()
    return out if len(out) < len(data) * 0.95 else None


def main(path, ppi=220):
    src = zipfile.ZipFile(path)
    pl = placements(src)
    before = after = 0
    fd, tmp = tempfile.mkstemp(suffix=".pptx", dir=Path(path).parent)
    os.close(fd)
    changed = kept = 0
    with zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as dst:
        for info in src.infolist():
            data = src.read(info.filename)
            if info.filename.startswith("ppt/media/") and info.filename in pl:
                before += len(data)
                if hashlib.md5(data).hexdigest() in KEEP:
                    kept += 1
                else:
                    try:
                        im = Image.open(io.BytesIO(data))
                        inch = need_px(im.width, im.height, pl[info.filename])
                        new = shrink(data, inch, ppi)
                    except Exception as e:   # 읽을 수 없는 형식(emf 등)은 그대로
                        print("  건너뜀", info.filename, e)
                        new = None
                    if new:
                        data = new
                        changed += 1
                after += len(data)
            ct = zipfile.ZIP_STORED if info.filename.endswith((".jpg", ".jpeg", ".png")) else zipfile.ZIP_DEFLATED
            dst.writestr(info, data, compress_type=ct)
    src.close()
    os.replace(tmp, path)
    print(f"그림 {changed}개 줄임, 원본 유지 {kept}개: {before/1e6:.1f}MB → {after/1e6:.1f}MB ({ppi}ppi)")


if __name__ == "__main__":
    getattr(sys.stdout, "reconfigure", lambda **k: None)(encoding="utf-8")
    a = sys.argv[1:]
    ppi = int(a[a.index("--ppi") + 1]) if "--ppi" in a else 220
    main(a[0], ppi)
