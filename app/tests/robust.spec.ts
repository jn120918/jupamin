import { expect, test, type Page } from "@playwright/test";
import { ADMIN, FIX, HAS_BINS, binPath, openRewards } from "./helpers";

// 망이 끊기거나 화면을 오갈 때도 멈추거나 점수가 새지 않는지(2026-11-30 코드 리뷰에서 나온 결함마다 하나씩). 실제 기록이 남으므로 한 기종에서만.
test.beforeEach(({}, info) => {
  test.skip(info.project.name !== "pixel-7", "실제 기록이 남는 테스트는 한 기종만");
  test.skip(!HAS_BINS || !ADMIN, "bins.local.json 또는 ADMIN_PASSCODE 없음");
});

async function join(page: Page) {
  await page.goto("/join");
  await expect(page.getByTestId("join-page")).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
  await page.getByTestId("join-go").click();
  await expect(page).toHaveURL(/\/map$/);
}
/** Next 가 지나온 화면을 숨겨 둔 채 남기므로 보이는 것만 */
const vis = (page: Page, id: string) => page.locator(`[data-testid="${id}"]:visible`);
const myId = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("jupamin-auth") || "{}").user?.id as string);

test("인식을 기다리는 동안 다른 탭에 갔다 와도 결과가 나온다", async ({ page }) => {
  test.setTimeout(120_000);
  await join(page);
  await vis(page, "tab-capture").click();
  await expect(page.getByTestId("capture-input")).toBeAttached();
  const done = page.waitForResponse((r) => r.url().includes("/api/recognize"), { timeout: 45_000 });
  await page.getByTestId("capture-input").setInputFiles(FIX("recognize/lighter_1.jpg"));
  await page.waitForTimeout(400);
  await vis(page, "tab-dex").click();
  await expect(page).toHaveURL(/\/dex$/);
  expect((await done).status()).toBe(200);
  await page.waitForTimeout(2500);
  await vis(page, "tab-capture").click();
  await expect(vis(page, "result-card")).toBeVisible({ timeout: 15_000 }); // 멈춘 화면(들썩이는 채)이 아니라 결과 카드
  await expect(vis(page, "capture-page")).toHaveAttribute("data-state", "result");
});

test("수거함: 뒤로 가기로 다시 인증되지 않고, 응답을 잃으면 다시 시도로 이어진다", async ({ page, request }) => {
  test.setTimeout(150_000);
  await openRewards(request);
  await join(page);
  await page.goto("/capture");
  await page.getByTestId("capture-input").setInputFiles(FIX("recognize/can_beer_1.jpg"));
  await expect(page.getByTestId("result-card")).toBeVisible({ timeout: 45_000 });

  // 1) 서버는 처리했는데 응답만 잃음 → '다시 시도' → 방금 넣은 것을 보여 준다(점수는 한 번)
  let drop = true;
  let posts = 0;
  await page.route("**/api/bins/*/verify", async (route) => {
    posts++;
    if (!drop) return route.continue();
    drop = false;
    await route.fetch();
    await route.abort("connectionreset");
  });
  await page.goto(binPath("B03"));
  await expect(page.getByTestId("bin-error")).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("bin-retry").click();
  await expect(page.getByTestId("bin-success")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("bin-items")).toHaveAttribute("data-count", "1");
  const shown = Number((await page.getByTestId("bin-points").innerText()).match(/\d+/)![0]);
  expect(shown).toBeGreaterThanOrEqual(30);
  expect(posts).toBe(2);

  // 2) '또 줍기' → 뒤로: 다시 보내지 않고, 빨간 안내도 겹치지 않는다
  await page.getByRole("link", { name: "또 줍기" }).click();
  await expect(page).toHaveURL(/\/capture$/);
  await page.getByTestId("capture-input").setInputFiles(FIX("recognize/cup_paper_0.jpg"));
  await expect(page.getByTestId("result-card")).toBeVisible({ timeout: 45_000 });
  await page.goBack();
  await expect(page.getByTestId("bin-page")).toBeVisible();
  await page.waitForTimeout(2500);
  expect(posts).toBe(2);
  await expect(page.getByTestId("bin-error")).toHaveCount(0);
  await expect(page.getByTestId("bin-no-pending")).toHaveCount(0);

  // 3) 지갑: 화면에 보인 점수만큼만
  await page.goto("/wallet");
  await expect(page.getByTestId("wallet-page")).toHaveAttribute("data-balance", String(shown), { timeout: 20_000 });

  // 4) 쿠폰을 받다 망이 끊겨도 버튼이 잠기지 않는다
  await page.route("**/api/wallet", (route) => (route.request().method() === "POST" ? route.abort("connectionreset") : route.continue()));
  const bal = shown;
  test.info().annotations.push({ type: "잔액", description: String(bal) });
  if (bal >= 50) {
    await page.getByTestId("shop-open-S01").click();
    const take = page.getByTestId("wallet-take");
    await take.click();
    await expect(page.getByTestId("wallet-toast")).toContainText("끊겼어요");
    await expect(take).toBeEnabled(); // 창은 그대로 — 다시 누를 수 있다

    // 4-1) 서버는 만들었는데 응답만 끊김 → 지갑을 다시 읽어 그 쿠폰이 보이고, 포인트는 한 번만 빠진다
    await page.unroute("**/api/wallet");
    await page.route("**/api/wallet", async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      await route.fetch();
      await route.abort("connectionreset");
    });
    await take.click();
    await expect(page.getByTestId("wallet-sheet")).toHaveCount(0, { timeout: 20_000 });
    await expect(page.locator('[data-testid="wallet-coupon"][data-status="active"]')).toHaveCount(1);
    await expect(page.getByTestId("wallet-page")).toHaveAttribute("data-balance", String(bal - 50));
  }
});

