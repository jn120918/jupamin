"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { AttributionControl, Map as MLMap, Marker, Popup, setWorkerUrl, type GeoJSONSource } from "maplibre-gl";
import { useEffect, useRef } from "react";
import { bboxOf, riskColor, riskOpacity, type AreaKey, type RiskCollection, type RiskFeature } from "@/lib/risk";
import { NIGHT_OPEN, OPEN_LABEL, type ToiletCollection, type ToiletProps } from "@/lib/toilets";

// 지도 계산용 worker(scripts/copy-maplibre-worker.mjs 가 빌드 때 복사)
setWorkerUrl("/vendor/maplibre-gl-worker.mjs");

// 바탕 지도: OpenFreeMap 어두운 스타일(키 불필요, OpenStreetMap 데이터)
const STYLE_URL = "https://tiles.openfreemap.org/styles/dark";

// 차지 이름표와 칸 가운데 사이 틈(px) — 이름표는 칸 위(겹치면 아래·옆)에 놓는다
const LABEL_GAP = 14;

// lucide 'flag' 아이콘(차지 이름표)
const FLAG_SVG =
  '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.333 2q2 0 3.067-.8A1 1 0 0 1 20 4v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a6 6 0 0 0-4 1.528"/></svg>';

type Props = {
  data: RiskCollection;
  area: AreaKey;
  hour: number;
  focusId: string | null;
  padding: { top: number; bottom: number; left: number; right: number };
  onSelect: (id: string) => void;
  onReady: () => void;
  /** 치운 칸(연두로 켜짐) */
  litIds?: string[];
  /** 방금 켜진 칸: 빛이 번짐(pulseKey 가 바뀔 때마다 다시) */
  pulseId?: string | null;
  pulseKey?: number;
  /** 빛 번질 때 그 칸으로 지도 이동(참여자 맵) — 전광판은 끔 */
  pulseMove?: boolean;
  /** 레이드 목표 칸(코랄) */
  targetIds?: string[];
  /** 칸 위 이름표(칸 id → 글) — 전광판 '○○ 차지' */
  labels?: Record<string, string>;
  /** 위험 칸을 흐리게(전광판에서 목표 칸이 돋보이게) */
  dimRisk?: boolean;
  /** 손으로 움직이기(전광판은 끔) */
  interactive?: boolean;
  /** 이 칸들이 꽉 차게 보이도록 맞춤(전광판: 레이드 목표 칸) — 없으면 구역 전체 */
  fitIds?: string[];
  /** 공중화장실 점(흰 점 = 밤에 염, 회색 = 밤엔 닫음) — 누르면 이름·개방 시간 */
  toilets?: ToiletCollection | null;
  /** padding 이 바뀌면 다시 맞춤(참여자 맵: 위 카드·아래 순위의 실제 높이를 재서 넘김). 손으로 움직였거나 켜진 칸으로 옮겨 갔으면 그대로 둠 */
  refitOnPadding?: boolean;
  /** 오른쪽 아래 출처(ⓘ) 단추를 바닥에서 이만큼 올림(아래 카드에 가리지 않게) */
  ctrlBottom?: number;
  /** 이 칸이 정해지면(바뀔 때마다) 위 여백이나 아래 revealBottom(px) 카드에 가리지 않게 지도를 위아래로만 옮김(참여자 맵: 누른 칸 아래 골목 줄) */
  revealId?: string | null;
  revealBottom?: number;
};

const EMPTY = { type: "FeatureCollection", features: [] } as never;
const NIGHT_LIST = [...NIGHT_OPEN];

const inFilter = (ids: string[]) => ["in", ["get", "id"], ["literal", ids]] as never;

export function centroidOf(f: RiskFeature): [number, number] {
  const ring = f.geometry.coordinates[0].slice(0, -1);
  const c = ring.reduce((a, [x, y]) => [a[0] + x, a[1] + y], [0, 0]);
  return [c[0] / ring.length, c[1] / ring.length];
}

