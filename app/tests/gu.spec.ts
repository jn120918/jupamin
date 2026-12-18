import { readFileSync } from "node:fs";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { expect, test } from "@playwright/test";
import { guPeriod } from "../src/lib/gu";

// 구청 대시보드(/report/gu) — 광진구 청소과·청결기동대 화면. 읽기만 한다(DB 에 쓰지 않음). 운영 암호는 루트 .env.local.
loadEnvConfig(path.resolve(process.cwd(), ".."), false, { info: () => {}, error: console.error });

test.describe("구청 대시보드 · 규칙", () => {
  test("주말 기간: 가장 최근 금요일 18시 ~ 일요일 06시", () => {
    const at = (s: string) => new Date(`${s}+09:00`);
    const mon = guPeriod("weekend", at("2026-11-30T10:00:00"))!;
    expect(mon.from).toBe(at("2026-11-27T18:00:00").toISOString());
    expect(mon.to).toBe(at("2026-11-29T06:00:00").toISOString());
    expect(mon.label).toContain("지난 주말 · 11월 27~28일 밤");
    const sat = guPeriod("weekend", at("2026-11-28T23:00:00"))!;
    expect(sat.from).toBe(at("2026-11-27T18:00:00").toISOString());
    expect(sat.to).toBe(at("2026-11-28T23:00:00").toISOString());
    expect(sat.label).toContain("진행 중");
    const friEarly = guPeriod("weekend", at("2026-11-27T17:00:00"))!;
    expect(friEarly.from).toBe(at("2026-11-20T18:00:00").toISOString()); // 금요일 18시 전이면 지난주
    expect(guPeriod("nope", new Date())).toBeNull();
  });
});

test.describe("구청 대시보드", () => {
  test.skip(!process.env.ADMIN_PASSCODE, "ADMIN_PASSCODE 없음");
  const headers = () => ({ "x-admin-key": process.env.ADMIN_PASSCODE! });

  test("API: 암호 없으면 401 · 기간마다 칸별 수거량·시각·품목", async ({ request }) => {
    expect((await request.get("/api/admin/gu")).status()).toBe(401);
    expect((await request.get("/api/admin/gu?p=nope", { headers: headers() })).status()).toBe(400);
    for (const p of ["weekend", "night", "month", "all"]) {
      const r = await request.get(`/api/admin/gu?p=${p}`, { headers: headers() });
      expect(r.status()).toBe(200);
      const d = await r.json();
      expect(d.period.key).toBe(p);
      expect(d.hours).toHaveLength(24);
      expect(d.cells.reduce((s: number, c: { count: number }) => s + c.count, 0)).toBeLessThanOrEqual(d.totals.collected);
      expect(JSON.stringify(d)).not.toMatch(/user_id|photo|crew_name/); // 사람·사진은 안 내보냄
    }
    const all = await (await request.get("/api/admin/gu?p=all", { headers: headers() })).json();
    expect(all.totals.collected).toBeGreaterThan(0);
  });

  test("화면: 숫자 · 지도(동선·휴지통 후보·화장실) · 배치 추천 · 구역 바꾸기 · CSV", async ({ page }, info) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/report/gu?p=all");
    await page.getByTestId("gu-code").fill(process.env.ADMIN_PASSCODE!);
    await page.getByTestId("gu-login").click();
    const main = page.getByTestId("gu-page");
    await expect(main).toHaveAttribute("data-auth", "1");
    await expect(main).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
    await expect(main).toHaveAttribute("data-period", "all");

    // 숫자 칸 · 지도 칸 수 = 건대 칸 수
    expect(Number(await main.getAttribute("data-collected"))).toBeGreaterThan(0);
    await expect(page.getByTestId("gu-tile-cleaned")).toContainText("/");
    const map = page.getByTestId("gu-map");
    await expect(map).toHaveAttribute("data-ready", "1");
    const risk = JSON.parse(readFileSync(path.join(process.cwd(), "public/data/risk.geojson"), "utf8")) as { features: { properties: { area: string } }[] };
    await expect(map.locator("path[data-cell]")).toHaveCount(risk.features.filter((f) => f.properties.area === "kondae").length);

    // 배치 추천: 동선(있으면 번호가 지도에도) · 임시 휴지통 후보 · 화장실 안내
    const route = Number(await map.getAttribute("data-route"));
    if (route) {
      await expect(page.getByTestId("gu-route").locator("li")).toHaveCount(route);
      await expect(page.getByTestId("gu-map-stop")).toHaveCount(route);
    } else await expect(page.getByTestId("gu-route-empty")).toBeVisible();
    await expect(page.getByTestId("gu-when")).toContainText("출동");
    await expect(page.getByTestId("gu-wash-summary")).toContainText("150m 안에 밤에 여는 화장실");
    expect(await page.getByTestId("gu-wash").locator("li").count()).toBeGreaterThan(0);
    await expect(page.getByTestId("gu-legend")).toContainText("이 기간 치운 구역");
    expect(Number(await page.getByTestId("gu-hours-actual").getAttribute("data-sum"))).toBeGreaterThan(0);
    await page.screenshot({ path: info.outputPath("gu-kondae.png"), fullPage: true });

    // CSV(월간 효과 리포트)
    const dl = page.waitForEvent("download");
    await page.getByTestId("gu-csv").click();
    const file = await (await dl).path();
    const text = readFileSync(file, "utf8");
    expect(text).toContain("청결기동대 동선");
    expect(text).toContain("화장실 안내 표지 붙일 곳");

    // 구역: 뚝섬한강공원
    await page.getByTestId("gu-area-ttukseom").click();
    await expect(main).toHaveAttribute("data-area", "ttukseom");
    await expect(map.locator("path[data-cell]")).toHaveCount(risk.features.filter((f) => f.properties.area === "ttukseom").length);
    await expect(page.getByTestId("gu-plan")).toContainText("한강사업본부");
  });

  test("운영 콘솔에서 구청 대시보드로", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/admin");
    await page.getByTestId("admin-code").fill(process.env.ADMIN_PASSCODE!);
    await page.getByTestId("admin-login").click();
    await page.getByTestId("admin-open-gu").click();
    await expect(page).toHaveURL(/\/report\/gu$/);
    await expect(page.getByTestId("gu-page")).toHaveAttribute("data-auth", "1"); // 같은 탭이라 암호 다시 안 물음
    await expect(page.getByTestId("gu-page")).toHaveAttribute("data-period", "weekend");
  });
});
