// 어뷰징 대책(기획안 4-3) 공용 규칙 — 점수는 막아도 줍기 기록은 남긴다(골목이 깨끗해진 건 사실이고 구청·기업 데이터가 된다).
//   ① 보상 시간: 사진을 찍은 시각이 밤 21시~새벽 3시일 때만 점수. 레이드 중이거나 운영자가 '행사 보상 시간'을 열면 언제나.
//   ② 1인 하룻밤 상한: 점수를 받는 줍기는 하룻밤(한국 시각 06시 기준) NIGHT_CAP 개까지.
//   ③ 칸 몫(칸 청결도 비례): 칸마다 하룻밤 점수를 주는 쓰레기 몫 = 위험 기본값 × CELL_PER_RISK(최소·최대). 다 치운 칸에 더 넣어도 점수 없음.
//      운영자가 행사 보상 시간을 하루 내내(EVENT_DAY_MS 이상) 열어 둔 동안은 EVENT_CELL(본선 부스처럼 한 곳에 수십 명이 몰려도 바닥나지 않게).
//   ④ 생활 쓰레기(종량제 봉투 등)와 ⑤ 같은 사진 다시 올리기는 인식 API 가 막는다(photo-server.ts). 계산은 서버(collect_pickups)가 한다.

export const REWARD_FROM = 21;
export const REWARD_TO = 3;
export const NIGHT_CAP = 30;
export const CELL_PER_RISK = 3;
export const CELL_MIN = 20;
export const CELL_MAX = 120;
/** 한 번에 열 수 있는 행사 보상 시간(분) — 1440 = 본선처럼 하루 내내 여는 행사용 */
export const EVENT_MINUTES = [60, 120, 240, 1440] as const;
/** 하루 내내 연 행사의 칸 몫 — 한 곳에 사람이 몰리는 행사(본선 부스)에서 몫이 바닥나 모두 0점이 되지 않게 넉넉히 */
export const EVENT_CELL = 1000;
/** 이만큼 길게 연 행사 보상 시간만 '하루 내내 연 행사'로 본다(24시간 단추). 1·2·4시간은 평소 칸 몫 */
export const EVENT_DAY_MS = 12 * 3600_000;

/** 지금 하루 내내 연 행사 중인가 — play_rules 의 open_from · open_until */
export function isEventDay(from: string | null | undefined, until: string | null | undefined, now: number) {
  if (!from || !until) return false;
  const f = Date.parse(from);
  const u = Date.parse(until);
  return u > now && u - f >= EVENT_DAY_MS;
}

export type Gate = "off_hours" | "night_cap" | "cell_full";

/** 서버 점수 함수에 넘기는 규칙 숫자(scoreRules 와 합쳐서) — eventDay: 하루 내내 연 행사 중(isEventDay) */
export function rewardRules(eventDay = false) {
  const cellMin = eventDay ? EVENT_CELL : CELL_MIN;
  const cellMax = eventDay ? EVENT_CELL : CELL_MAX;
  return { rewardFrom: REWARD_FROM, rewardTo: REWARD_TO, nightCap: NIGHT_CAP, cellPerRisk: CELL_PER_RISK, cellMin, cellMax };
}

const KST = 9 * 3600_000;
const HOUR = 3600_000;

/** 한국 시각 시(0~23) */
export const kstHourOf = (ms: number) => new Date(ms + KST).getUTCHours();

/** 밤 보상 시간(21~03시) 안인가 */
export function inNight(ms: number) {
  const h = kstHourOf(ms);
  return h >= REWARD_FROM || h < REWARD_TO;
}

/** 화면에 쓰는 시각: 정각이면 "밤 9시"·"새벽 3시", 아니면 "14:30" */
export function hhOf(ms: number) {
  const d = new Date(ms + KST);
  const h = d.getUTCHours();
  const m = d.getUTCMinutes();
  if (m) return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  return h >= 18 ? `밤 ${h - 12}시` : h < 6 ? `새벽 ${h || 12}시` : h < 12 ? `아침 ${h}시` : `낮 ${h === 12 ? 12 : h - 12}시`;
}

/** hhOf 에 날짜를 붙임: 오늘이 아니면 '내일'(운영 화면, 24시간 행사) */
export function whenOf(ms: number, now = Date.now()) {
  const day = (t: number) => Math.floor((t + KST) / 86_400_000);
  const d = day(ms) - day(now);
  return `${d === 1 ? "내일 " : d > 1 ? "모레 " : ""}${hhOf(ms)}`;
}

/** 다음 한국 시각 h 시 정각(ms) */
export function nextKst(ms: number, h: number) {
  const d = new Date(ms + KST);
  let t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), h) - KST;
  if (t <= ms) t += 24 * HOUR;
  return t;
}

/** 지금 점수를 주는 때인가 — raidUntil: 진행 중 레이드 끝, eventUntil: 운영자가 연 시간 끝(지났으면 무시) */
export type Rewards = { now: number; open: boolean; why: "night" | "raid" | "event" | null; until: number | null; next: number | null; day?: boolean }; // day: 하루 내내 연 행사(칸 몫 EVENT_CELL)
export function rewardsAt(now: number, raidUntil: number | null, eventUntil: number | null): Rewards {
  const raid = raidUntil && raidUntil > now ? raidUntil : 0;
  const event = eventUntil && eventUntil > now ? eventUntil : 0;
  const night = inNight(now) ? nextKst(now, REWARD_TO) : 0;
  const until = Math.max(raid, event, night);
  if (!until) return { now, open: false, why: null, until: null, next: nextKst(now, REWARD_FROM) };
  // 밤이 열린 때는 밤을 앞세운다(행사·레이드는 밤이 아닐 때 왜 열렸는지 설명이 필요해서)
  const why = night ? "night" : raid ? "raid" : "event";
  return { now, open: true, why, until, next: null };
}

/** 점수를 못 받은 이유(참가자 화면) */
export const GATE_TITLE: Record<Gate, string> = {
  off_hours: "보상 시간 밖에 주웠어요",
  night_cap: `오늘 밤 ${NIGHT_CAP}개를 다 채웠어요!`,
  cell_full: "이 칸은 오늘 밤 다 치웠어요!",
};
export const GATE_TEXT: Record<Gate, string> = {
  off_hours: `골목은 깨끗해졌고 도감에도 들어갔어요. 점수는 밤 ${REWARD_FROM - 12}시부터 새벽 ${REWARD_TO}시까지 찍은 것만!`,
  night_cap: "더 주운 것도 도감에 남아요. 점수는 내일 밤 다시!",
  cell_full: "이제 다른 어두운 골목 수거함에 넣어야 점수를 줘요.",
};
export const GATE_SHORT: Record<Gate, string> = { off_hours: "기록만", night_cap: "상한 채움", cell_full: "다 치운 칸" };
