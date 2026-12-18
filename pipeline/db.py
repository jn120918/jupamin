# -*- coding: utf-8 -*-
"""Supabase(jupamin) DB 작업 — 마이그레이션 적용 · 칸 데이터 넣기 · 상태 확인.

    python -I pipeline/db.py migrate      supabase/migrations/*.sql 중 아직 안 넣은 것 적용
    python -I pipeline/db.py seed-cells   app/public/data/risk.geojson → public.cells (있으면 갱신)
    python -I pipeline/db.py seed-bins    시연용 수거함 4개(건대 핵심 골목 칸) 넣기
    python -I pipeline/db.py rotate-bins  수거함 비밀값 새로 뽑기(예전 수거함 QR 무효) → make_qr.py → pnpm print:qr
    python -I pipeline/db.py status       테이블·정책·행 수 확인
    python -I pipeline/db.py reset-play   테스트·연습 기록 지우기 — 기본은 '얼마나 지울지'만 보여 줌
        --apply                    실제로 지움('지우기' 입력 확인)
        --apply --confirm=지우기    입력 없이 지움(사용자 승인을 받은 뒤에만)
    지우는 것: 크루·멤버·줍기·레이드·전광판 소식·호출 기록·줍기 사진·익명 사용자. 남기는 것: 칸(cells)·수거함(bins).

접속 정보는 루트 .env.local(SUPABASE_PROJECT_REF, SUPABASE_DB_PASSWORD)에서 읽고 출력하지 않는다.
세션 풀러(5432)로 접속한다(직접 접속은 IPv6 전용이라 회피).
"""
import json
import sys
from pathlib import Path

import psycopg

sys.stdout.reconfigure(encoding="utf-8")
ROOT = Path(__file__).resolve().parent.parent
MIG = ROOT / "supabase" / "migrations"
RISK = ROOT / "app" / "public" / "data" / "risk.geojson"


def env():
    vals = {}
    for line in (ROOT / ".env.local").read_text(encoding="utf-8").splitlines():
        if "=" in line and not line.startswith("#"):
            k, v = line.split("=", 1)
            vals[k.strip()] = v.strip()
    return vals


def connect():
    e = env()
    ref, pw = e["SUPABASE_PROJECT_REF"], e["SUPABASE_DB_PASSWORD"]
    last = None
    for host in ("aws-1-ap-northeast-2.pooler.supabase.com", "aws-0-ap-northeast-2.pooler.supabase.com"):
        try:
            conn = psycopg.connect(host=host, port=5432, dbname="postgres", user=f"postgres.{ref}", password=pw,
                                   sslmode="require", connect_timeout=15)
            print("접속:", host)
            return conn
        except Exception as ex:  # 다음 후보 호스트
            last = ex
    raise SystemExit(f"DB 접속 실패: {type(last).__name__}: {str(last).splitlines()[0][:160]}")


def migrate():
    with connect() as conn, conn.cursor() as cur:
        cur.execute("create schema if not exists jupamin_meta")
        cur.execute("create table if not exists jupamin_meta.migrations (name text primary key, applied_at timestamptz default now())")
        cur.execute("select name from jupamin_meta.migrations")
        done = {r[0] for r in cur.fetchall()}
        for f in sorted(MIG.glob("*.sql")):
            if f.name in done:
                print("건너뜀(이미 적용):", f.name)
                continue
            cur.execute(f.read_text(encoding="utf-8"))
            cur.execute("insert into jupamin_meta.migrations (name) values (%s)", (f.name,))
            print("적용:", f.name)
        conn.commit()


def seed_cells():
    fc = json.loads(RISK.read_text(encoding="utf-8"))
    rows = [(p["id"], p["area"], p.get("road"), json.dumps(f["geometry"]), float(p["b"]))
            for f in fc["features"] for p in [f["properties"]]]
    with connect() as conn, conn.cursor() as cur:
        cur.executemany(
            """insert into public.cells (id, area, road, geom, base_risk)
               values (%s, %s, %s, extensions.st_setsrid(extensions.st_geomfromgeojson(%s), 4326), %s)
               on conflict (id) do update set area = excluded.area, road = excluded.road,
                 geom = excluded.geom, base_risk = excluded.base_risk""",
            rows,
        )
        conn.commit()
        cur.execute("select area, count(*) from public.cells group by area order by area")
        print("cells:", dict(cur.fetchall()))


DEMO_BINS = [  # 시연용 수거함: 건대맛의거리 핵심 골목의 가장 위험한 칸 하나씩
    ("B01", "동일로22길"),
    ("B02", "아차산로33길"),
    ("B03", "능동로19길"),
    ("B04", "능동로13길"),
]


def seed_bins():
    with connect() as conn, conn.cursor() as cur:
        for bin_id, road in DEMO_BINS:
            cur.execute("select id from public.cells where area='kondae' and road=%s order by base_risk desc limit 1", (road,))
            row = cur.fetchone()
            if not row:
                raise SystemExit(f"칸 없음: {road}")
            cur.execute(
                """insert into public.bins (id, label, cell_id) values (%s, %s, %s)
                   on conflict (id) do update set label = excluded.label, cell_id = excluded.cell_id""",
                (bin_id, road, row[0]),
            )
        conn.commit()
        cur.execute("select id, label, cell_id from public.bins order by id")
        for r in cur.fetchall():
            print("  수거함", r)


