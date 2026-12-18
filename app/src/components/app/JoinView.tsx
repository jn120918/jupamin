"use client";
// QR 진입: 익명 로그인 → (초대 링크면 그 크루에 합류) 아니면 새 크루 자동 생성 → 반딧불 맵으로
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { preconnect } from "react-dom";
import { Check, ExternalLink, Link2, RotateCcw } from "lucide-react";
import InfoTip from "@/components/InfoTip";
import TourBack from "@/components/TourBack";
import { joinOrCreate, type Me } from "@/lib/me";
import { markTour } from "@/lib/tour";
import { CROWDED } from "@/lib/supabase/browser";

// 카카오톡·네이버·인스타그램 같은 앱 안 브라우저로 들어오면, 나중에 폰 카메라로 찍은 수거함 QR 은 기본 브라우저에서 열려 다른 사람이 된다.
// 그래서 입장 때 기본 브라우저로 옮겨 가게 안내한다(카카오톡과 안드로이드는 단추, 아이폰의 다른 앱은 글로).
const INAPP = /KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|Line\//i;
const noSub = () => () => {};
// 친구 부르기(크루 초대 링크)는 숨김: MVP는 개인 참여, 크루는 실증부터(docs/0_기준_개발기획안.md 3-6). /join?crew= 주소는 그대로 됨
const INVITE = false;
function outLink(ua: string, url: string) {
  if (/KAKAOTALK/i.test(ua)) return `kakaotalk://web/openExternal?url=${encodeURIComponent(url)}`;
  if (/Android/i.test(ua)) return `intent://${url.replace(/^https?:\/\//, "")}#Intent;scheme=https;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;end`;
  return null;
}

