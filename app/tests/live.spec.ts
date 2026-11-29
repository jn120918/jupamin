import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { expect, test, type Page } from "@playwright/test";
import { CROWD_MULT, crowdPoints, dispersalOf, type LivePoint } from "../src/lib/live";
import { classifyHours } from "../src/lib/toilets";

// 서울 실시간 데이터(/api/live): 서울시 실시간 도시데이터(OA-21285) · 문화행사 정보(OA-15486)
// 화면 검사는 가짜 응답으로 고정(시각·인파가 매번 달라서), API 검사 하나만 진짜 서울 API 를 부른다.
// 인증키(응답에 새지 않는지 확인용)·운영 암호는 루트 .env.local 에서 읽는다. 이 파일의 검사는 DB 에 아무것도 쓰지 않는다.
loadEnvConfig(path.resolve(process.cwd(), ".."), false, { info: () => {}, error: console.error });

const IGNORE = /GL Driver Message|wood-pattern|WebGL|GPU stall/;
type MapQ = { queryRenderedFeatures: (o: { layers: string[] }) => unknown[] };

const pt = (at: string, level: string, min: number, max: number) => ({ at, level, min, max });
const FIX = {
  ok: true,
  fetchedAt: Date.now(),
  day: "2026-12-18",
  areas: {
    kondae: {
      area: "kondae",
      place: "건대입구역",
      code: "POI015",
      now: pt("2026-12-18 21:40", "붐빔", 34000, 36000),
      msg: "사람이 몰려있을 가능성이 매우 크고 많이 붐빈다고 느낄 수 있어요.",
      young: 58,
      forecast: [
        pt("2026-12-18 23:00", "붐빔", 34000, 36000),
        pt("2026-12-19 00:00", "약간 붐빔", 30000, 32000),
        pt("2026-12-19 01:00", "보통", 22000, 24000),
        pt("2026-12-19 02:00", "여유", 16000, 18000),
        pt("2026-12-19 03:00", "여유", 14000, 16000),
        pt("2026-12-19 04:00", "여유", 12000, 14000),
        pt("2026-12-19 05:00", "여유", 12000, 14000),
        pt("2026-12-19 06:00", "여유", 12000, 14000),
        pt("2026-12-19 07:00", "여유", 14000, 16000),
        pt("2026-12-19 08:00", "여유", 18000, 20000),
        pt("2026-12-19 09:00", "보통", 22000, 24000),
        pt("2026-12-19 10:00", "보통", 24000, 26000),
      ],
      dispersal: { from: "2026-12-19 00:00", to: "2026-12-19 01:00", drop: 8000 },
    },
    ttukseom: {
      area: "ttukseom",
      place: "뚝섬한강공원",
      code: "POI093",
      now: pt("2026-12-18 21:40", "여유", 2000, 2500),
      msg: "도보 이동이 자유로워요.",
      young: 32,
      forecast: [pt("2026-12-18 23:00", "여유", 1500, 2000), pt("2026-12-19 00:00", "여유", 1000, 1500)],
      dispersal: { from: "2026-12-18 23:00", to: "2026-12-19 00:00", drop: 500 },
    },
  },
  events: {
    kondae: [
      {
        title: "겨울밤 골목 콘서트",
        place: "건대 로데오거리",
        kind: "콘서트",
        period: "2026-12-18~2026-12-19",
        time: "19:30~21:30",
        dist: 420,
        night: true,
        endsToday: false,
        url: null,
      },
    ],
    ttukseom: [],
  },
  errors: [],
};

async function mockLive(page: Page, body: unknown, status = 200) {
  await page.route("**/api/live", (route) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) }));
}

function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && !IGNORE.test(m.text())) errors.push(m.text());
  });
  return errors;
}

test.describe("규칙(서버 없이)", () => {
  test("인파 보너스 배수 · 해산 시각 · 화장실 개방 시간 구분", () => {
    expect(CROWD_MULT).toEqual({ 여유: 1, 보통: 1, "약간 붐빔": 1.5, 붐빔: 2 });
    expect([crowdPoints(10, 1.5), crowdPoints(20, 1.5), crowdPoints(10, 2)]).toEqual([15, 30, 20]);
    const p = (at: string, min: number): LivePoint => ({ at, level: "보통", min, max: min + 2000 });
    const d = dispersalOf(p("2026-12-18 21:40", 34000), [p("2026-12-18 23:00", 33000), p("2026-12-19 00:00", 30000), p("2026-12-19 01:00", 22000)]);
    expect(d).toEqual({ from: "2026-12-19 00:00", to: "2026-12-19 01:00", drop: 8000 });
    expect(dispersalOf(p("2026-12-18 09:00", 1000), [p("2026-12-18 10:00", 500)])).toBeNull(); // 낮 감소는 해산 아님
    expect(classifyHours("상시(24시간)|", "화양공원 공중화장실").open).toBe("24h");
    expect(classifyHours("기타|05:00~익일01:00|", "정문 화장실")).toMatchObject({ open: "late", until: "익일 01:00" });
    expect(classifyHours("기타|6:00~24:00|", "노룬산시장")).toMatchObject({ open: "late", until: "24:00" });
    expect(classifyHours("정시(06:00~22:00)|", "마을회관")).toMatchObject({ open: "evening", until: "22:00" });
    expect(classifyHours("정시(09:00~18:00)|", "주민센터").open).toBe("day");
    expect(classifyHours("정시(영업시작~종료)|", "건대입구역").open).toBe("station");
    expect(classifyHours("정시(영업시작~종료)|기타|", "도루코주유소").open).toBe("biz");
    expect(classifyHours(" ", "어딘가").open).toBe("unknown");
  });
});

