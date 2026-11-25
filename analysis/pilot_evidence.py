"""줍파민 기획안 근거 수치 산출 — 시범 지역(성수·건대) 공공데이터 분석.

사용법:
    python -I pilot_evidence.py <raw_dir> <lp_dir> <out_json>

raw_dir 에 있어야 하는 파일 (서울 열린데이터광장에서 내려받음):
    bins_202511.xlsx            가로휴지통 설치정보 2025.11 (OA-15069)
    bins_by_year_202412.xlsx    연도별 자치구별 가로휴지통 (OA-15069)
    food_general_active.csv     일반음식점 인허가, 영업 중 (OA-23056, CP949)
    food_rest_active.csv        휴게음식점 인허가, 영업 중 (OA-23059, CP949)
    shop_admdong.csv            상권분석 점포-행정동 (OA-22172, 행정동 코드표 용도)
    hangang_trash_2022_2023.csv 한강공원 쓰레기 처리량 (OA-22371)
    sdot_walk_sites.xlsx        S-DoT 유동인구 센서 위치 (OA-15964)
    sdot_walk_2026-11-09.csv    S-DoT 유동인구 1주치 (OA-15964)
lp_dir: 행정동별 생활인구(250m) 2026년 10월 일별 CSV (OA-23016)
"""
import glob
import json
import re
import sys
from collections import Counter

import pandas as pd

RAW, LP, OUT = sys.argv[1], sys.argv[2], sys.argv[3]

PILOT_DONGS = ["성수1가1동", "성수1가2동", "성수2가1동", "성수2가3동", "화양동"]
COMPARE_DONGS = ["서교동", "종로1·2·3·4가동", "역삼1동"]
PILOT_BJD = {"성수": ("성동구", ["성수동1가", "성수동2가"]), "건대(화양동)": ("광진구", ["화양동"])}
NIGHT_DRINK = ["호프/통닭", "정종/대포집/소주방", "감성주점", "라이브카페"]
YOUTH_COLS = [f"{s} {a}" for s in ("남자", "여자") for a in ("20~24세", "25~29세", "30~34세", "35~39세")]

res = {}


def read_csv_any(path, **kw):
    for enc in ("utf-8-sig", "cp949"):
        try:
            return pd.read_csv(path, encoding=enc, low_memory=False, **kw)
        except UnicodeDecodeError:
            continue
    raise ValueError(path)


# ---------------------------------------------------------------- 행정동 코드표
shop = read_csv_any(f"{RAW}/shop_admdong.csv", dtype=str)
code2name = dict(zip(shop["행정동_코드"].str.strip(), shop["행정동_코드_명"].str.strip()))
name2code = {v: k for k, v in code2name.items()}
res["dong_codes"] = {n: name2code.get(n) for n in PILOT_DONGS + COMPARE_DONGS}

# ---------------------------------------------------------------- 생활인구 (2026.10)
frames = []
for f in sorted(glob.glob(f"{LP}/*.csv")):
    raw_bytes = open(f, "rb").read()
    for enc in ("utf-8-sig", "cp949"):
        try:
            text = raw_bytes.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    header = [h.strip().strip('"') for h in re.split(r"[,;]", lines[0])]
    # 일부 날짜 파일은 데이터 구분자가 ';' 가 아니라 ',' 이다
    rows = [re.split(r"[;,]", ln.replace('"', "")) for ln in lines[1:]]
    df = pd.DataFrame(rows, columns=header)
    frames.append(df)
