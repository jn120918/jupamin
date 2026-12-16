// 본선 인쇄물 — A4 PDF 4쪽(컬러 프린터, 실제 크기 100%로 인쇄)
//   1쪽 입장 QR 포스터 · 2쪽 다과·쓰레기통 옆 안내문 · 3쪽 탁상용 세우는 QR(접는 선) · 4쪽 수거함 QR 카드 4장(자르는 선)
//   pnpm print:qr          (먼저 python -I pipeline/make_qr.py 로 bins/bins.local.json 을 만든다. 비밀값을 바꿨으면 db.py rotate-bins 부터)
// 출력: ../bins/print_a4.pdf, ../bins/print_preview_{1..4}.png
// bins/ 는 git 제외 — 수거함 QR 에 서명이 들어 있다.
import { readFileSync } from "node:fs";
import path from "node:path";
import QRCode from "qrcode";
import { chromium } from "@playwright/test";

const APP = process.cwd();
const BINS_DIR = path.resolve(APP, "..", "bins");
const FONT_DIR = path.resolve(APP, "src", "fonts");
const KKAEBI_DIR = path.resolve(APP, "public", "kkaebi");

type Bin = { id: string; label: string; cell_id: string; path: string };
const { base, bins } = JSON.parse(readFileSync(path.join(BINS_DIR, "bins.local.json"), "utf8")) as { base: string; bins: Bin[] };

const font = (file: string, family: string, fmt: string) =>
  `@font-face{font-family:${family};src:url(data:font/${fmt};base64,${readFileSync(path.join(FONT_DIR, file)).toString("base64")}) format("${fmt}");font-display:block}`;
const kkaebi = (name: string) => `data:image/webp;base64,${readFileSync(path.join(KKAEBI_DIR, `${name}.webp`)).toString("base64")}`;

