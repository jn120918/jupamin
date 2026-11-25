import path from "node:path";
import { loadEnvConfig } from "@next/env";
import type { NextConfig } from "next";

// 비밀값은 프로젝트 루트(.env.local) 한 곳에서 관리한다. Vercel 에서는 프로젝트 환경변수가 대신 쓰인다.
// 사진 인식 키 GEMINI_API_KEY 는 Windows 사용자 환경변수에서 그대로 읽힌다.
loadEnvConfig(path.resolve(process.cwd(), ".."));

const nextConfig: NextConfig = {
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
