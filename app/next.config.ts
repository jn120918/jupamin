import path from "node:path";
import { loadEnvConfig } from "@next/env";
import type { NextConfig } from "next";

// 비밀값은 프로젝트 루트(.env.local) 한 곳에서 관리한다. Vercel 에서는 프로젝트 환경변수가 대신 쓰인다.
// 사진 인식 키 GEMINI_API_KEY 는 Windows 사용자 환경변수에서 그대로 읽힌다.
// Next 가 앱 폴더 환경 파일을 먼저 읽고 캐시하므로 forceReload=true 로 루트 파일을 다시 읽는다(이미 있는 값은 덮어쓰지 않음).
loadEnvConfig(path.resolve(process.cwd(), ".."), process.env.NODE_ENV !== "production", { info: () => {}, error: console.error }, true);

const nextConfig: NextConfig = {
  // 공개용 값은 빌드 때 브라우저 코드에 들어가야 한다 — 위에서 읽은 루트 .env.local 값을 명시적으로 넘김
  env: {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
  },
  // 빌드 파일 캐시 끔: Vercel 이 되살린 캐시에서 globals.css 만 옛 내용으로 나간 적이 있다(2026-11-30 — 유틸리티는 새것, 직접 쓴 CSS 는 옛것)
  experimental: { turbopackFileSystemCacheForBuild: false },
  cacheComponents: true,
  // 그림·소리·칸 데이터는 한 시간 동안 다시 묻지 않음(행사장 와이파이에서 화면을 오갈 때 빨라지게)
  headers: async () => [
    {
      source: "/:dir(gourd|hero|kkaebi|shops|sfx|alleys|partners|data)/:file*",
      headers: [{ key: "Cache-Control", value: "public, max-age=3600, stale-while-revalidate=86400" }],
    },
  ],
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
