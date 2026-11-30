// 발표 뼈대 만들기(줍파민 — 이 발표가 곧 '반딧불 맵' 한 판: 어두운 칸을 하나씩 밝힌다) — deck.json(장 목록)을 읽어 장마다 틀을 그리고,
// 본문 장면 자리표(out/comp_map.json)를 남긴다.
// 순서: node build.js → python -I tools/native.py inject out/skeleton.pptx out/comp_map.json out/injected.pptx
// 뼈대: 바탕 두 가지(dark 밤 먹 · light 종이). 왼쪽 위 '단계 배지'(연두 육각 — 윗줄 픽셀 서체 'n단계', 아랫줄 부 이름),
//   오른쪽 위 '반딧불 HUD'(어둠 · 퀘스트 · 엔진 · 레이드 · 정화 다섯 육각 칸, 지나온 칸과 지금 칸은 켜짐 + '밝힌 칸 n/5'),
//   바닥은 가는 선 아래 서비스 이름 · 경로(평가 항목 ▸ 내용) · 쪽 번호 · 팀 이름.
const fs = require("fs");
const path = require("path");
const pptxgen = require("pptxgenjs");
const JSZip = require(require.resolve("jszip", { paths: [require.resolve("pptxgenjs")] }));
const { applyTheme } = require("./lib/apply_theme.js");

const ROOT = __dirname;
const DECK = JSON.parse(fs.readFileSync(path.join(ROOT, process.env.DECK_JSON || "deck.json"), "utf8"));
const OUTDIR = path.join(ROOT, "out");
fs.mkdirSync(OUTDIR, { recursive: true });
const OUT = path.join(OUTDIR, "skeleton.pptx");

const F = { B: "KoPub돋움체 Bold", M: "KoPub돋움체 Medium", L: "KoPub돋움체 Light", H: "Paperlogy 8 ExtraBold", N: "Wanted Sans ExtraBlack", P: "Galmuri11 Bold" };
const HEX = Object.assign({ ink: "0F1522", ink2: "1A2333", paper: "F2F3EE", lime: "D2F54A", limeD: "45700A", coral: "FF6B45", coralD: "C93C1B",
  white: "FFFFFF", gray: "5E6676", line: "D5D8CE" }, DECK.colors || {});
const TONE = {
  dark:  { bg: HEX.ink,   line: "2A3448", kicker: "AEB6C4", em: HEX.lime,   foot: "8791A4", todo: "34405C", lit: HEX.lime, label: "8791A4", title: HEX.white, brand: HEX.lime,  dark: true },
  light: { bg: HEX.paper, line: HEX.line, kicker: HEX.gray, em: HEX.coralD, foot: HEX.gray, todo: "D5D8CE", lit: HEX.lime, label: "868C98", title: HEX.ink,   brand: HEX.limeD, dark: false },
};
const THEME = { name: DECK.title || "Deck", colors: { dk1: HEX.ink, lt1: HEX.white, dk2: HEX.ink2, lt2: HEX.paper, accent1: HEX.lime, accent2: HEX.coral,
  accent3: HEX.limeD, accent4: HEX.coralD, accent5: HEX.gray, accent6: "AEB6C4", hlink: HEX.limeD, folHlink: HEX.ink2 } };

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE";
pres.theme = { headFontFace: F.H, bodyFontFace: F.M };
pres.title = DECK.title || "";
pres.author = DECK.org || "";
const W = 13.333, MX = 0.6, CW = W - 2 * MX;
const BODY = { x: MX, y: 1.68, w: CW, h: CW * 540 / 1280 };   // 장면 1280×540px → 12.13 × 5.12인치
const SLIDES = DECK.slides || [];
const TOTAL = DECK.total || SLIDES.length;
const PARTS = DECK.parts || ["어둠", "줍는다", "쌓인다", "나눈다", "돌아온다"];
const FOOT_Y = 6.98;
const TAG_W = 1.34, HEAD_X = MX + TAG_W + 0.26;
const Q_W = 0.4;   // 키커 = 심사위원 질문: 앞에 코랄 말풍선, 제목 = 그 질문에 대한 대답(대화형)

let objN = 0; const nm = (p) => `${p}-${++objN}`;
function titleRuns(t, em) {
  return String(t).split(/(\[\[.*?\]\])/).filter(Boolean).map((s) => (s.startsWith("[[") ? { text: s.slice(2, -2), options: { color: em } } : { text: s, options: {} }));
}
const txt = (s, text, o) => s.addText(text, Object.assign({ isTextBox: true, margin: 0, valign: "middle", objectName: nm("text") }, o));
const toneOf = (d) => (d.dark ? TONE.dark : TONE.light);
const emOf = (d, t) => {
  if (d.em) return HEX[d.em] || d.em;
  if (t.dark) return t.em;
  return (d.part || 0) === 1 ? HEX.coralD : HEX.limeD;   // 밝은 장: 문제(어둠) = 코랄, 해법 이후 = 진한 연두
};

