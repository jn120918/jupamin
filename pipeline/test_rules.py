# -*- coding: utf-8 -*-
"""점수 규칙(collect_pickups) DB 테스트 — 어뷰징 대책(보상 시간·하룻밤 상한·칸 몫)이 맞게 막는지.

    python -I pipeline/test_rules.py

운영 DB 에 붙지만 모든 일을 트랜잭션 하나에서 하고 끝에 되돌린다(rollback) — 아무것도 남지 않는다.
아직 적용 안 된 마이그레이션이 있으면 같은 트랜잭션 안에서 먼저 돌려 보므로, 운영 적용 전 점검용으로도 쓴다.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import db  # noqa: E402

BIN = "B01"
ITEMS = {  # 앱 scoreRules() 와 같은 모양의 작은 목록(계열 can: 두 칸이라 하나만으로는 세트가 안 됨)
    "can_soda": {"g": "can", "p": 10, "slot": True},
    "can_beer": {"g": "can", "p": 10, "slot": True},
    "cigarette_butt": {"g": "smoke", "p": 20, "slot": True},
    "lighter": {"g": "smoke", "p": 20, "slot": True},
    "other": {"g": "other", "p": 10, "slot": False},
}
OLD = {"newBonus": 20, "setBonus": 50, "evoAt": 3, "evoBonus": 30, "items": ITEMS, "crowdMult": 1}
NIGHT = "(date_trunc('day', (now() at time zone 'Asia/Seoul') - interval '6 hours') + interval '6 hours') at time zone 'Asia/Seoul'"
fails = []


def check(name, got, want):
    ok = got == want
    print(("  통과 " if ok else "  실패 ") + name + ("" if ok else f": {got!r} (기대 {want!r})"))
    if not ok:
        fails.append(name)


def run(cur):
    # 미적용 마이그레이션을 이 트랜잭션 안에서만
    cur.execute("select name from jupamin_meta.migrations")
    done = {r[0] for r in cur.fetchall()}
    for f in sorted(db.MIG.glob("*.sql")):
        if f.name not in done:
            cur.execute(f.read_text(encoding="utf-8"))
            print("이 트랜잭션 안에서 적용:", f.name)

    cur.execute("select count(*) from public.raids where status = 'live'")
    if cur.fetchone()[0]:
        raise SystemExit("진행 중 레이드가 있어 시간 규칙을 시험할 수 없음 — 레이드가 끝난 뒤 다시")
    cur.execute("update public.play_rules set open_from = null, open_until = null where id = 1")
    cur.execute("select extract(hour from (now() - interval '1 minute') at time zone 'Asia/Seoul')::int")
    h = cur.fetchone()[0]  # 시험용 줍기(1분 전)를 찍은 시각
    IN = {**OLD, "rewardFrom": h, "rewardTo": (h + 1) % 24, "nightCap": 30, "cellPerRisk": 3, "cellMin": 100000, "cellMax": 100000}
    OUT = {**IN, "rewardFrom": (h + 5) % 24, "rewardTo": (h + 6) % 24}

    def user():
        cur.execute(
            "insert into auth.users (id, aud, role, is_anonymous, created_at, updated_at) "
            "values (gen_random_uuid(), 'authenticated', 'authenticated', true, now(), now()) returning id"
        )
        return cur.fetchone()[0]

    def add(u, item="can_soda", ago="1 minute"):
        cur.execute(
            "insert into public.pickups (user_id, item, status, created_at) values (%s, %s, 'pending', now() - %s::interval) returning id",
            (u, item, ago),
        )
        return cur.fetchone()[0]

    def collect(u, rules):
        cur.execute(
            "select item, points, bonus, new_item, set_done, evolved, gate, night_n, night_cap, cell_n, cell_target "
            "from public.collect_pickups(%s, %s, %s::jsonb)",
            (u, BIN, json.dumps(rules)),
        )
        names = [d.name for d in cur.description]
        return [dict(zip(names, r)) for r in cur.fetchall()]

    print("옛 앱(규칙 숫자 없음)은 예전 그대로")
    u = user()
    add(u)
    r = collect(u, OLD)[0]
    check("막지 않음 · 10+20", (r["gate"], r["points"], r["bonus"], r["new_item"]), (None, 30, 20, True))

    print("보상 시간")
    u = user()
    add(u)
    r = collect(u, IN)[0]
    check("안: 점수", (r["gate"], r["points"], r["night_n"]), (None, 30, 1))
    u = user()
    add(u)
    r = collect(u, OUT)[0]
    check("밖: 점수 0 · 도감은 남음", (r["gate"], r["points"], r["bonus"], r["new_item"], r["night_n"]), ("off_hours", 0, 0, True, 0))
    cur.execute("select status, points, gate, crowd_mult from public.pickups where user_id = %s", (u,))
    check("밖: 줍기는 수집 완료로 기록", tuple(cur.fetchone()), ("collected", 0, "off_hours", 1))
    cur.execute("update public.play_rules set open_until = now() + interval '5 minutes' where id = 1")
    u = user()
    add(u)
    check("운영자가 연 시간: 점수", [(x["gate"], x["points"]) for x in collect(u, OUT)], [(None, 30)])
    cur.execute("update public.play_rules set open_until = now() - interval '2 minutes' where id = 1")
    u = user()
    add(u)
    check("연 시간이 지난 뒤 찍은 것은 다시 막힘", collect(u, OUT)[0]["gate"], "off_hours")
    u = user()
    add(u, ago="3 minutes")
    check("행사 중에 찍고 끝난 뒤 넣으면 점수", collect(u, OUT)[0]["gate"], None)
    cur.execute("update public.play_rules set open_from = now() - interval '150 seconds' where id = 1")
    u = user()
    add(u, ago="3 minutes")
    check("행사를 열기 전에 찍고 끝난 뒤 넣으면 막힘", collect(u, OUT)[0]["gate"], "off_hours")
    cur.execute("update public.play_rules set open_from = null, open_until = null where id = 1")

    print("보상 시간 경계(21~03): 찍은 시각 h 를 기준으로 시간대를 돌려 가며 24가지 확인")
    for shift in range(24):  # 찍은 시각이 21시대에서 shift 시간 뒤인 것과 같게 시간대를 옮긴다
        frm, to = (h - shift) % 24, (h - shift + 6) % 24
        u = user()
        add(u)
        got = collect(u, {**IN, "rewardFrom": frm, "rewardTo": to})[0]["gate"]
        want = None if shift < 6 else "off_hours"
        if got != want:
            check(f"시작 {shift}시간 뒤", got, want)
    check("24가지 확인 끝(6시간만 점수)", True, True)

    print("하룻밤 상한")
    u = user()
    for i in range(5):
        add(u, "can_soda", f"{60 - i} seconds")
    rows = collect(u, {**IN, "nightCap": 2})
    check("앞 2개만 점수", [x["gate"] for x in rows], [None, None, "night_cap", "night_cap", "night_cap"])
    check("상한 넘은 건 0점", [x["points"] for x in rows[2:]], [0, 0, 0])
    check("내 오늘 밤 점수 개수", [x["night_n"] for x in rows], [1, 2, 2, 2, 2])
    add(u)
    check("다음 인증에서도 상한 유지", collect(u, {**IN, "nightCap": 2})[0]["gate"], "night_cap")
    u2 = user()
    add(u2)
    check("상한은 사람마다 따로", collect(u2, {**IN, "nightCap": 2})[0]["gate"], None)
    u3 = user()
    add(u3)
    check("시간 밖 줍기", collect(u3, {**OUT, "nightCap": 1})[0]["gate"], "off_hours")
    add(u3)
    check("시간 밖 줍기는 상한에 안 셈", collect(u3, {**IN, "nightCap": 1})[0]["gate"], None)
    cur.execute("update public.pickups set collected_at = now() - interval '30 hours' where user_id = %s", (u3,))
    add(u3)
    check("어젯밤 기록은 오늘 상한에 안 셈", collect(u3, {**IN, "nightCap": 1})[0]["gate"], None)

    print("칸 몫(칸 청결도 비례)")
    cur.execute(
        f"select count(*) from public.pickups p join public.bins b on b.cell_id = p.cell_id "
        f"where b.id = %s and p.status = 'collected' and p.gate is null and p.collected_at >= {NIGHT}", (BIN,))
    n0 = cur.fetchone()[0]
    u = user()
    for i in range(3):
        add(u, "can_soda", f"{60 - i} seconds")
    rows = collect(u, {**IN, "cellPerRisk": 0, "cellMin": n0 + 2, "cellMax": n0 + 2})
    check("몫 2 남은 칸에 3개: 앞 2개만", [x["gate"] for x in rows], [None, None, "cell_full"])
    check("칸 몫은 점수 준 것만 셈", [x["cell_n"] for x in rows], [n0 + 1, n0 + 2, n0 + 2])
    check("칸 몫 표시", rows[0]["cell_target"], n0 + 2)
    cur.execute("select round(c.base_risk * 3)::int from public.cells c join public.bins b on b.cell_id = c.id where b.id = %s", (BIN,))
    raw = cur.fetchone()[0]
    u = user()
    add(u)
    r = collect(u, {**OUT, "cellMin": 20, "cellMax": 120})[0]
    check("실제 몫 = 위험×3 을 20~120 으로", r["cell_target"], max(20, min(120, raw)))

    print("인파 배수 · 레이드")
    u = user()
    add(u, "cigarette_butt")
    r = collect(u, {**IN, "crowdMult": 2, "crowdLevel": "붐빔"})[0]
    check("안: 담배꽁초 20×2 + 새 칸 20", (r["points"], r["bonus"]), (60, 20))
    cur.execute("select crowd_mult, crowd_level from public.pickups where user_id = %s", (u,))
    check("배수 기록", tuple(cur.fetchone()), (2, "붐빔"))
    u = user()
    add(u)
    collect(u, {**OUT, "crowdMult": 2, "crowdLevel": "붐빔"})
    cur.execute("select crowd_mult, crowd_level from public.pickups where user_id = %s", (u,))
    check("막히면 배수 기록 안 함", tuple(cur.fetchone()), (1, None))
    cur.execute(
        "insert into public.raids (name, area, status, starts_at, ends_at) "
        "values ('규칙 시험', 'kondae', 'live', now() - interval '1 minute', now() + interval '5 minutes') returning id")
    raid = cur.fetchone()[0]
    u = user()
    add(u)
    check("진행 중 레이드: 시간 밖이어도 점수", collect(u, OUT)[0]["gate"], None)
    cur.execute("select points from public.raid_events where raid_id = %s", (raid,))
    check("전광판 소식 점수", [x[0] for x in cur.fetchall()], [30])
    cur.execute("update public.raids set status = 'ended', starts_at = now() - interval '10 minutes', ends_at = now() - interval '5 minutes' where id = %s", (raid,))
    u = user()
    add(u, ago="6 minutes")
    check("레이드 중에 찍고 끝난 뒤 넣으면 점수", collect(u, OUT)[0]["gate"], None)
    u = user()
    add(u, ago="4 minutes")
    check("레이드가 끝난 뒤 찍은 것은 막힘", collect(u, OUT)[0]["gate"], "off_hours")
    cur.execute("update public.raids set status = 'ready' where id = %s", (raid,))
    u = user()
    add(u, ago="6 minutes")
    check("시작 안 한 레이드는 상관없음", collect(u, OUT)[0]["gate"], "off_hours")
    cur.execute("delete from public.raids where id = %s", (raid,))
    print("한 번에 많이")
    u = user()
    for i in range(45):
        add(u, "other", f"{60 + i} seconds")
    rows = collect(u, IN)
    check("45개를 한 번에: 45개 모두 처리 · 점수는 30개", (len(rows), sum(1 for x in rows if x["gate"] is None)), (45, 30))

    print("진화 · 세트 · 빈 인증")
    u = user()
    for i in range(3):
        add(u, "can_soda", f"{60 - i} seconds")
    rows = collect(u, IN)
    check("3번째 진화 +30", (rows[2]["evolved"], rows[2]["points"]), (True, 40))
    u = user()
    add(u, "can_soda", "60 seconds")
    add(u, "can_beer", "50 seconds")
    rows = collect(u, IN)
    check("세트 완성 +50", (rows[1]["set_done"], rows[1]["bonus"]), ("can", 70))
    check("두 번 인증하면 빈 결과", collect(u, IN), [])
    u = user()
    add(u, "can_soda", "60 seconds")
    r = collect(u, OUT)[0]
    check("막힌 첫 줍기: 도감 새 칸 표시만", (r["new_item"], r["points"]), (True, 0))
    add(u, "can_soda", "50 seconds")
    r = collect(u, IN)[0]
    check("그 뒤 점수 받는 첫 줍기에서 새 칸 보너스", (r["new_item"], r["points"], r["bonus"]), (False, 30, 20))
    add(u, "can_soda", "40 seconds")
    check("새 칸 보너스는 한 번만(3번째는 진화 +30)", [(x["points"], x["evolved"]) for x in collect(u, IN)], [(40, True)])
    add(u, "can_beer", "30 seconds")
    r = collect(u, OUT)[0]
    check("막힌 채 세트 완성: 표시만", (r["set_done"], r["points"]), ("can", 0))
    add(u, "can_beer", "20 seconds")
    r = collect(u, IN)[0]
    check("점수 받으며 세트 완성: +20 +50", (r["set_done"], r["points"], r["bonus"]), (None, 80, 70))
    u = user()
    add(u, "other")
    r = collect(u, IN)[0]
    check("기타 쓰레기는 도감 칸이 아니라 보너스 없음", (r["new_item"], r["points"], r["bonus"]), (False, 10, 0))
    u = user()
    add(u, ago="121 minutes")
    check("2시간 지난 대기 줍기는 인증 안 됨", collect(u, IN), [])


conn = db.connect()
try:
    with conn.cursor() as c:
        run(c)
finally:
    conn.rollback()
    conn.close()
    print("되돌림(rollback) 완료")

print("모두 통과" if not fails else f"실패 {len(fails)}건: {fails}")
sys.exit(1 if fails else 0)
