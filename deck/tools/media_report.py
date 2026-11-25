"""pptx 안 그림마다 실제 픽셀과 장표에 놓인 크기를 비교한다. 사용: python -I tools/media_report.py deck.pptx"""
import io
import re
import sys
import zipfile
from collections import defaultdict

from PIL import Image

EMU = 914400


def placements(z):
    """그림 파일 → [(표시 너비 inch, 표시 높이 inch, 잘라낸 비율 l,t,r,b)] (슬라이드·레이아웃·마스터 전부)"""
    out = defaultdict(list)
    for n in z.namelist():
        m = re.match(r"ppt/(slides|slideLayouts|slideMasters)/([^/]+)\.xml$", n)
        if not m:
            continue
        rels = z.read(f"ppt/{m.group(1)}/_rels/{m.group(2)}.xml.rels").decode("utf-8")
        rid = {a: b for a, b in re.findall(r'Id="([^"]+)"[^>]*Target="([^"]+)"', rels)}
        rid.update({a: b for b, a in re.findall(r'Target="([^"]+)"[^>]*Id="([^"]+)"', rels)})
        x = z.read(n).decode("utf-8")
        for pic in re.findall(r"<p:pic>.*?</p:pic>", x, re.S):
            e = re.search(r'r:embed="([^"]+)"', pic)
            ext = re.search(r'<a:ext cx="(\d+)" cy="(\d+)"', pic)
            if not (e and ext):
                continue
            src = re.search(r"<a:srcRect([^/]*)/>", pic)
            crop = [0, 0, 0, 0]
            if src:
                for i, k in enumerate("ltrb"):
                    v = re.search(rf'\b{k}="(-?\d+)"', src.group(1))
                    crop[i] = int(v.group(1)) / 100000 if v else 0
            target = rid.get(e.group(1), "")
            name = "ppt/media/" + target.split("/")[-1]
            out[name].append((int(ext.group(1)) / EMU, int(ext.group(2)) / EMU, crop, n.split("/")[-1]))
    return out


def need_px(img_w, img_h, places):
    """표시 크기를 ppi 1로 볼 때 필요한 원본 픽셀(가로 기준). 잘라 쓴 그림은 잘린 비율만큼 더 필요."""
    best = 0.0
    for w_in, h_in, (l, t, r, b), _ in places:
        vis_w = max(1e-6, 1 - l - r)
        vis_h = max(1e-6, 1 - t - b)
        # 원본 전체 가로가 차지할 inch
        full_w_in = w_in / vis_w
        full_h_in = h_in / vis_h
        best = max(best, full_w_in, full_h_in * img_w / img_h)
    return best   # inch (원본 가로가 펼쳐지는 최대 길이)


if __name__ == "__main__":
    getattr(sys.stdout, "reconfigure", lambda **k: None)(encoding="utf-8")
    z = zipfile.ZipFile(sys.argv[1])
    pl = placements(z)
    rows, tot = [], 0
    for n in z.namelist():
        if not n.startswith("ppt/media/"):
            continue
        size = z.getinfo(n).file_size
        tot += size
        try:
            im = Image.open(io.BytesIO(z.read(n)))
            w, h, mode = im.width, im.height, im.mode
        except Exception:
            rows.append((size, n, "-", "-", "-", "-"))
            continue
        inch = need_px(w, h, pl.get(n, []))
        ppi = w / inch if inch else 0
        rows.append((size, n, f"{w}x{h}", mode, f"{inch:.2f}in", f"{ppi:.0f}ppi", len(pl.get(n, []))))
    rows.sort(reverse=True)
    print(f"media total {tot/1e6:.1f}MB, files {len(rows)}")
    for r in rows[:40]:
        print(f"{r[0]/1e6:6.2f}MB", *r[1:])
