"use client";
// 구청 대시보드 지도 — 위험 지수와 같은 실제 칸(한 변 40m 육각) 위에: 금·토 22시 위험(코랄 농도) · 이 기간 치운 칸(라임 + 빗금 — 적록 색약도 구분)
// · 청결기동대 동선(번호 + 점선) · 임시 휴지통 후보(점선 고리) · 가로휴지통(네모, 주소 근사) · 밤에 여는 화장실(흰 점).
// 바탕 지도 없이 칸만 그려서 가볍고 인쇄·오프라인에서도 그대로 보인다(클린 파트너 리포트 HexMap 과 같은 방식).
import { useMemo } from "react";
import { GU_HOUR, type BinCand, type RouteStop } from "@/lib/gu";
import { riskAt, type RiskFeature } from "@/lib/risk";
import { NIGHT_OPEN, cellCenter, type ToiletFeature } from "@/lib/toilets";

const PAD = 14;
const EMPTY = "#E3E6DC";
// 위험: 코랄 한 가지 색의 밝음 → 짙음(0 → 0.3 → 0.6 → 1)
const STOPS: [number, [number, number, number]][] = [
  [0, [227, 230, 220]],
  [0.3, [242, 185, 165]],
  [0.6, [226, 117, 79]],
  [1, [201, 60, 27]],
];
export function riskFill(t: number) {
  if (t <= 0.02) return EMPTY;
  for (let i = 1; i < STOPS.length; i++) {
    const [b, cb] = STOPS[i];
    const [a, ca] = STOPS[i - 1];
    if (t <= b) {
      const k = (t - a) / (b - a);
      const c = ca.map((v, j) => Math.round(v + (cb[j] - v) * k));
      return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
    }
  }
  return "rgb(201, 60, 27)";
}
export const CLEAN = "#B5DC2A";

type Props = {
  cells: RiskFeature[];
  counts: Map<string, number>;
  route: RouteStop[];
  binCands: BinCand[];
  toilets: ToiletFeature[];
  bins: { id: string; lng: number; lat: number }[];
};

export default function GuMap({ cells, counts, route, binCands, toilets, bins }: Props) {
  const shape = useMemo(() => {
    if (!cells.length) return null;
    let minX = 180, minY = 90, maxX = -180, maxY = -90;
    for (const f of cells)
      for (const [x, y] of f.geometry.coordinates[0]) {
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
      }
    const kx = Math.cos((((minY + maxY) / 2) * Math.PI) / 180);
    const s = 1000 / Math.max((maxX - minX) * kx, maxY - minY);
    const P = (x: number, y: number) => [(x - minX) * kx * s, (maxY - y) * s] as [number, number];
    const inside = (x: number, y: number) => x >= minX && x <= maxX && y >= minY && y <= maxY;
    const polys = cells.map((f) => {
      const pts = f.geometry.coordinates[0].map(([x, y]) => P(x, y));
      const [cx, cy] = P(...cellCenter(f));
      return { f, d: `M${pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join("L")}Z`, cx, cy };
    });
    return { w: (maxX - minX) * kx * s, h: (maxY - minY) * s, P, inside, polys, r: 40 * s * 0.0000090 }; // 한 변 40m ≈ 화면 단위
  }, [cells]);

  if (!shape) return <div className="aspect-[4/3] w-full animate-pulse rounded-[12px] bg-white/60" data-testid="gu-map" data-ready="0" />;
  const W = shape.w + PAD * 2;
  const H = shape.h + PAD * 2;
  const byId = new Map(shape.polys.map((p) => [p.f.properties.id, p]));
  const routePts = route.map((s) => byId.get(s.cell.properties.id)).filter((p): p is NonNullable<typeof p> => !!p);
  const ring = Math.max(14, shape.r * 1.6);
  const pct = (p: { left: number; top: number }) => ({ left: `${((p.left + PAD) / W) * 100}%`, top: `${((p.top + PAD) / H) * 100}%` });

  return (
    <div className="relative w-full" style={{ aspectRatio: `${W} / ${H}` }} data-testid="gu-map" data-ready="1" data-route={route.length} data-bins={binCands.length}>
      <svg viewBox={`${-PAD} ${-PAD} ${W} ${H}`} className="absolute inset-0 h-full w-full" role="img" aria-label="구역별 위험도·수거·청결기동대 동선 지도">
        <defs>
          <pattern id="gu-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="7" height="7" fill={CLEAN} />
            <line x1="0" y1="0" x2="0" y2="7" stroke="#45700A" strokeWidth="2" />
          </pattern>
        </defs>
        {shape.polys.map(({ f, d }) => {
          const n = counts.get(f.properties.id) ?? 0;
          const risk = riskAt(f, GU_HOUR);
          return (
            <path key={f.properties.id} d={d} fill={n ? "url(#gu-hatch)" : riskFill(risk)} stroke={n ? "#45700A" : "#F2F3EE"} strokeWidth={n ? 2 : 1.4} data-cell={f.properties.id}>
              <title>{`${f.properties.road ?? f.properties.id} · 위험도 ${Math.round(risk * 100)}점 · 이 기간 수거 ${n}개`}</title>
            </path>
          );
        })}
        {/* 청결기동대 동선: 점선 */}
        {routePts.length > 1 && (
          <polyline
            points={routePts.map((p) => `${p.cx.toFixed(1)},${p.cy.toFixed(1)}`).join(" ")}
            fill="none"
            stroke="#141A26"
            strokeWidth="3"
            strokeDasharray="9 7"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.85"
          />
        )}
        {/* 임시 휴지통 후보: 점선 고리 */}
        {binCands.map((b) => {
          const p = byId.get(b.cell.properties.id);
          return p ? (
            <circle key={b.cell.properties.id} cx={p.cx} cy={p.cy} r={ring} fill="none" stroke="#45700A" strokeWidth="3.5" strokeDasharray="6 5" data-testid="gu-map-bin-cand">
              <title>{`임시 휴지통 둘 곳 · ${b.cell.properties.road ?? ""} · 가장 가까운 휴지통 ${b.binM}m`}</title>
            </circle>
          ) : null;
        })}
        {/* 가로휴지통(주소 근사) */}
        {bins
          .filter((b) => shape.inside(b.lng, b.lat))
          .map((b) => {
            const [x, y] = shape.P(b.lng, b.lat);
            return (
              <rect key={b.id} x={x - 7} y={y - 7} width="14" height="14" rx="2" fill="#141A26" stroke="#fff" strokeWidth="2.5">
                <title>가로휴지통(주소 근사)</title>
              </rect>
            );
          })}
        {/* 밤에 여는 화장실 */}
        {toilets
          .filter((t) => NIGHT_OPEN.has(t.properties.open) && shape.inside(...t.geometry.coordinates))
          .map((t) => {
            const [x, y] = shape.P(...t.geometry.coordinates);
            return (
              <circle key={t.properties.id} cx={x} cy={y} r="7" fill="#fff" stroke="#141A26" strokeWidth="2.5">
                <title>{`${t.properties.name} · 밤에도 염`}</title>
              </circle>
            );
          })}
      </svg>
      {/* 동선 순서 번호(칸 위) */}
      {routePts.map((p, i) => (
        <span
          key={p.f.properties.id}
          className={`font-num absolute grid h-[18px] w-[18px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-white text-[10.5px] text-white shadow-[0_2px_6px_rgba(15,21,34,0.35)] sm:h-[22px] sm:w-[22px] sm:text-[12px] ${
            i === 0 ? "bg-coral-d" : "bg-ink"
          }`}
          style={{ ...pct({ left: p.cx, top: p.cy }), zIndex: 20 - i }}
          title={`${i + 1}번 · ${p.f.properties.road ?? p.f.properties.id}`}
          data-testid="gu-map-stop"
        >
          {i + 1}
        </span>
      ))}
    </div>
  );
}

