// Gemini 비전으로 줍기 사진 인식 — 서버 전용(키는 GEMINI_API_KEY). 앱 API(/api/recognize)와 모델 비교 스크립트가 함께 쓴다.
import { CATALOG, CATALOG_BY_ID, ITEM_IDS, MATERIALS } from "./catalog";

export const DEFAULT_MODEL = process.env.GEMINI_MODEL || "gemini-3.1-flash-lite"; // docs/08 모델 비교로 결정(고정 버전)
export const LOW_CONFIDENCE = 0.6; // 이 밑이면 후보 3개 중 고르게 한다

export type Recognition = {
  is_trash: boolean;
  item: string;
  material: string;
  brand: string | null;
  confidence: number;
  candidates: { item: string; confidence: number }[];
};

const PROMPT = [
  "너는 길거리 쓰레기 줍기 게임 '줍파민'의 사진 인식기다.",
  "사진에서 가장 눈에 띄는 쓰레기(또는 손에 든 물건) 하나를 아래 품목 목록에서 고른다. 사진에 여러 개가 있으면 가장 크게·가운데에 보이는 것을 고른다.",
  "brand: 상표 글자나 로고가 보이면 상표 이름(한국 상표는 한글, 예: 카스·테라·참이슬·처음처럼·코카콜라·서울장수). 보이지 않으면 null.",
  "material: 그 물건의 재질. confidence: item 이 맞을 확률(0~1).",
  "candidates: 가능성 높은 순서로 품목 3개(첫 번째는 item 과 같다)와 각 확률.",
  "is_trash: 사진에 쓰레기로 볼 만한 물건이 없으면 false.",
  "",
  "품목 목록(id: 이름 — 설명):",
  ...CATALOG.map((c) => `- ${c.id}: ${c.name} — ${c.hint}`),
].join("\n");

const SCHEMA = {
  type: "OBJECT",
  properties: {
    is_trash: { type: "BOOLEAN" },
    item: { type: "STRING", enum: ITEM_IDS },
    material: { type: "STRING", enum: MATERIALS },
    brand: { type: "STRING", nullable: true },
    confidence: { type: "NUMBER" },
    candidates: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: { item: { type: "STRING", enum: ITEM_IDS }, confidence: { type: "NUMBER" } },
        required: ["item", "confidence"],
      },
    },
  },
  required: ["is_trash", "item", "material", "brand", "confidence", "candidates"],
};

export async function recognizeImage(
  image: Uint8Array,
  mime: string,
  opts: { model?: string; apiKey?: string; timeoutMs?: number } = {},
): Promise<{ result: Recognition; ms: number; model: string }> {
  const model = opts.model || DEFAULT_MODEL;
  const key = opts.apiKey || process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY 없음");
  const body = {
    contents: [
      {
        role: "user",
        parts: [{ inline_data: { mime_type: mime, data: Buffer.from(image).toString("base64") } }, { text: PROMPT }],
      },
    ],
    generationConfig: { responseMimeType: "application/json", responseSchema: SCHEMA, temperature: 0 },
  };
  const t0 = Date.now();
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(opts.timeoutMs ?? 15000),
  });
  const ms = Date.now() - t0;
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const json = await res.json();
  const text: string = json?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";
  return { result: normalize(JSON.parse(text)), ms, model };
}

/** 모델 출력 정리: 목록 밖 id 는 other, 확률 0~1, 후보 3개(첫 번째 = item) */
export function normalize(r: Partial<Recognition>): Recognition {
  const ok = (id?: string) => (id && CATALOG_BY_ID[id] ? id : "other");
  const clamp = (n?: number) => Math.max(0, Math.min(1, Number.isFinite(n) ? Number(n) : 0));
  const item = ok(r.item);
  const seen = new Set<string>([item]);
  const cands = [{ item, confidence: clamp(r.confidence) }];
  for (const c of r.candidates ?? []) {
    const id = ok(c.item);
    if (!seen.has(id) && cands.length < 3) {
      seen.add(id);
      cands.push({ item: id, confidence: clamp(c.confidence) });
    }
  }
  for (const c of CATALOG) {
    if (cands.length >= 3) break;
    if (!seen.has(c.id) && c.group === CATALOG_BY_ID[item].group) {
      seen.add(c.id);
      cands.push({ item: c.id, confidence: 0 });
    }
  }
  return {
    is_trash: r.is_trash !== false,
    item,
    material: r.material && (MATERIALS as string[]).includes(r.material) ? r.material : CATALOG_BY_ID[item].material,
    brand: r.brand && String(r.brand).trim() && !/^(null|none|없음)$/i.test(String(r.brand).trim()) ? String(r.brand).trim().slice(0, 30) : null,
    confidence: clamp(r.confidence),
    candidates: cands,
  };
}
