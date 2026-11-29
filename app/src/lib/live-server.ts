// 서울 열린데이터광장 Open API 를 서버에서만 부른다 — 인증키 SEOUL_OPENDATA_KEY, 주소가 http(8088)라 브라우저에서 직접 못 부름.
// 실시간 도시데이터는 5분(서울시 갱신 주기), 문화행사는 6시간 동안 메모리에 모아 두고, 서울 API 가 잠깐 안 되면 마지막으로 받은 값을 준다.
import "server-only";
import {
  CROWD_MAX_AGE_MS,
  CROWD_MULT,
  LIVE_PLACE,
  congestOf,
  dispersalOf,
  seoulTime,
  type Crowd,
  type LiveArea,
  type LiveData,
  type LiveEvent,
  type LivePoint,
} from "@/lib/live";
import type { AreaKey } from "@/lib/risk";

const BASE = "http://openapi.seoul.go.kr:8088";
// 근처 행사 기준점 = 위험 지수 칸들의 가운데(public/data/risk.geojson 범위의 중심)
const CENTER: Record<AreaKey, [number, number]> = { kondae: [37.54408, 127.07106], ttukseom: [37.52988, 127.06867] };
const NEAR_M = 2500;
const CITY_TTL = 5 * 60_000;
const EVENT_TTL = 6 * 3600_000;
const PAGE = 1000; // 문화행사 한 번에 최대 1000건
const MAX_PAGES = 6;

type RawPoint = { FCST_TIME: string; FCST_CONGEST_LVL: string; FCST_PPLTN_MIN: string; FCST_PPLTN_MAX: string };
type RawLive = {
  AREA_CONGEST_LVL: string;
  AREA_CONGEST_MSG: string;
  AREA_PPLTN_MIN: string;
  AREA_PPLTN_MAX: string;
  PPLTN_RATE_20: string;
  PPLTN_RATE_30: string;
  PPLTN_TIME: string;
  FCST_PPLTN?: RawPoint[];
};
type RawCulture = {
  CODENAME: string;
  TITLE: string;
  DATE: string;
  PLACE: string;
  STRTDATE: string;
  END_DATE: string;
  LAT: string;
  LOT: string;
  PRO_TIME?: string;
  HMPG_ADDR?: string;
  ORG_LINK?: string;
};

// ── 메모리 모아 두기(같은 키를 동시에 부르면 한 번만) ──
type Hit = { at: number; value: unknown };
const memo = new Map<string, Hit>();
const inflight = new Map<string, Promise<unknown>>();

async function cached<T>(key: string, ttl: number, load: () => Promise<T>): Promise<T> {
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.value as T;
  let p = inflight.get(key) as Promise<T> | undefined;
  if (!p) {
    p = load()
      .then((value) => {
        memo.set(key, { at: Date.now(), value });
        return value;
      })
      .finally(() => inflight.delete(key));
    inflight.set(key, p);
  }
  try {
    return await p;
  } catch (e) {
    if (hit) return hit.value as T; // 마지막으로 받은 값(기준 시각이 화면에 같이 보임)
    throw e;
  }
}

async function call(path: string) {
  const key = process.env.SEOUL_OPENDATA_KEY;
  if (!key) throw new Error("no_key");
  const r = await fetch(`${BASE}/${key}/json/${path}`, { signal: AbortSignal.timeout(8000), cache: "no-store" });
  if (!r.ok) throw new Error(`http_${r.status}`); // 오류 문구에 인증키가 들어가지 않게 주소는 빼고
  return r.json();
}

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 60);

/** 서울 기준 날짜 2026-11-29 */
const seoulDay = (t = Date.now()) => new Date(t + 9 * 3600_000).toISOString().slice(0, 10);
const shiftDay = (day: string, d: number) => new Date(Date.parse(`${day}T00:00:00Z`) + d * 86_400_000).toISOString().slice(0, 10);

function meters(lat1: number, lng1: number, lat2: number, lng2: number) {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLng = (lng2 - lng1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(a));
}

// ── 실시간 도시데이터: 지금 인파 + 12시간 예측 ──
async function cityArea(area: AreaKey): Promise<LiveArea> {
  const place = LIVE_PLACE[area];
  const j = await call(`citydata/1/5/${encodeURIComponent(place)}`);
  const c = j?.CITYDATA;
  const L: RawLive | undefined = c?.LIVE_PPLTN_STTS?.[0];
  if (!L?.PPLTN_TIME) throw new Error("no_data");
  const now: LivePoint = { at: L.PPLTN_TIME, level: congestOf(L.AREA_CONGEST_LVL), min: Number(L.AREA_PPLTN_MIN), max: Number(L.AREA_PPLTN_MAX) };
  const forecast: LivePoint[] = (L.FCST_PPLTN ?? []).map((f) => ({
    at: f.FCST_TIME,
    level: congestOf(f.FCST_CONGEST_LVL),
    min: Number(f.FCST_PPLTN_MIN),
    max: Number(f.FCST_PPLTN_MAX),
  }));
  return {
    area,
    place,
    code: String(c.AREA_CD ?? ""),
    now,
    msg: String(L.AREA_CONGEST_MSG ?? ""),
    young: Math.round(Number(L.PPLTN_RATE_20) + Number(L.PPLTN_RATE_30)),
    forecast,
    dispersal: dispersalOf(now, forecast),
  };
}

