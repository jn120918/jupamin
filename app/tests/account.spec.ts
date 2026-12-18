import { expect, test } from "@playwright/test";

// 기업·구청 시연 계정(lib/accounts.ts): 암호 없이 바로 열리되, 기업은 자기 리포트만 · 운영 화면은 못 연다. 읽기만 한다(DB 에 쓰지 않음).
const as = (key: string) => ({ headers: { "x-admin-key": key } });

test.beforeEach(async ({ context, baseURL }) => {
  const token = process.env.VERCEL_OIDC_TOKEN;
  if (!token || !baseURL || !process.env.E2E_BASE_URL) return;
  const origin = new URL(baseURL).origin;
  await context.route(`${origin}/**`, (route) => route.continue({ headers: { ...route.request().headers(), "x-vercel-trusted-oidc-idp-token": token } }));
});

test("API: 기업은 자기 것만 · 구청은 구청 것만 · 모르는 계정과 운영 화면은 401", async ({ request }) => {
  test.skip(test.info().project.name !== "pixel-7", "한 기종이면 충분");
  // 다른 기업·브랜드를 달라고 해도 자기 것, 다른 기업·레이드 목록은 없음
  for (const q of ["p=all", "p=all&c=hitejinro", `p=all&b=${encodeURIComponent("카스")}`, "p=month", "p=night"]) {
    const r = await request.get(`/api/admin/report?${q}`, as("demo:coca-cola"));
    expect(r.status(), q).toBe(200);
    const d = await r.json();
    expect(d.report.company.id, q).toBe("coca-cola");
    expect(d.companies.every((c: { id: string }) => c.id === "coca-cola"), q).toBe(true);
    expect(d.raids, q).toEqual([]);
    expect(JSON.stringify(d)).not.toMatch(/새벽주조|하이트진로|코카콜라|user_id|photo|crew_name/); // 가상 기업만, 실제 이름 없음
  }
  const g = await request.get("/api/admin/gu?p=all", as("demo:gu"));
  expect(g.status()).toBe(200);
  expect((await g.json()).totals.collected).toBeGreaterThan(0);

  // 서로의 화면 · 모르는 계정
  const no = async (path: string, key: string, data?: object) => {
    const r = data ? await request.post(path, { ...as(key), data }) : await request.get(path, as(key));
    expect(r.status(), `${key} ${path}`).toBe(401);
    expect((await r.json()).code).toBe("forbidden");
  };
  await no("/api/admin/gu?p=all", "demo:coca-cola");
  await no("/api/admin/report?p=all", "demo:gu");
  for (const k of ["demo:", "demo:nope", "demo:constructor", "demo:__proto__", "demo:seoul-jangsu", "demo", "coca-cola"]) await no("/api/admin/report?p=all", k);

  // 운영 콘솔·상인 화면은 읽기도 쓰기도 안 됨
  for (const k of ["demo:gu", "demo:coca-cola"]) {
    for (const p of ["/api/admin/raids", "/api/admin/rules", "/api/admin/watch", "/api/shop?s=dalbit"]) await no(p, k);
    await no("/api/admin/raids", k, { name: "안 됨", minutes: 5, start: true });
    await no("/api/admin/raids/00000000-0000-4000-8000-000000000000", k, { action: "start" });
    await no("/api/admin/rules", k, { minutes: 60 });
    await no("/api/shop", k, { shop: "dalbit", code: "000000" });
  }
});

