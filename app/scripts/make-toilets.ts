// 공중화장실 파일 만들기: pnpm toilets
// 서울시 공중화장실 위치정보(OA-22586, Open API mgisToiletPoi) 전체를 받아 위험 지수 구역(건대맛의거리·뚝섬) 칸 범위 + 400m 안만 골라
// public/data/toilets.geojson 으로 쓴다. 원본 전체는 ../data/raw/toilets_YYYYMMDD.json(git 제외)에 남긴다. 인증키는 루트 .env.local 의 SEOUL_OPENDATA_KEY.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import type { AreaKey, RiskCollection } from "../src/lib/risk";
import { riskAt } from "../src/lib/risk";
import { NIGHT_OPEN, TOILET_SOURCE, classifyHours, washGaps, type ToiletCollection, type ToiletFeature } from "../src/lib/toilets";

const APP = process.cwd();
loadEnvConfig(path.resolve(APP, ".."), false, { info: () => {}, error: console.error });
const KEY = process.env.SEOUL_OPENDATA_KEY;
if (!KEY) throw new Error("SEOUL_OPENDATA_KEY 가 없어요(루트 .env.local)");

type Raw = {
  OBJECTID: number;
  ADDR_NEW: string;
  ADDR_OLD: string;
  COORD_X: number | string;
  COORD_Y: number | string;
  CONTS_NAME: string;
  VALUE_01: string; // 유형(공공개방|민간개방)
  VALUE_02: string; // 개방시간
};

async function fetchAll() {
  const rows: Raw[] = [];
  for (let start = 1; ; start += 1000) {
    const r = await fetch(`http://openapi.seoul.go.kr:8088/${KEY}/json/mgisToiletPoi/${start}/${start + 999}/`);
    if (!r.ok) throw new Error(`http_${r.status}`);
    const j = (await r.json()) as { mgisToiletPoi?: { list_total_count: number; row: Raw[] } };
    const page = j.mgisToiletPoi?.row ?? [];
    rows.push(...page);
    if (page.length < 1000) break;
  }
  return rows;
}

const MARGIN = { lat: 0.0036, lng: 0.0045 }; // 약 400m

async function main() {
  const risk = JSON.parse(readFileSync(path.join(APP, "public/data/risk.geojson"), "utf8")) as RiskCollection;
  const areas = ["kondae", "ttukseom"] as AreaKey[];
  const box = Object.fromEntries(
    areas.map((a) => {
      const pts = risk.features.filter((f) => f.properties.area === a).flatMap((f) => f.geometry.coordinates[0]);
      const xs = pts.map((p) => p[0]);
      const ys = pts.map((p) => p[1]);
      return [a, { x0: Math.min(...xs) - MARGIN.lng, x1: Math.max(...xs) + MARGIN.lng, y0: Math.min(...ys) - MARGIN.lat, y1: Math.max(...ys) + MARGIN.lat }];
    }),
  ) as Record<AreaKey, { x0: number; x1: number; y0: number; y1: number }>;

  const rows = await fetchAll();
  const day = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
  const rawDir = path.resolve(APP, "../data/raw");
  mkdirSync(rawDir, { recursive: true });
  writeFileSync(path.join(rawDir, `toilets_${day.replaceAll("-", "")}.json`), JSON.stringify(rows));

  const seen = new Set<string>();
  const features: ToiletFeature[] = [];
  for (const r of rows) {
    const x = Number(r.COORD_X);
    const y = Number(r.COORD_Y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const area = areas.find((a) => x >= box[a].x0 && x <= box[a].x1 && y >= box[a].y0 && y <= box[a].y1);
    if (!area) continue;
    const name = (r.CONTS_NAME ?? "").trim() || "공중화장실";
    const key = `${name}|${x.toFixed(5)}|${y.toFixed(5)}`; // 같은 곳이 두 줄로 있는 경우(예: 주유소)
    if (seen.has(key)) continue;
    seen.add(key);
    const { open, until, hours } = classifyHours(r.VALUE_02 ?? "", name);
    const t = r.VALUE_01 ?? "";
    features.push({
      type: "Feature",
      properties: {
        id: `W${Math.round(Number(r.OBJECTID))}`,
        name,
        area,
        kind: t.includes("공공") ? "공공" : t.includes("민간") ? "민간" : "",
        open,
        until,
        hours,
        addr: (r.ADDR_NEW ?? "").trim() || (r.ADDR_OLD ?? "").trim(),
      },
      geometry: { type: "Point", coordinates: [Number(x.toFixed(6)), Number(y.toFixed(6))] },
    });
  }
  const out: ToiletCollection = {
    type: "FeatureCollection",
    meta: { source: TOILET_SOURCE, fetched: day, total: rows.length, kept: features.length },
    features,
  };
  writeFileSync(path.join(APP, "public/data/toilets.geojson"), JSON.stringify(out));

  // 요약(docs/11 에 옮겨 적는 숫자)
  console.log(`서울 전체 ${rows.length}곳 → 구역 근처 ${features.length}곳 (${day})`);
  for (const a of areas) {
    const fs = features.filter((f) => f.properties.area === a);
    const by: Record<string, number> = {};
    for (const f of fs) by[f.properties.open] = (by[f.properties.open] ?? 0) + 1;
    const night = fs.filter((f) => NIGHT_OPEN.has(f.properties.open)).length;
    const cells = risk.features.filter((f) => f.properties.area === a);
    for (const h of [22, 1]) {
      const high = cells.filter((c) => riskAt(c, h) >= 0.6);
      const gaps = washGaps(high, fs);
      console.log(
        `  ${a} ${h}시: 위험 칸 ${high.length} 중 화장실 공백 ${gaps.length}` +
          (gaps.length ? ` (${[...new Set(gaps.map((g) => g.cell.properties.road ?? "?"))].join(", ")})` : ""),
      );
    }
    const allGaps = washGaps(cells, fs);
    console.log(`  ${a}: 화장실 ${fs.length}곳(밤에 염 ${night}) ${JSON.stringify(by)} · 전체 칸 ${cells.length} 중 공백 ${allGaps.length}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