// ───────── 틀 ─────────
function defineLayouts() {
  const ph = (name, type, x, y, w, h, o) => ({ placeholder: { options: Object.assign({ name, type, x, y, w, h, margin: 0, align: "left", valign: "top" }, o), text: "" } });
  const foot = (t) => [
    { line: { x: MX, y: FOOT_Y, w: CW, h: 0, line: { color: t.line, width: 0.75 } } },
    { text: { text: DECK.brand || "줍파민", options: { x: MX, y: 7.05, w: 0.86, h: 0.26, margin: 0, fontSize: 11, fontFace: F.H, color: t.brand, valign: "middle" } } },
    ph("crumb", "body", MX + 0.9, 7.05, 6.2, 0.26, { fontSize: 9, fontFace: F.M, color: t.foot, valign: "middle", charSpacing: -0.3 }),
    ph("page", "body", W - MX - 3.6, 7.05, 1.0, 0.26, { fontSize: 10, fontFace: F.N, color: t.foot, valign: "middle", align: "right" }),
    { text: { text: DECK.team || "", options: { x: W - MX - 2.45, y: 7.05, w: 2.45, h: 0.26, margin: 0, fontSize: 9, fontFace: F.B, color: t.foot, valign: "middle", align: "right" } } },
  ];
  const head = (t) => [
    ph("kicker", "body", HEAD_X + Q_W, 0.36, 6.4 - Q_W, 0.3, { fontSize: 13.5, fontFace: F.L, color: t.kicker, valign: "middle", charSpacing: -0.4 }),
    ph("title", "title", HEAD_X, 0.72, 10.6, 0.62, { fontSize: 26, fontFace: F.H, color: t.title, valign: "middle", charSpacing: -0.4 }),
  ];
  for (const [k, t] of Object.entries(TONE)) {
    pres.defineSlideMaster({ title: "CONTENT_" + k.toUpperCase(), background: { color: t.bg }, objects: [...head(t), ...foot(t)] });
    pres.defineSlideMaster({ title: "FULL_" + k.toUpperCase(), background: { color: t.bg }, objects: [] });
  }
}

// 왼쪽 위 단계 배지: 연두 육각(가로로 뾰족) + 먹 그림자(스티커처럼 아래로). 윗줄 픽셀 서체 'n단계', 아랫줄 부 이름(제목 서체)
function stageTag(s, d, t) {
  const [stage, name] = d.tag || ["", PARTS[(d.part || 1) - 1] || ""];
  const x = MX, y = 0.34, w = TAG_W, h = 0.98;
  s.addShape(pres.shapes.HEXAGON, { x: x + 0.035, y: y + 0.05, w, h, fill: { color: t.dark ? "000000" : HEX.ink }, line: { type: "none" }, objectName: nm("tag-shadow") });
  s.addShape(pres.shapes.HEXAGON, { x, y, w, h, fill: { color: HEX.lime }, line: { color: HEX.ink, width: 1.5 }, objectName: nm("tag") });
  txt(s, stage, { x: x + 0.12, y: y + 0.13, w: w - 0.24, h: 0.24, fontSize: 10.5, fontFace: F.P, color: HEX.ink, align: "center" });
  txt(s, name, { x: x + 0.06, y: y + 0.38, w: w - 0.12, h: 0.48, fontSize: name.length > 3 ? 16 : name.length > 2 ? 19 : 23, fontFace: F.H, color: HEX.ink, align: "center" });
}

// 오른쪽 위 반딧불 HUD: 육각 다섯 칸(지나온 칸 + 지금 칸 = 연두로 켜짐, 지금 칸은 코랄 테두리, 남은 칸 = 꺼짐) + 이름, 오른쪽 '밝힌 칸 n/5'
function hud(s, d, t) {
  const cur = d.part || 0, n = PARTS.length;
  const cw = 0.4, ch = 0.3, gap = 0.1, x0 = 8.0, y = 0.4;
  PARTS.forEach((name, i) => {
    const k = i + 1, isCur = k === cur, lit = k <= cur;
    const x = x0 + i * (cw + gap);
    s.addShape(pres.shapes.HEXAGON, { x, y, w: cw, h: ch, objectName: nm("hud-cell"),
      fill: { color: lit ? t.lit : t.bg }, line: { color: isCur ? HEX.coral : (lit ? t.lit : t.todo), width: isCur ? 2.25 : 1.25 } });
    txt(s, name, { x: x - 0.12, y: 0.15, w: cw + 0.24, h: 0.22, fontSize: 9.5, fontFace: isCur ? F.B : F.M, align: "center",
      color: isCur ? (t.dark ? HEX.white : HEX.ink) : t.label });
  });
  const lx = x0 + n * (cw + gap) + 0.06;
  txt(s, "밝힌 칸", { x: lx, y: 0.15, w: 0.9, h: 0.22, fontSize: 9, fontFace: F.P, color: t.label, align: "left" });
  txt(s, `${Math.max(0, cur)}/${n}`, { x: lx, y: 0.36, w: 0.9, h: 0.38, fontSize: 17, fontFace: F.P, color: t.dark ? HEX.lime : HEX.limeD, align: "left" });
}

