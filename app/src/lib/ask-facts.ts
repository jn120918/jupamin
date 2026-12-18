// AI 브리핑에 보내는 '화면 숫자'(facts)와, AI 가 답하지 못할 때 같은 숫자로 만드는 기본 요약(fallback).
// facts 에는 그 화면이 이미 보여 주는 집계 숫자만 넣는다(사진·사용자·크루 이름·개인 위치 없음). 숫자는 화면 표기 그대로(단위 포함) — AI 답의 근거 숫자를 화면과 맞춰 보기 쉽게.
import type { AskAnswer } from "./ask";
import type { GuContext, GuData, guPlan } from "./gu";
import { NIGHT_BARS, WEEKDAYS, fmtWeight, pct, questWhen, type Report, type ReportData } from "./report";
import { AREAS, type AreaKey } from "./risk";
import { OPEN_LABEL } from "./toilets";

type Plan = NonNullable<ReturnType<typeof guPlan>>;
const LIMITS_COMMON = "시연 기간이라 운영 기록에 시연·테스트 기록이 섞여 있음";
const fewNote = (n: number) => (n < 10 ? "기록이 적어 참고용이에요." : "시연·테스트 기록이 섞여 있어 참고용이에요.");
const kstShort = (iso: string) =>
  new Intl.DateTimeFormat("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Seoul" }).format(new Date(iso));
const road = (c: { properties: { road: string | null; id: string } }) => c.properties.road ?? c.properties.id;
const r100 = (x: number) => `${Math.round(x * 100)}점`;
/** 다음 캠페인 추천 시각(금·토 밤에서만, 화면과 같은 글) — 그 밤 기록이 없으면 null */
const questSlot = (r: Report) => (r.quest && r.quest.weekday !== null && r.quest.hour !== null ? questWhen(r.quest.weekday, r.quest.hour) : null);

// ── 구청 ──
export type GuAskIn = {
  d: GuData;
  area: AreaKey;
  plan: Plan;
  range: string; // 기간 괄호(예: " (12. 18. 06:00 ~ 12. 18. 17:03)")
  areaPickups: number;
  cleanedWatch: number;
  cleanedHigh: number;
  goAt: string; // "01:00"
  goWhy: string;
  walkMin: number;
  ctx: GuContext | null;
  prevCleaned: number | null; // 비교 기간에 치운 위험 칸(비교 없으면 null)
};

