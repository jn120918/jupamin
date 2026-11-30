// 사용자별 시뮬레이션 — 실제 운영 주소에서 레이드 한 판을 돌리며 여섯 사용자의 화면을 같은 시계로 동시에 녹화한다.
//   pnpm tsx scripts/record-roles.ts [주소]        기본 https://jupamin.vercel.app
// 여섯 화면: 청년 휴대폰 · 행사 운영자 · 무대 전광판 · 구청 · 기업 · 상인. 관람객 크루 3팀은 화면 밖에서 함께 참여한다.
// 출력: ../video/시뮬레이션/ (역할별 mp4 + sim.js + index.html) — git 제외. index.html 을 열면 한눈에/한 사람씩 볼 수 있다.
// 운영 DB 에 레이드 1판·크루 4팀·줍기 6건·쿠폰 1장이 남는다. 진행 중 레이드가 있으면 끝내므로 시연 중엔 돌리지 말 것.
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { chromium, type Browser, type Page } from "@playwright/test";

const APP = process.cwd();
const ROOT = path.resolve(APP, "..");
loadEnvConfig(ROOT, false, { info: () => {}, error: console.error });
const BASE = (process.argv[2] || "https://jupamin.vercel.app").replace(/\/$/, "");
const PASS = process.env.ADMIN_PASSCODE || "";
const OUT = path.join(ROOT, "video", "시뮬레이션");
const TMP = path.join(os.tmpdir(), "jupamin-roles");
const FIX = (f: string) => path.join(APP, "tests", "fixtures", f);
const bins = JSON.parse(readFileSync(path.join(ROOT, "bins", "bins.local.json"), "utf8")).bins as { id: string; path: string; label: string }[];
const bin = (id: string) => BASE + bins.find((b) => b.id === id)!.path;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const SHOP = "S03";

const ROLES = {
  youth: { w: 390, h: 844, dsf: 2, mobile: true },
  admin: { w: 1000, h: 1120, dsf: 1, mobile: false },
  stage: { w: 1600, h: 900, dsf: 1, mobile: false },
  gu: { w: 1440, h: 1400, dsf: 1, mobile: false },
  brand: { w: 1440, h: 1300, dsf: 1, mobile: false },
  shop: { w: 420, h: 844, dsf: 2, mobile: true },
} as const;
type Role = keyof typeof ROLES;
const KEYS = Object.keys(ROLES) as Role[];

async function tap(p: Page, sel: string, click = true) {
  const loc = p.locator(sel).first();
  await loc.waitFor({ state: "visible", timeout: 30_000 });
  await loc.scrollIntoViewIfNeeded();
  const r = (await loc.boundingBox())!;
  await p.evaluate(`(() => { const d = document.createElement("div");
    d.style.cssText = "position:fixed;left:${r.x + r.width / 2 - 28}px;top:${r.y + r.height / 2 - 28}px;width:56px;height:56px;border-radius:50%;border:4px solid #D2F54A;background:rgba(210,245,74,.35);z-index:99999;pointer-events:none;transition:transform .7s ease-out,opacity .7s ease-out;transform:scale(.4);opacity:1";
    document.body.appendChild(d);
    requestAnimationFrame(() => requestAnimationFrame(() => { d.style.transform = "scale(1.5)"; d.style.opacity = "0"; }));
    setTimeout(() => d.remove(), 900); })()`);
  await sleep(450);
  if (click) await loc.click().catch(() => loc.dispatchEvent("click"));
}

