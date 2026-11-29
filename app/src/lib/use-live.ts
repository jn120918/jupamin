"use client";
// /api/live(서울 실시간 데이터)를 화면에서 읽는 훅 — 서버 코드가 live.ts 를 같이 쓰므로 훅만 따로 둔다
import { useEffect, useState } from "react";
import type { LiveData } from "@/lib/live";

/** 2분마다 다시 읽는다(서버도 몇 분씩 모아 둠). 실패하면 마지막 값을 유지, 처음부터 실패면 null */
export function useLive(pollMs = 120_000) {
  const [live, setLive] = useState<LiveData | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch("/api/live")
        .then((r) => (r.ok ? (r.json() as Promise<LiveData>) : null))
        .then((d) => {
          if (alive && d?.ok) setLive(d);
        })
        .catch(() => {});
    load();
    const t = setInterval(load, pollMs);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [pollMs]);
  return live;
}
