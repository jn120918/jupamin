// 줍기 사진 처리(서버 전용): 사진 지문(같은 사진 다시 올리기 막기) · 얼굴·번호판 흐리기.
import "server-only";
import sharp from "sharp";

const N = 16; // 16×16 = 256비트 dHash

/** 같은 파일(다시 압축·작게·밝게 포함)이면 거의 0, 다른 사진은 시험 사진 32장에서 최소 92(docs/15) */
export const SAME_FILE = 6; // 인식 전에 바로 막는 거리
export const SAME_PHOTO = 10; // 같은 품목으로 인식됐을 때 같은 사진으로 보는 거리 — 단색 책상 위 작은 물건은 다른 사진끼리도 16 안쪽이 나와 낮게 잡음

/** 밝기 차이 지문(dHash) — 16진 64자 */
export async function photoHash(bytes: Uint8Array): Promise<string> {
  const d = await sharp(bytes).rotate().greyscale().resize(N + 1, N, { fit: "fill" }).raw().toBuffer();
  let hex = "";
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x += 4) {
      let v = 0;
      for (let k = 0; k < 4; k++) {
        const i = y * (N + 1) + x + k;
        v = (v << 1) | (d[i] < d[i + 1] ? 1 : 0);
      }
      hex += v.toString(16);
    }
  }
  return hex;
}

const POP = Array.from({ length: 16 }, (_, i) => [...i.toString(2)].filter((c) => c === "1").length);

/** 두 지문이 다른 비트 수(0~256). 모양이 다르면 Infinity */
export function hashDistance(a: string, b: string) {
  if (a.length !== b.length) return Infinity;
  let n = 0;
  for (let i = 0; i < a.length; i++) n += POP[parseInt(a[i], 16) ^ parseInt(b[i], 16)];
  return n;
}

/** 보관용 사본: 촬영 정보(위치 등)를 떼고, 칸(0~1000 좌표, [ymin, xmin, ymax, xmax])들을 알아볼 수 없게 뭉갠 JPEG */
export async function safePhoto(bytes: Uint8Array, boxes: number[][]): Promise<{ bytes: Buffer; count: number }> {
  const { data, info } = await sharp(bytes).rotate().jpeg({ quality: 90 }).toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const overlays: { input: Buffer; left: number; top: number }[] = [];
  for (const b of boxes) {
    const [y0, x0, y1, x1] = b.map((v) => Math.max(0, Math.min(1000, v)) / 1000);
    const padX = (x1 - x0) * 0.12;
    const padY = (y1 - y0) * 0.12;
    const left = Math.max(0, Math.floor((x0 - padX) * width));
    const top = Math.max(0, Math.floor((y0 - padY) * height));
    const w = Math.min(width, Math.ceil((x1 + padX) * width)) - left;
    const h = Math.min(height, Math.ceil((y1 + padY) * height)) - top;
    if (w < 2 || h < 2) continue;
    // 작게 줄였다 크게(모자이크) + 흐림
    const small = await sharp(data).extract({ left, top, width: w, height: h }).resize(Math.max(2, Math.round(w / 24)), Math.max(2, Math.round(h / 24)), { fit: "fill" }).toBuffer();
    const input = await sharp(small).resize(w, h, { fit: "fill", kernel: "nearest" }).blur(Math.max(2, Math.min(w, h) / 12)).toBuffer();
    overlays.push({ input, left, top });
  }
  return { bytes: await sharp(data).composite(overlays).jpeg({ quality: 82 }).toBuffer(), count: overlays.length };
}