/** 찍기 → 인식 → 잡기(탈출하면 다시 던지기) → 결과 카드 */
async function shoot(p: Page, photo: string) {
  const prev = await p.locator('[data-testid="result-card"]').getAttribute("data-pickup", { timeout: 500 }).catch(() => null);
  await p.getByTestId("capture-input").setInputFiles(FIX(photo));
  const until = Date.now() + 60_000;
  for (;;) {
    if (Date.now() > until) throw new Error(`인식 실패: ${photo}`);
    if (await p.getByTestId("rethrow").isVisible().catch(() => false)) await tap(p, '[data-testid="rethrow"]').catch(() => {});
    const now = await p.locator('[data-testid="result-card"]').getAttribute("data-pickup", { timeout: 500 }).catch(() => null);
    if (now && now !== prev) break;
    await sleep(200);
  }
  if (await p.getByTestId("candidates").isVisible().catch(() => false)) await p.getByTestId("candidates").locator("button").first().click();
  return (await p.getByTestId("item-name").first().innerText().catch(() => "")).trim();
}

async function crowd(br: Browser, photo: string) {
  const c = await br.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const p = await c.newPage();
  await p.goto(`${BASE}/join`);
  await p.waitForSelector('[data-testid="join-page"][data-ready="1"]', { timeout: 30_000 });
  await p.goto(`${BASE}/capture`);
  await shoot(p, photo);
  return p;
}

