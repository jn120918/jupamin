"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { AttributionControl, Map as MLMap, setWorkerUrl, type GeoJSONSource } from "maplibre-gl";
import { useEffect, useRef } from "react";
import { bboxOf, riskColor, riskOpacity, type AreaKey, type RiskCollection } from "@/lib/risk";

// 지도 계산용 worker(scripts/copy-maplibre-worker.mjs 가 빌드 때 복사)
setWorkerUrl("/vendor/maplibre-gl-worker.mjs");

// 바탕 지도: OpenFreeMap 어두운 스타일(키 불필요, OpenStreetMap 데이터)
const STYLE_URL = "https://tiles.openfreemap.org/styles/dark";

type Props = {
  data: RiskCollection;
  area: AreaKey;
  hour: number;
  focusId: string | null;
  padding: { top: number; bottom: number; left: number; right: number };
  onSelect: (id: string) => void;
  onReady: () => void;
  /** 치운 칸(연두로 켜짐) — 참여자 반딧불 맵 */
  litIds?: string[];
  /** 방금 켜진 칸: 빛이 번지며 그 칸으로 이동 */
  pulseId?: string | null;
};

const litFilter = (ids: string[]) => ["in", ["get", "id"], ["literal", ids]] as never;

export default function RiskMap({ data, area, hour, focusId, padding, onSelect, onReady, litIds = [], pulseId = null }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MLMap | null>(null);
  const loaded = useRef(false);
  const latest = useRef({ area, hour, focusId, padding, onSelect, onReady, litIds, pulseId });
  // 지도 이벤트 안에서 쓸 최신 값(렌더가 끝난 뒤 맞춤)
  useEffect(() => {
    latest.current = { area, hour, focusId, padding, onSelect, onReady, litIds, pulseId };
  });

  // 지도 만들기(한 번)
  useEffect(() => {
    if (!box.current || map.current) return;
    const areaFeatures = data.features.filter((f) => f.properties.area === latest.current.area);
    const m = new MLMap({
      container: box.current,
      style: STYLE_URL,
      bounds: bboxOf(areaFeatures),
      fitBoundsOptions: { padding: latest.current.padding },
      attributionControl: false,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
    });
    m.addControl(
      new AttributionControl({ compact: true, customAttribution: "위험 지수: 서울 열린데이터광장 · 줍파민" }),
      "bottom-right",
    );
    m.touchZoomRotate.disableRotation();
    // 바탕 스타일이 부르는 무늬 이미지가 없을 때 빈 이미지로 채움(콘솔 경고 방지)
    m.on("styleimagemissing", (e) => {
      if (!m.hasImage(e.id)) m.addImage(e.id, { width: 1, height: 1, data: new Uint8Array(4) });
    });
    map.current = m;
    // 테스트·디버그용(그려진 칸 수 확인)
    (window as unknown as { __jupaminMap?: MLMap }).__jupaminMap = m;

    m.on("load", () => {
      const h = latest.current.hour;
      m.addSource("risk", { type: "geojson", data: data as never });
      m.addLayer({
        id: "risk-fill",
        type: "fill",
        source: "risk",
        paint: { "fill-color": riskColor(h), "fill-opacity": riskOpacity(h) },
      });
      m.addLayer({
        id: "risk-line",
        type: "line",
        source: "risk",
        paint: { "line-color": "#0F1522", "line-width": 1.2 },
      });
      // 치운 칸: 연두 채움 + 빛 번짐(docs/07 1장 '치운 칸')
      m.addLayer({
        id: "lit-glow",
        type: "line",
        source: "risk",
        filter: litFilter(latest.current.litIds),
        paint: { "line-color": "#D2F54A", "line-width": 7, "line-blur": 5, "line-opacity": 0.55 },
      });
      m.addLayer({
        id: "lit-fill",
        type: "fill",
        source: "risk",
        filter: litFilter(latest.current.litIds),
        paint: { "fill-color": "#D2F54A", "fill-opacity": 0.92 },
      });
      m.addLayer({
        id: "pulse",
        type: "line",
        source: "risk",
        filter: ["==", ["get", "id"], latest.current.pulseId ?? ""],
        paint: { "line-color": "#D2F54A", "line-width": 4, "line-blur": 2 },
      });
      m.addLayer({
        id: "risk-focus",
        type: "line",
        source: "risk",
        filter: ["==", ["get", "id"], latest.current.focusId ?? ""],
        paint: { "line-color": "#D2F54A", "line-width": 3.5 },
      });
      m.on("click", "risk-fill", (e) => {
        const id = e.features?.[0]?.properties?.id;
        if (typeof id === "string") latest.current.onSelect(id);
      });
      // 출처 상자는 접힌 (i) 버튼으로 시작(아래 패널에 출처 문구가 늘 보임)
      box.current?.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show");
      loaded.current = true;
      latest.current.onReady();
      if (latest.current.pulseId) startPulse(latest.current.pulseId);
    });

    // 방금 켜진 칸: 그 칸으로 이동하고 테두리 빛이 3번 번진다(움직임 줄이기 설정이면 이동만)
    function startPulse(id: string) {
      const f = data.features.find((x) => x.properties.id === id);
      if (f) {
        const ring = f.geometry.coordinates[0];
        const c = ring.slice(0, -1).reduce((a, [x, y]) => [a[0] + x / (ring.length - 1), a[1] + y / (ring.length - 1)], [0, 0]);
        m.easeTo({ center: c as [number, number], zoom: Math.max(m.getZoom(), 16.2), duration: 900 });
      }
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const t0 = performance.now();
      const tick = (t: number) => {
        if (!map.current) return;
        const k = (t - t0) / 600;
        if (k > 3) {
          m.setPaintProperty("pulse", "line-width", 4);
          return;
        }
        m.setPaintProperty("pulse", "line-width", 4 + 14 * Math.abs(Math.sin(k * Math.PI)));
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }

    return () => {
      m.remove();
      map.current = null;
      loaded.current = false;
    };
    // data 는 한 번만 읽는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 시간대 바뀌면 색만 바꿈
  useEffect(() => {
    const m = map.current;
    if (!m || !loaded.current) return;
    m.setPaintProperty("risk-fill", "fill-color", riskColor(hour));
    m.setPaintProperty("risk-fill", "fill-opacity", riskOpacity(hour));
  }, [hour]);

  // 강조 칸
  useEffect(() => {
    const m = map.current;
    if (!m || !loaded.current) return;
    m.setFilter("risk-focus", ["==", ["get", "id"], focusId ?? ""]);
  }, [focusId]);

  // 치운 칸 목록이 바뀌면 다시 그림
  useEffect(() => {
    const m = map.current;
    if (!m || !loaded.current) return;
    m.setFilter("lit-fill", litFilter(litIds));
    m.setFilter("lit-glow", litFilter(litIds));
    m.setFilter("pulse", ["==", ["get", "id"], pulseId ?? ""]);
  }, [litIds, pulseId]);

  // 구역 바꾸면 그 구역으로 이동
  useEffect(() => {
    const m = map.current;
    if (!m || !loaded.current) return;
    const fs = data.features.filter((f) => f.properties.area === area);
    m.fitBounds(bboxOf(fs), { padding: latest.current.padding, duration: 900 });
  }, [area, data]);

  // 소스 데이터가 바뀌는 경우(나중 단계: 치운 칸 반영)
  useEffect(() => {
    const m = map.current;
    if (!m || !loaded.current) return;
    (m.getSource("risk") as GeoJSONSource | undefined)?.setData(data as never);
  }, [data]);

  // MapLibre 가 지도 칸에 position:relative 를 붙이므로, 크기는 바깥 칸이 잡는다
  return (
    <div className="absolute inset-0">
      <div ref={box} className="h-full w-full" data-testid="risk-map" />
    </div>
  );
}
