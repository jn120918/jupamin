import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { openRewards } from "./helpers";

// 핵심 흐름: 접속 → 크루 → 촬영 2개 → AI 인식 → 수거함 인증 한 번에 2개 → 칸 밝힘 → 중복 막힘 → 도감(세트·보너스)
// 실제 익명 로그인 · Gemini 호출 · DB 기록이 일어나므로 한 기종(pixel-7)에서만 돈다.
// 수거함 경로는 pipeline/make_qr.py 가 만든 ../bins/bins.local.json(git 제외, 서명 포함)에서 읽는다.

const BINS = path.join(process.cwd(), "..", "bins", "bins.local.json");
const PHOTO = path.join(process.cwd(), "tests", "fixtures", "recognize", "can_soda_1.jpg");
const PHOTO2 = path.join(process.cwd(), "tests", "fixtures", "recognize", "cup_plastic_1.jpg");
const CAN = /캔/;

test.beforeEach(async ({ context, baseURL }) => {
  const token = process.env.VERCEL_OIDC_TOKEN;
  if (!token || !baseURL || !process.env.E2E_BASE_URL) return;
  const origin = new URL(baseURL).origin;
  await context.route(`${origin}/**`, (route) =>
    route.continue({ headers: { ...route.request().headers(), "x-vercel-trusted-oidc-idp-token": token } }),
  );
});

