"""줍파민 기획안 PPT용 차트·지도 데이터 → deck/comps/data.js (window.D).

사용법:
    python -I deck_data.py <raw_dir> <lp_dir> <out_js>
raw_dir / lp_dir 은 pilot_evidence.py 와 같다.

만드는 것
- rank:   금·토 밤(21~02시) 20~39세 생활인구 상위 행정동 + 성수 4개 동 순위 (2026.10)
- sdot:   S-DoT 유동인구 시간대 곡선(화양동 센서 합 vs 성수 센서 합, 하루 최고치 = 100)
- map:    건대맛의거리 일대 육각 칸(한 변 약 40m) 쓰레기 위험 지수 v0 + 밤 술집·편의점 점 + 휴지통 위치(근사)
- gu:     25개 구 밤 술집 수 ÷ 휴지통 설치 지점
- bins:   휴지통 설치 장소 유형 비중(2025.11), 연도별 총계
- hangang: 뚝섬 월별 쓰레기(2022~2023), 11개 공원 2023 합계
"""
import glob
import json
import math
import re
import sys

import pandas as pd

RAW, LP, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
NIGHT = ["호프/통닭", "정종/대포집/소주방", "감성주점", "라이브카페"]
YOUTH = [f"{s} {a}" for s in ("남자", "여자") for a in ("20~24세", "25~29세", "30~34세", "35~39세")]
D = {}


def rd(path, **kw):
    for enc in ("utf-8-sig", "cp949"):
        try:
            return pd.read_csv(path, encoding=enc, low_memory=False, **kw)
        except UnicodeDecodeError:
            continue
    raise ValueError(path)


# ── 행정동 코드표
shop = rd(f"{RAW}/shop_admdong.csv", dtype=str)
code2name = dict(zip(shop["행정동_코드"].str.strip(), shop["행정동_코드_명"].str.strip()))

# ── 생활인구
frames = []
for f in sorted(glob.glob(f"{LP}/*.csv")):
    b = open(f, "rb").read()
    text = None
    for enc in ("utf-8-sig", "cp949"):
        try:
            text = b.decode(enc)
            break
        except UnicodeDecodeError:
            pass
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    hdr = [h.strip().strip('"') for h in re.split(r"[,;]", lines[0])]
    frames.append(pd.DataFrame([re.split(r"[;,]", ln.replace('"', "")) for ln in lines[1:]], columns=hdr))
lp = pd.concat(frames, ignore_index=True)
lp["행정동코드"] = lp["행정동코드"].str.strip()
lp["시간"] = lp["시간"].astype(int)
lp[YOUTH] = lp[YOUTH].astype(float)
lp["youth"] = lp[YOUTH].sum(axis=1)
lp["dow"] = pd.to_datetime(lp["일자"], format="%Y%m%d").dt.dayofweek
m = ((lp["dow"].isin([4, 5])) & lp["시간"].isin([21, 22, 23])) | ((lp["dow"].isin([5, 6])) & lp["시간"].isin([0, 1, 2]))
ny = lp[m].groupby("행정동코드")["youth"].mean().sort_values(ascending=False)
rank = [{"name": code2name.get(c, c), "v": round(v), "r": i + 1} for i, (c, v) in enumerate(ny.items())]
D["rank"] = {
    "n": len(rank),
    "median": round(float(ny.median())),
    "top": rank[:12],
    "seongsu": [r for r in rank if r["name"].startswith("성수")],
}

# ── S-DoT 유동인구
sites = pd.read_excel(f"{RAW}/sdot_walk_sites.xlsx", header=None)
sites.columns = [str(c).strip() for c in sites.iloc[0]]
sites = sites.iloc[1:]
addr = [c for c in sites.columns if "주소" in c][0]
code = [c for c in sites.columns if "코드" in c][0]
area = {str(r[code]): ("hy" if "화양동" in str(r[addr]) else "ss") for _, r in sites.iterrows() if re.search("성수동|화양동", str(r[addr]))}
w = rd(f"{RAW}/sdot_walk_2026-11-09.csv")
w["hour"] = pd.to_datetime(w["측정시간"].astype(str).str.replace("_", " ")).dt.hour
w = w[w["시리얼"].astype(str).isin(area)]
prof = w.groupby(["시리얼", "hour"])["방문자수"].mean().unstack(0)
sd = {}
for a in ("hy", "ss"):
    s = prof[[c for c in prof.columns if area[str(c)] == a]].sum(axis=1)
    sd[a] = [round(float(v / s.max() * 100), 1) for v in s.reindex(range(24)).fillna(0)]
D["sdot"] = sd

