import { expect, test, type Page } from "@playwright/test";

// 골목 수배서(반딧불 맵에서 칸 → '수배서 펼치기').
// 켜진 칸과 잡힌 깨비는 가짜 자료로 정해 둔다(운영 DB 줍기 기록이 바뀌어도 같은 화면). 입장(익명 크루)만 실제로 남는다.
// ① 퀘스트의 '제일 지저분한 골목'이 수배서에서도 1위 소굴 ② 켜진 칸은 서열 대신 정화 기록, 도깨비불은 다 꺼짐 ③ 출동 · 쿠폰 단추는 내리지 않아도 보임(작은 휴대폰 포함)

const LIT = "K99_78"; // 건대 위험 기본값 1위 칸(수거함 B01 자리) → 켜 둠
const NEXT = "K101_76"; // 1위가 켜지면 아직 안 치운 소굴 1위(같은 동일로22길)

type MapLike = {
  jumpTo: (o: { center: [number, number] }) => void;
  panBy: (o: [number, number], a: { animate: boolean }) => void;
  project: (c: [number, number]) => { x: number; y: number };
  getContainer: () => HTMLElement;
};

test.beforeEach(async ({ page }) => {
  await page.route("**/rest/v1/rpc/lit_cells", (r) => r.fulfill({ json: [{ cell_id: LIT, pickups: 12, last_at: new Date().toISOString() }] }));
  await page.route("**/rest/v1/rpc/cell_items", (r) =>
    r.fulfill({
      json: [
        { item: "can_soda", n: 9 },
        { item: "can_beer", n: 3 },
      ],
    }),
  );
});

/** 지도에서 그 칸을 누른다: 칸을 위 퀘스트 카드와 아래 골목 카드 사이로 옮긴 뒤 그 자리를 누름 */
async function tapCell(page: Page, id: string) {
  const geo = (await (await page.request.get("/data/risk.geojson")).json()) as { features: { properties: { id: string }; geometry: { coordinates: number[][][] } }[] };
  const ring = geo.features.find((f) => f.properties.id === id)!.geometry.coordinates[0].slice(0, -1);
  const c: [number, number] = [ring.reduce((a, p) => a + p[0], 0) / ring.length, ring.reduce((a, p) => a + p[1], 0) / ring.length];
  const top = (await page.getByTestId("quest-card").boundingBox())!;
  const peek = await page.getByTestId("cell-peek").boundingBox();
  const y = (top.y + top.height + (peek ? peek.y : page.viewportSize()!.height - 80)) / 2;
  const pt = await page.evaluate(
    ([c, y]) => {
      const m = (window as unknown as { __jupaminMap: MapLike }).__jupaminMap;
      const r = m.getContainer().getBoundingClientRect();
      m.jumpTo({ center: c });
      m.panBy([0, r.top + m.project(c).y - y], { animate: false });
      const p = m.project(c);
      return { x: r.left + p.x, y: r.top + p.y };
    },
    [c, y] as const,
  );
  await page.waitForTimeout(300);
  await page.mouse.click(pt.x, pt.y);
}

test("수배서: 퀘스트 골목이 1위 소굴, 켜진 칸은 정화 기록, 단추는 늘 보임", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/join");
  await expect(page.getByTestId("join-page")).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
  await page.getByTestId("join-go").click();
  await expect(page).toHaveURL(/\/map$/);
  const map = page.getByTestId("map-page");
  await expect(map).toHaveAttribute("data-ready", "1", { timeout: 45_000 });
  await expect(map).toHaveAttribute("data-lit", "1");

  // ① 퀘스트 골목을 누르면 '제일 큰 소굴'(1위 칸이 켜져 있어도 — 서열은 아직 안 치운 소굴끼리)
  await page.getByTestId("map-hint").click();
  const peek = page.getByTestId("cell-peek");
  await expect(peek).toHaveAttribute("data-cell", NEXT);
  await expect(peek).toHaveAttribute("data-lit", "0");
  await expect(page.getByTestId("quest-card")).toContainText(`${await page.getByTestId("cell-road").innerText()} 쪽이 제일 지저분해요`);
  await expect(page.getByTestId("cell-sum")).toContainText("건대 제일 큰 소굴");
  await page.getByTestId("cell-open").click();
  await expect(page.getByTestId("wanted-poster")).toHaveAttribute("data-lit", "0");
  await expect(page.getByTestId("wanted-rank")).toContainText("건대 제일 큰 소굴");
  await expect(page.getByTestId("wanted-fire").getByTestId("flames")).not.toHaveAttribute("data-n", "0");
  await expect(page.getByTestId("wanted-lit")).toHaveCount(0);
  // ③ 출동 단추는 창 아래에 붙어 있어 내리지 않아도 보임
  const go = page.getByTestId("wanted-go");
  await expect(go).toContainText("이 골목으로 출동");
  await expect(go).toBeInViewport({ ratio: 1 });
  await expect(page.getByTestId("wanted-coupon")).toHaveCount(0);
  // ⓘ 출처에 수집 기간 · Esc 는 말풍선만 닫고(수배서는 그대로), 한 번 더 누르면 수배서가 닫힘
  await page.getByTestId("wanted-info").click();
  await expect(page.getByTestId("wanted-info-pop")).toContainText("2026.10.1.~10.31.");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("wanted-info-pop")).toHaveCount(0);
  await expect(page.getByTestId("wanted")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("wanted")).toHaveCount(0);

  // ② 켜진 칸: 서열 대신 정화 기록, 도깨비불은 다 꺼짐, 대장은 가장 많이 잡힌 깨비
  await tapCell(page, LIT);
  await expect(peek).toHaveAttribute("data-cell", LIT);
  await expect(peek).toHaveAttribute("data-lit", "1");
  await expect(page.getByTestId("cell-sum")).toContainText("정화 완료 · 12번 퇴치");
  await page.getByTestId("cell-open").click();
  await expect(page.getByTestId("wanted-poster")).toHaveAttribute("data-lit", "1");
  await expect(page.getByTestId("wanted-boss")).toHaveText("대장 톡깨비");
  await expect(page.getByTestId("wanted-fire").getByTestId("flames")).toHaveAttribute("data-n", "0");
  await expect(page.getByTestId("wanted-fire")).toContainText("다 꺼졌소");
  await expect(page.getByTestId("wanted-rank")).toHaveCount(0);
  await expect(page.getByTestId("wanted-lit")).toContainText(/정화 기록\s*12번 퇴치 · 마지막 오늘/);
  // ③ 또 출동 · 쿠폰 단추가 나란히, 내리지 않아도 보임
  await expect(go).toContainText("또 출동");
  await expect(go).toBeInViewport({ ratio: 1 });
  const coupon = page.getByTestId("wanted-coupon");
  await expect(coupon).toBeInViewport({ ratio: 1 });
  const [g, k] = [(await go.boundingBox())!, (await coupon.boundingBox())!];
  expect(Math.abs(g.y - k.y), "두 단추가 한 줄").toBeLessThan(4);
  // 수배서 내용을 끝까지 내려도 단추 자리는 그대로
  await page.getByTestId("wanted-poster").evaluate((el) => el.parentElement!.scrollTo(0, 1e5));
  await expect(page.getByTestId("wanted-info")).toBeInViewport();
  await expect(coupon).toBeInViewport({ ratio: 1 });
});
