// 본선 시연 영상 — 운영 주소에서 '클린 레이드 한 판'을 실제로 돌리며 녹화한다.
//   pnpm demo:video            (DEMO_BASE=http://localhost:3100 으로 로컬도 가능)
//   pnpm demo:live             녹화 없이 같은 한 판을 화면 창에 띄워 구경(창을 닫으면 끝)
// 화면: 왼쪽 무대 전광판(1920×1080 을 축소), 오른쪽 심사위원 휴대폰, 아래 단계 자막(덱 19장 큐시트 순서).
// 관람객 크루 3팀은 화면 밖 브라우저로 함께 참여한다(골목 4곳을 모두 치워 골목 사진이 원래 색까지). 수거함 QR(서명) 자체는 화면에 나오지 않는다.
// 출력: ../video/줍파민_시연_클린레이드.mp4 (+ _poster.png, _sheet.png) — git 제외
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { chromium, devices, type Browser, type Frame, type Page } from "@playwright/test";

const APP = process.cwd();
const ROOT = path.resolve(APP, "..");
loadEnvConfig(ROOT, false, { info: () => {}, error: console.error });
const BASE = (process.env.DEMO_BASE || "https://jupamin.vercel.app").replace(/\/$/, "");
const PASS = process.env.ADMIN_PASSCODE || "";
const LIVE = process.argv.includes("--live");
const OUT_DIR = path.join(ROOT, "video");
const OUT = path.join(OUT_DIR, "줍파민_시연_클린레이드.mp4");
const FRAMES = path.join(os.tmpdir(), "jupamin-demo-frames");
const FIX = (f: string) => path.join(APP, "tests", "fixtures", "recognize", f);
type Bin = { id: string; label: string; cell_id: string; path: string };
// 시연 틀(HOST) 안의 함수들
type Host = {
  cap(n: number, t: string, s: string, c: string): void;
  bigLabel(a: string, b: string): void;
  card(html: string | null): void;
  bigSize(w: number, h: number, id: string): void;
  show(id: string): void;
};
const bins = (JSON.parse(readFileSync(path.join(ROOT, "bins", "bins.local.json"), "utf8")).bins as Bin[]).reduce<Record<string, Bin>>(
  (m, b) => ((m[b.id] = b), m),
  {},
);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const font = (file: string, family: string, fmt: string) =>
  `@font-face{font-family:${family};src:url(data:font/${fmt};base64,${readFileSync(path.join(APP, "src", "fonts", file)).toString("base64")}) format("${fmt}")}`;

