// 골목 사진(AI 연출) — 시연 수거함 골목 4곳의 '깨끗한 밤 골목'을 만들고, 같은 사진에 쓰레기만 더한 '지저분한 골목'을 만든다.
//   pnpm alleys            (전부)      pnpm alleys B02 B03   (일부만 다시)      pnpm alleys webp   (원본 PNG 로 webp 만 다시)
// 출력: public/alleys/{b01..b04}-{clean,dirty,gray}.webp (1280px) + 같은 이름 -s.webp (400px, 작은 칸용)
//   원본 PNG 는 ../video/alleys_raw/ (git 제외)
//   gray = 지저분한 사진을 미리 흑백·어둡게 만든 것(화면에서는 불투명도만 바꿔 가볍게 전환)
// 실제 골목 사진이 아니다. 화면에는 항상 '연출 이미지'를 표시한다. 상호·글자·사람 얼굴이 나오지 않게 한다.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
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

const STYLE =
  "Photorealistic night street photograph, 35mm lens at eye level, about 11pm. " +
  "A small side alley in a busy Seoul university nightlife district. Wet asphalt reflecting warm shop lights. " +
  "Shop signboards glow but are out of focus as soft bokeh: absolutely no readable text, no letters, no logos, no brand names anywhere. " +
  "No people, no faces. Natural, slightly cinematic color, inviting and safe atmosphere. The street is clean and tidy. Wide 16:9 framing.";

const ALLEYS: { bin: string; scene: string }[] = [
  {
    bin: "B01",
    scene:
      "A slightly wider side street with orange tent street-bars (pojangmacha) along the left side and the white glow of a convenience store at the far end.",
  },
  {
    bin: "B02",
    scene: "A narrow alley lined with Korean barbecue restaurants, warm red paper lanterns, plastic stools stacked neatly by the doors, a gentle uphill slope.",
  },
  {
    bin: "B03",
    scene: "An alley with warm string lights strung overhead between low buildings, small pubs with wooden doors and potted plants beside them.",
  },
  {
    bin: "B04",
    scene: "A mixed residential and shop alley with a small cafe and a fried-chicken pub, a utility pole with wires, two scooters parked neatly at the side.",
  },
];

const DIRTY =
  "Edit this photo. Keep the exact same scene: same camera angle, same buildings, same lights, same composition and framing. " +
  "Only add realistic late-night litter on the ground: scattered disposable plastic cups, green soju bottles, crushed beer cans, " +
  "takeout food containers and wooden chopsticks, crumpled flyers, cigarette butts, and a pile of overflowing plastic trash bags against the wall. " +
  "It should look messy after a busy night. Do not add any text, letters or people.";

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

/** PNG → webp. gray: 흑백 · 대비 조금 올리고 · 어둡게 */
function toWebp(src: string, dst: string, width: number, gray = false) {
  const vf = `scale=${width}:-2` + (gray ? ",hue=s=0,eq=contrast=1.15,lutrgb=r=val*0.5:g=val*0.5:b=val*0.5" : "");
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", src, "-vf", vf, "-c:v", "libwebp", "-quality", "78", dst]);
}

/** 원본 PNG 2장 → 화면용 6종 × 2크기 */
function variants(id: string) {
  const raw = (k: string) => path.join(RAW, `${id}-${k}.png`);
  for (const [w, suf] of [
    [1280, ""],
    [400, "-s"],
  ] as const) {
    toWebp(raw("clean"), path.join(OUT, `${id}-clean${suf}.webp`), w);
    toWebp(raw("dirty"), path.join(OUT, `${id}-dirty${suf}.webp`), w);
    toWebp(raw("dirty"), path.join(OUT, `${id}-gray${suf}.webp`), w, true);
  }
}

async function one(a: (typeof ALLEYS)[number]) {
  const id = a.bin.toLowerCase();
  const t0 = Date.now();
  const clean = await gen([{ text: `${STYLE}\n\nScene: ${a.scene}` }]);
  const cleanPng = path.join(RAW, `${id}-clean.png`);
  writeFileSync(cleanPng, clean);
  const dirty = await gen([
    {
      inlineData: {
        mimeType: "image/png",
        data: readFileSync(cleanPng).toString("base64"),
      },
    },
    { text: DIRTY },
  ]);
  const dirtyPng = path.join(RAW, `${id}-dirty.png`);
  writeFileSync(dirtyPng, dirty);
  variants(id);
  console.log(`  ${a.bin} 완료 (${((Date.now() - t0) / 1000).toFixed(0)}초)`);
}

async function main() {
  if (!KEY) throw new Error("GEMINI_API_KEY 없음(Windows 사용자 환경변수)");
  mkdirSync(RAW, { recursive: true });
  mkdirSync(OUT, { recursive: true });
  const pick = process.argv.slice(2).map((s) => s.toUpperCase());
  if (pick[0] === "WEBP") {
    for (const a of ALLEYS) variants(a.bin.toLowerCase());
    console.log("webp 다시 만듦");
    return;
  }
  const list = pick.length ? ALLEYS.filter((a) => pick.includes(a.bin)) : ALLEYS;
  console.log(`골목 사진 ${list.length}곳 · ${MODEL}`);
  const res = await Promise.allSettled(list.map(one));
  res.forEach((r, i) => r.status === "rejected" && console.error(`  ${list[i].bin} 실패:`, r.reason?.message ?? r.reason));
  if (res.some((r) => r.status === "rejected")) process.exitCode = 1;
}

main();
