import { expect, test } from "@playwright/test";
import { demoKey } from "../src/lib/accounts";

// AI 브리핑(기업 리포트·구청 대시보드의 질문 칸, /api/admin/ask). DB 에 쓰지 않는다.
// 화면 시험은 AI 응답을 가짜로 바꿔(page.route) Gemini 를 부르지 않는다. API 시험은 AI 를 부르기 전에 막히는 경우만.
const FACTS = { 화면: "시험", 수거: "3개" };

test.describe("AI 브리핑 · API", () => {
  test("계정·화면·질문 검사", async ({ request }) => {
    const post = (key: string | null, data: object) => request.post("/api/admin/ask", { headers: key ? { "x-admin-key": key } : {}, data });
    expect((await post(null, { kind: "gu", preset: "report", facts: FACTS })).status()).toBe(401);
    expect((await post(demoKey("gu"), { kind: "brand", preset: "esg", facts: FACTS })).status()).toBe(403); // 구청 계정은 기업 화면 질문 못 함
    expect((await post(demoKey("coca-cola"), { kind: "gu", preset: "report", facts: FACTS })).status()).toBe(403);
    expect((await post(demoKey("gu"), { kind: "x", preset: "report", facts: FACTS })).status()).toBe(400);
    expect((await post(demoKey("gu"), { kind: "gu", preset: "nope", facts: FACTS })).status()).toBe(400);
    expect((await post(demoKey("gu"), { kind: "gu", q: "가".repeat(151), facts: FACTS })).status()).toBe(400);
    expect((await post(demoKey("gu"), { kind: "gu", q: "   ", facts: FACTS })).status()).toBe(400);
    expect((await post(demoKey("gu"), { kind: "gu", preset: "report" })).status()).toBe(400); // 화면 숫자 없음
    expect((await post(demoKey("gu"), { kind: "gu", preset: "report", facts: { big: "가".repeat(20_000) } })).status()).toBe(400);
  });
});

test.describe("AI 브리핑 · 화면", () => {
  test("구청: AI 가 답하지 못하면 같은 숫자로 기본 요약(주간 보고서 초안)", async ({ page }) => {
    let body: { kind?: string; preset?: string; facts?: Record<string, unknown> } | null = null;
    await page.route("**/api/admin/ask", (r) => {
      body = r.request().postDataJSON();
      return r.fulfill({ status: 503, json: { code: "ai_down", message: "AI가 지금 답하지 못해요" } });
    });
    await page.goto("/report/gu?demo=gu&p=all");
    await expect(page.getByTestId("gu-page")).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
    await page.getByTestId("ask-preset-report").click();
    await expect(page.getByTestId("ask-answer")).toHaveAttribute("data-how", "basic");
    await expect(page.getByTestId("ask-basic")).toBeVisible();
    await expect(page.getByTestId("ask-draft")).toContainText("□ 추진 결과");
    await expect(page.getByTestId("ask-draft")).toContainText("□ 향후 조치");
    expect(body!.kind).toBe("gu");
    expect(body!.preset).toBe("report");
    expect(body!.facts!["지역"]).toBe("건대맛의거리");
    // 화면 숫자만 — 사용자·사진·크루 id·좌표는 보내지 않음
    const sent = JSON.stringify(body!.facts);
    for (const bad of ["user_id", "crew_id", "photo", "lat", "lng", "coordinates"]) expect(sent).not.toContain(bad);
  });

  test("기업: AI 답(결론·근거) · 직접 질문", async ({ page }) => {
    const answer = { headline: "동일로22길에서 가장 많이 회수됐어요", bullets: ["1위 동일로22길"], draft: "", evidence: [{ label: "회수", value: "3개" }], caution: "기록이 적어 참고용이에요.", model: "test", ms: 1200 };
    const asked: { q?: string; preset?: string; facts?: Record<string, unknown> }[] = [];
    await page.route("**/api/admin/ask", (r) => {
      asked.push(r.request().postDataJSON());
      return r.fulfill({ json: answer });
    });
    await page.goto("/report/brand?demo=coca-cola&p=all");
    await page.getByTestId("ask-preset-where").click({ timeout: 30_000 });
    await expect(page.getByTestId("ask-answer")).toHaveAttribute("data-how", "ai");
    await expect(page.getByTestId("ask-headline")).toHaveText(answer.headline);
    await expect(page.getByTestId("ask-evidence")).toContainText("3개");
    expect(asked[0].preset).toBe("where");
    expect(asked[0].facts!["기업"]).toBe("한국코카콜라");

    await page.getByTestId("ask-input").fill("캔과 병 중 무엇이 더 많아요?");
    await page.getByTestId("ask-send").click();
    await expect.poll(() => asked.length).toBe(2);
    expect(asked[1].q).toBe("캔과 병 중 무엇이 더 많아요?");
    expect(asked[1].preset).toBeUndefined();
  });
});
