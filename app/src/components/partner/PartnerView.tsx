"use client";
// 기업·구청 들어가기 — 시연용 임시 계정(lib/accounts.ts). 고르면 암호 없이 그 계정의 화면이 바로 열린다.
import Link from "next/link";
import { ArrowLeft, ChevronRight, Landmark } from "lucide-react";
import { useLogosOn } from "@/components/report/Logo";
import { DEMO_COMPANIES, DEMO_UNTIL_LABEL, GU_ACCOUNT, demoHref } from "@/lib/accounts";

// 자사 쓰레기 회수 후원(본가 방) 시연 기업 — DB bounty_campaigns 시드와 같은 순서(docs/22)
const BOUNTY_HOUSES = ["coca-cola", "ob", "lotte-chilsung", "ktng"];

export default function PartnerView() {
  const logos = useLogosOn();
  return (
    <main className="min-h-dvh bg-ink2 px-5 pt-4 pb-10 text-on-dark" data-testid="partner-page">
      <div className="mx-auto max-w-[920px]">
        <Link href="/" className="inline-flex h-11 items-center gap-1.5 text-[14px] font-bold text-on-dark2">
          <ArrowLeft className="h-4 w-4" /> 처음으로
        </Link>
        <h1 className="font-head mt-1 text-[32px] leading-tight text-white sm:text-[40px]">기업·구청 화면</h1>
        <p className="mt-1.5 text-[15px] text-on-dark2 sm:text-[16px]">시연용 임시 계정이에요. 고르면 암호 없이 바로 열려요.</p>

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
            <span className="mt-0.5 block text-[13.5px] leading-snug">어느 골목에 몇 시에 나갈지, 휴지통을 어디에 둘지</span>
          </span>
          <ChevronRight className="ml-auto h-5 w-5 flex-none" />
        </Link>

        <h2 className="mt-7 text-[15px] font-extrabold text-white">자사 쓰레기 회수 후원</h2>
        <p className="mt-0.5 text-[13.5px] text-on-dark2">골목 참여비에 더해, 자사 제품이 1개 회수될 때마다 사례금을 내는 후원이에요. 확인된 회수, 후원 전후 비교, 청구 내역을 봐요.</p>
        <ul className="mt-2.5 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4" data-testid="partner-bounty">
          {BOUNTY_HOUSES.map((id) => {
            const p = DEMO_COMPANIES.find((x) => x.id === id);
            if (!p) return null;
            return (
              <li key={id}>
                <Link
                  href={`/report/bounty?demo=${id}`}
                  className="flex h-full min-h-[60px] items-center gap-3 rounded-[14px] border border-[#f2c14e]/40 bg-ink p-3"
                  data-testid="partner-bounty-account"
                  data-id={id}
                >
                  <span className={`grid h-10 w-[84px] flex-none place-items-center rounded-[10px] ${logos && p.logo?.dark ? "bg-[#1b2a6b]" : "bg-white"}`}>
                    {logos && p.logo ? (
                      // eslint-disable-next-line @next/next/no-img-element -- 작은 로고 파일 그대로(public/partners)
                      <img src={p.logo.src} alt="" className="max-h-[22px] max-w-[68px] object-contain" />
                    ) : (
                      <span className="font-head text-[18px] text-ink">{[...p.name][0]}</span>
                    )}
                  </span>
                  <b className="min-w-0 truncate text-[14.5px] text-white">{p.name}</b>
                  <ChevronRight className="ml-auto h-4 w-4 flex-none text-on-dark3" />
                </Link>
              </li>
            );
          })}
        </ul>

        <h2 className="mt-7 text-[15px] font-extrabold text-white">기업</h2>
        <p className="mt-0.5 text-[13.5px] text-on-dark2">자사 포장재가 어느 골목에서, 언제, 얼마나 회수됐는지 봐요. 다른 기업 수치는 볼 수 없어요.</p>
        <ul className="mt-2.5 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {DEMO_COMPANIES.map((p) => (
            <li key={p.id}>
              <Link
                href={demoHref(p.id)}
                className="flex h-full min-h-[72px] items-center gap-3 rounded-[14px] border border-white/12 bg-ink p-3"
                data-testid="partner-account"
                data-id={p.id}
              >
                {/* 로고 칸은 모두 같은 크기(넓은 로고가 이름을 덮지 않게) */}
                <span className={`grid h-12 w-[104px] flex-none place-items-center rounded-[12px] ${logos && p.logo?.dark ? "bg-[#1b2a6b]" : "bg-white"}`}>
                  {logos && p.logo ? (
                    // eslint-disable-next-line @next/next/no-img-element -- 작은 로고 파일 그대로(public/partners)
                    <img src={p.logo.src} alt="" className="max-h-[28px] max-w-[84px] object-contain" />
                  ) : (
                    <span className="font-head text-[22px] text-ink">{[...p.name][0]}</span>
                  )}
                </span>
                <span className="min-w-0">
                  <b className="block truncate text-[15.5px] text-white">{p.name}</b>
                  <span className="block text-[13px] text-on-dark3">{p.sector}</span>
                </span>
                <ChevronRight className="ml-auto h-4 w-4 flex-none text-on-dark3" />
              </Link>
            </li>
          ))}
        </ul>

        <p className="mt-7 text-[13px] leading-relaxed text-on-dark3">
          여기 나온 기업·기관과 제휴한 것은 아니에요. 로고·상표는 각 회사의 것이에요. 임시 계정은 {DEMO_UNTIL_LABEL}까지 열려요.
        </p>
      </div>
    </main>
  );
}
