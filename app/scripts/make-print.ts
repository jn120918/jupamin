// 본선 인쇄물 — A4 PDF: 1쪽 입장 QR 포스터, 2쪽 수거함 QR 카드 4장(자르는 선 포함)
//   pnpm print:qr          (먼저 python -I pipeline/make_qr.py 로 bins/bins.local.json 을 만든다)
// 출력: ../bins/print_a4.pdf, ../bins/print_preview_1.png, ../bins/print_preview_2.png
// bins/ 는 git 제외 — 수거함 QR 에 서명이 들어 있다.
import { readFileSync } from "node:fs";
import path from "node:path";
import QRCode from "qrcode";
import { chromium } from "@playwright/test";

const APP = process.cwd();
const BINS_DIR = path.resolve(APP, "..", "bins");
const FONT_DIR = path.resolve(APP, "src", "fonts");

type Bin = { id: string; label: string; cell_id: string; path: string };
const { base, bins } = JSON.parse(readFileSync(path.join(BINS_DIR, "bins.local.json"), "utf8")) as { base: string; bins: Bin[] };

const font = (file: string, family: string, fmt: string) =>
  `@font-face{font-family:${family};src:url(data:font/${fmt};base64,${readFileSync(path.join(FONT_DIR, file)).toString("base64")}) format("${fmt}");font-display:block}`;