export function guFacts(x: GuAskIn) {
  const { d, area, plan } = x;
  const t = d.totals;
  const w = fmtWeight(t.grams);
  const kondae = area === "kondae";
  return {
    화면: "광진구 청소과·청결기동대 밤 청소 현황 대시보드",
    용어: {
      수거: "청년이 줍고 수거함 QR로 확인까지 끝낸 쓰레기",
      위험_구역: "금·토 22시 위험도(100점 만점)가 30 이상으로 예측된 한 변 40m 육각형 구역",
      고위험_구역: "위험도 60 이상인 위험 구역",
      아직_안_치운_곳: "위험 구역 중 이 기간 아무도 치우지 않은 곳",
    },
    지역: AREAS[area].label,
    기간: `${d.period.label}${x.range}`,
    수거_모든_지역: `${t.collected}개`,
    수거_이_지역: `${x.areaPickups}개`,
    수거함에_넣기_전: `${t.pending}개`,
    무게_추정: `${w.v}${w.unit}`,
    재활용_가능_비율_무게기준: t.grams ? pct(t.recycledGrams / t.grams) : "0%",
    주운_청년: `${t.users}명`,
    행사_정리: `${t.raids}회`,
    위험_구역: `${plan.watch.length}곳`,
    치운_위험_구역: `${x.cleanedWatch}/${plan.watch.length}곳`,
    치운_고위험_구역: `${x.cleanedHigh}/${plan.high.length}곳`,
    아직_안_치운_곳: `${plan.remain.length}곳`,
    골목_가게_쿠폰: kondae ? `${t.coupons}장, 가게 매출 ${t.couponWon.toLocaleString("ko-KR")}원` : "건대 골목 가게만 해당",
    비교_기간: d.prev
      ? {
          기준: `${d.prev.label}(${kstShort(d.prev.from)} ~ ${kstShort(d.prev.to)})`,
          수거_모든_지역: `${d.prev.collected}개`,
          주운_청년: `${d.prev.users}명`,
          치운_위험_구역: `${x.prevCleaned ?? 0}/${plan.watch.length}곳`,
          골목_가게_쿠폰: `${d.prev.coupons}장`,
        }
      : "전체 기간이라 비교 없음",
    청결기동대_출동_추천: { 시각: x.goAt, 이유: x.goWhy },
    동선: plan.route.map((s) => ({ 순서: s.step, 골목: road(s.cell), 위험도_금토22시: r100(s.risk), 앞_지점에서: s.legM ? `${s.legM}m` : "출발" })),
    동선_합계: `${plan.route.length}곳, ${plan.routeM.toLocaleString()}m, 걸어서 약 ${x.walkMin}분`,
    동선_골목별: [...plan.route.reduce((m, s) => m.set(road(s.cell), (m.get(road(s.cell)) ?? 0) + 1), new Map<string, number>())].map(([k, n]) => `${k} ${n}곳`).join(", "),
    임시_휴지통_둘_곳: kondae
      ? plan.binCands.map((b) => ({ 골목: road(b.cell), 가장_가까운_가로휴지통: `${b.binM}m`, 위험도_금토22시: r100(b.risk), 수거: `${b.count}개` }))
      : "한강공원은 한강사업본부가 쓰레기통을 따로 관리함",
    화장실_안내_표지: {
      요약: `고위험 구역 ${plan.high.length}곳 중 ${plan.highNear}곳은 150m 안에 밤에 여는 화장실이 있음`,
      붙일_곳: plan.wash.slice(0, 4).map((w) => ({
        고위험_구역_골목: road(w.cell),
        화장실: w.toilet.properties.name,
        거리: `${w.dist}m`,
        개방: w.toilet.properties.until ? `${w.toilet.properties.until}까지` : OPEN_LABEL[w.toilet.properties.open],
        구분: w.toilet.properties.kind,
      })),
    },
    많이_나온_쓰레기: d.items.slice(0, 8).map((i) => ({ 품목: i.name, 개수: `${i.count}개`, 구분: i.recycled ? "재활용" : "일반쓰레기" })),
    밤_시각별_수거: Object.fromEntries(NIGHT_BARS.map((h) => [`${h}시`, `${d.hours[h]}개`])),
    서울_청소_민원_월별: x.ctx?.cleanComplaints?.length
      ? { 설명: "서울 전체 '청소' 분야 불편신고(구·골목 단위 아님)", 월별: x.ctx.cleanComplaints.slice(-12).map((c) => ({ 월: c.ym, 건수: `${c.n.toLocaleString()}건` })) }
      : "없음",
    목표: ["아침 청소 시간 20% 줄이기(실증 때 측정)", "골목 쓰레기 민원 줄이기(광진구 골목 민원으로 비교)", "치운 위험 구역 늘리기"],
    데이터_한계: [
      LIMITS_COMMON,
      "위험도는 열린데이터(음식점 인허가·생활인구·S-DoT)로 계산한 금·토 22시 예측(100점 만점)",
      "가로휴지통 위치는 주소를 근처 가게 좌표로 맞춘 근사값",
      "민원은 서울 전체 청소 분야 월별이라 광진구 골목 효과는 따로 재야 함",
    ],
  };
}

