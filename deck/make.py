"""발표 PPT 한 번에 만들기.

  python -I make.py              바뀐 장면만 다시 변환하고 전체를 만든다
  python -I make.py --extract    장면을 전부 다시 변환한다
  python -I make.py --no-ppt     PowerPoint 없이 뼈대+장면까지만(out/injected.pptx) — 빠른 확인용

순서: 장면 HTML → 도형 목록(JSON) → 뼈대(node build.js) → 장면 넣기 → 글자 투명 윤곽선 → 그림 압축
     → PowerPoint로 글꼴 포함 저장 + 장별 PNG → 파일 검사(있으면) → 4장씩 모아보기(out/sheet_N.jpg)
결과: deck.json 의 "file" 이름(없으면 폴더 이름).pptx — 이 폴더 안
"""
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
import os
DECK_FILE = os.environ.get("DECK_JSON", "deck.json")
DECK = json.loads((ROOT / DECK_FILE).read_text(encoding="utf-8"))
FINAL = ROOT / f"{DECK.get('file') or ROOT.name}.pptx"
_HITS = sorted(Path.home().glob(".claude/skills/synced/*/pptx/scripts/office/validate.py"))
VALIDATE = _HITS[0] if _HITS else None   # Claude pptx 스킬의 파일 검사기(없으면 건너뜀)


def run(cmd):
    print("$", " ".join(str(c) for c in cmd), flush=True)
    r = subprocess.run(cmd, cwd=ROOT, text=True, encoding="utf-8", errors="replace", capture_output=True)
    out = (r.stdout or "") + (r.stderr or "")
    print(out.strip()[-3000:], flush=True)
    if r.returncode:
        sys.exit(f"실패: {' '.join(str(c) for c in cmd[:3])}")
    return out


def stale_comps(force):
    names = sorted({s["comp"] for s in DECK.get("slides", []) if s.get("comp")})
    missing = [n for n in names if not (ROOT / "comps" / f"{n}.html").exists()]
    if missing:
        sys.exit(f"장면 파일이 없음: {', '.join(f'comps/{n}.html' for n in missing)}")
    if force:
        return names
    out = []
    for n in names:
        j = ROOT / "assets" / "native" / f"{n}.json"
        newest = max(p.stat().st_mtime for p in [ROOT / "comps" / f"{n}.html", ROOT / "comps" / "kit.css", ROOT / "comps" / "kit.js",
                                                  ROOT / "assets" / "iso" / "anchors.js"] if p.exists())
        if not j.exists() or j.stat().st_mtime < newest:
            out.append(n)
    return out


def sheets():
    from PIL import Image
    pngs = sorted((ROOT / "out" / "png").glob("s*.png"))
    for old in (ROOT / "out").glob("sheet_*.jpg"):
        old.unlink()
    for k in range(0, len(pngs), 4):
        sheet = Image.new("RGB", (2000, 1135), "#888")
        for j, f in enumerate(pngs[k:k + 4]):
            im = Image.open(f).convert("RGB").resize((995, 560))
            sheet.paste(im, ((j % 2) * 1005, (j // 2) * 570))
        sheet.save(ROOT / "out" / f"sheet_{k // 4 + 1}.jpg", quality=88)
    return len(pngs)


if __name__ == "__main__":
    getattr(sys.stdout, "reconfigure", lambda **k: None)(encoding="utf-8")
    todo = stale_comps("--extract" in sys.argv)
    if todo:
        run([sys.executable, "-I", "tools/glass.py", *todo])                         # 유리 카드 밑 흐린 사진 조각 굽기
        run([sys.executable, "-I", "tools/native.py", "extract", *todo])
    run(["node", "build.js"])
    run([sys.executable, "-I", "tools/native.py", "inject", "out/skeleton.pptx", "out/comp_map.json", "out/injected.pptx"])
    run([sys.executable, "-I", "tools/text_outline.py", "out/injected.pptx"])
    run([sys.executable, "-I", "tools/compress_media.py", "out/injected.pptx"])
    if "--no-ppt" in sys.argv:
        print("완료(PowerPoint 단계 생략):", ROOT / "out" / "injected.pptx")
        sys.exit(0)
    ps = ["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File"]
    run([*ps, str(ROOT / "tools" / "close_if_saved.ps1"), "-Names", FINAL.name])   # 같은 이름 덱이 열려 있으면 닫기(수정 중이면 멈춤)
    run([*ps, str(ROOT / "tools" / "finish.ps1"), "-In", str(ROOT / "out" / "injected.pptx"), "-Out", str(FINAL),
         "-PngDir", str(ROOT / "out" / "png"), "-Width", "2000"])
    if VALIDATE:
        run([sys.executable, str(VALIDATE), str(FINAL)])
    else:
        print("파일 검사 건너뜀: pptx 스킬 검사기(validate.py)가 이 PC에 없음")
    n = sheets()
    print(f"완료: {FINAL}  ({n}장, 모아보기 out/sheet_*.jpg)")
