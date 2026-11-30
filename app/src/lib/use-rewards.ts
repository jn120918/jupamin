"use client";
// /api/rewards(지금 보상 시간인가)를 화면에서 읽는 훅. 15초마다, 그리고 열리고 닫히는 시각에 다시 읽는다(레이드는 5분짜리라 늦으면 틀린 안내가 됨). 아직 모르면 null
import { useEffect, useState } from "react";
import type { Rewards } from "@/lib/rules";

export function useRewards(pollMs = 15_000) {
  const [r, setR] = useState<Rewards | null>(null);
  useEffect(() => {
    let alive = true;
    let edge: ReturnType<typeof setTimeout> | null = null;
    const load = () =>
      fetch("/api/rewards", { cache: "no-store" })
        .then((x) => (x.ok ? (x.json() as Promise<Rewards>) : null))
        .then((d) => {
          if (!alive || !d) return;
          setR(d);
          const left = ((d.open ? d.until : d.next) ?? 0) - d.now;
          if (edge) clearTimeout(edge);
          if (left > 0 && left < pollMs * 2) edge = setTimeout(load, left + 300);
        })
        .catch(() => {});
    load();
    const t = setInterval(() => document.visibilityState === "visible" && load(), pollMs);
    return () => {
      alive = false;
      if (edge) clearTimeout(edge);
      clearInterval(t);
    };
  }, [pollMs]);
  return r;
}
