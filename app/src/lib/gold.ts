// 금 나와라 뚝딱 — 이웃 기부 미션(docs/24). 기업이 기본 기부를 먼저 약속하고(꼭 전달), 모두가 줍깨비를 정화해 도깨비 대장 방망이에 금빛을 채우면 덤이 더해진다.
// 시연은 가상 기업 반짝음료(안쪽 id coca-cola, 실제 기업과 무관)의 두 번째 미션이다(첫째는 본가 방 사례금). 기부금은 기업이 받는 곳에 직접 낸다 — 줍파민은 받지도 옮기지도 않는다.
// 오늘은 미션 하나를 코드 상수로 둔다(DB 표 없음). 셈은 서버(/api/gold)가 기존 줍기 기록을 읽기만 해서 한다:
// 수거함에 넣어 점수를 받은 정화(status collected, gate 없음), 미션 시간 안, 한 사람 perPerson 마리까지. 점수·쿠폰·사례금 계산은 건드리지 않는다.

export const GOLD = {
  id: "gold-20261219",
  sponsorId: "coca-cola", // lib/partners.ts
  sponsor: "반짝음료", // 시연용 가상 기업(partners.ts)
  cause: "광진 이웃 돕기",
  startsAt: "2026-12-19T07:00:00+09:00",
  endsAt: "2026-12-19T13:00:00+09:00",
  pledgeWon: 10_000_000,
  stages: [
    { at: 10, bonusWon: 1_000_000 },
    { at: 20, bonusWon: 1_000_000 },
  ],
  perPerson: 5,
} as const;

export type GoldPhase = "soon" | "live" | "ended";
export type GoldStage = { at: number; bonusWon: number; reachedAt: string | null };
export type GoldState = {
  id: string;
  state: GoldPhase;
  sponsor: string;
  sponsorId: string;
  cause: string;
  startsAt: string;
  endsAt: string;
  pledgeWon: number;
  perPerson: number;
  n: number; // 방망이에 찬 금빛(한 사람 perPerson 마리까지 센 정화 수)
  people: number; // 보탠 사람(서로 다른 계정)
  stages: GoldStage[];
  mine: { n: number; crossed: number[] } | null; // 로그인한 본인만: 내가 보탠 수, 내 정화가 넘긴 단계(0부터)
  detail?: GoldDetail;
};
export type GoldDetail = { all: number; capped: number; byItem: { k: string; n: number }[]; byHour: { h: string; n: number }[] };
export type GoldRow = { id: string; user_id: string; collected_at: string };

export const goldPhase = (now: number, from: string = GOLD.startsAt, to: string = GOLD.endsAt): GoldPhase =>
  now < Date.parse(from) ? "soon" : now < Date.parse(to) ? "live" : "ended";

/** 줍기 기록(collected_at, id 순)을 세어 방망이 금빛을 만든다 — 한 사람 perPerson 마리까지, 단계마다 넘긴 정화의 시각과 사람 */
export function computeGold(rows: GoldRow[], me?: string | null) {
  const per = new Map<string, number>();
  const by: (string | null)[] = GOLD.stages.map(() => null);
  const stages: GoldStage[] = GOLD.stages.map((s) => ({ at: s.at, bonusWon: s.bonusWon, reachedAt: null }));
  let n = 0;
  for (const r of rows) {
    const k = per.get(r.user_id) ?? 0;
    if (k >= GOLD.perPerson) continue;
    per.set(r.user_id, k + 1);
    n++;
    stages.forEach((s, i) => {
      if (n === s.at) {
        s.reachedAt = r.collected_at;
        by[i] = r.user_id;
      }
    });
  }
  const mine = me ? { n: per.get(me) ?? 0, crossed: by.flatMap((u, i) => (u === me ? [i] : [])) } : null;
  return { n, people: per.size, stages, mine };
}

/** 다음 단계(없으면 null) */
export const nextStage = (g: Pick<GoldState, "n" | "stages">) => g.stages.find((s) => g.n < s.at) ?? null;
/** 지금까지 나온 덤 */
export const bonusSoFar = (g: Pick<GoldState, "stages">) => g.stages.reduce((a, s) => a + (s.reachedAt ? s.bonusWon : 0), 0);
/** 방망이 끝(마지막 단계) */
export const goldTop = (g: Pick<GoldState, "stages">) => g.stages[g.stages.length - 1]?.at ?? 1;

export const wonKo = (n: number) => (n >= 10_000 && n % 10_000 === 0 ? `${(n / 10_000).toLocaleString("ko-KR")}만 원` : `${n.toLocaleString("ko-KR")}원`);

// 넘긴 사람 덮개를 한 번만 띄우도록 이 휴대폰에 본 단계를 적어 둔다
export const SEEN_GOLD = "jupamin.seenGold";
export function seenGold(): string[] {
  try {
    return (localStorage.getItem(SEEN_GOLD) ?? "").split(",").filter(Boolean);
  } catch {
    return [];
  }
}
export function markGoldSeen(key: string) {
  try {
    localStorage.setItem(SEEN_GOLD, [...new Set([...seenGold(), key])].join(","));
  } catch {}
}
