"use client";
// 수거함을 기다리는 내 줍기(최근 2시간 '대기') — 수거함 QR 한 번에 모두 인증된다(api/bins/[id]/verify → collect_pickups).
// 아래 탭 '수거함 QR' 배지, 촬영·QR 찍기 화면 위 모드 전환, QR 찍기 화면의 '기다리는 줍깨비'에서 쓴다.
// 한 번도 줍기를 찍지 않은 사람(처음 온 사람)이면 아래 탭 '줍기 촬영'이 빛난다(picked).
// 화면에 돌아오거나 새 줍기가 저장되면(pendingChanged) 다시 읽는다. 같은 때 여러 곳이 불러도 한 번만 묻는다.
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/browser";

export const PENDING_MS = 2 * 3600_000;
export type Pending = { count: number; items: string[]; picked: boolean }; // items = 품목 id(최근 것 먼저) · picked = 줍기를 한 번이라도 찍었나

const EVENT = "jupamin:pending";
/** 줍기를 저장했거나 수거함에 넣었을 때 → 탭 배지 등이 다시 읽는다 */
export function pendingChanged() {
  last = null; // 옛 숫자를 잠깐이라도 보이지 않게
  flight = null;
  window.dispatchEvent(new Event(EVENT));
}

let last: { uid: string; p: Pending } | null = null; // 화면을 옮겨도 배지가 깜빡이지 않게

const PICKED = "jupamin-picked"; // 이 기기에서 이 사람이 줍기를 찍은 적 있음 → 다시 묻지 않음
function remember(userId: string) {
  try {
    localStorage.setItem(PICKED, userId);
  } catch {}
  return true;
}
/** 줍기를 한 번이라도 찍었나(대기 줍기가 있으면 당연히 찍음). 못 읽으면 null */
async function everPicked(userId: string, pendingNow: number): Promise<boolean | null> {
  try {
    if (localStorage.getItem(PICKED) === userId) return true;
  } catch {}
  if (pendingNow > 0) return remember(userId);
  const { count, error } = await supabase().from("pickups").select("id", { count: "exact", head: true }).eq("user_id", userId);
  if (error || count == null) return null;
  return count > 0 ? remember(userId) : false;
}
let flight: { uid: string; at: number; job: Promise<Pending | null> } | null = null;

async function loadPending(userId: string): Promise<Pending | null> {
  const { data, error } = await supabase()
    .from("pickups")
    .select("item")
    .eq("user_id", userId)
    .eq("status", "pending")
    .gte("created_at", new Date(Date.now() - PENDING_MS).toISOString())
    .order("created_at", { ascending: false })
    .limit(60);
  if (error || !data) return null;
  const picked = (await everPicked(userId, data.length)) ?? true; // 못 읽으면 빛내지 않음
  return { count: data.length, items: data.map((r) => String(r.item ?? "other")), picked };
}

function shared(userId: string) {
  if (!flight || flight.uid !== userId || Date.now() - flight.at > 800) flight = { uid: userId, at: Date.now(), job: loadPending(userId) };
  return flight.job;
}

export function usePending(userId: string | null | undefined) {
  const [got, setGot] = useState<{ uid: string; p: Pending } | null>(() => last);
  const [round, setRound] = useState(0); // 화면에 돌아올 때마다 하나씩 → 다시 읽음
  useEffect(() => {
    if (!userId) return;
    let ok = true;
    void shared(userId).then((p) => {
      if (!ok || !p) return;
      last = { uid: userId, p };
      setGot(last);
    });
    return () => {
      ok = false;
    };
  }, [userId, round]);
  useEffect(() => {
    const again = () => {
      if (document.visibilityState === "visible") setRound((n) => n + 1);
    };
    document.addEventListener("visibilitychange", again);
    window.addEventListener("focus", again);
    window.addEventListener(EVENT, again);
    return () => {
      document.removeEventListener("visibilitychange", again);
      window.removeEventListener("focus", again);
      window.removeEventListener(EVENT, again);
    };
  }, []);
  return { pending: userId && got?.uid === userId ? got.p : null, reload: () => setRound((n) => n + 1) };
}
