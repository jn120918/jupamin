import type { Metadata } from "next";
import Link from "next/link";
import QRCode from "qrcode";
import { ArrowLeft, ArrowRight, Building2, Camera, Landmark, MapPinned, MonitorPlay, Smartphone, type LucideIcon } from "lucide-react";
import { TourMark } from "@/components/TourBack";
import { GU_ACCOUNT, demoHref } from "@/lib/accounts";

// 둘러보기(/tour) — 본선 심사위원이 받는 시연 주소. 시연 영상과 같은 순서(전광판, 청년, 기업, 구청)의 네 칸을 2×2로 두고, 칸마다 한 줄과 단추 하나만.
// 노트북(1280×720 이상)에서는 제목, 네 칸, QR 이 스크롤 없이 한 화면에 들어오게. 청년 화면은 휴대폰용이라 넓은 화면(768px~)에 휴대폰으로 찍을 QR 을 둔다.
// QR 주소의 ?tour=1 은 휴대폰도 둘러보기 모드로 기억하게 한다(JoinView → lib/tour.ts markTour). QR 은 서버에서 그린 SVG(바깥 이미지 서비스 없음).
// 이 화면은 읽기만 한다: 로그인(ensureSession, useMe)도, 서버에 쓰는 요청도 없다. 익명 로그인은 '시작하기'(/join)를 누른 뒤에야 일어난다.

export const metadata: Metadata = {
  title: "3분 둘러보기 | 줍파민",
  description: "전광판, 청년, 기업, 구청 화면을 차례로 둘러봐요. 가입 없이 바로 열려요.",
};

const HEX = "polygon(25% 0, 75% 0, 100% 50%, 75% 100%, 25% 100%, 0 50%)";
const QR_URL = "https://jupamin.vercel.app/join?tour=1";

type Stop = {
  name: string;
  line: string; // 한 줄(18자 안팎)
  Icon: LucideIcon;
  go: { href: string; label: string; test: string; wide?: string }; // wide: 넓은 화면(768px~)에서 바꿔 쓰는 단추 글
};

const STOPS: Stop[] = [
  { name: "전광판", line: "실시간 레이드 순위", Icon: MonitorPlay, go: { href: "/stage", label: "전광판 열기", test: "tour-stage" } },
  { name: "청년", line: "찍고 넣으면 쿠폰까지", Icon: Camera, go: { href: "/join", label: "시작하기", test: "tour-join", wide: "PC에서 시작하기" } },
  { name: "기업", line: "회수 리포트와 AI 브리핑", Icon: Building2, go: { href: demoHref("coca-cola"), label: "리포트 열기", test: "tour-brand" } }, // 안쪽 id → ?demo=banjjak
  { name: "구청", line: "어디부터 치울지 한눈에", Icon: Landmark, go: { href: demoHref(GU_ACCOUNT.id), label: "구청 화면 열기", test: "tour-gu" } },
];