export function guFallback(preset: string, x: GuAskIn): AskAnswer | null {
  const { d, plan } = x;
  const t = d.totals;
  const w = fmtWeight(t.grams);
  const recycled = t.grams ? pct(t.recycledGrams / t.grams) : "0%";
  const kondae = x.area === "kondae";
  const routeTxt = plan.route.map((s) => road(s.cell)).join(" → ");
  const bins = kondae ? plan.binCands : [];
  const caution = fewNote(t.collected);
  const ev = {
    수거: { label: "수거한 쓰레기", value: `${t.collected}개` },
    치운: { label: "치운 위험 구역", value: `${x.cleanedWatch}/${plan.watch.length}곳` },
    잔존: { label: "아직 안 치운 곳", value: `${plan.remain.length}곳` },
    투입: { label: "출동 시각", value: x.goAt },
    동선: { label: "동선 거리", value: `${plan.routeM.toLocaleString()}m` },
  };
  if (preset === "report") {
    const lines = [
      `줍파민 청결 활동 결과 보고(${d.period.label}, ${AREAS[x.area].label})`,
      "",
      "□ 추진 결과",
      ` ○ 쓰레기 ${t.collected}개 수거(무게 추정 ${w.v}${w.unit}), 그중 재활용 가능 ${recycled}(무게 기준)임`,
      ` ○ 청년 ${t.users}명 참여, 행사 정리 ${t.raids}회 진행함`,
      ` ○ 위험 구역 ${plan.watch.length}곳 중 ${x.cleanedWatch}곳 정리함(고위험 구역 ${plan.high.length}곳 중 ${x.cleanedHigh}곳)`,
      "□ 문제점",
      ` ○ 아직 치우지 못한 위험 구역 ${plan.remain.length}곳이 남아 있음`,
      ...(t.pending ? [` ○ 주웠으나 수거함에 넣기 전인 쓰레기 ${t.pending}개가 있음`] : []),
      "□ 향후 조치",
      plan.route.length ? ` ○ 청결기동대 ${x.goAt} 출동, ${road(plan.route[0].cell)}부터 ${plan.route.length}곳 ${plan.routeM.toLocaleString()}m(걸어서 약 ${x.walkMin}분)` : " ○ 위험 구역을 모두 치워 아침 정리만 실시함",
      ...(bins.length ? [` ○ 가로휴지통이 먼 ${bins.map((b) => road(b.cell)).join(", ")}에 임시 휴지통 설치를 검토함`] : []),
      ` ○ 고위험 구역 ${plan.highNear}곳은 150m 안에 밤에 여는 화장실이 있어 안내 표지 부착을 검토함`,
    ];
    return { headline: `${d.period.label} 쓰레기 ${t.collected}개 수거, 위험 구역 ${plan.watch.length}곳 중 ${x.cleanedWatch}곳 정리`, bullets: [], draft: lines.join("\n"), evidence: [ev.수거, ev.치운, ev.잔존], caution };
  }
  if (preset === "deploy") {
    if (!plan.route.length) return { headline: "위험 구역을 모두 치웠어요. 아침 정리만 하면 돼요", bullets: [], draft: "", evidence: [ev.치운], caution };
    return {
      headline: `${x.goAt}에 출동해 ${road(plan.route[0].cell)}부터 ${plan.route.length}곳을 도세요`,
      bullets: [x.goWhy, `순서: ${routeTxt}`, `모두 ${plan.routeM.toLocaleString()}m, 걸어서 약 ${x.walkMin}분이에요`, `위험도가 가장 높은 곳(${r100(plan.route[0].risk)})에서 출발해 가까운 곳 순서로 돌아요`],
      draft: "",
      evidence: [ev.투입, ev.동선, ev.잔존],
      caution,
    };
  }
  if (preset === "bins") {
    const wash = plan.wash.slice(0, 2).map((w) => `${road(w.cell)} → ${w.toilet.properties.name}(${w.dist}m) 안내 표지`);
    return {
      headline: bins.length ? `임시 휴지통은 ${road(bins[0].cell)}부터 두세요` : kondae ? "가로휴지통이 먼 위험 구역은 없어요" : "한강공원 쓰레기통은 한강사업본부가 관리해요",
      bullets: [
        ...bins.map((b, i) => `${i + 1}순위 ${road(b.cell)}: 가장 가까운 가로휴지통까지 ${b.binM}m, 위험도 ${r100(b.risk)}, 이 기간 수거 ${b.count}개`),
        `고위험 구역 ${plan.high.length}곳 중 ${plan.highNear}곳은 150m 안에 밤에 여는 화장실이 있어요. 새로 짓기보다 안내 표지부터 붙이면 돼요`,
        ...wash,
      ].slice(0, 5),
      draft: "",
      evidence: bins.length ? [{ label: `${road(bins[0].cell)} 가로휴지통까지`, value: `${bins[0].binM}m` }, { label: `${road(bins[0].cell)} 수거`, value: `${bins[0].count}개` }] : [ev.잔존],
      caution: "가로휴지통 위치는 주소를 근처 가게 좌표로 맞춘 근사값이에요.",
    };
  }
  if (preset === "effect") {
    return {
      headline: `위험 구역 ${plan.watch.length}곳 중 ${x.cleanedWatch}곳을 치웠어요`,
      bullets: [
        `청년 ${t.users}명이 쓰레기 ${t.collected}개(무게 추정 ${w.v}${w.unit})를 주웠어요`,
        `아직 안 치운 위험 구역이 ${plan.remain.length}곳 남아 있어요`,
        ...(d.prev ? [`${d.prev.label}에는 쓰레기 ${d.prev.collected}개, 치운 위험 구역 ${x.prevCleaned ?? 0}곳이었어요`] : []),
        ...(kondae ? [`골목 가게에서 쿠폰 ${t.coupons}장이 쓰여 가게 매출 ${t.couponWon.toLocaleString("ko-KR")}원이 생겼어요`] : []),
        "효과를 확실히 재려면 광진구 골목 단위 민원과 아침 청소 시간 기록을 실증 전후로 비교해야 해요",
      ],
      draft: "",
      evidence: [ev.수거, ev.치운, ev.잔존],
      caution,
    };
  }
  return null;
}

