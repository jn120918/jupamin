import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

// 앱 안 '수거함 QR'로 같은 수거함을 연달아 찍기: 줍기 → QR → '또 줍기' → 줍기 → 같은 QR(행사장 박스에서 늘 일어나는 일).
// Next 가 지난 화면을 지우지 않고 숨겨 두었다 되살려도(cacheComponents) QR 찍기 화면이 '찾았음'에 멈추지 않고,
// 수거함 화면이 지난 결과를 보여 주지 않고 새로 인증하는지 본다(12.17. 고침: ScanView 가 가려질 때 초기화, 주소에 &n=시각).
// 화면 이동은 page.goto 가 아니라 앱 안 단추와 아래 탭으로 한다(goto 는 화면을 새로 만들어 이 문제를 못 잡음).
// 실제 익명 로그인 · Gemini 호출 · DB 기록이 남으므로 한 기종(pixel-7)에서만. 수거함 QR 그림은 ../bins/qr/(git 제외, 서명 포함)에서 읽는다.

const QR_DIR = path.join(process.cwd(), "..", "bins", "qr");
const FIX = (f: string) => path.join(process.cwd(), "tests", "fixtures", "recognize", f);

/** 촬영 화면에서 사진 한 장 → 새 결과 카드 */
async function shoot(page: Page, photo: string) {
  const card = page.getByTestId("result-card").filter({ visible: true });
  const before = (await card.count()) ? await card.first().getAttribute("data-pickup") : null;
  await page.getByTestId("capture-input").first().setInputFiles(FIX(photo));
  await expect(card.first()).toHaveAttribute("data-pickup", /.+/, { timeout: 45_000 });
  if (before) await expect(card.first()).not.toHaveAttribute("data-pickup", before, { timeout: 45_000 });
  const cands = page.getByTestId("candidates").filter({ visible: true });
  if (await cands.count()) await cands.locator("button").first().click();
}

test("같은 수거함 QR 을 앱 안에서 두 번 찍어도 매번 새로 인증", async ({ page }, info) => {
  test.skip(info.project.name !== "pixel-7", "실제 기록이 남는 흐름 테스트는 한 기종만");
  const qr = existsSync(QR_DIR) ? readdirSync(QR_DIR).find((f) => f.startsWith("B02_")) : undefined;
  test.skip(!qr, "bins/qr/B02_*.png 없음 — python -I pipeline/make_qr.py 먼저");
  test.setTimeout(180_000);
  const posts: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && r.url().includes("/api/bins/B02/verify")) posts.push(r.url());
  });

  await page.goto("/join");
  await expect(page.getByTestId("join-page")).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
  await page.getByTestId("join-go").click();
  await expect(page).toHaveURL(/\/map$/);
  await page.getByTestId("tab-capture").filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/\/capture$/);

  for (const [k, photo] of [[1, "can_soda_1.jpg"], [2, "cup_plastic_1.jpg"]] as const) {
    if (k > 1) {
      await page.locator('a[href="/capture"]', { hasText: "또 줍기" }).filter({ visible: true }).first().click();
      await expect(page).toHaveURL(/\/capture$/);
    }
    await shoot(page, photo);
    await page.getByTestId("tab-scan").filter({ visible: true }).first().click();
    await expect(page).toHaveURL(/\/scan$/);
    const scan = page.getByTestId("scan-page").filter({ visible: true });
    await expect(scan).toHaveAttribute("data-found", ""); // 지난번 '수거함 B02 · 정화하러 가요'에 멈춰 있지 않음
    await scan.getByTestId("scan-input").setInputFiles(path.join(QR_DIR, qr!)); // 카메라 대신 QR 카드 사진
    await expect(page).toHaveURL(/\/bin\/B02\?t=[^&]+&n=\d+/, { timeout: 20_000 });
    await expect.poll(() => posts.length, { timeout: 20_000 }).toBe(k); // 두 번째도 서버에 새로 인증
    await expect(page.getByTestId("bin-success").filter({ visible: true })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("bin-items").filter({ visible: true })).toHaveAttribute("data-count", "1"); // 방금 넣은 1개(지난 결과 아님)
  }
  await page.screenshot({ path: info.outputPath("bin-second.png") });
});