// ───────── 장 종류 ─────────
const compMap = [];
let slideNo = 0, pageNo = 0;
let section = "";
const add = (master) => { slideNo++; return pres.addSlide({ masterName: master, sectionTitle: section || undefined }); };

function content(d) {
  if (d.section) { section = d.section; pres.addSection({ title: section }); }
  const t = toneOf(d);
  const s = add("CONTENT_" + (d.dark ? "DARK" : "LIGHT"));
  pageNo = d.no || slideNo;
  stageTag(s, d, t);
  hud(s, d, t);
  if (d.kicker) {
    s.addText("?", { shape: pres.shapes.ROUNDED_RECTANGULAR_CALLOUT, x: HEAD_X, y: 0.39, w: 0.3, h: 0.22, fill: { color: HEX.coral }, line: { type: "none" },
      objectName: nm("q-bubble"), align: "center", valign: "middle", margin: 0, fontSize: 11, fontFace: F.H, color: HEX.white });
    s.addText(d.kicker, { placeholder: "kicker" });
  }
  if (d.title) s.addText(titleRuns(d.title, emOf(d, t)), { placeholder: "title" });
  s.addText(`${DECK.crumbTitle || ""}  ▸  ${d.crumb || ""}`, { placeholder: "crumb" });
  s.addText(`${String(pageNo).padStart(2, "0")} / ${TOTAL}`, { placeholder: "page" });
  if (d.comp) compMap.push({ slide: slideNo, comp: d.comp, ...BODY });
  if (d.notes) s.addNotes(d.notes);
}
// 장면 하나로 장 전체를 그린다: { "type": "full", "comp": "c00_cover", "dark": true }
function full(d) {
  if (d.section) { section = d.section; pres.addSection({ title: section }); }
  const s = add("FULL_" + (d.dark ? "DARK" : "LIGHT"));
  if (d.comp) compMap.push({ slide: slideNo, comp: d.comp, x: 0, y: 0, w: W, h: 7.5 });
  if (d.notes) s.addNotes(d.notes);
}

async function main() {
  defineLayouts();
  const kinds = { content, full };
  for (const d of SLIDES) {
    const fn = kinds[d.type];
    if (!fn) throw new Error(`모르는 장 종류: ${d.type} (content · full 중 하나)`);
    fn(d);
  }
  await pres.writeFile({ fileName: OUT });
  await applyTheme(OUT, THEME);
  const zip = await JSZip.loadAsync(fs.readFileSync(OUT));
  const p = "ppt/theme/theme1.xml";
  let xml = await zip.file(p).async("string");
  xml = xml.replace(/(<a:majorFont>[\s\S]*?)<a:ea typeface="[^"]*"\s*\/>/, `$1<a:ea typeface="${F.H}"/>`)
           .replace(/(<a:minorFont>[\s\S]*?)<a:ea typeface="[^"]*"\s*\/>/, `$1<a:ea typeface="${F.M}"/>`);
  zip.file(p, xml);
  for (const name of Object.keys(zip.files)) {
    if (!/^ppt\/(slides|slideLayouts|slideMasters)\/[^/]+\.xml$/.test(name)) continue;
    let x = await zip.file(name).async("string");
    x = x.replace(/<a:pPr(?![^>]*eaLnBrk)/g, '<a:pPr eaLnBrk="0"').replace(/<a:p>(?!<a:pPr)/g, '<a:p><a:pPr eaLnBrk="0"/>')
      .replace(/<a:lvl(\d)pPr(?![^>]*eaLnBrk)/g, '<a:lvl$1pPr eaLnBrk="0"').replace(/lang="en-US"/g, 'lang="ko-KR" altLang="en-US"');
    zip.file(name, x);
  }
  fs.writeFileSync(OUT, await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }));
  fs.writeFileSync(path.join(OUTDIR, "comp_map.json"), JSON.stringify(compMap, null, 1));
  console.log("뼈대", OUT, "· 장", slideNo, "· 장면 자리", compMap.length);
}
main().catch((e) => { console.error(e); process.exit(1); });