# ── 음식점(영업 중) + 건대 지도
food = pd.concat([rd(f"{RAW}/food_general_active.csv", dtype=str), rd(f"{RAW}/food_rest_active.csv", dtype=str)], ignore_index=True)
food["gu"] = food["지번주소"].fillna("").str.extract(r"서울특별시\s+(\S+구)")
food["bjd"] = food["지번주소"].fillna("").str.extract(r"서울특별시\s+\S+구\s+(\S+?(?:동\d*가|동|가))(?:\s|$)")
food["road"] = food["도로명주소"].fillna("").str.extract(r"서울특별시\s+\S+구\s+(\S+(?:로|길))\s*\d")
food["x"] = pd.to_numeric(food["좌표정보(X)"].str.strip(), errors="coerce")
food["y"] = pd.to_numeric(food["좌표정보(Y)"].str.strip(), errors="coerce")
food["night"] = food["업태구분명"].isin(NIGHT)
food["cvs"] = food["업태구분명"].eq("편의점")

hy = food[food["gu"].eq("광진구") & food["bjd"].eq("화양동") & food["x"].notna()]
x0, x1 = hy["x"].quantile(0.03) - 120, hy["x"].quantile(0.97) + 120
y0, y1 = hy["y"].quantile(0.03) - 120, hy["y"].quantile(0.97) + 120
box = food[food["x"].between(x0, x1) & food["y"].between(y0, y1)]

# 핵심 골목: 도로 음식점의 80% 이상이 화양동, 15곳 이상
gj = food[food["gu"].eq("광진구") & food["road"].notna()]
st = gj.groupby("road").agg(n=("road", "size"), inside=("bjd", lambda s: s.eq("화양동").mean()))
core = st[(st["n"] >= 15) & (st["inside"] >= 0.8)].index.tolist()

# 육각 칸(flat-top, 한 변 R m) 집계 → 위험 지수 v0 = 밤 술집 3 + 편의점 2 + 그 밖 0.3 (휴지통 300m 밖이면 ×1.2)
R = 40.0


def hex_of(x, y):
    q = (2 / 3 * (x - x0)) / R
    r = (-1 / 3 * (x - x0) + math.sqrt(3) / 3 * (y - y0)) / R
    # cube round
    cx, cz = q, r
    cy = -cx - cz
    rx, ry, rz = round(cx), round(cy), round(cz)
    dx, dy, dz = abs(rx - cx), abs(ry - cy), abs(rz - cz)
    if dx > dy and dx > dz:
        rx = -ry - rz
    elif dy > dz:
        ry = -rx - rz
    else:
        rz = -rx - ry
    return int(rx), int(rz)


def center(q, r):
    return x0 + R * 1.5 * q, y0 + R * math.sqrt(3) * (r + q / 2)


cells = {}
for _, p in box.iterrows():
    k = hex_of(p["x"], p["y"])
    c = cells.setdefault(k, {"n": 0, "night": 0, "cvs": 0})
    c["n"] += 1
    c["night"] += int(p["night"])
    c["cvs"] += int(p["cvs"])

# 휴지통(도로명 주소 → 같은 주소 음식점 좌표, 없으면 근사)
bins = [
    {"label": "건대입구역 5번 출구", "addr": "아차산로 244", "xy": (206135.1, 448605.5)},
    {"label": "건대입구역사거리 정류장", "addr": "능동로 110", "xy": (206241.8, 448715.1)},
    {"label": "건국대 분수광장 앞", "addr": "능동로 120", "xy": (206262.0, 448790.0)},
    {"label": "건국대 동물병원 앞", "addr": "능동로 120", "xy": (206270.0, 448850.0)},
    {"label": "광진문화예술회관 정류장", "addr": "능동로 90", "xy": (206217.4, 448506.2)},
]
for b in bins:
    bx, by = b["xy"]
    b["in"] = bool(x0 <= bx <= x1 and y0 <= by <= y1)


def near_bin(x, y):
    return min(math.hypot(x - b["xy"][0], y - b["xy"][1]) for b in bins)


risk = []
for (q, r), c in cells.items():
    cx, cy = center(q, r)
    v = c["night"] * 3 + c["cvs"] * 2 + (c["n"] - c["night"] - c["cvs"]) * 0.3
    if near_bin(cx, cy) > 300:
        v *= 1.2
    risk.append({"q": q, "r": r, "x": round(cx - x0, 1), "y": round(cy - y0, 1), "n": c["n"], "nd": c["night"], "cv": c["cvs"], "v": round(v, 2)})
vmax = max(c["v"] for c in risk)
for c in risk:
    c["s"] = round(c["v"] / vmax, 3)

pts = box[box["night"] | box["cvs"]]
labels = []
for road in core:
    sub = hy[hy["road"].eq(road)]
    if len(sub):
        labels.append({"road": road, "x": round(float(sub["x"].median() - x0), 1), "y": round(float(sub["y"].median() - y0), 1), "n": int(len(sub)),
                       "nd": int(sub["night"].sum())})
