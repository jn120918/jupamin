// 숫자 카드 아래 한 줄: 비교 기간보다 늘었나 줄었나(기업 리포트·구청 대시보드). 좋아진 쪽은 연두, 나빠진 쪽은 산호색, 같으면 회색.
export default function Delta({
  now,
  before,
  short,
  fmt = (n) => `${n.toLocaleString("ko-KR")}`,
  lowerIsBetter,
  test,
}: {
  now: number;
  before: number;
  short: string; // '지난달', '전 주말', '지난주 같은 밤'
  fmt?: (n: number) => string; // 단위까지(예: 12개, 1.2kg)
  lowerIsBetter?: boolean; // 잔존 칸처럼 줄어야 좋은 숫자
  test?: string;
}) {
  if (!now && !before) return null;
  const d = now - before;
  const good = d === 0 ? null : d > 0 !== !!lowerIsBetter;
  const rate = before > 0 && d !== 0 ? ` (${Math.round((Math.abs(d) / before) * 100)}%)` : "";
  // 비교 기간이 0이면 늘었다고 표시하지 않고 그때 값만 회색으로(처음 기록이라 증감률이 뜻이 없음)
  if (!before)
    return (
      <p className="mt-1 text-[13px] leading-snug font-bold text-muted" data-testid={test} data-delta={d}>
        {short} {fmt(0)}
      </p>
    );
  return (
    <p
      className={`mt-1 text-[13px] leading-snug font-bold ${good === null ? "text-muted" : good ? "text-lime-d" : "text-coral-d"}`}
      data-testid={test}
      data-delta={d}
      title={`${short} ${fmt(before)} → 지금 ${fmt(now)}`}
    >
      {short}보다 {d === 0 ? "같음" : <span className="whitespace-nowrap">{`${d > 0 ? "▲" : "▼"} ${fmt(Math.abs(d))}${rate}`}</span>}
    </p>
  );
}
