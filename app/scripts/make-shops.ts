// 골목 쿠폰 가게 사진(대표 메뉴) — 시연용 가상 가게라 실제 가게 사진을 쓰지 않고 생성형 AI 로 만든다.
//   pnpm tsx scripts/make-shops.ts            없는 것만
//   pnpm tsx scripts/make-shops.ts S03 S07    고른 것만 새로
//   pnpm tsx scripts/make-shops.ts webp       원본 PNG 로 webp 만 다시
// 출력: public/shops/S01.webp(640px, 받기 창) · S01-s.webp(320px, 목록·쿠폰 표) … · 원본 PNG 는 ../video/shops_raw/ (git 제외)
// 글자·간판·사람·술이 없게 만든다(상호·상표가 섞이지 않게, 미성년 참여 고려).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import sharp from "sharp";

const APP = process.cwd();
const ROOT = path.resolve(APP, "..");
loadEnvConfig(ROOT, false, { info: () => {}, error: console.error });
const KEY = process.env.GEMINI_API_KEY;
const MODEL = process.env.SHOP_MODEL || "gemini-3.1-flash-image";
const RAW = path.join(ROOT, "video", "shops_raw");
const OUT = path.join(APP, "public", "shops");

const STYLE =
  "Photorealistic close-up food photograph in a casual Korean neighborhood pub at night, taken with a phone from about 45 degrees. " +
  "Round stainless-steel Korean restaurant table, warm overhead light. The background is only a plain, dark, softly blurred interior wall " +
  "with a few small round warm light spots: no lanterns, no signboards, no street, no people, no hands. " +
  "No alcoholic drinks, no glasses, no bottles, no chopsticks with writing. Absolutely no text, letters, characters, numbers or logos anywhere. " +
  "Appetizing, natural, slightly imperfect plating. The food is centered and fills about 75 percent of a square frame. Subject: ";
const DISH: Record<string, string> = {
  S01: "Korean corn cheese, melted bubbling cheese over sweet corn in a small black cast-iron pan.",
  S02: "a half portion of chicken karaage, golden fried chicken pieces with a lemon wedge and a spoon of mayonnaise on a dark ceramic plate.",
  S03: "a basket of crispy golden french fries with a small dish of ketchup.",
  S04: "a metal bowl of white rice topped with a fried egg in front, with a steaming black stone bowl of Korean pork soup with chopped green onion right behind it.",
  S05: "grilled dried young pollock (nogari), whole small flat dried fish, some torn into strips, on a simple plate with a small dish of mayonnaise and red chili sauce.",
  S06: "two glazed Korean chicken skewers (dakkochi) with green onion pieces on a metal tray, glossy red sauce.",
  S07: "steaming Korean fish-cake soup (eomuk-tang), folded flat fish cakes on wooden skewers in clear broth with radish and green onion, in a nickel-silver pot.",
  S08: "three golden fried cheese balls on a small plate, one broken open with stretchy melted cheese.",
};

// 음식이 크게 보이게 자르는 자리(왼쪽, 위, 한 변 — 원본 대비)
const CROP: Record<string, [number, number, number]> = {
  S01: [0.08, 0.15, 0.8], S02: [0.16, 0.2, 0.7], S03: [0.08, 0.12, 0.84], S04: [0.16, 0.27, 0.72],
  S05: [0.12, 0.29, 0.7], S06: [0.1, 0.27, 0.73], S07: [0.08, 0.25, 0.75], S08: [0.2, 0.28, 0.66],
};

async function gen(id: string) {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": KEY! },
    body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: STYLE + DISH[id] }] }], generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: "1:1" } } }),
    signal: AbortSignal.timeout(180_000),
  });
  if (!r.ok) throw new Error(`Gemini ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const j = (await r.json()) as { candidates?: { content?: { parts?: { inlineData?: { data: string } }[] } }[] };
  const data = j.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData?.data;
  if (!data) throw new Error("이미지 없음");
  writeFileSync(path.join(RAW, `${id}.png`), Buffer.from(data, "base64"));
}

async function main() {
  mkdirSync(RAW, { recursive: true });
  mkdirSync(OUT, { recursive: true });
  const args = process.argv.slice(2);
  const pick = args.filter((a) => DISH[a]);
  if (!args.includes("webp")) {
    if (!KEY) throw new Error("GEMINI_API_KEY 없음");
    for (const id of Object.keys(DISH)) {
      if (pick.length ? !pick.includes(id) : existsSync(path.join(RAW, `${id}.png`))) continue;
      await gen(id).catch(() => gen(id));
      console.log(id, "새로 만듦");
    }
  }
  for (const id of Object.keys(DISH)) {
    const src = path.join(RAW, `${id}.png`);
    if (!existsSync(src)) continue;
    const img = sharp(readFileSync(src));
    const w = (await img.metadata()).width!;
    const [x, y, s] = CROP[id].map((v) => Math.round(v * w));
    const cut = await img.extract({ left: x, top: y, width: s, height: s }).png().toBuffer();
    await sharp(cut).resize(640, 640).webp({ quality: 78 }).toFile(path.join(OUT, `${id}.webp`));
    await sharp(cut).resize(320, 320).webp({ quality: 76 }).toFile(path.join(OUT, `${id}-s.webp`));
  }
  console.log("webp 완료");
}

main().catch((e) => {
  console.error(e?.message ?? e);
  process.exit(1);
});
