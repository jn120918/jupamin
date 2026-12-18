import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft, ArrowRight, Building2, Camera, ChevronRight, Clock, Landmark, MapPinned, MonitorPlay, type LucideIcon } from "lucide-react";
import { TourMark } from "@/components/TourBack";
import { GU_ACCOUNT, demoHref } from "@/lib/accounts";
import { GOLD } from "@/lib/gold";

// 둘러보기(/tour) — 본선 심사위원이 받는 시연 주소. 몇 분 안에 무엇을 어떤 순서로 눌러 볼지(시연 영상과 같은 순서: 전광판, 청년, 기업, 구청) 알려 주고 바로 보낸다.
// 이 화면은 읽기만 한다: 로그인(ensureSession, useMe)도, 서버에 쓰는 요청도 없는 정적 서버 컴포넌트. 익명 로그인은 '시작하기'(/join)를 누른 뒤에야 일어난다.
// 단추 글자는 각 화면의 실제 단추 이름 그대로(JoinView '출발!', WantedSheet '이 골목으로 출동!', CaptureView 'QR 찍기', ScanView 체험 수거함, CompanyNav 미션 이름).

export const metadata: Metadata = {
  title: "3분 둘러보기 | 줍파민",
  description: "전광판, 청년, 기업, 구청 화면을 차례로 둘러보는 안내. 가입 없이 바로 열려요.",
};

const HEX = "polygon(25% 0, 75% 0, 100% 50%, 75% 100%, 25% 100%, 0 50%)";

/** 화면 속 단추·메뉴 이름 */
function K({ children }: { children: ReactNode }) {
  return <b className="font-extrabold text-white">{children}</b>;
}

type Stop = {
  title: string;
  time: string;
  Icon: LucideIcon;
  lead: ReactNode;
  points?: ReactNode[]; // 화면에서 볼 것(순서 없음)
  steps?: ReactNode[]; // 눌러 볼 순서
  notes?: ReactNode[];
  go: { href: string; label: string; test: string };
  more?: { href: string; label: string; test: string };
  wide?: boolean; // PC 에서 한 줄을 다 쓰는 짧은 카드(왼쪽 설명, 오른쪽 안내와 단추) — 1장과 4장이 짧아 2·3장과 높이가 맞게
};

const STOPS: Stop[] = [
  {
    title: "전광판",
    time: "약 30초",
    Icon: MonitorPlay,
    lead: "클린 레이드가 열리면 큰 화면에 이런 것들이 실시간으로 떠요.",
    points: ["남은 시간과 목표 칸", "참여자 순위와 방금 들어온 줍기", "치운 만큼 밝아지는 골목 사진"],
    notes: ["레이드가 없을 때는 가장 최근 레이드의 결과가 보여요.", "PC나 큰 화면에서 보면 좋아요."],
    go: { href: "/stage", label: "전광판 열기", test: "tour-stage" },
    wide: true,
  },
  {
    title: "청년: 줍기부터 쿠폰까지",
    time: "약 1분",
    Icon: Camera,
    lead: "참여자가 되어 쓰레기 하나를 끝까지 처리해 봐요.",
    steps: [
      <>
        <K>시작하기</K>를 누르면 별명이 생겨요. <K>출발!</K>을 눌러요.
      </>,
      <>
        반딧불 맵에서 칸 하나를 누르고 <K>수배서 펼치기</K>, <K>이 골목으로 출동!</K>을 차례로 눌러요.
      </>,
      <>컵이나 캔처럼 가까이 있는 쓰레기를 찍어요. 호리병을 위로 튕기거나 누르면 찍히고, AI가 무엇인지 알아봐요.</>,
      <>
        <K>QR 찍기</K>를 누르고 <K>QR 카드가 없나요? 체험 수거함에 넣기</K>를 눌러요. 그 골목 칸이 켜져요.
      </>,
      <>
        아래 <K>쿠폰</K> 탭에서 모은 포인트를 골목 가게 쿠폰으로 바꿔요. 50P면 1,000원 할인이에요.
      </>,
    ],
    notes: ["체험 수거함은 수거함 QR 카드가 없는 분을 위한 시연용 단추예요.", "PC에 카메라가 없으면 호리병을 누를 때 사진 파일을 고르는 창이 열려요."],
    go: { href: "/join", label: "시작하기", test: "tour-join" },
  },
  {
    title: "기업: 리포트와 AI",
    time: "약 1분",
    Icon: Building2,
    lead: "가상 기업 반짝음료의 시연 계정으로 바로 열려요.",
    steps: [
      <>클린 파트너 리포트에서 자사 포장재가 어느 골목에서, 언제, 얼마나 회수됐는지 봐요.</>,
      <>
        위쪽 메뉴 <K>미션 1</K>(자사 쓰레기 회수 후원)에서 사례금 내역을 봐요.
      </>,
      <>
        <K>미션 2</K>(이웃 기부)에서 진행 단계와 약속한 기부를 봐요.
      </>,
      <>
        리포트로 돌아와 <K>AI 브리핑</K>에서 단추를 누르거나 궁금한 것을 직접 적어 물어봐요.
      </>,
    ],
    notes: ["AI는 리포트 숫자로만 답을 써요. 사진과 개인 위치는 AI에 보내지 않아요.", "시연 계정은 자기 회사 수치만 볼 수 있어요."],
    go: { href: demoHref("coca-cola"), label: "반짝음료 리포트 열기", test: "tour-brand" }, // 안쪽 id → ?demo=banjjak
    more: { href: "/partner", label: "다른 기업 고르기", test: "tour-partner" },
  },
  {
    title: "구청: 어디를 먼저 치울지",
    time: "약 30초",
    Icon: Landmark,
    lead: `${GU_ACCOUNT.name} 시연 계정으로 바로 열려요.`,
    steps: [
      <>지도에서 금·토 밤에 쓰레기가 많이 나올 곳(위험 지수)과 청년이 이미 치운 곳을 함께 봐요.</>,
      <>
        <K>다음 출동 추천</K>에서 청결기동대가 언제, 어디로 나가면 좋을지 봐요.
      </>,
      <>
        <K>AI 브리핑</K>에서 보고서 초안이나 출동 계획을 써 달라고 해 봐요.
      </>,
    ],
    notes: ["위험 지수는 생활인구, 음식점, 가로휴지통 같은 서울 열린데이터로 계산했어요.", "‘기동대에 보내기’ 단추로 출동 동선을 바로 전할 수 있어요."],
    go: { href: demoHref(GU_ACCOUNT.id), label: "구청 화면 열기", test: "tour-gu" },
    wide: true,
  },
];