async function main() {
  if (!PASS) throw new Error("ADMIN_PASSCODE 없음(루트 .env.local)");
  rmSync(TMP, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  const br = await chromium.launch({ channel: "chromium", args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
  const pages = {} as Record<Role, Page>;
  for (const k of KEYS) {
    const r = ROLES[k];
    const ctx = await br.newContext({ viewport: { width: r.w, height: r.h }, deviceScaleFactor: r.dsf, isMobile: r.mobile, hasTouch: r.mobile, locale: "ko-KR", timezoneId: "Asia/Seoul" });
    if (k !== "youth" && k !== "stage") await ctx.addInitScript(`try { sessionStorage.setItem("jupamin-admin", ${JSON.stringify(PASS)}) } catch {}`);
    pages[k] = await ctx.newPage();
  }
  const { youth, admin, stage, gu, brand, shop } = pages;

  // 0) 시작 전 화면 띄우기
  await Promise.all([
    youth.goto(`${BASE}/`),
    admin.goto(`${BASE}/admin`),
    stage.goto(`${BASE}/stage`),
    gu.goto(`${BASE}/report/gu?p=month`),
    brand.goto(`${BASE}/report/brand?p=month&b=${encodeURIComponent("코카콜라")}`),
    shop.goto(`${BASE}/shop?s=${SHOP}`),
  ]);
  await admin.waitForSelector('[data-testid="admin-page"][data-auth="1"]', { timeout: 30_000 });
  await gu.waitForSelector('[data-testid="gu-page"][data-ready="1"]', { timeout: 30_000 });
  await brand.waitForSelector('[data-testid="report-page"][data-auth="1"]', { timeout: 30_000 });
  await shop.waitForSelector(`[data-testid="shop-page"][data-stats="${SHOP}"]`, { timeout: 30_000 });
  await sleep(6000);

  // 녹화 시작(화면이 바뀔 때마다 프레임 + 시각)
  const frames = {} as Record<Role, { file: string; t: number }[]>;
  const stops: (() => Promise<unknown>)[] = [];
  for (const k of KEYS) {
    const dir = path.join(TMP, k);
    mkdirSync(dir, { recursive: true });
    const list: { file: string; t: number }[] = (frames[k] = []);
    const cdp = await pages[k].context().newCDPSession(pages[k]);
    cdp.on("Page.screencastFrame", (e: { data: string; sessionId: number; metadata: { timestamp?: number } }) => {
      const file = path.join(dir, `f${String(list.length + 1).padStart(6, "0")}.jpg`);
      writeFileSync(file, Buffer.from(e.data, "base64"));
      list.push({ file, t: e.metadata.timestamp ?? Date.now() / 1000 });
      cdp.send("Page.screencastFrameAck", { sessionId: e.sessionId }).catch(() => {});
    });
    const r = ROLES[k];
    await cdp.send("Page.startScreencast", { format: "jpeg", quality: 88, maxWidth: r.w * r.dsf, maxHeight: r.h * r.dsf, everyNthFrame: k === "brand" ? 4 : k === "youth" || k === "stage" ? 2 : 1 });
    stops.push(() => cdp.send("Page.stopScreencast"));
    // 거의 안 움직이는 화면은 바뀐 순간의 프레임이 빠질 수 있어 따로도 찍는다
    let on = true;
    const poll = (async () => {
      while (on) {
        const t = Date.now() / 1000;
        const buf = await pages[k].screenshot({ type: "jpeg", quality: 88, animations: "allow", caret: "initial" }).catch(() => null);
        if (buf) {
          const file = path.join(dir, `p${String(list.length + 1).padStart(6, "0")}.jpg`);
          writeFileSync(file, buf);
          list.push({ file, t });
        }
        if (k === "youth" || k === "stage") return; // 첫 화면만
        await sleep(k === "shop" ? 500 : 900);
      }
    })();
    stops.push(async () => {
      on = false;
      await poll;
    });
  }
  await sleep(2500);
  const t0 = Date.now() / 1000;
  const steps: { id: string; t: number }[] = [];
  const samples: Record<string, Record<string, unknown>> = {};
  const step = (id: string) => {
    steps.push({ id, t: +(Date.now() / 1000 - t0).toFixed(2) });
    console.log(steps.at(-1)!.t.toFixed(1).padStart(6), id);
  };
  const num = (s: string | null | undefined) => Number(String(s ?? "").replace(/[^0-9.]/g, "")) || 0;
  const youthState: Record<string, unknown> = {};
  /** 단계가 끝난 때 화면에 적힌 값(보는 화면에서 '바뀐 값'으로 쓴다) */
  const sample = async (id: string) => {
    const tile = async (t: string) => num((await gu.getByTestId(t).locator("b, strong, p").first().innerText().catch(() => "")) || (await gu.getByTestId(t).innerText().catch(() => "")));
    const tileText = async (t: string) => (await gu.getByTestId(t).innerText().catch(() => "")).replace(/\s+/g, " ");
    samples[id] = {
      gu: { collected: await tileText("gu-tile-collected"), cleaned: await tileText("gu-tile-cleaned"), remain: await tileText("gu-tile-remain"), coupons: await tileText("gu-tile-coupons"), c: await tile("gu-tile-collected") },
      brand: { count: num(await brand.getByTestId("report-page").getAttribute("data-count").catch(() => "0")), pending: (await brand.getByTestId("report-pending").innerText({ timeout: 400 }).catch(() => "")).replace(/\s+/g, " ") },
      shop: { used: num(await shop.getByTestId("shop-page").getAttribute("data-used")), stats: (await shop.getByTestId("shop-stats").innerText().catch(() => "")).replace(/\s+/g, " ") },
      stage: { total: (await stage.getByTestId("stage-total").innerText({ timeout: 400 }).catch(() => "")).replace(/\s+/g, " "), remain: (await stage.getByTestId("stage-remaining").innerText({ timeout: 400 }).catch(() => "")).replace(/\s+/g, " "), rows: await stage.getByTestId("stage-row").allInnerTexts().catch(() => []) },
      youth: { ...youthState },
    };
  };

  step("before");
  await sleep(3500);
  await sample("before");

  // 1) 운영자: 레이드 시작
  step("start");
  const before = await admin.getAttribute('[data-testid="admin-page"]', "data-live");
  await admin.getByTestId("admin-name").fill("본선 미니 레이드");
  await tap(admin, '[data-testid="admin-min-10"]');
  await sleep(600);
  await tap(admin, '[data-testid="admin-start"]');
  let raid = "";
  for (let i = 0; i < 80 && (!raid || raid === before); i++) {
    await sleep(250);
    raid = (await admin.getAttribute('[data-testid="admin-page"]', "data-live")) || "";
  }
  if (!raid || raid === before) throw new Error("레이드가 시작되지 않았어요");
  const crew = Promise.all([crowd(br, "recognize/bottle_soju_1.jpg"), crowd(br, "recognize/can_beer_1.jpg"), crowd(br, "recognize/lighter_1.jpg")]);
  crew.catch(() => {});
  try {
    if (!(await stage.waitForSelector('[data-testid="stage-page"][data-live="1"]', { timeout: 6000 }).catch(() => null))) await stage.goto(`${BASE}/stage/${raid}`);
    await stage.waitForSelector('[data-testid="stage-page"][data-ready="1"][data-live="1"]', { timeout: 45_000 });
    await sleep(3500);
    await sample("start");

    // 2) 청년: QR 로 들어와 맵
    step("join");
    await youth.goto(`${BASE}/join`);
    await youth.waitForSelector('[data-testid="join-page"][data-ready="1"]', { timeout: 30_000 });
    youthState.crew = (await youth.getByTestId("join-crew").innerText()).trim();
    await sleep(2600);
    await tap(youth, '[data-testid="join-go"]');
    await youth.waitForSelector('[data-testid="map-page"][data-ready="1"]', { timeout: 45_000 });
    await sleep(4500);
    await sample("join");

    // 3) 청년: 찍기 3개(콜라 캔·플라스틱 컵·종이컵)
    step("shoot");
    await tap(youth, '[data-testid="tab-capture"]');
    await youth.waitForSelector('[data-testid="capture-page"]');
    await sleep(1600);
    const names: string[] = [];
    for (const [i, f] of ["recognize/can_soda_1.jpg", "recognize/cup_plastic_1.jpg", "recognize/cup_paper_0.jpg"].entries()) {
      if (i) await tap(youth, 'button:has-text("또 찍기")', false);
      else await tap(youth, '[data-testid="capture-button"]', false);
      names.push(await shoot(youth, f));
      if (!i) youthState.brand = (await youth.getByTestId("brand").locator("b").first().innerText({ timeout: 3000 }).catch(() => "")).trim();
      await sleep(i ? 2600 : 4200);
    }
    youthState.items = names;
    await sleep(2500);
    await sample("shoot");

    // 4) 청년: 수거함 QR → 전광판·구청·기업이 바로 바뀜
    step("bin");
    await youth.goto(bin("B02"));
    await youth.waitForSelector('[data-testid="bin-success"]', { timeout: 30_000 });
    await sleep(3500);
    youthState.points = (await youth.getByTestId("bin-points").innerText().catch(() => "")).replace(/\s+/g, " ");
    await youth.evaluate(`document.querySelector('[data-testid="bin-items"]')?.scrollIntoView({ behavior: "smooth", block: "center" })`);
    await sleep(8000);
    await sample("bin");

    // 5) 다른 크루 3팀도 수거함에
    step("crews");
    const ps = await crew;
    for (const [i, id] of ["B03", "B04", "B01"].entries()) {
      await ps[i].goto(bin(id));
      await ps[i].waitForSelector('[data-testid="bin-success"]', { timeout: 30_000 });
      await sleep(3600);
    }
    await tap(youth, '[data-testid="bin-to-map"]');
    await youth.waitForSelector('[data-testid="map-page"][data-ready="1"]', { timeout: 45_000 });
    await sleep(8500);
    await sample("crews");

    // 6) 운영자: 레이드 끝 → 시상대
    step("end");
    await tap(admin, '[data-testid="admin-end"]');
    await stage.waitForSelector('[data-testid="stage-final"]', { timeout: 20_000 });
    await sleep(9500);
    await sample("end");
  } finally {
    await admin.context().request.post(`${BASE}/api/admin/raids/${raid}`, { headers: { "x-admin-key": PASS }, data: { action: "end" } }).catch(() => {});
  }

  // 7) 청년: 골목 쿠폰 받기
  step("coupon");
  await tap(youth, '[data-testid="tab-wallet"]');
  await youth.waitForSelector('[data-testid="wallet-page"][data-ready="1"]', { timeout: 20_000 });
  await youth.waitForFunction(`Number(document.querySelector('[data-testid="wallet-page"]').getAttribute("data-balance")) >= 50`, null, { timeout: 20_000 });
  youthState.balance0 = num(await youth.getByTestId("wallet-page").getAttribute("data-balance"));
  await sleep(2200);
  await tap(youth, `[data-testid="shop-open-${SHOP}"]`);
  await sleep(2200);
  await tap(youth, '[data-testid="wallet-take"]');
  const card = youth.locator('[data-testid="wallet-coupon"][data-status="active"]').first();
  await card.waitFor({ timeout: 20_000 });
  const code = (await card.getAttribute("data-code"))!;
  youthState.balance1 = num(await youth.getByTestId("wallet-page").getAttribute("data-balance"));
  await sleep(5500);
  await sample("coupon");

  // 8) 상인: 번호 넣고 사용 처리 → 청년 화면은 '사용 완료', 구청은 골목으로 돌아간 금액
  step("redeem");
  await tap(shop, '[data-testid="shop-input"]');
  await shop.getByTestId("shop-input").pressSequentially(code, { delay: 220 });
  await sleep(700);
  await tap(shop, '[data-testid="shop-redeem"]');
  await shop.waitForSelector('[data-testid="shop-result"][data-ok="1"]', { timeout: 20_000 });
  await youth.waitForSelector(`[data-testid="wallet-coupon"][data-code="${code}"][data-status="used"]`, { timeout: 20_000 });
  await sleep(7500);
  await sample("redeem");
  step("after");
  await sleep(6000);
  await sample("after");
  const dur = +(Date.now() / 1000 - t0).toFixed(2);
  for (const s of stops) await s();
  await br.close();

  // 역할별 mp4 — 모두 0초부터 dur 초까지 같은 길이
  for (const k of KEYS) {
    const fr = frames[k].sort((a, b) => a.t - b.t);
    const start = Math.max(0, fr.findLastIndex((f) => f.t <= t0));
    const use = fr.slice(start);
    const lines = use.map((f, i) => {
      const a = i ? f.t : t0;
      const b = use[i + 1]?.t ?? t0 + dur;
      return `file '${f.file.replace(/\\/g, "/")}'\nduration ${Math.max(1 / 60, b - a).toFixed(4)}`;
    });
    const lf = path.join(TMP, `${k}.txt`);
    writeFileSync(lf, `${lines.join("\n")}\nfile '${use[use.length - 1].file.replace(/\\/g, "/")}'\n`);
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", lf,
      "-vf", "fps=24,scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p", "-bsf:v", "h264_metadata=video_full_range_flag=1:colour_primaries=1:transfer_characteristics=13:matrix_coefficients=5", "-t", String(dur), "-c:v", "libx264", "-preset", "medium", "-crf", "22", "-g", "72",
      "-movflags", "+faststart", path.join(OUT, `${k}.mp4`)], { stdio: "inherit" });
    console.log(k, use.length, "프레임");
  }
  writeFileSync(path.join(OUT, "sim.js"), `window.SIM = ${JSON.stringify({ base: BASE, date: new Date(t0 * 1000 + 9 * 3600_000).toISOString().slice(0, 16).replace("T", " "), dur, steps, samples, roles: ROLES }, null, 1)};\n`);
  for (const f of ["Paperlogy-8ExtraBold.woff", "PretendardVariable.woff2", "WantedSans-ExtraBlack.sub.woff"]) copyFileSync(path.join(APP, "src", "fonts", f), path.join(OUT, f));
  copyFileSync(path.join(APP, "scripts", "roles-viewer.html"), path.join(OUT, "index.html"));
  rmSync(TMP, { recursive: true, force: true });
  console.log("끝:", OUT);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
