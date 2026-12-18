"use client";
// 클린 파트너 리포트 '어디서 회수됐나' — 위험 지수와 같은 실제 칸(건대 일대 음식점 인허가 데이터로 만든 한 변 40m 육각 칸) 위에
// 이 브랜드 회수량을 연두 농도로 칠한다. 바탕 지도 없이 칸만 그려서 가볍고, 인쇄·오프라인에서도 그대로 보인다(덱 21장 시안).
import { useEffect, useMemo, useState } from "react";
import type { ReportCell } from "@/lib/report";
import type { RiskCollection } from "@/lib/risk";

let cache: Promise<RiskCollection> | null = null;
const loadCells = () => (cache ??= fetch("/data/risk.geojson").then((r) => r.json() as Promise<RiskCollection>));

const PAD = 10;
const EMPTY = "#DDE2D6";
const LIGHT = [197, 222, 126]; // 적게
const DARK = [69, 112, 10]; // 많이(lime-d)
function shade(t: number) {
  const c = LIGHT.map((a, i) => Math.round(a + (DARK[i] - a) * t));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

export default function HexMap({ cells, area }: { cells: ReportCell[]; area: string }) {
  const [data, setData] = useState<RiskCollection | null>(null);
  useEffect(() => {
    let ok = true;
    loadCells()
      .then((d) => ok && setData(d))
      .catch(() => {});
    return () => {
      ok = false;
    };
  }, []);

  // 경도·위도 → 화면 좌표(위도에 맞춰 가로를 줄인 평면, 긴 변 1000)
  const shape = useMemo(() => {
    const fs = data?.features.filter((f) => f.properties.area === area) ?? [];
    if (!fs.length) return null;
    let minX = 180, minY = 90, maxX = -180, maxY = -90;
    for (const f of fs)
      for (const [x, y] of f.geometry.coordinates[0]) {
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
      }
    const kx = Math.cos((((minY + maxY) / 2) * Math.PI) / 180);
    const s = 1000 / Math.max((maxX - minX) * kx, maxY - minY);
    const w = (maxX - minX) * kx * s;
    const h = (maxY - minY) * s;
    const polys = fs.map((f) => {
      const pts = f.geometry.coordinates[0].map(([x, y]) => [(x - minX) * kx * s, (maxY - y) * s]);
      const ring = pts.slice(0, -1);
      const cx = ring.reduce((a, p) => a + p[0], 0) / ring.length;
      const cy = ring.reduce((a, p) => a + p[1], 0) / ring.length;
      return { id: f.properties.id, d: `M${pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join("L")}Z`, cx, cy };
    });
    return { w, h, polys };
  }, [data, area]);

  const count = new Map(cells.map((c) => [c.id, c.count]));
  const max = Math.max(1, ...cells.map((c) => c.count));
  const tags = cells.filter((c) => c.area === area).slice(0, 3);

  if (!shape) return <div className="h-full min-h-[200px] animate-pulse rounded-[10px] bg-paper" data-testid="report-map" data-ready="0" />;
  const W = shape.w + PAD * 2;
  const H = shape.h + PAD * 2;
  const at = (id: string) => shape.polys.find((p) => p.id === id);

  return (
    <div className="relative w-full" style={{ aspectRatio: `${W} / ${H}` }} data-testid="report-map" data-ready="1" data-lit={tags.length}>
      <svg viewBox={`${-PAD} ${-PAD} ${W} ${H}`} className="absolute inset-0 h-full w-full" role="img" aria-label="구역별 회수량 지도">
        {shape.polys.map((p) => {
          const n = count.get(p.id) ?? 0;
          return (
            <path
              key={p.id}
              d={p.d}
              fill={n ? shade(Math.sqrt(n / max)) : EMPTY}
              stroke="#F2F3EE"
              strokeWidth={n ? 2.4 : 1.6}
              data-cell={n ? p.id : undefined}
            >
              {n > 0 && <title>{`${cells.find((c) => c.id === p.id)?.road ?? p.id} · ${n}개`}</title>}
            </path>
          );
        })}
      </svg>
      {/* 많이 회수된 칸 1~3위 번호를 칸 바로 위에(골목 이름은 아래 목록 — 붙은 칸끼리 이름표가 겹치지 않게) */}
      {tags.map((c, i) => {
        const p = at(c.id);
        if (!p) return null;
        return (
          <span
            key={c.id}
            className="font-num absolute grid h-[22px] w-[22px] -translate-x-1/2 -translate-y-[135%] place-items-center rounded-full border-2 border-lime bg-ink text-[12px] text-lime shadow-[0_3px_8px_rgba(15,21,34,0.35)]"
            style={{ left: `${((p.cx + PAD) / W) * 100}%`, top: `${((p.cy + PAD) / H) * 100}%`, zIndex: 3 - i }}
            title={`${c.road ?? c.id} ${c.count}개`}
            data-testid="report-map-tag"
          >
            {i + 1}
          </span>
        );
      })}
    </div>
  );
}
