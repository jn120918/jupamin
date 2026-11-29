# -*- coding: utf-8 -*-
"""구청 대시보드(/report/gu)용 고정 자료 → app/public/data/gu_context.json

    python -I pipeline/build_gu.py

- 가로휴지통: build_risk.py 의 BINS_KONDAE(가로휴지통 설치정보 OA-15069, 2025.11 — 건대 일대 5곳, 도로명 주소를 같은 주소 음식점 좌표로 근사)
  를 EPSG:5174 → WGS84 로 바꿔 넣는다. 위험 지수의 '휴지통 300m 밖 ×1.2' 와 같은 점들이다.
- 민원 기준선: 서울시 스마트 불편신고 분야별 신고 현황(OA-12051, 서울 전체)의 '청소' 분야 최근 12개월.
  자치구·구역 단위 쓰레기 민원은 공개 자료에 없어 광진구 자료 연동 후 실증 전후 비교(기획안 KPI)로 둔다.
"""
import csv
import json
import sys
from pathlib import Path

from pyproj import Transformer

sys.stdout.reconfigure(encoding="utf-8")
ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
OUT = ROOT / "app" / "public" / "data" / "gu_context.json"

# build_risk.py 와 같은 값(바꾸면 둘 다)
BINS_KONDAE = [(206135.1, 448605.5), (206241.8, 448715.1), (206262.0, 448790.0), (206270.0, 448850.0), (206217.4, 448506.2)]
TO_WGS = Transformer.from_crs(5174, 4326, always_xy=True)


def rows(path):
    raw = path.read_bytes()
    for enc in ("utf-8-sig", "cp949"):
        try:
            return list(csv.reader(raw.decode(enc).splitlines()))
        except UnicodeDecodeError:
            continue
    raise ValueError(path)


def main():
    bins = []
    for i, (x, y) in enumerate(BINS_KONDAE, 1):
        lng, lat = TO_WGS.transform(x, y)
        bins.append({"id": f"LB{i}", "lng": round(lng, 6), "lat": round(lat, 6)})

    src = RAW / "complaints_field_2026_07.csv"
    r = rows(src)
    head = r[0]
    ci = head.index("청소")
    data = [x for x in r[1:] if len(x) > ci and x[0].strip().isdigit()]
    clean = [{"ym": f"{int(x[0])}-{int(x[1]):02d}", "n": int(x[ci].replace(",", ""))} for x in data[-12:]]

    out = {
        "bins": bins,
        "binsSource": "가로휴지통 설치정보(OA-15069, 2025.11) — 건대 일대 5곳, 도로명 주소를 같은 주소 음식점 좌표로 근사",
        "cleanComplaints": clean,
        "cleanSource": "서울시 스마트 불편신고 분야별 신고 현황(OA-12051) — 서울 전체 '청소' 분야, 월별",
    }
    OUT.write_text(json.dumps(out, ensure_ascii=False), encoding="utf-8")
    print("휴지통", len(bins), "곳:", bins[0], "…")
    print("청소 민원", clean[0], "…", clean[-1])
    print("→", OUT)


if __name__ == "__main__":
    main()
