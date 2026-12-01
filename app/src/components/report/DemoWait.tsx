// 시연 계정으로 여는 동안 · 못 열었을 때(기업 리포트 · 구청 대시보드 공용)
import Link from "next/link";

export default function DemoWait({ test, error }: { test: string; error: string | null }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-ink2 px-5" data-testid={test} data-auth="0">
      {error ? (
        <div className="w-full max-w-sm rounded-[18px] border border-white/10 bg-ink p-6 text-center">
          <p className="text-[16px] font-bold text-white" role="alert" data-testid="demo-error">
            {error}
          </p>
          <Link href="/partner" className="mt-4 flex h-12 items-center justify-center rounded-[11px] bg-lime text-[16px] font-extrabold text-ink">
            계정 고르기
          </Link>
          <button onClick={() => location.reload()} className="mt-2.5 h-12 w-full rounded-[11px] border border-white/20 text-[15px] font-bold text-on-dark2">
            다시 열기
          </button>
        </div>
      ) : (
        <p className="text-[15px] text-on-dark2">여는 중…</p>
      )}
    </main>
  );
}
