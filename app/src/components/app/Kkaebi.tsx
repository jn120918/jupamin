// 줍깨비 그림 — pure(정화: 컬러) · lost(주웠지만 수거함 전: 흑백·어둡게) · shadow(아직 못 만남: 흐린 흰 실루엣)
// 그림은 흰 배경을 지운 투명 webp(public/kkaebi). look 이 바뀌면 색이 천천히 돌아온다(흑백 → 컬러 = 정화).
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

/** 줍깨비를 잡는 호리병 */
export function Gourd({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 84" className={className} aria-hidden>
      <ellipse cx="32" cy="60" rx="21" ry="20" fill="#F2C14E" stroke="#1B1B1B" strokeWidth="3" />
      <ellipse cx="32" cy="29" rx="12" ry="11" fill="#F2C14E" stroke="#1B1B1B" strokeWidth="3" />
      <path d="M21 40 q11 5 22 0" fill="none" stroke="#D2463C" strokeWidth="4.5" strokeLinecap="round" />
      <path d="M41 41 l5 9 M43 41 l7 6" stroke="#D2463C" strokeWidth="3" strokeLinecap="round" />
      <rect x="26" y="9" width="12" height="11" rx="3" fill="#8A5A2E" stroke="#1B1B1B" strokeWidth="3" />
      <ellipse cx="24" cy="53" rx="5" ry="8" fill="#FFF3C4" opacity="0.8" />
      <ellipse cx="27" cy="25" rx="3" ry="4" fill="#FFF3C4" opacity="0.8" />
    </svg>
  );
}
