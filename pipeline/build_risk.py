# -*- coding: utf-8 -*-
"""줍파민 쓰레기 위험 지수 v1 — 건대맛의거리·뚝섬한강공원, 한 변 40m 육각 칸 × 24시간.

    python -I pipeline/build_risk.py

입력 (원본은 git 제외, docs/06 8장 참고)
  data/raw/food_general_active.csv   일반음식점 인허가, 영업 중 (OA-23056, 2026.11.24 내려받음)
  data/raw/food_rest_active.csv      휴게음식점 인허가, 영업 중 (OA-23059, 2026.11.24)
  data/raw/shop_admdong.csv          상권분석 점포-행정동 (OA-22172) — 행정동 코드표
  data/raw/sdot_walk_sites.xlsx      S-DoT 유동인구 센서 위치 (OA-15964)
  data/raw/sdot_walk_2026-11-09.csv  S-DoT 유동인구 2026.11.9~15 (OA-15964)
  data/lp/*.csv                      행정동별 생활인구 2026.10 일별 (OA-23016, 서울시·KT)
  data/osm/ttukseom_park.geojson     뚝섬한강공원 경계 (© OpenStreetMap contributors, ODbL)

출력
  app/public/data/risk.geojson   칸 다각형(WGS84) + 속성 r0~r23(0~1)
  app/public/data/risk_meta.json 계산식·시간대 계수·출처

계산
  건대: 기본 b = 밤 술집×3 + 편의점×2 + 기타 음식점×0.3 (가장 가까운 휴지통이 300m 밖이면 ×1.2) — 예선 v0와 같음
  뚝섬: 기본 b = 1(공원 바닥값) + Σ 모임 지점 가중치 × exp(-거리/120m)
        모임 지점 = 공원 안 매점·편의점(2)·치킨/호프(3)·그 밖 업소(1), 뚝섬유원지역(3)
  시간대 계수 H(h): 건대 = 화양동 금·토 20~39세 생활인구(최댓값=1)와 화양동 S-DoT 실측(최댓값=1)의 평균
                    뚝섬 = 공원 안 S-DoT 센서 실측(금·토 평균, 최댓값=1)
  r(칸, h) = b × H(h) 를 구역별 최댓값으로 나눠 0~1
"""
import glob
import json
import math
import re
import sys
from datetime import date
from pathlib import Path

import pandas as pd
from pyproj import Transformer
from shapely.geometry import Point, Polygon, shape
from shapely.ops import transform as shp_transform

sys.stdout.reconfigure(encoding="utf-8")

ROOT = Path(__file__).resolve().parent.parent
RAW, LPD, OSM = ROOT / "data" / "raw", ROOT / "data" / "lp", ROOT / "data" / "osm"
OUT = ROOT / "app" / "public" / "data"

R = 40.0                                     # 육각 칸 한 변(m), flat-top
ORIGIN = (200000.0, 440000.0)                # 칸 번호 기준점(EPSG:5174) — 구역이 달라도 같은 격자
NIGHT = ["호프/통닭", "정종/대포집/소주방", "감성주점", "라이브카페"]
YOUTH = [f"{s} {a}" for s in ("남자", "여자") for a in ("20~24세", "25~29세", "30~34세", "35~39세")]
TO_WGS = Transformer.from_crs(5174, 4326, always_xy=True)   # 인허가 '좌표정보(X/Y)' = EPSG:5174 (아차산로 244로 검증, 오차 16m 이내)
TO_TM = Transformer.from_crs(4326, 5174, always_xy=True)

# 건대 일대 가로휴지통(도로명 주소를 같은 주소 음식점 좌표로 근사) — analysis/deck_data.py 와 같음
BINS_KONDAE = [(206135.1, 448605.5), (206241.8, 448715.1), (206262.0, 448790.0), (206270.0, 448850.0), (206217.4, 448506.2)]
TTUK_STATION = (127.0666, 37.5315)           # 뚝섬유원지역(7호선) 근사 위치


def read_csv_any(path, **kw):
    for enc in ("utf-8-sig", "cp949"):
        try:
            return pd.read_csv(path, encoding=enc, low_memory=False, **kw)
        except UnicodeDecodeError:
            continue
    raise ValueError(path)


# ------------------------------------------------------------------ 육각 칸
def hex_of(x, y):
    dx, dy = x - ORIGIN[0], y - ORIGIN[1]
    q = (2 / 3 * dx) / R
    r = (-1 / 3 * dx + math.sqrt(3) / 3 * dy) / R
    cx, cz = q, r
    cy = -cx - cz
    rx, ry, rz = round(cx), round(cy), round(cz)
    ddx, ddy, ddz = abs(rx - cx), abs(ry - cy), abs(rz - cz)
    if ddx > ddy and ddx > ddz:
        rx = -ry - rz
    elif ddy > ddz:
        ry = -rx - rz
    else:
        rz = -rx - ry
    return int(rx), int(rz)


