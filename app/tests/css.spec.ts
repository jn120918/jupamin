import { expect, test } from "@playwright/test";

// 배포된 CSS 가 새 것인가 — 빌드 캐시 때문에 Tailwind 유틸리티만 새것이고 globals.css 에 직접 쓴 규칙은 옛것으로 나간 적이 있다(2026-11-30).
// 직접 쓴 규칙 몇 개가 실제로 적용되는지만 본다(기록을 남기지 않음 — 배포 뒤 E2E_BASE_URL 로 돌려 확인).
test("직접 쓴 CSS 규칙이 적용된다", async ({ page }) => {
  await page.goto("/");
  const got = await page.evaluate(() => {
    const probe = (cls: string, get: (s: CSSStyleDeclaration) => string) => {
      const el = document.createElement("div");
      el.className = cls;
      document.body.appendChild(el);
      const v = get(getComputedStyle(el));
      el.remove();
      return v;
    };
    return {
      flash: probe("cap-flash", (s) => s.animationName),
      word: probe("cap-word", (s) => s.animationName),
      hero: probe("cap-hero", (s) => s.animationName),
      sheet: probe("sheet-up", (s) => s.animationName),
      ticket: probe("wallet-ticket", (s) => s.getPropertyValue("--photo").trim()),
    };
  });
  expect(got).toEqual({ flash: "cap-flash", word: "cap-word", hero: "cap-hero, cap-float", sheet: "sheet-up", ticket: "104px" });
});