// ------------------------------------------------------------ 시연 틀(같은 출처에서 띄워 iframe 이 1st-party 로 동작)
const HOST = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>
${font("Paperlogy-8ExtraBold.woff", "paperlogy", "woff")}
${font("PretendardVariable.woff2", "pretendard", "woff2")}
${font("WantedSans-ExtraBlack.sub.woff", "wanted", "woff")}
*{box-sizing:border-box;margin:0;padding:0}
body{width:1920px;height:1080px;overflow:hidden;background:#0F1522;color:#EEF2F6;font-family:pretendard,sans-serif;letter-spacing:-.015em;word-break:keep-all}
.glow{position:absolute;border-radius:50%;filter:blur(120px);pointer-events:none}
#top{position:absolute;left:48px;right:48px;top:22px;height:48px;display:flex;align-items:center;gap:14px}
#top .dot{width:14px;height:14px;border-radius:50%;background:#D2F54A;box-shadow:0 0 14px rgba(210,245,74,.9)}
#top h1{font-family:paperlogy;font-size:30px;color:#fff;letter-spacing:-.02em}
.chip{display:inline-flex;align-items:center;height:34px;padding:0 15px;border-radius:99px;font-size:17px;font-weight:800;white-space:nowrap}
.od{border:1.5px solid rgba(255,255,255,.35);color:#B4BCCB}
.lime{background:#D2F54A;color:#0F1522}
#bigwrap{position:absolute;left:48px;top:84px;width:1344px;height:756px;border-radius:22px;overflow:hidden;border:1.5px solid rgba(255,255,255,.22);box-shadow:0 20px 50px rgba(4,7,14,.55);background:#0F1522}
#big,#big2{position:absolute;left:0;top:0;width:1920px;height:1080px;border:0;transform:scale(.7);transform-origin:0 0;background:#0F1522;transition:opacity .5s}
#big2{opacity:0;pointer-events:none}
#phonewrap{position:absolute;left:1452px;top:72px;width:420px;height:792px;border-radius:52px;background:#05070C;border:2px solid #34405C;padding:13px;box-shadow:0 24px 60px rgba(0,0,0,.6)}
#phoneclip{width:390px;height:762px;border-radius:40px;overflow:hidden;background:#0F1522}
#ph{width:412px;height:805px;border:0;transform:scale(.9466);transform-origin:0 0;background:#0F1522}
.label{position:absolute;font-size:17px;font-weight:800;color:#8791A4;display:flex;align-items:center;gap:8px}
.label b{color:#B4BCCB}
#cap{position:absolute;left:48px;right:48px;top:902px;height:136px;display:flex;border-radius:8px;overflow:hidden}
#cap .head{width:180px;background:#D2F54A;color:#0F1522;display:flex;flex-direction:column;align-items:center;justify-content:center}
#cap .head small{font-family:wanted;font-size:20px;letter-spacing:.02em}
#cap .head b{font-family:wanted;font-size:64px;line-height:.95}
#cap .band{flex:1;background:#1A2333;display:flex;align-items:center;padding:0 36px;gap:24px}
#capT{font-family:paperlogy;font-size:40px;color:#fff;letter-spacing:-.02em;line-height:1.1}
#capS{margin-top:8px;font-size:22px;color:#B4BCCB}
#capC{margin-left:auto;height:46px;padding:0 20px;border:2.5px solid #D2F54A;color:#D2F54A;border-radius:12px;font-size:21px;font-weight:900;display:flex;align-items:center;white-space:nowrap}
.fade{animation:fade .45s ease-out both}
@keyframes fade{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
#card{position:absolute;inset:0;z-index:50;background:#0F1522;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;transition:opacity .6s}
#card.hide{opacity:0;pointer-events:none}
#card h2{font-family:paperlogy;font-size:92px;line-height:1.08;color:#fff;letter-spacing:-.02em}
#card h2 em{font-style:normal;color:#D2F54A}
#card p{margin-top:26px;font-size:30px;color:#B4BCCB}
#card .row{margin-top:34px;display:flex;gap:14px}
#card .row .chip{height:46px;font-size:21px;padding:0 22px}
</style></head><body>
<div class="glow" style="left:-200px;top:-200px;width:700px;height:700px;background:rgba(210,245,74,.12)"></div>
<div class="glow" style="right:-200px;bottom:-200px;width:620px;height:620px;background:rgba(255,107,69,.12)"></div>
<div id="top"><span class="dot"></span><h1>줍파민 본선 시연</h1><span class="chip od">실제 운영 주소 ${BASE.replace(/^https?:\/\//, "")}</span><span class="chip od" style="margin-left:auto">AI 인식 Gemini · 실시간 Supabase</span><span class="chip lime">팀 으라차차</span></div>
<div id="bigwrap"><iframe id="big" src="about:blank"></iframe><iframe id="big2" src="about:blank"></iframe></div>
<div class="label" style="left:56px;top:852px"><b id="bigLabel">운영 콘솔 /admin</b><span id="bigSub">· 노트북</span></div>
<div id="phonewrap"><div id="phoneclip"><iframe id="ph" src="about:blank"></iframe></div></div>
<div class="label" style="left:1470px;top:872px"><b>심사위원 휴대폰</b><span>· 앱 설치 없음</span></div>
<div id="cap"><div class="head"><small>STEP</small><b id="capN">1</b></div><div class="band"><div><p id="capT"></p><p id="capS"></p></div><span id="capC"></span></div></div>
<div id="card"><h2>밤 골목 쓰레기를 줍고 찍으면<br><em>칸이 반딧불처럼 켜져요</em></h2><p>줍파민 본선 시연 — 심사위원이 직접 치우는 '클린 레이드' 한 판</p>
<div class="row"><span class="chip od">실제 운영 주소에서 녹화</span><span class="chip od">AI 인식 · 수거함 인증 · 실시간 전광판</span><span class="chip lime">건대맛의거리 실데이터</span></div></div>
<script>
window.cap=(n,t,s,c)=>{const b=document.querySelector('#cap .band');b.classList.remove('fade');void b.offsetWidth;b.classList.add('fade');
document.getElementById('capN').textContent=n;document.getElementById('capT').textContent=t;document.getElementById('capS').textContent=s;document.getElementById('capC').textContent=c};
window.bigLabel=(a,b)=>{document.getElementById('bigLabel').textContent=a;document.getElementById('bigSub').textContent=b};
window.show=(id)=>{for(const x of ['big','big2']){const f=document.getElementById(x);f.style.opacity=x===id?'1':'0';f.style.pointerEvents=x===id?'auto':'none'}};
window.bigSize=(w,h,id)=>{const f=document.getElementById(id||'big');f.style.width=w+'px';f.style.height=h+'px';f.style.transform='scale('+(1344/w)+')'};
window.card=(html)=>{const c=document.getElementById('card');if(html){c.innerHTML=html;c.classList.remove('hide')}else c.classList.add('hide')};
</script></body></html>`;

// ------------------------------------------------------------ 동작 도우미
async function tap(f: Frame, sel: string, click = true) {
  const loc = f.locator(sel).first();
  await loc.waitFor({ state: "visible", timeout: 30_000 });
  await loc.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const d = document.createElement("div");
    d.style.cssText = `position:fixed;left:${r.left + r.width / 2 - 30}px;top:${r.top + r.height / 2 - 30}px;width:60px;height:60px;border-radius:50%;border:4px solid #D2F54A;background:rgba(210,245,74,.35);z-index:99999;pointer-events:none;transition:transform .6s ease-out,opacity .6s ease-out;transform:scale(.4);opacity:1`;
    document.body.appendChild(d);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      d.style.transform = "scale(1.5)";
      d.style.opacity = "0";
    }));
    setTimeout(() => d.remove(), 800);
  });
  await sleep(420);
  if (click) await loc.click().catch(() => loc.dispatchEvent("click"));
}

async function player(browser: Browser, photo: string) {
  const ctx = await browser.newContext({ ...devices["Pixel 7"] });
  const p = await ctx.newPage();
  await p.goto(`${BASE}/join`);
  await p.waitForSelector('[data-testid="join-page"][data-ready="1"]', { timeout: 30_000 });
  const crew = (await p.getByTestId("join-crew").innerText()).trim();
  await p.goto(`${BASE}/capture`);
  await p.getByTestId("capture-input").setInputFiles(FIX(photo));
  await p.getByTestId("result-card").waitFor({ timeout: 45_000 });
  if (await p.getByTestId("candidates").isVisible()) await p.getByTestId("candidates").locator("button").first().click();
  return { ctx, p, crew };
}

async function main() {
  if (!PASS) throw new Error("ADMIN_PASSCODE 없음(루트 .env.local)");
  rmSync(FRAMES, { recursive: true, force: true });
  mkdirSync(FRAMES, { recursive: true });
  mkdirSync(OUT_DIR, { recursive: true });

  // --live: 녹화 없이 화면 창으로(창 크기에 맞춰 축소) · 관람객 크루는 보이지 않는 브라우저에서
  const browser = LIVE
    ? await chromium.launch({ headless: false, args: ["--start-maximized"] })
    : await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const crowdBrowser = LIVE ? await chromium.launch() : browser;
  const ctx = await browser.newContext(LIVE ? { viewport: null } : { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  await ctx.route(`${BASE}/__demo`, (r) => r.fulfill({ contentType: "text/html; charset=utf-8", body: HOST }));
  const page: Page = await ctx.newPage();
  await page.goto(`${BASE}/__demo`);
  await page.evaluate(() => document.fonts.ready);
  // 창 크기에 맞춰 1920×1080 틀을 축소(문자열로 넘김 — tsx 가 함수에 붙이는 __name 이 브라우저엔 없다)
  if (LIVE)
    await page.evaluate(`(() => {
      const fit = () => { document.body.style.transformOrigin = "0 0"; document.body.style.transform = "scale(" + Math.min(innerWidth / 1920, innerHeight / 1080) + ")"; };
      document.documentElement.style.cssText = "overflow:hidden;background:#0F1522";
      fit();
      addEventListener("resize", fit);
    })()`);
  const big = (await (await page.$("#big"))!.contentFrame())!;
  const big2 = (await (await page.$("#big2"))!.contentFrame())!; // 전광판(뒤에서 미리 띄움)
  const ph = (await (await page.$("#ph"))!.contentFrame())!;
  const cap = (n: number, t: string, s: string, c: string) => page.evaluate(([n, t, s, c]) => (window as unknown as Host).cap(n, t, s, c), [n, t, s, c] as const);
  const bigLabel = (a: string, b: string) => page.evaluate(([a, b]) => (window as unknown as Host).bigLabel(a, b), [a, b] as const);
  const card = (html: string | null) => page.evaluate((h) => (window as unknown as Host).card(h), html);
  const bigSize = (w: number, h: number, id = "big") => page.evaluate(([w, h, id]) => (window as unknown as Host).bigSize(w, h, id), [w, h, id] as const);
  const show = (id: string) => page.evaluate((i) => (window as unknown as Host).show(i), id);

  // 녹화(화면이 바뀔 때마다 프레임 + 시각)
  const cdp = await ctx.newCDPSession(page);
  const frames: { file: string; t: number }[] = [];
  cdp.on("Page.screencastFrame", (e: { data: string; sessionId: number; metadata: { timestamp?: number } }) => {
    const file = path.join(FRAMES, `f${String(frames.length + 1).padStart(6, "0")}.jpg`);
    writeFileSync(file, Buffer.from(e.data, "base64"));
    frames.push({ file, t: e.metadata.timestamp ?? Date.now() / 1000 });
    cdp.send("Page.screencastFrameAck", { sessionId: e.sessionId }).catch(() => {});
  });
  if (!LIVE) await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
  const t0 = Date.now();
  const mark = (s: string) => console.log(`${((Date.now() - t0) / 1000).toFixed(1).padStart(6)}s  ${s}`);

  // 0) 여는 카드
  await bigSize(1280, 720);
  await Promise.all([big.goto(`${BASE}/admin`), ph.goto(`${BASE}/`)]);
  await sleep(3800);

  // 1) 운영자: 레이드 시작
  await card(null);
  await cap(1, "운영자가 5분 '클린 레이드'를 시작해요", "운영 콘솔 /admin — 운영 암호로 잠금 · 목표는 시연 수거함 4곳의 건대 골목 칸", "준비");
  mark("운영 콘솔");
  await sleep(1400);
  await tap(big, '[data-testid="admin-code"]');
  await big.locator('[data-testid="admin-code"]').pressSequentially(PASS, { delay: 30 });
  await tap(big, '[data-testid="admin-login"]');
  await big.waitForSelector('[data-testid="admin-page"][data-auth="1"]');
  const before = await big.getAttribute('[data-testid="admin-page"]', "data-live");
  await big.locator('[data-testid="admin-name"]').fill("본선 미니 레이드");
  await sleep(900);
  await tap(big, '[data-testid="admin-min-5"]');
  await sleep(500);
  await tap(big, '[data-testid="admin-start"]');
  let raidId = "";
  for (let i = 0; i < 60 && (!raidId || raidId === before); i++) {
    await sleep(250);
    raidId = (await big.getAttribute('[data-testid="admin-page"]', "data-live")) || "";
  }
  if (!raidId || raidId === before) throw new Error("레이드가 시작되지 않았어요");
  await sleep(1800);

  // 관람객 크루 3팀 준비(화면 밖)
  const crowd = Promise.all([player(crowdBrowser, "bottle_soju_1.jpg"), player(crowdBrowser, "can_soda_1.jpg"), player(crowdBrowser, "cup_plastic_1.jpg")]);

  // 2) 무대 전광판
  await big2.goto(`${BASE}/stage/${raidId}`);
  await big2.waitForSelector('[data-testid="stage-page"][data-ready="1"][data-target="4"][data-live="1"]', { timeout: 45_000 });
  await sleep(800);
  await bigLabel("무대 전광판 /stage", "· 노트북·TV 1920×1080");
  await cap(2, "무대 전광판이 켜져요", "건대맛의거리 실제 골목 칸 4곳이 목표(코랄) · 남은 시간 · 입장 QR", "0:00");
  await show("big2");
  mark("전광판");
  await sleep(4200);

  // 3) QR 접속 → 크루 자동 생성
  await cap(3, "QR 한 번이면 바로 퀘스트", "앱 설치·로그인 없이 익명 접속 → 크루 자동 생성", "0:00–0:30 QR 접속");
  await ph.goto(`${BASE}/join`);
  await ph.waitForSelector('[data-testid="join-page"][data-ready="1"]', { timeout: 30_000 });
  mark("QR 접속");
  await sleep(2600);
  await tap(ph, '[data-testid="join-go"]');

  // 4) 반딧불 맵
  await ph.waitForSelector('[data-testid="map-page"][data-ready="1"]', { timeout: 45_000 });
  await cap(4, "반딧불 맵: 레이드 남은 시간 · 위험 칸", "실데이터 위험 지수 칸 위에 오늘의 퀘스트 · 레이드 순위", "0:00–0:30 QR 접속");
  mark("반딧불 맵");
  await sleep(3800);

  // 5) 촬영 → AI 인식
  await cap(5, "빈 캔을 찍으면 줍깨비가 튀어나와요", "Gemini 비전이 품목·재질·브랜드를 2초 안팎에 → 쓰레기 도깨비를 호리병에 쏙", "0:30–2:00 미니 레이드");
  await tap(ph, '[data-testid="tab-capture"]');
  await ph.waitForSelector('[data-testid="capture-page"]');
  await sleep(1200);
  await tap(ph, '[data-testid="capture-button"]', false);
  await ph.locator('[data-testid="capture-input"]').setInputFiles(FIX("can_beer_1.jpg"));
  await ph.waitForSelector('[data-testid="result-card"]', { timeout: 45_000 });
  if (await ph.locator('[data-testid="candidates"]').isVisible()) await tap(ph, '[data-testid="candidates"] button');
  mark("인식 결과");
  await sleep(4600);

  // 5-1) 같은 캔 두 개 더 → 3번째를 넣으면 진화
  await cap(6, "같은 캔을 세 번 주우면 줍깨비가 진화해요", "두 개 더 주워 찍기 — '수거함에 넣으면 거품장군으로 진화해요!'", "0:30–2:00 미니 레이드");
  for (let n = 0; n < 2; n++) {
    const prev = await ph.getAttribute('[data-testid="result-card"]', "data-pickup");
    await sleep(900);
    await tap(ph, 'button:has-text("또 찍기")', false);
    // 같은 사진을 또 올리면 막히므로(어뷰징 대책) 다른 각도 사진
    await ph.locator('[data-testid="capture-input"]').setInputFiles(path.join(APP, "tests", "fixtures", "abuse", n ? "can_beer_1_c.jpg" : "can_beer_1_b.jpg"));
    // 새 결과 카드(다른 줍기 id)가 뜰 때까지 — 다시 찍는 동안엔 카드가 잠깐 사라진다
    await ph.waitForFunction(
      `(() => { const v = document.querySelector('[data-testid="result-card"]')?.getAttribute("data-pickup"); return !!v && v !== ${JSON.stringify(prev)}; })()`,
      null,
      { timeout: 45_000 },
    );
    if (await ph.locator('[data-testid="candidates"]').isVisible()) await tap(ph, '[data-testid="candidates"] button');
    await sleep(n === 0 ? 2600 : 4200);
  }
  mark("같은 캔 3개 · 진화 안내");

  // 6) 수거함 QR 인증
  await cap(7, "다 쓴 캔은 수거함에, QR은 한 번만", "서명된 인증 링크 — 진짜 버려야 수집 완료 · 대기 중인 줍기 3개를 한꺼번에", "2:00–2:40 버리기 인증");
  await sleep(1600);
  await ph.goto(`${BASE}${bins.B02.path}`);
  await ph.waitForSelector('[data-testid="bin-success"]', { timeout: 30_000 });
  await cap(8, "'뚝딱!' 정화 — 그리고 진화!", `흑백 줍깨비가 컬러로 · 3번째 캔은 거품장군으로 진화(+30P) · 전광판엔 1초 안에 '정화 완료!'`, "2:40–3:20 실시간 순위");
  mark("수거함 인증 · 정화 완료");
  await sleep(2200);
  await ph.evaluate(`document.querySelector('[data-testid="bin-items"]')?.scrollIntoView({ behavior: "smooth", block: "center" })`);
  await sleep(5200);

  // 7) 관람객 크루 합류
  const [a, b, c] = await crowd;
  await cap(9, "다른 크루도 합류해 순위 경쟁", "관람객 크루가 각자 줍고 인증 — 순위표와 골목 사진이 한 단계씩", "2:40–3:20 실시간 순위");
  await a.p.goto(`${BASE}${bins.B03.path}`);
  await a.p.getByTestId("bin-success").waitFor({ timeout: 30_000 });
  mark(`관람객 1 (${bins.B03.label})`);
  await sleep(3800);
  await b.p.goto(`${BASE}${bins.B04.path}`);
  await b.p.getByTestId("bin-success").waitFor({ timeout: 30_000 });
  mark(`관람객 2 (${bins.B04.label})`);
  await sleep(3800);
  await cap(10, "골목 4곳을 다 치우면 원래 색으로", `${bins.B01.label}까지 정화 — 흑백·쓰레기 가득이던 골목 사진(연출)이 깨끗한 밤거리로`, "2:40–3:20 실시간 순위");
  await c.p.goto(`${BASE}${bins.B01.path}`);
  await c.p.getByTestId("bin-success").waitFor({ timeout: 30_000 });
  mark(`관람객 3 (${bins.B01.label}) · 골목 4/4`);
  await sleep(5200);

  // 8) 내 휴대폰 반딧불 맵
  await cap(11, "내 휴대폰에도 칸이 밝아져요", "반딧불 맵 — 방금 치운 골목 칸이 빛나고, 레이드 순위에 우리 크루", "2:40–3:20 실시간 순위");
  await tap(ph, '[data-testid="bin-to-map"]');
  await ph.waitForSelector('[data-testid="map-page"][data-ready="1"]', { timeout: 45_000 });
  mark("내 맵");
  await sleep(4800);

  // 9) 종료 → 시상대
  await cap(12, "레이드 종료 → 시상대", "운영자가 종료하면 전광판엔 최종 순위와 되살린 골목, 휴대폰엔 우리 크루 순위", "3:20");
  await page.evaluate(
    ([u, k]) => fetch(u, { method: "POST", headers: { "content-type": "application/json", "x-admin-key": k }, body: JSON.stringify({ action: "end" }) }).then((r) => r.status),
    [`${BASE}/api/admin/raids/${raidId}`, PASS] as const,
  );
  await big2.waitForSelector('[data-testid="stage-final"]', { timeout: 20_000 });
  const tFinal = Date.now();
  await ph.goto(`${BASE}/map`);
  await ph.waitForSelector('[data-testid="map-raid-bar"][data-phase="ended"]', { timeout: 20_000 });
  mark("시상대");
  await bigSize(1280, 720);
  await big.goto(`${BASE}/risk`);
  await big.waitForSelector('[data-testid="risk-page"][data-ready="1"]', { timeout: 45_000 });
  await sleep(Math.max(3000, 8000 - (Date.now() - tFinal))); // 시상대 골목 사진이 흑백에서 4단계까지 다 바뀐 뒤

  // 10) 데이터 엔진: 위험 지수 지도
  await bigLabel("위험 지수 지도 /risk", "· 발표 화면");
  await cap(13, "데이터 엔진: 언제 어디가 더러워질까", "서울 열린데이터(생활인구·편의점·S-DoT) → 40m 육각 칸 × 24시간 위험 지수", "3:20–4:20 실데이터 지도");
  await show("big");
  await sleep(1400);
  await tap(big, '[data-testid="play"]');
  mark("위험 지수 재생");
  await sleep(8000);

  // 11) 닫는 카드
  await card(
    `<h2>QR 한 번이면<br><em>바로 퀘스트</em></h2><p>줍고 · 찍고 · 수거함 QR — 치운 칸이 반딧불처럼 켜져요</p>` +
      `<div class="row"><span class="chip lime">줍파민</span><span class="chip od">${BASE.replace(/^https?:\/\//, "")}</span><span class="chip od">2026 서울 야간경제 활성화 해커톤 · 팀 으라차차</span></div>`,
  );
  await sleep(4200);
  if (LIVE) {
    await card(null);
    await bigLabel("무대 전광판 /stage", "· 레이드 끝");
    await show("big2");
    await cap(14, "시뮬레이션 끝", "창을 닫으면 끝나요 · 10분 뒤 자동으로 닫혀요", "끝");
    mark("구경 중 — 창을 닫으면 끝");
    await Promise.race([new Promise((r) => browser.once("disconnected", r)), sleep(10 * 60_000)]);
    await Promise.all([a.ctx.close(), b.ctx.close(), c.ctx.close()]).catch(() => {});
    await crowdBrowser.close();
    await browser.close().catch(() => {});
    return;
  }
  await cdp.send("Page.stopScreencast");
  await sleep(300);
  mark(`녹화 끝 · 프레임 ${frames.length}장`);
  await Promise.all([a.ctx.close(), b.ctx.close(), c.ctx.close()]);
  await browser.close();

  // ------------------------------------------------------------ MP4 만들기(화면이 바뀐 시각대로 프레임 길이를 맞춤)
  const list = frames
    .map((f, i) => {
      const next = frames[i + 1]?.t ?? f.t + 1.5;
      return `file '${f.file.replace(/\\/g, "/")}'\nduration ${Math.max(1 / 60, next - f.t).toFixed(4)}`;
    })
    .join("\n");
  const listFile = path.join(FRAMES, "list.txt");
  writeFileSync(listFile, `${list}\nfile '${frames[frames.length - 1].file.replace(/\\/g, "/")}'\n`);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", listFile,
    "-vf", "fps=30,scale=1920:1080:flags=lanczos,format=yuv420p", "-c:v", "libx264", "-preset", "slow", "-crf", "18",
    "-movflags", "+faststart", OUT], { stdio: "inherit" });
  const base = OUT.replace(/\.mp4$/, "");
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-ss", "40", "-i", OUT, "-frames:v", "1", `${base}_poster.png`]);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", OUT, "-vf", "fps=1/7,scale=640:-1,tile=4x4", "-frames:v", "1", `${base}_sheet.png`]);
  rmSync(FRAMES, { recursive: true, force: true });
  console.log(`영상: ${OUT}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
