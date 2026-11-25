# -*- coding: utf-8 -*-
"""인식 모델 비교용 공개 이미지 후보 받기 — 위키미디어 공용(Commons), 라이선스 확인된 것만.

    python -I pipeline/fetch_bench_images.py

출력: data/bench_candidates/{query_key}_{n}.jpg + candidates.json(제목·저작자·라이선스·출처)
사람이 사진을 보고 정답 라벨을 붙여 app/tests/fixtures/recognize/ 로 옮긴다(manifest.json).
"""
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "bench_candidates"
UA = "JupaminBench/0.1 (https://jupamin.vercel.app; hackathon image-recognition test) python-urllib"
OK_LICENSE = re.compile(r"^(CC0|Public domain|PD|CC BY(-SA)? [0-9.]+|CC BY(-SA)?)", re.I)

QUERIES = {
    "can_beer": "crushed beer can",
    "can_soda": "Coca-Cola can",
    "pet_water": "plastic water bottle litter",
    "pet_soda": "PET bottle soda",
    "bottle_soju": "Soju bottle",
    "bottle_beer": "empty beer bottle",
    "cup_plastic": "plastic cup litter",
    "cup_paper": "paper cup litter",
    "cigarette_butt": "cigarette butts on ground",
    "cigarette_pack": "empty cigarette pack",
    "snack_wrapper": "crisp packet litter",
    "vinyl_bag": "plastic bag litter",
    "delivery_container": "plastic food container takeaway",
    "food_box": "pizza box litter",
    "skewer_chopsticks": "disposable chopsticks",
    "mask": "discarded face mask",
    "milk_carton": "milk carton",
    "makgeolli": "makgeolli bottle",
    "lighter": "disposable lighter",
    "energy_drink": "Red Bull can",
    "tissue": "used tissue paper litter",
    "receipt_flyer": "flyer litter street",
}


def fetch(url, tries=5):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=30) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code in (429, 503) and i < tries - 1:
                wait = int(e.headers.get("Retry-After") or 0) or 5 * (i + 1)
                time.sleep(min(wait, 30))
                continue
            raise


def api(params):
    url = "https://commons.wikimedia.org/w/api.php?" + urllib.parse.urlencode({**params, "maxlag": 5})
    return json.loads(fetch(url).decode())


def strip(html):
    return re.sub(r"<[^>]+>", "", html or "").strip()


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    meta = []
    for key, q in QUERIES.items():
        d = api({"action": "query", "format": "json", "generator": "search", "gsrnamespace": 6, "gsrsearch": f"{q} filetype:bitmap",
                 "gsrlimit": 12, "prop": "imageinfo", "iiprop": "url|mime|extmetadata", "iiurlwidth": 800})
        pages = sorted((d.get("query") or {}).get("pages", {}).values(), key=lambda p: p.get("index", 99))
        n = 0
        for p in pages:
            ii = (p.get("imageinfo") or [{}])[0]
            em = ii.get("extmetadata", {})
            lic = strip(em.get("LicenseShortName", {}).get("value"))
            if ii.get("mime") not in ("image/jpeg", "image/png") or not OK_LICENSE.match(lic):
                continue
            src = ii.get("thumburl") or ii.get("url")
            fn = OUT / f"{key}_{n}.jpg"
            try:
                fn.write_bytes(fetch(src))
            except Exception as e:  # 다음 후보
                print("  받기 실패", key, e)
                continue
            meta.append({"file": fn.name, "query_key": key, "title": p.get("title"), "license": lic,
                         "author": strip(em.get("Artist", {}).get("value"))[:120],
                         "source": ii.get("descriptionurl")})
            n += 1
            time.sleep(1.0)
            if n >= 3:
                break
        print(f"{key:20} {n}장")
    (OUT / "candidates.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1), encoding="utf-8")
    print("후보", len(meta), "장 →", OUT)


if __name__ == "__main__":
    main()
