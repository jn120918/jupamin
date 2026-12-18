import { expect, test, type Page } from "@playwright/test";
import { readBinQr } from "../src/lib/bin-qr";
import { CELL_MAX, CELL_MIN, EVENT_CELL, NIGHT_CAP, hhOf, inNight, isEventDay, nextKst, rewardRules, rewardsAt } from "../src/lib/rules";
import { maxInWindow, watchList, type WatchPickup } from "../src/lib/watch";
import { ADMIN, FIX, HAS_BINS, binPath, openRewards } from "./helpers";

// 어뷰징 대책(기획안 4-3): 보상 시간 · 하룻밤 상한 · 칸 몫 · 생활 쓰레기 · 같은 사진 · 얼굴 흐림 · 살펴볼 기록.
// 점수 함수(collect_pickups) 자체는 pipeline/test_rules.py 가 트랜잭션 안에서 확인한다. 여기서는 규칙 계산 · API · 화면을 본다.
const kst = (s: string) => Date.parse(`${s}+09:00`);

test.describe("규칙 계산", () => {
  test("앱 안 QR 찍기: 수거함 QR 만 /bin 으로", () => {
    expect(readBinQr("https://jupamin.vercel.app/bin/B02?t=0123456789abcdef01234567")).toEqual({ kind: "bin", id: "B02", t: "0123456789abcdef01234567" });
    expect(readBinQr(" http://localhost:3000/bin/B01/?t=abc ")).toEqual({ kind: "bin", id: "B01", t: "abc" }); // 미리보기·로컬 주소도
    expect(readBinQr("https://jupamin.vercel.app/join")).toEqual({ kind: "join" });
    expect(readBinQr("https://jupamin.vercel.app/join?crew=c1")).toEqual({ kind: "join" });
    for (const bad of ["https://jupamin.vercel.app/bin/B02", "https://jupamin.vercel.app/bin/B02?t=", "https://jupamin.vercel.app/bin/../admin?t=x", "javascript:alert(1)//bin/B01?t=x", "그냥 글", "https://example.com/menu"]) {
      expect(readBinQr(bad), bad).toEqual({ kind: "other" });
    }
  });
  test("보상 시간 21~03시 경계", () => {
    for (const [t, want] of [["20:59:59", false], ["21:00:00", true], ["23:59:59", true], ["00:00:00", true], ["02:59:59", true], ["03:00:00", false], ["12:00:00", false]] as const) {
      expect(inNight(kst(`2026-12-18T${t}`)), t).toBe(want);
    }
    expect(nextKst(kst("2026-12-18T14:00:00"), 21)).toBe(kst("2026-12-18T21:00:00"));
    expect(nextKst(kst("2026-12-18T22:00:00"), 3)).toBe(kst("2026-12-19T03:00:00"));
    expect(nextKst(kst("2026-12-18T01:00:00"), 3)).toBe(kst("2026-12-18T03:00:00"));
    expect(nextKst(kst("2026-12-18T21:00:00"), 21)).toBe(kst("2026-12-19T21:00:00"));
  });
  test("왜 열려 있나 · 언제까지", () => {
    const day = kst("2026-12-18T14:00:00");
    expect(rewardsAt(day, null, null)).toEqual({ now: day, open: false, why: null, until: null, next: kst("2026-12-18T21:00:00") });
    expect(rewardsAt(day, day + 1, null)).toMatchObject({ open: true, why: "raid", until: day + 1 });
    expect(rewardsAt(day, day - 1, day - 1)).toMatchObject({ open: false });
    expect(rewardsAt(day, null, day + 60_000)).toMatchObject({ open: true, why: "event" });
    expect(rewardsAt(day, day + 60_000, day + 120_000)).toMatchObject({ open: true, why: "raid", until: day + 120_000 });
    const night = kst("2026-12-18T23:30:00");
    expect(rewardsAt(night, null, null)).toMatchObject({ open: true, why: "night", until: kst("2026-12-19T03:00:00") });
    expect(rewardsAt(night, null, kst("2026-12-19T04:00:00"))).toMatchObject({ why: "night", until: kst("2026-12-19T04:00:00") });
  });
  test("하루 내내 연 행사만 칸 몫을 넉넉히", () => {
    const now = kst("2026-12-18T15:00:00");
    const iso = (ms: number) => new Date(ms).toISOString();
    const H = 3600_000;
    expect(isEventDay(iso(now - 60_000), iso(now + 24 * H - 60_000), now)).toBe(true); // 24시간 열기
    expect(isEventDay(iso(now - 60_000), iso(now + 4 * H), now)).toBe(false); // 4시간 열기(시연·테스트)는 평소 몫
    expect(isEventDay(iso(now - 20 * H), iso(now - 1), now)).toBe(false); // 이미 끝남
    expect(isEventDay(null, iso(now + 24 * H), now)).toBe(false);
    expect(rewardRules()).toMatchObject({ cellMin: CELL_MIN, cellMax: CELL_MAX });
    expect(rewardRules(true)).toMatchObject({ cellMin: EVENT_CELL, cellMax: EVENT_CELL, nightCap: NIGHT_CAP });
  });
  test("시각 표시", () => {
    for (const [t, want] of [["21:00", "밤 9시"], ["03:00", "새벽 3시"], ["00:00", "새벽 12시"], ["12:00", "낮 12시"], ["14:00", "낮 2시"], ["09:00", "아침 9시"], ["14:07", "14:07"]] as const) {
      expect(hhOf(kst(`2026-12-18T${t}:00`))).toBe(want);
    }
  });
  test("살펴볼 기록", () => {
    const at = (m: number) => new Date(kst("2026-12-18T22:00:00") + m * 60_000).toISOString();
    const p = (user: string, m: number, o: Partial<WatchPickup> = {}): WatchPickup => ({ user_id: user, crew: `${user}크루`, item: "can_soda", status: "collected", gate: null, created_at: at(m), collected_at: at(m), ...o });
    expect(maxInWindow([], 10)).toBe(0);
    expect(maxInWindow([0, 5, 9, 10, 30], 10)).toBe(3); // 0·5·9 — 10은 창 밖
    expect(watchList([p("aaaa1", 0), p("aaaa1", 3)], [])).toEqual([]);
    const burst = Array.from({ length: 20 }, (_, i) => p("bbbb1", i * 0.4));
    const same = Array.from({ length: 10 }, (_, i) => p("cccc1", i * 2, { collected_at: at(60) }));
    const rows = watchList(
      [...burst, ...same, p("dddd1", 0, { gate: "night_cap" }), p("eeee1", 0)],
      [{ user_id: "eeee1", kind: "dup_photo" }, { user_id: "eeee1", kind: "dup_photo" }, { user_id: "ffff1", kind: "household" }, { user_id: "ffff1", kind: "household" }, { user_id: "gggg1", kind: "dup_photo" }],
    );
    const flags = Object.fromEntries(rows.map((r) => [r.user, r.flags.map((f) => `${f.kind}${f.n}`).join()]));
    expect(flags).toEqual({ bbbb: "burst20", cccc: "same10", dddd: "cap1", eeee: "dup2", ffff: "household2" });
    // 본가 사례금: 화면·인쇄물 사진은 1번이면 올리고, 다른 사람과 같은 브랜드 사진은 같은 사진으로 센다
    const brand = watchList([], [{ user_id: "hhhh1", kind: "copy_brand" }, { user_id: "iiii1", kind: "dup_brand" }, { user_id: "iiii1", kind: "dup_photo" }]);
    expect(Object.fromEntries(brand.map((r) => [r.user, r.flags.map((f) => `${f.kind}${f.n}`).join()]))).toEqual({ hhhh: "copy1", iiii: "dup2" });
    expect(rows.find((r) => r.user === "dddd")).toMatchObject({ collected: 1, scored: 0, crew: "dddd1크루" });
  });
});

