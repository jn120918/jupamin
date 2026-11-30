// 어뷰징 테스트용 사진 만들기 — tests/fixtures/abuse/
//   pnpm tsx scripts/make-abuse-fixtures.ts           (없는 것만)
//   pnpm tsx scripts/make-abuse-fixtures.ts --force   (다시)
// 1) AI 로 그린 사진: 종량제 봉투(생활 쓰레기) · 얼굴이 보이는 줍기 사진(가상 인물) — 실제 사람·장소 아님
// 2) 같은 품목을 다른 각도로 찍은 것처럼 바꾼 사본: can_soda_1(위키미디어 공용, manifest.json) · can_beer_1 — 진화 테스트·시연용
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const OUT = path.join(process.cwd(), "tests", "fixtures", "abuse");
const REC = path.join(process.cwd(), "tests", "fixtures", "recognize");
const MODEL = process.env.ALLEY_MODEL || "gemini-3-pro-image";
const FORCE = process.argv.includes("--force");

const AI: Record<string, string> = {
  "household_bag.jpg":
    "A realistic smartphone photo taken at night on a Seoul residential street: two full white-and-yellow Korean volume-rate household garbage bags (tied at the top) set out for collection against a brick wall, streetlight, slightly grainy. No people, no readable text.",
  "face_can.jpg":
    "A realistic smartphone photo taken at night on a Seoul bar street: a smiling young adult (fictional person, face clearly visible, looking at the camera) holding up one crushed plain red aluminium soda can picked up from the ground, wearing a lime safety vest. No logos, no readable text.",
};

async function draw(file: string, prompt: string) {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY || "" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: "3:4", imageSize: "1K" } },
    }),
    signal: AbortSignal.timeout(180_000),
  });
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const j = (await res.json()) as { candidates?: { content?: { parts?: { inlineData?: { data: string } }[] } }[] };
  const b64 = j.candidates?.[0]?.content?.parts?.find((p) => p.inlineData)?.inlineData?.data;
  if (!b64) throw new Error(`${file}: 그림이 안 나옴`);
  writeFileSync(path.join(OUT, file), await sharp(Buffer.from(b64, "base64")).resize(768).jpeg({ quality: 84 }).toBuffer());
}

/** 다른 각도로 찍은 것처럼: 자르기 + 살짝 기울이기 + 밝기 */
async function shot(src: string, file: string, o: { left: number; top: number; size: number; tilt: number; bright: number; flop?: boolean }) {
  const buf = readFileSync(path.join(REC, src));
  const { width = 0, height = 0 } = await sharp(buf).metadata();
  let img = sharp(buf).extract({ left: Math.round(width * o.left), top: Math.round(height * o.top), width: Math.round(width * o.size), height: Math.round(height * o.size) });
  if (o.flop) img = img.flop();
  const cut = await img.toBuffer();
  writeFileSync(path.join(OUT, file), await sharp(cut).rotate(o.tilt, { background: "#4a4a48" }).modulate({ brightness: o.bright }).jpeg({ quality: 84 }).toBuffer());
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  for (const [file, prompt] of Object.entries(AI)) {
    if (!FORCE && existsSync(path.join(OUT, file))) continue;
    await draw(file, prompt);
    console.log("그림", file);
  }
  for (const name of ["can_soda_1", "can_beer_1"]) {
    await shot(`${name}.jpg`, `${name}_b.jpg`, { left: 0.05, top: 0.1, size: 0.82, tilt: 7, bright: 0.9 });
    await shot(`${name}.jpg`, `${name}_c.jpg`, { left: 0.1, top: 0.03, size: 0.85, tilt: -6, bright: 1.1, flop: true });
    console.log("사본", name);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