core_food = gj[gj["road"].isin(core)]
D["map"] = {
    "w": round(x1 - x0, 1), "h": round(y1 - y0, 1), "R": R,
    "cells": risk,
    "pts": [[round(float(p["x"] - x0), 1), round(float(p["y"] - y0), 1), "n" if p["night"] else "c"] for _, p in pts.iterrows()],
    "bins": [{"label": b["label"], "addr": b["addr"], "x": round(b["xy"][0] - x0, 1), "y": round(b["xy"][1] - y0, 1), "in": b["in"]} for b in bins],
    "station": {"label": "건대입구역", "x": round(206060 - x0, 1), "y": round(448660 - y0, 1)},
    "core": labels,
    "core_stats": {"roads": len(core), "outlets": int(len(core_food)), "night": int(core_food["night"].sum()), "cvs": int(core_food["cvs"].sum()), "bins": 0},
    "hy_stats": {"outlets": int(len(hy)), "night": int(hy["night"].sum()), "cvs": int(hy["cvs"].sum())},
}

# ── 25개 구
rawb = pd.read_excel(f"{RAW}/bins_202511.xlsx", header=None)
h = rawb.index[rawb.iloc[:, 0].astype(str).str.contains("연번")][0]
bn = rawb.iloc[h + 1:].copy()
bn.columns = [str(c).strip() for c in rawb.iloc[h]]
bn = bn.dropna(subset=["자치구명"])
bn["key"] = bn["자치구명"].astype(str) + "|" + bn["설치위치"].astype(str) + "|" + bn["세부 위치"].astype(str)
sites_by = bn.groupby("자치구명")["key"].nunique()
nd_by = food.groupby("gu")["night"].sum()
gu = pd.DataFrame({"nd": nd_by, "bins": sites_by}).dropna()
gu["ratio"] = gu["nd"] / gu["bins"]
gu = gu.sort_values("ratio", ascending=False)
D["gu"] = {"rows": [{"gu": g, "nd": int(r["nd"]), "bins": int(r["bins"]), "ratio": round(float(r["ratio"]), 2)} for g, r in gu.iterrows()],
           "seoul": round(float(gu["nd"].sum() / gu["bins"].sum()), 2)}

pt = bn["설치 장소 유형"].astype(str)


def place(s):   # 한 곳은 한 분류에만(앞의 규칙이 먼저)
    if "정류" in s:
        return "정류소"
    if "지하철" in s:
        return "지하철역 입구"
    if s.strip() == "상가지역":
        return "상가지역"
    if "도로변" in s or "가로변" in s:
        return "도로변"
    return "기타"


tot = len(bn)
shares = pt.map(place).value_counts().to_dict()
shares = {k: int(shares.get(k, 0)) for k in ("정류소", "도로변", "상가지역", "지하철역 입구", "기타")}
D["bins"] = {"total": tot, "sites": int(bn["key"].nunique()), "type": shares,
             "kind": {"일반": int(bn["수거 쓰레기 종류"].astype(str).eq("일반쓰레기").sum()),
                      "재활용": int(bn["수거 쓰레기 종류"].astype(str).str.contains("재활용").sum()),
                      "꽁초": int(bn["수거 쓰레기 종류"].astype(str).str.contains("꽁초").sum())}}
yr = pd.read_excel(f"{RAW}/bins_by_year_202412.xlsx")
yr.columns = [str(c).strip() for c in yr.columns]
row = yr[yr[yr.columns[0]].astype(str).str.contains("합계")].iloc[0]
D["bins"]["trend"] = [[int(re.sub(r"\D", "", c)), int(row[c])] for c in yr.columns[1:]]
D["bins"]["history"] = [[1995, 7607], [2007, 3707]]   # 서울시 환경 누리집(news.seoul.go.kr/env/archives/507323)

# ── 한강
hg = rd(f"{RAW}/hangang_trash_2022_2023.csv")
D["hangang"] = {"months": hg["기준"].astype(str).str[:7].tolist(), "ttuk": hg["뚝섬"].astype(int).tolist()}
y23 = hg[hg["기준"].astype(str).str.startswith("2023")]
parks = [c for c in hg.columns if c not in ("기준", "기타")]
D["hangang"]["parks2023"] = sorted([[p, int(y23[p].sum())] for p in parks], key=lambda t: -t[1])

with open(OUT, "w", encoding="utf-8") as fh:
    fh.write("// analysis/deck_data.py 가 만든 파일 — 손으로 고치지 말 것\nwindow.D = ")
    json.dump(D, fh, ensure_ascii=False, separators=(",", ":"))
    fh.write(";\n")
print("ok", OUT, "cells", len(risk), "pts", len(D["map"]["pts"]))
