"use client";
// 기업·구청 들어가기 — 시연용 임시 계정(lib/accounts.ts). 고르면 암호 없이 그 계정의 화면이 바로 열린다.
import Link from "next/link";
import { ArrowLeft, ChevronRight, Landmark } from "lucide-react";
import { useLogosOn } from "@/components/report/Logo";
import TourBack from "@/components/TourBack";
import { BOUNTY_HOUSES, DEMO_COMPANIES, DEMO_UNTIL_LABEL, GU_ACCOUNT, demoHref } from "@/lib/accounts";
import { GOLD } from "@/lib/gold";
import { FICTION_NOTE } from "@/lib/partners";

// 기업마다 진행 중인 미션(들어가면 위쪽 메뉴로 오간다, components/report/CompanyNav)
const missionsOf = (id: string) => [...(BOUNTY_HOUSES.includes(id) ? ["자사 쓰레기 회수"] : []), ...(id === GOLD.sponsorId ? ["이웃 기부"] : [])];


export default function PartnerView() {
  const logos = useLogosOn();
  return (
    <main className="min-h-dvh bg-ink2 pt-4 pb-10 text-on-dark lg:pt-6" data-testid="partner-page">
      {/* 넓은 화면은 둘러보기(/tour)와 같은 폭·제목 크기(오갈 때 글 시작 자리가 그대로) */}
      <div className="mx-auto w-full max-w-[920px] px-5 lg:max-w-[1120px] lg:px-8">
        <div className="flex h-11 items-center">
          <TourBack>
            <Link href="/" className="inline-flex h-11 items-center gap-1.5 text-[14px] font-bold text-on-dark2">
              <ArrowLeft className="h-4 w-4" /> 첫 화면
            </Link>
          </TourBack>
        </div>
        <h1 className="font-head mt-2 text-[34px] leading-[1.12] text-white sm:text-[40px] lg:text-[54px]">기업·구청 화면</h1>
        <p className="mt-1.5 text-[15px] text-on-dark2 sm:text-[16px]">시연용 임시 계정이에요. 고르면 암호 없이 바로 열려요. 기업은 모두 가상이에요.</p>

        <h2 className="mt-7 text-[15px] font-extrabold text-white">구청</h2>
        <Link
          href={demoHref(GU_ACCOUNT.id)}
          className="mt-2 flex items-center gap-3.5 rounded-[16px] bg-lime p-4 text-ink"
          data-testid="partner-account"
          data-id={GU_ACCOUNT.id}
        >
          <span className="grid h-12 w-12 flex-none place-items-center rounded-[12px] bg-ink text-lime">
            <Landmark className="h-6 w-6" />
          </span>
          <span className="min-w-0">
            <b className="font-head block text-[20px] leading-tight">{GU_ACCOUNT.name}</b>
            <span className="mt-0.5 block text-[13.5px] leading-snug text-balance">어느 골목에 몇 시에 나갈지, 휴지통을 어디에 둘지</span>
          </span>
          <ChevronRight className="ml-auto h-5 w-5 flex-none" />
        </Link>

        <h2 className="mt-7 text-[15px] font-extrabold text-white">기업</h2>
        <p className="mt-0.5 text-[13.5px] text-on-dark2">
          자사 포장재가 어느 골목에서, 언제, 얼마나 회수됐는지 봐요. 진행 중인 미션(자사 쓰레기 회수 후원, 이웃 기부)은 들어가서 위쪽 메뉴로 오가요. 다른 기업 수치는 볼 수 없어요.
        </p>
        <ul className="mt-2.5 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {DEMO_COMPANIES.map((p) => (
            <li key={p.id}>
              <Link
                href={demoHref(p.id)}
                className="flex h-full min-h-[72px] items-center gap-3 rounded-[14px] border border-white/12 bg-ink p-3"
                data-testid="partner-account"
                data-id={p.slug}
              >
                {/* 로고 칸은 모두 같은 크기(넓은 로고가 이름을 덮지 않게) */}
                <span className={`grid h-12 w-[104px] flex-none place-items-center rounded-[12px] ${logos && p.logo?.dark ? "bg-[#1b2a6b]" : "bg-white"}`}>
                  {logos && p.logo ? (
                    // eslint-disable-next-line @next/next/no-img-element -- 가상 기업 로고(public/partners/fictional)
                    <img src={p.logo.src} alt="" className="max-h-[28px] max-w-[84px] object-contain" />
                  ) : (
                    <span className="font-head text-[22px] text-ink">{[...p.name][0]}</span>
                  )}
                </span>
                <span className="min-w-0">
                  <b className="block truncate text-[15.5px] text-white">{p.name}</b>
                  <span className="block text-[13px] text-on-dark3">{p.sector}</span>
                  {missionsOf(p.id).length > 0 && (
                    <span className="mt-1 flex flex-wrap gap-1" data-testid="partner-missions" data-n={missionsOf(p.id).length}>
                      {missionsOf(p.id).map((m, i) => (
                        <span key={m} className="rounded-[6px] bg-[#f2c14e]/15 px-1.5 py-px text-[13px] font-extrabold whitespace-nowrap text-[#f2c14e]">
                          미션 {i + 1} · {m}
                        </span>
                      ))}
                    </span>
                  )}
                </span>
                <ChevronRight className="ml-auto h-4 w-4 flex-none text-on-dark3" />
              </Link>
            </li>
          ))}
        </ul>

        <p className="mt-7 text-[13px] leading-relaxed text-on-dark3">
          {FICTION_NOTE}. 구청 계정도 시연용이고 실제 제휴가 아니에요. 임시 계정은 {DEMO_UNTIL_LABEL}까지 열려요.
        </p>
      </div>
    </main>
  );
}