export default async function TourPage() {
  const qr = await QRCode.toString(QR_URL, { type: "svg", margin: 2, errorCorrectionLevel: "M" });
  return (
    <main className="relative min-h-dvh overflow-hidden bg-ink text-on-dark" data-testid="tour-page">
      <TourMark />
      <div aria-hidden className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-lime/20 blur-3xl" />
      <div className="relative mx-auto w-full max-w-[520px] px-4 pt-2 pb-6 sm:px-5 md:max-w-[1120px] md:px-8 lg:pt-4 [@media(min-width:1024px)_and_(min-height:860px)]:pt-14">
        <Link href="/" className="inline-flex h-11 items-center gap-1.5 text-[13.5px] font-bold text-on-dark3" data-testid="tour-home">
          <ArrowLeft className="h-4 w-4" aria-hidden /> 첫 화면
        </Link>

        <header className="mt-1">
          <h1 className="font-head text-[28px] leading-tight whitespace-nowrap text-white sm:text-[34px] lg:text-[44px]">
            줍파민 <span className="text-lime">3분 둘러보기</span>
          </h1>
          <p className="mt-1.5 text-[14.5px] text-on-dark2 lg:mt-2 lg:text-[17px]">가입 없이 바로 열려요. 1번부터 눌러 보세요.</p>
        </header>

        <div className="mt-4 grid gap-4 md:grid-cols-[minmax(0,1fr)_236px] lg:mt-6 lg:grid-cols-[minmax(0,1fr)_280px] lg:gap-5">
          <ol className="grid auto-rows-fr grid-cols-2 gap-2.5 sm:gap-3.5 lg:gap-5">
            {STOPS.map((s, i) => (
              <li key={s.name} className="flex min-h-[172px] min-w-0 flex-col rounded-[18px] border border-white/10 bg-ink2 p-3.5 sm:min-h-[190px] sm:p-5 lg:min-h-[214px] lg:p-6" data-testid="tour-stop" data-n={i + 1}>
                <div className="flex items-center gap-2.5 sm:gap-3">
                  <span className="font-num grid h-9 w-10 flex-none place-items-center bg-lime text-[17px] text-ink sm:h-11 sm:w-12 sm:text-[20px]" style={{ clipPath: HEX }} aria-hidden>
                    {i + 1}
                  </span>
                  <h2 className="font-head min-w-0 text-[19px] leading-tight text-white sm:text-[22px] lg:text-[26px]">{s.name}</h2>
                  <s.Icon className="ml-auto hidden h-6 w-6 flex-none text-lime/80 sm:block" aria-hidden />
                </div>
                <p className="mt-2.5 mb-4 text-[14px] leading-snug text-on-dark2 sm:text-[15.5px] lg:mt-3 lg:text-[17px]">{s.line}</p>
                <Link
                  href={s.go.href}
                  className="mt-auto flex h-12 items-center justify-center gap-1 rounded-[12px] border-[1.5px] border-lime px-2 text-[14.5px] font-extrabold whitespace-nowrap text-lime sm:gap-1.5 sm:text-[16px]"
                  data-testid={s.go.test}
                >
                  {s.go.wide ? (
                    <>
                      <span className="md:hidden">{s.go.label}</span>
                      <span className="hidden md:inline">{s.go.wide}</span>
                    </>
                  ) : (
                    s.go.label
                  )}
                  <ArrowRight className="h-4 w-4 flex-none" aria-hidden />
                </Link>
              </li>
            ))}
          </ol>

          {/* 넓은 화면만: 청년 화면은 휴대폰으로(휴대폰에서는 숨기고 2번 칸의 '시작하기'를 그대로) */}
          <aside className="hidden flex-col items-center justify-center rounded-[18px] border-[1.5px] border-lime/45 bg-ink2 p-5 text-center md:flex" data-testid="tour-qr" data-url={QR_URL}>
            <p className="flex items-center gap-1.5 text-[14px] font-extrabold text-lime lg:text-[15px]">
              <Smartphone className="h-4 w-4" aria-hidden /> 2번 청년 화면은 휴대폰으로
            </p>
            <div
              className="mt-3 h-[180px] w-[180px] rounded-[12px] bg-white p-1.5 lg:h-[200px] lg:w-[200px] [&>svg]:block [&>svg]:h-full [&>svg]:w-full"
              role="img"
              aria-label={`휴대폰 카메라로 찍으면 열리는 주소: ${QR_URL}`}
              dangerouslySetInnerHTML={{ __html: qr }}
            />
            <p className="mt-3 text-[15px] leading-snug font-bold text-white lg:text-[16px]">휴대폰 카메라로 찍으면 바로 체험</p>
          </aside>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-5 text-[13.5px] lg:mt-4">
          <Link href="/risk" className="inline-flex h-11 items-center gap-1.5 font-bold text-on-dark2 underline underline-offset-4" data-testid="tour-risk">
            <MapPinned className="h-4 w-4 flex-none text-coral" aria-hidden /> 위험 지도
          </Link>
          <Link href="/partner" className="inline-flex h-11 items-center font-bold text-on-dark2 underline underline-offset-4" data-testid="tour-partner">
            다른 기업 고르기
          </Link>
          <p className="py-1 text-[12.5px] text-on-dark3 md:ml-auto" data-testid="tour-honest">
            기업과 상표, 가게, 금액은 시연용 가상이에요(실제 기업과 무관).
          </p>
        </div>
      </div>
    </main>
  );
}
