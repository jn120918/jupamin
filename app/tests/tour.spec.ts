import { expect, test } from "@playwright/test";

// 둘러보기(/tour)에서 들어간 심사위원 브라우저에만 '둘러보기' 단추(components/TourBack, lib/tour.ts). 읽기만 한다(DB 에 쓰지 않음).
test.describe("둘러보기 단추", () => {
  test("/tour 를 연 브라우저: 구청 화면 위 띠에 단추, 누르면 /tour", async ({ page }) => {
    await page.goto("/tour");
    await expect(page.getByTestId("tour-page")).toBeVisible();
    await expect(page.getByTestId("tour-back")).toHaveCount(0); // 둘러보기 자신에는 없음
    await page.goto("/report/gu?demo=gu&p=all");
    const back = page.locator('[data-testid="tour-back"]:visible');
    await expect(back).toBeVisible();
    await expect(back).toHaveAttribute("href", "/tour");
    await expect(page.getByTestId("gu-back")).toHaveCount(0); // 시연 계정이면 '계정 고르기' 자리를 대신함
    await back.click();
    await expect(page).toHaveURL(/\/tour$/);
  });

  test("/tour 를 연 적 없는 브라우저: 단추 없음, '계정 고르기' 그대로", async ({ page }) => {
    await page.goto("/report/gu?demo=gu&p=all");
    await expect(page.getByTestId("gu-back")).toBeVisible();
    await expect(page.getByTestId("tour-back")).toHaveCount(0);
  });
});
