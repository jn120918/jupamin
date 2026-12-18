// 호패 — 본가(브랜드)가 사례금을 건 줍깨비가 목에 찬 나무 패(docs/22 '본가 방'). 깨비 그림에 겹쳐 놓는다(부모는 relative).
// 그림은 그대로 두고 이 부품만 덧붙인다. blur = 호패가 흐림(브랜드 확신이 기준 밑 → 사례금 없음)
export default function Hopae({
  label,
  size = "md",
  glow = false,
  blur = false,
  swing = false,
  className = "",
  testId = "hopae",
}: {
  label: string;
  size?: "sm" | "md" | "lg";
  glow?: boolean;
  blur?: boolean;
  swing?: boolean;
  className?: string;
  testId?: string;
}) {
  const cls = ["hopae", size === "md" ? "" : size, glow ? "glow" : "", blur ? "blur" : "", swing ? "swing" : "", className].filter(Boolean).join(" ");
  return (
    <span className={cls} aria-label={`호패: ${label}`} data-testid={testId} data-label={label}>
      <span>{label.length > 6 ? label.slice(0, 6) : label}</span>
    </span>
  );
}
