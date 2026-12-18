// 시연 계정으로 여는 동안(종이 리포트 모양의 회색 틀) · 못 열었을 때(기업 리포트 · 구청 대시보드 공용)
import Link from "next/link";

export default function DemoWait({ test, error }: { test: string; error: string | null }) {
  return (
    <main className={`min-h-dvh bg-ink2 ${error ? "grid place-items-center px-5" : "pb-10"}`} data-testid={test} data-auth="0">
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
        <div aria-busy="true">
          <p className="sr-only" role="status">
            여는 중…
          </p>
          <div className="h-[57px] border-b border-white/10 bg-ink/95" />
          <div>
            <div className="mx-auto mt-5 max-w-[1360px] animate-pulse rounded-[24px] bg-paper p-4 sm:p-8">
              <div className="h-10 w-2/5 min-w-[180px] rounded-[10px] bg-line" />
              <div className="mt-3 h-4 w-1/4 min-w-[120px] rounded bg-line/70" />
              <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="h-[104px] rounded-[16px] bg-white" />
                ))}
              </div>
              <div className="mt-6 grid gap-5 lg:grid-cols-2">
                <div className="h-[300px] rounded-[20px] bg-white" />
                <div className="h-[300px] rounded-[20px] bg-white" />
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