test("입장: 한꺼번에 몰리면 안내와 다시 시도, 못 읽은 것을 새 계정으로 덮지 않는다", async ({ page, context }) => {
  test.setTimeout(120_000);
  // 1) 익명 로그인 한도(429) → 안내 → 풀리면 다시 시도로 들어감
  let block = true;
  await page.route("**/auth/v1/signup*", (route) =>
    block ? route.fulfill({ status: 429, contentType: "application/json", body: JSON.stringify({ code: 429, error_code: "over_request_rate_limit", msg: "Request rate limit reached" }) }) : route.continue(),
  );
  await page.goto("/join");
  await expect(page.getByTestId("join-error")).toContainText("몰렸어요", { timeout: 30_000 });
  block = false;
  await page.getByTestId("join-retry").click();
  await expect(page.getByTestId("join-page")).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
  const id = await myId(page);
  const crew = await page.getByTestId("join-crew").innerText();

  // 2) 토큰이 만료됐는데 갱신이 망 때문에 실패 → 새 계정을 만들지 않는다
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem("jupamin-auth")!);
    s.expires_at = Math.floor(Date.now() / 1000) - 60;
    localStorage.setItem("jupamin-auth", JSON.stringify(s));
  });
  let signups = 0;
  await context.route("**/auth/v1/signup*", (route) => {
    signups++;
    return route.continue();
  });
  await context.route("**/auth/v1/token*", (route) => route.abort("internetdisconnected"));
  await page.goto("/wallet");
  await page.waitForTimeout(6000);
  expect(signups).toBe(0);
  expect(await myId(page)).toBe(id);
  // 3) 망이 돌아오면 같은 계정·같은 크루
  await context.unroute("**/auth/v1/token*");
  await page.goto("/join");
  await expect(page.getByTestId("join-page")).toHaveAttribute("data-ready", "1", { timeout: 60_000 });
  expect(await myId(page)).toBe(id);
  expect(await page.getByTestId("join-crew").innerText()).toBe(crew);

  // 4) 바깥 주소로 보내지 않는다
  for (const bad of ["//evil.com", "/\\evil.com", "https://evil.com", "javascript:alert(1)"]) {
    await page.goto(`/join?next=${encodeURIComponent(bad)}`);
    await expect(page.getByTestId("join-page")).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
    expect(await page.getByTestId("join-go").getAttribute("href"), bad).toBe("/map");
  }
});

