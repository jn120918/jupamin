// 골목 사진(AI 연출) — 건대맛의거리 밤 골목 '한 장'을 5단계로 만든다. 골목 4곳을 치울수록 같은 사진이 한 단계씩 밝아지고 쓰레기가 줄어든다.
//   0 흑백·어둡게 · 쓰레기 가득 → 1 살짝 색 · 조금 줄어듦 → 2 반쯤 색 · 절반 → 3 거의 컬러 · 몇 개만 → 4 원래 색 · 깨끗
//   pnpm alleys            (깨끗한 원본은 두고 쓰레기 단계 0~3 을 다시)
//   pnpm alleys base       (깨끗한 원본부터 새로 — 사진 자체가 바뀜)
//   pnpm alleys webp       (원본 PNG 로 webp 만 다시 — 색·밝기 단계만 바꿀 때)
// 쓰레기: 원본에 쓰레기를 가득 더한 사진(0)에서 "나머지는 그대로, 쓰레기만 덜어내기"를 이어 해서 제자리에서 하나씩 사라지게 한다.
// 출력: public/alleys/street-{0..4}.webp (1280px) + street-{0..4}-s.webp (480px, 작은 칸용) · 원본 PNG 는 ../video/alleys_raw/ (git 제외)
// 실제 골목 사진이 아니다. 화면에는 항상 '연출 이미지'를 표시한다. 상호·글자·사람 얼굴이 나오지 않게 한다.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { loadEnvConfig } from "@next/env";

const APP = process.cwd();
const ROOT = path.resolve(APP, "..");
loadEnvConfig(ROOT, false, { info: () => {}, error: console.error });
const KEY = process.env.GEMINI_API_KEY;
const MODEL = process.env.ALLEY_MODEL || "gemini-3-pro-image";
const RAW = path.join(ROOT, "video", "alleys_raw");
const OUT = path.join(APP, "public", "alleys");
const raw = (level: number) => path.join(RAW, `street-${level}.png`);

const BASE =
  "Photorealistic night street photograph, 35mm lens at eye level, about 11pm. " +
  "A slightly wider side street in a busy Seoul university nightlife district, with orange tent street-bars (pojangmacha) along the left side " +
  "and the white glow of a convenience store at the far end. Wet asphalt reflecting warm shop lights. " +
  "Shop signboards glow but are out of focus as soft bokeh: absolutely no readable text, no letters, no logos, no brand names anywhere. " +
  "No people, no faces. Natural, slightly cinematic color, inviting and safe atmosphere. The street is clean and tidy. Wide 16:9 framing.";

const KEEP =
  "Edit this photo. Keep everything else exactly the same: same camera angle, same buildings, tents, lights, reflections, colors, composition and framing. " +
  "Do not add any text, letters or people. ";

/** 단계 0~3 을 만드는 순서: 0 은 깨끗한 원본(4)에서, 1~3 은 바로 앞 단계에서 쓰레기만 덜어낸다 */
const STEPS: { level: number; from: number; prompt: string }[] = [
  {
    level: 0,
    from: 4,
    prompt:
      KEEP +
      "Only add a LOT of realistic late-night litter: the street is badly trashed after a busy night. " +
      "Dozens of scattered disposable plastic cups, green soju bottles, crushed beer cans, takeout food containers with wooden chopsticks, " +
      "crumpled flyers and napkins, cigarette butts, loose plastic bags, and several overflowing trash bags piled against the wall and beside the tents. " +
      "Litter covers much of the visible ground.",
  },
  {
    level: 1,
    from: 0,
    prompt:
      KEEP +
      "Keep every remaining piece of litter exactly where it is. Only remove about one third of the litter " +
      "(some of the scattered cups, cans and flyers) so the ground looks a little less messy. Do not move or add anything.",
  },
  {
    level: 2,
    from: 1,
    prompt:
      KEEP +
      "Keep every remaining piece of litter exactly where it is. Only remove about half of the remaining litter, " +
      "including some of the trash bags, so the street looks partly cleaned up. Do not move or add anything.",
  },
  {
    level: 3,
    from: 2,
    prompt:
      KEEP +
      "Remove almost all of the remaining litter and all of the trash bags. Leave only three or four small pieces " +
      "(for example one plastic cup, one can and one crumpled flyer) where they already are. Do not move or add anything.",
  },
];