test("화면: 첫 화면 → 기업·구청 화면 → 기업을 누르면 암호 없이 자기 리포트만", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("home-partner").click();
  await expect(page).toHaveURL(/\/partner$/);
  await expect(page.getByTestId("partner-account")).toHaveCount(13);
  await page.locator('[data-testid="partner-account"][data-id="banjjak"]').click(); // 가상 기업 slug(안쪽 id coca-cola)

  const main = page.getByTestId("report-page").filter({ visible: true });
  await expect(main).toHaveAttribute("data-company", "coca-cola", { timeout: 30_000 });
  await expect(main).toHaveAttribute("data-period", "all");
  expect(Number(await main.getAttribute("data-count"))).toBeGreaterThan(0);
  await expect(main.getByTestId("report-who")).toContainText("반짝음료 시연 계정");
  for (const t of ["report-companies", "report-period-raid", "report-logo-toggle"]) await expect(main.getByTestId(t)).toHaveCount(0);
  await expect(page.getByTestId("report-code")).toHaveCount(0);
  expect(await page.evaluate(() => sessionStorage.getItem("jupamin-admin"))).toBeNull(); // 운영 암호 자리를 건드리지 않음
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);

  // 기간을 바꿔도 계정 그대로, 새로 고쳐도 그대로
  await main.getByTestId("report-period-night").click();
  await expect(main).toHaveAttribute("data-period", "night");
  await expect(page).toHaveURL(/demo=banjjak/);
  await expect(main).toHaveAttribute("data-company", "coca-cola");
  await page.reload();
  await expect(main).toHaveAttribute("data-period", "night", { timeout: 30_000 });

  // 자료 받기
  await main.getByTestId("report-period-all").click();
  await expect(main).toHaveAttribute("data-period", "all");
  const [d] = await Promise.all([page.waitForEvent("download"), main.getByTestId("report-download").click()]);
  expect(d.suggestedFilename()).toContain("반짝음료");

  // 다른 계정으로: 앞 기업 숫자가 남지 않음
  await main.getByTestId("report-back").click();
  await expect(page).toHaveURL(/\/partner$/);
  await page.locator('[data-testid="partner-account"][data-id="saebyeok"]').filter({ visible: true }).click();
  await expect(main).toHaveAttribute("data-company", "hitejinro", { timeout: 30_000 });
  await expect(main.getByTestId("report-company-name")).toHaveText("새벽주조");
});

test("화면: 구청을 누르면 바로 대시보드 · 잠금 화면에서도 시연 계정으로 · 모르는 계정은 안내", async ({ page }) => {
  await page.goto("/partner");
  await page.locator('[data-testid="partner-account"][data-id="gu"]').click();
  const gu = page.getByTestId("gu-page").filter({ visible: true });
  await expect(gu).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
  await expect(gu).toHaveAttribute("data-period", "all");
  expect(Number(await gu.getAttribute("data-collected"))).toBeGreaterThan(0);
  await expect(gu.getByTestId("gu-who")).toContainText("광진구청 청소과 시연 계정");
  await gu.getByTestId("gu-period-month").click();
  await expect(gu).toHaveAttribute("data-period", "month");
  await expect(page).toHaveURL(/demo=gu/);
  const [d] = await Promise.all([page.waitForEvent("download"), gu.getByTestId("gu-csv").click()]);
  expect(d.suggestedFilename()).toContain("구청");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);

  await page.goto("/report/gu");
  await page.getByTestId("gu-demo").click();
  await expect(gu).toHaveAttribute("data-ready", "1", { timeout: 30_000 });

  await page.goto("/report/brand");
  await page.getByTestId("report-demo").click();
  await expect(page).toHaveURL(/\/partner$/);

  await page.goto("/report/brand?demo=nope");
  await expect(page.getByTestId("demo-error")).toContainText("시연 계정");
  await expect(page.getByTestId("report-code")).toHaveCount(0);
});

test("시연 계정을 열어도 이 탭의 운영 암호는 그대로", async ({ page }) => {
  test.skip(test.info().project.name !== "pixel-7", "한 기종이면 충분");
  await page.goto("/partner");
  await page.evaluate(() => sessionStorage.setItem("jupamin-admin", "keep-me"));
  await page.locator('[data-testid="partner-account"][data-id="boreum"]').click();
  await expect(page.getByTestId("report-page").filter({ visible: true })).toHaveAttribute("data-company", "ob", { timeout: 30_000 });
  await page.goto("/report/brand?demo=nope");
  await expect(page.getByTestId("demo-error")).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem("jupamin-admin"))).toBe("keep-me");
});