def center(q, r):
    return ORIGIN[0] + R * 1.5 * q, ORIGIN[1] + R * math.sqrt(3) * (r + q / 2)


def corners(q, r):
    cx, cy = center(q, r)
    return [(cx + R * math.cos(math.pi / 3 * k), cy + R * math.sin(math.pi / 3 * k)) for k in range(6)]


NEIGH = [(1, 0), (1, -1), (0, -1), (-1, 0), (-1, 1), (0, 1)]


def to_lonlat_ring(q, r):
    ring = [TO_WGS.transform(x, y) for x, y in corners(q, r)]
    ring.append(ring[0])
    return [[round(lon, 6), round(lat, 6)] for lon, lat in ring]


# ------------------------------------------------------------------ 데이터
def load_food():
    cols = ["지번주소", "도로명주소", "사업장명", "업태구분명", "좌표정보(X)", "좌표정보(Y)"]
    food = pd.concat([read_csv_any(RAW / "food_general_active.csv", dtype=str, usecols=cols),
                      read_csv_any(RAW / "food_rest_active.csv", dtype=str, usecols=cols)], ignore_index=True)
    food["gu"] = food["지번주소"].fillna("").str.extract(r"서울특별시\s+(\S+구)")[0]
    food["bjd"] = food["지번주소"].fillna("").str.extract(r"서울특별시\s+\S+구\s+(\S+?(?:동\d*가|동|가))(?:\s|$)")[0]
    food["road"] = food["도로명주소"].fillna("").str.extract(r"서울특별시\s+\S+구\s+(\S+(?:로|길))\s*\d")[0]
    food["x"] = pd.to_numeric(food["좌표정보(X)"].str.strip(), errors="coerce")
    food["y"] = pd.to_numeric(food["좌표정보(Y)"].str.strip(), errors="coerce")
    food["night"] = food["업태구분명"].isin(NIGHT)
    food["cvs"] = food["업태구분명"].eq("편의점")
    return food[food["x"].notna() & food["y"].notna()]


def load_lp_youth_hourly(dong_name):
    shop = read_csv_any(RAW / "shop_admdong.csv", dtype=str, usecols=["행정동_코드", "행정동_코드_명"])
    name2code = dict(zip(shop["행정동_코드_명"].str.strip(), shop["행정동_코드"].str.strip()))
    code = name2code[dong_name]
    frames = []
    for f in sorted(glob.glob(str(LPD / "*.csv"))):
        b = open(f, "rb").read()
        for enc in ("utf-8-sig", "cp949"):
            try:
                text = b.decode(enc)
                break
            except UnicodeDecodeError:
                continue
        lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
        header = [h.strip().strip('"') for h in re.split(r"[,;]", lines[0])]
        rows = [re.split(r"[;,]", ln.replace('"', "")) for ln in lines[1:]]
        df = pd.DataFrame(rows, columns=header)
        frames.append(df[df["행정동코드"].str.strip() == code])
    lp = pd.concat(frames, ignore_index=True)
    lp["시간"] = lp["시간"].astype(int)
    lp[YOUTH] = lp[YOUTH].astype(float)
    lp["youth"] = lp[YOUTH].sum(axis=1)
    lp["dow"] = pd.to_datetime(lp["일자"], format="%Y%m%d").dt.dayofweek
    fs = lp[lp["dow"].isin([4, 5])]                       # 금·토
    prof = fs.groupby("시간")["youth"].mean().reindex(range(24)).fillna(0)
    return code, [round(float(v), 1) for v in prof], (str(lp["일자"].min()), str(lp["일자"].max()))


def load_sdot_hourly(match):
    """match(주소, 코드·시리얼 문자열들) → True 인 센서들의 금·토 시간대 평균 합."""
    sites = pd.read_excel(RAW / "sdot_walk_sites.xlsx", header=None)
    sites.columns = [str(c).strip() for c in sites.iloc[0]]
    sites = sites.iloc[1:]
    addr = [c for c in sites.columns if "주소" in c][0]
    ids = set()
    picked = []
    for _, r in sites.iterrows():
        keys = {str(v).strip() for v in r.values}
        if match(str(r[addr]), r):
            ids |= keys
            picked.append({k: str(v) for k, v in r.items()})
    w = read_csv_any(RAW / "sdot_walk_2026-11-09.csv")
    w["t"] = pd.to_datetime(w["측정시간"].astype(str).str.replace("_", " "))
    w["hour"], w["dow"] = w["t"].dt.hour, w["t"].dt.dayofweek
    w = w[w["시리얼"].astype(str).str.strip().isin(ids)]
    use = w[w["dow"].isin([4, 5])]
    if use.empty:
        use = w
    prof = use.groupby(["시리얼", "hour"])["방문자수"].mean().unstack(0).reindex(range(24)).fillna(0).sum(axis=1)
    period = (str(w["t"].min()), str(w["t"].max())) if len(w) else None
    return [round(float(v), 1) for v in prof], picked, period


