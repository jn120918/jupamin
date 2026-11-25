import { expect, test, type Page } from "@playwright/test";

type MapLike = {
  queryRenderedFeatures: (o: { layers: string[] }) => unknown[];
  getPaintProperty: (layer: string, prop: string) => unknown;
};

const renderedCells = (page: Page) =>
  page.evaluate(() => {
    const m = (window as unknown as { __jupaminMap?: MapLike }).__jupaminMap;
    return m ? m.queryRenderedFeatures({ layers: ["risk-fill"] }).length : 0;
  });

// 바탕 지도 GPU 안내·누락 무늬 같은 외부 경고는 제외
const IGNORE = /GL Driver Message|wood-pattern|WebGL|GPU stall/;

// 보호된 Vercel 미리보기 검사: `vercel env run -- …` 로 받은 VERCEL_OIDC_TOKEN 을
// 미리보기 주소(같은 출처)로 가는 요청에만 헤더로 붙인다(지도 타일 등 외부로는 보내지 않음).
test.beforeEach(async ({ context, baseURL }) => {
  const token = process.env.VERCEL_OIDC_TOKEN;
  if (!token || !baseURL || !process.env.E2E_BASE_URL) return;
  const origin = new URL(baseURL).origin;
  await context.route(`${origin}/**`, (route) =>
    route.continue({ headers: { ...route.request().headers(), "x-vercel-trusted-oidc-idp-token": token } }),
  );
});

test.describe("반딧불 맵 /risk", () => {
  test("지도에 칸이 그려지고, 시간대·구역을 바꿀 수 있다", async ({ page }, info) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error" && !IGNORE.test(m.text())) errors.push(m.text());
    });

    await page.goto("/risk");
    const main = page.getByTestId("risk-page");
    await expect(main).toHaveAttribute("data-ready", "1", { timeout: 45_000 });
    await expect(page.getByRole("heading", { name: "반딧불 맵" })).toBeVisible();

    // 건대맛의거리: 칸 데이터 + 실제로 그려진 칸
    await expect(main).toHaveAttribute("data-area", "kondae");
    expect(Number(await main.getAttribute("data-cells"))).toBeGreaterThan(150);
    await expect.poll(() => renderedCells(page)).toBeGreaterThan(100);
    await expect(page.getByTestId("focus-name")).toContainText("일대 위험");
    await expect(page.getByTestId("hour-label")).toHaveText("22:00");
    await page.screenshot({ path: info.outputPath("risk-kondae-22.png") });

    // 시간대: 슬라이더 14번째 칸 = 새벽 2시 → 지도 색이 r2 기준으로 바뀜
    await page.getByTestId("hour-range").fill("14");
    await expect(main).toHaveAttribute("data-hour", "2");
    await expect(page.getByTestId("hour-label")).toHaveText("02:00");
    const paint = await page.evaluate(() =>
      JSON.stringify((window as unknown as { __jupaminMap: MapLike }).__jupaminMap.getPaintProperty("risk-fill", "fill-color")),
    );
    expect(paint).toContain('"r2"');

    // 구역: 뚝섬한강공원
    await page.getByTestId("area-ttukseom").click();
    await expect(main).toHaveAttribute("data-area", "ttukseom");
    expect(Number(await main.getAttribute("data-cells"))).toBeGreaterThan(30);
    await expect(page.getByTestId("focus-name")).toContainText("뚝섬한강공원");
    await page.waitForTimeout(1500);
    await expect.poll(() => renderedCells(page)).toBeGreaterThan(30);
    await page.screenshot({ path: info.outputPath("risk-ttukseom-02.png") });

    // 모바일 기준: 터치 영역 44px 이상, 출처 표시가 보임
    for (const id of ["area-kondae", "area-ttukseom", "play"]) {
      const box = await page.getByTestId(id).boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    }
    await expect(page.locator(".maplibregl-ctrl-attrib")).toBeVisible();

    expect(errors).toEqual([]);
  });

  test("첫 화면에서 반딧불 맵으로 이동", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: /반딧불 맵 보기/ }).click();
    await expect(page).toHaveURL(/\/risk$/);
    await expect(page.getByTestId("risk-page")).toBeVisible();
  });
});
