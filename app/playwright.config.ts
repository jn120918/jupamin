import { defineConfig, devices } from "@playwright/test";

// 모바일 화면 테스트. 로컬: pnpm build 뒤 pnpm test:e2e (서버는 자동으로 띄움)
// 배포 주소 검사: E2E_BASE_URL=https://… pnpm test:e2e
const base = process.env.E2E_BASE_URL ?? "http://localhost:3100";
const gl = { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] };

export default defineConfig({
  testDir: "./tests",
  timeout: 90_000,
  expect: { timeout: 20_000 },
  reporter: [["list"]],
  use: { baseURL: base, trace: "retain-on-failure" },
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : { command: "pnpm start -p 3100", url: "http://localhost:3100/risk", reuseExistingServer: true, timeout: 120_000 },
  projects: [
    { name: "pixel-7", use: { ...devices["Pixel 7"], launchOptions: gl } },
    { name: "iphone-14", use: { ...devices["iPhone 14"], browserName: "chromium", launchOptions: gl } },
  ],
});