def norm(v):
    m = max(v) or 1
    return [x / m for x in v]


# ------------------------------------------------------------------ 구역별 칸
def kondae_cells(food):
    hy = food[food["gu"].eq("광진구") & food["bjd"].eq("화양동")]
    x0, x1 = hy["x"].quantile(0.03) - 120, hy["x"].quantile(0.97) + 120
    y0, y1 = hy["y"].quantile(0.03) - 120, hy["y"].quantile(0.97) + 120
    box = food[food["x"].between(x0, x1) & food["y"].between(y0, y1)]
    gj = food[food["gu"].eq("광진구") & food["road"].notna()]
    st = gj.groupby("road").agg(n=("road", "size"), inside=("bjd", lambda s: s.eq("화양동").mean()))
    core = set(st[(st["n"] >= 15) & (st["inside"] >= 0.8)].index)

    cells = {}
    for _, p in box.iterrows():
        k = hex_of(p["x"], p["y"])
        c = cells.setdefault(k, {"n": 0, "night": 0, "cvs": 0, "roads": {}})
        c["n"] += 1
        c["night"] += int(p["night"])
        c["cvs"] += int(p["cvs"])
        if isinstance(p["road"], str):
            c["roads"][p["road"]] = c["roads"].get(p["road"], 0) + 1
    # 가게 있는 칸 둘레 한 겹을 더해 골목이 이어져 보이게(기본값 0)
    for (q, r) in list(cells):
        for dq, dr in NEIGH:
            k = (q + dq, r + dr)
            cx, cy = center(*k)
            if k not in cells and x0 <= cx <= x1 and y0 <= cy <= y1:
                cells[k] = {"n": 0, "night": 0, "cvs": 0, "roads": {}}
    out = []
    for (q, r), c in cells.items():
        cx, cy = center(q, r)
        b = c["night"] * 3 + c["cvs"] * 2 + (c["n"] - c["night"] - c["cvs"]) * 0.3
        near = min(math.hypot(cx - bx, cy - by) for bx, by in BINS_KONDAE)
        if near > 300:
            b *= 1.2
        road = max(c["roads"], key=c["roads"].get) if c["roads"] else None
        out.append({"q": q, "r": r, "b": b, "n": c["n"], "night": c["night"], "cvs": c["cvs"],
                    "bin_m": round(near), "road": road, "alley": bool(road in core)})
    return out, sorted(core)


def ttukseom_cells(food):
    park_ll = shape(json.load(open(OSM / "ttukseom_park.geojson", encoding="utf-8"))["features"][0]["geometry"])
    park = shp_transform(lambda x, y, z=None: TO_TM.transform(x, y), park_ll)
    zone = park.buffer(30)
    pts = food[[zone.contains(Point(x, y)) for x, y in zip(food["x"], food["y"])]]
    anchors = []
    for _, p in pts.iterrows():
        w = 3 if p["night"] else 2 if (p["cvs"] or "매점" in str(p["사업장명"])) else 1
        anchors.append((p["x"], p["y"], w, str(p["사업장명"])))
    sx, sy = TO_TM.transform(*TTUK_STATION)
    anchors.append((sx, sy, 3, "뚝섬유원지역"))
    minx, miny, maxx, maxy = park.bounds
    q0, r0 = hex_of(minx - R * 2, miny - R * 2)
    q1, r1 = hex_of(maxx + R * 2, maxy + R * 2)
    out = []
    for q in range(min(q0, q1) - 2, max(q0, q1) + 3):
        for r in range(min(r0, r1) - 30, max(r0, r1) + 30):
            cx, cy = center(q, r)
            if not park.contains(Point(cx, cy)):
                continue
            b = 1.0 + sum(w * math.exp(-math.hypot(cx - ax, cy - ay) / 120.0) for ax, ay, w, _ in anchors)
            n = sum(1 for ax, ay, _, _ in anchors[:-1] if hex_of(ax, ay) == (q, r))
            out.append({"q": q, "r": r, "b": b, "n": n, "night": 0, "cvs": 0, "bin_m": None, "road": "뚝섬한강공원", "alley": False})
    return out, [a[3] for a in anchors]