lp = pd.concat(frames, ignore_index=True)
lp["행정동코드"] = lp["행정동코드"].str.strip()
lp["시간"] = lp["시간"].astype(int)
num_cols = ["생활인구합계"] + YOUTH_COLS
lp[num_cols] = lp[num_cols].astype(float)
lp["youth"] = lp[YOUTH_COLS].sum(axis=1)
lp["date"] = pd.to_datetime(lp["일자"], format="%Y%m%d")
lp["dow"] = lp["date"].dt.dayofweek  # 0=월 … 4=금 5=토 6=일
# 금·토 밤 = 금·토 21~23시 + 토·일 0~2시
night_mask = ((lp["dow"].isin([4, 5])) & (lp["시간"].isin([21, 22, 23]))) | (
    (lp["dow"].isin([5, 6])) & (lp["시간"].isin([0, 1, 2]))
)
dawn_mask = lp["dow"].isin([5, 6]) & (lp["시간"] == 4)  # 토·일 새벽 4시 (거주 기준선)
res["lp_period"] = [str(lp["date"].min().date()), str(lp["date"].max().date())]
res["lp_n_dongs"] = int(lp["행정동코드"].nunique())

night = lp[night_mask].groupby("행정동코드").agg(night_total=("생활인구합계", "mean"), night_youth=("youth", "mean"))
dawn = lp[dawn_mask].groupby("행정동코드").agg(dawn_total=("생활인구합계", "mean"))
d = night.join(dawn)
d["youth_share"] = d["night_youth"] / d["night_total"]
d["night_vs_dawn"] = d["night_total"] / d["dawn_total"]
d["rank_night_youth"] = d["night_youth"].rank(ascending=False).astype(int)
d["rank_youth_share"] = d["youth_share"].rank(ascending=False).astype(int)
seoul = {
    "night_youth_median": float(d["night_youth"].median()),
    "youth_share_median": float(d["youth_share"].median()),
    "night_vs_dawn_median": float(d["night_vs_dawn"].median()),
}
res["lp_seoul"] = seoul
res["lp_dongs"] = {}
for n in PILOT_DONGS + COMPARE_DONGS:
    c = name2code.get(n)
    if c in d.index:
        r = d.loc[c]
        res["lp_dongs"][n] = {k: (float(r[k]) if "rank" not in k else int(r[k])) for k in d.columns}
pilot_codes = [name2code[n] for n in PILOT_DONGS if name2code.get(n) in d.index]
res["lp_pilot_sum"] = {
    "night_youth": float(d.loc[pilot_codes, "night_youth"].sum()),
    "night_total": float(d.loc[pilot_codes, "night_total"].sum()),
    "dawn_total": float(d.loc[pilot_codes, "dawn_total"].sum()),
}
# 시간대별 프로필 (금·토 기준, 시범 5개 동 합계)
fs = lp[lp["dow"].isin([4, 5]) & lp["행정동코드"].isin(pilot_codes)]
prof = fs.groupby("시간")[["생활인구합계", "youth"]].sum() / fs["date"].nunique()
res["lp_pilot_hourly_fri_sat"] = {int(h): [round(float(a)), round(float(b))] for h, (a, b) in prof.iterrows()}

# ---------------------------------------------------------------- 음식점 (영업 중)
gen = read_csv_any(f"{RAW}/food_general_active.csv", dtype=str)
rest = read_csv_any(f"{RAW}/food_rest_active.csv", dtype=str)
gen["kind"], rest["kind"] = "일반", "휴게"
food = pd.concat([gen, rest], ignore_index=True)
food["addr"] = food["지번주소"].fillna("")
food["gu"] = food["addr"].str.extract(r"서울특별시\s+(\S+구)")
food["bjd"] = food["addr"].str.extract(r"서울특별시\s+\S+구\s+(\S+?(?:동\d*가|동|가))(?:\s|$)")
food["road"] = food["도로명주소"].fillna("").str.extract(r"서울특별시\s+\S+구\s+(\S+(?:로|길))\s*\d")
food["is_night_drink"] = food["업태구분명"].isin(NIGHT_DRINK)
food["is_cvs"] = food["업태구분명"].eq("편의점")
res["food_total_active"] = int(len(food))
res["food_uptae_top"] = Counter(food["업태구분명"].fillna("")).most_common(25)