const qrSvg = (url: string) =>
  QRCode.toString(url, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#0F1522", light: "#FFFFFF" } });

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const hex = (fill: string, label: string) =>
  `<span class="hex"><svg viewBox="0 0 24 21"><path d="M6 0h12l6 10.5L18 21H6L0 10.5z" fill="${fill}"/></svg><b>${label}</b></span>`;

async function main() {
  const joinUrl = `${base}/join`;
  const joinShort = joinUrl.replace(/^https?:\/\//, "");
  const joinQr = await qrSvg(joinUrl);
  const binQrs = await Promise.all(bins.map((b) => qrSvg(base + b.path)));
  const img = { can: kkaebi("can_soda"), cup: kkaebi("cup_paper"), pet: kkaebi("pet_soda"), guide: kkaebi("guide_kkaebi") };

  const css = `
${font("Paperlogy-8ExtraBold.woff", "paperlogy", "woff")}
${font("PretendardVariable.woff2", "pretendard", "woff2")}
${font("WantedSans-ExtraBlack.sub.woff", "wanted", "woff")}
@page{size:A4;margin:0}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:pretendard,sans-serif;letter-spacing:-0.015em;word-break:keep-all;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.page{width:210mm;height:297mm;position:relative;overflow:hidden;page-break-after:always}
.head{font-family:paperlogy,sans-serif;letter-spacing:-0.02em}
.hex{display:inline-grid;place-items:center;width:11mm;height:9.6mm;position:relative}
.hex svg{position:absolute;inset:0;width:100%;height:100%}
.hex b{position:relative;font-family:wanted;font-size:13pt;color:#0F1522}
.kk{position:absolute;display:block}
/* 1쪽: 입장 포스터(어두운 밤 톤) */
.poster{background:#0F1522;color:#EEF2F6;padding:20mm 18mm}
.glow{position:absolute;width:150mm;height:150mm;border-radius:50%;filter:blur(30mm);opacity:.35}
.chip{display:inline-flex;align-items:center;height:9mm;padding:0 4.5mm;border-radius:99px;border:.35mm solid rgba(255,255,255,.45);font-size:12pt;font-weight:800;color:#B4BCCB}
.poster h1{font-size:44pt;line-height:1.12;margin-top:8mm;color:#fff}
.poster h1 em{font-style:normal;color:#D2F54A}
.poster .sub{margin-top:5mm;font-size:14.5pt;line-height:1.5;color:#B4BCCB}
.qrcard{margin:9mm auto 0;width:98mm;background:#fff;border-radius:7mm;padding:8mm;text-align:center;box-shadow:0 0 0 2.2mm #D2F54A}
.qrcard .q svg{width:100%;height:auto;display:block}
.qrcard p{margin-top:4mm;font-size:16.5pt;font-weight:900;color:#0F1522}
.qrcard small{display:block;margin-top:1mm;font-size:11pt;font-weight:700;color:#5E6676}
.steps{display:flex;gap:4mm;margin-top:9mm}
.step{flex:1;border:.35mm solid rgba(255,255,255,.25);border-radius:5mm;padding:4.5mm 4mm;background:rgba(40,52,76,.5)}
.step h3{margin-top:2.5mm;font-size:13.5pt;font-weight:900;color:#fff}
.step p{margin-top:1mm;font-size:10.5pt;line-height:1.45;color:#B4BCCB}
.foot{position:absolute;left:18mm;right:18mm;bottom:12mm;display:flex;align-items:center;font-size:10pt;color:#8791A4}
.foot b{font-family:paperlogy;font-size:16pt;color:#D2F54A;margin-right:3mm}
/* 2쪽: 다과·쓰레기통 옆 안내문(밝은 종이) */
.snack{background:#fff;color:#0F1522;padding:16mm 18mm}
.snack .band{display:flex;align-items:center;justify-content:space-between;background:#0F1522;color:#B4BCCB;border-radius:4mm;padding:3.5mm 5mm;font-size:11pt;font-weight:800}
.snack .band b{font-family:paperlogy;font-size:15pt;color:#D2F54A}
.snack h1{margin-top:9mm;font-size:42pt;line-height:1.16}
.snack h1 em{font-style:normal;background:linear-gradient(transparent 55%,#D2F54A 55%)}
.snack .sub{margin-top:5mm;font-size:14pt;line-height:1.55;color:#3B4352}
.snack .row{display:flex;align-items:center;gap:8mm;margin-top:9mm}
.snack .qrbox{flex:none;width:86mm;border:2.2mm solid #D2F54A;border-radius:7mm;padding:6mm;text-align:center}
.snack .qrbox svg{width:100%;height:auto;display:block}
.snack .qrbox p{margin-top:3mm;font-size:14pt;font-weight:900}
.snack .pals{flex:1;position:relative;height:86mm}
.snack ol{list-style:none;margin-top:9mm;display:flex;flex-direction:column;gap:3mm}
.snack li{display:flex;align-items:center;gap:3.5mm;font-size:15pt;font-weight:800}
.snack li .hex{flex:none}
.snack .where{position:absolute;left:18mm;right:18mm;bottom:16mm;border:.5mm dashed #9AA3B2;border-radius:4mm;padding:5mm 6mm;display:flex;align-items:center;gap:4mm;font-size:13pt;font-weight:800;color:#3B4352}
.snack .where .line{flex:1;border-bottom:.4mm solid #9AA3B2;height:7mm}
/* 3쪽: 탁상용 세우는 QR — 위 면(거꾸로) · 아래 면 · 바닥 날개, 접는 선 */
.tent{background:#fff}
.face{position:absolute;left:0;width:210mm;height:125mm;padding:10mm 12mm;display:flex;align-items:center;gap:8mm}
.face.top{top:0;transform:rotate(180deg)}
.face.front{top:125mm}
.face .txt{flex:1;position:relative;height:100%;display:flex;flex-direction:column;justify-content:center}
.face .tag{align-self:flex-start;display:inline-flex;align-items:center;height:8mm;padding:0 4mm;border-radius:99px;background:#0F1522;color:#D2F54A;font-size:11pt;font-weight:800}
.face h2{margin-top:5mm;font-size:30pt;line-height:1.18;color:#0F1522}
.face h2 em{font-style:normal;background:linear-gradient(transparent 55%,#D2F54A 55%)}
.face .s{margin-top:4mm;font-size:12.5pt;line-height:1.5;font-weight:700;color:#3B4352}
.face .qr{flex:none;width:84mm;border:2mm solid #D2F54A;border-radius:6mm;padding:5mm;text-align:center;background:#fff}
.face .qr svg{width:100%;height:auto;display:block}
.face .qr p{margin-top:2.5mm;font-size:12pt;font-weight:900;color:#0F1522}
.fold{position:absolute;left:0;right:0;border-top:.4mm dashed #9AA3B2}
.fold span{position:absolute;right:6mm;top:-3.2mm;background:#fff;padding:0 2mm;font-size:8.5pt;font-weight:700;color:#7A8394}
.flap{position:absolute;left:0;right:0;top:250mm;height:47mm;display:grid;place-items:center;background:#F3F5F0;font-size:11pt;font-weight:800;color:#5E6676;text-align:center;line-height:1.5}
/* 4쪽: 수거함 카드 4장(밝은 종이) */
.cards{background:#fff;display:grid;grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr}
.card{position:relative;padding:8mm 8mm 7mm;border:.3mm dashed #B9BEB0;display:flex;flex-direction:column}
.card .band{display:flex;align-items:center;gap:2.5mm;background:#0F1522;color:#fff;border-radius:3.5mm;padding:2.8mm 4mm}
.card .band .id{font-family:wanted;font-size:17pt;color:#D2F54A}
.card .band span{font-size:10.5pt;font-weight:800;color:#B4BCCB}
.card .band .logo{margin-left:auto;font-family:paperlogy;font-size:12pt;color:#D2F54A}
.card .road{margin-top:4mm;font-size:24pt;line-height:1.05;color:#0F1522}
.card .q{margin:5mm auto 0;width:64mm}
.card .q svg{width:100%;height:auto;display:block}
.card ol{list-style:none;margin-top:5mm;display:flex;flex-direction:column;gap:1.4mm}
.card li{display:flex;align-items:center;gap:2mm;font-size:10.5pt;font-weight:800;color:#141A26}
.card li .hi{background:#D2F54A;border-radius:1.2mm;padding:0 1mm}
.card li small{display:block;font-size:8pt;font-weight:600;color:#5E6676;margin-top:.3mm}
.card li i{font-style:normal;display:inline-grid;place-items:center;width:5.2mm;height:5.2mm;border-radius:50%;background:#D2F54A;font-family:wanted;font-size:8.5pt;color:#0F1522;flex:none}
.card .cell{margin-top:auto;padding-top:2.5mm;font-size:8.5pt;color:#5E6676}
.card .cell b{color:#45700A}
`;

  const poster = `
<section class="page poster">
  <div class="glow" style="left:-40mm;top:-40mm;background:#D2F54A"></div>
  <div class="glow" style="right:-60mm;bottom:-30mm;background:#FF6B45;opacity:.22"></div>
  <img class="kk" src="${img.can}" style="right:10mm;top:24mm;width:52mm;transform:rotate(10deg)">
  <img class="kk" src="${img.cup}" style="right:44mm;top:58mm;width:34mm;transform:rotate(-12deg)">
  <div style="position:relative">
    <span class="chip">설치 없는 QR 웹앱 · 줍파민</span>
    <h1 class="head">줍깨비 어딨나?<br><em>금 나와라 뚝딱!</em></h1>
    <p class="sub">밤 골목 쓰레기를 줍고 찍으면 AI가 알아보고,<br>수거함 QR로 인증하면 건대 골목 칸이 반딧불처럼 켜져요.</p>
    <div class="qrcard"><div class="q">${joinQr}</div><p>휴대폰 기본 카메라로 찍으세요</p><small>앱 설치·로그인 없이 · 크루 자동 생성</small></div>
    <div class="steps">
      <div class="step">${hex("#D2F54A", "1")}<h3>줍고 찍기</h3><p>AI가 무엇인지 알아보고 줍깨비를 봉인해요</p></div>
      <div class="step">${hex("#D2F54A", "2")}<h3>수거함 QR</h3><p>수거함에 넣고 그 QR을 찍어 인증해요</p></div>
      <div class="step">${hex("#D2F54A", "3")}<h3>칸이 켜져요</h3><p>골목 칸이 연두로 밝아지고 크루 점수가 쌓여요</p></div>
    </div>
  </div>
  <div class="foot"><b>줍파민</b>2026 서울 야간경제 활성화 해커톤 · 팀 으라차차<span style="margin-left:auto">${esc(joinShort)}</span></div>
</section>`;

  const snack = `
<section class="page snack">
  <div class="band"><span>2026 서울 야간경제 활성화 해커톤 · 팀 으라차차</span><b>줍파민</b></div>
  <h1 class="head">다 마신 캔과 컵,<br><em>줍깨비</em>가 기다려요</h1>
  <p class="sub">그냥 버리기 전에 한 번만 찍어 주세요.<br>찍고 수거함에 넣으면 건대 골목 칸이 켜지고 크루 점수가 쌓여요.</p>
  <div class="row">
    <div class="qrbox">${joinQr}<p>휴대폰 기본 카메라로 찍으세요</p></div>
    <div class="pals">
      <img class="kk" src="${img.can}" style="left:0;top:0;width:46mm;transform:rotate(-8deg)">
      <img class="kk" src="${img.cup}" style="right:0;top:18mm;width:42mm;transform:rotate(9deg)">
      <img class="kk" src="${img.pet}" style="left:12mm;bottom:0;width:44mm;transform:rotate(4deg)">
    </div>
  </div>
  <ol>
    <li>${hex("#D2F54A", "1")}QR을 찍고 바로 시작(설치 없음)</li>
    <li>${hex("#D2F54A", "2")}다 마신 캔이나 컵을 앱으로 찍기</li>
    <li>${hex("#D2F54A", "3")}줍파민 수거함에 넣고 수거함 QR 찍기</li>
  </ol>
  <div class="where">줍파민 수거함 위치<span class="line"></span></div>
</section>`;

  const face = (cls: string) => `
  <div class="face ${cls}">
    <div class="txt">
      <span class="tag">줍파민 · 팀 으라차차</span>
      <h2 class="head">줍깨비 어딨나?<br><em>금 나와라 뚝딱!</em></h2>
      <p class="s">QR 찍고 바로 한 판, 설치는 없어요.<br>쓰레기를 찍으면 AI가 알아보고 골목 칸이 켜져요.</p>
    </div>
    <div class="qr">${joinQr}<p>기본 카메라로 찍기</p></div>
  </div>`;

  const tent = `
<section class="page tent">
  ${face("top")}
  <div class="fold" style="top:125mm"><span>산 접기(꼭대기)</span></div>
  ${face("front")}
  <div class="fold" style="top:250mm"><span>골 접기</span></div>
  <div class="flap">바닥 날개 — 안쪽으로 접어 반대쪽 아래 끝에 테이프로 붙이세요<br>위아래 두 면이 삼각형으로 마주 서요</div>
</section>`;

  const cards = `
<section class="page cards">
${bins
  .map(
    (b, i) => `
  <div class="card">
    <div class="band"><span class="id">${esc(b.id)}</span><span>클린 수거함</span><span class="logo">줍파민</span></div>
    <div class="road head">${esc(b.label)}</div>
    <div class="q">${binQrs[i]}</div>
    <ol>
      <li><i>1</i>앱에서 주운 쓰레기를 찍고</li>
      <li><i>2</i>이 수거함에 버린 뒤</li>
      <li><i>3</i><span>줍파민의 <b class="hi">‘QR 찍기’</b>로 이 QR을 찍으세요<small>휴대폰 기본 카메라로 찍어도 돼요</small></span></li>
    </ol>
    <p class="cell">건대맛의거리 실제 골목 칸 <b>${esc(b.cell_id)}</b> 이 반딧불처럼 켜져요</p>
  </div>`,
  )
  .join("")}
</section>`;

  const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>${css}</style></head><body>${poster}${snack}${tent}${cards}</body></html>`;

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 794, height: 1123 }, deviceScaleFactor: 2 });
  await page.setContent(html, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  // 줍깨비 그림 바깥의 아주 옅은 반투명 픽셀은 흰 종이에서 회색 상자로 찍힌다 — 걷어 낸다
  await page.evaluate(async () => {
    for (const im of [...document.querySelectorAll<HTMLImageElement>("img.kk")]) {
      await im.decode();
      const c = document.createElement("canvas");
      c.width = im.naturalWidth;
      c.height = im.naturalHeight;
      const g = c.getContext("2d")!;
      g.drawImage(im, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height);
      for (let i = 3; i < d.data.length; i += 4) if (d.data[i] < 32) d.data[i] = 0;
      g.putImageData(d, 0, 0);
      im.src = c.toDataURL("image/png");
      await im.decode();
    }
  });
  const out = path.join(BINS_DIR, "print_a4.pdf");
  await page.pdf({ path: out, format: "A4", printBackground: true, preferCSSPageSize: true });
  const pages = page.locator("section.page");
  for (let i = 0; i < (await pages.count()); i++) {
    await pages.nth(i).screenshot({ path: path.join(BINS_DIR, `print_preview_${i + 1}.png`) });
  }
  const fonts = await page.evaluate(() => [...document.fonts].map((f) => `${f.family}:${f.status}`).join(" "));
  await browser.close();
  console.log(`인쇄물: ${out} (입장 포스터 · 다과 안내문 · 탁상 QR · 수거함 카드 ${bins.length}장) · 글꼴 ${fonts}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
