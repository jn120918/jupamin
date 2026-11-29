import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { expect, test, type Browser, type BrowserContextOptions } from "@playwright/test";

// 클린 파트너 리포트(본선 큐시트 4:15): 운영 암호 없으면 401 → 휴대폰으로 캔을 찍어 브랜드 인식 → 노트북에서 그 브랜드의 기업 리포트를 열어 둠
// → 휴대폰이 수거함 QR 인증 → 리포트가 다시 읽기(5초) 안에 회수 +1 · '방금 +1' · 최근 회수 맨 위 → 기업 고르기 · ESG 요약 CSV.
// 실제 익명 로그인 · Gemini 1회 · DB 기록이 일어나므로 한 기종(pixel-7)에서만 돈다.

loadEnvConfig(path.resolve(process.cwd(), ".."), false, { info: () => {}, error: console.error });
const BINS = path.join(process.cwd(), "..", "bins", "bins.local.json");
const PHOTO = path.join(process.cwd(), "tests", "fixtures", "recognize", "can_soda_1.jpg");
const DESKTOP: BrowserContextOptions = { deviceScaleFactor: 1, isMobile: false, hasTouch: false, viewport: { width: 1440, height: 1000 } };

/** 보호된 Vercel 미리보기면 그 주소에만 OIDC 머리글을 붙인다 */
async function newPage(browser: Browser, baseURL: string, opts: BrowserContextOptions) {
  const ctx = await browser.newContext({ ...opts, baseURL });
  const token = process.env.VERCEL_OIDC_TOKEN;
  if (token && process.env.E2E_BASE_URL) {
    await ctx.route(`${new URL(baseURL).origin}/**`, (route) =>
      route.continue({ headers: { ...route.request().headers(), "x-vercel-trusted-oidc-idp-token": token } }),
    );
  }
  return ctx.newPage();
}

test.beforeEach(async ({ context, baseURL }) => {
  const token = process.env.VERCEL_OIDC_TOKEN;
  if (!token || !baseURL || !process.env.E2E_BASE_URL) return;
  await context.route(`${new URL(baseURL).origin}/**`, (route) =>
    route.continue({ headers: { ...route.request().headers(), "x-vercel-trusted-oidc-idp-token": token } }),
  );
});