test.describe("서울 실시간 데이터", () => {
  test("/api/live: 건대입구역·뚝섬한강공원 지금 인파와 12시간 예측을 정리해 준다(진짜 서울 API)", async ({ request }) => {
    const r = await request.get("/api/live");
    expect(r.status()).toBe(200);
    const text = await r.text();
    const key = process.env.SEOUL_OPENDATA_KEY;
    if (key) expect(text).not.toContain(key); // 인증키가 밖으로 새지 않음
    const d = JSON.parse(text);
    expect(d.ok).toBe(true);
    for (const [a, place] of [["kondae", "건대입구역"], ["ttukseom", "뚝섬한강공원"]] as const) {
      const v = d.areas[a];
      expect(v.place).toBe(place);
      expect(["여유", "보통", "약간 붐빔", "붐빔"]).toContain(v.now.level);
      expect(v.now.max).toBeGreaterThanOrEqual(v.now.min);
      expect(v.now.at).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
      expect(v.forecast.length).toBeGreaterThanOrEqual(6);
      expect(Array.isArray(d.events[a])).toBe(true);
    }
    // CDN 캐시: 로컬(next start)은 s-maxage 머리가 그대로, Vercel 은 s-maxage 를 쓰고 지운 뒤 x-vercel-cache 를 붙인다
    const h = r.headers();
    expect(h["cache-control"]?.includes("s-maxage") || !!h["x-vercel-cache"]).toBe(true);
  });

  test("위험 지수 지도: 지금 인파 · 오늘 예측 막대 · 해산 시각 · 근처 행사, 막대를 누르면 그 시각 지도로", async ({ page }, info) => {
    const errors = collectErrors(page);
    await mockLive(page, FIX);
    await page.goto("/risk");
    const main = page.getByTestId("risk-page");
    await expect(main).toHaveAttribute("data-ready", "1", { timeout: 45_000 });

    const now = page.getByTestId("live-now");
    await expect(now).toContainText("건대입구역");
    await expect(now).toContainText("붐빔");
    await expect(now).toContainText("3.4~3.6만 명");
    await expect(now).toHaveAttribute("data-level", "붐빔");

    await expect(page.getByTestId("live-forecast")).toHaveAttribute("data-bars", "13");
    await expect(page.getByTestId("live-bars")).toHaveAttribute("data-bars", "13");
    await expect(page.getByTestId("live-dispersal")).toContainText("해산 1시");
    await expect(page.getByTestId("live-young")).toContainText("20·30대 58%");
    await expect(page.getByTestId("live-events")).toContainText("근처 행사 1개");
    // 행사 이름·예측 설명·출처는 ⓘ 안(누르면 열림)
    await page.getByTestId("live-info").click();
    await expect(page.getByTestId("live-info-pop")).toContainText("겨울밤 골목 콘서트");
    await expect(page.getByTestId("live-info-pop")).toContainText("OA-21285");
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("live-info-pop")).toHaveCount(0);
    // 출처: 화면엔 짧게, ⓘ 에 데이터 번호(데이터셋 이용조건의 출처 표시)
    await expect(main).toContainText("출처: 서울 열린데이터광장");
    await page.getByTestId("risk-src").click();
    await expect(page.getByTestId("risk-src-pop")).toContainText("실시간 도시데이터(OA-21285)");
    await page.keyboard.press("Escape");
    // 막대가 슬라이더 위 같은 시각 자리에: 21시(지금) 막대가 23시 막대보다 왼쪽
    const x21 = (await page.locator('[data-testid="live-bar"][data-hour="21"]').boundingBox())?.x ?? 0;
    const x23 = (await page.locator('[data-testid="live-bar"][data-hour="23"]').boundingBox())?.x ?? 0;
    expect(x21).toBeLessThan(x23);
    // 지도가 보일 자리: 위 카드 아래 ~ 아래 시트 위(아이폰 14 높이 664px 에서 약 118px)
    const head = await page.getByTestId("quest-card").boundingBox();
    const sheet = await page.getByRole("region", { name: "시간대" }).boundingBox();
    expect((sheet?.y ?? 0) - ((head?.y ?? 0) + (head?.height ?? 0))).toBeGreaterThan(105);
    await page.screenshot({ path: info.outputPath("risk-live.png") });

    // 예측 막대 23시를 누르면 위험 지도도 23시
    await page.locator('[data-testid="live-bar"][data-hour="23"]').click();
    await expect(main).toHaveAttribute("data-hour", "23");
    await expect(page.getByTestId("hour-label")).toHaveText("23:00");

    // 구역을 바꾸면 그 장소 실시간
    await page.getByTestId("area-ttukseom").click();
    await expect(page.getByTestId("live-now")).toContainText("뚝섬한강공원");
    await expect(page.getByTestId("live-events")).toContainText("행사 없음");

    // 공중화장실: 지도 위 점 + 강조 칸에서 밤에 연 가장 가까운 화장실
    await page.getByTestId("area-kondae").click();
    await expect(page.getByTestId("wash-chip")).toBeVisible();
    expect(Number(await page.getByTestId("wash-chip").getAttribute("data-dist"))).toBeLessThan(400);
    await page.getByTestId("risk-src").click();
    await expect(page.getByTestId("risk-src-pop")).toContainText("공중화장실(OA-22586)");
    await page.keyboard.press("Escape");
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { __jupaminMap: MapQ }).__jupaminMap.queryRenderedFeatures({ layers: ["toilet-night"] }).length))
      .toBeGreaterThan(3);

    // 기존 버튼 터치 영역 그대로
    for (const id of ["area-kondae", "area-ttukseom", "play"]) {
      const box = await page.getByTestId(id).boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    }
    expect(errors).toEqual([]);
  });

  test("서울 API 가 안 될 때: 실시간 줄만 빠지고 위험 지수 지도는 그대로", async ({ page }) => {
    const errors = collectErrors(page);
    await mockLive(page, { ok: false, fetchedAt: Date.now(), day: "2026-12-18", areas: {}, events: {}, errors: ["city kondae: http_500"] }, 503);
    await page.goto("/risk");
    await expect(page.getByTestId("risk-page")).toHaveAttribute("data-ready", "1", { timeout: 45_000 });
    await expect(page.getByTestId("focus-name")).toContainText("일대 위험");
    await page.waitForTimeout(1000);
    await expect(page.getByTestId("live-now")).toHaveCount(0);
    await expect(page.getByTestId("live-forecast")).toHaveCount(0);
    // 503 응답 자체가 콘솔에 남는 건 제외
    expect(errors.filter((e) => !/503|Failed to load resource/.test(e))).toEqual([]);
  });

  test("운영 콘솔: 해산 시각으로 레이드 추천 시각 · 근처 행사", async ({ page }, info) => {
    test.skip(!process.env.ADMIN_PASSCODE, "ADMIN_PASSCODE 없음");
    await mockLive(page, FIX);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/admin");
    await page.getByTestId("admin-code").fill(process.env.ADMIN_PASSCODE!);
    await page.getByTestId("admin-login").click();
    await expect(page.getByTestId("admin-page")).toHaveAttribute("data-auth", "1");
    const adv = page.getByTestId("admin-advisor");
    await expect(adv).toHaveAttribute("data-dispersal", "1");
    await expect(page.getByTestId("admin-advisor-time")).toHaveText("01:00 레이드 시작 추천");
    await expect(page.getByTestId("admin-advisor-mult")).toHaveText("인파 보너스 ×2");
    await expect(adv).toContainText("0시에서 1시 사이 약 8천 명이 빠져요");
    await expect(page.getByTestId("admin-advisor-events")).toContainText("겨울밤 골목 콘서트");
    await page.getByTestId("admin-advisor-info").click();
    await expect(page.getByTestId("admin-advisor-info-pop")).toContainText("OA-21285");
    await page.keyboard.press("Escape");
    await adv.screenshot({ path: info.outputPath("admin-advisor.png") });
  });

  test("공중화장실 파일: 두 구역 근처 · 개방 시간 구분 · 출처", async ({ request }) => {
    const t = await (await request.get("/data/toilets.geojson")).json();
    expect(t.meta.source).toContain("OA-22586");
    expect(t.features.length).toBeGreaterThan(30);
    const kinds = new Set(["24h", "late", "evening", "day", "station", "biz", "unknown"]);
    for (const f of t.features) expect(kinds.has(f.properties.open)).toBe(true);
    for (const a of ["kondae", "ttukseom"]) {
      expect(t.features.filter((f: { properties: { area: string; open: string } }) => f.properties.area === a && ["24h", "late"].includes(f.properties.open)).length).toBeGreaterThan(5);
    }
  });

  test("전광판: 머리에 지금 건대입구역 인파", async ({ page }) => {
    await mockLive(page, FIX);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto("/stage/00000000-0000-4000-8000-000000000000");
    const crowd = page.getByTestId("stage-crowd");
    await expect(crowd).toContainText("건대입구역");
    await expect(crowd).toContainText("붐빔");
    await expect(crowd).toHaveAttribute("data-level", "붐빔");
    await expect(page.getByTestId("stage-mult")).toHaveText("점수 ×2");
  });
});