def rotate_bins():
    """수거함 비밀값을 새로 뽑는다 — 예전에 찍힌 수거함 QR 은 더 이상 통하지 않는다. 다음에 make_qr.py → pnpm print:qr."""
    with connect() as conn, conn.cursor() as cur:
        cur.execute("update public.bins set secret = encode(extensions.gen_random_bytes(16), 'hex')")
        n = cur.rowcount
        conn.commit()
        print(f"  수거함 비밀값 {n}개를 새로 뽑음(값은 출력하지 않음)")


def status():
    with connect() as conn, conn.cursor() as cur:
        cur.execute("""select c.relname, c.relrowsecurity,
                              (select count(*) from pg_policies p where p.schemaname='public' and p.tablename=c.relname)
                       from pg_class c join pg_namespace n on n.oid=c.relnamespace
                       where n.nspname='public' and c.relkind='r' order by 1""")
        for name, rls, pol in cur.fetchall():
            cur2 = conn.cursor()
            cur2.execute(f'select count(*) from public."{name}"')
            print(f"  {name:10} RLS={'켜짐' if rls else '꺼짐'}  정책 {pol}개  행 {cur2.fetchone()[0]}")
        cur.execute("select proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and proname in ('crew_scores','lit_cells')")
        print("  함수:", [r[0] for r in cur.fetchall()])
        cur.execute("select tablename from pg_publication_tables where pubname='supabase_realtime' and schemaname='public'")
        print("  실시간:", [r[0] for r in cur.fetchall()])
        cur.execute("""select has_column_privilege('anon','public.bins','secret','select'),
                              has_column_privilege('anon','public.bins','label','select')""")
        s, l = cur.fetchone()
        print(f"  bins.secret 앱에서 읽기: {'가능(문제)' if s else '불가(정상)'} · bins.label 읽기: {'가능' if l else '불가'}")


PLAY_TABLES = ["raid_events", "pickups", "raids", "members", "crews", "api_calls"]


def _storage(method, path, body=None):
    """Supabase Storage API(서버 비밀 키) — 사진은 SQL 로 직접 못 지운다."""
    import urllib.request
    e = env()
    url = e["NEXT_PUBLIC_SUPABASE_URL"].rstrip("/") + "/storage/v1/" + path
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method, headers={
        "apikey": e["SUPABASE_SECRET_KEY"], "authorization": "Bearer " + e["SUPABASE_SECRET_KEY"],
        "content-type": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read() or b"null")


def _photo_paths():
    paths = []
    for folder in _storage("POST", "object/list/pickups", {"prefix": "", "limit": 1000}) or []:
        if folder.get("id") is None:  # 폴더(사용자 id)
            for f in _storage("POST", "object/list/pickups", {"prefix": folder["name"], "limit": 1000}) or []:
                paths.append(f"{folder['name']}/{f['name']}")
        else:
            paths.append(folder["name"])
    return paths


def reset_play():
    apply = "--apply" in sys.argv
    confirm = next((a.split("=", 1)[1] for a in sys.argv if a.startswith("--confirm=")), None)
    with connect() as conn, conn.cursor() as cur:
        counts = {}
        for t in PLAY_TABLES:
            cur.execute(f'select count(*) from public."{t}"')
            counts[t] = cur.fetchone()[0]
        cur.execute("select count(*) from auth.users where is_anonymous")
        counts["익명 사용자"] = cur.fetchone()[0]
        photos = _photo_paths()
        counts["줍기 사진"] = len(photos)
        print("지울 것:", " · ".join(f"{k} {v}" for k, v in counts.items()))
        cur.execute("select count(*) from public.cells"); cells = cur.fetchone()[0]
        cur.execute("select count(*) from public.bins"); bins = cur.fetchone()[0]
        print(f"남길 것: 칸 {cells} · 수거함 {bins}")
        if not apply:
            print("(미리 보기만 했어요. 실제로 지우려면 --apply)")
            return
        if confirm != "지우기":
            if input("정말 지울까요? 지우려면 '지우기' 입력: ").strip() != "지우기":
                print("취소했어요.")
                return
        for i in range(0, len(photos), 100):
            _storage("DELETE", "object/pickups", {"prefixes": photos[i:i + 100]})
        for t in PLAY_TABLES:
            cur.execute(f'delete from public."{t}"')
        cur.execute("delete from auth.users where is_anonymous")
        conn.commit()
        print("지웠어요. 남은 사진:", len(_photo_paths()))


if __name__ == "__main__":
    {"migrate": migrate, "seed-cells": seed_cells, "seed-bins": seed_bins, "rotate-bins": rotate_bins, "status": status,
     "reset-play": reset_play}[sys.argv[1]]()