test("클린 파트너 리포트: 수거함 인증이 리포트에 바로", async ({ page: phone, browser, baseURL, playwright }, info) => {
  test.skip(info.project.name !== "pixel-7", "실제 기록이 남는 테스트는 한 기종만");
  test.skip(!existsSync(BINS), "bins/bins.local.json 없음 — python -I pipeline/make_qr.py 먼저");
  test.skip(!process.env.ADMIN_PASSCODE, "ADMIN_PASSCODE 없음");
  test.setTimeout(180_000);
  const base = baseURL!;
  const bin = JSON.parse(readFileSync(BINS, "utf8")).bins.find((b: { id: string }) => b.id === "B03");
  const oidc = process.env.VERCEL_OIDC_TOKEN && process.env.E2E_BASE_URL ? { "x-vercel-trusted-oidc-idp-token": process.env.VERCEL_OIDC_TOKEN } : undefined;

  // 0) 브랜드 수치는 운영 암호 뒤 — 없거나 틀리면 401(우리 서버 응답인지 본문까지)
  const api = await playwright.request.newContext({ baseURL: base, extraHTTPHeaders: oidc });
  const noKey: Record<string, string> = {};
  for (const headers of [noKey, { "x-admin-key": "wrong-passcode" }]) {
    const r = await api.get("/api/admin/report?p=all", { headers });
    expect(r.status()).toBe(401);
    expect((await r.json()).code).toBe("forbidden");
  }
  expect((await api.get("/api/admin/report?p=raid:nope", { headers: { "x-admin-key": process.env.ADMIN_PASSCODE! } })).status()).toBe(400);

  // 1) 휴대폰: 캔을 찍어 브랜드 인식(아직 수거함 전 = 인증 대기)
  await phone.goto("/join");
  await expect(phone.getByTestId("join-page")).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
  await phone.getByTestId("join-go").click();
  await expect(phone).toHaveURL(/\/map$/);
  await phone.getByTestId("tab-capture").click();
  await phone.getByTestId("capture-input").setInputFiles(PHOTO);
  await expect(phone.getByTestId("result-card")).toBeVisible({ timeout: 45_000 });
  if (await phone.getByTestId("candidates").isVisible()) await phone.getByTestId("candidate-can_soda").click();
  const brand = (await phone.getByTestId("brand").locator("b").first().innerText({ timeout: 5_000 }).catch(() => "")).trim();
  expect(brand, "시연 사진에서 브랜드를 읽어야 리포트에 들어간다").not.toBe("");

  // 2) 노트북: 운영 암호로 열고 그 브랜드의 기업(국내 제조·유통사) 오늘 밤 리포트
  const desk = await newPage(browser, base, DESKTOP);
  await desk.goto(`/report/brand?p=night&b=${encodeURIComponent(brand)}`);
  await expect(desk.getByTestId("report-page")).toHaveAttribute("data-auth", "0");
  await desk.getByTestId("report-code").fill(process.env.ADMIN_PASSCODE!);
  await desk.getByTestId("report-login").click();
  const rep = desk.getByTestId("report-page");
  await expect(rep).toHaveAttribute("data-auth", "1");
  await expect(rep).toHaveAttribute("data-period", "night", { timeout: 20_000 });
  await expect(rep).toHaveAttribute("data-company", /.+/);
  const company = (await rep.getAttribute("data-company"))!;
  const mine = desk.getByTestId("report-portfolio").locator(`[data-name="${brand}"]`);
  const before = Number(await rep.getAttribute("data-count"));
  if (before > 0) await expect(mine).toBeVisible();
  await desk.screenshot({ path: info.outputPath("1-before.png"), fullPage: true });

  // 3) 휴대폰: 수거함 QR 인증 → 리포트가 다시 읽기 안에 +1 · '방금 +1' · 최근 회수 맨 위 · 회수된 자사 브랜드에 그 브랜드
  await phone.goto(bin.path);
  await expect(phone.getByTestId("bin-success")).toBeVisible({ timeout: 30_000 });
  await expect(rep).toHaveAttribute("data-count", String(before + 1), { timeout: 15_000 });
  await expect(rep).toHaveAttribute("data-company", company);
  await expect(mine).toBeVisible();
  await expect(desk.getByTestId("report-count")).toHaveAttribute("data-value", String(before + 1));
  await expect(desk.getByTestId("report-flash")).toContainText(bin.label);
  await expect(desk.getByTestId("report-recent").locator("li").first()).toContainText("방금");
  await expect(desk.getByTestId("report-recent").locator("li").first()).toContainText(bin.label);
  await expect(desk.locator(`[data-testid="report-map"][data-ready="1"] path[data-cell="${bin.cell_id}"]`)).toHaveCount(1);
  await desk.screenshot({ path: info.outputPath("2-after.png"), fullPage: true });

  // 4) 운영자 띠에서 이번 달(기업은 그대로) · 다른 기업 고르기 → 숫자 = 목록에 적힌 개수
  await desk.getByTestId("report-period-month").click();
  await expect(rep).toHaveAttribute("data-period", "month", { timeout: 20_000 });
  await expect(rep).toHaveAttribute("data-company", company);
  const chips = desk.locator('[data-testid="report-company"]:not([data-count="0"])');
  expect(await chips.count()).toBeGreaterThan(0);
  const chip = (await chips.count()) > 1 ? chips.nth(1) : chips.first();
  const id = (await chip.getAttribute("data-id"))!;
  const n = Number(await chip.getAttribute("data-count"));
  await chip.click();
  await expect(rep).toHaveAttribute("data-company", id, { timeout: 20_000 });
  await expect(rep).toHaveAttribute("data-count", String(n));
  const name = (await rep.getAttribute("data-company-name"))!;

  // 5) ESG 요약 내려받기(CSV, 엑셀용 BOM)
  const [dl] = await Promise.all([desk.waitForEvent("download"), desk.getByTestId("report-download").click()]);
  const csv = readFileSync((await dl.path())!, "utf8");
  expect(csv.charCodeAt(0)).toBe(0xfeff);
  expect(csv).toContain(`"기업","${name}"`);
  expect(csv).toContain(`"회수한 자사 포장재(개)","${n}"`);
});

