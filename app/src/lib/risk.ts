// 위험 지수 데이터(pipeline/build_risk.py → public/data/risk.geojson) 공통 정의

export type AreaKey = "kondae" | "ttukseom";

export type RiskProps = {
  id: string;
  area: AreaKey;
  road: string | null;
  alley: boolean;
  n: number;
  night: number;
  cvs: number;
  b: number;
  [hourKey: `r${number}`]: number;
};

export type RiskFeature = {
  type: "Feature";
  properties: RiskProps;
  geometry: { type: "Polygon"; coordinates: number[][][] };
};

export type RiskCollection = { type: "FeatureCollection"; features: RiskFeature[] };

export const AREAS: Record<AreaKey, { label: string; short: string }> = {
  kondae: { label: "건대맛의거리", short: "건대" },
  ttukseom: { label: "뚝섬한강공원", short: "뚝섬" },
};

/** 슬라이더 순서: 낮 12시 → 다음 날 11시 (밤 21~02시가 가운데에 이어지게) */
export const HOUR_ORDER = Array.from({ length: 24 }, (_, i) => (12 + i) % 24);
export const NIGHT_HOURS = new Set([21, 22, 23, 0, 1, 2]);
export const DEFAULT_HOUR = 22;

/** 위험 색: 낮음 ink3 → 중간 coral-d → 높음 coral (docs/07 1장). 덱 5장 지도처럼 중간 구간도 주황빛이 돌게 밝힘 */
export function riskColor(hour: number) {
  return [
    "interpolate",
    ["linear"],
    ["get", `r${hour}`],
    0, "#26324A",
    0.08, "#3E3346",
    0.2, "#7A3428",
    0.38, "#C93C1B",
    0.62, "#FF6B45",
    1, "#FF8A66",
  ] as unknown as string;
}

export function riskOpacity(hour: number) {
  return ["interpolate", ["linear"], ["get", `r${hour}`], 0, 0.62, 0.3, 0.88, 1, 0.96] as unknown as number;
}

export function riskAt(f: RiskFeature, hour: number) {
  return f.properties[`r${hour}`] ?? 0;
}

export function bboxOf(features: RiskFeature[]): [[number, number], [number, number]] {
  let minX = 180, minY = 90, maxX = -180, maxY = -90;
  for (const f of features) {
    for (const [x, y] of f.geometry.coordinates[0]) {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  return [[minX, minY], [maxX, maxY]];
}

export function hh(hour: number) {
  return `${String(hour).padStart(2, "0")}:00`;
}
