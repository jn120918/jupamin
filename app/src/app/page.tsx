import Link from "next/link";

// 첫 화면 — 현장에서는 QR 이 /join 으로 바로 연다. 휴대폰은 한 줄, 컴퓨터는 글(왼쪽)과 그림(오른쪽) 두 칸.
// 호리병 그림은 촬영 화면 3D 모델(gourd/model.ts)을 투명 배경으로 뽑은 것(public/hero/gourd.webp).
const AROUND = [
  { id: "can_beer", cls: "left-[2%] top-[14%] w-[27%]", delay: "0s" },
  { id: "cup_plastic", cls: "right-[0%] top-[4%] w-[25%]", delay: "-1.1s" },
  { id: "cigarette_butt", cls: "left-[6%] bottom-[4%] w-[22%]", delay: "-2.2s" },
  { id: "bottle_soju", cls: "right-[3%] bottom-[8%] w-[25%]", delay: "-0.6s" },
];

export default function Home() {
  return (
    <main className="relative flex min-h-dvh flex-col overflow-hidden bg-ink">
      <div aria-hidden className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-lime/20 blur-3xl" />
      <div className="relative mx-auto flex w-full max-w-[460px] flex-1 flex-col px-6 pt-8 pb-7 lg:grid lg:max-w-[1120px] lg:grid-cols-[1fr_1.05fr] lg:grid-rows-[1fr_auto_auto_1fr] lg:gap-x-16 lg:py-10">
        <div className="lg:row-start-2">
          <span className="chip chip-od">2026 서울 야간경제 해커톤</span>
          <h1 className="font-head mt-5 text-[44px] leading-[1.05] text-white lg:mt-6 lg:text-[76px]">
            서울의 밤을
            <br />
            <span className="text-lime">줍는 도파민</span>
          </h1>
          <p className="mt-3.5 text-[16px] leading-relaxed text-balance text-on-dark2 lg:mt-6 lg:text-[20px]">쓰레기 줍고, 줍깨비 잡고, 깜깜한 골목에 불 켜기!</p>
        </div>

        {/* 호리병과 줍깨비 */}
        <div className="relative my-3 min-h-[190px] flex-1 lg:col-start-2 lg:row-span-4 lg:row-start-1 lg:my-0 lg:min-h-[640px] [@media(max-height:600px)]:hidden">
          <div aria-hidden className="absolute inset-0 grid place-items-center [container-type:size]">
            <div className="relative aspect-square w-[min(100cqw,100cqh,640px)]">
              <svg viewBox="0 0 400 400" className="absolute inset-0 h-full w-full">
                <defs>
                  <radialGradient id="hero-g">
                    <stop offset="0" stopColor="#d2f54a" stopOpacity="0.42" />
                    <stop offset="0.65" stopColor="#d2f54a" stopOpacity="0.08" />
                    <stop offset="1" stopColor="#d2f54a" stopOpacity="0" />
                  </radialGradient>
                </defs>
                <circle cx="200" cy="205" r="195" fill="url(#hero-g)" />
                <polygon points="110,49 290,49 380,205 290,361 110,361 20,205" fill="none" stroke="#d2f54a" strokeOpacity="0.5" strokeWidth="2" />
                <polygon points="128,80 272,80 344,205 272,330 128,330 56,205" fill="none" stroke="#d2f54a" strokeOpacity="0.22" strokeWidth="1.5" strokeDasharray="10 9" />
              </svg>
              {/* eslint-disable-next-line @next/next/no-img-element -- 작은 정적 webp */}
              <img src="/hero/gourd.webp" alt="" className="absolute top-1/2 left-1/2 h-[88%] -translate-x-1/2 -translate-y-1/2 drop-shadow-[0_24px_30px_rgba(4,7,14,0.7)]" />
              {AROUND.map((k) => (
                <span key={k.id} className={`hero-float absolute ${k.cls}`} style={{ animationDelay: k.delay }}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- 작은 정적 webp */}
                  <img src={`/kkaebi/${k.id}.webp`} alt="" className="w-full drop-shadow-[0_10px_14px_rgba(4,7,14,0.6)]" />
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="lg:row-start-3 lg:mt-10">
          <p className="text-[14px] leading-relaxed text-on-dark3 lg:text-[16px] lg:text-on-dark2">버리던 청년이 줍고, 보상은 기업과 구청이 내요. 주운 만큼 골목 가게 쿠폰이 되고, 치운 골목은 반딧불처럼 켜져요.</p>
          <div className="mt-4 flex flex-col gap-3 lg:mt-7 lg:max-w-[420px]">
            <Link href="/join" className="flex h-[52px] items-center justify-center rounded-[12px] bg-lime text-[17px] font-extrabold text-ink">
              시작하기
            </Link>
            <Link href="/risk" className="flex h-12 items-center justify-center rounded-[12px] border border-white/25 text-[15px] font-bold text-on-dark">
              위험 지도 보기
            </Link>
            <p className="-mt-2 -mb-4 flex items-center justify-center gap-4 text-[13px] text-on-dark3 lg:justify-start">
              <Link href="/tour" className="flex h-11 items-center font-bold text-on-dark2 underline underline-offset-4" data-testid="home-tour">
                3분 둘러보기
              </Link>
              <Link href="/partner" className="flex h-11 items-center font-bold text-on-dark2 underline underline-offset-4" data-testid="home-partner">
                기업·구청 화면
              </Link>
              팀 으라차차
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
