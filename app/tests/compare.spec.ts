// 기업·구청 화면: 지난 기간과 비교(▲▼) · 구청 '기동대에 보내기' · 휴대폰 상단 줄. 읽기만 하는 시험이라 운영 주소에서도 돌릴 수 있다.
import { test, expect } from "@playwright/test";

// 공유 창·클립보드는 시험에서 띄우지 않고, 보낸 글만 window.__sent 에 남긴다
const stubSend = () => {
  const w = window as unknown as { __sent: string | null };
  w.__sent = null;
  Object.defineProperty(navigator, "share", { configurable: true, value: async (d: { text: string }) => void (w.__sent = d.text) });
  if (navigator.clipboard) Object.defineProperty(navigator.clipboard, "writeText", { configurable: true, value: async (t: string) => void (w.__sent = t) });
};

test("구청: 이번 달은 지난달과 비교하고, 동선을 기동대에 보낸다", async ({ page }) => {
  await page.addInitScript(stubSend);
  await page.goto("/report/gu?demo=gu&p=month");
  const main = page.getByTestId("gu-page");
  await expect(main).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
  await expect(page.getByTestId("gu-compare")).toContainText("지난달 같은 기간");
  await expect(page.getByTestId("gu-delta-collected")).toContainText("지난달");

  const route = Number(await page.getByTestId("gu-map").getAttribute("data-route"));
  if (route) {
    await page.getByTestId("gu-send").click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { __sent: string | null }).__sent)).toContain("[청결기동대 출동]");
    const sent = (await page.evaluate(() => (window as unknown as { __sent: string }).__sent)) ?? "";
    expect(sent).toContain(`동선 ${route}곳`);
    expect(sent).toContain("/report/gu");
  } else await expect(page.getByTestId("gu-send")).toHaveCount(0);

  // 전체 기간은 비교하지 않는다
  await page.getByTestId("gu-period-all").click();
  await expect(main).toHaveAttribute("data-period", "all");
  await expect(main).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
  await expect(page.getByTestId("gu-compare")).toHaveCount(0);
});

test("기업: 이번 달은 지난달과 비교하고, 참여 청년 수를 보인다", async ({ page }) => {
  await page.goto("/report/brand?demo=coca-cola&p=month");
  await expect(page.getByTestId("report-users")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("report-compare")).toContainText("지난달 같은 기간");
  await expect(page.getByTestId("report-delta-count")).toContainText("지난달");
});

test("휴대폰: 상단 줄은 한 줄로 두고 옆으로 민다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/report/gu?demo=gu&p=month");
  await expect(page.getByTestId("gu-page")).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
  const h = await page.getByTestId("gu-period-all").evaluate((el) => (el.closest(".overflow-x-auto") as HTMLElement).getBoundingClientRect().height);
  expect(h).toBeLessThan(60); // 줄바꿈하면 4줄(약 170px)이 된다
});

test("탭: 구청은 출동 계획 · 분석·효과, 기업은 회수 현황 · 다음 캠페인", async ({ page }) => {
  await page.goto("/report/gu?demo=gu&p=all");
  await expect(page.getByTestId("gu-page")).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
  await expect(page.getByTestId("gu-plan")).toBeVisible();
  await expect(page.getByTestId("gu-hours")).toBeHidden();
  await page.getByTestId("gu-tab-stats").click();
  await expect(page.getByTestId("gu-hours")).toBeVisible();
  await expect(page.getByTestId("gu-plan")).toBeHidden();

  await page.goto("/report/brand?demo=coca-cola&p=all");
  await expect(page.getByTestId("report-recent")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("report-quest")).toBeHidden();
  await page.getByTestId("report-tab-next").click();
  await expect(page.getByTestId("report-quest")).toBeVisible();
  await expect(page.getByTestId("report-partner")).toBeVisible();
});