/** 지도 범례(색만으로 구분하지 않게 모양·무늬·글자를 같이) — 지도에 그린 것만 */
type LegendHas = { clean: boolean; route: boolean; cands: boolean; bins: boolean; toilets: boolean };
export function GuLegend({ has }: { has: LegendHas }) {
  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-muted" data-testid="gu-legend">
      <span className="flex items-center gap-1.5">
        위험 낮음
        <span className="h-2.5 w-16 rounded" style={{ background: `linear-gradient(90deg, ${riskFill(0.05)}, ${riskFill(0.3)}, ${riskFill(0.6)}, ${riskFill(1)})` }} />
        높음(금·토 {GU_HOUR}시)
      </span>
      {has.clean && (
      <span className="flex items-center gap-1.5">
        <svg width="16" height="14" aria-hidden>
          <defs>
            <pattern id="gu-hatch-lg" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="5" height="5" fill={CLEAN} />
              <line x1="0" y1="0" x2="0" y2="5" stroke="#45700A" strokeWidth="1.6" />
            </pattern>
          </defs>
          <rect x="1" y="1" width="14" height="12" rx="2" fill="url(#gu-hatch-lg)" stroke="#45700A" />
        </svg>
        이 기간 치운 구역
      </span>
      )}
      {has.route && (
      <span className="flex items-center gap-1.5">
        <span className="font-num grid h-4 w-4 place-items-center rounded-full bg-coral-d text-[10px] text-white">1</span>
        <svg width="22" height="6" aria-hidden>
          <line x1="1" y1="3" x2="21" y2="3" stroke="#141A26" strokeWidth="2" strokeDasharray="5 3" />
        </svg>
        청결기동대 동선
      </span>
      )}
      {has.cands && (
      <span className="flex items-center gap-1.5">
        <svg width="14" height="14" aria-hidden>
          <circle cx="7" cy="7" r="5.5" fill="none" stroke="#45700A" strokeWidth="2" strokeDasharray="3 2" />
        </svg>
        임시 휴지통 둘 곳
      </span>
      )}
      {has.bins && (
      <span className="flex items-center gap-1.5">
        <span className="h-3 w-3 rounded-[2px] border-2 border-white bg-ink outline outline-1 outline-line" />
        가로휴지통(주소 근사)
      </span>
      )}
      {has.toilets && (
      <span className="flex items-center gap-1.5">
        <span className="h-3 w-3 rounded-full border-2 border-ink bg-white" />
        밤에 여는 화장실
      </span>
      )}
    </div>
  );
}
