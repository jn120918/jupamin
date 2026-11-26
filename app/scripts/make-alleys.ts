// 골목 사진(AI 연출) — 건대맛의거리 밤 골목 '한 장'을 5단계로 만든다. 골목 4곳을 치울수록 같은 사진이 한 단계씩 밝아지고 쓰레기가 줄어든다.
//   0 흑백·어둡게 · 쓰레기 가득(지나가는 사람들) → 1 살짝 색 · 조금 줄어듦(치우는 사람 등장) → 2 반쯤 색 · 절반(치우는 사람 늘어남)
//   → 3 거의 컬러 · 몇 개만(쓰레기봉투 나르기) → 4 원래 색 · 깨끗(거리가 북적이고 치운 사람들이 모여 하이파이브)
//   pnpm alleys            (깨끗한 원본·쓰레기 사진은 두고 사람이 있는 단계 0~4 를 다시)
//   pnpm alleys litter     (쓰레기 사진부터 다시)
//   pnpm alleys base       (깨끗한 원본부터 새로 — 사진 자체가 바뀜)
//   pnpm alleys webp       (원본 PNG 로 webp 만 다시 — 색·밝기 단계만 바꿀 때)
// 각 단계는 바로 앞 단계를 편집해 만든다(사람·쓰레기가 제자리에 남고, 쓰레기만 줄고 치우는 사람이 늘어남).
// 출력: public/alleys/street-{0..4}.webp (1280px) + street-{0..4}-s.webp (480px, 작은 칸용)
//   원본 PNG 는 ../video/alleys_raw/ (git 제외): street-base(깨끗·사람 없음) → street-litter(쓰레기 가득·사람 없음) → street-0..4
// 실제 골목 사진이 아니다. 화면에는 항상 '연출 이미지'를 표시한다. 상호·글자가 없고, 사람은 작게·뒷모습 위주로 얼굴을 알아볼 수 없게 한다.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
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
type Key = "base" | "litter" | 0 | 1 | 2 | 3 | 4;
const raw = (k: Key) => path.join(RAW, `street-${k}.png`);

const BASE =
  "Photorealistic night street photograph, 35mm lens at eye level, about 11pm. " +
  "A slightly wider side street in a busy Seoul university nightlife district, with orange tent street-bars (pojangmacha) along the left side " +
  "and the white glow of a convenience store at the far end. Wet asphalt reflecting warm shop lights. " +
  "Shop signboards glow but are out of focus as soft bokeh: absolutely no readable text, no letters, no logos, no brand names anywhere. " +
  "No people. Natural, slightly cinematic color, inviting and safe atmosphere. The street is clean and tidy. Wide 16:9 framing.";

const KEEP =
  "Edit this photo. Keep the same camera angle, buildings, tents, lights, reflections, colors, composition and framing. " +
  "Do not add any readable text, letters or logos. ";
const PEOPLE =
  "People are small to medium in the frame, mostly seen from behind or from the side, faces turned away or softly motion-blurred, " +
  "so no face is clearly recognizable. Natural poses, realistic proportions. ";
const VOL = "young volunteers in casual streetwear wearing bright lime-green vests, with gloves, litter-picker tongs and trash bags";

/** 만드는 순서: 각 단계는 바로 앞 사진을 편집한다 */
const STEPS: { key: Key; from: Key; prompt: string }[] = [
  {
    key: "litter",
    from: "base",
    prompt:
      KEEP +
      "Do not add people. Only add a LOT of realistic late-night litter: the street is badly trashed after a busy night. " +
      "Dozens of scattered disposable plastic cups, green soju bottles, crushed beer cans, takeout food containers with wooden chopsticks, " +
      "crumpled flyers and napkins, cigarette butts, loose plastic bags, and several overflowing trash bags piled against the wall and beside the tents. " +
      "Litter covers much of the visible ground.",
  },
  {
    key: 0,
    from: "litter",
    prompt:
      KEEP +
      "Keep every piece of litter exactly where it is. Add three or four late-night passersby walking through the street, " +
      "stepping around the litter, one glancing down at the mess. Nobody is cleaning yet. " +
      PEOPLE,
  },
  {
    key: 1,
    from: 0,
    prompt:
      KEEP +
      "Keep the passersby. Remove about 40% of the litter so the ground looks clearly less messy; keep the remaining pieces where they are. " +
      `Add two ${VOL}, bending down and picking up litter in the middle of the street. ` +
      PEOPLE,
  },
  {
    key: 2,
    from: 1,
    prompt:
      KEEP +
      "Keep all the people. Remove about half of the remaining litter, including some of the trash bags; keep the rest where it is. " +
      `Two more ${VOL} join, so four volunteers are now cleaning in different spots. A couple more passersby walk by. ` +
      PEOPLE,
  },
  {
    key: 3,
    from: 2,
    prompt:
      KEEP +
      "Remove almost all of the remaining litter and every trash bag on the ground. Leave only three or four small pieces where they already are. " +
      "The volunteers in lime-green vests are carrying full, tied trash bags toward the side of the street. More passersby stroll along. " +
      PEOPLE,
  },
  {
    key: 4,
    from: 3,
    prompt:
      KEEP +
      "Remove every remaining piece of litter so the street is spotless. The volunteers in lime-green vests gather near the tents, " +
      "two of them giving each other a high-five. The street is lively: more people stroll, chat and sit at the tent bars, enjoying the clean night street. " +
      PEOPLE,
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
      execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", raw(level as Key), "-vf", `scale=${w}:-2${grade}`, "-c:v", "libwebp", "-quality", "78", dst]);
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
  if (mode === "base" || !existsSync(raw("base"))) {
    writeFileSync(raw("base"), await gen([{ text: BASE }]));
    console.log("  깨끗한 원본 새로");
  }
  const steps = STEPS.filter((s) => s.key !== "litter" || mode === "base" || mode === "litter" || !existsSync(raw("litter")));
  for (const s of steps) {
    const t0 = Date.now();
    const img = await gen([{ inlineData: { mimeType: "image/png", data: readFileSync(raw(s.from)).toString("base64") } }, { text: s.prompt }]);
    writeFileSync(raw(s.key), img);
    console.log(`  ${s.key} 완료 (${((Date.now() - t0) / 1000).toFixed(0)}초)`);
  }
  webp();
}

main().catch((e) => {
  console.error(e?.message ?? e);
  process.exit(1);
});