test("접속 → 촬영 → 인식 → 수거함 인증 → 칸 밝힘", async ({ page }, info) => {
  test.skip(info.project.name !== "pixel-7", "실제 기록이 남는 흐름 테스트는 한 기종만");
  test.skip(!existsSync(BINS), "bins/bins.local.json 없음 — python -I pipeline/make_qr.py 먼저");
  test.setTimeout(150_000);
  const bin = JSON.parse(readFileSync(BINS, "utf8")).bins.find((b: { id: string }) => b.id === "B01");

  // 1) QR 진입 → 익명 로그인 → 크루 자동 생성
  await openRewards(page.request); // 낮에 돌려도 점수를 주게(어뷰징 대책: 보상 시간)
  await page.goto("/join");
  await expect(page.getByTestId("join-page")).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
  const crew = (await page.getByTestId("join-crew").innerText()).trim();
  expect(crew.length).toBeGreaterThan(2);
  await page.screenshot({ path: info.outputPath("1-join.png") });
  await page.getByTestId("join-go").click();
  await expect(page).toHaveURL(/\/map$/);
  await expect(page.getByTestId("crew-name")).toContainText(crew);

  // 2) 촬영 → 서버 인식(Gemini) → 결과 카드 + '버리기 인증 남음'
  await page.getByTestId("tab-capture").click();
  await page.getByTestId("capture-input").setInputFiles(PHOTO);
  await expect(page.getByTestId("result-card")).toBeVisible({ timeout: 45_000 });
  if (await page.getByTestId("candidates").isVisible()) await page.getByTestId("candidate-can_soda").click();
  await expect(page.getByTestId("item-name")).toHaveText(CAN);
  await expect(page.getByTestId("pending-bar")).toBeVisible();
  // 처음 보는 사용자 → 도감에 없던 칸이라 '새 도감 +20P'
  await expect(page.getByTestId("new-badge")).toContainText("+20P");
  // 줍깨비: 호리병으로 잡기 연출 · 결과 카드엔 흑백(아직 정화 전)
  await expect(page.getByTestId("capture-catch")).toBeAttached();
  await expect(page.getByTestId("result-kkaebi")).toHaveAttribute("data-look", "lost");
  await page.screenshot({ path: info.outputPath("2-capture.png") });

  // 2-1) 후보 밖 품목(★★★ 라이터)으로 몰래 고치기 → 거절
  const pickupId = await page.getByTestId("result-card").getAttribute("data-pickup");
  const patch = await page.evaluate(async (id) => {
    const tok = JSON.parse(localStorage.getItem("jupamin-auth") || "{}").access_token;
    const r = await fetch(`/api/pickups/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json", authorization: `Bearer ${tok}` },
      body: JSON.stringify({ item: "lighter" }),
    });
    return r.status;
  }, pickupId);
  expect(patch).toBe(404);

  // 2-2) 하나 더 주워 찍기 → 버리기 인증 대기 2개(수거함 QR 은 한 번만)
  await page.getByTestId("capture-input").setInputFiles(PHOTO2);
  await expect(page.getByTestId("result-card")).not.toHaveAttribute("data-pickup", pickupId!, { timeout: 45_000 });
  await expect(page.getByTestId("result-card")).toBeVisible({ timeout: 45_000 });
  if (await page.getByTestId("candidates").isVisible()) await page.getByTestId("candidates").locator("button").first().click();
  await expect(page.getByTestId("pending-count")).toHaveText("2", { timeout: 10_000 });

  // 3) 수거함 QR(서명 링크) 한 번 → 2개 모두 수집 완료 · 둘 다 새 도감(계열 점수 + 20P)
  const verified = page.waitForResponse((r) => r.url().includes(`/api/bins/`) && r.request().method() === "POST");
  await page.goto(bin.path);
  await expect(page.getByTestId("bin-success")).toBeVisible({ timeout: 30_000 });
  // 인파 보너스: 서버가 그때 건대입구역 혼잡도로 정한 배수(1 · 1.5 · 2) — 1보다 크면 띠와 품목별 '인파 +N'
  const vj = (await (await verified).json()) as { crowd: { mult: number }; items: { crowdExtra: number }[] };
  expect([1, 1.5, 2]).toContain(vj.crowd.mult);
  if (vj.crowd.mult > 1) {
    await expect(page.getByTestId("bin-crowd")).toContainText(`×${vj.crowd.mult}`);
    expect(vj.items.every((it) => it.crowdExtra > 0)).toBe(true);
  } else {
    await expect(page.getByTestId("bin-crowd")).toHaveCount(0);
    expect(vj.items.every((it) => it.crowdExtra === 0)).toBe(true);
  }
  // 손 씻는 곳: 수거함 칸에서 밤에 연 가장 가까운 공중화장실 + 길찾기(카카오맵)
  await expect(page.getByTestId("bin-wash")).toBeVisible({ timeout: 10_000 });
  expect(Number(await page.getByTestId("bin-wash").getAttribute("data-dist"))).toBeLessThan(400);
  await expect(page.getByTestId("bin-wash-go")).toHaveAttribute("href", /^https:\/\/map\.kakao\.com\/link\/to\//);
  await expect(page.getByTestId("bin-road")).toContainText(bin.label);
  await expect(page.getByTestId("bin-items")).toHaveAttribute("data-count", "2");
  await expect(page.locator('[data-testid="bin-item"][data-new="1"]')).toHaveCount(2);
  // 도깨비 대장 '뚝딱' → 줍깨비가 컬러로 정화
  await expect(page.getByTestId("bin-guide")).toBeVisible();
  await expect(page.getByTestId("bin-kkaebi").first()).toHaveAttribute("data-look", "pure", { timeout: 10_000 });
  expect(Number((await page.getByTestId("bin-points").innerText()).replace(/\D/g, ""))).toBeGreaterThanOrEqual(60);
  // 골목 사진(AI 연출): 골목 한 장이 정화한 골목 수만큼의 단계(1~4)까지 밝아지고, 골목 4곳 중 이 골목이 정화로 표시
  const photo = page.getByTestId("bin-alley-photo");
  const level = (await photo.getAttribute("data-target"))!;
  expect(Number(level)).toBeGreaterThanOrEqual(1);
  await expect(photo).toHaveAttribute("data-level", level, { timeout: 5_000 });
  await expect(page.locator(`[data-testid="bin-alley-road"][data-bin="${bin.id}"]`)).toHaveAttribute("data-clean", "1");
  expect(Number(await page.getByTestId("bin-alley").getAttribute("data-clean"))).toBeGreaterThanOrEqual(1);
  await expect.poll(() => photo.locator("img").evaluateAll((imgs) => imgs.every((i) => (i as HTMLImageElement).naturalWidth > 0))).toBe(true);
  await page.waitForTimeout(2200); // 단계 전환이 끝난 화면
  await page.screenshot({ path: info.outputPath("3-bin.png") });

  // 4) 반딧불 맵: 그 칸이 연두(lit-fill)로 켜짐
  await page.getByTestId("bin-to-map").click();
  await expect(page).toHaveURL(new RegExp(`/map\\?lit=${bin.cell_id}`));
  await expect(page.getByTestId("map-page")).toHaveAttribute("data-ready", "1", { timeout: 45_000 });
  await expect(page.getByTestId("lit-toast")).toBeVisible();
  await expect
    .poll(
      () =>
        page.evaluate((cell) => {
          const m = (window as unknown as { __jupaminMap?: { queryRenderedFeatures: (o: object) => { properties: { id: string } }[] } }).__jupaminMap;
          return !!m?.queryRenderedFeatures({ layers: ["lit-fill"] }).some((f) => f.properties.id === cell);
        }, bin.cell_id),
      { timeout: 20_000 },
    )
    .toBe(true);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: info.outputPath("4-map-lit.png") });

  // 5) 같은 QR 한 번 더 → 인증할 줍기 없음(중복 막힘)
  await page.goto(bin.path);
  await expect(page.getByTestId("bin-no-pending")).toBeVisible({ timeout: 30_000 });

  // 6) 도감: 캔·컵 품목이 '수집' · 계열(세트)별 진행
  await page.goto("/dex");
  await expect(page.getByTestId("dex-page")).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
  expect(Number(await page.getByTestId("dex-page").getAttribute("data-collected"))).toBeGreaterThanOrEqual(2);
  await expect(page.getByTestId("dex-page")).toHaveAttribute("data-total", "32");
  expect(Number(await page.getByTestId("dex-set-can").getAttribute("data-got"))).toBeGreaterThanOrEqual(1);
  await expect(page.getByTestId("dex-rules")).toContainText("세트 완성 +50P");
  await expect(page.locator('[data-testid^="dex-cell-can_"][data-state="collected"]').first().getByTestId("dex-cell-kkaebi")).toHaveAttribute("data-look", "pure");
  const canCell = page.locator('[data-testid^="dex-cell-can_"][data-state="collected"]').first();
  await expect(canCell).toBeVisible();
  // 아직 못 모은 일반 품목은 이름이 흐리게 보이고, 희귀 ★★★(라이터)는 '?'로 숨김
  await expect(page.getByTestId("dex-cell-tissue")).toContainText("휴지");
  await expect(page.getByTestId("dex-cell-lighter")).not.toContainText("라이터");
  await page.screenshot({ path: info.outputPath("5-dex.png") });

  // 6-1) 칸 상세: 수집 기록(골목 · 수거함 · 사진)
  await canCell.locator("button").click();
  const sheet = page.getByTestId("dex-sheet");
  await expect(sheet).toBeVisible();
  await expect(sheet.getByTestId("dex-sheet-summary")).toContainText("수집 1회");
  await expect(sheet.locator('[data-testid="dex-record"][data-status="collected"]')).toContainText(bin.label);
  await expect(sheet.locator('[data-testid="dex-record"][data-status="collected"]')).toContainText("보너스 +20");
  await expect(sheet.locator('[data-testid="dex-record"] img')).toBeVisible({ timeout: 10_000 });
  await page.screenshot({ path: info.outputPath("6-dex-sheet.png") });
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await page.getByTestId("dex-cell-lighter").locator("button").click();
  await expect(page.getByTestId("dex-sheet-empty")).toContainText("희귀");
  await expect(page.getByTestId("dex-sheet")).not.toContainText("라이터");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("dex-sheet")).toBeHidden();
});

test("서명이 틀린 수거함 링크는 거절", async ({ page }, info) => {
  test.skip(info.project.name !== "pixel-7", "한 기종만");
  await page.goto("/bin/B01?t=000000000000000000000000");
  await expect(page.getByTestId("bin-error")).toBeVisible({ timeout: 30_000 });
});