// ── 문화행사: 오늘 열리는 행사 ──
// 목록이 시작일 최신순이라(2026-11-29 확인) 앞에서부터 읽다가 시작일이 400일 넘게 지난 쪽에 닿으면 멈춘다.
async function cultureOn(day: string): Promise<RawCulture[]> {
  const oldest = shiftDay(day, -400);
  const out: RawCulture[] = [];
  for (let p = 0; p < MAX_PAGES; p++) {
    const j = await call(`culturalEventInfo/${p * PAGE + 1}/${(p + 1) * PAGE}/`);
    const rows: RawCulture[] = j?.culturalEventInfo?.row ?? [];
    for (const r of rows) if (r.STRTDATE?.slice(0, 10) <= day && day <= r.END_DATE?.slice(0, 10)) out.push(r);
    if (rows.length < PAGE || rows[rows.length - 1].STRTDATE.slice(0, 10) < oldest) break;
  }
  return out;
}

/** 밤 행사: 운영 시간 글에서 '18시 이후 시작' 또는 '21시 넘어 끝남'(자정 넘김 포함)이 보이면. 10:00~18:00 같은 낮 전시는 아님 */
function isNight(text: string) {
  const min = (h: string, m: string) => Number(h) * 60 + Number(m);
  let rest = text;
  for (const m of text.matchAll(/(\d{1,2})\s*:\s*(\d{2})\s*[~∼\-–]\s*(\d{1,2})\s*:\s*(\d{2})/g)) {
    const s = min(m[1], m[2]);
    const e = min(m[3], m[4]);
    if (s >= 18 * 60 || e >= 21 * 60 || e <= 3 * 60) return true;
    rest = rest.replace(m[0], " ");
  }
  // 범위가 아닌 시각(공연 시작 등)
  return [...rest.matchAll(/(\d{1,2})\s*:\s*(\d{2})/g)].some((m) => {
    const v = min(m[1], m[2]);
    return v >= 18 * 60 || v <= 3 * 60;
  });
}

function nearEvents(rows: RawCulture[], area: AreaKey, day: string): LiveEvent[] {
  const [la, lo] = CENTER[area];
  const out: LiveEvent[] = [];
  for (const r of rows) {
    let lat = Number(r.LAT);
    let lng = Number(r.LOT);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || !lat || !lng) continue;
    if (lat > lng) [lat, lng] = [lng, lat]; // 위경도가 뒤바뀐 행 대비(서울은 위도 37 < 경도 127)
    const d = meters(la, lo, lat, lng);
    if (d > NEAR_M) continue;
    const time = (r.PRO_TIME ?? "").replace(/\s+/g, " ").trim();
    out.push({
      title: r.TITLE.trim(),
      place: r.PLACE.trim(),
      kind: r.CODENAME,
      period: r.DATE,
      time,
      dist: Math.round(d),
      night: isNight(time),
      endsToday: r.END_DATE.slice(0, 10) === day,
      url: r.HMPG_ADDR || r.ORG_LINK || null,
    });
  }
  // 밤 행사 → 가까운 순
  return out.sort((a, b) => Number(b.night) - Number(a.night) || a.dist - b.dist).slice(0, 6);
}

/** 인파 보너스용 지금 혼잡도 — 수거함 인증이 서울 API 때문에 늦어지지 않게 최대 2.5초만 기다리고, 늦거나 옛 값이면 배수 1 */
export async function crowdNow(area: AreaKey | null): Promise<Crowd> {
  const none: Crowd = { place: null, level: null, mult: 1, at: null };
  if (!area) return none;
  try {
    const live = await Promise.race([
      cached(`city:${area}`, CITY_TTL, () => cityArea(area)),
      new Promise<null>((r) => setTimeout(() => r(null), 2500)),
    ]);
    if (!live) return none;
    const fresh = Date.now() - seoulTime(live.now.at) <= CROWD_MAX_AGE_MS;
    return { place: live.place, level: live.now.level, mult: fresh ? CROWD_MULT[live.now.level] : 1, at: live.now.at };
  } catch {
    return none;
  }
}

export async function getLive(): Promise<LiveData> {
  const areas: LiveData["areas"] = {};
  const events: LiveData["events"] = {};
  const errors: string[] = [];
  const keys = Object.keys(LIVE_PLACE) as AreaKey[];
  const day = seoulDay();
  const [cities, culture] = await Promise.all([
    Promise.allSettled(keys.map((a) => cached(`city:${a}`, CITY_TTL, () => cityArea(a)))),
    cached(`culture:${day}`, EVENT_TTL, () => cultureOn(day)).catch((e) => {
      errors.push(`culture: ${errText(e)}`);
      return null;
    }),
  ]);
  cities.forEach((r, i) => {
    if (r.status === "fulfilled") areas[keys[i]] = r.value;
    else errors.push(`city ${keys[i]}: ${errText(r.reason)}`);
  });
  if (culture) for (const a of keys) events[a] = nearEvents(culture, a, day);
  return { ok: Object.keys(areas).length > 0, fetchedAt: Date.now(), day, areas, events, errors };
}