# ------------------------------------------------------------------ 조립
def main():
    OUT.mkdir(parents=True, exist_ok=True)
    food = load_food()
    k_cells, core_roads = kondae_cells(food)
    t_cells, t_anchors = ttukseom_cells(food)

    hy_code, lp_hy, lp_period = load_lp_youth_hourly("화양동")
    sd_hy, sd_hy_sites, sd_period = load_sdot_hourly(lambda a, r: "화양동" in a)
    sd_tt, sd_tt_sites, _ = load_sdot_hourly(lambda a, r: "4073" in {str(v).strip() for v in r.values})
    H = {
        "kondae": [(a + b) / 2 for a, b in zip(norm(lp_hy), norm(sd_hy))],
        "ttukseom": norm(sd_tt),
    }

    features = []
    stats = {}
    for area, cells in (("kondae", k_cells), ("ttukseom", t_cells)):
        h = H[area]
        mx = max(c["b"] for c in cells) * max(h) or 1
        for c in cells:
            props = {"id": f"{'K' if area == 'kondae' else 'T'}{c['q']}_{c['r']}", "area": area, "road": c["road"],
                     "alley": c["alley"], "n": c["n"], "night": c["night"], "cvs": c["cvs"], "b": round(c["b"], 2)}
            for hh in range(24):
                props[f"r{hh}"] = round(c["b"] * h[hh] / mx, 3)
            features.append({"type": "Feature", "properties": props,
                             "geometry": {"type": "Polygon", "coordinates": [to_lonlat_ring(c["q"], c["r"])]}})
        top = sorted(cells, key=lambda c: -c["b"])[:5]
        stats[area] = {"cells": len(cells), "top_roads": [c["road"] for c in top]}

    fc = {"type": "FeatureCollection", "features": features}
    (OUT / "risk.geojson").write_text(json.dumps(fc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    meta = {
        "version": "v1",
        "generated": str(date.today()),
        "cell": "flat-top 육각, 한 변 40m(약 0.004㎢)",
        "formula": {
            "kondae_base": "밤 술집×3 + 편의점×2 + 기타 음식점×0.3, 가장 가까운 가로휴지통 300m 밖이면 ×1.2",
            "ttukseom_base": "1 + Σ(모임 지점 가중치 × exp(-거리/120m)) — 공원 안 치킨·호프 3, 매점·편의점 2, 그 밖 1, 뚝섬유원지역 3",
            "hour": "건대: 화양동 금·토 20~39세 생활인구와 화양동 S-DoT 실측의 평균(각 최댓값=1) / 뚝섬: 공원 안 S-DoT 실측(최댓값=1)",
            "risk": "r(칸,h) = 기본 × 시간대 계수, 구역별 최댓값으로 나눠 0~1",
        },
        "hourly_factor": {k: [round(v, 3) for v in vv] for k, vv in H.items()},
        "stats": stats,
        "core_roads": core_roads,
        "ttukseom_anchors": t_anchors,
        "sources": [
            {"name": "일반음식점 인허가 정보", "id": "OA-23056", "period": "영업 중, 2026.11.24 내려받음"},
            {"name": "휴게음식점 인허가 정보", "id": "OA-23059", "period": "영업 중, 2026.11.24 내려받음"},
            {"name": "행정동별 서울 생활인구", "id": "OA-23016", "period": f"{lp_period[0]}~{lp_period[1]} (화양동 {hy_code})", "owner": "서울특별시·KT"},
            {"name": "S-DoT 유동인구", "id": "OA-15964", "period": f"{sd_period[0]}~{sd_period[1]}" if sd_period else ""},
            {"name": "상권분석서비스 점포-행정동", "id": "OA-22172", "period": "행정동 코드표"},
            {"name": "가로휴지통 설치정보", "id": "OA-15069", "period": "2025.11 (건대 일대 5곳, 주소 근사)"},
            {"name": "뚝섬한강공원 경계", "id": "OpenStreetMap way 172203046", "period": "2026.11.25", "license": "© OpenStreetMap contributors, ODbL"},
        ],
        "sdot_sites": {"kondae": sd_hy_sites, "ttukseom": sd_tt_sites},
    }
    (OUT / "risk_meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1), encoding="utf-8")

    size = (OUT / "risk.geojson").stat().st_size
    print(f"칸: 건대 {len(k_cells)} · 뚝섬 {len(t_cells)} · 파일 {size/1024:.0f}KB")
    print("건대 핵심 골목:", ", ".join(core_roads))
    print("건대 위험 상위 칸 도로:", stats["kondae"]["top_roads"])
    print("뚝섬 모임 지점:", len(t_anchors), "곳 —", ", ".join(t_anchors[:6]), "…")
    print("시간대 계수(건대) 21~02시:", [round(H['kondae'][h], 2) for h in (21, 22, 23, 0, 1, 2)])
    print("시간대 계수(뚝섬) 18~23시:", [round(H['ttukseom'][h], 2) for h in range(18, 24)])
    print("S-DoT 센서 수: 건대", len(sd_hy_sites), "· 뚝섬", len(sd_tt_sites))


if __name__ == "__main__":
    main()