test("맵: 읽기에 실패해도 밝힌 칸·순위가 꺼지지 않는다", async ({ page, request }) => {
  test.setTimeout(120_000);
  await openRewards(request);
  await join(page);
  const map = page.getByTestId("map-page");
  await expect.poll(async () => Number(await map.getAttribute("data-lit")), { timeout: 30_000 }).toBeGreaterThan(0);
  const lit = await map.getAttribute("data-lit");
  let failed = 0;
  await page.route("**/rest/v1/rpc/*", (route) => {
    failed++;
    return route.fulfill({ status: 500, contentType: "application/json", body: '{"message":"x"}' });
  });
  await expect.poll(() => failed, { timeout: 40_000 }).toBeGreaterThanOrEqual(2);
  await page.waitForTimeout(1000);
  expect(await map.getAttribute("data-lit")).toBe(lit);
});

test("운영 콘솔: 요청이 끊겨도 버튼이 잠기지 않고 안내가 남는다 · 잠근 뒤 다시 열리지 않는다", async ({ page }) => {
  await page.goto("/admin");
  await page.getByTestId("admin-code").fill(ADMIN);
  await page.getByTestId("admin-login").click();
  await expect(page.getByTestId("admin-page")).toHaveAttribute("data-auth", "1", { timeout: 20_000 });
  await page.route("**/api/admin/raids", (route) => (route.request().method() === "POST" ? route.abort("connectionreset") : route.continue()));
  await page.getByTestId("admin-start").click();
  await expect(page.getByRole("alert").filter({ hasText: "끊겼어요" })).toBeVisible();
  await expect(page.getByTestId("admin-start")).toBeEnabled();
  await page.unroute("**/api/admin/raids");
  // 느린 현황 응답이 날아가는 중에 잠그기
  await page.route("**/api/admin/raids", async (route) => {
    await new Promise((r) => setTimeout(r, 3000));
    await route.continue().catch(() => {});
  });
  await page.waitForRequest("**/api/admin/raids", { timeout: 10_000 });
  await page.getByRole("button", { name: "잠그기" }).click();
  await expect(page.getByTestId("admin-page")).toHaveAttribute("data-auth", "0");
  await page.waitForTimeout(4500);
  await expect(page.getByTestId("admin-page")).toHaveAttribute("data-auth", "0");
});

test("전광판: 끝난 화면에 있다가 새 레이드가 시작되면 저절로 옮겨 간다", async ({ page, request }) => {
  test.setTimeout(120_000);
  const headers = { "x-admin-key": ADMIN };
  const start = async (name: string) => (await (await request.post("/api/admin/raids", { headers, data: { name, minutes: 5, start: true } })).json()).id as string;
  const a = await start("테스트 레이드 가");
  let b = "";
  try {
    await page.goto(`/stage/${a}`);
    await expect(page.getByTestId("stage-page")).toHaveAttribute("data-phase", "live", { timeout: 30_000 });
    expect(await (await request.get("/api/rewards")).json()).toMatchObject({ open: true }); // 레이드 중에는 보상 시간
    await request.post(`/api/admin/raids/${a}`, { headers, data: { action: "end" } });
    await expect(page.getByTestId("stage-page")).toHaveAttribute("data-phase", "ended", { timeout: 20_000 });
    b = await start("테스트 레이드 나");
    await expect(page).toHaveURL(new RegExp(b), { timeout: 20_000 });
    await expect(page.getByTestId("stage-page")).toHaveAttribute("data-phase", "live", { timeout: 30_000 });
  } finally {
    if (b) await request.post(`/api/admin/raids/${b}`, { headers, data: { action: "end" } });
  }
});

test("이상한 가게·품목 번호에 서버가 넘어지지 않는다", async ({ page }) => {
  await join(page);
  const r = await page.evaluate(async () => {
    const tok = JSON.parse(localStorage.getItem("jupamin-auth") || "{}").access_token;
    const h = { "content-type": "application/json", authorization: `Bearer ${tok}` };
    const out: [string, number][] = [];
    for (const shop of ["__proto__", "constructor", "toString", "S99"]) out.push([shop, (await fetch("/api/wallet", { method: "POST", headers: h, body: JSON.stringify({ shop, offer: "d1000" }) })).status]);
    for (const item of ["__proto__", "constructor", "nope"]) out.push([item, (await fetch("/api/pickups/00000000-0000-0000-0000-000000000000", { method: "PATCH", headers: h, body: JSON.stringify({ item }) })).status]);
    return out;
  });
  for (const [k, s] of r) expect(s, k).toBe(400);
});
