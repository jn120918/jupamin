# -*- coding: utf-8 -*-
"""골목 리턴 루프(쿠폰)용 시연 가게 고르기 → JSON 출력(app/src/lib/shops.ts 에 옮겨 적는다)

    python -I pipeline/build_shops.py

- 위치·업종·골목은 실제: 일반음식점 인허가(OA-23056, 2026.11.24 영업 중)에서 수거함이 있는 핵심 골목 4곳
  (동일로22길·아차산로33길·능동로19길·능동로13길)마다 수거함 칸(그 골목에서 위험이 가장 높은 칸 — db.py seed_bins 와 같은 기준)에
  가장 가까운 가게 2곳(밤 술집 1 + 그 밖 1).
- 이름은 가상: 아래 NAMES 를 쓰고, 서울 전체 일반·휴게음식점 인허가 상호(띄어쓰기 무시)와 겹치면 멈춘다. 실제 상호는 출력하지 않는다.
"""
import csv
import json
import math
import sys
from pathlib import Path

from pyproj import Transformer

sys.stdout.reconfigure(encoding="utf-8")
ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
RISK = ROOT / "app" / "public" / "data" / "risk.geojson"
TO_WGS = Transformer.from_crs(5174, 4326, always_xy=True)
ROADS = ["동일로22길", "아차산로33길", "능동로19길", "능동로13길"]
NIGHT = {"호프/통닭", "정종/대포집/소주방", "감성주점", "라이브카페"}
# 가상 상호(골목 순서대로 2개씩: 밤 술집, 그 밖 — 실제 업종에 맞춘 이름)
NAMES = ["반딧불 포차", "도깨비 이자카야", "골목끝 호프", "새벽두시 국밥", "달마중 호프", "별밤 꼬치", "야장연구소", "한잔골목 치킨"]
KIND = {"호프/통닭": "호프", "정종/대포집/소주방": "소주방", "감성주점": "주점", "라이브카페": "주점", "한식": "한식", "분식": "분식",
        "경양식": "양식", "일식": "일식", "중국식": "중식", "통닭(치킨)": "치킨", "기타": "음식점", "까페": "카페"}


def rows(path):
    raw = path.read_bytes()
    for enc in ("utf-8-sig", "cp949"):
        try:
            return list(csv.DictReader(raw.decode(enc).splitlines()))
        except UnicodeDecodeError:
            continue
    raise ValueError(path)


def norm(s):
    return "".join(s.split())


def main():
    general = rows(RAW / "food_general_active.csv")
    rest = rows(RAW / "food_rest_active.csv")
    taken = {norm(r["사업장명"]) for r in general + rest if r.get("사업장명")}
    clash = [n for n in NAMES if norm(n) in taken]
    if clash:
        raise SystemExit(f"실제 상호와 겹침: {clash}")

    # 골목마다 수거함 칸 = 그 골목에서 기본 위험(b)이 가장 높은 건대 칸의 가운데
    fc = json.loads(RISK.read_text(encoding="utf-8"))
    anchor = {}
    for f in fc["features"]:
        p = f["properties"]
        if p["area"] != "kondae" or p.get("road") not in ROADS:
            continue
        if p["road"] not in anchor or p["b"] > anchor[p["road"]][0]:
            ring = f["geometry"]["coordinates"][0][:-1]
            anchor[p["road"]] = (p["b"], sum(x for x, _ in ring) / len(ring), sum(y for _, y in ring) / len(ring), p["id"])

    out, i = [], 0
    for road in ROADS:
        _, ax, ay, cell = anchor[road]
        cands = []
        for r in general:
            addr = r.get("도로명주소") or ""
            if "광진구" not in addr or f" {road} " not in f" {addr} ".replace(",", " "):
                continue
            try:
                x, y = float(r["좌표정보(X)"]), float(r["좌표정보(Y)"])
            except ValueError:
                continue
            lng, lat = TO_WGS.transform(x, y)
            d = math.hypot((lng - ax) * 88000, (lat - ay) * 111000)
            cands.append((d, r["업태구분명"], lng, lat))
        cands.sort()
        night = next(c for c in cands if c[1] in NIGHT)
        other = next(c for c in cands if c[1] not in NIGHT and c[1] != "편의점")
        for d, kind, lng, lat in (night, other):
            out.append({"id": f"S{i + 1:02d}", "name": NAMES[i], "road": road, "kind": KIND.get(kind, "음식점"), "uptae": kind,
                        "lng": round(lng, 6), "lat": round(lat, 6), "binCell": cell, "fromBinM": round(d)})
            i += 1
    print(json.dumps(out, ensure_ascii=False, indent=1))
    print(f"# 가상 상호 {len(NAMES)}개 모두 서울 인허가 상호 {len(taken):,}개와 겹치지 않음", file=sys.stderr)


if __name__ == "__main__":
    main()
