import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { expect, test } from "@playwright/test";
import { openRewards } from "./helpers";

// 골목 리턴 루프(기획안 해법 ③): 줍기 → 포인트 → 골목 가게 쿠폰 → 상인 화면에서 사용 처리 → 손님 화면 '사용 완료' → 구청 대시보드 '골목 쿠폰'.
// 실제 익명 로그인 · Gemini 호출 · DB 기록이 일어나므로 한 기종(pixel-7)에서만. 운영 암호는 루트 .env.local, 수거함 경로는 ../bins/bins.local.json.
loadEnvConfig(path.resolve(process.cwd(), ".."), false, { info: () => {}, error: console.error });
const BINS = path.join(process.cwd(), "..", "bins", "bins.local.json");
const PHOTO = path.join(process.cwd(), "tests", "fixtures", "recognize", "can_soda_1.jpg");
const PHOTO2 = path.join(process.cwd(), "tests", "fixtures", "recognize", "cup_plastic_1.jpg");

test("줍기 → 포인트 → 골목 쿠폰 → 가게 사용 처리 → 손님 화면 사용 완료", async ({ page, browser, baseURL }, info) => {
  test.skip(info.project.name !== "pixel-7", "실제 기록이 남는 흐름 테스트는 한 기종만");
  test.skip(!existsSync(BINS) || !process.env.ADMIN_PASSCODE, "bins.local.json 또는 ADMIN_PASSCODE 없음");
  test.setTimeout(180_000);
  const bin = JSON.parse(readFileSync(BINS, "utf8")).bins.find((b: { id: string }) => b.id === "B01");

  // 인증 없이는 지갑·상인 API 막힘
  expect((await page.request.get("/api/wallet")).status()).toBe(401);
  expect((await page.request.get("/api/shop?s=S01")).status()).toBe(401);

  await openRewards(page.request); // 낮에 돌려도 점수를 주게
  // 1) 합류 → 두 개 찍기 → 수거함 인증(포인트 모으기)
  await page.goto("/join");
  await expect(page.getByTestId("join-page")).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
  await page.getByTestId("join-go").click();
  await expect(page).toHaveURL(/\/map$/);
  await page.getByTestId("tab-wallet").click();
  await expect(page.getByTestId("wallet-page")).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
  await expect(page.getByTestId("wallet-balance")).toContainText("0");
  await page.getByTestId("shop-open-S01").click();
  await expect(page.getByTestId("offer-S01-d1000")).toBeDisabled(); // 포인트 0 → 못 받음
  await expect(page.getByTestId("wallet-take")).toBeDisabled();
  await expect(page.getByTestId("wallet-next")).toContainText("50P 남았어요");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("wallet-sheet")).toHaveCount(0);
  for (const photo of [PHOTO, PHOTO2]) {
    await page.goto("/capture");
    await page.getByTestId("capture-input").setInputFiles(photo);
    await expect(page.getByTestId("result-card")).toBeVisible({ timeout: 45_000 });
    if (await page.getByTestId("candidates").isVisible()) await page.getByTestId("candidates").locator("button").first().click();
  }
  await page.goto(bin.path);
  await expect(page.getByTestId("bin-success")).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("bin-to-wallet").click();
  await expect(page).toHaveURL(/\/wallet$/);
  const wallet = page.getByTestId("wallet-page");
  await expect.poll(async () => Number(await wallet.getAttribute("data-balance")), { timeout: 20_000 }).toBeGreaterThanOrEqual(50);
  const before = Number(await wallet.getAttribute("data-balance"));

  // 2) 내가 켠 골목(방금 쓴 수거함 칸) 가게가 맨 앞 · 걷는 시간 · 사진이 뜸
  const first = page.getByTestId("wallet-shops").locator("li").first();
  await expect(first).toHaveAttribute("data-lit", "1");
  await expect(first).toContainText("내가 켠 골목");
  await expect(first).toContainText("걸어서");
  await expect.poll(() => first.locator("img").evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  await page.getByTestId("shop-filter-능동로13길").click();
  await expect(page.getByTestId("wallet-shops").locator("li")).toHaveCount(2);
  await page.getByTestId("shop-filter-lit").click();
  await expect(page.getByTestId("wallet-shops").locator('li[data-lit="0"]')).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("0-list.png") });

  // 2-0) 쿠폰 받기: 가게 → 아래 창에서 혜택 · 남는 포인트를 보고 받음 → 잔액 50 줄고 번호가 뜸
  await page.getByTestId("shop-open-S01").click();
  await expect(page.getByTestId("offer-S01-d1000")).toHaveAttribute("aria-checked", "true");
  await expect(page.getByTestId("wallet-sheet")).toContainText(`${before - 50}P가 남아요`);
  await page.screenshot({ path: info.outputPath("0-sheet.png") });
  await page.getByTestId("wallet-take").click();
  await expect(page.getByTestId("wallet-sheet")).toHaveCount(0);
  await expect(page.getByTestId("wallet-toast")).toContainText("쿠폰 받았다");
  await expect(wallet).toHaveAttribute("data-balance", String(before - 50));
  const card = page.locator('[data-testid="wallet-coupon"][data-status="active"]').first();
  const code = (await card.getAttribute("data-code"))!;
  expect(code).toMatch(/^[A-Z0-9]{6}$/);
  await expect(card.getByTestId("wallet-go")).toHaveAttribute("href", /^https:\/\/map\.kakao\.com\/link\/to\//);
  await page.screenshot({ path: info.outputPath("1-wallet.png") });

  // 2-1) 포인트보다 비싼 쿠폰은 서버가 거절(화면 버튼을 우회해도)
  const pricey = await page.evaluate(async () => {
    const tok = JSON.parse(localStorage.getItem("jupamin-auth") || "{}").access_token;
    const r = await fetch("/api/wallet", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${tok}` }, body: JSON.stringify({ shop: "S01", offer: "treat", request: crypto.randomUUID() }) });
    return r.status;
  });
  expect(pricey).toBe(before - 50 >= 150 ? 200 : 409);

  // 3) 상인 화면: 다른 가게 → 거절, 맞는 가게 → 사용 완료, 다시 → 거절
  const desk = await browser.newContext({ baseURL, viewport: { width: 1100, height: 900 } });
  const shop = await desk.newPage();
  await shop.goto("/shop?s=S02");
  await shop.getByTestId("shop-code").fill(process.env.ADMIN_PASSCODE!);
  await shop.getByTestId("shop-login").click();
  await expect(shop.getByTestId("shop-page")).toHaveAttribute("data-auth", "1");
  await expect(shop.getByTestId("shop-photo")).toHaveAttribute("src", "/shops/S02-s.webp");
  await shop.getByTestId("shop-input").fill(code);
  await shop.getByTestId("shop-redeem").click();
  await expect(shop.getByTestId("shop-result")).toContainText("다른 가게 쿠폰");
  await shop.getByTestId("shop-pick-S01").click();
  await expect(shop.getByTestId("shop-page")).toHaveAttribute("data-shop", "S01");
  await expect(shop.getByTestId("shop-page")).toHaveAttribute("data-stats", "S01"); // 그 가게 현황이 도착한 뒤
  const usedBefore = Number(await shop.getByTestId("shop-page").getAttribute("data-used"));
  // 손님 알림은 3.5초만 뜬다 — 사용 처리 전에 기다리기 시작
  const usedToast = expect(page.getByTestId("wallet-toast")).toContainText("사용 완료", { timeout: 45_000 });
  await shop.getByTestId("shop-input").fill(code.toLowerCase()); // 소문자로 넣어도 됨
  await shop.getByTestId("shop-redeem").click();
  await expect(shop.getByTestId("shop-result")).toHaveAttribute("data-ok", "1");
  await expect(shop.getByTestId("shop-result")).toContainText("1,000원 할인");
  await expect.poll(async () => Number(await shop.getByTestId("shop-page").getAttribute("data-used"))).toBe(usedBefore + 1);
  await shop.screenshot({ path: info.outputPath("2-shop.png") });
  await shop.getByTestId("shop-input").fill(code);
  await shop.getByTestId("shop-redeem").click();
  await expect(shop.getByTestId("shop-result")).toContainText("이미 쓴 쿠폰");

  // 4) 손님 화면: 가게가 처리하면 '사용 완료'로 바뀜
  await expect(page.locator(`[data-testid="wallet-coupon"][data-code="${code}"]`)).toHaveAttribute("data-status", "used", { timeout: 15_000 });
  await usedToast;

  // 5) 구청 대시보드: 골목으로 돌아간 쿠폰
  await shop.goto("/report/gu?p=night");
  await expect(shop.getByTestId("gu-page")).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
  expect(Number((await shop.getByTestId("gu-tile-coupons").innerText()).match(/\d+/)?.[0])).toBeGreaterThanOrEqual(1);
  await desk.close();
});
