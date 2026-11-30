"use client";
// /stage — 진행 중(또는 가장 최근) 레이드 전광판으로 바로 이동
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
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
        else setNone(true);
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
      {none ? (
        <div>
          <p className="font-head text-[32px] text-white">진행 중인 레이드가 없어요</p>
          <Link href="/admin" className="mt-4 inline-block text-[16px] font-bold text-lime underline">
            운영 화면에서 시작하기
          </Link>
        </div>
      ) : (
        <p className="text-[16px] text-on-dark2">전광판 여는 중…</p>
      )}
    </main>
  );
}