export default function RiskMap({
  data,
  area,
  hour,
  focusId,
  padding,
  onSelect,
  onReady,
  litIds = [],
  pulseId = null,
  pulseKey = 0,
  pulseMove = true,
  targetIds = [],
  labels,
  dimRisk = false,
  interactive = true,
  fitIds = [],
  toilets = null,
  refitOnPadding = false,
  ctrlBottom,
  revealId = null,
  revealBottom = 0,
}: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MLMap | null>(null);
  const loaded = useRef(false);
  const markers = useRef(new Map<string, Marker>());
  const moved = useRef(false); // 손으로 움직였거나 켜진 칸으로 옮겨 감 → padding 이 바뀌어도 다시 맞추지 않음
  const latest = useRef({ area, hour, focusId, padding, onSelect, onReady, litIds, pulseId, pulseMove, targetIds, labels, dimRisk, fitIds, revealBottom });
  // 지도 이벤트 안에서 쓸 최신 값(렌더가 끝난 뒤 맞춤)
  useEffect(() => {
    latest.current = { area, hour, focusId, padding, onSelect, onReady, litIds, pulseId, pulseMove, targetIds, labels, dimRisk, fitIds, revealBottom };
  });

  // 처음 보일 범위: fitIds 칸들(있으면) 또는 구역 전체
  function boundsNow() {
    const ids = new Set(latest.current.fitIds);
    const fs = ids.size ? data.features.filter((f) => ids.has(f.properties.id)) : [];
    return bboxOf(fs.length ? fs : data.features.filter((f) => f.properties.area === latest.current.area));
  }

  // 방금 켜진 칸: (참여자 맵이면) 그 칸으로 이동하고 테두리 빛이 3번 번진다. 움직임 줄이기 설정이면 색만.
  function pulse(id: string) {
    const m = map.current;
    if (!m || !loaded.current) return;
    m.setFilter("pulse", ["==", ["get", "id"], id]);
    const f = data.features.find((x) => x.properties.id === id);
    if (f && latest.current.pulseMove) {
      moved.current = true;
      m.easeTo({ center: centroidOf(f), zoom: Math.max(m.getZoom(), 16.2), duration: 900 });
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

  // 칸 위 이름표(HTML 표시)
  function syncLabels() {
    const m = map.current;
    if (!m || !loaded.current) return;
    const want = latest.current.labels ?? {};
    for (const [id, mk] of markers.current) {
      if (!(id in want)) {
        mk.remove();
        markers.current.delete(id);
      }
    }
    for (const [id, text] of Object.entries(want)) {
      const f = data.features.find((x) => x.properties.id === id);
      if (!f) continue;
      let mk = markers.current.get(id);
      if (!mk) {
        const el = document.createElement("div");
        el.className = "map-label";
        el.dataset.cell = id;
        mk = new Marker({ element: el, anchor: "center", offset: [0, -(LABEL_GAP + 17)] }).setLngLat(centroidOf(f)).addTo(m);
        markers.current.set(id, mk);
      }
      const el = mk.getElement();
      const label = document.createElement("span");
      label.textContent = text;
      el.innerHTML = FLAG_SVG;
      el.appendChild(label);
    }
    placeLabels();
  }

  // 이름표끼리 겹치지 않게: 위쪽부터(같은 높이면 왼쪽부터) 차례로, 먼저 놓인 이름표와 부딪히지 않는 첫 자리 — 칸 위 → 칸 아래 → 옆으로 비켜 위·아래
  function placeLabels() {
    const m = map.current;
    if (!m || !loaded.current || !markers.current.size) return;
    type Box = { x0: number; y0: number; x1: number; y1: number };
    type Spot = [number, number, string];
    const placed: Box[] = [];
    const hits = (a: Box) => placed.some((b) => a.x0 < b.x1 + 6 && b.x0 < a.x1 + 6 && a.y0 < b.y1 + 4 && b.y0 < a.y1 + 4);
    const items = [...markers.current.values()]
      .map((mk) => ({ mk, p: m.project(mk.getLngLat()), w: mk.getElement().offsetWidth, h: mk.getElement().offsetHeight }))
      .sort((a, b) => a.p.y - b.p.y || a.p.x - b.p.x);
    for (const { mk, p, w, h } of items) {
      const up = -(LABEL_GAP + h / 2);
      const down = LABEL_GAP + h / 2;
      const side = w / 2 + 8;
      const spots: Spot[] = [[0, up, "up"], [0, down, "down"], [-side, up, "up-left"], [side, up, "up-right"], [-side, down, "down-left"], [side, down, "down-right"]];
      const boxAt = ([dx, dy]: Spot): Box => ({ x0: p.x + dx - w / 2, x1: p.x + dx + w / 2, y0: p.y + dy - h / 2, y1: p.y + dy + h / 2 });
      const pick = spots.find((s) => !hits(boxAt(s))) ?? spots[0];
      placed.push(boxAt(pick));
      mk.setOffset([pick[0], pick[1]]);
      mk.getElement().dataset.place = pick[2];
    }
  }

  // 지도 만들기(한 번)
  useEffect(() => {
    if (!box.current || map.current) return;
    const m = new MLMap({
      container: box.current,
      style: STYLE_URL,
      bounds: boundsNow(),
      fitBoundsOptions: { padding: latest.current.padding },
      attributionControl: false,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      interactive,
    });
    m.addControl(
      new AttributionControl({ compact: true, customAttribution: "위험 지수: 서울 열린데이터광장(생활인구 출처: 서울특별시·KT, 서울시 통신데이터) · 줍파민" }),
      "bottom-right",
    );
    if (interactive) m.touchZoomRotate.disableRotation();
    // 바탕 스타일이 부르는 무늬 이미지가 없을 때 빈 이미지로 채움(콘솔 경고 방지)
    m.on("styleimagemissing", (e) => {
      if (!m.hasImage(e.id)) m.addImage(e.id, { width: 1, height: 1, data: new Uint8Array(4) });
    });
    map.current = m;
    // 테스트·디버그용(그려진 칸 수 확인)
    (window as unknown as { __jupaminMap?: MLMap }).__jupaminMap = m;

    m.on("load", () => {
      const L = latest.current;
      const dim = L.dimRisk ? 0.5 : 1;
      m.addSource("risk", { type: "geojson", data: data as never });
      m.addLayer({
        id: "risk-fill",
        type: "fill",
        source: "risk",
        paint: { "fill-color": riskColor(L.hour), "fill-opacity": L.dimRisk ? 0.4 : riskOpacity(L.hour) },
      });
      m.addLayer({
        id: "risk-line",
        type: "line",
        source: "risk",
        paint: { "line-color": "#0F1522", "line-width": 1.2, "line-opacity": dim },
      });
      // 레이드 목표 칸: 코랄(남은 칸)
      m.addLayer({
        id: "target-fill",
        type: "fill",
        source: "risk",
        filter: inFilter(L.targetIds),
        paint: { "fill-color": "#FF6B45", "fill-opacity": 0.95 },
      });
      m.addLayer({
        id: "target-line",
        type: "line",
        source: "risk",
        filter: inFilter(L.targetIds),
        paint: { "line-color": "#FFE4DB", "line-width": 2.2 },
      });
      // 치운 칸: 연두 채움 + 빛 번짐(docs/07 1장 '치운 칸')
      m.addLayer({
        id: "lit-glow",
        type: "line",
        source: "risk",
        filter: inFilter(L.litIds),
        paint: { "line-color": "#D2F54A", "line-width": 7, "line-blur": 5, "line-opacity": 0.55 },
      });
      m.addLayer({
        id: "lit-fill",
        type: "fill",
        source: "risk",
        filter: inFilter(L.litIds),
        paint: { "fill-color": "#D2F54A", "fill-opacity": 0.92 },
      });
      m.addLayer({
        id: "pulse",
        type: "line",
        source: "risk",
        filter: ["==", ["get", "id"], L.pulseId ?? ""],
        paint: { "line-color": "#D2F54A", "line-width": 4, "line-blur": 2 },
      });
      m.addLayer({
        id: "risk-focus",
        type: "line",
        source: "risk",
        filter: ["==", ["get", "id"], L.focusId ?? ""],
        paint: { "line-color": "#D2F54A", "line-width": 3.5 },
      });
      // 공중화장실: 밤에 연 곳은 흰 점, 밤엔 닫는 곳은 작은 회색 점(위험 칸 위)
      m.addSource("toilets", { type: "geojson", data: (toilets ?? EMPTY) as never });
      m.addLayer({
        id: "toilet-day",
        type: "circle",
        source: "toilets",
        filter: ["!", ["in", ["get", "open"], ["literal", NIGHT_LIST]]] as never,
        paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 13, 2, 17, 4] as never, "circle-color": "#8791A4", "circle-opacity": 0.75 },
      });
      m.addLayer({
        id: "toilet-night",
        type: "circle",
        source: "toilets",
        filter: ["in", ["get", "open"], ["literal", NIGHT_LIST]] as never,
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 13, 3.5, 17, 7] as never,
          "circle-color": "#EEF2F6",
          "circle-stroke-color": "#0F1522",
          "circle-stroke-width": 2,
        },
      });
      const showToilet = (e: { features?: { properties: unknown; geometry: unknown }[] }) => {
        const f = e.features?.[0];
        if (!f) return;
        const p = f.properties as ToiletProps;
        const [x, y] = (f.geometry as { coordinates: [number, number] }).coordinates;
        const el = document.createElement("div");
        el.className = "toilet-pop";
        const b = document.createElement("b");
        b.textContent = p.name;
        const s = document.createElement("span");
        s.textContent = `${p.until ? `${p.until}까지` : OPEN_LABEL[p.open]}${p.kind ? ` · ${p.kind}` : ""}`;
        el.append(b, s);
        new Popup({ closeButton: false, offset: 10 }).setLngLat([x, y]).setDOMContent(el).addTo(m);
      };
      m.on("click", "toilet-night", showToilet);
      m.on("click", "toilet-day", showToilet);
      m.on("click", "risk-fill", (e) => {
        const id = e.features?.[0]?.properties?.id;
        if (typeof id === "string") latest.current.onSelect(id);
      });
      // 손으로 움직이면 기억(이후 padding 이 바뀌어도 다시 맞추지 않음) · 지도 크기·확대가 바뀌면 이름표 자리 다시
      m.on("dragstart", () => (moved.current = true));
      m.on("zoomstart", (e) => {
        if (e.originalEvent) moved.current = true;
      });
      m.on("moveend", () => placeLabels());
      m.on("resize", () => placeLabels());
      void document.fonts?.ready.then(() => placeLabels()); // 글꼴이 늦게 오면 이름표 폭이 바뀜
      // 출처 상자는 접힌 (i) 버튼으로 시작(아래 패널에 출처 문구가 늘 보임)
      box.current?.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show");
      loaded.current = true;
      if (latest.current.fitIds.length || refitOnPadding) m.fitBounds(boundsNow(), { padding: latest.current.padding, duration: 0 });
      syncLabels();
      latest.current.onReady();
      if (latest.current.pulseId) pulse(latest.current.pulseId);
    });

    const ms = markers.current;
    return () => {
      for (const mk of ms.values()) mk.remove();
      ms.clear();
      m.remove();
      map.current = null;
      loaded.current = false;
    };
    // data·interactive 는 한 번만 읽는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 시간대 바뀌면 색만 바꿈
  useEffect(() => {
    const m = map.current;
    if (!m || !loaded.current) return;
    m.setPaintProperty("risk-fill", "fill-color", riskColor(hour));
    m.setPaintProperty("risk-fill", "fill-opacity", dimRisk ? 0.4 : riskOpacity(hour));
  }, [hour, dimRisk]);

  // 강조 칸
  useEffect(() => {
    const m = map.current;
    if (!m || !loaded.current) return;
    m.setFilter("risk-focus", ["==", ["get", "id"], focusId ?? ""]);
  }, [focusId]);

  // 누른 칸이 위 카드나 아래 카드 뒤에 있으면 두 카드 사이 가운데로 옮김
  useEffect(() => {
    const m = map.current;
    const f = revealId ? data.features.find((x) => x.properties.id === revealId) : undefined;
    if (!m || !loaded.current || !f) return;
    const y = m.project(centroidOf(f)).y;
    const top = latest.current.padding.top;
    const bottom = m.getContainer().clientHeight - (latest.current.revealBottom ?? 0);
    if (y > bottom - 28 || y < top + 12) {
      moved.current = true;
      m.panBy([0, y - (top + bottom) / 2], { duration: matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 450 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revealId]);

  // 치운 칸·목표 칸 목록이 바뀌면 다시 그림
  const litKey = litIds.join(",");
  const targetKey = targetIds.join(",");
  useEffect(() => {
    const m = map.current;
    if (!m || !loaded.current) return;
    m.setFilter("lit-fill", inFilter(litIds));
    m.setFilter("lit-glow", inFilter(litIds));
    m.setFilter("target-fill", inFilter(targetIds));
    m.setFilter("target-line", inFilter(targetIds));
    // 목록 내용(key)이 바뀔 때만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [litKey, targetKey]);

  // 맞출 칸이 늦게 오면(레이드 정보가 지도보다 늦게 읽힘) 그때 맞춤
  const fitKey = fitIds.join(",");
  useEffect(() => {
    const m = map.current;
    if (!m || !loaded.current || !fitKey) return;
    m.fitBounds(boundsNow(), { padding: latest.current.padding, duration: 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey]);

  // 아래 카드 높이가 바뀌면(참여자 맵) 칸이 카드 사이에 다 보이게 다시 맞춤
  const padKey = `${padding.top},${padding.bottom},${padding.left},${padding.right}`;
  useEffect(() => {
    const m = map.current;
    if (!refitOnPadding || !m || !loaded.current || moved.current) return;
    m.fitBounds(boundsNow(), { padding: latest.current.padding, duration: 300 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [padKey]);

  // 출처(ⓘ) 단추를 아래 카드 위로
  useEffect(() => {
    const el = box.current?.querySelector<HTMLElement>(".maplibregl-ctrl-bottom-right");
    if (el && ctrlBottom != null) el.style.bottom = `${Math.max(0, Math.round(ctrlBottom))}px`;
  }, [ctrlBottom]);

  // 이름표
  const labelKey = JSON.stringify(labels ?? {});
  useEffect(() => {
    syncLabels();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [labelKey]);

  // 새로 켜진 칸 빛 번짐(지도 준비 뒤 pulseId/pulseKey 가 바뀔 때)
  useEffect(() => {
    if (pulseId && loaded.current) pulse(pulseId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pulseId, pulseKey]);

  // 구역 바꾸면 그 구역으로 이동
  useEffect(() => {
    const m = map.current;
    if (!m || !loaded.current) return;
    const fs = data.features.filter((f) => f.properties.area === area);
    m.fitBounds(bboxOf(fs), { padding: latest.current.padding, duration: 900 });
  }, [area, data]);

  // 공중화장실 파일이 지도보다 늦게 오면 그때 채움
  useEffect(() => {
    const m = map.current;
    if (!m || !loaded.current) return;
    (m.getSource("toilets") as GeoJSONSource | undefined)?.setData((toilets ?? EMPTY) as never);
  }, [toilets]);

  // 소스 데이터가 바뀌는 경우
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
