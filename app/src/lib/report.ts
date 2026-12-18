// 클린 파트너 리포트(기업이 받는 것) — 기획안 8-3-4 · 덱 21장 시안. 서버 집계(/api/admin/report)와 화면이 함께 쓰는 정의.
// 회수 = 수거함 QR 인증까지 끝난 줍기. '언제'는 주운(찍은) 시각, '어디서'는 수거함이 연결된 골목 칸. 브랜드는 기업으로 묶는다(partners.ts).
import type { Fact, Logo, PartnerTag } from "./partners";

/** 품목 하나의 평균 무게(g, 빈 용기 기준 추정) — '재활용으로 보낸 양' 계산 */
export const GRAMS: Record<string, number> = {
  can_beer: 15, can_soda: 14, can_coffee: 20, energy_drink: 15,
  pet_water: 14, pet_soda: 25, pet_tea: 22, makgeolli: 38,
  bottle_soju: 290, bottle_beer: 340, bottle_glass_other: 250, hangover_drink: 95,
  cup_plastic: 12, cup_paper: 10, lid_straw: 3, ice_cup: 8,
  snack_wrapper: 3, candy_wrapper: 1, vinyl_bag: 5, pouch_drink: 8,
  cigarette_butt: 0.3, cigarette_pack: 6, e_cigarette: 2, lighter: 16,
  delivery_container: 30, food_box: 150, skewer_chopsticks: 4,
  tissue: 2, receipt_flyer: 3,
  bottle_cap: 2, mask: 3, hot_pack: 45,
  other: 5,
};

/** 재활용으로 못 보내는 것(일반쓰레기 종량제) — catalog.ts 재질 메모와 같은 기준 */
export const NOT_RECYCLED = new Set(["cigarette_butt", "e_cigarette", "lighter", "skewer_chopsticks", "tissue", "receipt_flyer", "mask", "hot_pack", "other"]);

export const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
/** '언제' 막대: 밤 18시 → 다음 날 05시 */
export const NIGHT_BARS = [18, 19, 20, 21, 22, 23, 0, 1, 2, 3, 4, 5];

const KST = 9 * 3600_000;
const DAY = 86_400_000;
export const kstHour = (iso: string) => new Date(Date.parse(iso) + KST).getUTCHours();
export const kstWeekday = (iso: string) => new Date(Date.parse(iso) + KST).getUTCDay();

/** 다음 캠페인 추천 요일: 금·토 밤만(줍파민이 운영하는 밤 — 구청 '주말' 금 18시~일 06시와 같음). 시각은 NIGHT_BARS(18시~새벽 5시) 안에서 */
export const QUEST_DAYS = [5, 6];
/** 밤 기준 요일·시: 새벽(0~5시)은 전날 밤으로 센다(토요일 01시 = 금요일 밤) */
export const nightSlot = (iso: string) => {
  const h = kstHour(iso);
  return { day: (kstWeekday(iso) + (h < 6 ? 6 : 0)) % 7, h };
};
/** 추천 시각 글: 저녁은 '금요일 22시', 새벽은 '금요일 밤 1시'(토요일 새벽) */
export const questWhen = (weekday: number, hour: number) => `${WEEKDAYS[weekday]}요일 ${hour < 6 ? `밤 ${hour || 12}시` : `${hour}시`}`;

export type PeriodKey = "month" | "night" | "all" | `raid:${string}`;
export type Period = { key: string; label: string; from: string | null; to: string; raid?: string };

/** 저녁 시작(한국 시각, '언제' 막대 NIGHT_BARS 첫 칸과 같음). 06시~이 시각 전 낮에는 '오늘 밤' 대신 끝난 지난밤을 보여 준다 */
export const EVENING = 18;
const isDay = (now: number) => {
  const h = new Date(now + KST).getUTCHours();
  return h >= 6 && h < EVENING;
};
/** 밤 기간 단추 이름 — 낮(06~18시)에는 '지난밤', 저녁·새벽에는 '오늘 밤' */
export const nightName = (now: number) => (isDay(now) ? "지난밤" : "오늘 밤");

/** 기간: 이번 달(한국 시각 1일 0시부터) · 오늘 밤(06시 이후 — 골목 사진과 같은 기준, 낮에는 지난밤 = 어제 06시~오늘 06시) · 전체 · 레이드 하나 */
export function periodOf(key: string, now: Date, raid?: { id: string; name: string } | null): Period | null {
  const k = new Date(now.getTime() + KST);
  const y = k.getUTCFullYear();
  const m = k.getUTCMonth();
  const to = now.toISOString();
  if (key === "month") return { key, label: `${y}년 ${m + 1}월`, from: new Date(Date.UTC(y, m, 1) - KST).toISOString(), to };
  if (key === "night") {
    const day = isDay(now.getTime()); // 낮이면 끝난 지난밤(to = 오늘 06시)
    const d = k.getUTCDate() - (k.getUTCHours() < 6 || day ? 1 : 0);
    const from = new Date(Date.UTC(y, m, d, 6) - KST);
    const f = new Date(from.getTime() + KST);
    return { key, label: `${nightName(now.getTime())} · ${f.getUTCMonth() + 1}월 ${f.getUTCDate()}일`, from: from.toISOString(), to: day ? new Date(from.getTime() + DAY).toISOString() : to };
  }
  if (key === "all") return { key, label: "전체 기간", from: null, to };
  if (key.startsWith("raid:") && raid && key === `raid:${raid.id}`) return { key, label: `레이드 · ${raid.name}`, from: null, to, raid: raid.id };
  return null;
}

