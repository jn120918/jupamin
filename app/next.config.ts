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
  cacheComponents: true,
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
