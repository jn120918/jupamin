import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { devices, expect, test, type Browser, type BrowserContextOptions, type Page } from "@playwright/test";

// 미니 클린 레이드 한 판: 운영자(노트북) 시작 → 휴대폰 3대(각자 크루) 촬영·인식·수거함 인증 → 전광판(1920×1080) 실시간 반영 → 종료 → 최종 순위
// 실제 익명 로그인 · Gemini 3회 · DB 기록이 일어나므로 한 기종(pixel-7)에서만 돈다.
// 주의: 진행 중인 레이드가 있으면 이 테스트가 끝내고 새로 시작한다(본선 시연 중에는 돌리지 말 것).
// 운영 암호는 루트 .env.local(ADMIN_PASSCODE), 수거함 경로는 ../bins/bins.local.json(git 제외)에서 읽는다.

loadEnvConfig(path.resolve(process.cwd(), ".."), false, { info: () => {}, error: console.error });
const BINS = path.join(process.cwd(), "..", "bins", "bins.local.json");
const PHOTOS = ["can_beer_1.jpg", "bottle_soju_1.jpg", "makgeolli_0.jpg"].map((f) => path.join(process.cwd(), "tests", "fixtures", "recognize", f));
const BIN_IDS = ["B02", "B03", "B04"]; // B01 은 흐름 테스트가 쓴다
// 노트북·TV 화면: 프로젝트(Pixel 7) 설정을 물려받지 않게 데스크톱으로(배율 1, 터치 없음)
const DESKTOP: BrowserContextOptions = { deviceScaleFactor: 1, isMobile: false, hasTouch: false };
type Bin = { id: string; label: string; cell_id: string; path: string };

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

async function joinAndCapture(phone: Page, photo: string) {
  await phone.goto("/join");
  await expect(phone.getByTestId("join-page")).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
  const crew = (await phone.getByTestId("join-crew").innerText()).trim();
  await phone.getByTestId("join-go").click();
  await expect(phone).toHaveURL(/\/map$/);
  await phone.getByTestId("tab-capture").click();
  await phone.getByTestId("capture-input").setInputFiles(photo);
  await expect(phone.getByTestId("result-card")).toBeVisible({ timeout: 45_000 });
  if (await phone.getByTestId("candidates").isVisible()) await phone.getByTestId("candidates").locator("button").first().click();
  await expect(phone.getByTestId("pending-bar")).toBeVisible();
  return crew;
}

