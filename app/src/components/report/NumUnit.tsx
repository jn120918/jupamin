// 숫자 카드의 값 — 숫자는 숫자 글꼴, 단위(개·명·만 원·% 사용 등)는 본문 글꼴 굵게 숫자의 약 42% 크기(디자인 가이드: 단위는 숫자의 40~45%, 작은 카드에서도 12px 밑으로는 줄이지 않음).
// 숫자가 없는 말(예: 모으는 중)은 숫자 글꼴에 한글이 없어 가늘게 보이지 않게 본문 글꼴 굵게, 조금 작게.
export default function NumUnit({ s }: { s: string }) {
  if (!/\d/.test(s)) return <span className="font-sans text-[0.72em] font-extrabold">{s}</span>;
  return (
    <>
      {s
        .split(/(\d[\d,.]*(?:\/\d[\d,.]*)?)/) // 0/20 은 한 덩어리
        .filter(Boolean)
        .map((x, i) =>
          /^\d/.test(x) ? (
            <span key={i}>{x}</span>
          ) : (
            <small key={i} className="ml-0.5 font-sans text-[max(0.42em,12px)] font-extrabold">
              {x}
            </small>
          ),
        )}
    </>
  );
}