test("운영 API 는 암호가 있어야 하고 값 검사를 한다", async ({ request }) => {
  for (const p of ["/api/admin/rules", "/api/admin/watch"]) expect((await request.get(p)).status(), p).toBe(401);
  expect((await request.post("/api/admin/rules", { data: { minutes: 60 } })).status()).toBe(401);
  const pub = await (await request.get("/api/rewards")).json();
  expect(Object.keys(pub).sort()).toEqual(["day", "next", "now", "open", "until", "why"]); // day = 행사 날(골목 수배서 칸 몫)
  test.skip(!ADMIN, "ADMIN_PASSCODE 없음");
  const headers = { "x-admin-key": ADMIN };
  for (const minutes of [5, -60, "60", 99999, 2880, null]) {
    expect((await request.post("/api/admin/rules", { headers, data: { minutes } })).status(), String(minutes)).toBe(400);
  }
  const w = await (await request.get("/api/admin/watch", { headers })).json();
  expect(Array.isArray(w.rows)).toBe(true);
});

async function join(page: Page) {
  await page.goto("/join");
  await expect(page.getByTestId("join-page")).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
  await page.getByTestId("join-go").click();
  await expect(page).toHaveURL(/\/map$/);
}
/** 로그인한 채로 인식 API 를 바로 부른다. quality 를 주면 화면에서 다시 압축·축소해 보낸다(같은 사진을 손봐서 다시 올리는 흉내) */
async function recognize(page: Page, file: string, edit?: { quality: number; width: number }) {
  const b64 = (await import("node:fs")).readFileSync(FIX(file)).toString("base64");
  return page.evaluate(
    async ({ b64, edit }) => {
      let image = `data:image/jpeg;base64,${b64}`;
      if (edit) {
        const img = new Image();
        await new Promise((r) => ((img.onload = r), (img.src = image)));
        const c = document.createElement("canvas");
        c.width = edit.width;
        c.height = Math.round((img.naturalHeight * edit.width) / img.naturalWidth);
        c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
        image = c.toDataURL("image/jpeg", edit.quality);
      }
      const tok = JSON.parse(localStorage.getItem("jupamin-auth") || "{}").access_token;
      const r = await fetch("/api/recognize", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${tok}` }, body: JSON.stringify({ image }) });
      return { status: r.status, data: await r.json() };
    },
    { b64, edit },
  );
}
/** 내 줍기 기록을 Supabase 에서(본인만 읽기) */
async function myPickups(page: Page) {
  return page.evaluate(async () => {
    const { access_token } = JSON.parse(localStorage.getItem("jupamin-auth") || "{}");
    const key = (window as unknown as { __sb?: { url: string; key: string } }).__sb!;
    const r = await fetch(`${key.url}/rest/v1/pickups?select=id,item,status,points,gate,blurred,photo_path&order=created_at`, { headers: { apikey: key.key, authorization: `Bearer ${access_token}` } });
    return (await r.json()) as { id: string; item: string; status: string; points: number; gate: string | null; blurred: number; photo_path: string | null }[];
  });
}

test.describe("촬영 · 수거함", () => {
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== "pixel-7", "실제 기록이 남는 테스트는 한 기종만");
    test.skip(!HAS_BINS || !ADMIN, "bins.local.json 또는 ADMIN_PASSCODE 없음");
  });

  test("같은 사진·생활 쓰레기는 막고, 얼굴은 가리고, 분당 6번까지", async ({ page, request, browser, baseURL }, info) => {
    test.setTimeout(320_000);
    await openRewards(request);
    await page.addInitScript(
      (sb) => {
        (window as unknown as { __sb: unknown }).__sb = sb;
      },
      { url: process.env.NEXT_PUBLIC_SUPABASE_URL, key: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY },
    );
    await join(page);

    // 1) 화면으로 한 장 → 저장, 같은 사진을 화면으로 다시 → 막힘(문구)
    await page.goto("/capture");
    await page.getByTestId("capture-input").setInputFiles(FIX("recognize/can_soda_1.jpg"));
    await expect(page.getByTestId("result-card")).toBeVisible({ timeout: 45_000 });
    await expect(page.getByTestId("pending-title")).toContainText("수거함에 넣어야 점수");
    await page.reload();
    await page.getByTestId("capture-input").setInputFiles(FIX("recognize/can_soda_1.jpg"));
    await expect(page.getByTestId("capture-fail")).toContainText("이미 올린 사진", { timeout: 30_000 });
    await page.screenshot({ path: info.outputPath("1-dup.png") });

    // 2) 다시 압축·축소해 올려도 막힘, 다른 각도 사진은 통과
    const re = await recognize(page, "recognize/can_soda_1.jpg", { quality: 0.5, width: 640 });
    expect([re.status, re.data.code]).toEqual([409, "dup_photo"]);
    const other = await recognize(page, "abuse/can_soda_1_b.jpg");
    expect([other.status, other.data.item?.id], JSON.stringify(other.data).slice(0, 200)).toEqual([200, "can_soda"]);

    // 3) 종량제 봉투 → 거절(저장 안 됨), 얼굴이 찍힌 사진 → 저장하되 얼굴을 가림
    const bag = await recognize(page, "abuse/household_bag.jpg");
    expect([bag.status, bag.data.code]).toEqual([422, "household"]);
    const face = await recognize(page, "abuse/face_can.jpg");
    expect(face.status, JSON.stringify(face.data).slice(0, 200)).toBe(200);

    // 4) 여기까지 6번 → 7번째는 잠시 막힘
    const seventh = await recognize(page, "abuse/can_soda_1_c.jpg");
    expect([seventh.status, seventh.data.code]).toEqual([429, "rate_limited"]);

    // 저장된 줍기는 3개뿐, 얼굴 사진은 가린 곳이 1 이상
    await expect.poll(async () => (await myPickups(page)).filter((p) => p.photo_path).length, { timeout: 40_000 }).toBe(3);
    const mine = await myPickups(page);
    expect(mine.map((p) => p.item)).toEqual(["can_soda", "can_soda", "can_soda"]);
    expect(mine[0].blurred).toBe(0);
    expect(mine[2].blurred).toBeGreaterThanOrEqual(1);

    // 5) 수거함 → 점수 · 칸 몫 표시
    await page.goto(binPath("B01"));
    await expect(page.getByTestId("bin-success")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("bin-items")).toHaveAttribute("data-count", "3");
    const cell = page.getByTestId("bin-cell");
    const n = Number(await cell.getAttribute("data-n"));
    const target = Number(await cell.getAttribute("data-target"));
    expect(n).toBeGreaterThanOrEqual(3);
    expect(target).toBeGreaterThanOrEqual(CELL_MIN);
    expect(target).toBeLessThanOrEqual(CELL_MAX);
    if (n <= target) expect(await page.locator('[data-testid="bin-item"][data-gate=""]').count()).toBe(3);
    await page.getByTestId("bin-cell-info").click();
    await expect(page.getByTestId("bin-cell-info-pop")).toContainText(`하룻밤 ${NIGHT_CAP}개`);
    await page.screenshot({ path: info.outputPath("2-bin.png"), fullPage: true });

    // 수거함에 넣은 뒤 같은 사진을 또 올리면 기록에 남는다(넣기 전 2분 안의 재전송은 망 끊김으로 보고 남기지 않음) — 분당 6번 제한이 풀리길 기다림
    await page.waitForTimeout(62_000);
    for (let i = 0; i < 2; i++) {
      const again = await recognize(page, "recognize/can_soda_1.jpg");
      expect([again.status, again.data.code]).toEqual([409, "dup_photo"]);
    }

    // 6) 운영 콘솔: 같은 사진 2번 올린 사람이 '살펴볼 기록'에 오른다
    const desk = await (await browser.newContext({ baseURL, viewport: { width: 1200, height: 1000 } })).newPage();
    await desk.goto("/admin");
    await desk.getByTestId("admin-code").fill(ADMIN);
    await desk.getByTestId("admin-login").click();
    await expect(desk.getByTestId("admin-rules")).toHaveAttribute("data-open", "1", { timeout: 20_000 });
    await expect(desk.getByTestId("admin-watch")).toHaveAttribute("data-ready", "1");
    await expect(desk.locator('[data-testid="admin-watch-row"][data-flags*="dup"]').first()).toBeVisible();
    await desk.getByTestId("admin-watch-info").click();
    await expect(desk.getByTestId("admin-watch-info-pop")).toBeVisible();
    await desk.screenshot({ path: info.outputPath("3-admin.png"), fullPage: true });
    await desk.context().close();
  });

  // 행사 보상 시간을 닫아야 해서 다른 테스트와 같이 돌리지 않는다: E2E_OFFHOURS=1 pnpm test:e2e abuse --workers=1
  test("보상 시간 밖: 기록만 남고 점수 0 → 행사로 열면 점수", async ({ page, request }, info) => {
    test.skip(!process.env.E2E_OFFHOURS, "E2E_OFFHOURS=1 일 때만");
    test.setTimeout(180_000);
    const headers = { "x-admin-key": ADMIN };
    await request.post("/api/admin/rules", { headers, data: { minutes: 0 } });
    const now = await (await request.get("/api/rewards")).json();
    test.skip(now.open, "지금은 밤이거나 레이드 중이라 시간 밖을 볼 수 없음");
    await join(page);
    await expect(page.getByTestId("map-rewards")).toHaveAttribute("data-open", "0");
    await expect(page.getByTestId("map-rewards")).toContainText("점수는 밤 9시부터");
    await page.screenshot({ path: info.outputPath("1-map-closed.png") });
    await page.goto("/capture");
    await page.getByTestId("capture-input").setInputFiles(FIX("recognize/can_soda_1.jpg"));
    await expect(page.getByTestId("result-card")).toBeVisible({ timeout: 45_000 });
    await expect(page.getByTestId("pending-title")).toContainText("기록만");
    await page.screenshot({ path: info.outputPath("2-capture-closed.png"), fullPage: true });
    await page.goto(binPath("B02"));
    await expect(page.getByTestId("bin-success")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("bin-gate")).toHaveAttribute("data-gate", "off_hours");
    await expect(page.getByTestId("bin-points")).toContainText("+0");
    await page.screenshot({ path: info.outputPath("3-bin-closed.png"), fullPage: true });
    // 도감에는 들어가고 '기록만' 표시
    await page.goto("/dex");
    await expect(page.getByTestId("dex-page")).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
    await page.getByTestId("dex-cell-can_soda").locator("button").click();
    await expect(page.getByTestId("dex-record").first()).toContainText("기록만");
    // 지갑은 0
    await page.goto("/wallet");
    await expect(page.getByTestId("wallet-page")).toHaveAttribute("data-ready", "1", { timeout: 20_000 });
    await expect(page.getByTestId("wallet-page")).toHaveAttribute("data-balance", "0");

    // 운영자가 1시간 열기 → 다음 줍기는 점수
    const opened = await (await request.post("/api/admin/rules", { headers, data: { minutes: 60 } })).json();
    expect(opened).toMatchObject({ open: true, why: "event" });
    await page.goto("/map");
    await expect(page.getByTestId("map-rewards")).toHaveAttribute("data-open", "1");
    await page.goto("/capture");
    await page.getByTestId("capture-input").setInputFiles(FIX("recognize/cup_plastic_1.jpg"));
    await expect(page.getByTestId("result-card")).toBeVisible({ timeout: 45_000 });
    await page.goto(binPath("B02"));
    await expect(page.getByTestId("bin-success")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("bin-gate")).toHaveCount(0);
    expect(Number((await page.getByTestId("bin-points").innerText()).match(/\d+/)![0])).toBeGreaterThanOrEqual(30);
  });
});
