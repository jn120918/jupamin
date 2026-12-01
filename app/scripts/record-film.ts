// 본선 시연 영상(약 2분 20초, 1920×1080, 소리) — 운영 주소에서 레이드 한 판을 실제로 돌리며 네 마디(줍는다 · 쌓인다 · 나눈다 · 돌아온다)를 다섯 사람의 자리에서 보여 준다:
// 주최사(운영 콘솔에서 해산 시각을 보고 레이드 시작) → 청년(줍기 · 수거함 뚝딱) → 구청·기업(같은 순간) → 시상대 → 기업(ESG 요약·PDF 받기) → 구청(효과 리포트·인쇄) → 상인(쿠폰 사용).
// 받은 파일은 그 순간 실제로 내려받은 CSV 내용과, 같은 주소의 인쇄 모양을 PDF 로 뽑은 그림이다.
//   pnpm tsx scripts/record-film.ts [주소]      기본 https://jupamin.vercel.app
// 오른쪽 청년 휴대폰, 왼쪽 전광판 · 구청 · 기업 · 상인 화면(모두 운영 앱을 그대로 띄운 것). AI 인식 · 인증 · 쿠폰은 전부 실제 서버가 처리한다.
// 카메라 자리에는 준비한 사진을 흔들어 보여 준다(getUserMedia 를 캔버스로 바꿈). 소리는 앱이 그 순간 실제로 낸 효과음을 기록해 같은 시각에 넣는다.
// 관람객 크루 3팀은 화면 밖에서 참여. 출력: ../video/줍파민_시연.mp4 (+ _poster.png, _sheet.png) — git 제외
// 운영 DB 에 레이드 1판 · 크루 4팀 · 줍기 5건 · 쿠폰 1장이 남는다. 진행 중 레이드가 있으면 끝내므로 시연 중엔 돌리지 말 것.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { chromium, type Browser, type Frame, type Page } from "@playwright/test";

const APP = process.cwd();
const ROOT = path.resolve(APP, "..");
loadEnvConfig(ROOT, false, { info: () => {}, error: console.error });
const BASE = (process.argv[2] || "https://jupamin.vercel.app").replace(/\/$/, "");
const PASS = process.env.ADMIN_PASSCODE || "";
const OUT = path.join(ROOT, "video", "줍파민_시연.mp4");
const TMP = path.join(os.tmpdir(), "jupamin-film");
const FIX = (f: string) => path.join(APP, "tests", "fixtures", f);
const bins = JSON.parse(readFileSync(path.join(ROOT, "bins", "bins.local.json"), "utf8")).bins as { id: string; path: string; label: string }[];
const bin = (id: string) => bins.find((b) => b.id === id)!;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const b64 = (f: string) => readFileSync(f).toString("base64");
const font = (file: string, family: string, fmt: string) => `@font-face{font-family:${family};src:url(data:font/${fmt};base64,${b64(path.join(APP, "src", "fonts", file))}) format("${fmt}")}`;
const SHOP = "S03";
const CAMS = { can: FIX("recognize/can_soda_1.jpg"), cup: FIX("abuse/demo_cup.jpg") };