test("미니 레이드 한 판: 휴대폰 3대 + 전광판", async ({ browser, baseURL, playwright }, info) => {
  test.skip(info.project.name !== "pixel-7", "실제 기록이 남는 레이드 시나리오는 한 기종만");
  test.skip(!existsSync(BINS), "bins/bins.local.json 없음 — python -I pipeline/make_qr.py 먼저");
  test.skip(!process.env.ADMIN_PASSCODE, "ADMIN_PASSCODE 없음");
  test.setTimeout(300_000);
  const base = baseURL!;
  const bins = (JSON.parse(readFileSync(BINS, "utf8")).bins as Bin[]).filter((b) => BIN_IDS.includes(b.id));
  const oidc = process.env.VERCEL_OIDC_TOKEN && process.env.E2E_BASE_URL ? { "x-vercel-trusted-oidc-idp-token": process.env.VERCEL_OIDC_TOKEN } : undefined;

  // 0) 운영 암호 없거나 틀리면 레이드 조작 거절(우리 서버의 401 응답인지 본문까지 확인)
  const api = await playwright.request.newContext({ baseURL: base, extraHTTPHeaders: oidc });
  const noKey: Record<string, string> = {};
  for (const headers of [noKey, { "x-admin-key": "wrong-passcode" }]) {
    const post = await api.post("/api/admin/raids", { data: { minutes: 5, start: true }, headers });
    expect(post.status()).toBe(401);
    expect((await post.json()).code).toBe("forbidden");
    const get = await api.get("/api/admin/raids", { headers });
    expect(get.status()).toBe(401);
  }
  expect((await api.post("/api/admin/raids/00000000-0000-0000-0000-000000000000", { data: { action: "end" } })).status()).toBe(401);

  // 1) 운영자: 레이드 시작(노트북)
  const admin = await newPage(browser, base, { ...DESKTOP, viewport: { width: 1280, height: 900 } });
  await admin.goto("/admin");
  await admin.getByTestId("admin-code").fill(process.env.ADMIN_PASSCODE!);
  await admin.getByTestId("admin-login").click();
  await expect(admin.getByTestId("admin-page")).toHaveAttribute("data-auth", "1");
  const raidName = `테스트 레이드 ${new Date().toISOString().slice(11, 16)}`;
  await admin.getByTestId("admin-name").fill(raidName);
  await admin.getByTestId("admin-min-5").click();
  const before = await admin.getByTestId("admin-page").getAttribute("data-live");
  await admin.getByTestId("admin-start").click();
  await expect.poll(() => admin.getByTestId("admin-page").getAttribute("data-live"), { timeout: 15_000 }).not.toMatch(new RegExp(`^(${before || "-"})?$`));
  const raidId = (await admin.getByTestId("admin-page").getAttribute("data-live"))!;
  await expect(admin.getByTestId("admin-live")).toContainText(raidName);
  await expect(admin.getByTestId("admin-open-stage")).toHaveAttribute("href", `/stage/${raidId}`);

  // 2) 전광판(1920×1080): 시작 상태 · 실시간 연결
  // 전광판은 실제로 다른 기기(노트북·TV) — 휴대폰들과 렌더링(소프트웨어 GPU)을 나눠 쓰지 않게 브라우저를 따로 띄운다
  const stageBrowser = await browser.browserType().launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const stage = await newPage(stageBrowser, base, { ...DESKTOP, viewport: { width: 1920, height: 1080 } });
  await stage.goto(`/stage/${raidId}`);
  const sp = stage.getByTestId("stage-page");
  await expect(sp).toHaveAttribute("data-ready", "1", { timeout: 45_000 });
  await expect(sp).toHaveAttribute("data-phase", "live");
  await expect(sp).toHaveAttribute("data-live", "1", { timeout: 20_000 });
  await expect(stage.getByTestId("stage-name")).toContainText(raidName);
  await expect(stage.getByTestId("stage-clock")).toHaveText(/^0[45]:\d\d$/);
  const target = Number(await sp.getAttribute("data-target"));
  expect(target).toBe(4);

  // 3) 휴대폰 3대: 각자 크루 → 촬영 → AI 인식(동시에)
  // 휴대폰은 실제로는 각자 다른 기기 — 한 브라우저(소프트웨어 렌더링)에 몰린 사진 전환이 전광판 측정을 흔들지 않게 움직임 줄이기
  const phones = await Promise.all(bins.map(() => newPage(browser, base, { ...devices["Pixel 7"], reducedMotion: "reduce" })));
  const crews = await Promise.all(phones.map((p, i) => joinAndCapture(p, PHOTOS[i])));
  expect(new Set(crews).size).toBe(3);

  // 4) 한 명씩 수거함 QR 인증 → 전광판 반영 시간 측정
  const latency: { crew: string; bin: string; feedMs: number; boardMs: number }[] = [];
  for (let i = 0; i < phones.length; i++) {
    const phone = phones[i];
    const verified = phone.waitForResponse((r) => r.url().includes(`/api/bins/${bins[i].id}/verify`));
    await phone.goto(bins[i].path);
    const res = await verified;
    const tResp = Date.now();
    expect(res.status()).toBe(200);
    await expect(phone.getByTestId("bin-success")).toBeVisible();
    // 전광판 화면(DOM)에 그 크루가 처음 나타난 순간 — 소식·순위를 따로, 브라우저 안에서 50ms 마다 확인(같은 PC 시계)
    // 프레임(raf) 기준으로 재면 한 브라우저에 휴대폰·전광판을 몰아 띄운 소프트웨어 렌더링의 프레임 밀림까지 섞인다.
    const seen = await stage.waitForFunction(
      (crew) => {
        const w = window as unknown as { __seen?: Record<string, { feed?: number; board?: number }> };
        const s = ((w.__seen ??= {})[crew] ??= {});
        const now = Date.now();
        if (!s.feed && [...document.querySelectorAll('[data-testid="stage-feed"] [data-event-id]')].some((li) => li.textContent?.includes(crew))) s.feed = now;
        if (!s.board && [...document.querySelectorAll('[data-testid="stage-row"]')].some((r) => r.getAttribute("data-crew") === crew)) s.board = now;
        return s.feed && s.board ? s : false;
      },
      crews[i],
      { polling: 50, timeout: 15_000 },
    );
    const at = (await seen.jsonValue()) as { feed: number; board: number };
    latency.push({ crew: crews[i], bin: bins[i].id, feedMs: Math.max(0, at.feed - tResp), boardMs: Math.max(0, at.board - tResp) });
    // 처음 정화된 칸이면 '정화 완료!' 연출
    await expect(stage.getByTestId("stage-clear")).toContainText(crews[i], { timeout: 5_000 });
    // 골목 사진 한 장: 골목을 하나 치울 때마다 한 단계(목표 골목 4곳 → 0..4) 밝아짐.
    // 같이 도는 흐름 테스트가 레이드 중에 B01 을 치울 수 있어 '이번까지 정화한 칸 수'와 비교한다.
    const clearPhoto = stage.getByTestId("stage-clear-photo");
    await expect.poll(async () => `${await clearPhoto.getAttribute("data-target")}/${await sp.getAttribute("data-cleared")}`).toMatch(/^(\d)\/\1$/);
    expect(Number(await clearPhoto.getAttribute("data-target"))).toBeGreaterThanOrEqual(i + 1);
    if (i === 0) {
      await expect(clearPhoto).toHaveAttribute("data-level", (await clearPhoto.getAttribute("data-target"))!);
      await stage.waitForTimeout(1600); // 단계 전환이 끝난 '정화 완료!' 연출
      await stage.screenshot({ path: info.outputPath("stage-clear.png") });
    }
    // 이번 레이드에서 이 골목을 처음 치움 → 휴대폰 사진도 한 단계 올라감
    await expect(phone.getByTestId("bin-alley")).toHaveAttribute("data-fresh", "1");
    const phonePhoto = phone.getByTestId("bin-alley-photo");
    expect(Number(await phonePhoto.getAttribute("data-target"))).toBeGreaterThanOrEqual(i + 1);
    await expect(phonePhoto).toHaveAttribute("data-level", (await phonePhoto.getAttribute("data-target"))!, { timeout: 5_000 });
  }
  console.log("전광판 반영(ms, 인증 응답 기준):", JSON.stringify(latency));
  await info.attach("raid-latency.json", { body: JSON.stringify(latency, null, 2), contentType: "application/json" });
  for (const l of latency) expect(l.boardMs).toBeLessThan(2000);

  // 4-1) 전광판 숫자가 서버 집계와 같다(실시간 소식을 두 번 더하지 않음)
  const truth = async () => {
    const d = await (await api.get("/api/admin/raids", { headers: { "x-admin-key": process.env.ADMIN_PASSCODE! } })).json();
    const r = (d.raids as { id: string; crews: number; pickups: number }[]).find((x) => x.id === raidId)!;
    return `${r.pickups}개/${r.crews}팀`;
  };
  await expect
    .poll(async () => `${(await stage.getByTestId("stage-total").innerText()).replace(/\s/g, "")}/${await sp.getAttribute("data-crews")}팀`, { timeout: 15_000 })
    .toBe(await truth());

  // 5) 전광판: 3칸 정화 · 남은 칸 · 크루 순위 · 지도 연두 칸과 '차지' 이름표
  expect(Number(await sp.getAttribute("data-cleared"))).toBeGreaterThanOrEqual(3);
  expect(Number(await sp.getAttribute("data-remaining"))).toBe(target - Number(await sp.getAttribute("data-cleared")));
  for (const c of crews) await expect(stage.locator(`[data-testid="stage-row"][data-crew="${c}"]`)).toBeVisible();
  for (const b of bins) {
    await expect
      .poll(
        () =>
          stage.evaluate((cell) => {
            const m = (window as unknown as { __jupaminMap?: { queryRenderedFeatures: (o: object) => { properties: { id: string } }[] } }).__jupaminMap;
            return !!m?.queryRenderedFeatures({ layers: ["lit-fill"] }).some((f) => f.properties.id === cell);
          }, b.cell_id),
        { timeout: 10_000 },
      )
      .toBe(true);
    await expect(stage.locator(`.map-label[data-cell="${b.cell_id}"]`)).toContainText("차지");
  }
  // 골목 사진 칸: 치운 골목 수 = 정화 칸 수, 사진은 그 단계까지
  const clearedN = (await sp.getAttribute("data-cleared"))!;
  await expect(stage.getByTestId("stage-alleys")).toHaveAttribute("data-clean", clearedN);
  await expect(stage.getByTestId("stage-alley")).toHaveAttribute("data-level", clearedN, { timeout: 5_000 });
  await stage.waitForTimeout(4600); // '정화 완료!' 연출이 끝난 화면
  await stage.screenshot({ path: info.outputPath("stage-live.png") });

  // 6) 참여자 맵: 레이드 진행 띠 · 레이드 순위에 우리 크루
  const p0 = phones[0];
  await p0.goto("/map");
  await expect(p0.getByTestId("map-raid-bar")).toHaveAttribute("data-phase", "live", { timeout: 20_000 });
  await expect(p0.getByTestId("map-raid-clock")).toHaveText(/\d\d:\d\d/);
  await expect(p0.getByTestId("league")).toHaveAttribute("data-mode", "raid");
  await expect(p0.getByTestId("league")).toContainText(crews[0]);
  await expect(p0.getByTestId("map-page")).toHaveAttribute("data-ready", "1", { timeout: 45_000 });
  await p0.waitForTimeout(1200);
  await p0.screenshot({ path: info.outputPath("map-raid.png") });

  // 7) 운영자 종료 → 전광판 최종 순위 · 참여자 맵 결과
  // 종료 직전 순위표 상위 3팀(같이 도는 흐름 테스트 크루가 끼어 보너스로 앞설 수 있다)
  const top3 = (await stage.locator('[data-testid="stage-row"]').evaluateAll((rs) => rs.map((r) => r.getAttribute("data-crew") ?? ""))).slice(0, 3);
  await admin.getByTestId("admin-end").click();
  await expect(stage.getByTestId("stage-final")).toBeVisible({ timeout: 15_000 });
  await expect(sp).toHaveAttribute("data-phase", "ended");
  const finalNames = await stage.getByTestId("final-crew").allInnerTexts();
  for (const c of top3) expect(finalNames.join(" ")).toContain(c);
  expect(crews.filter((c) => finalNames.join(" ").includes(c)).length).toBeGreaterThanOrEqual(2);
  await expect(stage.getByTestId("final-alleys")).toHaveAttribute("data-clean", clearedN);
  // 흑백·쓰레기 가득(0)에서 한 단계씩 되살린 단계까지
  await expect(stage.getByTestId("final-alley")).toHaveAttribute("data-level", clearedN, { timeout: 10_000 });
  await stage.waitForTimeout(1600);
  await stage.screenshot({ path: info.outputPath("stage-final.png") });
  await p0.reload();
  await expect(p0.getByTestId("map-raid-bar")).toHaveAttribute("data-phase", "ended", { timeout: 20_000 });
  await expect(p0.getByTestId("map-raid-result")).toContainText(/우리 크루 \d+위/);
  await admin.screenshot({ path: info.outputPath("admin.png"), fullPage: true });
  await api.dispose();
  await stageBrowser.close();
});