// 클린 파트너 기업(partners.ts): 읽은 브랜드 표기가 달라도 국내 제조·유통사 하나로 · 실증 후보는 0개여도 목록에 · 로고 파일 · 공개 활동(출처) ·
// 로고 끄기(글자만 보기). 기록을 쓰지 않는 읽기 전용 테스트.
test("클린 파트너: 브랜드를 기업으로 묶고 로고·공개 활동을 붙인다", async ({ browser, baseURL, playwright }, info) => {
  test.skip(info.project.name !== "pixel-7", "한 기종만");
  test.skip(!process.env.ADMIN_PASSCODE, "ADMIN_PASSCODE 없음");
  const base = baseURL!;
  const oidc = process.env.VERCEL_OIDC_TOKEN && process.env.E2E_BASE_URL ? { "x-vercel-trusted-oidc-idp-token": process.env.VERCEL_OIDC_TOKEN } : undefined;
  const api = await playwright.request.newContext({ baseURL: base, extraHTTPHeaders: oidc });
  const headers = { "x-admin-key": process.env.ADMIN_PASSCODE! };
  type Chip = { id: string; count: number; logo: { src: string } | null };
  type Fact = { url: string };

  // 1) 표기가 달라도 같은 기업
  for (const [raw, id, name] of [
    ["Cass", "ob", "오비맥주"],
    ["chamisul", "hitejinro", "하이트진로"],
    ["Marlboro", "pmk", "한국필립모리스"],
    ["Pepsi", "lotte-chilsung", "롯데칠성음료"],
    ["Monster Energy", "coca-cola", "한국코카콜라"],
  ]) {
    const d = await (await api.get(`/api/admin/report?p=all&b=${encodeURIComponent(raw)}`, { headers })).json();
    expect(d.report.company.id, raw).toBe(id);
    expect(d.report.company.name, raw).toBe(name);
  }

  // 2) 실증 후보·추가 제안 기업은 0개여도 목록에 · 로고 파일이 실제로 열린다 · 공개 활동은 출처 주소와 함께
  const d = await (await api.get("/api/admin/report?p=all&c=ktng", { headers })).json();
  const ids = (d.companies as Chip[]).map((c) => c.id);
  for (const id of ["ktng", "coca-cola", "ob", "hitejinro", "lotte-chilsung", "pmk", "baemin", "coupang-eats", "gs25", "cu", "bat", "donga-otsuka"]) expect(ids).toContain(id);
  for (const c of (d.companies as Chip[]).filter((x) => x.logo)) expect((await api.get(c.logo!.src)).status(), c.logo!.src).toBe(200);
  expect(d.report.company.facts.length).toBeGreaterThan(0);
  for (const f of d.report.company.facts as Fact[]) expect(f.url).toMatch(/^https:\/\//);

  // 3) 화면: KT&G 리포트 — 로고 · 본선 장소 · 공개 활동(출처 링크) · 함께 해 볼 실증
  const desk = await newPage(browser, base, DESKTOP);
  await desk.goto("/report/brand?p=all&c=ktng");
  await desk.getByTestId("report-code").fill(process.env.ADMIN_PASSCODE!);
  await desk.getByTestId("report-login").click();
  const rep = desk.getByTestId("report-page");
  await expect(rep).toHaveAttribute("data-company", "ktng", { timeout: 20_000 });
  await expect(desk.getByTestId("report-company-name")).toHaveText("KT&G");
  const logo = desk.getByTestId("report-logo");
  await expect(logo).toBeVisible();
  expect(await logo.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  await expect(desk.getByTestId("report-partner")).toContainText("상상플래닛");
  await expect(desk.getByTestId("report-fact").first().locator("a")).toHaveAttribute("href", /^https:\/\//);
  await expect(desk.getByTestId("report-partner-quest")).toContainText("꽁초");
  await desk.screenshot({ path: info.outputPath("ktng.png"), fullPage: true });

  // 4) 로고 끄기 → 글자 머리, 다시 열어도 그대로(이 기기에 저장) → 다시 켜기
  await desk.getByTestId("report-logo-toggle").click();
  await expect(rep).toHaveAttribute("data-logos", "0");
  await expect(logo).toHaveCount(0);
  await desk.reload();
  await expect(rep).toHaveAttribute("data-company", "ktng", { timeout: 20_000 });
  await expect(rep).toHaveAttribute("data-logos", "0");
  await desk.getByTestId("report-logo-toggle").click();
  await expect(logo).toBeVisible();

  // 5) 기업 칩으로 바꾸기 — 회수 0개여도 열린다
  await desk.locator('[data-testid="report-company"][data-id="ob"]').click();
  await expect(rep).toHaveAttribute("data-company", "ob", { timeout: 20_000 });
  await expect(desk.getByTestId("report-company-name")).toHaveText("오비맥주");
});
