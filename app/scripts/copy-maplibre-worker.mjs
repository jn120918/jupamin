// MapLibre 6 은 지도 계산용 worker 파일을 번들 옆에서 찾는다 → public/vendor 로 복사하고 setWorkerUrl 로 알려 준다.
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const pkgDir = path.dirname(require.resolve("maplibre-gl/package.json"));
const out = path.join(process.cwd(), "public", "vendor");
mkdirSync(out, { recursive: true });
copyFileSync(path.join(pkgDir, "dist", "maplibre-gl-worker.mjs"), path.join(out, "maplibre-gl-worker.mjs"));
console.log("maplibre worker → public/vendor/maplibre-gl-worker.mjs");