by_gu = food.groupby("gu").agg(
    outlets=("kind", "size"), night_drink=("is_night_drink", "sum"), cvs=("is_cvs", "sum")
)

pilot_food = {}
for label, (gu, bjds) in PILOT_BJD.items():
    m = food["gu"].eq(gu) & food["bjd"].isin(bjds)
    sub = food[m]
    pilot_food[label] = {
        "outlets": int(len(sub)),
        "night_drink": int(sub["is_night_drink"].sum()),
        "cvs": int(sub["is_cvs"].sum()),
        "uptae_top": Counter(sub["업태구분명"].fillna("")).most_common(8),
    }
res["pilot_food"] = pilot_food

# ---------------------------------------------------------------- 가로휴지통
raw_b = pd.read_excel(f"{RAW}/bins_202511.xlsx", header=None)
hdr_row = raw_b.index[raw_b.iloc[:, 0].astype(str).str.contains("연번")][0]
bins = raw_b.iloc[hdr_row + 1 :].copy()
bins.columns = [str(c).strip() for c in raw_b.iloc[hdr_row]]
bins = bins.dropna(subset=["자치구명"])
bins["road"] = bins["설치위치"].astype(str).str.extract(r"^(\S+(?:로|길))\s*\d")
bins["site_key"] = bins["자치구명"].astype(str) + "|" + bins["설치위치"].astype(str) + "|" + bins["세부 위치"].astype(str)
res["bins_total_rows"] = int(len(bins))
res["bins_total_sites"] = int(bins["site_key"].nunique())
res["bins_kind"] = Counter(bins["수거 쓰레기 종류"].astype(str)).most_common()
res["bins_place_type"] = Counter(bins["설치 장소 유형"].astype(str)).most_common(10)
bins_by_gu = bins.groupby("자치구명").agg(bin_rows=("site_key", "size"), bin_sites=("site_key", "nunique"))

gu = by_gu.join(bins_by_gu, how="inner")
gu["night_drink_per_site"] = gu["night_drink"] / gu["bin_sites"]
gu["outlets_per_site"] = gu["outlets"] / gu["bin_sites"]
gu["rank_nd_per_site"] = gu["night_drink_per_site"].rank(ascending=False).astype(int)
res["gu_table"] = gu.sort_values("night_drink_per_site", ascending=False).round(2).reset_index().to_dict("records")
res["seoul_ratio"] = {
    "night_drink_per_site": float(gu["night_drink"].sum() / gu["bin_sites"].sum()),
    "outlets_per_site": float(gu["outlets"].sum() / gu["bin_sites"].sum()),
}

# 핵심 상권 도로: 그 도로 음식점의 80% 이상이 시범 법정동에 있고 15곳 이상인 도로
core = {}
for label, (g, bjds) in PILOT_BJD.items():
    fg = food[food["gu"].eq(g) & food["road"].notna()]
    road_stats = fg.groupby("road").agg(n=("road", "size"), inside=("bjd", lambda s: s.isin(bjds).mean()))
    roads = road_stats[(road_stats["n"] >= 15) & (road_stats["inside"] >= 0.8)].index.tolist()
    f_core = fg[fg["road"].isin(roads)]
    b_core = bins[bins["자치구명"].eq(g) & bins["road"].isin(roads)]
    core[label] = {
        "n_roads": len(roads),
        "roads_sample": roads[:15],
        "outlets": int(len(f_core)),
        "night_drink": int(f_core["is_night_drink"].sum()),
        "cvs": int(f_core["is_cvs"].sum()),
        "bin_rows": int(len(b_core)),
        "bin_sites": int(b_core["site_key"].nunique()),
        "bin_sites_list": b_core["site_key"].drop_duplicates().tolist()[:20],
    }
res["core_roads"] = core

