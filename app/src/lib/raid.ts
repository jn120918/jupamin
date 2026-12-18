"use client";
// 클린 레이드(행사 모드) — 전광판·맵이 함께 쓰는 읽기·실시간 도구. 공개 키로 읽는다(로그인 불필요).
import { useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase/browser";

export type Raid = {
  id: string;
  name: string;
  area: string;
  status: "ready" | "live" | "ended";
  starts_at: string | null;
  ends_at: string | null;
  minutes: number | null;
  target_cells: string[];
};
export type BoardRow = { crew_id: string; name: string; color: string; cells: number; pickups: number; points: number; last_at: string };
export type CellOwner = { cell_id: string; crew_id: string | null; crew_name: string | null; crew_color: string | null; pickups: number; first_at: string };
export type RaidEvent = {
  id: number;
  raid_id: string;
  crew_id: string | null;
  crew_name: string | null;
  crew_color: string | null;
  item: string;
  cell_id: string | null;
  road: string | null;
  points: number;
  first_clear: boolean;
  evolved?: boolean; // 이 줍기로 줍깨비가 진화했나
  created_at: string;
};
export type Phase = "ready" | "live" | "ended";

const RAID_COLS = "id, name, area, status, starts_at, ends_at, minutes, target_cells";

/** 실제 상태: 진행 중이어도 끝나는 시각이 지나면 '종료' */
/** now 가 0 이면 아직 시계를 모르는 첫 화면(미리 만든 화면) */
export function phaseOf(r: Raid | null, now: number): Phase {
  if (!r) return "ready";
  if (r.status === "ended") return "ended";
  if (r.status === "live") return now && r.ends_at && now >= Date.parse(r.ends_at) ? "ended" : "live";
  return "ready";
}

export function remainingMs(r: Raid | null, now: number) {
  if (!r?.ends_at || r.status === "ready") return (r?.minutes ?? 0) * 60_000;
  if (!now) return 0;
  return Math.max(0, Date.parse(r.ends_at) - now);
}

export function fmtClock(ms: number) {
  const s = Math.ceil(ms / 1000);
  const mmss = `${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  // 1시간 넘는 레이드(본선 24시간 레이드)는 '시:분:초'
  return s >= 3600 ? `${Math.floor(s / 3600)}:${mmss}` : `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

/** 서버 시각과 기기 시각 차이를 한 번 재서, 매 tick 마다 서버 기준 '지금'을 준다 */
export function useServerNow(tickMs = 250) {
  const offset = useRef(0);
  const [now, setNow] = useState(0); // 미리 만든 화면에서는 시각을 쓰지 않는다
  useEffect(() => {
    let alive = true;
    const t0 = Date.now();
    fetch("/api/now", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { now: number }) => {
        if (alive) offset.current = d.now - (t0 + Date.now()) / 2;
      })
      .catch(() => {});
    const tick = () => setNow(Date.now() + offset.current);
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, tickMs);
    return () => {
      alive = false;
      clearTimeout(first);
      clearInterval(t);
    };
  }, [tickMs]);
  return now;
}

export async function loadRaid(id: string) {
  const { data, error } = await supabase().from("raids").select(RAID_COLS).eq("id", id).maybeSingle();
  if (error) throw error;
  return (data as Raid | null) ?? null;
}

/** 맵·전광판 첫 화면용: 진행 중 레이드, 없으면 최근(60분 안) 끝난 레이드 */
export async function loadActiveRaid(): Promise<Raid | null> {
  const sb = supabase();
  const { data: live, error: e1 } = await sb.from("raids").select(RAID_COLS).eq("status", "live").order("starts_at", { ascending: false }).limit(1);
  if (e1) throw e1;
  const r = (live?.[0] as Raid | undefined) ?? null;
  if (r && r.ends_at && Date.parse(r.ends_at) > Date.now() - 60 * 60_000) return r;
  const since = new Date(Date.now() - 60 * 60_000).toISOString();
  const { data: ended, error: e2 } = await sb
    .from("raids")
    .select(RAID_COLS)
    .eq("status", "ended")
    .gt("ends_at", since)
    .order("ends_at", { ascending: false })
    .limit(1);
  if (e2) throw e2;
  return (ended?.[0] as Raid | undefined) ?? r;
}

export async function loadLatestRaid(): Promise<Raid | null> {
  const { data, error } = await supabase().from("raids").select(RAID_COLS).order("created_at", { ascending: false }).limit(1);
  if (error) throw error;
  return (data?.[0] as Raid | undefined) ?? null;
}

export async function loadBoard(id: string) {
  const { data, error } = await supabase().rpc("raid_board", { p_raid: id });
  if (error) throw error;
  return ((data as BoardRow[]) ?? []).map((r) => ({ ...r, cells: Number(r.cells), pickups: Number(r.pickups), points: Number(r.points) }));
}

export async function loadCells(id: string) {
  const { data, error } = await supabase().rpc("raid_cells", { p_raid: id });
  if (error) throw error;
  return (data as CellOwner[]) ?? [];
}

export type BinInfo = { id: string; label: string; cell_id: string };
export async function loadBins() {
  const { data, error } = await supabase().from("bins").select("id, label, cell_id").order("id");
  if (error) throw error;
  return (data as BinInfo[]) ?? [];
}

export async function loadEvents(id: string, limit = 6) {
  const { data, error } = await supabase().from("raid_events").select("*").eq("raid_id", id).order("id", { ascending: false }).limit(limit);
  if (error) throw error;
  return (data as RaidEvent[]) ?? [];
}

