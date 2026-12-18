"use client";
// 참여자 정보: 익명 로그인 → 멤버·크루 확인/생성. 크루 점수는 Supabase crew_scores 집계.
import { useCallback, useEffect, useState } from "react";
import { ensureSession, supabase } from "@/lib/supabase/browser";

export type Crew = { id: string; name: string; color: string };
export type CrewScore = { crew_id: string; name: string; color: string; cells: number; pickups: number; points: number };
export type Me = { userId: string; nickname: string | null; crew: Crew | null };

// 낱말을 바꾸면 DB 제약 crews_name_made(마이그레이션 20261130140000)도 같이 바꿔야 한다
const ADJ = ["새벽", "반딧불", "골목", "달빛", "화양", "한밤", "별빛", "네온"];
const NOUN = ["세탁소", "줍줍단", "순찰대", "레이드", "청소부", "런크루", "탐험대", "수집가"];
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
export const randomCrewName = () => `${pick(ADJ)}${pick(NOUN)} ${Math.floor(10 + Math.random() * 90)}`;
export const randomNickname = () => `줍는 사람 ${Math.floor(1000 + Math.random() * 9000)}`;

export async function loadMe(): Promise<Me> {
  const s = await ensureSession();
  const sb = supabase();
  const { data: m, error } = await sb.from("members").select("nickname, crew_id, crews(id, name, color)").eq("user_id", s.user.id).maybeSingle();
  if (error) throw error; // 못 읽은 것을 '크루 없음'으로 보지 않게(새 크루로 바뀌지 않게)
  const crew = (m?.crews as unknown as Crew | null) ?? null;
  return { userId: s.user.id, nickname: m?.nickname ?? null, crew };
}

/** /join: 크루 합류(초대 crew id) 또는 새 크루 만들기 */
export async function joinOrCreate(inviteCrewId: string | null): Promise<Me> {
  const me = await loadMe();
  const sb = supabase();
  if (inviteCrewId && me.crew?.id !== inviteCrewId) {
    const { data: c, error: e0 } = await sb.from("crews").select("id, name, color").eq("id", inviteCrewId).maybeSingle();
    if (e0 && e0.code !== "22P02") throw e0; // 22P02 = 초대 주소가 크루 번호 모양이 아님 → 새 크루로
    if (c) {
      const { error: e1 } = await sb.from("members").upsert({ user_id: me.userId, crew_id: c.id, nickname: me.nickname ?? randomNickname() });
      if (e1) throw e1;
      return { ...me, crew: c as Crew };
    }
  }
  if (me.crew) return me;
  const { data: crew, error } = await sb.from("crews").insert({ name: randomCrewName() }).select("id, name, color").single();
  if (error || !crew) throw new Error(error?.message || "크루를 만들지 못했어요");
  const nickname = me.nickname ?? randomNickname();
  const { error: e2 } = await sb.from("members").upsert({ user_id: me.userId, crew_id: crew.id, nickname });
  if (e2) throw new Error(e2.message);
  return { userId: me.userId, nickname, crew: crew as Crew };
}

export async function loadScores(): Promise<CrewScore[]> {
  const { data, error } = await supabase().rpc("crew_scores", { p_raid: null });
  if (error) throw error;
  return (data as CrewScore[]) ?? [];
}

export type LitCell = { cell_id: string; pickups: number; last_at: string };
/** 켜진 칸과 칸마다 줍기 수 · 마지막 시각(반딧불 맵에서 칸을 누르면 보여 줌) */
export async function loadLitInfo(): Promise<LitCell[]> {
  const { data, error } = await supabase().rpc("lit_cells", { p_raid: null });
  if (error) throw error;
  return ((data as LitCell[]) ?? []).map((r) => ({ cell_id: r.cell_id, pickups: Number(r.pickups), last_at: r.last_at }));
}

export type CellItem = { item: string; n: number };
/** 칸에서 수거함에 넣은 품목별 개수(많은 것부터 8개) — 골목 수배서의 '대장 깨비'·'출몰 깨비'. 누가 넣었는지는 안 줌 */
export async function loadCellItems(cell: string): Promise<CellItem[]> {
  const { data, error } = await supabase().rpc("cell_items", { p_cell: cell });
  if (error) throw error;
  return ((data as CellItem[]) ?? []).map((r) => ({ item: r.item, n: Number(r.n) }));
}

/** 화면에서 쓰는 훅: 멤버가 없으면 /join 으로 보낸다 */
export function useMe(redirectIfNoCrew = true) {
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState<string | null>(null);
  const refresh = useCallback(async () => {
    try {
      const m = await loadMe();
      if (!m.crew && redirectIfNoCrew) {
        window.location.replace(`/join?next=${encodeURIComponent(location.pathname + location.search)}`);
        return true;
      }
      setMe(m);
      setError(null);
      return true;
    } catch (e) {
      setError(String((e as Error).message || e));
      return false;
    }
  }, [redirectIfNoCrew]);
  useEffect(() => {
    let alive = true;
    let t: ReturnType<typeof setTimeout> | null = null;
    // 망이 잠깐 끊겼으면 조금씩 늘려 가며 다시(3 · 6 · 12 · 24초)
    const run = async (n: number) => {
      const ok = await refresh();
      if (alive && !ok && n < 4) t = setTimeout(() => void run(n + 1), 3000 * 2 ** n);
    };
    void run(0);
    return () => {
      alive = false;
      if (t) clearTimeout(t);
    };
  }, [refresh]);
  return { me, error, refresh };
}