const HOST = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>
${font("Paperlogy-8ExtraBold.woff", "paperlogy", "woff")}
${font("PretendardVariable.woff2", "pretendard", "woff2")}
${font("WantedSans-ExtraBlack.sub.woff", "wanted", "woff")}
*{box-sizing:border-box;margin:0;padding:0}
body{width:1920px;height:1080px;overflow:hidden;background:#0F1522;color:#EEF2F6;font-family:pretendard,sans-serif;letter-spacing:-.015em;word-break:keep-all}
.glow{position:absolute;border-radius:50%;filter:blur(120px);pointer-events:none}
#top{position:absolute;left:48px;right:48px;top:24px;height:46px;display:flex;align-items:center;gap:14px}
#top .dot{width:14px;height:14px;border-radius:50%;background:#D2F54A;box-shadow:0 0 14px rgba(210,245,74,.9)}
#top h1{font-family:paperlogy;font-weight:400;font-size:30px;color:#fff;letter-spacing:-.02em}
.chip{display:inline-flex;align-items:center;height:34px;padding:0 15px;border-radius:99px;font-size:17px;font-weight:700;white-space:nowrap;border:1.5px solid rgba(255,255,255,.28);color:#B4BCCB}
.pan{position:absolute;border-radius:20px;overflow:hidden;border:1.5px solid rgba(255,255,255,.2);background:#0F1522;box-shadow:0 18px 46px rgba(4,7,14,.5);transition:left .7s cubic-bezier(.2,.8,.2,1),top .7s cubic-bezier(.2,.8,.2,1),width .7s cubic-bezier(.2,.8,.2,1),height .7s cubic-bezier(.2,.8,.2,1),opacity .5s}
.pan iframe{position:absolute;left:0;top:0;border:0;transform-origin:0 0;transition:transform .7s cubic-bezier(.2,.8,.2,1);background:#0F1522}
.pan .nm{position:absolute;left:14px;bottom:12px;height:34px;padding:0 14px;border-radius:9px;background:rgba(15,21,34,.92);color:#fff;font-size:17px;font-weight:800;display:flex;align-items:center;gap:8px}
.pan .nm i{width:9px;height:9px;border-radius:50%;background:#D2F54A}
.pan .up{position:absolute;right:14px;bottom:12px;height:46px;padding:0 18px;border-radius:12px;background:#D2F54A;color:#0F1522;font-size:20px;font-weight:800;display:flex;align-items:center;gap:8px;opacity:0;transform:translateY(16px) scale(.8)}
.pan .up b{font-family:wanted;font-weight:400;font-size:26px}
.pan .up.on{animation:up .5s cubic-bezier(.2,1.4,.4,1) both}
@keyframes up{to{opacity:1;transform:none}}
.pan.hit{animation:hit 1.1s ease-out}
@keyframes hit{0%{box-shadow:0 0 0 0 rgba(210,245,74,.9)}100%{box-shadow:0 0 0 26px rgba(210,245,74,0)}}
#phone{position:absolute;left:1452px;top:78px;width:420px;height:810px;border-radius:54px;background:#05070C;border:2px solid #34405C;padding:13px;box-shadow:0 24px 60px rgba(0,0,0,.6)}
#phone div{width:390px;height:780px;border-radius:42px;overflow:hidden;background:#0F1522}
#ph{width:390px;height:780px;border:0}
#roles{position:absolute;left:50%;top:27px;transform:translateX(-50%);display:flex;gap:8px}
#roles span{height:40px;padding:0 20px;border-radius:99px;font-size:19px;font-weight:800;display:flex;align-items:center;color:#8791A4;background:rgba(255,255,255,.06);border:1.5px solid rgba(255,255,255,.12);transition:all .4s}
#roles span.on{background:#D2F54A;color:#0F1522;border-color:#D2F54A}
#phone{transition:transform .7s cubic-bezier(.2,.8,.2,1),opacity .5s}
body.wide .pan .nm{display:none}
#phone.off{transform:translateX(540px);opacity:0}
#files{position:absolute;left:1362px;top:92px;width:510px;height:772px;z-index:3;opacity:0;pointer-events:none;transition:opacity .4s}
#files.on{opacity:1}
#files h4{font-family:paperlogy;font-weight:400;font-size:26px;color:#fff;height:40px}
#files h4 small{font-family:pretendard;font-size:17px;font-weight:700;color:#8791A4;margin-left:12px}
.fc{position:absolute;left:0;right:0;border-radius:18px;overflow:hidden;background:#fff;color:#141A26;box-shadow:0 18px 46px rgba(4,7,14,.5);opacity:0;transform:translateY(40px) scale(.94)}
.fc.on{animation:fc .6s cubic-bezier(.2,1.2,.3,1) both}
@keyframes fc{to{opacity:1;transform:none}}
.fc .fh{height:66px;padding:0 18px;display:flex;align-items:center;gap:13px;background:#1A2333;color:#fff}
.fc .fh i{flex:none;width:46px;height:46px;border-radius:11px;display:grid;place-items:center;font-style:normal;font-family:wanted;font-size:15px;background:#D2F54A;color:#0F1522}
.fc .fh i.pdf{background:#FF6B45;color:#fff}
.fc .fh b{display:block;font-size:17px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:400px}
.fc .fh small{display:block;margin-top:2px;font-size:14px;font-weight:600;color:#B4BCCB}
.fc table{width:100%;border-collapse:collapse;font-size:14.5px;table-layout:fixed}
.fc td{height:29px;padding:0 10px;border:1px solid #E3E5DD;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fc td:first-child{width:34px;padding:0;text-align:center;background:#F2F3EE;color:#9AA0AB;font-size:12px}
.fc td:nth-child(2){font-weight:700}
.fc img{display:block;width:100%}
#finger{position:absolute;z-index:40;width:54px;height:54px;margin:-27px 0 0 -27px;border-radius:50%;border:4px solid #fff;background:rgba(255,255,255,.3);opacity:0;pointer-events:none;transition:opacity .2s}
#cap{position:absolute;left:48px;right:48px;top:910px;height:134px;display:flex;border-radius:14px;overflow:hidden}
#cap .head{width:196px;background:#D2F54A;color:#0F1522;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px}
#cap .head small{font-family:wanted;font-size:24px}
#cap .head b{font-family:paperlogy;font-weight:400;font-size:40px;letter-spacing:-.02em}
#cap .band{flex:1;background:#1A2333;display:flex;align-items:center;padding:0 38px;gap:26px}
#capT{font-family:paperlogy;font-size:42px;color:#fff;letter-spacing:-.02em;line-height:1.1}
#capS{margin-top:9px;font-size:23px;color:#B4BCCB}
#dots{margin-left:auto;display:flex;gap:9px}
#dots svg{width:40px;height:36px}
.fade>div{animation:fade .5s ease-out both}
@keyframes fade{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
#card{position:absolute;inset:0;z-index:60;background:#0F1522;display:grid;grid-template-columns:1fr 760px;align-items:center;padding:0 110px;transition:opacity .7s}
#card.hide{opacity:0;pointer-events:none}
#card h2{font-family:paperlogy;font-weight:400;font-size:128px;line-height:1.05;color:#fff;letter-spacing:-.02em}
#card h2 em,#card h3 em{font-style:normal;color:#D2F54A}
#card h3{font-family:paperlogy;font-weight:400;font-size:76px;line-height:1.15;color:#fff}
#card p{margin-top:30px;font-size:32px;line-height:1.5;color:#B4BCCB}
#card p.s{font-size:20px;color:#8791A4;margin-top:44px;line-height:1.6}
#card img{height:860px;justify-self:center;filter:drop-shadow(0 30px 40px rgba(4,7,14,.7))}
#card .w{display:flex;gap:14px;margin-top:40px}
#card .w span{height:62px;padding:0 28px;border-radius:14px;background:#D2F54A;color:#0F1522;font-family:paperlogy;font-size:32px;display:flex;align-items:center}
</style></head><body>
<div class="glow" style="left:-200px;top:-240px;width:700px;height:700px;background:rgba(210,245,74,.12)"></div>
<div class="glow" style="right:-160px;bottom:-220px;width:620px;height:620px;background:rgba(255,107,69,.1)"></div>
<div id="top"><span class="dot"></span><h1>줍파민</h1><span class="chip">실제 운영 앱 ${BASE.replace(/^https?:\/\//, "")}</span><span class="chip" style="margin-left:auto">카메라 자리에는 준비한 사진</span><span class="chip">시험 기록, 가상 가게</span></div>
${["stage", "gu", "brand", "shop", "admin"].map((k) => `<div class="pan" id="p_${k}"><iframe id="${k}" src="about:blank"></iframe>${k === "gu" || k === "brand" ? `<span class="nm"><i></i>${k === "gu" ? "구청" : "기업"}</span>` : ""}<span class="up"></span></div>`).join("")}
<div id="phone"><div><iframe id="ph" src="about:blank" allow="camera *; microphone *"></iframe></div></div>
<div id="finger"></div>
<div id="roles"><span data-r="org">주최사</span><span data-r="young">청년</span><span data-r="brand">기업</span><span data-r="gu">구청</span><span data-r="shop">상인</span></div>
<div id="files"></div>
<div id="cap"><div class="head"><small id="capN"></small><b id="capW"></b></div><div class="band"><div><p id="capT"></p><p id="capS"></p></div><div id="dots"></div></div></div>
<div id="card"></div>
<script>
const SIZE={stage:[1920,1080],gu:[1440,1000],brand:[1440,1000],shop:[620,628],admin:[1240,1000]};
for(const k in SIZE){const f=document.getElementById(k);f.style.width=SIZE[k][0]+'px';f.style.height=SIZE[k][1]+'px'}
// 배치: [왼쪽, 위, 너비, 높이, 축소, 옮김x, 옮김y]
const X=48,Y=92;
const MODES={
 solo:{stage:[0,0,1370,772,.7135,0,0]},
 trio:{stage:[0,0,1370,446,.7135,0,-192],gu:[0,462,677,310,.575,-131,-76],brand:[693,462,677,310,.575,-131,-118]},
 admin:{admin:[0,0,1824,772,1.7,-84,0],wide:1},
 brandw:{brand:[0,0,1824,772,1.2667,0,-118],wide:1},
 guw:{gu:[0,0,1824,772,1.2667,0,0],wide:1},
 brand:{brand:[0,0,1290,772,1.075,-120,-118],wide:1},
 gu:{gu:[0,0,1290,772,1.075,-120,0],wide:1},
 shop:{shop:[0,0,748,772,1.2065,0,0],gu:[764,0,606,772,.98,-712,-100]},
};
window.setMode=(m)=>{const M=MODES[m];document.getElementById('phone').classList.toggle('off',!!M.wide);document.body.classList.toggle('wide',!!M.wide);document.getElementById('files').classList.toggle('on',m==='brand'||m==='gu');for(const k in SIZE){const p=document.getElementById('p_'+k),c=M[k];if(!c){p.style.opacity=0;p.style.zIndex=0;continue}
 p.style.cssText='opacity:1;z-index:2;left:'+(X+c[0])+'px;top:'+(Y+c[1])+'px;width:'+c[2]+'px;height:'+c[3]+'px';
 document.getElementById(k).style.transform='scale('+c[4]+') translate('+c[5]+'px,'+c[6]+'px)'}};
window.cap=(n,w,t,s)=>{const b=document.querySelector('#cap .band');b.classList.remove('fade');void b.offsetWidth;b.classList.add('fade');
 const lit=Math.abs(n);capN.textContent=n>0?n+' / 4':'';capW.textContent=w;capT.textContent=t;capS.textContent=s;
 dots.innerHTML=[1,2,3,4].map(i=>'<svg viewBox="0 0 40 36"><polygon points="10,1 30,1 39,18 30,35 10,35 1,18" fill="'+(i<=lit?'#D2F54A':'none')+'" stroke="'+(i<=lit?'#D2F54A':'#4A5878')+'" stroke-width="2"/></svg>').join('')};
window.up=(k,html)=>{const p=document.getElementById('p_'+k),u=p.querySelector('.up');u.classList.remove('on');void u.offsetWidth;u.innerHTML=html;if(html){u.classList.add('on');p.classList.remove('hit');void p.offsetWidth;p.classList.add('hit')}};
window.role=(...r)=>document.querySelectorAll('#roles span').forEach(e=>e.classList.toggle('on',r.includes(e.dataset.r)));
window.files=(h)=>{document.getElementById('files').innerHTML=h};
window.file=(id)=>{const e=document.getElementById(id);e.classList.remove('on');void e.offsetWidth;e.classList.add('on')};
window.card=(h)=>{const c=document.getElementById('card');if(h){c.innerHTML=h;c.classList.remove('hide')}else c.classList.add('hide')};
window.finger=(x,y,o)=>{const f=document.getElementById('finger');f.style.left=x+'px';f.style.top=y+'px';f.style.opacity=o};
window.__cams={};window.__camKey='can';window.__sfx=[];
</script></body></html>`;

// 모든 프레임: 운영 암호(구청·기업·상인 화면) · 카메라 자리에 준비한 사진 · 앱이 낸 소리 기록
const INIT = `(() => {
  try { sessionStorage.setItem("jupamin-admin", ${JSON.stringify(PASS)}) } catch {}
  const top = window.top;
  window.print = () => { top.__printed = (top.__printed || 0) + 1; };
  if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => {
    await new Promise((r) => setTimeout(r, 350));
    const c = document.createElement("canvas"); c.width = 960; c.height = 1280; const x = c.getContext("2d"); const t0 = performance.now();
    const s = c.captureStream(30); const tr = s.getVideoTracks()[0];
    const draw = () => { if (tr.readyState !== "live") return; const im = top.__cams[top.__camKey]; const t = (performance.now() - t0) / 1000;
      if (im) { const k = Math.max(960 / im.naturalWidth, 1280 / im.naturalHeight) * (1.06 + 0.012 * Math.sin(t * 1.3)); const w = im.naturalWidth * k, h = im.naturalHeight * k; x.save(); x.translate(480 + 9 * Math.sin(t * 1.7), 640 + 8 * Math.cos(t * 1.1)); x.rotate(0.008 * Math.sin(t * 0.9)); x.drawImage(im, -w / 2, -h / 2, w, h); x.restore(); }
      requestAnimationFrame(draw); };
    draw(); return s;
  };
  const names = new WeakMap(), bufs = new WeakMap(), gains = new WeakMap(); const f0 = window.fetch;
  window.fetch = async (...a) => { const r = await f0(...a); const m = String(a[0]?.url ?? a[0]).match(/\\/sfx\\/(\\w+)\\.mp3/); if (m) { const g = r.arrayBuffer.bind(r); r.arrayBuffer = async () => { const b = await g(); bufs.set(b, m[1]); return b; }; } return r; };
  if (window.AudioContext) {
    const d = AudioContext.prototype.decodeAudioData; AudioContext.prototype.decodeAudioData = function (b, ...a) { const n = bufs.get(b); return d.call(this, b, ...a).then((x) => { if (n) names.set(x, n); return x; }); };
    const c = AudioNode.prototype.connect; AudioNode.prototype.connect = function (n, ...a) { if (n instanceof GainNode) gains.set(this, n); return c.call(this, n, ...a); };
    const s = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (w = 0, ...a) { const n = names.get(this.buffer); if (n) top.__sfx.push({ n, v: gains.get(this)?.gain.value ?? 1, r: this.playbackRate.value, t: Date.now() / 1000 + Math.max(0, w - this.context.currentTime) }); return s.call(this, w, ...a); };
  }
})();`;

async function main() {
  if (!PASS) throw new Error("ADMIN_PASSCODE 없음(루트 .env.local)");
  rmSync(TMP, { recursive: true, force: true });
  mkdirSync(TMP, { recursive: true });
  const br = await chromium.launch({ channel: "chromium", args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"] });
  const crowdBr = await chromium.launch({ channel: "chromium" });
  const ctx = await br.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, locale: "ko-KR", timezoneId: "Asia/Seoul", permissions: ["camera"] });
  await ctx.addInitScript(INIT);
  await ctx.route(`${BASE}/__film`, (r) => r.fulfill({ contentType: "text/html; charset=utf-8", body: HOST }));
  const page: Page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("화면 오류", e.message.slice(0, 160)));
  await page.goto(`${BASE}/__film`);
  await page.evaluate(
    (c) => Promise.all(Object.entries(c).map(([k, v]) => new Promise((ok) => { const i = new Image(); i.onload = () => { (window as never as { __cams: Record<string, HTMLImageElement> }).__cams[k] = i; ok(0); }; i.src = v; }))),
    Object.fromEntries(Object.entries(CAMS).map(([k, f]) => [k, `data:image/jpeg;base64,${b64(f)}`])),
  );
  await page.evaluate(() => document.fonts.ready);
  const fr = {} as Record<"stage" | "gu" | "brand" | "shop" | "admin" | "ph", Frame>;
  for (const k of ["stage", "gu", "brand", "shop", "admin", "ph"] as const) fr[k] = (await (await page.$(`#${k}`))!.contentFrame())!;
  const js = (s: string) => page.evaluate(s);
  const cap = (n: number, w: string, t: string, s: string) => js(`cap(${n}, ${JSON.stringify(w)}, ${JSON.stringify(t)}, ${JSON.stringify(s)})`);
  const mode = (m: string) => js(`setMode(${JSON.stringify(m)})`);
  const up = (k: string, h: string) => js(`up(${JSON.stringify(k)}, ${JSON.stringify(h)})`);
  const hero = `<img src="/hero/gourd.webp">`;

  // ---------------------------------------------------------------- 준비(녹화 전)
  await js(`setMode("admin"); role("org"); card(${JSON.stringify(`<div><h2>서울의 밤을<br><em>줍는 도파민</em></h2><p>쓰레기 줍고, 줍깨비 잡고,<br>깜깜한 골목에 불 켜기!</p></div>${hero}`)})`);
  const api = ctx.request;
  const hd = { headers: { "x-admin-key": PASS } };
  type Raids = { raids: { id: string; status: string }[] };
  const last = ((await (await api.get(`${BASE}/api/admin/raids`, hd)).json()) as Raids).raids;
  if (last.some((r) => r.status === "live")) throw new Error("진행 중인 레이드가 있어요 — 끝난 뒤에 다시");
  let raid = "";
  const crowd = async (b: Browser, f: string) => {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const p = await c.newPage();
    await p.goto(`${BASE}/join`);
    await p.waitForSelector('[data-testid="join-page"][data-ready="1"]', { timeout: 40_000 });
    await p.goto(`${BASE}/capture`);
    await p.getByTestId("capture-input").setInputFiles(FIX(f));
    await p.waitForSelector('[data-testid="result-card"]', { timeout: 70_000 });
    return p;
  };
  try {
    await Promise.all([
      fr.stage.goto(`${BASE}/stage/${last[0].id}`),
      fr.admin.goto(`${BASE}/admin`),
      fr.gu.goto(`${BASE}/report/gu?p=all`),
      fr.brand.goto(`${BASE}/report/brand?p=all&b=${encodeURIComponent("코카콜라")}`),
      fr.shop.goto(`${BASE}/shop?s=${SHOP}`),
      fr.ph.goto(`${BASE}/join`),
    ]);
    await fr.stage.waitForSelector('[data-testid="stage-page"][data-ready="1"]', { timeout: 60_000 });
    await fr.admin.waitForSelector('[data-testid="admin-page"][data-auth="1"]', { timeout: 40_000 });
    await fr.admin.waitForSelector('[data-testid="admin-advisor-time"]', { timeout: 40_000 });
    await fr.gu.waitForSelector('[data-testid="gu-page"][data-ready="1"]', { timeout: 40_000 });
    await fr.brand.waitForSelector('[data-testid="report-page"][data-auth="1"]', { timeout: 40_000 });
    await fr.shop.waitForSelector(`[data-testid="shop-page"][data-stats="${SHOP}"]`, { timeout: 40_000 });
    await fr.ph.waitForSelector('[data-testid="join-page"][data-ready="1"]', { timeout: 40_000 });
    await sleep(5000);

    // ---------------------------------------------------------------- 녹화
    const frames: { file: string; t: number }[] = [];
    const cdp = await ctx.newCDPSession(page);
    cdp.on("Page.screencastFrame", (e: { data: string; sessionId: number; metadata: { timestamp?: number } }) => {
      const file = path.join(TMP, `f${String(frames.length + 1).padStart(6, "0")}.jpg`);
      writeFileSync(file, Buffer.from(e.data, "base64"));
      frames.push({ file, t: e.metadata.timestamp ?? Date.now() / 1000 });
      cdp.send("Page.screencastFrameAck", { sessionId: e.sessionId }).catch(() => {});
    });
    await cdp.send("Page.startScreencast", { format: "jpeg", quality: 90, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
    await sleep(600);
    const t0 = Date.now() / 1000;
    const mark = (s: string) => console.log(`${(Date.now() / 1000 - t0).toFixed(1).padStart(6)}  ${s}`);
    const finger = (x: number, y: number, o: number) => js(`finger(${x},${y},${o})`);
    const box = async (f: Frame, sel: string) => {
      const l = f.locator(sel).first();
      await l.waitFor({ state: "visible", timeout: 30_000 });
      return (await l.boundingBox())!;
    };
    /** 손가락이 가서 누름 */
    const tap = async (f: Frame, sel: string) => {
      const r = await box(f, sel);
      const x = r.x + r.width / 2;
      const y = r.y + r.height / 2;
      await finger(x, y, 1);
      await sleep(420);
      await page.mouse.click(x, y);
      await sleep(160);
      await finger(x, y, 0);
    };
    /** 호리병을 들었다가 위로 튕김 → 결과 카드 */
    const flick = async (again = false): Promise<{ item: string; brand: string }> => {
      const before = await fr.ph.locator('[data-testid="result-card"]').getAttribute("data-pickup", { timeout: 300 }).catch(() => null);
      const r = await box(fr.ph, '[data-testid="capture-button"]');
      const x = r.x + r.width / 2;
      const y = r.y + r.height * 0.62;
      await page.mouse.move(x, y);
      await finger(x, y, 1);
      await page.mouse.down();
      for (let i = 1; i <= 16; i++) {
        const px = x + Math.sin(i / 3.2) * 24;
        const py = y - i * 2.2;
        await page.mouse.move(px, py);
        await finger(px, py, 1);
        await sleep(52);
      }
      // 튕기는 동안은 손가락 그림을 기다리지 않는다(컴퓨터가 바쁘면 느린 던지기로 읽혀 '더 세게 위로!'가 뜬다)
      const sent: Promise<unknown>[] = [];
      for (let i = 1; i <= 6; i++) {
        sent.push(page.mouse.move(x, y - 35 - i * 46), finger(x, y - 35 - i * 46, 1));
        await sleep(9);
      }
      sent.push(page.mouse.up());
      await Promise.all(sent);
      await finger(x, y - 300, 0);
      await sleep(1600);
      if (!again && (await fr.ph.locator('[data-testid="capture-page"]').getAttribute("data-stage")) === "aim") {
        console.log("       던지기가 약해 한 번 더");
        return flick(true);
      }
      const until = Date.now() + 60_000;
      for (;;) {
        if (Date.now() > until) throw new Error("인식 실패");
        if (await fr.ph.getByTestId("rethrow").isVisible().catch(() => false)) await fr.ph.getByTestId("rethrow").click().catch(() => {});
        if (await fr.ph.getByTestId("capture-fail").isVisible().catch(() => false)) throw new Error(await fr.ph.getByTestId("capture-fail").innerText());
        const now = await fr.ph.locator('[data-testid="result-card"]').getAttribute("data-pickup", { timeout: 300 }).catch(() => null);
        if (now && now !== before) break;
        await sleep(120);
      }
      if (await fr.ph.getByTestId("candidates").isVisible().catch(() => false)) await fr.ph.getByTestId("candidates").locator("button").first().click();
      const item = (await fr.ph.getByTestId("item-name").first().innerText()).trim();
      const brand = (await fr.ph.getByTestId("brand").locator("b").first().innerText({ timeout: 800 }).catch(() => "")).trim();
      return { item, brand };
    };
    const num = (s: string | null) => Number((s ?? "").replace(/[^0-9]/g, "")) || 0;
    const guNow = async () => ({ got: num(await fr.gu.getAttribute('[data-testid="gu-page"]', "data-collected")), coupon: num(((await fr.gu.getByTestId("gu-tile-coupons").innerText()).match(/([\d,]+)\s*장/) ?? [])[1] ?? ""), won: num(((await fr.gu.getByTestId("gu-tile-coupons").innerText()).match(/([\d,]+)원/) ?? [])[1] ?? "") });
    const brandNow = async () => num(await fr.brand.getAttribute('[data-testid="report-page"]', "data-count"));

    /** 같은 주소의 인쇄 모양을 PDF 로 → 첫 쪽 그림(data URL) */
    const pdf = async (u: string, sel: string) => {
      const pp = await ctx.newPage();
      await pp.goto(BASE + u);
      await pp.waitForSelector(sel, { timeout: 40_000 });
      await pp.waitForTimeout(1500);
      await pp.emulateMedia({ media: "print" });
      const f = path.join(TMP, `r${Date.now()}${Math.random().toString(36).slice(2, 6)}.pdf`);
      await pp.pdf({ path: f, preferCSSPageSize: true, printBackground: true });
      await pp.close();
      execFileSync("python", ["-W", "ignore", "-c", "import sys,pymupdf;d=pymupdf.open(sys.argv[1]);assert len(d)==1,len(d);d[0].get_pixmap(dpi=88).save(sys.argv[1]+'.png')", f]);
      return `data:image/png;base64,${b64(f + ".png")}`;
    };
    const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    /** 내려받기 단추를 눌러 실제로 받은 CSV 를 펼치고, 인쇄 단추를 눌러 PDF 를 펼친다 */
    const receive = async (who: string, f: Frame, dl: string, pr: string, png: string, t: string, sText: string) => {
      const [d] = await Promise.all([page.waitForEvent("download", { timeout: 20_000 }), tap(f, dl)]);
      const file = path.join(TMP, `${Date.now()}.csv`);
      await d.saveAs(file);
      const rows = readFileSync(file, "utf8").replace(/^\uFEFF/, "").split("\r\n").map((l) => [...l.matchAll(/"((?:[^"]|"")*)"/g)].map((m) => m[1].replaceAll('""', '"')));
      const keep = rows.map((r, i) => ({ r, i })).filter((x) => x.r.length).slice(0, 10);
      const kb = (statSync(file).size / 1024).toFixed(1);
      const csvCard = `<div class="fc" id="f1" style="top:48px;height:358px"><div class="fh"><i>CSV</i><div><b>${esc(d.suggestedFilename())}</b><small>${kb}KB, 엑셀에서 바로 열려요</small></div></div><table>${keep.map((x) => `<tr><td>${x.i + 1}</td>${[0, 1].map((k) => `<td${x.r.length === 1 && k === 0 ? ' colspan="2"' : ""}>${esc(x.r[k] ?? "")}</td>`).slice(0, x.r.length === 1 ? 1 : 2).join("")}</tr>`).join("")}</table></div>`;
      const pdfCard = `<div class="fc" id="f2" style="top:420px;height:352px"><div class="fh"><i class="pdf">PDF</i><div><b>${who} 리포트 한 쪽</b><small>인쇄 단추를 누르면 저장돼요</small></div></div><img src="${png}"></div>`;
      await js(`files(${JSON.stringify(`<h4>받은 파일<small>펼친 모습</small></h4>${csvCard}${pdfCard}`)})`);
      await cap(3, "나눈다", t, sText);
      await mode(who === "기업" ? "brand" : "gu");
      await sleep(350);
      await js(`file("f1")`);
      mark(`${who} 파일 ${d.suggestedFilename()} ${rows.length}줄`);
      await sleep(3600);
      await tap(f, pr);
      await js(`file("f2")`);
      await sleep(4200);
    };

    // 0) 여는 카드
    const scroll = (f: Frame, sel: string, gap: number) => f.evaluate(([q, g]) => window.scrollTo({ top: Math.max(0, document.querySelector(q as string)!.getBoundingClientRect().top + window.scrollY - (g as number)), behavior: "smooth" }), [sel, gap] as const);
    const top = (f: Frame) => f.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
    const at = (await fr.admin.getByTestId("admin-advisor-time").innerText()).match(/\d{1,2}:\d{2}/)?.[0] ?? "";
    await cap(0, "주최사", at ? `사람이 빠지는 ${at}, 레이드를 열어요` : "사람이 빠질 때 레이드를 열어요", "서울시 실시간 인구 예측에서 해산 시각을 찾아 줘요");
    await fr.admin.evaluate(() => window.scrollTo(0, document.querySelector('[data-testid="admin-advisor"]')!.getBoundingClientRect().top + window.scrollY - 90));
    await sleep(3000);
    await js("card(null)");
    mark("주최사");
    await sleep(4200);
    await top(fr.admin);
    await sleep(1300);
    await tap(fr.admin, '[data-testid="admin-min-10"]');
    await sleep(500);
    await tap(fr.admin, '[data-testid="admin-start"]');
    await fr.admin.waitForFunction(`document.querySelector('[data-testid="admin-page"]').dataset.live`, null, { timeout: 20_000 });
    raid = (await fr.admin.locator('[data-testid="admin-page"]').getAttribute("data-live"))!;
    mark("레이드 시작");
    await fr.stage.goto(`${BASE}/stage/${raid}`);
    const others = Promise.all([crowd(crowdBr, "recognize/bottle_soju_1.jpg"), crowd(crowdBr, "recognize/can_beer_1.jpg"), crowd(crowdBr, "recognize/lighter_1.jpg")]);
    others.catch(() => {});
    await fr.stage.waitForSelector('[data-testid="stage-page"][data-ready="1"][data-live="1"]', { timeout: 60_000 });
    await sleep(900);
    await mode("solo");
    await cap(0, "주최사", "무대 전광판이 바로 켜져요", "먼저 치운 크루가 그 골목의 주인이 돼요");
    await sleep(1500);
    await tap(fr.stage, '[data-testid="stage-sound"]');
    await sleep(2200);
    await js(`role("young")`);
    await cap(1, "줍는다", "QR을 찍으면 바로 시작", "설치도 가입도 없이 크루가 생겨요");
    mark("입장");
    await sleep(2600);

    // 1) 줍는다
    await tap(fr.ph, '[data-testid="join-go"]');
    await fr.ph.waitForSelector('[data-testid="map-page"][data-ready="1"]', { timeout: 45_000 });
    await cap(1, "줍는다", "제일 지저분한 골목을 찾아요", "서울 열린데이터로 만든 위험 지수 지도");
    mark("지도");
    await sleep(3600);
    await tap(fr.ph, '[data-testid="tab-capture"]');
    await fr.ph.waitForSelector('canvas[data-testid="gourd-3d"].opacity-100', { timeout: 30_000 });
    await fr.ph.waitForFunction(`!document.querySelector('[data-testid="capture-button"] svg')`, null, { timeout: 30_000 });
    await cap(1, "줍는다", "호리병을 던지면 사진이 찍혀요", "육각이 작을 때 던지면 완벽해!");
    mark("촬영");
    await sleep(2600);
    const a = await flick();
    await cap(1, "줍는다", `AI가 알아봤어요: ${a.item}${a.brand ? `, ${a.brand}` : ""}`, "버려진 쓰레기가 줍깨비가 되어 도감에 모여요");
    mark(`인식 ${a.item} ${a.brand}`);
    await sleep(3000);
    await js(`window.__camKey = "cup"`);
    await tap(fr.ph, 'button:has-text("또 찍기")');
    await cap(1, "줍는다", "컵도 하나 더", "눈이 손가락을 따라보는 도깨비불을 겨눠요");
    await fr.ph.waitForFunction(`!document.querySelector('[data-testid="capture-page"] video').classList.contains("invisible")`, null, { timeout: 15_000 }).catch(() => {});
    await fr.ph.waitForFunction(`!document.querySelector('[data-testid="capture-button"] svg')`, null, { timeout: 15_000 }).catch(() => {});
    await sleep(1300);
    const b = await flick();
    await cap(1, "줍는다", `AI가 알아봤어요: ${b.item}`, "수거함에 넣기 전까지는 점수가 없어요");
    mark(`인식 ${b.item}`);
    await sleep(2200);

    // 2·3) 쌓인다 · 나눈다
    await cap(2, "쌓인다", "진짜로 버려야 점수를 줘요", "수거함에 넣고 QR을 찍으면 인증돼요");
    await mode("trio");
    await sleep(2300);
    const g0 = await guNow();
    const b0 = await brandNow();
    const prevBase = { g0, b0 };
    await fr.ph.goto(BASE + bin("B02").path);
    await fr.ph.waitForSelector('[data-testid="bin-success"]', { timeout: 30_000 });
    mark("수거함");
    await sleep(650);
    await tap(fr.ph, '[data-testid="bin-guide"]');
    await up("stage", "골목 <b>1</b>곳 켜짐");
    await sleep(3400);
    await js(`role("gu", "brand")`);
    await cap(3, "나눈다", "같은 순간, 구청과 기업 화면에도", "구청은 다음 청소를 정하고, 기업은 치운 비용을 나눠요");
    for (let i = 0; i < 40 && ((await guNow()).got <= prevBase.g0.got || (await brandNow()) <= prevBase.b0); i++) await sleep(250);
    const g1 = await guNow();
    const b1 = await brandNow();
    await up("gu", `수거 <b>${g0.got}</b> → <b>${g1.got}</b>`);
    await sleep(700);
    await up("brand", `자사 캔 <b>${b0}</b> → <b>${b1}</b>`);
    mark(`구청 ${g0.got}→${g1.got} 기업 ${b0}→${b1}`);
    await sleep(4000);

    // 다른 크루 · 시상대
    await up("gu", "");
    await up("brand", "");
    await up("stage", "");
    await mode("solo");
    await js(`role("young")`);
    await cap(-3, "레이드", "다른 크루도 골목을 켜요", "네 곳을 다 치우면 흑백 골목이 원래 색으로");
    const ps = await others;
    for (const [i, id] of ["B03", "B04", "B01"].entries()) {
      await ps[i].goto(BASE + bin(id).path);
      await ps[i].waitForSelector('[data-testid="bin-success"]', { timeout: 30_000 });
      await sleep(i === 2 ? 4400 : 2700);
    }
    mark("골목 4곳");
    const paper = Promise.all([pdf(`/report/brand?p=all&b=${encodeURIComponent("코카콜라")}`, '[data-testid="report-page"][data-company]:not([data-company=""])'), pdf("/report/gu?p=all", '[data-testid="gu-page"][data-ready="1"]')]);
    paper.catch(() => {});
    await js(`role("org")`);
    await fr.admin.getByTestId("admin-end").evaluate((b) => (b as HTMLElement).click()); // 운영 콘솔의 '지금 종료'
    await fr.stage.waitForSelector('[data-testid="stage-final"]', { timeout: 20_000 });
    await cap(-3, "레이드", "레이드가 끝나면 시상대", "주최사가 끝내면 전광판과 휴대폰에 순위가 떠요");
    await sleep(5200);

    // 3-1) 기업: 리포트 → ESG 요약 · PDF 받기
    const [brandPdf, guPdf] = await paper;
    await fr.brand.evaluate(() => window.scrollTo(0, 0));
    await js(`files("")`);
    await mode("brandw");
    await js(`role("brand")`);
    const bt = await fr.brand.evaluate(() => document.body.innerText);
    const share = bt.match(/자사 제품\s*(\d+%)/)?.[1];
    await cap(3, "나눈다", `기업은 우리 포장재가 어디서 나왔는지 봐요`, `회수한 자사 캔 ${await brandNow()}개${share ? `, 브랜드가 보이는 회수의 ${share}` : ""}`);
    mark("기업");
    await sleep(4000);
    await scroll(fr.brand, '[data-testid="report-partner"]', 620);
    await sleep(3000);
    await top(fr.brand);
    await sleep(1100);
    await receive("기업", fr.brand, '[data-testid="report-download"]', 'button[aria-label="인쇄·PDF 저장"]', brandPdf, "ESG 보고에 붙일 자료를 바로 받아요", "엑셀로 열리는 요약과 한 장짜리 PDF (지금은 운영자가 열어 보내고, 실증 때 기업 계정)");

    // 3-2) 구청: 대시보드 → 효과 리포트 · 인쇄
    await fr.gu.evaluate(() => window.scrollTo(0, 0));
    await js(`files("")`);
    await mode("guw");
    await js(`role("gu")`);
    const gt = await fr.gu.evaluate(() => document.body.innerText.replace(/\s+/g, " "));
    const go = gt.match(/(\d{1,2}:\d{2}) 투입/)?.[1];
    const way = gt.match(/동선 (\d+)곳 · ([\d,]+)m · 걸어서 (?:약 )?(\d+)분/);
    await cap(3, "나눈다", "구청은 청결기동대를 언제 어디로 보낼지 봐요", [go && `${go} 투입`, way && `동선 ${way[1]}곳 ${way[2]}m, 걸어서 ${way[3]}분`].filter(Boolean).join(", ") || "해산 시각, 동선, 임시 휴지통 후보");
    mark(`구청 ${go ?? "-"} ${way?.[0] ?? "-"}`);
    await sleep(2600);
    await scroll(fr.gu, '[data-testid="gu-plan"]', 70);
    await sleep(3800);
    await top(fr.gu);
    await sleep(900);
    await receive("구청", fr.gu, '[data-testid="gu-csv"]', 'button:has-text("인쇄")', guPdf, "월요일 회의 자료도 여기서 받아요", "동선·휴지통 후보·칸별 수거가 담긴 엑셀과 인쇄본");

    // 4) 돌아온다
    await js(`role("young", "shop")`);
    await fr.ph.goto(`${BASE}/wallet`);
    await fr.ph.waitForSelector('[data-testid="wallet-page"][data-ready="1"]', { timeout: 20_000 });
    await cap(4, "돌아온다", "모은 포인트로 같은 골목 가게 쿠폰을", "내가 켠 골목의 가게가 맨 위에 와요");
    await mode("shop");
    mark("쿠폰");
    await sleep(2800);
    await tap(fr.ph, `[data-testid="shop-open-${SHOP}"]`);
    await sleep(1900);
    await tap(fr.ph, '[data-testid="wallet-take"]');
    const card = fr.ph.locator('[data-testid="wallet-coupon"][data-status="active"]').first();
    await card.waitFor({ timeout: 20_000 });
    const code = (await card.getAttribute("data-code"))!;
    await sleep(2200);
    const c0 = await guNow();
    await js(`role("shop")`);
    await cap(4, "돌아온다", "가게가 번호를 넣으면 사용 완료", "할인해 준 만큼 후원 기업 예산에서 정산받아요(세금 0원)");
    await tap(fr.shop, '[data-testid="shop-input"]');
    await fr.shop.getByTestId("shop-input").pressSequentially(code, { delay: 190 });
    await sleep(500);
    await tap(fr.shop, '[data-testid="shop-redeem"]');
    await fr.shop.waitForSelector('[data-testid="shop-result"][data-ok="1"]', { timeout: 20_000 });
    await fr.ph.waitForSelector(`[data-testid="wallet-coupon"][data-code="${code}"][data-status="used"]`, { timeout: 20_000 });
    for (let i = 0; i < 40 && (await guNow()).coupon <= c0.coupon; i++) await sleep(250);
    const c1 = await guNow();
    await up("gu", `골목 쿠폰 <b>${c0.coupon}</b> → <b>${c1.coupon}</b>`);
    mark(`쿠폰 ${c0.coupon}→${c1.coupon}`);
    await sleep(3600);

    // 닫는 카드
    await js(
      `card(${JSON.stringify(`<div><h3>버리던 청년이 줍고,<br>포장재를 만든 기업이<br><em>비용을 나눠요</em></h3><div class="w"><span>줍는다</span><span>쌓인다</span><span>나눈다</span><span>돌아온다</span></div><p>줍파민 · ${BASE.replace(/^https?:\/\//, "")}<br>팀 으라차차</p><p class="s">실제 운영 앱을 녹화했습니다. 카메라 자리에는 준비한 사진을 썼고 기록은 시험용, 가게는 가상이고 표시된 기업·기관과 제휴 관계가 아닙니다.<br>캔 사진: M0tty, CC BY-SA 3.0 (위키미디어 공용). 컵 사진과 음식 사진은 생성형 AI로 만들었습니다.</p></div>${hero}`)})`,
    );
    await sleep(5200);
    const dur = Date.now() / 1000 - t0;
    await cdp.send("Page.stopScreencast");
    const sfx = (await page.evaluate("window.__sfx")) as { n: string; v: number; r: number; t: number }[];
    await br.close();
    await crowdBr.close();
    mark(`끝 · 프레임 ${frames.length}장 · 소리 ${sfx.length}번`);

    // ---------------------------------------------------------------- 합치기
    const st = Math.max(0, frames.findLastIndex((f) => f.t <= t0));
    const use = frames.slice(st).filter((f) => f.t <= t0 + dur);
    const list = use.map((f, i) => `file '${f.file.replace(/\\/g, "/")}'\nduration ${Math.max(0.001, (use[i + 1]?.t ?? t0 + dur) - (i ? f.t : t0)).toFixed(4)}`);
    const lf = path.join(TMP, "list.txt");
    writeFileSync(lf, `${list.join("\n")}\nfile '${use[use.length - 1].file.replace(/\\/g, "/")}'\n`);
    const ev = sfx.filter((e) => e.t >= t0 && e.t < t0 + dur);
    const flt = ev.map((e, i) => `[${i + 1}:a]asetrate=${Math.round(44100 * e.r)},aresample=48000,adelay=${Math.round((e.t - t0) * 1000)}:all=1,volume=${(e.v * 1.5).toFixed(2)}[a${i}]`);
    const audio = ev.length ? ["-filter_complex", `${flt.join(";")};${ev.map((_, i) => `[a${i}]`).join("")}amix=inputs=${ev.length}:normalize=0,alimiter=limit=0.8:level=disabled,apad[a]`, "-map", "0:v", "-map", "[a]"] : [];
    execFileSync(
      "ffmpeg",
      ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", lf, ...ev.flatMap((e) => ["-i", path.join(APP, "public", "sfx", `${e.n}.mp3`)]), ...audio,
        "-vf", "fps=60,scale=1920:1080:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-c:v", "libx264", "-preset", "medium", "-crf", "19",
        ...(ev.length ? ["-c:a", "aac", "-b:a", "160k"] : []), "-t", dur.toFixed(2), "-movflags", "+faststart", OUT],
      { stdio: "inherit" },
    );
    const base = OUT.replace(/\.mp4$/, "");
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-ss", "2", "-i", OUT, "-frames:v", "1", `${base}_poster.png`]);
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", OUT, "-vf", `fps=1/${(dur / 30).toFixed(2)},scale=640:-1,tile=5x6`, "-frames:v", "1", `${base}_sheet.png`]);
    rmSync(TMP, { recursive: true, force: true });
    console.log("영상:", OUT, dur.toFixed(1) + "초");
  } finally {
    if (raid) await fetch(`${BASE}/api/admin/raids/${raid}`, { method: "POST", headers: { "content-type": "application/json", "x-admin-key": PASS }, body: JSON.stringify({ action: "end" }) }).catch(() => {});
    await br.close().catch(() => {});
    await crowdBr.close().catch(() => {});
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
