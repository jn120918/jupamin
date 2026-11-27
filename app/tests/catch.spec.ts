import path from "node:path";
import { expect, test } from "@playwright/test";

// 포획 연출: 찍기 = 호리병 던지기 → 빨아들여 들썩 → (★★ 이상이면 가끔) 탈출 → 다시 던지기 → 부적 봉인 → 결과 카드
// 탈출이 꼭 나오게 난수 0 · 타이밍 '좋아!'로 고정하고 ★★ 담뱃갑을 찍는다. 실제 Gemini 호출·DB 기록이 있어 한 기종(pixel-7)만.
const PHOTO = path.join(process.cwd(), "tests", "fixtures", "recognize", "cigarette_pack_0.jpg");

test.beforeEach(async ({ context, baseURL }) => {
  const token = process.env.VERCEL_OIDC_TOKEN;
  if (!token || !baseURL || !process.env.E2E_BASE_URL) return;
  const origin = new URL(baseURL).origin;
  await context.route(`${origin}/**`, (route) =>
    route.continue({ headers: { ...route.request().headers(), "x-vercel-trusted-oidc-idp-token": token } }),
  );
});

test("호리병 포획: 탈출 → 다시 던지기 → 봉인", async ({ page }, info) => {
  test.skip(info.project.name !== "pixel-7", "실제 기록이 남는 테스트는 한 기종만");
  test.setTimeout(120_000);
  await page.addInitScript("Math.random = () => 0; performance.now = () => 0;");
  await page.goto("/join");
  await expect(page.getByTestId("join-page")).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
  await page.getByTestId("join-go").click();
  await expect(page).toHaveURL(/\/map$/);
  await page.getByTestId("tab-capture").click();

  // 겨누기: '?' 줍깨비 + 원 · 호리병 셔터
  await expect(page.getByTestId("capture-aim")).toBeVisible();
  await expect(page.getByTestId("capture-button")).toContainText("호리병");
  await page.getByTestId("capture-input").setInputFiles(PHOTO);

  // 들썩 → 탈출(★★) → 다시 던지기
  await expect(page.getByTestId("rethrow")).toBeVisible({ timeout: 45_000 });
  await expect(page.getByTestId("capture-catch")).toHaveAttribute("data-stage", "escaped");
  await page.getByTestId("rethrow").click();

  // 봉인 → 결과 카드(흑백 갑깨비)
  await expect(page.getByTestId("catch-stamp")).toContainText("갑깨비", { timeout: 20_000 });
  await expect(page.getByTestId("result-card")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("item-name")).toHaveText("담뱃갑");
  await expect(page.getByTestId("result-kkaebi")).toHaveAttribute("data-look", "lost");
  await page.screenshot({ path: info.outputPath("caught.png") });
});