/** 단계별 색·밝기: 채도 · 대비 · 밝기(곱) — 0 은 흑백·어둡게, 4 는 원본 그대로 */
const GRADE = [
  { sat: 0, contrast: 1.15, gain: 0.5 },
  { sat: 0.22, contrast: 1.11, gain: 0.62 },
  { sat: 0.5, contrast: 1.07, gain: 0.76 },
  { sat: 0.8, contrast: 1.03, gain: 0.9 },
  { sat: 1, contrast: 1, gain: 1 },
];

type Part = {
  text?: string;
  inlineData?: { mimeType: string; data: string };
  inline_data?: { mime_type: string; data: string };
};

async function gen(parts: Part[]): Promise<Buffer> {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": KEY! },
    body: JSON.stringify({
      contents: [{ role: "user", parts }],
      generationConfig: {
        responseModalities: ["IMAGE"],
        imageConfig: { aspectRatio: "16:9" },
      },
    }),
    signal: AbortSignal.timeout(180_000),
  });
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const json = await res.json();
  const out: Part[] = json?.candidates?.[0]?.content?.parts ?? [];
  const img = out.find((p) => p.inlineData?.data || p.inline_data?.data);
  const data = img?.inlineData?.data ?? img?.inline_data?.data;
  if (!data) throw new Error(`이미지 없음: ${JSON.stringify(json).slice(0, 300)}`);
  return Buffer.from(data, "base64");
}

/** 원본 PNG 5장 → 단계별 색·밝기를 입힌 webp 2크기 */
function webp() {
  for (let level = 0; level <= 4; level++) {
    const g = GRADE[level];
    const grade = level === 4 ? "" : `,hue=s=${g.sat},eq=contrast=${g.contrast},lutrgb=r=val*${g.gain}:g=val*${g.gain}:b=val*${g.gain}`;
    for (const [w, suf] of [
      [1280, ""],
      [480, "-s"],
    ] as const) {
      const dst = path.join(OUT, `street-${level}${suf}.webp`);
      execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", raw(level), "-vf", `scale=${w}:-2${grade}`, "-c:v", "libwebp", "-quality", "78", dst]);
    }
  }
  console.log("webp 10장 완료");
}

async function main() {
  mkdirSync(RAW, { recursive: true });
  mkdirSync(OUT, { recursive: true });
  const mode = (process.argv[2] || "").toLowerCase();
  if (mode === "webp") return webp();
  if (!KEY) throw new Error("GEMINI_API_KEY 없음(Windows 사용자 환경변수)");
  console.log(`골목 사진 단계 · ${MODEL}`);
  if (mode === "base") {
    writeFileSync(raw(4), await gen([{ text: BASE }]));
    console.log("  4 깨끗한 원본 새로");
  } else if (!existsSync(raw(4))) {
    // 처음엔 예전 골목 사진(B01 포장마차 골목)의 깨끗한 원본을 그대로 쓴다
    const old = path.join(RAW, "b01-clean.png");
    if (existsSync(old)) copyFileSync(old, raw(4));
    else writeFileSync(raw(4), await gen([{ text: BASE }]));
  }
  for (const s of STEPS) {
    const t0 = Date.now();
    const img = await gen([{ inlineData: { mimeType: "image/png", data: readFileSync(raw(s.from)).toString("base64") } }, { text: s.prompt }]);
    writeFileSync(raw(s.level), img);
    console.log(`  ${s.level} 완료 (${((Date.now() - t0) / 1000).toFixed(0)}초)`);
  }
  webp();
}

main().catch((e) => {
  console.error(e?.message ?? e);
  process.exit(1);
});
