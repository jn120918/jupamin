// 발표용 화면: 5분 레이드를 실제로 열고 크루 3팀이 수거함 3곳을 치우는 동안 전광판·맵을 찍는다 → docs/screens/live/
//   pnpm tsx scripts/capture-raid.ts [주소]     운영 DB 에 레이드 1판·크루 3팀·줍기 6건이 남는다. 진행 중 레이드가 있으면 끝내므로 시연 중엔 돌리지 말 것.
import { readFileSync } from "node:fs";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { chromium, type Page } from "@playwright/test";

loadEnvConfig(path.resolve(process.cwd(), ".."), false, { info: () => {}, error: console.error });
const BASE = process.argv[2] || "https://jupamin.vercel.app";
const OUT = path.join(process.cwd(), "..", "docs", "screens", "live");
const headers = { "x-admin-key": process.env.ADMIN_PASSCODE! };
const bins = JSON.parse(readFileSync(path.join(process.cwd(), "..", "bins", "bins.local.json"), "utf8")).bins as { id: string; path: string }[];
const FIX = (f: string) => path.join(process.cwd(), "tests", "fixtures", f);
const PLAY: [string, string[]][] = [
  ["B01", ["abuse/demo_can.jpg", "abuse/demo_cup.jpg"]],
  ["B02", ["abuse/demo_box.jpg", "recognize/lighter_1.jpg"]],
  ["B03", ["abuse/demo_cup.jpg", "recognize/cup_paper_0.jpg"]],
];

async function main() {
  const br = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const desk = await br.newContext({ viewport: { width: 1920, height: 1080 } });
  const raid = (await (await desk.request.post(`${BASE}/api/admin/raids`, { headers, data: { name: "본선 미니 레이드", minutes: 5, start: true } })).json()) as { id: string };
  try {
    const stage = await desk.newPage();
    await stage.goto(`${BASE}/stage/${raid.id}`);
    await stage.waitForSelector('[data-testid="stage-page"][data-ready="1"][data-live="1"]', { timeout: 60_000 });
    const phones: Page[] = [];
    for (let i = 0; i < PLAY.length; i++) {
      const c = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
      const p = await c.newPage();
      await p.goto(`${BASE}/join`);
      await p.waitForSelector('[data-testid="join-page"][data-ready="1"]', { timeout: 30_000 });
      phones.push(p);
    }
    await Promise.all(
      PLAY.map(async ([, photos], i) => {
        for (const f of photos) {
          await phones[i].goto(`${BASE}/capture`);
          await phones[i].getByTestId("capture-input").setInputFiles(FIX(f));
          await phones[i].waitForSelector('[data-testid="result-card"]', { timeout: 60_000 });
        }
      }),
    );
    for (let i = 0; i < PLAY.length; i++) {
      await phones[i].goto(BASE + bins.find((b) => b.id === PLAY[i][0])!.path);
      await phones[i].waitForSelector('[data-testid="bin-success"]', { timeout: 30_000 });
      await stage.waitForTimeout(i === 2 ? 900 : 3500);
      if (i === 2) await stage.screenshot({ path: path.join(OUT, "stage_clear.png") });
    }
    await stage.waitForTimeout(4500);
    await stage.screenshot({ path: path.join(OUT, "stage_live.png") });
    await phones[0].goto(`${BASE}/map`);
    await phones[0].waitForSelector('[data-testid="map-page"][data-ready="1"]', { timeout: 45_000 });
    await phones[0].waitForTimeout(6000);
    await phones[0].screenshot({ path: path.join(OUT, "map_raid.png") });
  } finally {
    await desk.request.post(`${BASE}/api/admin/raids/${raid.id}`, { headers, data: { action: "end" } });
  }
  const end = await desk.newPage();
  await end.goto(`${BASE}/stage/${raid.id}`);
  await end.waitForTimeout(7000);
  await end.screenshot({ path: path.join(OUT, "stage_end.png"), animations: "disabled" });
  await br.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