export type LiveState = {
  raid: Raid | null;
  board: BoardRow[];
  cells: CellOwner[];
  events: RaidEvent[];
  /** 실시간으로 막 들어온 소식(받은 시각 포함) — '정화 완료!' 연출용 */
  last: (RaidEvent & { receivedAt: number }) | null;
  connected: boolean;
  loaded: boolean;
};

/** 새 소식 하나를 순위표·정화 칸에 바로 더한다(정확한 값은 곧 다시 읽어 맞춤) */
function applyEvent(s: LiveState, ev: RaidEvent): Pick<LiveState, "board" | "cells"> {
  let board = s.board;
  if (ev.crew_id) {
    const i = board.findIndex((b) => b.crew_id === ev.crew_id);
    const row: BoardRow =
      i >= 0
        ? { ...board[i], points: board[i].points + ev.points, pickups: board[i].pickups + 1, cells: board[i].cells + (ev.first_clear ? 1 : 0), last_at: ev.created_at }
        : { crew_id: ev.crew_id, name: ev.crew_name ?? "참여자", color: ev.crew_color ?? "", cells: 1, pickups: 1, points: ev.points, last_at: ev.created_at };
    board = [...board.filter((b) => b.crew_id !== ev.crew_id), row].sort(
      (a, b) => b.points - a.points || b.cells - a.cells || Date.parse(a.last_at) - Date.parse(b.last_at),
    );
  }
  const cells =
    ev.first_clear && ev.cell_id && !s.cells.some((c) => c.cell_id === ev.cell_id)
      ? [...s.cells, { cell_id: ev.cell_id, crew_id: ev.crew_id, crew_name: ev.crew_name, crew_color: ev.crew_color, pickups: 1, first_at: ev.created_at }]
      : s.cells;
  return { board, cells };
}

/**
 * 레이드 하나를 실시간으로 따라간다.
 * - Supabase Realtime: raid_events 새 행(수거함 인증) · raids 변경(시작·종료)
 * - 연결이 끊기면 2초 뒤 다시 구독하고 전부 다시 읽는다. 10초마다·화면 복귀·네트워크 복구 때도 다시 읽는다.
 */
export function useRaidLive(raidId: string | null): LiveState {
  const [st, setSt] = useState<LiveState>({ raid: null, board: [], cells: [], events: [], last: null, connected: false, loaded: false });

  useEffect(() => {
    if (!raidId) return;
    let alive = true;
    // 다시 읽기는 늦게 시작한 것이 이긴다(응답 순서가 뒤바뀌어도 오래된 결과가 새 결과를 덮지 않게)
    let seq = 0;
    let applied = 0;
    const refetch = () => {
      const my = ++seq;
      return Promise.all([loadRaid(raidId), loadBoard(raidId), loadCells(raidId), loadEvents(raidId)]).then(([raid, board, cells, events]) => {
        if (!alive || my < applied) return;
        applied = my;
        setSt((s) => ({ ...s, raid, board, cells, events, loaded: true }));
      }).catch(() => {}); // 한 번 못 읽으면 지금 화면을 그대로 두고 다음 차례에(10초)
    };
    let ch: RealtimeChannel | null = null;
    let retry: ReturnType<typeof setTimeout> | null = null;
    let debounce: ReturnType<typeof setTimeout> | null = null;
    const sb = supabase();

    const soon = () => {
      if (debounce) clearTimeout(debounce);
      debounce = setTimeout(() => alive && refetch(), 120);
    };
    const subscribe = () => {
      if (!alive) return;
      ch = sb
        .channel(`raid-${raidId}-${Date.now()}`)
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "raid_events", filter: `raid_id=eq.${raidId}` }, (p) => {
          const ev = { ...(p.new as RaidEvent), receivedAt: Date.now() };
          // 소식이 오면 순위·칸을 바로 반영하고(낙관적 갱신), 곧 이어 다시 읽어 정확한 값으로 맞춘다.
          // 이미 다시 읽기로 들어온 소식(또는 두 번 온 소식)이면 더하지 않는다.
          setSt((s) => {
            if (s.events.some((e) => e.id === ev.id)) return s.last?.id === ev.id ? s : { ...s, last: ev }; // 연출은 띄움
            return { ...s, ...applyEvent(s, ev), last: ev, events: [ev, ...s.events].slice(0, 6) };
          });
          soon();
        })
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "raids", filter: `id=eq.${raidId}` }, (p) => {
          setSt((s) => ({ ...s, raid: { ...(s.raid as Raid), ...(p.new as Raid) } }));
        })
        .subscribe((status) => {
          if (!alive) return;
          if (status === "SUBSCRIBED") {
            setSt((s) => ({ ...s, connected: true }));
            refetch(); // 끊긴 동안 놓친 것 채우기
          } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
            setSt((s) => ({ ...s, connected: false }));
            if (ch) sb.removeChannel(ch);
            ch = null;
            if (retry) clearTimeout(retry);
            retry = setTimeout(subscribe, 2000);
          }
        });
    };

    refetch();
    subscribe();
    const poll = setInterval(refetch, 10_000);
    const wake = () => void (document.visibilityState === "visible" && refetch());
    window.addEventListener("online", refetch);
    document.addEventListener("visibilitychange", wake);
    return () => {
      alive = false;
      clearInterval(poll);
      if (retry) clearTimeout(retry);
      if (debounce) clearTimeout(debounce);
      window.removeEventListener("online", refetch);
      document.removeEventListener("visibilitychange", wake);
      if (ch) sb.removeChannel(ch);
    };
  }, [raidId]);

  return st;
}