// 이웃 기부 미션 시간(lib/gold.ts) — 서울 시각으로 '12.19.(토) 07:00~13:00'
const kst = (iso: string) => new Date(Date.parse(iso) + 9 * 3600_000);
const hm = (iso: string) => `${String(kst(iso).getUTCHours()).padStart(2, "0")}:${String(kst(iso).getUTCMinutes()).padStart(2, "0")}`;
const day = (iso: string) => `${kst(iso).getUTCMonth() + 1}.${kst(iso).getUTCDate()}.(${"일월화수목금토"[kst(iso).getUTCDay()]})`;

export default function TourPage() {
  return (
    <main className="relative min-h-dvh overflow-hidden bg-ink text-on-dark" data-testid="tour-page">
      <TourMark />
      <div aria-hidden className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-lime/20 blur-3xl" />
      <div className="relative mx-auto w-full max-w-[520px] px-5 pt-3 pb-10 lg:max-w-[1120px] lg:px-8 lg:pt-6 lg:pb-14">
        <Link href="/" className="inline-flex h-11 items-center gap-1.5 text-[14px] font-bold text-on-dark2" data-testid="tour-home">
          <ArrowLeft className="h-4 w-4" /> 첫 화면
        </Link>

        <header className="mt-2 max-w-[680px]">
          <h1 className="font-head text-[34px] leading-[1.12] text-white lg:text-[54px]">
            줍파민 <span className="text-lime">3분 둘러보기</span>
          </h1>
          <p className="mt-3 text-[15.5px] leading-relaxed text-balance text-on-dark2 lg:mt-4 lg:text-[18px]">
            버리던 청년이 줍고, 보상은 기업과 구청이 내요. 주운 만큼 골목 가게 쿠폰이 되고, 치운 골목은 반딧불처럼 켜져요.
          </p>
          <p className="mt-4 inline-flex items-center rounded-full bg-white/10 px-3.5 py-1.5 text-[14px] font-bold text-on-dark" data-testid="tour-nosignup">
            가입 없이 바로 열려요
          </p>
        </header>

        <p className="mt-6 text-[14px] text-on-dark2 lg:mt-8 lg:text-[15px]">시연 영상과 같은 순서예요. 카드 아래 단추를 누르면 그 화면이 열려요.</p>

        <ol className="mt-3 grid gap-3.5 lg:grid-cols-2 lg:gap-5">
          {STOPS.map((s, i) => (
            <li
              key={s.title}
              className={`flex flex-col rounded-[18px] border border-white/10 bg-ink2 p-4 sm:p-5 lg:p-6 ${s.wide ? "lg:col-span-2 lg:grid lg:grid-cols-2 lg:gap-x-12" : ""}`}
              data-testid="tour-stop"
              data-n={i + 1}
            >
              <div className="flex items-center gap-3 lg:col-span-2">
                <span className="font-num grid h-11 w-12 flex-none place-items-center bg-lime text-[20px] text-ink" style={{ clipPath: HEX }} aria-hidden>
                  {i + 1}
                </span>
                <div className="min-w-0">
                  <h2 className="font-head text-[21px] leading-tight text-white lg:text-[24px]">{s.title}</h2>
                  <p className="mt-0.5 flex items-center gap-1 text-[13px] text-on-dark2">
                    <Clock className="h-3.5 w-3.5" aria-hidden /> {s.time}
                  </p>
                </div>
                <s.Icon className="ml-auto h-6 w-6 flex-none text-lime/80" aria-hidden />
              </div>

              <div className="min-w-0">
                <p className="mt-3.5 text-[15px] leading-relaxed text-on-dark">{s.lead}</p>

                {s.points && (
                  <ul className="mt-2.5 space-y-1.5">
                    {s.points.map((p, j) => (
                      <li key={j} className="flex items-center gap-2.5 text-[15px] leading-snug text-on-dark2">
                        <span className="h-2 w-2 flex-none bg-lime" style={{ clipPath: HEX }} aria-hidden />
                        {p}
                      </li>
                    ))}
                  </ul>
                )}

                {s.steps && (
                  <ol className="mt-2.5 space-y-2">
                    {s.steps.map((p, j) => (
                      <li key={j} className="flex gap-2.5 text-[15px] leading-snug text-on-dark2">
                        <span className="font-num mt-px grid h-5 w-5 flex-none place-items-center rounded-full bg-white/10 text-[12px] text-on-dark" aria-hidden>
                          {j + 1}
                        </span>
                        <span className="min-w-0">{p}</span>
                      </li>
                    ))}
                  </ol>
                )}
              </div>

              <div className={`flex min-w-0 flex-1 flex-col ${s.wide ? "lg:pt-3.5" : ""}`}>
                {s.notes && (
                  <ul className={`mt-3 space-y-1 border-t border-white/10 pt-3 text-[13.5px] leading-snug text-on-dark2 ${s.wide ? "lg:mt-0 lg:border-t-0 lg:pt-0 lg:text-[14.5px]" : ""}`}>
                    {s.notes.map((p, j) => (
                      <li key={j}>{p}</li>
                    ))}
                  </ul>
                )}

                <div className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-1 pt-4">
                  <Link
                    href={s.go.href}
                    className="flex h-12 flex-1 items-center justify-center gap-1.5 rounded-[12px] border-[1.5px] border-lime px-5 text-[16px] font-extrabold whitespace-nowrap text-lime sm:flex-none"
                    data-testid={s.go.test}
                  >
                    {s.go.label} <ArrowRight className="h-4 w-4" aria-hidden />
                  </Link>
                  {s.more && (
                    <Link href={s.more.href} className="flex h-11 items-center text-[14px] font-bold text-on-dark2 underline underline-offset-4" data-testid={s.more.test}>
                      {s.more.label}
                    </Link>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ol>

        <div className="mt-5 grid gap-3 lg:mt-6 lg:grid-cols-2 lg:gap-5">
          <Link href="/risk" className="flex min-h-14 items-center gap-3 rounded-[14px] border border-white/12 px-4 py-3" data-testid="tour-risk">
            <MapPinned className="h-5 w-5 flex-none text-coral" aria-hidden />
            <span className="min-w-0">
              <b className="block text-[15px] text-white">위험 지도</b>
              <span className="block text-[13.5px] leading-snug text-on-dark2">금·토 밤 시간대별로 쓰레기가 많이 나올 곳을 예측한 지도예요</span>
            </span>
            <ChevronRight className="ml-auto h-5 w-5 flex-none text-on-dark3" aria-hidden />
          </Link>
          <p className="rounded-[14px] border border-[#f2c14e]/35 bg-[#f2c14e]/10 px-4 py-3 text-[14px] leading-snug text-on-dark" data-testid="tour-gold">
            <b className="block text-[15px] text-[#f2c14e]">이웃 기부 미션 &lsquo;금 나와라 뚝딱&rsquo;</b>
            {day(GOLD.startsAt)} {hm(GOLD.startsAt)}~{hm(GOLD.endsAt)}에 수거함에 넣은 줍깨비가 모일수록 기업의 기부에 덤이 붙어요.
          </p>
        </div>

        <p className="mt-6 text-[13px] leading-relaxed text-on-dark3" data-testid="tour-honest">
          기업과 상표는 시연용 가상이에요(실제 기업과 무관). 금액과 골목 가게도 시연용 예시예요. 운영 기록에는 시연·시험 기록이 섞여 있어요.
        </p>
      </div>
    </main>
  );
}
