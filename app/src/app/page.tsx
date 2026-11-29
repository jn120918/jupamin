import Link from "next/link";

// 첫 화면 — 현장에서는 QR 이 /join 으로 바로 연다
export default function Home() {
  return (
    <main className="relative flex min-h-dvh flex-col justify-between overflow-hidden bg-ink px-6 py-10">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-lime/20 blur-3xl"
      />
      <div>
        <span className="chip chip-od">2026 서울 야간경제 해커톤</span>
        <h1 className="font-head mt-6 text-[44px] leading-[1.05] text-white">
          서울의 밤을
          <br />
          <span className="text-lime">줍는 도파민</span>
        </h1>
        <p className="mt-4 text-[16px] leading-relaxed text-on-dark2">
          쓰레기 줍고, 줍깨비 잡고,
          <br />
          깜깜한 골목에 불 켜기!
        </p>
        <p className="mt-3 text-[14px] leading-relaxed text-on-dark3">버리던 청년이 줍고, 포장재를 만든 기업이 치울 비용을 나눠요. 치운 골목은 반딧불처럼 켜져요.</p>
      </div>
      <div className="flex flex-col gap-3">
        <Link
          href="/join"
          className="flex h-[52px] items-center justify-center rounded-[12px] bg-lime text-[17px] font-extrabold text-ink"
        >
          시작하기
        </Link>
        <Link
          href="/risk"
          className="flex h-12 items-center justify-center rounded-[12px] border border-white/25 text-[15px] font-bold text-on-dark"
        >
          위험 지도 보기
        </Link>
        <p className="text-center text-[13px] text-on-dark3">팀 으라차차</p>
      </div>
    </main>
  );
}
