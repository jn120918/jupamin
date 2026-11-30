// 기획안·발표 덱에 넣을 실제 작동 화면 찍기 → docs/screens/live/*.png
//   pnpm tsx scripts/capture-screens.ts [주소]     기본 https://jupamin.vercel.app
// 한 사람이 한 바퀴 도는 순서로 찍는다: 맵 → 촬영 인식 → 수거함 인증 → 쿠폰 → 상인 화면 → 구청·기업 화면.
// 인식 사진은 생성형 AI 로 만든 빈 캔(tests/fixtures/abuse/demo_can*.jpg). 운영 DB 에 크루 1팀·줍기 3건·쿠폰 1장이 남는다.
import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { chromium, devices, type Page } from "@playwright/test";

loadEnvConfig(path.resolve(process.cwd(), ".."), false, { info: () => {}, error: console.error });
const BASE = process.argv[2] || "https://jupamin.vercel.app";
const OUT = path.join(process.cwd(), "..", "docs", "screens", "live");
const ADMIN = process.env.ADMIN_PASSCODE!;
const bins = JSON.parse(readFileSync(path.join(process.cwd(), "..", "bins", "bins.local.json"), "utf8")).bins as { id: string; path: string }[];
const bin = (id: string) => BASE + bins.find((b) => b.id === id)!.path;
const FIX = (f: string) => path.join(process.cwd(), "tests", "fixtures", f);
const shot = (p: Page, name: string, full = false) => p.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: full });

async function main() {
  mkdirSync(OUT, { recursive: true });
  // 촬영 화면의 3D 가 제대로 나오게 실제 그래픽 장치로(소프트웨어 렌더러면 가벼운 효과만 나온다)
  const br = await chromium.launch({ channel: "chromium", args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
  const ph = await br.newContext({ ...devices["iPhone 14"], defaultBrowserType: undefined, viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 } as never);
  const desk = await br.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await ph.request.post(`${BASE}/api/admin/rules`, { headers: { "x-admin-key": ADMIN }, data: { minutes: 60 } });
  const p = await ph.newPage();
  await p.goto(`${BASE}/join`);
  await p.waitForSelector('[data-testid="join-page"][data-ready="1"]', { timeout: 30_000 });
  await p.waitForTimeout(800);
  await shot(p, "join");

  // 줍기 3개
  for (const [i, f] of ["abuse/demo_can.jpg", "abuse/demo_cup.jpg", "abuse/demo_box.jpg"].entries()) {
    await p.goto(`${BASE}/capture`);
    await p.waitForTimeout(i ? 1500 : 5000);
    if (i === 0) await shot(p, "capture_aim");
    await p.getByTestId("capture-input").setInputFiles(FIX(f));
    if (i === 0) {
      await p.waitForSelector('[data-testid="capture-page"][data-stage="caught"]', { timeout: 45_000 });
      await p.waitForTimeout(1250); // 부적이 감기고 이름이 뜬 순간
      await shot(p, "capture_seal");
    }
    await p.waitForSelector('[data-testid="result-card"], [data-testid="capture-fail"]', { timeout: 45_000 });
    await p.waitForTimeout(1200);
    console.log(f, await p.getByTestId("result-card").innerText().catch(() => "실패"));
    if (await p.getByTestId("candidates").isVisible().catch(() => false)) await p.getByTestId("candidates").locator("button").first().click();
    if (i === 0) await shot(p, "capture");
  }
  // 수거함
  await p.goto(bin("B02"));
  await p.waitForSelector('[data-testid="bin-success"]', { timeout: 30_000 });
  await p.waitForTimeout(4500);
  await shot(p, "bin", true);
  await shot(p, "bin_top");
  // 맵
  await p.goto(`${BASE}/map`);
  await p.waitForSelector('[data-testid="map-page"][data-ready="1"]', { timeout: 45_000 });
  await p.waitForTimeout(5000);
  await shot(p, "map");
  await p.goto(`${BASE}/dex`);
  await p.waitForTimeout(3500);
  await shot(p, "dex");
  // 쿠폰
  await p.goto(`${BASE}/wallet`);
  await p.waitForSelector('[data-testid="wallet-page"][data-ready="1"]', { timeout: 20_000 });
  await shot(p, "wallet_list");
  await p.getByTestId("shop-open-S03").click();
  await p.waitForTimeout(900);
  await shot(p, "wallet_sheet");
  await p.getByTestId("wallet-take").click();
  await p.waitForSelector('[data-testid="wallet-coupon"]', { timeout: 20_000 });
  await p.waitForTimeout(4500);
  await shot(p, "wallet");
  const code = await p.locator('[data-testid="wallet-coupon"]').first().getAttribute("data-code");

  // 상인 · 구청 · 기업 · 운영
  const d = await desk.newPage();
  await d.goto(`${BASE}/shop?s=S03`);
  await d.evaluate((c) => sessionStorage.setItem("jupamin-admin", c), ADMIN);
  await d.reload();
  await d.waitForSelector('[data-testid="shop-page"][data-stats="S03"]', { timeout: 20_000 });
  await d.getByTestId("shop-input").fill(code!);
  await d.getByTestId("shop-redeem").click();
  await d.waitForSelector('[data-testid="shop-result"][data-ok="1"]', { timeout: 20_000 });
  await d.waitForTimeout(1500);
  await shot(d, "shop");
  await p.waitForTimeout(6000);
  await shot(p, "wallet_used");
  await d.goto(`${BASE}/report/gu?p=month`);
  await d.waitForSelector('[data-testid="gu-page"][data-ready="1"]', { timeout: 30_000 });
  await d.waitForTimeout(3500);
  await shot(d, "gu");
  await d.getByTestId("gu-tile-coupons").screenshot({ path: path.join(OUT, "gu_tile.png") });
  await shot(d, "gu_full", true);
  await d.goto(`${BASE}/report/brand`);
  await d.waitForTimeout(6000);
  await shot(d, "brand");
  await d.goto(`${BASE}/admin`);
  await d.waitForTimeout(5000);
  await shot(d, "admin", true);
  await d.goto(`${BASE}/risk`);
  await d.waitForTimeout(7000);
  await shot(d, "risk");
  await d.setViewportSize({ width: 1920, height: 1080 });
  await d.goto(`${BASE}/stage`);
  await d.waitForTimeout(8000);
  await shot(d, "stage");
  await ph.request.post(`${BASE}/api/admin/rules`, { headers: { "x-admin-key": ADMIN }, data: { minutes: 0 } });
  await br.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
