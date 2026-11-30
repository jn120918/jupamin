"use client";
// 화면에 오류가 났을 때 — 다시 시도 · 새로 고침. 포인트와 쿠폰은 서버에 있어 사라지지 않는다.
import { useEffect } from "react";
import { Guide } from "@/components/app/Kkaebi";

export default function ErrorView({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="grid min-h-dvh place-items-center bg-ink px-6 py-10" data-testid="error-view">
      <div className="w-full max-w-[400px] text-center" role="alert">
        <Guide className="mx-auto h-[150px]" />
        <h1 className="font-head mt-4 text-[30px] leading-tight text-white">앗, 화면이 멈췄어요</h1>
        <p className="mt-2 text-[15px] text-on-dark2">모은 포인트와 쿠폰은 그대로 있어요.</p>
        <button onClick={() => retry()} className="mt-6 flex h-[52px] w-full items-center justify-center rounded-[12px] bg-lime text-[17px] font-extrabold text-ink">
          다시 시도
        </button>
        <button onClick={() => location.reload()} className="mt-3 flex h-12 w-full items-center justify-center rounded-[12px] border border-white/25 text-[15px] font-bold text-on-dark">
          새로 고침
        </button>
      </div>
    </main>
  );
}