// ── 기업 ──
export function brandFacts(d: ReportData, r: Report) {
  const co = r.company;
  const w = fmtWeight(r.grams);
  const night = NIGHT_BARS.reduce((s, h) => s + r.hours[h], 0);
  return {
    화면: "클린 파트너 리포트(참여 기업용, 자사 수치만 보임)",
    기업: co.name,
    업종: co.sector ?? "",
    묶음_설명: co.sub ?? "",
    자사_브랜드: co.lineup.join(", "),
    관계: "시연용 리포트이며 표시된 기업과 제휴 관계가 아님",
    용어: { 회수: "청년이 줍고 수거함 QR로 확인까지 끝낸 것", 회수한_골목_구역: "자사 포장재가 회수된 한 변 40m 육각형 골목 구역" },
    기간: d.period.label,
    회수된_자사_브랜드: r.brands.map((b) => `${b.name} ${b.count}개`),
    회수한_자사_포장재: `${r.count}개`,
    수거함에_넣기_전: `${r.pending}개`,
    재활용으로_보낸_양_추정: `${w.v}${w.unit}`,
    주운_청년: `${r.users}명`,
    회수한_골목_구역: `${r.cells.length}곳`,
    상표를_알아본_쓰레기_중_자사_비율: `${pct(r.share)}${r.rank ? `(기업 중 ${r.rank}위)` : ""}`,
    이_기간_전체_회수: `${d.totals.collected}개`,
    비교_기간: r.prev
      ? { 기준: `${r.prev.label}(${kstShort(r.prev.from)} ~ ${kstShort(r.prev.to)})`, 회수한_자사_포장재: `${r.prev.count}개`, 주운_청년: `${r.prev.users}명`, 회수한_골목_구역: `${r.prev.cells}곳` }
      : "전체 기간이라 비교 없음",
    그중_상표를_알아본_것: `${d.totals.branded}개`,
    회수_위치_골목별: r.cells.slice(0, 6).map((c) => ({ 골목: c.road ?? c.id, 개수: `${c.count}개` })),
    밤_시각별_회수: Object.fromEntries(NIGHT_BARS.map((h) => [`${h}시`, `${r.hours[h]}개`])),
    낮에_주운_것: `${r.count - night}개`,
    요일별: Object.fromEntries([1, 2, 3, 4, 5, 6, 0].map((i) => [WEEKDAYS[i], `${r.weekdays[i]}개`])),
    품목: r.items.slice(0, 8).map((i) => {
      const iw = fmtWeight(i.grams);
      return { 품목: i.name, 개수: `${i.count}개`, 무게_추정: `${iw.v}${iw.unit}`, 구분: i.recycled ? "재활용" : "일반쓰레기" };
    }),
    다음_달_추천_퀘스트: r.quest
      ? `${r.quest.roads.length ? r.quest.roads.join("·") : "건대맛의거리"} ${questSlot(r) ?? "금·토 밤(금·토 밤 기록이 아직 적어 시각은 정하지 않음)"}, ${r.quest.group} 주우면 점수 2배`
      : "기록이 없어 추천 없음",
    추천_요일_시각_기준: "줍파민은 금·토 밤에 운영해서, 퀘스트 요일·시각은 금·토 밤(18시~다음 날 05시) 기록에서만 고름",
    최근_회수: r.recent.slice(0, 4).map((x) => `${x.item}, ${x.road ?? "골목 모름"}, ${kstShort(x.at)}`),
    기업이_이미_하는_일_공개보도: co.facts.map((f) => `${f.when} ${f.t}(${f.src})`),
    함께_해_볼_실증_제안: co.quest ?? "",
    데이터_한계: [LIMITS_COMMON, "무게는 품목별 빈 용기 평균 무게로 추정", "상표가 보이게 찍은 것만 브랜드로 셈"],
  };
}

