// 인식 모델 비교 — 앱과 같은 src/lib/gemini.ts 로 테스트 이미지(tests/fixtures/recognize)를 모델별로 인식시킨다.
//   pnpm bench:recognize                         (기본 모델 목록)
//   pnpm bench:recognize gemini-flash-latest     (모델 지정)
// 결과: tests/fixtures/recognize/bench_results.json + 콘솔 요약
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { CATALOG_BY_ID } from "../src/lib/catalog";
import { recognizeImage } from "../src/lib/gemini";

type Row = { file: string; accept: string[]; brand: string | null };
const DIR = path.join(process.cwd(), "tests", "fixtures", "recognize");
const manifest: { images: Row[] } = JSON.parse(readFileSync(path.join(DIR, "manifest.json"), "utf8"));
const MODELS = process.argv.slice(2).length
  ? process.argv.slice(2)
  : ["gemini-flash-lite-latest", "gemini-3.5-flash-lite", "gemini-flash-latest", "gemini-3.8-flash"];
const CONCURRENCY = Number(process.env.BENCH_CONCURRENCY || 4);

const norm = (s: string) => s.replace(/\s|-/g, "").toLowerCase();
const brandHit = (want: string | null, got: string | null) =>
  want === null ? null : !!got && (norm(got).includes(norm(want)) || norm(want).includes(norm(got)));

async function runModel(model: string) {
  const out: Record<string, unknown>[] = [];
  let i = 0;
  async function worker() {
    while (i < manifest.images.length) {
      const row = manifest.images[i++];
      const bytes = readFileSync(path.join(DIR, row.file));
      try {
        const { result, ms } = await recognizeImage(new Uint8Array(bytes), "image/jpeg", { model, timeoutMs: 30000 });
        out.push({ file: row.file, ok: row.accept.includes(result.item), item: result.item, name: CATALOG_BY_ID[result.item]?.name,
          conf: result.confidence, brand: result.brand, brandOk: brandHit(row.brand, result.brand), ms });
      } catch (e) {
        out.push({ file: row.file, ok: false, error: String(e).slice(0, 160), ms: null });
      }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  const ms = out.map((r) => r.ms as number).filter((v) => typeof v === "number").sort((a, b) => a - b);
  const q = (p: number) => ms[Math.min(ms.length - 1, Math.floor(p * (ms.length - 1)))] ?? null;
  const brands = out.filter((r) => r.brandOk !== null && r.brandOk !== undefined);
  return {
    model,
    n: out.length,
    accuracy: out.filter((r) => r.ok).length / out.length,
    brand: brands.length ? brands.filter((r) => r.brandOk).length / brands.length : null,
    errors: out.filter((r) => r.error).length,
    p50: q(0.5), p95: q(0.95), max: ms.at(-1) ?? null,
    lowConf: out.filter((r) => typeof r.conf === "number" && (r.conf as number) < 0.6).length,
    misses: out.filter((r) => !r.ok).map((r) => `${r.file}→${r.item ?? r.error}`),
    rows: out,
  };
}

async function main() {
const results = [];
for (const m of MODELS) {
  const r = await runModel(m);
  results.push(r);
  console.log(
    `${m.padEnd(26)} 정확도 ${(r.accuracy * 100).toFixed(1)}% · 상표 ${r.brand === null ? "-" : (r.brand * 100).toFixed(0) + "%"} · ` +
      `p50 ${r.p50}ms · p95 ${r.p95}ms · 최대 ${r.max}ms · 오류 ${r.errors} · 낮은 확신 ${r.lowConf}`,
  );
  if (r.misses.length) console.log("   틀림:", r.misses.join(", "));
}
writeFileSync(path.join(DIR, "bench", `run_${Date.now()}.json`), JSON.stringify({ date: new Date().toISOString(), results }, null, 1));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
