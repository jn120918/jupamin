"use client";
// /stage — 진행 중(또는 가장 최근) 레이드 전광판으로 바로 이동
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import TourBack from "@/components/TourBack";
import { loadActiveRaid, loadLatestRaid } from "@/lib/raid";

export default function StageIndex() {
  const router = useRouter();
  const [none, setNone] = useState(false);
  useEffect(() => {
    let alive = true;
    let t: ReturnType<typeof setTimeout> | null = null;
    const go = async () => {
      try {
        const r = (await loadActiveRaid()) ?? (await loadLatestRaid());
        if (!alive) return;
        if (r) router.replace(`/stage/${r.id}`);
        else {
          setNone(true);
          t = setTimeout(go, 10_000); // 레이드가 생기면 바로 넘어감
        }
      } catch {
        if (alive) t = setTimeout(go, 3000); // 망이 끊겼으면 다시
      }
    };
    void go();
    return () => {
      alive = false;
      if (t) clearTimeout(t);
    };
  }, [router]);
  return (
    <main className="grid h-dvh place-items-center bg-ink text-center">
      <TourBack fixed />
      {none ? (
        <div>
          <p className="font-head text-[64px] text-white">진행 중인 레이드가 없어요</p>
          <p className="mt-4 text-[28px] font-bold text-on-dark2">레이드가 시작되면 바로 열려요</p>
        </div>
      ) : (
        <p className="text-[32px] text-on-dark2">전광판 여는 중…</p>
      )}
    </main>
  );
}
