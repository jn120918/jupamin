import { expect, test } from "@playwright/test";
import { ADMIN, FIX } from "./helpers";

// 체험 수거함: 시연 주소로만 들어와 QR 카드가 없는 사람(본선 1차 투표 심사위원 등)도 줍기 → 수거함 → 칸 켜짐까지 해 본다.
// 행사 보상 시간이 열려 있을 때만 열린다(평소 밤엔 닫힘 — QR 인증을 지킴). 실제 익명 로그인 · Gemini 호출 · DB 기록이 일어나므로 한 기종만.

test("체험 수거함: QR 없이 줍기 → 수거함 → 칸 켜짐", async ({ page }, info) => {
  test.skip(info.project.name !== "pixel-7", "실제 기록이 남는 흐름 테스트는 한 기종만");
  test.setTimeout(150_000);

  // 1) 입장 → 크루
  await page.goto("/join");
  await expect(page.getByTestId("join-page")).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
  await page.getByTestId("join-go").click();
  await expect(page).toHaveURL(/\/map$/);

  // 행사 보상 시간이 닫혀 있으면 체험 수거함도 닫혀 있다 → 이 시험이 1시간 열고, 끝나면 다시 닫는다.
  // 이미 열려 있으면(본선 '24시간 열기' 등) 건드리지 않는다 — 다시 열면 24시간 창이 1시간으로 줄어 행사 날 칸 몫(EVENT_CELL)이 풀림.
  const before = (await (await page.request.get("/api/bins/try/verify")).json()) as { open: boolean };
  let opened = false;
  if (!before.open) {
    const closed = await page.evaluate(async () => {
      const tok = JSON.parse(localStorage.getItem("jupamin-auth") || "{}").access_token;
      const r = await fetch("/api/bins/try/verify", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${tok}` }, body: "{}" });
      return { status: r.status, code: ((await r.json()) as { code?: string }).code };
    });
    expect(closed).toEqual({ status: 403, code: "try_closed" });
    const r = await page.request.post("/api/admin/rules", { headers: { "x-admin-key": ADMIN }, data: { minutes: 60 } });
    expect(r.status(), "행사 보상 시간 열기").toBe(200);
    opened = true;
  }
  info.annotations.push({ type: "닫힘 확인", description: before.open ? "이미 열려 있어 건너뜀(행사 시간 그대로 둠)" : "닫혀 있음 확인 → 1시간 열고 끝나면 닫음" });
  try {
    expect(((await (await page.request.get("/api/bins/try/verify")).json()) as { open: boolean }).open).toBe(true);
    // 체험 수거함이 아닌 id 로는 묻지 못함
    expect((await page.request.get("/api/bins/B01/verify")).status()).toBe(404);

    // 2) 기다리는 줍기가 없으면 체험 단추도 없다
    await page.getByTestId("tab-scan").filter({ visible: true }).click();
    await expect(page.getByTestId("scan-pending")).toHaveAttribute("data-count", "0");
    await expect(page.getByTestId("scan-trial")).toHaveCount(0);

    // 3) 줍기 한 번 → 결과 카드
    await page.getByTestId("tab-capture").filter({ visible: true }).click();
    await page.getByTestId("capture-input").setInputFiles(FIX("recognize/cup_plastic_1.jpg"));
    await expect(page.getByTestId("result-card")).toBeVisible({ timeout: 45_000 });
    if (await page.getByTestId("candidates").isVisible()) await page.getByTestId("candidates").locator("button").first().click();

    // 4) QR 찍기 화면 → '체험 수거함에 넣기' → 수집 완료 · 체험 안내 · 칸 켜짐
    await page.getByTestId("tab-scan").filter({ visible: true }).click();
    await expect(page.getByTestId("scan-pending")).toHaveAttribute("data-count", "1", { timeout: 15_000 });
    await expect(page.getByTestId("scan-trial")).toBeVisible({ timeout: 15_000 });
    await page.getByTestId("scan-trial-info").click();
    await expect(page.getByTestId("scan-trial-info-pop")).toContainText("시연용 단추");
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("scan-trial-info-pop")).toHaveCount(0);
    await page.screenshot({ path: info.outputPath("1-scan-trial.png") });
    await page.getByTestId("scan-trial").click();
    await expect(page).toHaveURL(/\/bin\/try\?t=\d+/);
    await expect(page.getByTestId("bin-success")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("bin-trial")).toBeVisible();
    await expect(page.getByTestId("bin-success")).toContainText(/수거함 B0[1-4]/);
    await expect(page.getByTestId("bin-road")).toContainText("켜졌어요");
    await page.screenshot({ path: info.outputPath("2-bin-trial.png"), fullPage: true });

    // 5) 다시 넣어도 넣을 것이 없다(한 번에 다 넣음)
    await page.goto(`/bin/try?t=${Date.now()}`);
    await expect(page.getByTestId("bin-no-pending")).toBeVisible({ timeout: 30_000 });
  } finally {
    if (opened) await page.request.post("/api/admin/rules", { headers: { "x-admin-key": ADMIN }, data: { minutes: 0 } }); // 연 것만 다시 닫음
  }
});

test("체험 수거함: 로그인 없이는 못 넣는다", async ({ request }, info) => {
  test.skip(info.project.name !== "pixel-7", "한 기종만");
  const r = await request.post("/api/bins/try/verify", { data: {} });
  expect(r.status()).toBe(401);
});
