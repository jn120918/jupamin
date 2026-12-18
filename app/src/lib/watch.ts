// 운영 콘솔 '살펴볼 기록'(기획안 4-3 이상치 탐지) — 오늘 밤 줍기에서 점수를 노린 것처럼 보이는 사람을 골라 낸다.
// 저절로 벌점을 주지 않는다. 점수는 이미 상한·칸 몫·같은 사진 막기가 제한하고, 여기서는 사람이 볼 목록만 만든다.
import type { Gate } from "@/lib/rules";

export type WatchPickup = { user_id: string; crew: string | null; item: string | null; status: string; gate: Gate | null; created_at: string; collected_at: string | null };
export type WatchCall = { user_id: string; kind: string };
export type WatchFlag = "dup" | "household" | "copy" | "burst" | "same" | "cap" | "cell";
export type WatchRow = { user: string; crew: string | null; collected: number; scored: number; flags: { kind: WatchFlag; n: number }[] };

/** 이 수를 넘으면 목록에 올린다 */
export const WATCH_AT: Record<WatchFlag, number> = {
  dup: 2, // 같은 사진 다시 올림
  household: 2, // 생활 쓰레기
  copy: 1, // 본가 방 브랜드 사진이 화면·인쇄물로 보임(AI 판단, 잘못 볼 수 있음)
  burst: 20, // 10분 안 찍은 개수
  same: 10, // 한 번 인증에 같은 품목
  cap: 1, // 하룻밤 상한을 넘긴 개수
  cell: 5, // 다 치운 칸에 더 넣은 개수
};
export const FLAG_LABEL: Record<WatchFlag, (n: number) => string> = {
  dup: (n) => `같은 사진 ${n}번`,
  household: (n) => `생활 쓰레기 ${n}번`,
  copy: (n) => `화면·인쇄물 사진 ${n}번`,
  burst: (n) => `10분에 ${n}개`,
  same: (n) => `한 번에 같은 품목 ${n}개`,
  cap: (n) => `상한 넘겨 ${n}개`,
  cell: (n) => `다 치운 칸에 ${n}개`,
};

export function watchList(pickups: WatchPickup[], calls: WatchCall[]): WatchRow[] {
  const by = new Map<string, { crew: string | null; list: WatchPickup[]; dup: number; household: number; copy: number }>();
  const of = (id: string) => {
    let u = by.get(id);
    if (!u) by.set(id, (u = { crew: null, list: [], dup: 0, household: 0, copy: 0 }));
    return u;
  };
  for (const p of pickups) {
    const u = of(p.user_id);
    u.crew ??= p.crew;
    u.list.push(p);
  }
  for (const c of calls) {
    if (c.kind === "dup_photo" || c.kind === "dup_brand") of(c.user_id).dup++; // dup_brand: 다른 사람과 같은 브랜드 사진
    if (c.kind === "household") of(c.user_id).household++;
    if (c.kind === "copy_brand") of(c.user_id).copy++;
  }
  const rows: WatchRow[] = [];
  for (const [id, u] of by) {
    const done = u.list.filter((p) => p.status === "collected");
    const batch = new Map<string, number>(); // 한 번 인증(같은 시각) × 품목
    for (const p of done) {
      const k = `${p.collected_at}|${p.item}`;
      batch.set(k, (batch.get(k) ?? 0) + 1);
    }
    const n: Record<WatchFlag, number> = {
      dup: u.dup,
      household: u.household,
      copy: u.copy,
      burst: maxInWindow(u.list.map((p) => Date.parse(p.created_at)), 10 * 60_000),
      same: Math.max(0, ...batch.values()),
      cap: done.filter((p) => p.gate === "night_cap").length,
      cell: done.filter((p) => p.gate === "cell_full").length,
    };
    const flags = (Object.keys(WATCH_AT) as WatchFlag[]).filter((k) => n[k] >= WATCH_AT[k]).map((kind) => ({ kind, n: n[kind] }));
    if (flags.length) rows.push({ user: id.slice(0, 4), crew: u.crew, collected: done.length, scored: done.filter((p) => !p.gate).length, flags });
  }
  return rows.sort((a, b) => b.flags.length - a.flags.length || b.collected - a.collected);
}

/** 시각들(ms) 가운데 길이 w 창 하나에 가장 많이 든 개수 */
export function maxInWindow(times: number[], w: number) {
  const t = [...times].sort((a, b) => a - b);
  let best = 0;
  for (let i = 0, j = 0; i < t.length; i++) {
    while (t[i] - t[j] >= w) j++;
    best = Math.max(best, i - j + 1);
  }
  return best;
}
