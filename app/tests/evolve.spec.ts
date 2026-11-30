import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { FIX, openRewards } from "./helpers";

// 줍깨비 진화: 같은 품목(탄산음료 캔)을 EVOLVE_AT(3)번 찍고 수거함 QR 한 번 → 3번째 줍기에서 톡깨비 → 톡톡대왕 진화 · +30P · 도감 칸이 진화 모습
// 실제 익명 로그인 · Gemini 호출 · DB 기록이 일어나므로 한 기종(pixel-7)에서만 돈다.

const BINS = path.join(process.cwd(), "..", "bins", "bins.local.json");
// 같은 사진을 또 올리면 막히므로(어뷰징 대책) 같은 품목을 다른 각도로 찍은 사진 3장을 쓴다
const PHOTOS = ["recognize/can_soda_1.jpg", "abuse/can_soda_1_b.jpg", "abuse/can_soda_1_c.jpg"].map(FIX);

test.beforeEach(async ({ context, baseURL }) => {
  const token = process.env.VERCEL_OIDC_TOKEN;
  if (!token || !baseURL || !process.env.E2E_BASE_URL) return;
  const origin = new URL(baseURL).origin;
  await context.route(`${origin}/**`, (route) =>
    route.continue({ headers: { ...route.request().headers(), "x-vercel-trusted-oidc-idp-token": token } }),
  );
});

test("같은 품목 3번 → 줍깨비 진화", async ({ page }, info) => {
  test.skip(info.project.name !== "pixel-7", "실제 기록이 남는 테스트는 한 기종만");
  test.skip(!existsSync(BINS), "bins/bins.local.json 없음 — python -I pipeline/make_qr.py 먼저");
  test.setTimeout(180_000);
  const bin = JSON.parse(readFileSync(BINS, "utf8")).bins.find((b: { id: string }) => b.id === "B02");

  await openRewards(page.request); // 낮에 돌려도 점수를 주게
  await page.goto("/join");
  await expect(page.getByTestId("join-page")).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
  await page.getByTestId("join-go").click();
  await expect(page).toHaveURL(/\/map$/);
  await page.getByTestId("tab-capture").click();

  // 같은 캔을 3번 찍기 — 줍깨비가 튀어나와 호리병에 잡히고(흑백), 3번째엔 '진화해요' 안내
  let prev = "";
  for (let n = 1; n <= 3; n++) {
    await page.getByTestId("capture-input").setInputFiles(PHOTOS[n - 1]);
    if (prev) await expect(page.getByTestId("result-card")).not.toHaveAttribute("data-pickup", prev, { timeout: 45_000 });
    await expect(page.getByTestId("result-card")).toBeVisible({ timeout: 45_000 });
    if (await page.getByTestId("candidates").isVisible()) await page.getByTestId("candidate-can_soda").click();
    prev = (await page.getByTestId("result-card").getAttribute("data-pickup")) ?? "";
    await expect(page.getByTestId("capture-catch")).toBeAttached();
    await expect(page.getByTestId("result-kkaebi")).toHaveAttribute("data-look", "lost");
    await expect(page.getByTestId("kkaebi-name")).toContainText("톡깨비");
    await expect(page.getByTestId("pending-count")).toHaveText(String(n), { timeout: 10_000 });
  }
  // 3개를 다 넣으면 3번째에서 진화 → 촬영 화면이 미리 알려 준다
  await expect(page.getByTestId("kkaebi-hint")).toContainText("톡톡대왕으로 진화해요");
  await page.screenshot({ path: info.outputPath("1-capture.png") });

  // 수거함 한 번 → 3개 정화 · 3번째가 진화(+30P)
  await page.goto(bin.path);
  await expect(page.getByTestId("bin-success")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("bin-items")).toHaveAttribute("data-count", "3");
  await expect(page.getByTestId("bin-guide")).toContainText("뚝딱");
  await expect(page.locator('[data-testid="bin-item"][data-evolved="1"]')).toHaveCount(1);
  await expect(page.getByTestId("bin-evo")).toContainText("톡톡대왕");
  // 흑백 → 컬러(정화) → 진화 모습
  await expect(page.locator('[data-testid="bin-item"][data-evolved="1"]')).toHaveAttribute("data-phase", "2", { timeout: 10_000 });
  await expect(page.locator('[data-testid="bin-item"][data-evolved="1"] [data-testid="bin-kkaebi"]')).toHaveAttribute("data-evolved", "1");
  // 10(계열) + 20(새 칸) · 10 · 10 + 30(진화) = 80 이상
  expect(Number((await page.getByTestId("bin-points").innerText()).replace(/\D/g, ""))).toBeGreaterThanOrEqual(80);
  await page.waitForTimeout(3000);
  await page.screenshot({ path: info.outputPath("2-bin.png"), fullPage: true });

  // 도감: 칸이 진화 모습 · 상세에 진화 3/3 · 도깨비 대장 말풍선
  await page.goto("/dex");
  await expect(page.getByTestId("dex-page")).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
  await expect(page.getByTestId("dex-page")).toHaveAttribute("data-evolved", "1");
  const cell = page.getByTestId("dex-cell-can_soda");
  await expect(cell).toHaveAttribute("data-evolved", "1");
  await expect(cell.getByTestId("dex-cell-kkaebi")).toHaveAttribute("data-look", "pure");
  await cell.locator("button").click();
  await expect(page.getByTestId("dex-evo")).toHaveAttribute("data-evolved", "1");
  await expect(page.getByTestId("dex-guide")).toContainText("톡톡대왕");
  await expect(page.locator('[data-testid="dex-record"][data-status="collected"]').first()).toBeVisible();
  await expect(page.getByTestId("dex-sheet")).toContainText("진화 보너스");
  await page.screenshot({ path: info.outputPath("3-dex.png") });
});