# 연도별 추이
yr = pd.read_excel(f"{RAW}/bins_by_year_202412.xlsx")
yr.columns = [str(c).strip() for c in yr.columns]
first = yr.columns[0]
tot = yr[yr[first].astype(str).str.contains("합계")].iloc[0]
res["bins_trend_total"] = {c: int(tot[c]) for c in yr.columns[1:]}
for g in ["성동구", "광진구", "마포구", "종로구"]:
    row = yr[yr[first].astype(str).str.strip().eq(g)]
    if len(row):
        res.setdefault("bins_trend_gu", {})[g] = {c: int(row.iloc[0][c]) for c in yr.columns[1:]}

# ---------------------------------------------------------------- 한강공원 쓰레기
hg = read_csv_any(f"{RAW}/hangang_trash_2022_2023.csv")
hg["year"] = hg["기준"].astype(str).str[:4]
parks = [c for c in hg.columns if c not in ("기준", "year", "기타")]
ys = hg.groupby("year")[parks + ["기타"]].sum()
res["hangang_year"] = ys.to_dict("index")
res["hangang_ttukseom"] = {
    "by_year": {y: int(ys.loc[y, "뚝섬"]) for y in ys.index},
    "share_of_parks": {y: round(float(ys.loc[y, "뚝섬"] / ys.loc[y, parks].sum()), 3) for y in ys.index},
    "rank": {y: int(ys.loc[y, parks].rank(ascending=False)["뚝섬"]) for y in ys.index},
    "monthly": dict(zip(hg["기준"].astype(str), hg["뚝섬"].astype(int))),
}

# ---------------------------------------------------------------- S-DoT 유동인구
sites = pd.read_excel(f"{RAW}/sdot_walk_sites.xlsx", header=None)
sites.columns = [str(c).strip() for c in sites.iloc[0]]
sites = sites.iloc[1:]
addr_col = [c for c in sites.columns if "주소" in c][0]
code_col = [c for c in sites.columns if "센서코드" in c or "코드" in c][0]
pilot_sites = sites[sites[addr_col].astype(str).str.contains("성수동|화양동")]
res["sdot_pilot_sites"] = pilot_sites[[code_col, addr_col]].astype(str).values.tolist()
walk = read_csv_any(f"{RAW}/sdot_walk_2026-11-09.csv")
walk["t"] = pd.to_datetime(walk["측정시간"].astype(str).str.replace("_", " "))
walk["hour"] = walk["t"].dt.hour
walk["dow"] = walk["t"].dt.dayofweek
codes = set(pilot_sites[code_col].astype(str))
pw = walk[walk["시리얼"].astype(str).isin(codes)]
res["sdot_period"] = [str(walk["t"].min()), str(walk["t"].max())]
if len(pw):
    prof = pw.groupby(["시리얼", "hour"])["방문자수"].mean().unstack(0)
    res["sdot_pilot_hourly"] = {int(h): {str(k): round(float(v), 1) for k, v in row.items()} for h, row in prof.iterrows()}
    res["sdot_pilot_rows"] = int(len(pw))
    res["sdot_pilot_dongs"] = pw.groupby("시리얼")["행정동"].first().astype(str).to_dict()
    # 지역별 센서 합계의 시간대 프로필 → 하루 최고치 대비 22시·0시 유지율
    serial_area = {
        str(k): ("화양동" if "화양동" in str(a) else "성수")
        for k, a in pilot_sites[[code_col, addr_col]].astype(str).values
    }
    retention = {}
    for area in ("화양동", "성수"):
        cols = [c for c in prof.columns if serial_area.get(str(c)) == area]
        if cols:
            s = prof[cols].sum(axis=1)
            retention[area] = {
                "sensors": [str(c) for c in cols],
                "peak_hour": int(s.idxmax()),
                "at_22": round(float(s.loc[22] / s.max()), 3),
                "at_00": round(float(s.loc[0] / s.max()), 3),
            }
    res["sdot_retention"] = retention

with open(OUT, "w", encoding="utf-8") as fh:
    json.dump(res, fh, ensure_ascii=False, indent=1, default=str)
print("ok", OUT)
