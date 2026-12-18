import { expect, test } from "@playwright/test";
import { computeGold, GOLD, goldPhase, type GoldState } from "../src/lib/gold";

// 이웃 기부 미션 '금 나와라 뚝딱'(docs/24) — 운영 DB 에 아무것도 남기지 않는 시험만.
// ① 셈(한 사람 5마리, N번째 정화 시각, 내 정화가 넘긴 단계) ② 기업 화면: 상태별 모양(가짜 /api/gold), 미션 2개 메뉴, 증서 ③ 실제 /api/gold 응답 모양
// 지도 줄 · 창 · 수거함 덮개는 입장(익명 크루)이 필요해 여기선 보지 않는다(로컬에서 가짜 응답으로 따로 확인).

const at = (min: number) => new Date(Date.parse(GOLD.startsAt) + min * 60_000).toISOString();

test("셈: 한 사람 5마리까지, 단계는 N번째로 센 정화 시각, 내가 넘긴 단계", async () => {
  test.skip(test.info().project.name !== "pixel-7", "순수 함수는 한 번만");
  const plan = ["a", "a", "a", "a", "a", "a", "a", "b", "b", "b", "c", "c", "c", "d", "d", "d", "e", "e", "e"];
  const rows = plan.map((u, i) => ({ id: String(i).padStart(3, "0"), user_id: u, collected_at: at(i) }));
  const g = computeGold(rows, "c");
  expect(g.n).toBe(17); // a 7건 중 5건만 + 12건
  expect(g.people).toBe(5);
  // 10번째로 센 정화 = rows[11](a 의 6·7번째는 안 셈) → c 의 두 번째
  expect(g.stages[0].reachedAt).toBe(at(11));
  expect(g.stages[1].reachedAt).toBeNull();
  expect(g.mine).toEqual({ n: 3, crossed: [0] });
  expect(computeGold(rows, "b").mine).toEqual({ n: 3, crossed: [] });
  expect(computeGold(rows, null).mine).toBeNull();
  expect(goldPhase(Date.parse(GOLD.startsAt) - 1)).toBe("soon");
  expect(goldPhase(Date.parse(GOLD.startsAt))).toBe("live");
  expect(goldPhase(Date.parse(GOLD.endsAt))).toBe("ended");
});

const base = { id: GOLD.id, sponsor: GOLD.sponsor, sponsorId: GOLD.sponsorId, cause: GOLD.cause, startsAt: GOLD.startsAt, endsAt: GOLD.endsAt, pledgeWon: GOLD.pledgeWon, perPerson: GOLD.perPerson };
const stages = (r0: string | null, r1: string | null) => GOLD.stages.map((s, i) => ({ at: s.at, bonusWon: s.bonusWon, reachedAt: i === 0 ? r0 : r1 }));
const STATES: Record<string, GoldState> = {
  soon: { ...base, state: "soon", n: 0, people: 0, stages: stages(null, null), mine: null },
  live: { ...base, state: "live", n: 15, people: 7, stages: stages(at(90), null), mine: null, detail: { all: 17, capped: 2, byItem: [{ k: "톡깨비", n: 9 }, { k: "컵깨비", n: 6 }], byHour: [{ h: "08시", n: 15 }] } },
  ended: { ...base, state: "ended", n: 20, people: 9, stages: stages(at(90), at(200)), mine: null, detail: { all: 20, capped: 0, byItem: [{ k: "톡깨비", n: 20 }], byHour: [] } },
};

for (const [name, mission] of Object.entries(STATES)) {
  test(`기업 화면(이웃 기부): ${name}`, async ({ page }) => {
    await page.route("**/api/gold**", (r) => r.fulfill({ json: { mission }, headers: { "cache-control": "no-store" } }));
    await page.goto("/report/gold?demo=coca-cola");
    const rep = page.getByTestId("gold-report");
    await expect(rep).toHaveAttribute("data-state", name);
    await expect(rep).toHaveAttribute("data-n", String(mission.n));
    await expect(page.getByTestId("gold-report-example")).toBeVisible(); // 예시 표시
    await expect(page.getByTestId("gold-certificate")).toContainText("기부금 영수증이 아니");
    await expect(page.getByTestId("gold-certificate")).toContainText("반짝음료와 시민"); // 받침 없는 이름 → 와(가상 기업)
    const done = page.locator("[data-testid=gold-report-stages] li[data-done='1']");
    await expect(done).toHaveCount(name === "soon" ? 0 : name === "live" ? 2 : 3);
    if (name === "soon") await expect(page.getByTestId("gold-report-items")).toContainText("부터 세요");
    if (name === "live") await expect(page.getByTestId("gold-report-kpi")).toContainText("넘친 2건");
    // 미션 2개 메뉴: 지금 화면은 이웃 기부, 나머지 둘로 이동
    const nav = page.getByTestId("company-nav");
    await expect(nav).toHaveAttribute("data-on", "gold");
    await expect(nav.getByTestId("company-nav-report")).toHaveAttribute("href", "/report/brand?demo=banjjak&p=all"); // 예전 주소로 열어도 메뉴는 가상 slug
    await expect(nav.getByTestId("company-nav-bounty")).toHaveAttribute("href", "/report/bounty?demo=banjjak");
    await expect(nav.getByTestId("company-nav-bounty")).toContainText("미션 1");
    await expect(nav.getByTestId("company-nav-gold")).toContainText("미션 2");
  });
}

test("기업 화면(이웃 기부): 불러오지 못하면 안내", async ({ page }) => {
  await page.route("**/api/gold**", (r) => r.fulfill({ status: 500, json: { mission: null, message: "잠시 뒤 다시" } }));
  await page.goto("/report/gold?demo=coca-cola");
  await expect(page.getByText("잠시 뒤 다시")).toBeVisible();
});

test("기업 고르기: 반짝음료 미션 2개, 본가만 1개, 따로 있던 회수 후원 목록은 없음", async ({ page }) => {
  await page.goto("/partner");
  await expect(page.getByTestId("partner-page")).toBeVisible();
  await expect(page.locator("a[data-id='banjjak'] [data-testid=partner-missions]")).toHaveAttribute("data-n", "2");
  for (const id of ["boreum", "deulkkot", "gureum"]) await expect(page.locator(`a[data-id='${id}'] [data-testid=partner-missions]`)).toHaveAttribute("data-n", "1");
  await expect(page.locator("a[data-id='saebyeok'] [data-testid=partner-missions]")).toHaveCount(0);
  await expect(page.getByTestId("partner-bounty")).toHaveCount(0);
});

test("실제 /api/gold: 묶음 숫자만, 저장하지 않음", async ({ request }) => {
  test.skip(test.info().project.name !== "pixel-7", "한 번만");
  const r = await request.get("/api/gold?detail=1");
  expect(r.status()).toBe(200);
  expect(r.headers()["cache-control"]).toContain("no-store");
  const { mission } = (await r.json()) as { mission: GoldState };
  expect(mission.id).toBe(GOLD.id);
  expect(["soon", "live", "ended"]).toContain(mission.state);
  expect(mission.mine).toBeNull(); // 로그인 없이 읽으면 내 몫 없음
  expect(JSON.stringify(mission)).not.toMatch(/user_id|[0-9a-f]{8}-[0-9a-f]{4}-/); // 사용자 번호를 보내지 않음
  if (mission.state === "soon") expect(mission.n).toBe(0);
});
