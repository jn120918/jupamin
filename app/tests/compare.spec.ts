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

test("휴대폰: 상단 줄은 줄을 바꿔 단추를 모두 보인다(옆으로 밀지 않음)", async ({ page }) => {
  // 360~390px 화면 안에 단추가 다 들어오는가(오른쪽으로 잘려 '전체'나 CSV·인쇄가 안 보이던 일이 있었다)
  const inView = async (loc: ReturnType<typeof page.getByTestId>, width: number, name: string) => {
    const b = await loc.boundingBox();
    expect(b, name).not.toBeNull();
    expect(b!.x, name).toBeGreaterThanOrEqual(0);
    expect(b!.x + b!.width, `${name} @${width}px`).toBeLessThanOrEqual(width + 0.5);
  };
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/report/gu?demo=gu&p=month");
    await expect(page.getByTestId("gu-page")).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
    for (const t of ["gu-period-weekend", "gu-period-night", "gu-period-month", "gu-period-all", "gu-area-kondae", "gu-area-ttukseom", "gu-csv"]) await inView(page.getByTestId(t), width, t);
    await inView(page.getByRole("button", { name: "인쇄" }), width, "인쇄");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);

    await page.goto("/report/brand?demo=coca-cola&p=month");
    await expect(page.getByTestId("report-users")).toBeVisible({ timeout: 30_000 });
    for (const t of ["report-period-month", "report-period-night", "report-period-all", "company-nav-report", "company-nav-bounty", "company-nav-gold"]) await inView(page.getByTestId(t), width, t);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  }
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
  await expect(page.getByTestId("report-partner")).toHaveCount(0); // 가상 기업이라 실제 기업 공개 활동 칸은 없음(12.19.)
});
