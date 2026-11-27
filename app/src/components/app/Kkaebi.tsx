// 줍깨비 그림 — pure(정화: 컬러) · lost(주웠지만 수거함 전: 흑백·어둡게) · shadow(아직 못 만남: 흐린 흰 실루엣)
// 그림은 흰 배경을 지운 투명 webp(public/kkaebi). look 이 바뀌면 색이 천천히 돌아온다(흑백 → 컬러 = 정화).
// 포획 연출 소품: 호리병(코르크 따로 움직임) · 부적 · 정체 모를 줍깨비('?')
import { KKAEBI, kkaebiSrc } from "@/lib/kkaebi";

export type KkaebiLook = "pure" | "lost" | "shadow";
const FILTER: Record<KkaebiLook, string> = {
  pure: "grayscale(0) brightness(1)",
  lost: "grayscale(1) brightness(0.78) contrast(1.1)",
  shadow: "brightness(0) invert(1) opacity(0.16)",
};

export default function Kkaebi({
  id,
  evolved = false,
  look = "pure",
  className = "",
  testId,
}: {
  id: string;
  evolved?: boolean;
  look?: KkaebiLook;
  className?: string;
  testId?: string;
}) {
  const k = KKAEBI[id];
  if (!k) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={kkaebiSrc(id, evolved)}
      alt={look === "shadow" ? "아직 못 만난 줍깨비" : evolved ? k.evo : k.name}
      draggable={false}
      className={`select-none object-contain transition-[filter] duration-[1200ms] ${className}`}
      style={{ filter: FILTER[look] }}
      data-testid={testId}
      data-look={look}
      data-evolved={evolved ? "1" : "0"}
    />
  );
}

/** 도깨비 대장(안내 캐릭터) */
export function Guide({ className = "" }: { className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/kkaebi/guide_kkaebi.webp" alt="도깨비 대장" draggable={false} className={`select-none object-contain ${className}`} />;
}

/** 줍깨비를 잡는 호리병 — corkClass 로 코르크만 따로 움직인다(열림·펑) */
export function Gourd({ className = "", corkClass = "", glow = 0 }: { className?: string; corkClass?: string; glow?: number }) {
  return (
    <svg viewBox="0 0 64 84" className={`overflow-visible ${className}`} aria-hidden>
      <ellipse cx="32" cy="60" rx="21" ry="20" fill="#F2C14E" stroke="#1B1B1B" strokeWidth="3" />
      <ellipse cx="32" cy="29" rx="12" ry="11" fill="#F2C14E" stroke="#1B1B1B" strokeWidth="3" />
      {/* 들썩일 때마다 차오르는 연두 빛(0~3) */}
      {glow > 0 && <ellipse cx="32" cy="62" rx={6 + glow * 4} ry={5 + glow * 4} fill="#D2F54A" opacity={0.25 + glow * 0.15} />}
      <path d="M21 40 q11 5 22 0" fill="none" stroke="#D2463C" strokeWidth="4.5" strokeLinecap="round" />
      <path d="M41 41 l5 9 M43 41 l7 6" stroke="#D2463C" strokeWidth="3" strokeLinecap="round" />
      <ellipse cx="24" cy="53" rx="5" ry="8" fill="#FFF3C4" opacity="0.8" />
      <ellipse cx="27" cy="25" rx="3" ry="4" fill="#FFF3C4" opacity="0.8" />
      <g className={corkClass} style={{ transformBox: "fill-box", transformOrigin: "50% 100%" }}>
        <rect x="26" y="9" width="12" height="11" rx="3" fill="#8A5A2E" stroke="#1B1B1B" strokeWidth="3" />
      </g>
    </svg>
  );
}

/** 봉인 부적(글자 없이 붉은 붓 무늬) */
export function Talisman({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 44" className={className} aria-hidden>
      <rect x="1.5" y="1.5" width="21" height="41" rx="1.5" fill="#F7D84A" stroke="#9C7A12" strokeWidth="2" />
      <path
        d="M12 6 q-6 4 0 7 q6 3 0 7 M6 24 h12 M12 22 v14 M7 31 q5 -3 10 0 M8 38 q4 2 8 0"
        fill="none"
        stroke="#C8322A"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** 정체 모를 줍깨비 — 뿔 달린 그림자에 '?' (찍기 전엔 무엇이 나올지 모른다) */
export function Mystery({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 80 90" className={className} aria-hidden>
      <path d="M22 26 l-6 -16 l14 10 M58 26 l6 -16 l-14 10" fill="#1A2333" stroke="#D2F54A" strokeWidth="3" strokeLinejoin="round" />
      <path
        d="M40 16 c20 0 30 16 30 36 c0 22 -12 32 -30 32 c-18 0 -30 -10 -30 -32 c0 -20 10 -36 30 -36 z"
        fill="#1A2333"
        fillOpacity="0.82"
        stroke="#D2F54A"
        strokeWidth="3"
      />
      <text x="40" y="64" textAnchor="middle" fontSize="34" fontWeight="900" fill="#D2F54A" fontFamily="sans-serif">
        ?
      </text>
    </svg>
  );
}