const qrSvg = (url: string) =>
  QRCode.toString(url, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#0F1522", light: "#FFFFFF" } });

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const hex = (fill: string, label: string) =>
  `<span class="hex"><svg viewBox="0 0 24 21"><path d="M6 0h12l6 10.5L18 21H6L0 10.5z" fill="${fill}"/></svg><b>${label}</b></span>`;

async function main() {
  const joinUrl = `${base}/join`;
  const joinQr = await qrSvg(joinUrl);
  const binQrs = await Promise.all(bins.map((b) => qrSvg(base + b.path)));

  const css = `
${font("Paperlogy-8ExtraBold.woff", "paperlogy", "woff")}
${font("PretendardVariable.woff2", "pretendard", "woff2")}
${font("WantedSans-ExtraBlack.sub.woff", "wanted", "woff")}
@page{size:A4;margin:0}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:pretendard,sans-serif;letter-spacing:-0.015em;word-break:keep-all;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.page{width:210mm;height:297mm;position:relative;overflow:hidden;page-break-after:always}
.head{font-family:paperlogy,sans-serif;letter-spacing:-0.02em}
.num{font-family:wanted,sans-serif;letter-spacing:-0.03em}
/* 1쪽: 입장 포스터(어두운 밤 톤) */
.poster{background:#0F1522;color:#EEF2F6;padding:20mm 18mm}
.glow{position:absolute;width:150mm;height:150mm;border-radius:50%;filter:blur(30mm);opacity:.35}
.chip{display:inline-flex;align-items:center;height:9mm;padding:0 4.5mm;border-radius:99px;border:.35mm solid rgba(255,255,255,.45);font-size:12pt;font-weight:800;color:#B4BCCB}
.poster h1{font-size:46pt;line-height:1.08;margin-top:8mm;color:#fff}
.poster h1 em{font-style:normal;color:#D2F54A}
.poster .sub{margin-top:5mm;font-size:15pt;line-height:1.5;color:#B4BCCB}
.qrcard{margin:10mm auto 0;width:100mm;background:#fff;border-radius:7mm;padding:8mm;text-align:center;box-shadow:0 0 0 2.2mm #D2F54A}
.qrcard .q svg{width:100%;height:auto;display:block}
.qrcard p{margin-top:4mm;font-size:17pt;font-weight:900;color:#0F1522}
.qrcard small{display:block;margin-top:1mm;font-size:11pt;font-weight:700;color:#5E6676}
.steps{display:flex;gap:4mm;margin-top:10mm}
.step{flex:1;border:.35mm solid rgba(255,255,255,.25);border-radius:5mm;padding:4.5mm 4mm;background:rgba(40,52,76,.5)}
.step .hex{display:inline-grid;place-items:center;width:11mm;height:9.6mm;position:relative}
.step .hex svg{position:absolute;inset:0;width:100%;height:100%}
.step .hex b{position:relative;font-family:wanted;font-size:13pt;color:#0F1522}
.step h3{margin-top:2.5mm;font-size:13.5pt;font-weight:900;color:#fff}
.step p{margin-top:1mm;font-size:10.5pt;line-height:1.45;color:#B4BCCB}
.foot{position:absolute;left:18mm;right:18mm;bottom:12mm;display:flex;align-items:center;font-size:10pt;color:#8791A4}
.foot b{font-family:paperlogy;font-size:16pt;color:#D2F54A;margin-right:3mm}
/* 2쪽: 수거함 카드 4장(밝은 종이) */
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
.card li i{font-style:normal;display:inline-grid;place-items:center;width:5.2mm;height:5.2mm;border-radius:50%;background:#D2F54A;font-family:wanted;font-size:8.5pt;color:#0F1522;flex:none}
.card .cell{margin-top:auto;padding-top:2.5mm;font-size:8.5pt;color:#5E6676}
.card .cell b{color:#45700A}
`;

  const poster = `
<section class="page poster">
  <div class="glow" style="left:-40mm;top:-40mm;background:#D2F54A"></div>
  <div class="glow" style="right:-60mm;bottom:-30mm;background:#FF6B45;opacity:.22"></div>
  <div style="position:relative">
    <span class="chip">설치 없는 QR 웹앱 · 줍파민</span>
    <h1 class="head">QR 한 번이면<br><em>바로 퀘스트</em></h1>
    <p class="sub">밤 골목 쓰레기를 줍고 찍으면 AI가 알아보고,<br>수거함 QR로 인증하면 건대 골목 칸이 반딧불처럼 켜져요.</p>
    <div class="qrcard"><div class="q">${joinQr}</div><p>휴대폰 기본 카메라로 찍으세요</p><small>앱 설치·로그인 없이 · 크루 자동 생성</small></div>
    <div class="steps">
      <div class="step">${hex("#D2F54A", "1")}<h3>줍고 찍기</h3><p>AI가 품목·재질·브랜드를 알아봐요</p></div>
      <div class="step">${hex("#D2F54A", "2")}<h3>수거함 QR</h3><p>버리고 수거함 QR을 찍어 인증</p></div>
      <div class="step">${hex("#D2F54A", "3")}<h3>칸이 켜져요</h3><p>그 골목 칸이 연두로 밝아지고 크루 점수</p></div>
    </div>
  </div>
  <div class="foot"><b>줍파민</b>2026 서울 야간경제 활성화 해커톤 · 팀 으라차차<span style="margin-left:auto">${esc(joinUrl.replace(/^https?:\/\//, ""))}</span></div>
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
      <li><i>3</i>이 QR을 휴대폰 기본 카메라로 찍으세요</li>
    </ol>
    <p class="cell">건대맛의거리 실제 골목 칸 <b>${esc(b.cell_id)}</b> 이 반딧불처럼 켜져요</p>
  </div>`,
  )
  .join("")}
</section>`;

  const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>${css}</style></head><body>${poster}${cards}</body></html>`;

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 794, height: 1123 }, deviceScaleFactor: 2 });
  await page.setContent(html, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  const out = path.join(BINS_DIR, "print_a4.pdf");
  await page.pdf({ path: out, format: "A4", printBackground: true, preferCSSPageSize: true });
  const pages = page.locator("section.page");
  for (let i = 0; i < (await pages.count()); i++) {
    await pages.nth(i).screenshot({ path: path.join(BINS_DIR, `print_preview_${i + 1}.png`) });
  }
  const fonts = await page.evaluate(() => [...document.fonts].map((f) => `${f.family}:${f.status}`).join(" "));
  await browser.close();
  console.log(`인쇄물: ${out} (입장 포스터 1쪽 + 수거함 카드 ${bins.length}장) · 글꼴 ${fonts}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