export default function JoinView() {
  const sp = useSearchParams();
  const ua = useSyncExternalStore(noSub, () => navigator.userAgent, () => "");
  const inapp = INAPP.test(ua);
  const out = inapp ? outLink(ua, typeof location === "undefined" ? "" : location.href) : null;
  const invite = sp.get("crew");
  const n = sp.get("next");
  const next = n && /^\/(?![/\\])/.test(n) ? n : "/map"; // 바깥 주소로는 보내지 않음
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [tries, setTries] = useState(0); // 다시 시도 횟수
  const tour = sp.get("tour") === "1"; // 둘러보기(/tour) QR 로 휴대폰에서 들어옴 → 이 휴대폰도 둘러보기 모드(lib/tour.ts)

  useEffect(() => {
    if (tour) markTour();
  }, [tour]);

  useEffect(() => {
    let alive = true;
    joinOrCreate(invite)
      .then((m) => alive && setMe(m))
      .catch((e) => alive && setError(String(e?.message || e)));
    return () => {
      alive = false;
    };
  }, [invite, tries]);

  // 다음 화면(지도)을 빨리 — 바탕 지도 서버에 미리 연결하고 칸 데이터를 받아 둔다
  preconnect("https://tiles.openfreemap.org", { crossOrigin: "anonymous" });
  const ready = !!me;
  useEffect(() => {
    if (ready) fetch("/data/risk.geojson").catch(() => {});
  }, [ready]);

  async function share() {
    if (!me?.crew) return;
    const url = `${location.origin}/join?crew=${me.crew.id}`;
    try {
      if (navigator.share) await navigator.share({ title: `줍파민 ${me.crew.name}`, text: "같이 밤 골목 칸 밝혀요", url });
      else await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      /* 취소 */
    }
  }

  return (
    <main className="relative min-h-dvh overflow-hidden bg-ink" data-testid="join-page" data-ready={me ? "1" : "0"}>
      <div aria-hidden className="pointer-events-none absolute -top-28 -left-20 h-80 w-80 rounded-full bg-lime/20 blur-3xl" />
      <div className="relative mx-auto flex min-h-dvh w-full max-w-[480px] flex-col justify-between px-5 py-8">
      <div className="relative">
        <TourBack />
        <h1 className="font-head mt-5 text-[34px] leading-[1.12] text-white">
          QR 한 번이면
          <br />
          <span className="text-lime">바로 퀘스트!</span>
        </h1>
        <p className="mt-3 text-[15px] leading-relaxed text-on-dark2">줍고, 찍고, 수거함에 쏙! 그러면 골목이 반딧불처럼 켜져요.</p>
      </div>

      <section className="glass relative mt-8 min-h-[138px] rounded-[22px] p-5" aria-live="polite">
        {!me && !error && <p className="text-[15px] text-on-dark2">입장 중…</p>}
        {error && (
          <div role="alert">
            <p className="text-[15px] text-coral" title={error} data-testid="join-error">
              {error === CROWDED ? CROWDED : "앗, 시작을 못 했어요"}
            </p>
            <button
              onClick={() => {
                setError(null);
                setTries((n) => n + 1);
              }}
              className="mt-3 flex h-11 items-center gap-2 rounded-[11px] border border-white/25 px-4 text-[14px] font-bold text-on-dark"
              data-testid="join-retry"
            >
              <RotateCcw className="h-4 w-4" /> 다시 시도
            </button>
          </div>
        )}
        {me?.crew && (
          <>
            <p className="text-[13px] font-bold text-on-dark2">내 별명</p>
            <p className="font-head mt-1 text-[30px] leading-tight text-lime" data-testid="join-crew">
              {me.crew.name}
            </p>
            <p className="mt-2 inline-flex rounded-full bg-white/10 px-2.5 py-1 text-[12.5px] font-bold text-on-dark">밤엔 둘 이상 같이 다녀요</p>
            {INVITE && (
              <button
                onClick={share}
                className="mt-4 flex h-11 items-center gap-2 rounded-[11px] border border-white/25 px-4 text-[14px] font-bold text-on-dark"
              >
                {copied ? <Check className="h-4 w-4 text-lime" /> : <Link2 className="h-4 w-4" />}
                {copied ? "링크 보냈어요!" : "친구 부르기"}
              </button>
            )}
          </>
        )}
      </section>

      <div className="relative mt-8 flex flex-col gap-3">
        {inapp && (
          <div className="rounded-[14px] border-[1.5px] border-coral bg-coral/15 px-4 py-3" data-testid="join-inapp">
            <p className="text-[14px] leading-snug text-on-dark">
              <b className="block text-[15px] text-white">기본 브라우저에서 열어 주세요</b>
              지금은 다른 앱 안에서 열렸어요. 이대로 하면 수거함 QR을 찍을 때 줍기가 이어지지 않아요.
              {!out && " 화면 메뉴에서 'Safari로 열기'나 '다른 브라우저로 열기'를 눌러 주세요."}
            </p>
            {out && (
              <a href={out} className="mt-2.5 flex h-11 items-center justify-center gap-2 rounded-[11px] bg-white text-[14.5px] font-extrabold text-ink" data-testid="join-out">
                <ExternalLink className="h-4 w-4" /> 기본 브라우저로 열기
              </a>
            )}
          </div>
        )}
        <Link
          href={next}
          aria-disabled={!me}
          data-testid="join-go"
          className={`flex h-[52px] items-center justify-center rounded-[12px] text-[17px] font-extrabold ${me ? "bg-lime text-ink" : "pointer-events-none bg-white/10 text-on-dark3"}`}
        >
          출발!
        </Link>
        <p className="flex items-center justify-center gap-1 text-center text-[12.5px] text-on-dark3">
          개인정보는 이렇게 다뤄요
          <InfoTip label="개인정보 안내" title="개인정보">
            위치는 40m 칸 단위로만 남아요. 사진은 쓰레기 인식에만 쓰고 다른 사람에게 보이지 않아요. 찍힌 얼굴과 번호판은 가려서 저장해요. 로그인 없이 이 기기에만 기억해요.
          </InfoTip>
        </p>
      </div>
      </div>
    </main>
  );
}