export function brandFallback(preset: string, d: ReportData, r: Report): AskAnswer | null {
  const co = r.company;
  const w = fmtWeight(r.grams);
  const caution = fewNote(r.count);
  const top = r.cells[0];
  const peak = (xs: number[], keys: number[]) => keys.reduce((b, k) => (xs[k] > xs[b] ? k : b), keys[0]);
  const hour = peak(r.hours, NIGHT_BARS);
  const day = peak(r.weekdays, [1, 2, 3, 4, 5, 6, 0]);
  const ev = {
    회수: { label: "회수한 자사 포장재", value: `${r.count}개` },
    재활용: { label: "재활용으로 보낸 양(추정)", value: `${w.v}${w.unit}` },
    청년: { label: "주운 청년", value: `${r.users}명` },
    비중: { label: "상표 확인 쓰레기 중 자사", value: pct(r.share) },
  };
  if (preset === "esg") {
    const draft = [
      `${d.period.label} 동안 줍파민 클린 파트너 활동으로 서울 건대 골목에서 ${co.name}의 자사 포장재 ${r.count}개를 회수했다.`,
      `이 중 재활용으로 보낸 양은 약 ${w.v}${w.unit}으로 추정된다.`,
      `청년 ${r.users}명이 참여해 골목 ${r.cells.length}곳(한 변 40m 구역)을 정화했으며, 상표를 알아본 쓰레기 중 자사 제품 비율은 ${pct(r.share)}이다.`,
      "다만 시범 기간 기록이라 표본이 적고, 무게는 품목별 평균 무게로 추정한 값이다.",
    ].join(" ");
    return { headline: `자사 포장재 ${r.count}개 회수, 청년 ${r.users}명 참여`, bullets: [], draft, evidence: [ev.회수, ev.재활용, ev.청년], caution };
  }
  if (preset === "where") {
    if (!top) return { headline: "이 기간 회수 기록이 없어요", bullets: [], draft: "", evidence: [], caution };
    return {
      headline: `${top.road ?? top.id}에서 가장 많이 회수됐어요`,
      bullets: [
        ...r.cells.slice(0, 3).map((c, i) => `${i + 1}위 ${c.road ?? c.id}: ${c.count}개`),
        `시간은 ${hour}시(${r.hours[hour]}개), 요일은 ${WEEKDAYS[day]}요일(${r.weekdays[day]}개)이 가장 많아요`,
      ],
      draft: "",
      evidence: [{ label: top.road ?? top.id, value: `${top.count}개` }, ev.회수],
      caution,
    };
  }
  if (preset === "quest") {
    if (!r.quest) return { headline: "회수 기록이 없어 아직 추천할 수 없어요", bullets: ["회수 기록이 쌓이면 골목, 요일, 시각을 골라 드려요"], draft: "", evidence: [], caution };
    const where = r.quest.roads.length ? r.quest.roads.join("·") : "건대맛의거리";
    const slot = questSlot(r);
    return {
      headline: `${where}, ${slot ?? "금·토 밤"}에 ${r.quest.group} 퀘스트를 거세요`,
      bullets: [
        slot ? "이 기간 자사 포장재가 가장 많이 회수된 골목과 금·토 밤 시간대예요" : "금·토 밤 기록이 아직 적어 시각은 정하지 않았어요. 회수가 가장 많았던 골목이에요",
        `가장 많이 나온 품목이 ${r.quest.group}이라, 그 품목을 주우면 점수를 2배로 주는 이벤트를 걸어요`,
        ...(co.quest ? [`함께 해 볼 실증: ${co.quest}`] : []),
      ],
      draft: "",
      evidence: [ev.회수, ...(slot ? [{ label: "금·토 밤 중 회수가 가장 많은 때", value: slot }] : [])],
      caution,
    };
  }
  if (preset === "exec") {
    return {
      headline: `${d.period.label}, 자사 포장재 ${r.count}개 회수`,
      bullets: [
        `성과: 건대 골목에서 자사 포장재 ${r.count}개를 회수하고 약 ${w.v}${w.unit}을 재활용으로 보냈어요`,
        `의미: 골목에서 청년 ${r.users}명과 만났고, 상표를 알아본 쓰레기 중 우리 제품이 ${pct(r.share)}예요`,
        r.quest ? `다음: ${questSlot(r) ?? "금·토 밤"}에 ${r.quest.group} 줍기 이벤트를 걸어 회수를 늘려요` : "다음: 줍기 이벤트를 걸어 기록을 더 모아요",
      ],
      draft: "",
      evidence: [ev.회수, ev.청년, ev.비중],
      caution,
    };
  }
  return null;
}