/** 비교 기간 — 같은 길이의 바로 앞 기간. 주말·오늘 밤은 7일 전 같은 시각, 이번 달은 지난달 1일부터 같은 날짜·시각까지. 전체·레이드는 비교하지 않는다 */
export type Prev = { label: string; short: string; from: string; to: string };
export function prevOf(p: Period): Prev | null {
  if (!p.from || p.raid) return null;
  const f = Date.parse(p.from);
  const t = Date.parse(p.to);
  const iso = (ms: number) => new Date(ms).toISOString();
  if (p.key === "weekend") return { label: "그 전 주말", short: "전 주말", from: iso(f - 7 * DAY), to: iso(t - 7 * DAY) };
  if (p.key === "night") return { label: "지난주 같은 요일 밤", short: "지난주 같은 밤", from: iso(f - 7 * DAY), to: iso(t - 7 * DAY) };
  if (p.key === "month") {
    const k = new Date(f + KST);
    const pf = Date.UTC(k.getUTCFullYear(), k.getUTCMonth() - 1, 1) - KST;
    return { label: "지난달 같은 기간", short: "지난달", from: iso(pf), to: iso(Math.min(pf + (t - f), f)) };
  }
  return null;
}

/** 참여 청년 수 · 2명 이상 함께 주운 크루 수 — 혼자 시작해도 크루가 자동으로 생겨서, 1명뿐인 크루는 크루로 세지 않는다 */
export function people(rows: { user_id: string | null; crew_id: string | null }[]) {
  const users = new Set<string>();
  const crew = new Map<string, Set<string>>();
  for (const r of rows) {
    if (r.user_id) users.add(r.user_id);
    if (r.crew_id && r.user_id) crew.set(r.crew_id, (crew.get(r.crew_id) ?? new Set<string>()).add(r.user_id));
  }
  return { users: users.size, teams: [...crew.values()].filter((s) => s.size >= 2).length };
}

export type ReportCell = { id: string; road: string | null; area: string; count: number };
export type ReportItem = { id: string; name: string; group: string; count: number; grams: number; recycled: boolean };

/** 리포트를 받는 기업(partners.ts). 기업을 모르는 브랜드는 그 브랜드 하나가 한 묶음(mapped=false) */
export type ReportCompany = {
  id: string;
  name: string;
  sub: string | null;
  sector: string | null;
  logo: Logo | null;
  mapped: boolean;
  lineup: string[]; // 이 기업 브랜드(국내 제조·수입·유통 기준)
  facts: Fact[];
  link: string | null;
  quest: string | null;
};

export type Report = {
  company: ReportCompany;
  brands: { name: string; count: number }[]; // 이 기간 회수된 자사 브랜드 — 많은 순
  count: number; // 회수한 자사 포장재(수거함 인증까지)
  pending: number; // 주웠지만 아직 수거함 인증 전
  grams: number; // 재활용으로 보낸 양(추정)
  crews: number; // 퀘스트 참여 크루(1인 크루 포함)
  users: number; // 참여 청년(서로 다른 사람)
  teams: number; // 2명 이상 함께 주운 크루
  cells: ReportCell[]; // 밝힌 칸 — 많은 순
  hours: number[]; // 24칸, 한국 시각(주운 시각)
  weekdays: number[]; // 7칸, 일=0
  items: ReportItem[]; // 많은 순
  groups: { id: string; name: string; count: number }[];
  share: number; // 브랜드가 보이는 회수 중 이 기업 비중(0~1) — P1 분담 비중 근거
  rank: number; // 그 순위(0 = 순위 없음)
  recent: { id: string; item: string; road: string | null; at: string }[];
  quest: { roads: string[]; weekday: number | null; hour: number | null; n: number; group: string } | null; // 다음 달 추천 퀘스트 — 요일·시각은 금·토 밤에서만(그 밤 기록이 없으면 null), n = 그 밤 회수 수
  last: string | null; // 마지막 회수 id(새 기록 알림)
  prev: (Prev & { count: number; grams: number; users: number; cells: number }) | null; // 비교 기간의 같은 숫자(전체·레이드면 없음)
};

/** 운영자 띠의 기업 하나 — 실증 후보·추가 제안 기업은 이 기간 0개여도 나온다 */
export type ReportCompanyChip = { id: string; name: string; count: number; tags: PartnerTag[]; logo: Logo | null; mapped: boolean };

export type ReportData = {
  now: number;
  period: Period;
  raids: { id: string; name: string; status: string; starts_at: string | null }[];
  companies: ReportCompanyChip[]; // 운영자 고르기용(기업에게는 자기 수치만 보인다)
  totals: { collected: number; branded: number }; // 이 기간 전체 회수 · 그중 브랜드가 보인 것
  report: Report | null;
};

/** 무게 표시: 1kg 밑은 g */
export function fmtWeight(g: number): { v: string; unit: string } {
  if (g < 1000) return { v: String(Math.round(g)), unit: "g" };
  const kg = g / 1000;
  return { v: kg >= 10 ? Math.round(kg).toLocaleString() : kg.toFixed(1), unit: "kg" };
}

export const pct = (x: number) => (x > 0 && x < 0.01 ? "1% 미만" : `${Math.round(x * 100)}%`);
