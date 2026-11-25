"""모든 글자에 '투명 윤곽선'을 넣는다 — 글씨 깨짐(계단 현상) 방지.

PowerPoint는 윤곽선이 있는 글자를 도형처럼 매끄럽게(안티에일리어싱) 그린다.
윤곽선은 흰색·투명도 100%라 눈에는 보이지 않는다.

  python -I tools/text_outline.py <in.pptx> [<out.pptx>]   (out을 빼면 제자리 수정)

처리 범위: ppt/slides·slideLayouts·slideMasters 의 모든 <a:rPr>·<a:endParaRPr> 첫 자식으로 <a:ln> 추가,
rPr이 없는 <a:r>·<a:fld>에는 rPr을 만들어 넣는다. 이미 <a:ln>이 있으면 그대로 둔다(여러 번 돌려도 같음).
"""
import re
import sys
import zipfile
from pathlib import Path

LN = '<a:ln w="9525"><a:solidFill><a:srgbClr val="FFFFFF"><a:alpha val="0"/></a:srgbClr></a:solidFill></a:ln>'
TARGET = re.compile(r"^ppt/(slides|slideLayouts|slideMasters)/[^/]+\.xml$")


def fix(xml: str) -> tuple[str, int]:
    n = 0

    def self_closing(m):
        nonlocal n
        n += 1
        return f"<{m.group(1)}{m.group(2) or ''}>{LN}</{m.group(1)}>"
    xml = re.sub(r"<(a:rPr|a:endParaRPr)(\s[^>]*?)?/>", self_closing, xml)

    out, pos = [], 0
    for m in re.finditer(r"<(?:a:rPr|a:endParaRPr)(?:\s[^>]*?)?(?<!/)>", xml):
        out.append(xml[pos:m.end()])
        if not xml.startswith("<a:ln", m.end()):
            out.append(LN)
            n += 1
        pos = m.end()
    out.append(xml[pos:])
    xml = "".join(out)

    def bare(m):
        nonlocal n
        n += 1
        return f"{m.group(1)}<a:rPr>{LN}</a:rPr><a:t>"
    xml = re.sub(r"(<a:r>)<a:t>", bare, xml)
    xml = re.sub(r"(<a:fld [^>]*>)<a:t>", bare, xml)
    return xml, n


def main(src: Path, dst: Path) -> None:
    tmp = dst.with_name(dst.stem + ".outline_tmp.pptx")
    total = 0
    with zipfile.ZipFile(src) as zi, zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as zo:
        for item in zi.infolist():
            data = zi.read(item.filename)
            if TARGET.match(item.filename):
                x, k = fix(data.decode("utf-8"))
                total += k
                data = x.encode("utf-8")
            zo.writestr(item, data)
    tmp.replace(dst)
    print(f"투명 윤곽선 {total}곳 → {dst.name}")


if __name__ == "__main__":
    a = [Path(p) for p in sys.argv[1:]]
    main(a[0], a[1] if len(a) > 1 else a[0])
